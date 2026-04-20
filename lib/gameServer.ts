import type { Server, Socket } from "socket.io";
import { WORD_LIST, shuffle, getWrongOptions } from "../data/words";
import type { RoomState, PlayerState, SegmentSlot, ShotResult, WordItem } from "./gameTypes";

const SEGMENT_COUNT = 6;
const BASE_RPM = 0.22;
const MAX_RPM = 1.8;
const TIME_RPM_PER_SEC = 0.012;
const WORD_TIMEOUT_MS = 20000;     // word advances every 20s
const SHOOT_COOLDOWN_MS = 1500;    // 1.5s between shots per player
const BULLET_TRAVEL_MS = 480;      // visual bullet travel time

const PLAYER_COLORS = ["#FF4B4B", "#1CB0F6", "#58CC02", "#FF9600"];

const rooms = new Map<string, RoomState>();
const tickIntervals = new Map<string, ReturnType<typeof setInterval>>();
const wordTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function buildSegments(correct: WordItem): SegmentSlot[] {
  const wrongs = getWrongOptions(correct, WORD_LIST, SEGMENT_COUNT - 1);
  return shuffle([
    { word: correct, isCorrect: true },
    ...wrongs.map((w) => ({ word: w, isCorrect: false })),
  ]);
}

function getHitSegment(angle: number, segments: SegmentSlot[]): SegmentSlot {
  const segAngle = (Math.PI * 2) / SEGMENT_COUNT;
  const normalized = ((Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return segments[Math.floor(normalized / segAngle) % segments.length];
}

function nextWord(room: RoomState): void {
  if (room.phase !== "playing") return;
  const word = shuffle([...WORD_LIST]).shift()!;
  room.currentWord = word;
  room.segments = buildSegments(word);
  // Reset bullet visuals, but NOT cooldown
  for (const p of Object.values(room.players)) {
    p.hasBulletInFlight = false;
  }
}

function getRoomPlayerCount(room: RoomState) {
  return Object.keys(room.players).length;
}

function startTick(io: Server, roomId: string) {
  if (tickIntervals.has(roomId)) return;
  let last = Date.now();
  const interval = setInterval(() => {
    const room = rooms.get(roomId);
    if (!room || room.phase !== "playing") return;
    const now = Date.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    room.gameTime += dt;
    room.rpm = Math.min(BASE_RPM + room.gameTime * TIME_RPM_PER_SEC, MAX_RPM);
    room.angle += room.rpm * Math.PI * 2 * dt;
    io.to(roomId).emit("tick", { angle: room.angle, rpm: room.rpm, gameTime: room.gameTime });
  }, 1000 / 30);
  tickIntervals.set(roomId, interval);
}

function stopTick(roomId: string) {
  const iv = tickIntervals.get(roomId);
  if (iv) { clearInterval(iv); tickIntervals.delete(roomId); }
  const to = wordTimeouts.get(roomId);
  if (to) { clearTimeout(to); wordTimeouts.delete(roomId); }
}

function scheduleWordTimeout(io: Server, roomId: string) {
  const existing = wordTimeouts.get(roomId);
  if (existing) clearTimeout(existing);
  const timeout = setTimeout(() => {
    const room = rooms.get(roomId);
    if (!room || room.phase !== "playing") return;
    nextWord(room);
    io.to(roomId).emit("wordChanged", {
      currentWord: room.currentWord,
      segments: room.segments,
      reason: "timeout",
    });
    scheduleWordTimeout(io, roomId);
  }, WORD_TIMEOUT_MS);
  wordTimeouts.set(roomId, timeout);
}

export function handleSocketConnection(io: Server, socket: Socket) {

  socket.on("join_room", ({ roomId, playerName }: { roomId: string; playerName: string }) => {
    let room = rooms.get(roomId);
    if (!room) {
      room = {
        roomId, hostId: socket.id, phase: "lobby",
        players: {}, angle: 0, rpm: BASE_RPM, gameTime: 0,
        currentWord: null, segments: [],
      };
      rooms.set(roomId, room);
    }
    if (room.phase === "playing" || room.phase === "result") {
      socket.emit("error", { message: "게임이 이미 진행 중입니다." });
      return;
    }
    const slot = getRoomPlayerCount(room);
    if (slot >= 4) { socket.emit("error", { message: "방이 꽉 찼습니다 (최대 4명)." }); return; }

    const player: PlayerState = {
      id: socket.id,
      name: playerName.slice(0, 12) || `Player ${slot + 1}`,
      score: 0, lives: 3, combo: 0,
      hasBulletInFlight: false,
      cooldownUntil: 0,
      color: PLAYER_COLORS[slot],
      slot,
    };
    room.players[socket.id] = player;
    socket.join(roomId);
    (socket as { roomId?: string }).roomId = roomId;
    io.to(roomId).emit("room_update", room);
  });

  socket.on("start_game", ({ roomId }: { roomId: string }) => {
    const room = rooms.get(roomId);
    if (!room || room.phase === "playing") return;
    if (room.hostId !== socket.id) { socket.emit("error", { message: "방장만 시작 가능합니다." }); return; }
    room.phase = "playing";
    room.gameTime = 0; room.angle = 0; room.rpm = BASE_RPM;
    for (const p of Object.values(room.players)) {
      p.score = 0; p.lives = 3; p.combo = 0;
      p.hasBulletInFlight = false; p.cooldownUntil = 0;
    }
    nextWord(room);
    startTick(io, roomId);
    scheduleWordTimeout(io, roomId);
    io.to(roomId).emit("room_update", room);
  });

  socket.on("shoot", ({ roomId }: { roomId: string }) => {
    const room = rooms.get(roomId);
    if (!room || room.phase !== "playing") return;
    const player = room.players[socket.id];
    if (!player || player.lives <= 0) return;

    const now = Date.now();
    // Block if on cooldown or bullet already in flight
    if (now < player.cooldownUntil || player.hasBulletInFlight) return;

    // Snapshot angle at fire moment for server-side hit detection
    const shotAngle = room.angle;
    player.hasBulletInFlight = true;

    // Tell everyone else to show the bullet animation
    socket.to(roomId).emit("player_shot", { shooterId: socket.id });

    // Resolve after bullet travel time
    setTimeout(() => {
      const room2 = rooms.get(roomId);
      if (!room2 || room2.phase !== "playing") return;
      const p = room2.players[socket.id];
      if (!p) return;

      p.hasBulletInFlight = false;
      p.cooldownUntil = Date.now() + SHOOT_COOLDOWN_MS;

      const hit = getHitSegment(shotAngle, room2.segments);
      let scoreDelta = 0;

      if (hit.isCorrect) {
        p.combo++;
        scoreDelta = 10 + (p.combo - 1) * 5;
        p.score += scoreDelta;
        // Word does NOT change — others can still shoot this word
      } else {
        p.combo = 0;
        p.lives--;
      }

      const result: ShotResult = {
        shooterId: socket.id,
        isCorrect: hit.isCorrect,
        scoreDelta,
        newScores: Object.fromEntries(
          Object.entries(room2.players).map(([id, pl]) => [id, { score: pl.score, lives: pl.lives, combo: pl.combo }])
        ),
        nextWord: null,      // word never changes on a hit
        nextSegments: [],
      };

      io.to(roomId).emit("shot_result", result);

      // Game over when all players are dead
      const allDead = Object.values(room2.players).every((pl) => pl.lives <= 0);
      if (allDead) {
        room2.phase = "result";
        stopTick(roomId);
        const winnerId = Object.entries(room2.players)
          .sort(([, a], [, b]) => b.score - a.score)[0]?.[0] ?? "";
        room2.winnerId = winnerId;
        io.to(roomId).emit("game_over", { players: room2.players, winnerId });
      }
    }, BULLET_TRAVEL_MS);
  });

  socket.on("restart", ({ roomId }: { roomId: string }) => {
    const room = rooms.get(roomId);
    if (!room || room.hostId !== socket.id) return;
    room.phase = "lobby";
    stopTick(roomId);
    io.to(roomId).emit("room_update", room);
  });

  socket.on("disconnect", () => {
    const roomId = (socket as { roomId?: string }).roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    delete room.players[socket.id];
    if (getRoomPlayerCount(room) === 0) { stopTick(roomId); rooms.delete(roomId); return; }
    if (room.hostId === socket.id) room.hostId = Object.keys(room.players)[0];
    Object.values(room.players).forEach((p, i) => { p.slot = i; });
    io.to(roomId).emit("room_update", room);
  });
}
