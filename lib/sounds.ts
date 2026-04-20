let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function gain(ac: AudioContext, value: number, when = 0, duration = 0.3) {
  const g = ac.createGain();
  g.gain.setValueAtTime(value, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + duration);
  g.connect(ac.destination);
  return g;
}

/** 대포 발사 — 저음 퍽 + 노이즈 */
export function playFire() {
  const ac = getCtx();
  const t = ac.currentTime;

  // Body thud
  const osc = ac.createOscillator();
  const g = gain(ac, 0.6, t, 0.18);
  osc.type = "sine";
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.18);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + 0.18);

  // Noise burst
  const bufLen = ac.sampleRate * 0.08;
  const buf = ac.createBuffer(1, bufLen, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.3;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const ng = gain(ac, 0.4, t, 0.08);
  src.connect(ng);
  src.start(t);
}

/** 정답 — 밝은 상승 멜로디 */
export function playCorrect(combo = 1) {
  const ac = getCtx();
  const t = ac.currentTime;
  const notes = combo >= 3
    ? [523, 659, 784, 1047]   // combo: do mi sol do
    : [523, 659, 784];         // normal: do mi sol

  notes.forEach((freq, i) => {
    const osc = ac.createOscillator();
    const g = gain(ac, 0.25, t + i * 0.09, 0.18);
    osc.type = "triangle";
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(t + i * 0.09);
    osc.stop(t + i * 0.09 + 0.2);
  });
}

/** 오답 — 낮은 버저 */
export function playWrong() {
  const ac = getCtx();
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = gain(ac, 0.35, t, 0.35);
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(110, t + 0.35);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + 0.35);
}

/** 단어 변경 — 중립 스쳐가는 소리 */
export function playWordChange() {
  const ac = getCtx();
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = gain(ac, 0.18, t, 0.25);
  osc.type = "sine";
  osc.frequency.setValueAtTime(600, t);
  osc.frequency.exponentialRampToValueAtTime(300, t + 0.25);
  osc.connect(g);
  osc.start(t);
  osc.stop(t + 0.25);
}

/** 게임 오버 — 하강 화음 */
export function playGameOver() {
  const ac = getCtx();
  const t = ac.currentTime;
  [261, 220, 185, 147].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const g = gain(ac, 0.2, t + i * 0.18, 0.4);
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(t + i * 0.18);
    osc.stop(t + i * 0.18 + 0.4);
  });
}

/** 게임 시작 */
export function playStart() {
  const ac = getCtx();
  const t = ac.currentTime;
  [392, 523, 659].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const g = gain(ac, 0.2, t + i * 0.1, 0.15);
    osc.type = "triangle";
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(t + i * 0.1);
    osc.stop(t + i * 0.1 + 0.18);
  });
}
