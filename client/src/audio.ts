/**
 * Áudio do jogo, todo sintetizado com Web Audio (sem arquivos de som):
 * taco, choque das bolas, tabela, caçapa, avisos e música procedural de boteco.
 * (Base reaproveitada do Plasoft Superkart.)
 *
 * Sons da mesa são posicionados: lado esquerdo/direito em relação à câmera.
 */

export type Sfx =
  | "cue"
  | "ball"
  | "rail"
  | "pocket"
  | "foul"
  | "turn"
  | "myTurn"
  | "group"
  | "win"
  | "lose"
  | "place"
  | "tick"
  | "chalk"
  | "click";

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
}

const STORAGE_KEY = "sinuca-audio";

function loadVolumes(): Volumes {
  const v: Volumes = { master: 0.8, music: 0.45, sfx: 0.9 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    for (const k of ["master", "music", "sfx"] as const) {
      if (typeof saved?.[k] === "number") v[k] = Math.max(0, Math.min(1, saved[k]));
    }
  } catch {
    /* padrão */
  }
  return v;
}

let volumes = loadVolumes();
let ctx: AudioContext | null = null;
let masterGain: GainNode;
let musicGain: GainNode;
let sfxGain: GainNode;
let noiseBuffer: AudioBuffer;

/** Ouvinte (câmera): posição e direção para os sons posicionados. */
const listener = { x: 0, z: 0, heading: 0, active: false };

// ------------------------------------------------------------------ inicialização

/** Cria/destrava o contexto de áudio. Precisa ser chamado num clique/tecla (regra dos navegadores). */
export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    masterGain = ctx.createGain();
    // Compressor no final: evita estourar quando vários sons tocam juntos
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    masterGain.connect(comp).connect(ctx.destination);
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    noiseBuffer = makeNoise(ctx);
    applyVolumes();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

function makeNoise(c: AudioContext) {
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  masterGain.gain.setTargetAtTime(volumes.master, t, 0.02);
  musicGain.gain.setTargetAtTime(volumes.music * 0.5, t, 0.02);
  sfxGain.gain.setTargetAtTime(volumes.sfx, t, 0.02);
}

export function getVolumes(): Volumes {
  return { ...volumes };
}

export function setVolumes(v: Partial<Volumes>) {
  volumes = { ...volumes, ...v };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(volumes));
  } catch {
    /* tudo bem */
  }
  applyVolumes();
}

export function setListener(x: number, z: number, heading: number, active = true) {
  listener.x = x;
  listener.z = z;
  listener.heading = heading;
  listener.active = active;
}

// ------------------------------------------------------------------ blocos de síntese

interface Out {
  node: AudioNode;
  t: number;
}

/** Saída de um efeito: ganho + pan (posicionado se tiver x/z). */
function output(volume: number, pos?: { x: number; z: number }): Out | null {
  if (!ctx) return null;
  let gain = volume;
  let pan = 0;
  if (pos && listener.active) {
    const dx = pos.x - listener.x;
    const dz = pos.z - listener.z;
    const d = Math.hypot(dx, dz);
    if (d > 30) return null;
    gain *= 1 / (1 + d / 4);
    // Lado: produto com o vetor "direita" do ouvinte
    const rx = Math.cos(listener.heading);
    const rz = -Math.sin(listener.heading);
    pan = d > 0.5 ? Math.max(-0.85, Math.min(0.85, -(dx * rx + dz * rz) / d)) : 0;
  }
  if (gain < 0.01) return null;
  const g = ctx.createGain();
  g.gain.value = gain;
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  g.connect(p).connect(sfxGain);
  return { node: g, t: ctx.currentTime };
}

/** Tom com envelope e glissando. */
function tone(
  out: Out,
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; to?: number; at?: number; vol?: number; attack?: number; vibrato?: number } = {},
) {
  const c = ctx!;
  const start = out.t + (opts.at ?? 0);
  const osc = c.createOscillator();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, start);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), start + dur);
  if (opts.vibrato) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 9;
    lg.gain.value = opts.vibrato;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(start);
    lfo.stop(start + dur + 0.05);
  }
  const g = c.createGain();
  const v = opts.vol ?? 0.3;
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(v, start + a);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(out.node);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Ruído filtrado com envelope (whoosh, batida, chiado). */
function noise(
  out: Out,
  dur: number,
  opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; at?: number; vol?: number; attack?: number } = {},
) {
  const c = ctx!;
  const start = out.t + (opts.at ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = opts.type ?? "bandpass";
  f.frequency.setValueAtTime(opts.freq ?? 1000, start);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  const v = opts.vol ?? 0.3;
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(v, start + a);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(out.node);
  src.start(start, Math.random());
  src.stop(start + dur + 0.05);
}

// ------------------------------------------------------------------ efeitos

const RECIPES: Record<Sfx, (o: Out, strength: number) => void> = {
  cue: (o, s) => {
    // Couro do taco na branca: "toc" seco, mais forte quanto maior a força
    const v = 0.25 + Math.min(1, s) * 0.55;
    tone(o, 1900, 0.025, { type: "triangle", vol: 0.35 * v });
    noise(o, 0.05, { freq: 2600, q: 3, vol: 0.5 * v });
    tone(o, 240, 0.08, { to: 120, vol: 0.25 * v });
  },
  ball: (o, s) => {
    // Clique de marfim: curto e agudo, volume pela velocidade do choque
    const v = Math.min(1, 0.08 + s / 3.2);
    const f = 3300 + Math.random() * 700;
    tone(o, f, 0.035, { type: "sine", vol: 0.55 * v });
    tone(o, f * 1.52, 0.02, { type: "sine", vol: 0.25 * v });
    noise(o, 0.025, { type: "highpass", freq: 4500, vol: 0.3 * v });
  },
  rail: (o, s) => {
    // Borracha da tabela: "tum" abafado
    const v = Math.min(1, 0.1 + s / 3);
    tone(o, 160, 0.09, { to: 90, vol: 0.5 * v });
    noise(o, 0.07, { type: "lowpass", freq: 600, vol: 0.4 * v });
  },
  pocket: (o) => {
    // Cai na caçapa e rola pela canaleta
    tone(o, 220, 0.12, { to: 110, vol: 0.45 });
    noise(o, 0.1, { type: "lowpass", freq: 900, vol: 0.35 });
    for (let i = 0; i < 5; i++) tone(o, 180 - i * 12, 0.06, { type: "triangle", vol: 0.16 - i * 0.025, at: 0.14 + i * 0.09 });
    noise(o, 0.5, { type: "bandpass", freq: 400, q: 2, vol: 0.12, at: 0.15, attack: 0.05 });
  },
  foul: (o) => {
    tone(o, 233, 0.22, { type: "square", vol: 0.14 });
    tone(o, 175, 0.4, { type: "square", vol: 0.14, at: 0.2 });
  },
  turn: (o) => tone(o, 660, 0.15, { type: "triangle", vol: 0.15 }),
  myTurn: (o) => {
    tone(o, 784, 0.12, { type: "triangle", vol: 0.25 });
    tone(o, 1175, 0.25, { type: "triangle", vol: 0.25, at: 0.1 });
  },
  group: (o) => {
    [523, 659, 784].forEach((f, i) => tone(o, f, 0.18, { type: "triangle", vol: 0.2, at: i * 0.08 }));
  },
  win: (o) => {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(o, f, i === notes.length - 1 ? 0.8 : 0.16, { type: "square", vol: 0.15, at: i * 0.13 }));
    notes.forEach((f, i) => tone(o, f / 2, 0.2, { type: "triangle", vol: 0.2, at: i * 0.13 }));
  },
  lose: (o) => {
    [392, 370, 349, 330].forEach((f, i) => tone(o, f, i === 3 ? 0.9 : 0.3, { type: "triangle", vol: 0.22, at: i * 0.32, vibrato: i === 3 ? 8 : 0 }));
  },
  place: (o) => {
    tone(o, 500, 0.06, { to: 260, vol: 0.25 });
    noise(o, 0.05, { type: "lowpass", freq: 800, vol: 0.2 });
  },
  tick: (o) => tone(o, 1250, 0.05, { type: "square", vol: 0.08 }),
  chalk: (o) => noise(o, 0.18, { freq: 3200, to: 1800, q: 1.2, vol: 0.12, attack: 0.03 }),
  click: (o) => tone(o, 900, 0.04, { type: "triangle", vol: 0.12 }),
};

/** Toca um efeito. Com `pos`, é posicionado em relação ao meu kart. */
export function playSfx(name: Sfx, opts: { pos?: { x: number; z: number }; volume?: number; strength?: number } = {}) {
  if (!ctx || ctx.state !== "running") return;
  const out = output(opts.volume ?? 1, opts.pos);
  if (!out) return;
  RECIPES[name](out, opts.strength ?? 10);
}

// ------------------------------------------------------------------ música procedural

type MusicMode = "off" | "lobby" | "game";
let musicMode: MusicMode = "off";
let nextStepTime = 0;
let step = 0;
let schedulerTimer = 0;

// Progressão em Dó maior: C - Am - F - G (notas MIDI da raiz)
const CHORDS = [
  [48, 52, 55],
  [45, 48, 52],
  [41, 45, 48],
  [43, 47, 50],
];
// Melodia de 32 passos (semicolcheias) na escala, -1 = pausa
const LEAD = [72, -1, 76, 79, 81, -1, 79, 76, 74, -1, 76, -1, 72, -1, 69, -1, 72, -1, 76, 79, 84, -1, 83, 81, 79, -1, 76, 74, 76, -1, -1, -1];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function musicNote(freq: number, time: number, dur: number, type: OscillatorType, vol: number) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(vol, time + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(g).connect(musicGain);
  osc.start(time);
  osc.stop(time + dur + 0.05);
}

function musicDrum(time: number, kind: "kick" | "hat" | "snare", vol: number) {
  const c = ctx!;
  if (kind === "kick") {
    const osc = c.createOscillator();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.15);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    osc.connect(g).connect(musicGain);
    osc.start(time);
    osc.stop(time + 0.25);
    return;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const f = c.createBiquadFilter();
  f.type = kind === "hat" ? "highpass" : "bandpass";
  f.frequency.value = kind === "hat" ? 7000 : 1800;
  const g = c.createGain();
  const dur = kind === "hat" ? 0.04 : 0.14;
  g.gain.setValueAtTime(vol, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(f).connect(g).connect(musicGain);
  src.start(time, Math.random());
  src.stop(time + dur + 0.02);
}

function scheduleStep(time: number, i: number) {
  const race = musicMode === "game";
  const bar = Math.floor(i / 16) % 4;
  const s16 = i % 16;
  const chord = CHORDS[bar];
  const stepDur = 60 / (race ? 104 : 92) / 4;

  if (race) {
    // Partida: groove de boteco, baixinho para não atrapalhar a concentração
    if (s16 === 0 || s16 === 10) musicDrum(time, "kick", 0.3);
    if (s16 === 4 || s16 === 12) musicDrum(time, "snare", 0.07);
    if (s16 % 4 === 2) musicDrum(time, "hat", 0.035);
    if (s16 === 0 || s16 === 6 || s16 === 8 || s16 === 14) musicNote(midi(chord[0] - 12 + (s16 >= 8 ? 7 : 0)), time, stepDur * 2.5, "triangle", 0.2);
    if (s16 === 2 || s16 === 10) for (const nn of chord) musicNote(midi(nn + 12), time, stepDur * 1.5, "sine", 0.04);
    const n = LEAD[i % 32];
    if (n > 0 && bar % 2 === 1 && s16 % 2 === 0) musicNote(midi(n), time, stepDur * 2.5, "sine", 0.05);
  } else {
    // Lobby: arpejo tranquilo
    if (s16 % 2 === 0) musicNote(midi(chord[(s16 / 2) % 3] + 12), time, stepDur * 3, "triangle", 0.09);
    if (s16 === 0) musicNote(midi(chord[0] - 12), time, stepDur * 14, "sine", 0.22);
    if (s16 % 8 === 4) musicDrum(time, "hat", 0.03);
  }
  return stepDur;
}

function scheduler() {
  if (!ctx || musicMode === "off") return;
  while (nextStepTime < ctx.currentTime + 0.15) {
    nextStepTime += scheduleStep(nextStepTime, step++);
  }
}

export function setMusic(mode: MusicMode) {
  if (mode === musicMode) return;
  musicMode = mode;
  clearInterval(schedulerTimer);
  if (!ctx || mode === "off") return;
  step = 0;
  nextStepTime = ctx.currentTime + 0.1;
  schedulerTimer = window.setInterval(scheduler, 40);
}
