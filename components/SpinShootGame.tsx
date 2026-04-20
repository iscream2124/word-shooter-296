"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { WORD_LIST, shuffle, getWrongOptions, WordItem } from "@/data/words";

const WHEEL_RADIUS = 160;
const CANNON_Y = 510;
const BULLET_SPEED = 6;
const SEGMENT_COUNT = 6;
const BASE_RPM = 0.22;
const MAX_RPM = 1.8;
const TIME_RPM_PER_SEC = 0.012; // +0.012 RPM every second

interface Bullet { x: number; y: number }
interface SegmentItem { word: WordItem; isCorrect: boolean }
interface ImageCache { [word: string]: string }

// ─── Realistic cannon draw ────────────────────────────────────────────────────
function drawCannon(ctx: CanvasRenderingContext2D, cx: number, baseY: number) {
  // Ground shadow
  const shadow = ctx.createRadialGradient(cx, baseY + 2, 2, cx, baseY + 2, 60);
  shadow.addColorStop(0, "rgba(0,0,0,0.45)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 4, 58, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = shadow;
  ctx.fill();

  // Wheels
  for (const wx of [cx - 36, cx + 36]) {
    // Wheel outer
    const wGrad = ctx.createRadialGradient(wx - 3, baseY - 6, 2, wx, baseY, 16);
    wGrad.addColorStop(0, "#8b6914");
    wGrad.addColorStop(0.5, "#5a420a");
    wGrad.addColorStop(1, "#2a1f05");
    ctx.beginPath();
    ctx.arc(wx, baseY, 16, 0, Math.PI * 2);
    ctx.fillStyle = wGrad;
    ctx.fill();
    ctx.strokeStyle = "#3d2e06";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Tire rim
    ctx.beginPath();
    ctx.arc(wx, baseY, 10, 0, Math.PI * 2);
    ctx.fillStyle = "#1a1208";
    ctx.fill();
    // Spokes
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(a) * 3, baseY + Math.sin(a) * 3);
      ctx.lineTo(wx + Math.cos(a) * 13, baseY + Math.sin(a) * 13);
      ctx.strokeStyle = "#7a5a10";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Hub
    ctx.beginPath();
    ctx.arc(wx, baseY, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#c8901a";
    ctx.fill();
  }

  // Axle
  const axleGrad = ctx.createLinearGradient(cx - 36, baseY - 3, cx - 36, baseY + 3);
  axleGrad.addColorStop(0, "#888");
  axleGrad.addColorStop(1, "#444");
  ctx.beginPath();
  ctx.rect(cx - 36, baseY - 3, 72, 6);
  ctx.fillStyle = axleGrad;
  ctx.fill();

  // Carriage body (trapezoid)
  ctx.beginPath();
  ctx.moveTo(cx - 44, baseY - 2);
  ctx.lineTo(cx + 44, baseY - 2);
  ctx.lineTo(cx + 28, baseY - 22);
  ctx.lineTo(cx - 28, baseY - 22);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(cx, baseY - 22, cx, baseY - 2);
  bodyGrad.addColorStop(0, "#5a7a3a");
  bodyGrad.addColorStop(0.4, "#3d5a28");
  bodyGrad.addColorStop(1, "#2a3d1a");
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = "#1a2a10";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Barrel — cylindrical, angled slightly
  const bx = cx;
  const by = baseY - 26;
  const barrelLen = 80;

  // Barrel body gradient (metallic dark iron)
  const barrelGrad = ctx.createLinearGradient(bx - 14, by, bx + 14, by);
  barrelGrad.addColorStop(0, "#1a1a1a");
  barrelGrad.addColorStop(0.25, "#555");
  barrelGrad.addColorStop(0.5, "#888");
  barrelGrad.addColorStop(0.75, "#4a4a4a");
  barrelGrad.addColorStop(1, "#111");

  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-Math.PI / 2); // pointing up

  // Barrel main
  ctx.beginPath();
  ctx.rect(-12, -barrelLen + 4, 24, barrelLen);
  ctx.fillStyle = barrelGrad;
  ctx.fill();

  // Barrel bands (decorative rings)
  for (const ringY of [-barrelLen + 8, -barrelLen * 0.55, -barrelLen * 0.2]) {
    const ringGrad = ctx.createLinearGradient(-13, 0, 13, 0);
    ringGrad.addColorStop(0, "#222");
    ringGrad.addColorStop(0.3, "#777");
    ringGrad.addColorStop(0.6, "#999");
    ringGrad.addColorStop(1, "#333");
    ctx.beginPath();
    ctx.rect(-13, ringY, 26, 7);
    ctx.fillStyle = ringGrad;
    ctx.fill();
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Muzzle flare (wider end)
  const muzzleGrad = ctx.createLinearGradient(-15, 0, 15, 0);
  muzzleGrad.addColorStop(0, "#111");
  muzzleGrad.addColorStop(0.4, "#666");
  muzzleGrad.addColorStop(0.6, "#888");
  muzzleGrad.addColorStop(1, "#222");
  ctx.beginPath();
  ctx.rect(-15, -barrelLen + 4, 30, 12);
  ctx.fillStyle = muzzleGrad;
  ctx.fill();

  // Muzzle bore (dark hole)
  ctx.beginPath();
  ctx.ellipse(0, -barrelLen + 4, 8, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#050505";
  ctx.fill();
  ctx.strokeStyle = "#333";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Highlight shine on barrel
  ctx.beginPath();
  ctx.rect(-2, -barrelLen + 14, 4, barrelLen - 20);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fill();

  ctx.restore();

  // Pivot pin
  const pinGrad = ctx.createRadialGradient(bx - 2, by - 2, 1, bx, by, 8);
  pinGrad.addColorStop(0, "#ccc");
  pinGrad.addColorStop(1, "#444");
  ctx.beginPath();
  ctx.arc(bx, by, 8, 0, Math.PI * 2);
  ctx.fillStyle = pinGrad;
  ctx.fill();
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ─── Bullet ───────────────────────────────────────────────────────────────────
function drawBullet(ctx: CanvasRenderingContext2D, b: Bullet) {
  // Trail
  const trail = ctx.createLinearGradient(b.x, b.y + 20, b.x, b.y);
  trail.addColorStop(0, "rgba(255,107,53,0)");
  trail.addColorStop(1, "rgba(255,107,53,0.5)");
  ctx.beginPath();
  ctx.rect(b.x - 3, b.y, 6, 20);
  ctx.fillStyle = trail;
  ctx.fill();

  // Ball
  const ballGrad = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, 7);
  ballGrad.addColorStop(0, "#ffcc80");
  ballGrad.addColorStop(0.4, "#ff6b35");
  ballGrad.addColorStop(1, "#8b2200");
  ctx.beginPath();
  ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = ballGrad;
  ctx.shadowColor = "#ff6b35";
  ctx.shadowBlur = 16;
  ctx.fill();
  ctx.shadowBlur = 0;
}

export default function SpinShootGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgCacheRef = useRef<ImageCache>({});
  const loadingRef = useRef<Set<string>>(new Set());

  const stateRef = useRef({
    angle: 0,
    rpm: BASE_RPM,
    bullet: null as Bullet | null,
    segments: [] as SegmentItem[],
    currentWord: null as WordItem | null,
    score: 0,
    lives: 3,
    combo: 0,
    phase: "idle" as "idle" | "playing" | "result",
    flash: null as { color: string; ttl: number } | null,
    message: null as { text: string; ttl: number; color: string } | null,
    canShoot: true,
    wordQueue: [] as WordItem[],
    wordImage: null as HTMLImageElement | null,
    imageLoading: false,
    gameTime: 0, // seconds elapsed since game start
  });
  const rafRef = useRef<number>(0);

  const [display, setDisplay] = useState({
    score: 0,
    lives: 3,
    combo: 0,
    currentWord: null as WordItem | null,
    phase: "idle" as "idle" | "playing" | "result",
    canShoot: true,
    imageLoading: false,
  });

  const fetchImage = useCallback(async (word: string): Promise<string | null> => {
    if (imgCacheRef.current[word]) return imgCacheRef.current[word];
    if (loadingRef.current.has(word)) return null;
    loadingRef.current.add(word);
    try {
      const res = await fetch(`/api/image?word=${encodeURIComponent(word)}`);
      const data = await res.json();
      if (data.dataUrl) {
        imgCacheRef.current[word] = data.dataUrl;
        loadingRef.current.delete(word);
        return data.dataUrl;
      }
    } catch (e) { console.error(e); }
    loadingRef.current.delete(word);
    return null;
  }, []);

  const prefetchWords = useCallback((words: WordItem[]) => {
    for (const w of words.slice(0, 3)) {
      if (!imgCacheRef.current[w.english] && !loadingRef.current.has(w.english)) {
        fetchImage(w.english);
      }
    }
  }, [fetchImage]);

  const buildSegments = useCallback((correct: WordItem) => {
    const wrongs = getWrongOptions(correct, WORD_LIST, SEGMENT_COUNT - 1);
    return shuffle([
      { word: correct, isCorrect: true },
      ...wrongs.map((w) => ({ word: w, isCorrect: false })),
    ]);
  }, []);

  const loadWordImage = useCallback(async (word: WordItem) => {
    const s = stateRef.current;
    s.imageLoading = true;
    s.wordImage = null;
    setDisplay((d) => ({ ...d, imageLoading: true }));
    const dataUrl = await fetchImage(word.english);
    if (dataUrl && stateRef.current.currentWord?.english === word.english) {
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        if (stateRef.current.currentWord?.english === word.english) {
          stateRef.current.wordImage = img;
          stateRef.current.imageLoading = false;
          setDisplay((d) => ({ ...d, imageLoading: false }));
        }
      };
    } else {
      s.imageLoading = false;
      setDisplay((d) => ({ ...d, imageLoading: false }));
    }
  }, [fetchImage]);

  const nextWord = useCallback(async () => {
    const s = stateRef.current;
    if (s.wordQueue.length === 0) s.wordQueue = shuffle([...WORD_LIST]);
    const word = s.wordQueue.shift()!;
    s.currentWord = word;
    s.segments = buildSegments(word);
    s.canShoot = true;
    setDisplay((d) => ({ ...d, currentWord: word, canShoot: true }));
    prefetchWords(s.wordQueue);
    await loadWordImage(word);
  }, [buildSegments, loadWordImage, prefetchWords]);

  const startGame = useCallback(async () => {
    const s = stateRef.current;
    Object.assign(s, {
      score: 0, lives: 3, combo: 0, angle: 0, rpm: BASE_RPM, gameTime: 0,
      bullet: null, flash: null, message: null, phase: "playing", wordImage: null,
      wordQueue: shuffle([...WORD_LIST]),
    });
    setDisplay({ score: 0, lives: 3, combo: 0, currentWord: null, phase: "playing", canShoot: true, imageLoading: true });
    await nextWord();
  }, [nextWord]);

  const shoot = useCallback(() => {
    const s = stateRef.current;
    if (!s.canShoot || s.phase !== "playing" || s.bullet) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    s.bullet = { x: canvas.width / 2, y: CANNON_Y - 26 };
    s.canShoot = false;
    setDisplay((d) => ({ ...d, canShoot: false }));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        const s = stateRef.current;
        if (s.phase === "idle" || s.phase === "result") startGame();
        else shoot();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [startGame, shoot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const wheelY = 185;

    let last = performance.now();

    function drawBg() {
      ctx.fillStyle = "#f7f9fc";
      ctx.fillRect(0, 0, W, H);
      // Subtle dot grid
      ctx.fillStyle = "#d8e4f0";
      for (let y = 0; y < H; y += 28)
        for (let x = 0; x < W; x += 28) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
    }

    function drawWheel(angle: number, segments: SegmentItem[], flashColor: string | null) {
      const segAngle = (Math.PI * 2) / SEGMENT_COUNT;
      const palette = ["#58CC02","#1CB0F6","#FF9600","#FF4B4B","#CE82FF","#2B70C9"];

      // Drop shadow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.18)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.beginPath();
      ctx.arc(cx, wheelY, WHEEL_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();

      for (let i = 0; i < segments.length; i++) {
        const startA = angle + i * segAngle;
        const endA = startA + segAngle;
        const base = palette[i % palette.length];
        const isHit = flashColor && segments[i].isCorrect;

        ctx.beginPath();
        ctx.moveTo(cx, wheelY);
        ctx.arc(cx, wheelY, WHEEL_RADIUS, startA, endA);
        ctx.closePath();
        ctx.fillStyle = isHit ? flashColor! : base;
        ctx.fill();

        // Inner lighter band for depth
        ctx.beginPath();
        ctx.moveTo(cx, wheelY);
        ctx.arc(cx, wheelY, WHEEL_RADIUS - 6, startA, endA);
        ctx.closePath();
        ctx.fillStyle = isHit ? flashColor! : base + "cc";
        ctx.fill();

        // Divider
        ctx.beginPath();
        ctx.moveTo(cx, wheelY);
        ctx.lineTo(cx + WHEEL_RADIUS * Math.cos(startA), wheelY + WHEEL_RADIUS * Math.sin(startA));
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Korean text
        const midA = startA + segAngle / 2;
        const tx = cx + (WHEEL_RADIUS * 0.65) * Math.cos(midA);
        const ty = wheelY + (WHEEL_RADIUS * 0.65) * Math.sin(midA);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(midA + Math.PI / 2);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0,0,0,0.3)";
        ctx.shadowBlur = 3;
        ctx.fillText(segments[i].word.korean, 0, 0);
        ctx.restore();
      }

      // Outer border ring
      ctx.beginPath();
      ctx.arc(cx, wheelY, WHEEL_RADIUS + 4, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, wheelY, WHEEL_RADIUS + 4, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Center hub
      const hubGrad = ctx.createRadialGradient(cx - 3, wheelY - 3, 2, cx, wheelY, 18);
      hubGrad.addColorStop(0, "#ffffff");
      hubGrad.addColorStop(1, "#c8d8e8");
      ctx.beginPath();
      ctx.arc(cx, wheelY, 18, 0, Math.PI * 2);
      ctx.fillStyle = hubGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Pointer arrow
      const py = wheelY + WHEEL_RADIUS + 12;
      ctx.beginPath();
      ctx.moveTo(cx - 12, py + 14);
      ctx.lineTo(cx + 12, py + 14);
      ctx.lineTo(cx, py);
      ctx.closePath();
      ctx.fillStyle = "#FF4B4B";
      ctx.shadowColor = "rgba(255,75,75,0.4)";
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    function drawWordImage(img: HTMLImageElement | null, loading: boolean, word: WordItem | null) {
      const imgSize = 108;
      const imgX = cx - imgSize / 2;
      const imgY = wheelY + WHEEL_RADIUS + 32;

      // Card shadow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.15)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgSize, imgSize, 16);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgSize, imgSize, 16);
      ctx.clip();

      if (img) {
        ctx.drawImage(img, imgX, imgY, imgSize, imgSize);
      } else {
        const bg = ctx.createLinearGradient(imgX, imgY, imgX + imgSize, imgY + imgSize);
        bg.addColorStop(0, "#e8f4fd");
        bg.addColorStop(1, "#ddf0ff");
        ctx.fillStyle = bg;
        ctx.fillRect(imgX, imgY, imgSize, imgSize);
        ctx.fillStyle = loading ? "#1CB0F6" : "#b0cfe8";
        ctx.font = `bold ${imgSize * 0.42}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(word?.english[0].toUpperCase() ?? "?", cx, imgY + imgSize / 2 - 8);
        ctx.fillStyle = "#1CB0F680";
        ctx.font = "10px sans-serif";
        ctx.fillText(loading ? "이미지 불러오는 중..." : "", cx, imgY + imgSize - 14);
      }
      ctx.restore();

      // Card border
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgSize, imgSize, 16);
      ctx.strokeStyle = "rgba(0,0,0,0.06)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawWordLabel(word: WordItem | null) {
      if (!word) return;
      const y = CANNON_Y - 58;
      ctx.textAlign = "center";
      // pill bg
      const tw = ctx.measureText(word.english.toUpperCase()).width;
      const pw = tw + 48;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.1)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, y - 20, pw, 38, 20);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(cx - pw / 2, y - 20, pw, 38, 20);
      ctx.strokeStyle = "#1CB0F6";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "#1d3e6e";
      ctx.font = "bold 22px monospace";
      ctx.letterSpacing = "3px";
      ctx.fillText(word.english.toUpperCase(), cx, y + 4);
      ctx.letterSpacing = "0px";
    }

    function drawMessage(msg: { text: string; ttl: number; color: string }) {
      const alpha = Math.min(1, msg.ttl / 30);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "bold 40px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = msg.color;
      ctx.shadowColor = msg.color;
      ctx.shadowBlur = 20;
      ctx.fillText(msg.text, cx, H / 2 - 20);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    function getHitSegment(angle: number, segments: SegmentItem[]): SegmentItem | null {
      const segAngle = (Math.PI * 2) / segments.length;
      const normalized = ((Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      return segments[Math.floor(normalized / segAngle) % segments.length];
    }

    function frame(now: number) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const s = stateRef.current;

      if (s.phase === "idle" || s.phase === "result") {
        rafRef.current = requestAnimationFrame(frame);
        return;
      }

      drawBg();

      // Time-based acceleration
      s.gameTime += dt;
      s.rpm = Math.min(BASE_RPM + s.gameTime * TIME_RPM_PER_SEC + s.score * 0.001, MAX_RPM);

      s.angle += (s.rpm * Math.PI * 2) / 60;

      if (s.bullet) {
        s.bullet.y -= BULLET_SPEED;
        const dist = Math.sqrt((s.bullet.x - cx) ** 2 + (s.bullet.y - wheelY) ** 2);
        if (dist <= WHEEL_RADIUS) {
          const hit = getHitSegment(s.angle, s.segments);
          if (hit) {
            if (hit.isCorrect) {
              s.combo++;
              const pts = 10 + (s.combo - 1) * 5;
              s.score += pts;
              s.flash = { color: "#58CC02", ttl: 22 };
              s.message = { text: `+${pts} 정답! 🎉`, color: "#58CC02", ttl: 60 };
              // rpm is now driven by gameTime + score in frame loop
            } else {
              s.combo = 0;
              s.lives--;
              s.flash = { color: "#FF4B4B", ttl: 22 };
              s.message = { text: "오답! ❌", color: "#FF4B4B", ttl: 60 };
            }
            setDisplay((d) => ({ ...d, score: s.score, lives: s.lives, combo: s.combo }));
            s.bullet = null;
            if (s.lives <= 0) {
              s.phase = "result";
              setDisplay((d) => ({ ...d, lives: 0, score: s.score, combo: 0, phase: "result" }));
            } else nextWord();
          }
        }
        if (s.bullet && s.bullet.y < wheelY - WHEEL_RADIUS - 20) {
          s.bullet = null;
          s.combo = 0;
          s.lives--;
          s.message = { text: "빗나감! 💨", color: "#FF9600", ttl: 60 };
          setDisplay((d) => ({ ...d, lives: s.lives, combo: s.combo }));
          if (s.lives <= 0) {
            s.phase = "result";
            setDisplay((d) => ({ ...d, lives: 0, score: s.score, combo: 0, phase: "result" }));
          } else nextWord();
        }
      }

      if (s.flash) { s.flash.ttl--; if (s.flash.ttl <= 0) s.flash = null; }
      if (s.message) { s.message.ttl--; if (s.message.ttl <= 0) s.message = null; }

      drawWheel(s.angle, s.segments, s.flash?.color ?? null);
      drawWordImage(s.wordImage, s.imageLoading, s.currentWord);
      drawCannon(ctx, cx, CANNON_Y);
      drawWordLabel(s.currentWord);
      if (s.bullet) drawBullet(ctx, s.bullet);
      if (s.message) drawMessage(s.message);

      void last;
      rafRef.current = requestAnimationFrame(frame);
    }

    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [nextWord]);

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="relative flex flex-col items-center min-h-screen bg-[#f7f9fc] select-none overflow-hidden">

      {/* ── LANDING ── */}
      {display.phase === "idle" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 z-10">
          {/* Background blobs */}
          <div className="absolute top-0 left-0 w-72 h-72 rounded-full bg-[#58CC02]/10 -translate-x-1/2 -translate-y-1/2 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#1CB0F6]/10 translate-x-1/2 translate-y-1/2 blur-3xl" />

          {/* Logo icon */}
          <div className="text-7xl mb-4 drop-shadow-lg animate-bounce">🎯</div>

          <h1 className="text-4xl font-black text-[#1d3e6e] tracking-tight mb-2">
            WORD SHOOTER
          </h1>
          <p className="text-[#6b87a8] text-base mb-8 text-center max-w-xs">
            이미지를 보고 올바른 뜻이 맞는 칸에 발사하세요!
          </p>

          {/* Feature pills */}
          <div className="flex gap-2 flex-wrap justify-center mb-8">
            {[
              { icon: "📸", text: "AI 실사 이미지" },
              { icon: "🔥", text: "콤보 보너스" },
              { icon: "⚡", text: "점점 빨라짐" },
            ].map(({ icon, text }) => (
              <span key={text} className="flex items-center gap-1.5 bg-white border border-[#e0ecf8] text-[#1d3e6e] text-sm font-semibold px-4 py-2 rounded-full shadow-sm">
                {icon} {text}
              </span>
            ))}
          </div>

          {/* Stat row */}
          <div className="flex gap-4 mb-8">
            {[
              { num: "50", label: "단어" },
              { num: "6", label: "보기" },
              { num: "3", label: "목숨" },
            ].map(({ num, label }) => (
              <div key={label} className="flex flex-col items-center bg-white rounded-2xl shadow-sm border border-[#e0ecf8] px-5 py-3">
                <span className="text-2xl font-black text-[#1CB0F6]">{num}</span>
                <span className="text-xs text-[#6b87a8] font-semibold">{label}</span>
              </div>
            ))}
          </div>

          {/* CTA Button */}
          <button
            onClick={startGame}
            className="relative w-full max-w-xs bg-[#58CC02] hover:bg-[#4db800] active:bg-[#45a800]
              text-white font-black text-xl rounded-2xl py-4 shadow-[0_6px_0_#3a8c00]
              active:shadow-[0_2px_0_#3a8c00] active:translate-y-1
              transition-all duration-100 tracking-wide"
          >
            시작하기!
          </button>
          <p className="mt-3 text-[#b0c4d8] text-sm">또는 스페이스바를 누르세요</p>
        </div>
      )}

      {/* ── RESULT ── */}
      {display.phase === "result" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 z-10">
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm" />
          <div className="relative flex flex-col items-center bg-white rounded-3xl shadow-xl border border-[#e0ecf8] px-10 py-10 w-full max-w-sm">
            <div className="text-6xl mb-3">{display.score >= 50 ? "🏆" : display.score >= 20 ? "🌟" : "💪"}</div>
            <h2 className="text-2xl font-black text-[#1d3e6e] mb-1">게임 종료!</h2>
            <p className="text-[#6b87a8] text-sm mb-6">수고하셨습니다</p>

            <div className="w-full bg-[#f0f8ff] rounded-2xl p-4 mb-6 text-center">
              <div className="text-5xl font-black text-[#1CB0F6]">{display.score}</div>
              <div className="text-[#6b87a8] text-sm font-semibold mt-1">최종 점수</div>
            </div>

            <button
              onClick={startGame}
              className="w-full bg-[#58CC02] hover:bg-[#4db800] active:bg-[#45a800]
                text-white font-black text-lg rounded-2xl py-4 shadow-[0_5px_0_#3a8c00]
                active:shadow-[0_2px_0_#3a8c00] active:translate-y-0.5
                transition-all duration-100"
            >
              다시 도전! 🔄
            </button>
          </div>
        </div>
      )}

      {/* ── HUD (playing) ── */}
      {display.phase === "playing" && (
        <div className="w-full max-w-[480px] flex items-center justify-between px-4 pt-3 pb-1">
          <div className="flex gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <span key={i} className={`text-2xl transition-all ${i < display.lives ? "text-red-500 drop-shadow" : "opacity-20"}`}>❤️</span>
            ))}
          </div>
          <div className="h-7">
            {display.combo >= 2 && (
              <span className="bg-[#FF9600] text-white text-xs font-black px-3 py-1 rounded-full animate-bounce shadow">
                🔥 {display.combo}x COMBO
              </span>
            )}
          </div>
          <div className="bg-white border border-[#e0ecf8] rounded-xl px-3 py-1 shadow-sm">
            <span className="text-[#1CB0F6] font-black text-lg">{display.score}</span>
            <span className="text-[#6b87a8] text-xs ml-1">점</span>
          </div>
        </div>
      )}

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={480}
        height={580}
        className={`cursor-pointer ${display.phase !== "playing" ? "invisible" : ""}`}
        onClick={() => shoot()}
      />

      {/* FIRE button */}
      {display.phase === "playing" && (
        <button
          onClick={shoot}
          disabled={!display.canShoot}
          className="mt-1 mb-6 w-full max-w-[300px] bg-[#FF4B4B] hover:bg-[#e63c3c] active:bg-[#cc3333]
            text-white font-black text-xl rounded-2xl py-4
            shadow-[0_6px_0_#b52222] active:shadow-[0_2px_0_#b52222] active:translate-y-1
            disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none disabled:translate-y-0
            transition-all duration-100"
        >
          FIRE! 💥
        </button>
      )}
    </div>
  );
}
