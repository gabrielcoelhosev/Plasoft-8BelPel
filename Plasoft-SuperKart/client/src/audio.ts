/**
 * Áudio do jogo, todo sintetizado com Web Audio (sem arquivos de som):
 * efeitos dos itens, batidas, contagem, voltas, motor do kart e música procedural.
 *
 * Sons dos outros karts são posicionados: volume pela distância e lado (esquerda/direita)
 * em relação ao meu kart.
 */

export type Sfx =
  | "pickup"
  | "roulette"
  | "itemReady"
  | "throw"
  | "banana"
  | "coffee"
  | "narguile"
  | "trello"
  | "shield"
  | "block"
  | "hit"
  | "hitTask"
  | "bump"
  | "cough"
  | "countdown"
  | "go"
  | "lap"
  | "finalLap"
  | "finish"
  | "warning"
  | "click";

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
}

const STORAGE_KEY = "psk-audio";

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

/** Ouvinte (meu kart): posição e direção para os sons posicionados. */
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
    if (d > 90) return null;
    gain *= 1 / (1 + d / 14);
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
  pickup: (o) => {
    [880, 1175, 1568, 2093].forEach((f, i) => tone(o, f, 0.12, { type: "triangle", at: i * 0.045, vol: 0.22 }));
    noise(o, 0.25, { type: "highpass", freq: 5000, vol: 0.06 });
  },
  roulette: (o) => tone(o, 1400 + Math.random() * 500, 0.035, { type: "square", vol: 0.05 }),
  itemReady: (o) => {
    tone(o, 1046, 0.1, { type: "triangle", vol: 0.25 });
    tone(o, 1568, 0.22, { type: "triangle", at: 0.08, vol: 0.25 });
  },
  throw: (o) => {
    noise(o, 0.35, { freq: 2500, to: 500, q: 2, vol: 0.4, attack: 0.03 });
    noise(o, 0.12, { type: "highpass", freq: 3000, vol: 0.12 }); // papel
  },
  banana: (o) => {
    tone(o, 320, 0.14, { to: 110, vol: 0.4 }); // ploc
    noise(o, 0.12, { type: "lowpass", freq: 900, vol: 0.18, at: 0.03 }); // squish
  },
  coffee: (o) => {
    // Golada + turbo subindo
    noise(o, 0.35, { type: "lowpass", freq: 500, to: 1400, q: 6, vol: 0.25, attack: 0.05 });
    tone(o, 160, 1.1, { type: "sawtooth", to: 700, vol: 0.12, at: 0.25, attack: 0.08 });
    noise(o, 1.0, { freq: 800, to: 3500, q: 1.5, vol: 0.25, at: 0.25, attack: 0.1 });
  },
  narguile: (o) => {
    // Borbulhas na água e depois a baforada
    for (let i = 0; i < 12; i++) {
      const f = 260 + Math.random() * 420;
      tone(o, f, 0.07, { to: f * 1.8, at: i * 0.055 + Math.random() * 0.02, vol: 0.16 });
    }
    noise(o, 1.4, { type: "lowpass", freq: 1800, to: 300, vol: 0.3, at: 0.6, attack: 0.15 });
  },
  trello: (o) => {
    noise(o, 0.3, { freq: 3000, to: 900, q: 2, vol: 0.3, attack: 0.02 });
    // "Ding" de notificação: task atribuída
    tone(o, 1318, 0.18, { type: "sine", vol: 0.28, at: 0.05 });
    tone(o, 1976, 0.35, { type: "sine", vol: 0.24, at: 0.16 });
  },
  shield: (o) => {
    // Rasga o envelope e estica a borracha
    noise(o, 0.12, { freq: 4000, to: 2500, q: 2, vol: 0.3 });
    tone(o, 180, 0.5, { type: "triangle", to: 520, vol: 0.25, at: 0.12, vibrato: 25 });
  },
  block: (o) => {
    // Item quicou na borracha e ela estourou: "boing" + "pá"
    tone(o, 220, 0.35, { type: "sine", to: 90, vol: 0.4, vibrato: 40 });
    noise(o, 0.08, { type: "highpass", freq: 2000, vol: 0.45, at: 0.18 });
  },
  hit: (o) => {
    tone(o, 120, 0.25, { to: 45, vol: 0.55 });
    noise(o, 0.2, { type: "lowpass", freq: 1200, vol: 0.35 });
    tone(o, 700, 0.9, { type: "triangle", to: 160, vol: 0.2, at: 0.08, vibrato: 60 }); // rodando
  },
  hitTask: (o) => {
    tone(o, 120, 0.25, { to: 45, vol: 0.5 });
    // Buzz de erro: nova task na sua mesa
    tone(o, 220, 0.18, { type: "square", vol: 0.14, at: 0.05 });
    tone(o, 185, 0.3, { type: "square", vol: 0.14, at: 0.22 });
    tone(o, 700, 0.8, { type: "triangle", to: 160, vol: 0.15, at: 0.1, vibrato: 60 });
  },
  bump: (o, s) => {
    const v = Math.min(1, 0.35 + s / 30);
    tone(o, 95, 0.22, { to: 40, vol: 0.6 * v });
    noise(o, 0.12, { type: "lowpass", freq: 700 + s * 30, vol: 0.4 * v });
    if (s > 18) noise(o, 0.25, { type: "highpass", freq: 2500, vol: 0.12, at: 0.02 }); // lataria
  },
  cough: (o) => {
    for (let i = 0; i < 3; i++) {
      noise(o, 0.16, { freq: 700 - i * 60, q: 0.8, vol: 0.75 - i * 0.12, at: i * 0.24, attack: 0.01 });
      tone(o, 190 - i * 15, 0.12, { type: "sawtooth", vol: 0.1, at: i * 0.24 });
    }
  },
  countdown: (o) => tone(o, 523, 0.22, { type: "square", vol: 0.18 }),
  go: (o) => {
    tone(o, 1046, 0.6, { type: "square", vol: 0.2 });
    tone(o, 1568, 0.6, { type: "triangle", vol: 0.15 });
  },
  lap: (o) => {
    tone(o, 784, 0.15, { type: "triangle", vol: 0.3 });
    tone(o, 1046, 0.3, { type: "triangle", vol: 0.3, at: 0.12 });
  },
  finalLap: (o) => {
    [784, 988, 1175, 1568].forEach((f, i) => tone(o, f, 0.22, { type: "square", vol: 0.16, at: i * 0.11 }));
  },
  finish: (o) => {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(o, f, i === notes.length - 1 ? 0.8 : 0.16, { type: "square", vol: 0.17, at: i * 0.13 }));
    notes.forEach((f, i) => tone(o, f / 2, 0.2, { type: "triangle", vol: 0.2, at: i * 0.13 }));
  },
  warning: (o) => tone(o, 1250, 0.09, { type: "square", vol: 0.12 }),
  click: (o) => tone(o, 900, 0.04, { type: "triangle", vol: 0.12 }),
};

/** Toca um efeito. Com `pos`, é posicionado em relação ao meu kart. */
export function playSfx(name: Sfx, opts: { pos?: { x: number; z: number }; volume?: number; strength?: number } = {}) {
  if (!ctx || ctx.state !== "running") return;
  const out = output(opts.volume ?? 1, opts.pos);
  if (!out) return;
  RECIPES[name](out, opts.strength ?? 10);
}

// ------------------------------------------------------------------ motor

let engine: { osc1: OscillatorNode; osc2: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; boost: GainNode; rumble: GainNode } | null = null;

function ensureEngine() {
  if (engine || !ctx) return engine;
  const c = ctx;
  const osc1 = c.createOscillator();
  osc1.type = "sawtooth";
  const osc2 = c.createOscillator();
  osc2.type = "square";
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 4;
  const gain = c.createGain();
  gain.gain.value = 0;
  const mix2 = c.createGain();
  mix2.gain.value = 0.5;
  osc1.connect(filter);
  osc2.connect(mix2).connect(filter);
  filter.connect(gain).connect(sfxGain);

  // Chiado do turbo
  const boostSrc = c.createBufferSource();
  boostSrc.buffer = noiseBuffer;
  boostSrc.loop = true;
  const bf = c.createBiquadFilter();
  bf.type = "bandpass";
  bf.frequency.value = 2200;
  bf.Q.value = 0.8;
  const boost = c.createGain();
  boost.gain.value = 0;
  boostSrc.connect(bf).connect(boost).connect(sfxGain);

  // Ronco na grama
  const rumbleSrc = c.createBufferSource();
  rumbleSrc.buffer = noiseBuffer;
  rumbleSrc.loop = true;
  const rf = c.createBiquadFilter();
  rf.type = "lowpass";
  rf.frequency.value = 260;
  const rumble = c.createGain();
  rumble.gain.value = 0;
  rumbleSrc.connect(rf).connect(rumble).connect(sfxGain);

  osc1.start();
  osc2.start();
  boostSrc.start();
  rumbleSrc.start();
  engine = { osc1, osc2, filter, gain, boost, rumble };
  return engine;
}

/** Atualiza o som do meu motor (chamar todo frame). `active = false` silencia. */
export function updateEngine(speed: number, boosting: boolean, offroad: boolean, throttle: boolean, active: boolean) {
  if (!ctx || ctx.state !== "running") return;
  const e = ensureEngine();
  if (!e) return;
  const t = ctx.currentTime;
  const s = Math.abs(speed);
  // Rotação sobe com a velocidade, com "trocas de marcha" a cada faixa
  const gear = Math.min(3, Math.floor(s / 12));
  const inGear = (s - gear * 12) / 12;
  const rpm = 48 + gear * 10 + inGear * 46 + (boosting ? 22 : 0) + (throttle ? 6 : 0);
  e.osc1.frequency.setTargetAtTime(rpm, t, 0.05);
  e.osc2.frequency.setTargetAtTime(rpm * 0.5, t, 0.05);
  // Velocidade de cruzeiro (no máximo, sem turbo): som mais baixo e abafado, para não cansar.
  // Saindo, acelerando e no turbo continua forte.
  const cruise = boosting ? 0 : smoothstep(24, 29.5, s);
  const filterHz = (300 + s * 22 + (throttle ? 250 : 0) + (boosting ? 600 : 0)) * (1 - 0.5 * cruise);
  const vol = (0.06 + Math.min(1, s / 30) * 0.05 + (throttle ? 0.02 : 0)) * (1 - 0.55 * cruise);
  e.filter.frequency.setTargetAtTime(filterHz, t, cruise > 0.5 ? 0.35 : 0.06);
  e.filter.Q.setTargetAtTime(4 - 2.5 * cruise, t, 0.3);
  e.gain.gain.setTargetAtTime(active ? vol : 0, t, cruise > 0.5 ? 0.35 : 0.08);
  e.boost.gain.setTargetAtTime(active && boosting ? 0.16 : 0, t, 0.05);
  e.rumble.gain.setTargetAtTime(active && offroad && s > 2 ? 0.35 * Math.min(1, s / 12) : 0, t, 0.06);
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ------------------------------------------------------------------ música procedural

type MusicMode = "off" | "lobby" | "race";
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
  const race = musicMode === "race";
  const bar = Math.floor(i / 16) % 4;
  const s16 = i % 16;
  const chord = CHORDS[bar];
  const stepDur = 60 / (race ? 138 : 96) / 4;

  if (race) {
    if (s16 % 4 === 0) musicDrum(time, "kick", 0.5);
    if (s16 % 8 === 4) musicDrum(time, "snare", 0.18);
    if (s16 % 2 === 1) musicDrum(time, "hat", 0.06);
    // Baixo pulsando em colcheias
    if (s16 % 2 === 0) musicNote(midi(chord[0] - 12 + (s16 % 8 === 6 ? 7 : 0)), time, stepDur * 1.8, "triangle", 0.28);
    const n = LEAD[i % 32];
    if (n > 0) musicNote(midi(n), time, stepDur * 1.6, "square", 0.05);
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
