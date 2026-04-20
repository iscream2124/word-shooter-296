export interface WordItem {
  english: string;
  korean: string;
}

export interface SegmentSlot {
  word: WordItem;
  isCorrect: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  score: number;
  lives: number;
  combo: number;
  hasBulletInFlight: boolean;  // visual: bullet is traveling
  cooldownUntil: number;       // epoch ms — cannot shoot before this
  color: string;
  slot: number;
}

export interface RoomState {
  roomId: string;
  hostId: string;
  phase: "lobby" | "playing" | "result";
  players: Record<string, PlayerState>;
  angle: number;
  rpm: number;
  gameTime: number;
  currentWord: WordItem | null;
  segments: SegmentSlot[];
  winnerId?: string;
}

export interface ShotResult {
  shooterId: string;
  isCorrect: boolean;
  scoreDelta: number;
  newScores: Record<string, { score: number; lives: number; combo: number }>;
  nextWord: WordItem | null;
  nextSegments: SegmentSlot[];
}
