"use client";

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import type { RoomState, PlayerState, SegmentSlot, ShotResult, WordItem } from "@/lib/gameTypes";
import { playFire, playCorrect, playWrong, playWordChange, playGameOver, playStart } from "@/lib/sounds";

// ─── Canvas constants ──────────────────────────────────────────────────────
const W = 520;
const H = 620;
const WHEEL_CX = W / 2;
const WHEEL_CY = 185;
const WHEEL_R = 155;
const SEGMENT_COUNT = 6;
const CANNON_BASE_Y = 540;
const BULLET_SPEED = 6; // px per frame (visual only)

const PALETTE = ["#FF4B4B", "#1CB0F6", "#58CC02", "#FF9600"];

// Cannon x positions per slot count
const CANNON_POSITIONS: Record<number, number[]> = {
  1: [W / 2],
  2: [W * 0.3, W * 0.7],
  3: [W * 0.2, W * 0.5, W * 0.8],
  4: [W * 0.15, W * 0.38, W * 0.62, W * 0.85],
};

// ─── Draw helpers ─────────────────────────────────────────────────────────

function drawBg(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#f7f9fc";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#d8e4f0";
  for (let y = 0; y < H; y += 28)
    for (let x = 0; x < W; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  angle: number,
  segments: SegmentSlot[],
  flashColor: string | null
) {
  const segAngle = (Math.PI * 2) / SEGMENT_COUNT;
  const palette = ["#58CC02", "#1CB0F6", "#FF9600", "#FF4B4B", "#CE82FF", "#2B70C9"];

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.15)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.arc(WHEEL_CX, WHEEL_CY, WHEEL_R, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < segments.length; i++) {
    const sA = angle + i * segAngle;
    const eA = sA + segAngle;
    const isHit = flashColor && segments[i].isCorrect;

    ctx.beginPath();
    ctx.moveTo(WHEEL_CX, WHEEL_CY);
    ctx.arc(WHEEL_CX, WHEEL_CY, WHEEL_R, sA, eA);
    ctx.closePath();
    ctx.fillStyle = isHit ? flashColor! : palette[i % palette.length];
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(WHEEL_CX, WHEEL_CY);
    ctx.arc(WHEEL_CX, WHEEL_CY, WHEEL_R - 6, sA, eA);
    ctx.closePath();
    ctx.fillStyle = (isHit ? flashColor! : palette[i % palette.length]) + "bb";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(WHEEL_CX, WHEEL_CY);
    ctx.lineTo(WHEEL_CX + WHEEL_R * Math.cos(sA), WHEEL_CY + WHEEL_R * Math.sin(sA));
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const mA = sA + segAngle / 2;
    const tx = WHEEL_CX + WHEEL_R * 0.65 * Math.cos(mA);
    const ty = WHEEL_CY + WHEEL_R * 0.65 * Math.sin(mA);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(mA + Math.PI / 2);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 3;
    ctx.fillText(segments[i].word.korean, 0, 0);
    ctx.restore();
  }

  // Outer ring
  ctx.beginPath();
  ctx.arc(WHEEL_CX, WHEEL_CY, WHEEL_R + 4, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(WHEEL_CX, WHEEL_CY, WHEEL_R + 4, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,0.07)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Hub
  const hub = ctx.createRadialGradient(WHEEL_CX - 3, WHEEL_CY - 3, 1, WHEEL_CX, WHEEL_CY, 18);
  hub.addColorStop(0, "#fff");
  hub.addColorStop(1, "#c8d8e8");
  ctx.beginPath();
  ctx.arc(WHEEL_CX, WHEEL_CY, 18, 0, Math.PI * 2);
  ctx.fillStyle = hub;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Pointer
  const py = WHEEL_CY + WHEEL_R + 12;
  ctx.beginPath();
  ctx.moveTo(WHEEL_CX - 11, py + 14);
  ctx.lineTo(WHEEL_CX + 11, py + 14);
  ctx.lineTo(WHEEL_CX, py);
  ctx.closePath();
  ctx.fillStyle = "#FF4B4B";
  ctx.shadowColor = "rgba(255,75,75,0.4)";
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawWordImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  word: WordItem | null,
  loading: boolean
) {
  const sz = 96;
  const ix = WHEEL_CX - sz / 2;
  const iy = WHEEL_CY + WHEEL_R + 30;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.12)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.roundRect(ix, iy, sz, sz, 14);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ix, iy, sz, sz, 14);
  ctx.clip();

  if (img) {
    ctx.drawImage(img, ix, iy, sz, sz);
  } else {
    const bg = ctx.createLinearGradient(ix, iy, ix + sz, iy + sz);
    bg.addColorStop(0, "#e8f4fd");
    bg.addColorStop(1, "#ddf0ff");
    ctx.fillStyle = bg;
    ctx.fillRect(ix, iy, sz, sz);
    ctx.fillStyle = loading ? "#1CB0F6" : "#b0cfe8";
    ctx.font = `bold ${sz * 0.4}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(word?.english[0].toUpperCase() ?? "?", WHEEL_CX, iy + sz / 2 - 6);
    if (loading) {
      ctx.fillStyle = "#1CB0F680";
      ctx.font = "9px sans-serif";
      ctx.fillText("로딩 중...", WHEEL_CX, iy + sz - 11);
    }
  }
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(ix, iy, sz, sz, 14);
  ctx.strokeStyle = "rgba(0,0,0,0.05)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawWordLabel(ctx: CanvasRenderingContext2D, word: WordItem | null) {
  if (!word) return;
  const y = CANNON_BASE_Y - 64;
  ctx.font = "bold 20px monospace";
  const tw = ctx.measureText(word.english.toUpperCase()).width;
  const pw = tw + 40;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.08)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.roundRect(WHEEL_CX - pw / 2, y - 18, pw, 34, 18);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(WHEEL_CX - pw / 2, y - 18, pw, 34, 18);
  ctx.strokeStyle = "#1CB0F6";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#1d3e6e";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "center";
  ctx.letterSpacing = "3px";
  ctx.fillText(word.english.toUpperCase(), WHEEL_CX, y + 3);
  ctx.letterSpacing = "0px";
}

function drawCannon(ctx: CanvasRenderingContext2D, cx: number, baseY: number, color: string, isLocal: boolean) {
  // Glow ring for local player
  if (isLocal) {
    ctx.beginPath();
    ctx.arc(cx, baseY - 4, 38, 0, Math.PI * 2);
    ctx.strokeStyle = color + "55";
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  // Ground shadow
  const shadow = ctx.createRadialGradient(cx, baseY + 2, 2, cx, baseY + 2, 44);
  shadow.addColorStop(0, "rgba(0,0,0,0.3)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 4, 44, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = shadow;
  ctx.fill();

  // Wheels
  for (const wx of [cx - 26, cx + 26]) {
    const wg = ctx.createRadialGradient(wx - 2, baseY - 4, 1, wx, baseY, 12);
    wg.addColorStop(0, "#8b6914");
    wg.addColorStop(0.5, "#5a420a");
    wg.addColorStop(1, "#2a1f05");
    ctx.beginPath();
    ctx.arc(wx, baseY, 12, 0, Math.PI * 2);
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = "#3d2e06";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx, baseY, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#1a1208";
    ctx.fill();
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(a) * 2, baseY + Math.sin(a) * 2);
      ctx.lineTo(wx + Math.cos(a) * 10, baseY + Math.sin(a) * 10);
      ctx.strokeStyle = "#7a5a10";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(wx, baseY, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#c8901a";
    ctx.fill();
  }

  // Axle
  const axG = ctx.createLinearGradient(cx - 26, baseY - 2, cx - 26, baseY + 2);
  axG.addColorStop(0, "#888");
  axG.addColorStop(1, "#444");
  ctx.beginPath();
  ctx.rect(cx - 26, baseY - 2, 52, 5);
  ctx.fillStyle = axG;
  ctx.fill();

  // Body
  ctx.beginPath();
  ctx.moveTo(cx - 32, baseY - 1);
  ctx.lineTo(cx + 32, baseY - 1);
  ctx.lineTo(cx + 20, baseY - 18);
  ctx.lineTo(cx - 20, baseY - 18);
  ctx.closePath();
  const bodyG = ctx.createLinearGradient(cx, baseY - 18, cx, baseY - 1);
  bodyG.addColorStop(0, lighten(color, 0.2));
  bodyG.addColorStop(0.5, color);
  bodyG.addColorStop(1, darken(color, 0.3));
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.4);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Barrel
  const bx = cx, by = baseY - 20;
  const barLen = 60;
  const barG = ctx.createLinearGradient(bx - 10, by, bx + 10, by);
  barG.addColorStop(0, "#111");
  barG.addColorStop(0.25, "#666");
  barG.addColorStop(0.5, "#999");
  barG.addColorStop(0.75, "#555");
  barG.addColorStop(1, "#111");

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-Math.PI / 2);

  ctx.beginPath();
  ctx.rect(-9, -barLen + 2, 18, barLen);
  ctx.fillStyle = barG;
  ctx.fill();

  // Ring bands
  for (const ry of [-barLen + 5, -barLen * 0.55, -barLen * 0.2]) {
    const rg = ctx.createLinearGradient(-10, 0, 10, 0);
    rg.addColorStop(0, "#222"); rg.addColorStop(0.4, "#777"); rg.addColorStop(1, "#333");
    ctx.beginPath();
    ctx.rect(-10, ry, 20, 5);
    ctx.fillStyle = rg;
    ctx.fill();
  }

  // Muzzle
  const mg = ctx.createLinearGradient(-11, 0, 11, 0);
  mg.addColorStop(0, "#111"); mg.addColorStop(0.45, "#777"); mg.addColorStop(1, "#222");
  ctx.beginPath();
  ctx.rect(-11, -barLen + 2, 22, 9);
  ctx.fillStyle = mg;
  ctx.fill();

  // Bore
  ctx.beginPath();
  ctx.ellipse(0, -barLen + 2, 6, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#050505";
  ctx.fill();

  // Shine
  ctx.beginPath();
  ctx.rect(-1.5, -barLen + 10, 3, barLen - 16);
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.fill();

  ctx.restore();

  // Pivot
  const pvG = ctx.createRadialGradient(bx - 1, by - 1, 1, bx, by, 7);
  pvG.addColorStop(0, "#ccc");
  pvG.addColorStop(1, "#444");
  ctx.beginPath();
  ctx.arc(bx, by, 7, 0, Math.PI * 2);
  ctx.fillStyle = pvG;
  ctx.fill();
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawPlayerLabel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  player: PlayerState,
  isLocal: boolean
) {
  const label = player.name.length > 7 ? player.name.slice(0, 7) + "…" : player.name;
  ctx.font = "bold 11px sans-serif";
  const tw = ctx.measureText(label).width;
  const pw = Math.max(tw + 20, 60);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.1)";
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, y, pw, 22, 11);
  ctx.fillStyle = isLocal ? player.color : player.color + "cc";
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#fff";
  ctx.font = `bold 10px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, y + 11);

  // Lives dots
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx - 12 + i * 12, y + 30, 4, 0, Math.PI * 2);
    ctx.fillStyle = i < player.lives ? "#FF4B4B" : "#ddd";
    ctx.fill();
  }

  // Score
  ctx.fillStyle = "#1d3e6e";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${player.score}pt`, cx, y + 46);
}

function drawBullet(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  const trail = ctx.createLinearGradient(x, y + 18, x, y);
  trail.addColorStop(0, color + "00");
  trail.addColorStop(1, color + "66");
  ctx.beginPath();
  ctx.rect(x - 2.5, y, 5, 18);
  ctx.fillStyle = trail;
  ctx.fill();

  const bg = ctx.createRadialGradient(x - 1.5, y - 1.5, 1, x, y, 6);
  bg.addColorStop(0, "#ffcc80");
  bg.addColorStop(0.4, color);
  bg.addColorStop(1, darken(color, 0.5));
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function drawMessage(ctx: CanvasRenderingContext2D, text: string, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillText(text, WHEEL_CX, H / 2 - 10);
  ctx.shadowBlur = 0;
  ctx.restore();
}

// ─── Color utils ──────────────────────────────────────────────────────────
function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}
function lighten(hex: string, amt: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.min(255, r + 255 * amt)},${Math.min(255, g + 255 * amt)},${Math.min(255, b + 255 * amt)})`;
}
function darken(hex: string, amt: number) {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.max(0, r - 255 * amt)},${Math.max(0, g - 255 * amt)},${Math.max(0, b - 255 * amt)})`;
}

// ─── Component ────────────────────────────────────────────────────────────
interface BulletAnim {
  playerId: string;
  x: number;
  y: number;
  color: string;
  startTime: number;
}

interface FlashAnim {
  color: string;
  text: string;
  startTime: number;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  color: string;
  born: number;
  life: number; // ms
}

export default function MultiplayerGame() {
  const [roomId, setRoomId] = useState(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("room");
      if (p) return p;
    }
    return "room1";
  });
  const [playerName, setPlayerName] = useState("");
  const [screen, setScreen] = useState<"lobby" | "waiting" | "playing" | "result">("lobby");
  const [room, setRoom] = useState<RoomState | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wordImage, setWordImage] = useState<HTMLImageElement | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [canShootState, setCanShootState] = useState(true);
  const [cooldownMs, setCooldownMs] = useState(0);
  const [copied, setCopied] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  // Live refs for render loop
  const angleRef = useRef(0);
  const roomRef = useRef<RoomState | null>(null);
  const myIdRef = useRef<string | null>(null);
  const wordImageRef = useRef<HTMLImageElement | null>(null);
  const imageLoadingRef = useRef(false);
  const bulletsRef = useRef<BulletAnim[]>([]);
  const flashRef = useRef<FlashAnim | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const screenRef = useRef<"lobby" | "waiting" | "playing" | "result">("lobby");
  const cooldownUntilRef = useRef<number>(0); // epoch ms — client-side cooldown tracking

  // Keep refs in sync
  useEffect(() => { roomRef.current = room; }, [room]);
  useEffect(() => { myIdRef.current = myId; }, [myId]);
  useEffect(() => { wordImageRef.current = wordImage; }, [wordImage]);
  useEffect(() => { imageLoadingRef.current = imageLoading; }, [imageLoading]);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  const fetchImage = useCallback(async (word: string) => {
    setWordImage(null);
    setImageLoading(true);
    try {
      const res = await fetch(`/api/image?word=${encodeURIComponent(word)}`);
      const data = await res.json();
      if (data.dataUrl) {
        const img = new Image();
        img.src = data.dataUrl;
        img.onload = () => {
          setWordImage(img);
          setImageLoading(false);
        };
      } else {
        setImageLoading(false);
      }
    } catch { setImageLoading(false); }
  }, []);

  // ── Canvas render loop ──────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    function frame() {
      const r = roomRef.current;
      const myId = myIdRef.current;
      const scr = screenRef.current;

      ctx.clearRect(0, 0, W, H);
      if (scr !== "playing" && scr !== "result") {
        rafRef.current = requestAnimationFrame(frame);
        return;
      }

      drawBg(ctx);

      const angle = angleRef.current;
      const segments = r?.segments ?? [];
      const flash = flashRef.current;
      const flashAlive = flash && performance.now() - flash.startTime < 800;
      const flashColor = flashAlive ? flash!.color : null;

      drawWheel(ctx, angle, segments, flashColor);

      // Word image
      const word = r?.currentWord ?? null;
      drawWordImage(ctx, wordImageRef.current, word, imageLoadingRef.current);
      drawWordLabel(ctx, word);

      // Cannons
      const players = Object.values(r?.players ?? {});
      const total = players.length;
      const positions = CANNON_POSITIONS[Math.max(1, Math.min(4, total))] ?? [W / 2];

      players.forEach((p, idx) => {
        const cx = positions[Math.min(idx, positions.length - 1)];
        const isLocal = p.id === myId;
        drawCannon(ctx, cx, CANNON_BASE_Y, p.color, isLocal);
        drawPlayerLabel(ctx, cx, CANNON_BASE_Y - 56, p, isLocal);
      });

      // Bullets
      const now = performance.now();
      bulletsRef.current = bulletsRef.current.filter((b) => {
        const elapsed = (now - b.startTime) / 1000;
        const y = b.y - elapsed * 60 * BULLET_SPEED;
        if (y < WHEEL_CY - WHEEL_R - 10) return false;
        drawBullet(ctx, b.x, y, b.color);
        return true;
      });

      // Particles
      particlesRef.current = particlesRef.current.filter((p) => {
        const age = now - p.born;
        if (age > p.life) return false;
        const t = age / p.life;
        const x = p.x + p.vx * age * 0.06;
        const y = p.y + p.vy * age * 0.06 + 0.5 * 200 * (age * 0.001) ** 2;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.beginPath();
        ctx.arc(x, y, p.r * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
        return true;
      });

      // Flash message
      if (flashAlive && flash) {
        const alpha = Math.max(0, 1 - (now - flash.startTime) / 800);
        drawMessage(ctx, flash.text, flash.color, alpha);
      }

      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // ── Socket setup ────────────────────────────────────────────────────────
  useEffect(() => {
    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => setMyId(socket.id ?? null));

    socket.on("room_update", (r: RoomState) => {
      setRoom(r);
      if (r.phase === "lobby") setScreen("waiting");
      if (r.phase === "playing") {
        setScreen("playing");
        if (r.currentWord) fetchImage(r.currentWord.english);
      }
      if (r.phase === "result") setScreen("result");
    });

    socket.on("tick", ({ angle }: { angle: number }) => {
      angleRef.current = angle;
    });

    socket.on("player_shot", ({ shooterId }: { shooterId: string }) => {
      const r = roomRef.current;
      if (!r) return;
      const shooter = r.players[shooterId];
      if (!shooter) return;

      const total = Object.keys(r.players).length;
      const positions = CANNON_POSITIONS[Math.max(1, Math.min(4, total))] ?? [W / 2];
      const idx = Object.values(r.players).findIndex(p => p.id === shooterId);
      const cx = positions[Math.min(idx, positions.length - 1)];

      bulletsRef.current.push({
        playerId: shooterId,
        x: cx,
        y: CANNON_BASE_Y - 24,
        color: shooter.color,
        startTime: performance.now(),
      });
    });

    function spawnParticles(cx: number, cy: number, color: string, count = 28) {
      const now = performance.now();
      const colors = [color, "#fff", "#FFD700", "#FF9600", color];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const speed = 2 + Math.random() * 5;
        particlesRef.current.push({
          x: cx, y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          r: 3 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          born: now,
          life: 600 + Math.random() * 500,
        });
      }
    }

    socket.on("shot_result", (result: ShotResult) => {
      setRoom((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, players: { ...prev.players } };
        for (const [id, info] of Object.entries(result.newScores)) {
          if (updated.players[id]) {
            updated.players[id] = { ...updated.players[id], ...info };
          }
        }
        return updated;
      });

      const isMe = result.shooterId === myIdRef.current;

      // Re-enable shooting after cooldown
      if (isMe) {
        const COOLDOWN = 1500;
        cooldownUntilRef.current = Date.now() + COOLDOWN;
        const tick = setInterval(() => {
          const rem = cooldownUntilRef.current - Date.now();
          if (rem <= 0) { setCooldownMs(0); setCanShootState(true); clearInterval(tick); }
          else setCooldownMs(rem);
        }, 50);
      }

      if (result.isCorrect) {
        // 🎉 파티클 — 휠 중심에서 터뜨리기
        const shooterColor = roomRef.current?.players[result.shooterId]?.color ?? "#58CC02";
        spawnParticles(WHEEL_CX, WHEEL_CY, shooterColor, 36);

        // 효과음
        const combo = result.newScores[result.shooterId]?.combo ?? 1;
        playCorrect(combo);

        flashRef.current = {
          color: "#58CC02",
          text: isMe ? `+${result.scoreDelta} 정답! 🎉` : "✅ 정답!",
          startTime: performance.now(),
        };
      } else if (isMe) {
        playWrong();
        flashRef.current = { color: "#FF4B4B", text: "오답! ❌", startTime: performance.now() };
      }
    });

    socket.on("wordChanged", ({ currentWord, segments }: { currentWord: WordItem; segments: SegmentSlot[] }) => {
      setRoom((prev) => prev ? { ...prev, currentWord, segments } : prev);
      fetchImage(currentWord.english);
      playWordChange();
    });

    socket.on("game_over", ({ players, winnerId }: { players: Record<string, PlayerState>; winnerId: string }) => {
      setRoom((prev) => prev ? { ...prev, phase: "result", players, winnerId } : prev);
      setScreen("result");
      playGameOver();
    });

    socket.on("error", ({ message }: { message: string }) => setError(message));

    return () => { socket.disconnect(); };
  }, [fetchImage]);

  const joinRoom = useCallback(() => {
    if (!playerName.trim()) return;
    setError(null);
    socketRef.current?.emit("join_room", { roomId, playerName: playerName.trim() });
  }, [roomId, playerName]);

  const startGame = useCallback(() => {
    playStart();
    socketRef.current?.emit("start_game", { roomId });
  }, [roomId]);

  const shoot = useCallback(() => {
    const r = roomRef.current;
    const myId = myIdRef.current;
    if (!r || !myId) return;
    const me = r.players[myId];
    if (!me || me.lives <= 0) return;

    // Client-side cooldown gate (mirrors server)
    if (Date.now() < cooldownUntilRef.current) return;
    // Prevent double-tap while bullet still traveling
    if (bulletsRef.current.some(b => b.playerId === myId)) return;

    const total = Object.keys(r.players).length;
    const positions = CANNON_POSITIONS[Math.max(1, Math.min(4, total))] ?? [W / 2];
    const idx = Object.values(r.players).findIndex(p => p.id === myId);
    const cx = positions[Math.min(idx, positions.length - 1)];

    bulletsRef.current.push({
      playerId: myId,
      x: cx,
      y: CANNON_BASE_Y - 24,
      color: me.color,
      startTime: performance.now(),
    });

    playFire();

    // Optimistic cooldown — server will confirm in shot_result
    cooldownUntilRef.current = Date.now() + 2000;
    setCanShootState(false);

    socketRef.current?.emit("shoot", { roomId });
  }, [roomId]);

  const restart = useCallback(() => {
    socketRef.current?.emit("restart", { roomId });
  }, [roomId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") { e.preventDefault(); shoot(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shoot]);

  const me = myId && room?.players[myId];
  const isHost = myId === room?.hostId;
  const canShoot = me && canShootState && (me as PlayerState).lives > 0 && screen === "playing";

  // ── Result screen ─────────────────────────────────────────────────────
  if (screen === "result" && room) {
    const sorted = Object.values(room.players).sort((a, b) => b.score - a.score);
    return (
      <div className="min-h-screen bg-[#f7f9fc] flex items-center justify-center px-4">
        <div className="bg-white rounded-3xl shadow-xl border border-[#e0ecf8] p-8 w-full max-w-sm">
          <div className="text-center mb-6">
            <div className="text-5xl mb-2">🏆</div>
            <h2 className="text-2xl font-black text-[#1d3e6e]">게임 종료!</h2>
          </div>
          <div className="space-y-3 mb-6">
            {sorted.map((p, i) => (
              <div key={p.id} className={`flex items-center gap-3 p-3 rounded-2xl border-2 ${p.id === myId ? "border-[#1CB0F6] bg-[#f0f8ff]" : "border-[#e0ecf8]"}`}>
                <span className="text-xl">{["🥇","🥈","🥉","4️⃣"][i]}</span>
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: p.color }} />
                <span className="font-bold text-[#1d3e6e] flex-1">{p.name}{p.id === myId ? " (나)" : ""}</span>
                <span className="font-black text-[#1CB0F6]">{p.score}pt</span>
              </div>
            ))}
          </div>
          {isHost && (
            <button onClick={restart} className="w-full bg-[#58CC02] text-white font-black text-lg rounded-2xl py-3 shadow-[0_5px_0_#3a8c00] active:shadow-[0_2px_0_#3a8c00] active:translate-y-0.5 transition-all">
              다시 하기 🔄
            </button>
          )}
          {!isHost && <p className="text-center text-[#6b87a8] text-sm">방장이 재시작을 누르길 기다리는 중...</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center min-h-screen bg-[#f7f9fc] select-none overflow-hidden">

      {/* ── LOBBY ── */}
      {screen === "lobby" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 z-10">
          <div className="absolute top-0 left-0 w-72 h-72 rounded-full bg-[#58CC02]/10 -translate-x-1/2 -translate-y-1/2 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#1CB0F6]/10 translate-x-1/2 translate-y-1/2 blur-3xl" />

          <div className="text-6xl mb-4 animate-bounce">⚔️</div>
          <h1 className="text-3xl font-black text-[#1d3e6e] mb-1">대전 WORD SHOOTER</h1>
          <p className="text-[#6b87a8] text-sm mb-8 text-center">실시간 멀티플레이어 영단어 게임</p>

          <div className="w-full max-w-xs space-y-3 mb-4">
            <div>
              <label className="text-xs font-bold text-[#6b87a8] mb-1 block">닉네임</label>
              <input
                value={playerName}
                onChange={e => setPlayerName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && joinRoom()}
                placeholder="내 이름 입력"
                maxLength={12}
                className="w-full border-2 border-[#e0ecf8] rounded-2xl px-4 py-3 text-[#1d3e6e] font-bold focus:border-[#1CB0F6] outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b87a8] mb-1 block">방 코드</label>
              <input
                value={roomId}
                onChange={e => setRoomId(e.target.value)}
                placeholder="방 이름 (예: room1)"
                className="w-full border-2 border-[#e0ecf8] rounded-2xl px-4 py-3 text-[#1d3e6e] font-bold focus:border-[#1CB0F6] outline-none"
              />
            </div>
          </div>

          {error && <p className="text-[#FF4B4B] text-sm mb-3 font-semibold">{error}</p>}

          <button
            onClick={joinRoom}
            disabled={!playerName.trim()}
            className="w-full max-w-xs bg-[#1CB0F6] hover:bg-[#18a0dc] text-white font-black text-xl rounded-2xl py-4 shadow-[0_6px_0_#1280aa] active:shadow-[0_2px_0_#1280aa] active:translate-y-1 disabled:opacity-40 transition-all"
          >
            입장하기 →
          </button>
        </div>
      )}

      {/* ── WAITING ── */}
      {screen === "waiting" && room && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 z-10">
          <div className="bg-white rounded-3xl shadow-xl border border-[#e0ecf8] p-8 w-full max-w-sm">
            <div className="text-center mb-6">
              <div className="text-4xl mb-2">🎮</div>
              <h2 className="text-xl font-black text-[#1d3e6e]">방 코드: <span className="text-[#1CB0F6]">{room.roomId}</span></h2>
              <button
                onClick={() => {
                  const url = `${window.location.origin}/multi?room=${encodeURIComponent(room.roomId)}`;
                  navigator.clipboard.writeText(url).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  });
                }}
                className="mt-2 w-full flex items-center justify-center gap-2 bg-[#f0f8ff] hover:bg-[#e0f0ff] border-2 border-[#1CB0F6] text-[#1CB0F6] font-bold text-sm rounded-xl py-2 transition-all"
              >
                {copied ? "✅ 복사됨!" : "🔗 초대 링크 복사"}
              </button>
            </div>

            <div className="space-y-2 mb-6">
              {Object.values(room.players).map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-3 bg-[#f7f9fc] rounded-xl">
                  <div className="w-4 h-4 rounded-full" style={{ background: p.color }} />
                  <span className="font-bold text-[#1d3e6e]">{p.name}</span>
                  {p.id === room.hostId && <span className="text-xs bg-[#FF9600] text-white px-2 py-0.5 rounded-full font-bold">방장</span>}
                  {p.id === myId && <span className="text-xs text-[#6b87a8]">(나)</span>}
                </div>
              ))}
              {Object.keys(room.players).length < 4 && (
                <div className="flex items-center gap-3 p-3 border-2 border-dashed border-[#e0ecf8] rounded-xl">
                  <div className="w-4 h-4 rounded-full bg-[#e0ecf8]" />
                  <span className="text-[#b0c4d8] text-sm">대기 중...</span>
                </div>
              )}
            </div>

            {isHost ? (
              <button
                onClick={startGame}
                className="w-full bg-[#58CC02] text-white font-black text-lg rounded-2xl py-3 shadow-[0_5px_0_#3a8c00] active:shadow-[0_2px_0_#3a8c00] active:translate-y-0.5 transition-all"
              >
                게임 시작! 🚀
              </button>
            ) : (
              <p className="text-center text-[#6b87a8] font-semibold">방장이 게임을 시작하길 기다리는 중...</p>
            )}
          </div>
        </div>
      )}

      {/* ── HUD (playing) ── */}
      {screen === "playing" && me && (
        <div className="w-full max-w-[520px] flex items-center justify-between px-4 pt-3 pb-1">
          <div className="flex gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <span key={i} className={`text-xl ${i < (me as PlayerState).lives ? "opacity-100" : "opacity-20"}`}>❤️</span>
            ))}
          </div>
          <div className="h-6">
            {(me as PlayerState).combo >= 2 && (
              <span className="bg-[#FF9600] text-white text-xs font-black px-3 py-1 rounded-full animate-bounce shadow">
                🔥 {(me as PlayerState).combo}x COMBO
              </span>
            )}
          </div>
          <div className="bg-white border border-[#e0ecf8] rounded-xl px-3 py-1 shadow-sm">
            <span className="text-[#1CB0F6] font-black text-lg">{(me as PlayerState).score}</span>
            <span className="text-[#6b87a8] text-xs ml-1">점</span>
          </div>
        </div>
      )}

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className={`cursor-pointer max-w-full ${screen !== "playing" ? "invisible h-0" : ""}`}
        onClick={shoot}
      />

      {/* FIRE button */}
      {screen === "playing" && (
        <button
          onClick={shoot}
          disabled={!canShoot}
          className="mt-1 mb-4 w-full max-w-[280px] bg-[#FF4B4B] hover:bg-[#e63c3c]
            text-white font-black text-xl rounded-2xl py-4
            shadow-[0_6px_0_#b52222] active:shadow-[0_2px_0_#b52222] active:translate-y-1
            disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
            transition-all duration-100"
        >
          {canShoot ? "FIRE! 💥" : cooldownMs > 0 ? `재장전 ${(cooldownMs / 1000).toFixed(1)}s` : "FIRE! 💥"}
        </button>
      )}
    </div>
  );
}
