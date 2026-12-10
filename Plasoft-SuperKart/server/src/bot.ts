/**
 * IA dos bots, com 3 dificuldades (o anfitrião escolhe no lobby):
 * - Normal: a IA antiga (faixa aleatória, itens no tempo que der).
 * - Difícil: traçado de piloto (abre-fecha-abre), freia antes de curva no turbo,
 *   desvia de banana e de kart parado, usa item na hora certa, mesmo ritmo dos jogadores.
 * - Insano: tudo do Difícil, reage mais rápido e corre um pouco mais.
 */
import { PHYS, pointAt, queryTrack, turnRate, type Difficulty, type InputState, type ObjectSnap, type Track } from "@plasoft/shared";
import type { Kart } from "./RaceRoom.js";

interface DifficultyTuning {
  /** Ritmo (fração da velocidade máxima): sorteado entre min e max. */
  speed: [number, number];
  /** Segue o traçado ideal em vez de uma faixa aleatória. */
  racingLine: boolean;
  /** Desvia de banana e de karts lentos/parados à frente. */
  avoid: boolean;
  /** Usa os itens na hora certa (mira, reta, alguém atrás…). */
  smartItems: boolean;
  /** Tempo de reação para usar um item depois de pegar (s). */
  itemDelay: [number, number];
  /** "Vácuo": quanto o bot acelera a mais quando está longe atrás dos jogadores. */
  catchUp: number;
}

export const DIFFICULTY_TUNING: Record<Difficulty, DifficultyTuning> = {
  normal: { speed: [0.9, 0.97], racingLine: false, avoid: false, smartItems: false, itemDelay: [1, 4], catchUp: 0 },
  dificil: { speed: [0.975, 1.0], racingLine: true, avoid: true, smartItems: true, itemDelay: [0.4, 1.3], catchUp: 0.035 },
  insano: { speed: [1.0, 1.025], racingLine: true, avoid: true, smartItems: true, itemDelay: [0.15, 0.5], catchUp: 0.06 },
};

export interface BotBrain {
  /** Deslocamento lateral preferido na pista (modo Normal) / desvio pessoal do traçado. */
  lane: number;
  laneTimer: number;
  /** Tempo até poder usar o item. */
  itemTimer: number;
  /** Há quanto tempo está segurando o item. */
  itemHeld: number;
  stuckTime: number;
  reverseTime: number;
  /** Relógio interno (para o ziguezague na fumaça). */
  clock: number;
  /** Ritmo base deste bot (o "vácuo" mexe em cima disso). */
  baseSpeed: number;
  /** Desvio lateral atual (suavizado) por causa de obstáculo/ultrapassagem. */
  dodge: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function makeBotBrain(difficulty: Difficulty = "dificil"): BotBrain {
  const t = DIFFICULTY_TUNING[difficulty];
  return {
    lane: t.racingLine ? rand(-1.5, 1.5) : (Math.random() - 0.5) * 10,
    laneTimer: 2 + Math.random() * 4,
    itemTimer: rand(...t.itemDelay),
    itemHeld: 0,
    stuckTime: 0,
    reverseTime: 0,
    clock: Math.random() * 10,
    baseSpeed: rand(...t.speed),
    dodge: 0,
  };
}

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Curvatura média (rad/m, + = curva para a esquerda) entre as distâncias d1 e d2 da pista. */
function curvature(track: Track, d1: number, d2: number) {
  const a = pointAt(track, d1).heading;
  const b = pointAt(track, d2).heading;
  return wrapAngle(b - a) / Math.max(1, d2 - d1);
}

/**
 * Traçado ideal na distância d: perto de uma curva vai para o lado de dentro (ápice);
 * um pouco antes dela, abre para o lado de fora. Lateral positiva = direita.
 */
function racingLineLateral(track: Track, d: number) {
  const near = curvature(track, d + 4, d + 26);
  const far = curvature(track, d + 28, d + 58);
  const s = (c: number) => Math.tanh(c * 45);
  // Curva à esquerda (c > 0): dentro = esquerda = lateral negativa
  const lat = track.halfWidth * 1.0 * (-s(near) + 0.75 * s(far));
  const lim = track.halfWidth - 2.2;
  return Math.max(-lim, Math.min(lim, lat));
}

/** Velocidade máxima segura numa curvatura (o giro do kart cai em alta: `turnRate`). */
function cornerSpeed(c: number) {
  if (Math.abs(c) < 1e-4) return 99;
  let v = (PHYS.steerRate * 0.92) / Math.abs(c);
  for (let i = 0; i < 3; i++) v = (turnRate(v) * 0.92) / Math.abs(c);
  return v;
}

export function botInput(
  kart: Kart,
  all: Kart[],
  objects: readonly Pick<ObjectSnap, "type" | "x" | "z">[],
  track: Track,
  dt: number,
  useItem: (backward: boolean) => void,
  difficulty: Difficulty,
): InputState {
  const tune = DIFFICULTY_TUNING[difficulty];
  if (!kart.brain) kart.brain = makeBotBrain(difficulty);
  const b = kart.brain;
  const k = kart.phys;
  b.clock += dt;
  const smoked = kart.smoke > 0;
  const myD = track.dist[k.trackIndex];
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);

  // ---------------------------------------------------------------- para onde ir
  const look = smoked ? 4 + Math.max(0, k.speed) * 0.15 : 9 + Math.max(0, k.speed) * 0.45;
  let lane: number;
  if (tune.racingLine) {
    lane = racingLineLateral(track, myD + look * 0.5) + b.lane;
  } else {
    // IA antiga: troca de faixa aleatória de vez em quando
    b.laneTimer -= dt;
    if (b.laneTimer <= 0) {
      b.lane = (Math.random() - 0.5) * track.halfWidth * 1.1;
      b.laneTimer = 2 + Math.random() * 4;
    }
    lane = b.lane;
  }

  // Desvio de obstáculos: banana na pista e karts lentos/parados à frente na mesma faixa
  let wantDodge = 0;
  if (tune.avoid && !smoked) {
    const myLat = queryTrack(track, k.x, k.z, k.trackIndex).lateral;
    const hazards: { x: number; z: number; slow: number }[] = [];
    for (const o of objects) if (o.type === "banana") hazards.push({ x: o.x, z: o.z, slow: 99 });
    for (const o of all) {
      if (o === kart || o.finished) continue;
      hazards.push({ x: o.phys.x, z: o.phys.z, slow: o.phys.speed });
    }
    let best = Infinity;
    for (const h of hazards) {
      const dx = h.x - k.x;
      const dz = h.z - k.z;
      const ahead = dx * fx + dz * fz;
      if (ahead < 2 || ahead > 34) continue;
      // Kart só é obstáculo se estiver bem mais lento que eu
      if (h.slow !== 99 && h.slow > k.speed - 6) continue;
      const hLat = queryTrack(track, h.x, h.z, k.trackIndex).lateral;
      const gap = hLat - (myLat + (lane - myLat) * Math.min(1, ahead / 20));
      if (Math.abs(gap) > 4.2 || ahead > best) continue;
      best = ahead;
      // Passa pelo lado em que já estou; se não tiver espaço, pelo outro
      let side = myLat >= hLat ? 1 : -1;
      if (Math.abs(hLat + side * 5) > track.halfWidth - 1.5) side = -side;
      wantDodge = hLat + side * 5 - lane;
    }
  }
  b.dodge += (wantDodge - b.dodge) * Math.min(1, dt * (wantDodge ? 6 : 2));
  lane += b.dodge;
  const lim = track.halfWidth - 1.6;
  lane = Math.max(-lim, Math.min(lim, lane));

  // Na fumaça enxerga perto e erra a faixa (ziguezague)
  const wobble = smoked ? Math.sin(b.clock * 2.3) * 7 + Math.sin(b.clock * 5.1) * 2.5 : 0;
  const target = pointAt(track, myD + look, lane + wobble);
  const desired = Math.atan2(target.x - k.x, target.z - k.z);
  const diff = wrapAngle(desired - k.heading);

  // ---------------------------------------------------------------- destravar
  if (Math.abs(k.speed) < 2) b.stuckTime += dt;
  else b.stuckTime = 0;
  if (b.stuckTime > (tune.racingLine ? 0.8 : 1.2)) {
    // Preso (no muro ou atrás de alguém parado): dá ré e tenta pelo outro lado
    b.reverseTime = 0.7;
    b.stuckTime = 0;
    b.lane = b.lane > 0 ? -track.halfWidth * 0.45 : track.halfWidth * 0.45;
    b.laneTimer = 3;
    if (tune.racingLine) b.dodge = b.dodge > 0 ? -6 : 6;
  }
  if (b.reverseTime > 0) {
    b.reverseTime -= dt;
    return { up: false, down: true, left: diff < 0, right: diff > 0, lookBack: false };
  }

  // ---------------------------------------------------------------- itens
  if (kart.item && kart.rolling <= 0) {
    b.itemHeld += dt;
    b.itemTimer -= dt;
    if (b.itemTimer <= 0) {
      b.itemTimer = tune.smartItems ? 0.15 : rand(1, 3);
      const use = tune.smartItems ? smartItem(kart, all, track, b.itemHeld) : dumbItem(kart, all);
      if (use) {
        useItem(use === "back");
        b.itemHeld = 0;
        b.itemTimer = rand(...tune.itemDelay);
      }
    }
  } else if (!kart.item) {
    b.itemHeld = 0;
    if (b.itemTimer <= 0) b.itemTimer = rand(...tune.itemDelay);
  }

  // ---------------------------------------------------------------- acelerar / frear
  // Virado demais: tira o pé para contornar. Devagar, acelera mesmo assim (parado o kart não vira)
  let up = Math.abs(diff) < 1.2 || k.speed < 8;
  let down = false;
  if (tune.racingLine && !smoked) {
    // Olha as curvas à frente e freia se não der para fazer na velocidade atual
    const brakeDecel = PHYS.brake * 0.85;
    for (let s = 4; s <= 64; s += 6) {
      const c = curvature(track, myD + s, myD + s + 10);
      const vSafe = cornerSpeed(c);
      const allowed = Math.sqrt(vSafe * vSafe + 2 * brakeDecel * s);
      if (k.speed > allowed + 3) {
        down = true;
        up = false;
        break;
      }
      if (k.speed > allowed) up = false;
    }
  }
  // Na fumaça tira o pé: anda a ~60%
  if (smoked && k.speed > 18) up = false;

  const dead = tune.racingLine ? 0.025 : 0.04;
  return { up, down, left: diff > dead, right: diff < -dead, lookBack: false };
}

/** IA antiga de itens (modo Normal). */
function dumbItem(kart: Kart, all: Kart[]): "fwd" | "back" | null {
  const k = kart.phys;
  if (kart.item === "cafe" || kart.item === "camisinha") return "fwd";
  if (kart.item === "trello" || kart.item === "narguile") return kart.place > 1 ? "fwd" : null;
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  const behind = all.some((o) => {
    if (o === kart) return false;
    const dx = o.phys.x - k.x;
    const dz = o.phys.z - k.z;
    return dx * fx + dz * fz < 0 && Math.hypot(dx, dz) < 25;
  });
  if (kart.item === "banana") return "back";
  return behind && Math.random() < 0.5 ? "back" : "fwd";
}

/** Itens na hora certa (Difícil/Insano). */
function smartItem(kart: Kart, all: Kart[], track: Track, held: number): "fwd" | "back" | null {
  const k = kart.phys;
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  // Rivais à frente na mira e logo atrás
  let inSight = false;
  let closeBehind = false;
  let behindInLine = false;
  for (const o of all) {
    if (o === kart || o.finished) continue;
    const dx = o.phys.x - k.x;
    const dz = o.phys.z - k.z;
    const ahead = dx * fx + dz * fz;
    const side = Math.abs(dx * fz - dz * fx);
    if (ahead > 4 && ahead < 45 && side < 2.5 + ahead * 0.08) inSight = true;
    if (ahead < -2 && ahead > -16 && side < 5) closeBehind = true;
    if (ahead < -2 && ahead > -32 && side < 4.5) behindInLine = true;
  }
  const d = track.dist[k.trackIndex];
  switch (kart.item) {
    case "cafe": {
      // Turbo em reta (não antes de curva fechada), ou depois de levar um tombo
      const straight = Math.abs(curvature(track, d + 5, d + 55)) < 0.012;
      return straight || k.speed < 12 || held > 6 ? "fwd" : null;
    }
    case "trello":
    case "narguile":
      return kart.place > 1 ? "fwd" : held > 12 ? "fwd" : null;
    case "bola":
      if (inSight) return "fwd";
      if (closeBehind) return "back";
      return held > 10 ? "fwd" : null;
    case "banana":
      return behindInLine || held > 8 ? "back" : null;
    case "camisinha":
      // Veste quando tem alguém colado atrás (pode vir bola/task) ou depois de um tempo
      return closeBehind || behindInLine || held > 5 ? "fwd" : null;
    default:
      return "fwd";
  }
}
