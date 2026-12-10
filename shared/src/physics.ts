/**
 * Física das bolas, arcade mas com cara de sinuca de verdade:
 * - atrito do pano (desaceleração constante + um pouco proporcional à velocidade);
 * - choque elástico entre bolas de mesma massa;
 * - tabelas com bocas de caçapa (cápsulas) e um pouco de perda de energia;
 * - efeito na branca: puxada/seguida (aplicado no primeiro choque) e efeito lateral (nas tabelas).
 *
 * Tudo é função pura sobre `TableState`: o servidor usa para a partida, e o bot usa para
 * testar tacadas antes de escolher uma.
 */
import { CUSHIONS, HALF_L, HALF_W, HEAD_STRING_X, POCKETS, R, TABLE } from "./table.js";

export const PHYS = {
  /** Velocidade máxima da branca na tacada (m/s). */
  maxShotSpeed: 7.2,
  /** Desaceleração constante do pano (m/s²). */
  rollDecel: 0.32,
  /** Desaceleração proporcional à velocidade (1/s). */
  drag: 0.22,
  /** Coeficiente de restituição bola-bola. */
  ballRestitution: 0.94,
  /** Coeficiente de restituição da tabela. */
  cushionRestitution: 0.76,
  /** Quanto da velocidade tangencial sobra depois de bater na tabela. */
  cushionGrip: 0.94,
  /** Abaixo disso a bola para (m/s). */
  stopSpeed: 0.008,
  /** Quanto o efeito de puxada/seguida vale em relação à velocidade da tacada. */
  followFactor: 0.75,
  /** O efeito de puxada/seguida vai sumindo enquanto a branca desliza (1/s). */
  followDecay: 0.9,
  /** Quanto o efeito lateral desvia na tabela. */
  sideFactor: 0.35,
} as const;

export interface Ball {
  /** Número: 0 = branca, 1–15. */
  n: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Ainda na mesa (false = caçapada). */
  on: boolean;
}

export interface TableState {
  /** Sempre 16 bolas, na ordem 0..15. */
  balls: Ball[];
  /** Efeito restante na branca: seguida (+) / puxada (-), em m/s. */
  follow: number;
  /** Direção da tacada (para aplicar a seguida/puxada no primeiro choque). */
  followDirX: number;
  followDirZ: number;
  /** Efeito lateral: direita (+) / esquerda (-), 0..1. */
  side: number;
}

export interface Shot {
  /** Ângulo da tacada no plano x/z: direção (cos, sin). */
  angle: number;
  /** Força 0..1. */
  power: number;
  /** Efeito lateral -1..1 (direita +). */
  spinX: number;
  /** Efeito vertical -1..1 (seguida +, puxada -). */
  spinY: number;
}

/** O que aconteceu numa tacada (para as regras e para os sons). */
export interface ShotLog {
  /** Primeira bola que a branca tocou (-1 = nenhuma). */
  firstHit: number;
  /** Bolas caçapadas, na ordem (0 = branca). */
  pocketed: number[];
  /** Alguma bola encostou numa tabela depois que a branca tocou a primeira bola. */
  railAfterContact: boolean;
  /** Bolas (que não a branca) que encostaram em tabela, para a regra da saída. */
  railBalls: Set<number>;
}

export type PhysEvent =
  | { type: "ball"; a: number; b: number; speed: number; x: number; z: number }
  | { type: "rail"; n: number; speed: number; x: number; z: number }
  | { type: "pocket"; n: number; pocket: number; speed: number; x: number; z: number };

export function newShotLog(): ShotLog {
  return { firstHit: -1, pocketed: [], railAfterContact: false, railBalls: new Set() };
}

export function cloneState(s: TableState): TableState {
  return { ...s, balls: s.balls.map((b) => ({ ...b })) };
}

export function emptyState(): TableState {
  return {
    balls: Array.from({ length: 16 }, (_, n) => ({ n, x: 0, z: 0, vx: 0, vz: 0, on: false })),
    follow: 0,
    followDirX: 1,
    followDirZ: 0,
    side: 0,
  };
}

/** Dá a tacada: velocidade na branca e guarda o efeito. */
export function applyShot(s: TableState, shot: Shot) {
  const cue = s.balls[0];
  const p = Math.max(0.02, Math.min(1, shot.power));
  // Curva de força: o começo da barra é mais fino (toquinhos), o fim é a pancada
  const speed = PHYS.maxShotSpeed * (0.12 * p + 0.88 * p * p);
  const dx = Math.cos(shot.angle);
  const dz = Math.sin(shot.angle);
  const sy = clamp(shot.spinY, -1, 1);
  const sx = clamp(shot.spinX, -1, 1);
  cue.vx = dx * speed;
  cue.vz = dz * speed;
  s.follow = sy * speed * PHYS.followFactor;
  s.followDirX = dx;
  s.followDirZ = dz;
  s.side = sx;
}

export function isMoving(s: TableState) {
  return s.balls.some((b) => b.on && (b.vx !== 0 || b.vz !== 0));
}

/**
 * Avança a física `dt` segundos. Use passos pequenos (≤ 1/600 s): a bola mais rápida anda
 * menos de meio raio por passo.
 */
export function stepTable(s: TableState, dt: number, log: ShotLog, onEvent?: (e: PhysEvent) => void) {
  const balls = s.balls;

  // Movimento + atrito
  for (const b of balls) {
    if (!b.on || (b.vx === 0 && b.vz === 0)) continue;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const v = Math.hypot(b.vx, b.vz);
    const nv = v - (PHYS.rollDecel + PHYS.drag * v) * dt;
    if (nv <= PHYS.stopSpeed) {
      b.vx = 0;
      b.vz = 0;
    } else {
      const f = nv / v;
      b.vx *= f;
      b.vz *= f;
    }
  }
  if (s.follow !== 0) {
    s.follow *= Math.exp(-PHYS.followDecay * dt);
    if (Math.abs(s.follow) < 0.01) s.follow = 0;
  }

  // Choques entre bolas
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.on) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.on) continue;
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      const min = 2 * R;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2);
      if (d < 1e-9) {
        dx = 1;
        dz = 0;
        d = 1e-9;
      }
      const nx = dx / d;
      const nz = dz / d;
      // Separa
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel >= 0) continue; // já se afastando
      const jImp = (-(1 + PHYS.ballRestitution) * rel) / 2;
      a.vx -= jImp * nx;
      a.vz -= jImp * nz;
      b.vx += jImp * nx;
      b.vz += jImp * nz;

      const cueInvolved = a.n === 0 || b.n === 0;
      if (cueInvolved && log.firstHit < 0) {
        log.firstHit = a.n === 0 ? b.n : a.n;
        // Seguida/puxada: a branca "anda" na direção da tacada depois do choque
        if (s.follow !== 0) {
          const cue = a.n === 0 ? a : b;
          cue.vx += s.followDirX * s.follow;
          cue.vz += s.followDirZ * s.follow;
          s.follow = 0;
        }
      }
      onEvent?.({ type: "ball", a: a.n, b: b.n, speed: -rel, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    }
  }

  // Tabelas e caçapas
  for (const b of balls) {
    if (!b.on) continue;
    for (const c of CUSHIONS) {
      const ex = c.bx - c.ax;
      const ez = c.bz - c.az;
      const len2 = ex * ex + ez * ez;
      let t = ((b.x - c.ax) * ex + (b.z - c.az) * ez) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = c.ax + ex * t;
      const pz = c.az + ez * t;
      const dx = b.x - px;
      const dz = b.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= R * R || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      b.x = px + nx * R;
      b.z = pz + nz * R;
      const vn = b.vx * nx + b.vz * nz;
      if (vn >= 0) continue;
      // Componentes normal e tangencial
      const tx = b.vx - vn * nx;
      const tz = b.vz - vn * nz;
      let vx = -vn * PHYS.cushionRestitution * nx + tx * PHYS.cushionGrip;
      let vz = -vn * PHYS.cushionRestitution * nz + tz * PHYS.cushionGrip;
      if (b.n === 0 && s.side !== 0) {
        // Efeito lateral: a branca sai "torta" para o lado do efeito em relação ao caminho
        const v = Math.hypot(b.vx, b.vz) || 1;
        const rx = -b.vz / v;
        const rz = b.vx / v;
        const k = s.side * -vn * PHYS.sideFactor;
        vx += rx * k;
        vz += rz * k;
        s.side *= 0.45;
        if (Math.abs(s.side) < 0.05) s.side = 0;
      }
      b.vx = vx;
      b.vz = vz;
      if (log.firstHit >= 0) log.railAfterContact = true;
      if (b.n !== 0) log.railBalls.add(b.n);
      onEvent?.({ type: "rail", n: b.n, speed: -vn, x: b.x, z: b.z });
    }

    // Caiu? (perto do centro da caçapa, ou passou da linha da tabela pela boca)
    const pk = pocketAt(b.x, b.z);
    if (pk >= 0) {
      const speed = Math.hypot(b.vx, b.vz);
      b.on = false;
      b.vx = 0;
      b.vz = 0;
      b.x = POCKETS[pk].x;
      b.z = POCKETS[pk].z;
      log.pocketed.push(b.n);
      if (b.n === 0) s.follow = 0;
      onEvent?.({ type: "pocket", n: b.n, pocket: pk, speed, x: b.x, z: b.z });
    }
  }
}

/** Índice da caçapa onde a bola (centro em x, z) cai, ou -1. */
export function pocketAt(x: number, z: number): number {
  const outside = Math.abs(x) > HALF_L || Math.abs(z) > HALF_W;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < POCKETS.length; i++) {
    const p = POCKETS[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (outside) return best;
  return bestD < TABLE.pocketRadius ? best : -1;
}

/** Simula até tudo parar (ou `maxTime`). Usado pelo bot e pelos testes. */
export function simulate(s: TableState, shot: Shot, opts: { dt?: number; maxTime?: number } = {}) {
  const dt = opts.dt ?? 1 / 600;
  const maxTime = opts.maxTime ?? 25;
  const log = newShotLog();
  applyShot(s, shot);
  let t = 0;
  while (t < maxTime && isMoving(s)) {
    stepTable(s, dt, log);
    t += dt;
  }
  return { log, time: t };
}

// ------------------------------------------------------------------ colocar a branca (bola na mão)

/** A branca pode ficar aqui? `kitchen` = só atrás da linha de saída. */
export function canPlaceCue(s: TableState, x: number, z: number, kitchen: boolean) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > HALF_L - R || Math.abs(z) > HALF_W - R) return false;
  if (kitchen && x > HEAD_STRING_X) return false;
  for (const b of s.balls) {
    if (b.n === 0 || !b.on) continue;
    if (Math.hypot(b.x - x, b.z - z) < 2 * R + 0.001) return false;
  }
  return true;
}

/** Ajusta (x, z) para o lugar válido mais próximo para a branca. */
export function clampCuePlacement(s: TableState, x: number, z: number, kitchen: boolean) {
  const maxX = kitchen ? HEAD_STRING_X : HALF_L - R;
  x = clamp(x, -HALF_L + R, maxX);
  z = clamp(z, -HALF_W + R, HALF_W - R);
  if (canPlaceCue(s, x, z, kitchen)) return { x, z };
  // Procura em espiral
  for (let rad = 0.01; rad < 1.5; rad += 0.01) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const nx = x + Math.cos(a) * rad;
      const nz = z + Math.sin(a) * rad;
      if (canPlaceCue(s, nx, nz, kitchen)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

/** Recoloca uma bola na marca do pé (ou o mais perto possível atrás dela). */
export function spotBall(s: TableState, n: number, x0: number) {
  const b = s.balls[n];
  for (let x = x0; x < HALF_L - R; x += 0.002) {
    const free = s.balls.every((o) => o === b || !o.on || Math.hypot(o.x - x, o.z) >= 2 * R + 0.001);
    if (free) {
      Object.assign(b, { x, z: 0, vx: 0, vz: 0, on: true });
      return;
    }
  }
  for (let x = x0; x > -HALF_L + R; x -= 0.002) {
    const free = s.balls.every((o) => o === b || !o.on || Math.hypot(o.x - x, o.z) >= 2 * R + 0.001);
    if (free) {
      Object.assign(b, { x, z: 0, vx: 0, vz: 0, on: true });
      return;
    }
  }
}

// ------------------------------------------------------------------ linha de mira

export interface AimTrace {
  /** Onde o centro da branca está no contato. */
  x: number;
  z: number;
  kind: "ball" | "rail" | "pocket" | "none";
  /** Bola atingida. */
  ball?: number;
  /** Direção que a bola atingida vai tomar. */
  targetDirX?: number;
  targetDirZ?: number;
  /** Quanto da força vai para a bola atingida (cos do ângulo de corte). */
  cut?: number;
  /** Direção da branca depois do contato (sem efeito). */
  cueDirX?: number;
  cueDirZ?: number;
}

/** Traça a linha da tacada: onde a branca bate primeiro e para onde as bolas vão. */
export function traceAim(s: TableState, angle: number, maxDist = 4): AimTrace {
  const cue = s.balls[0];
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  // Bolas: raio-círculo com raio 2R
  let bestT = Infinity;
  let bestBall = -1;
  for (const b of s.balls) {
    if (b.n === 0 || !b.on) continue;
    const ox = b.x - cue.x;
    const oz = b.z - cue.z;
    const proj = ox * dx + oz * dz;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oz * oz - proj * proj;
    const rr = 4 * R * R;
    if (perp2 > rr) continue;
    const t = proj - Math.sqrt(rr - perp2);
    if (t < bestT) {
      bestT = Math.max(0, t);
      bestBall = b.n;
    }
  }
  // Tabelas / caçapas: anda pelo raio até bater (ou até a bola)
  const limit = Math.min(bestT, maxDist);
  const stepLen = 0.002;
  for (let t = 0; t <= limit; t += stepLen) {
    const x = cue.x + dx * t;
    const z = cue.z + dz * t;
    if (pocketAt(x, z) >= 0) return { x, z, kind: "pocket" };
    for (const c of CUSHIONS) {
      const ex = c.bx - c.ax;
      const ez = c.bz - c.az;
      let u = ((x - c.ax) * ex + (z - c.az) * ez) / (ex * ex + ez * ez);
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const px = c.ax + ex * u;
      const pz = c.az + ez * u;
      const ddx = x - px;
      const ddz = z - pz;
      const d = Math.hypot(ddx, ddz);
      if (d < R && t > 0.001) {
        const nx = ddx / d;
        const nz = ddz / d;
        const vn = dx * nx + dz * nz;
        if (vn < 0) {
          const rx = dx - 2 * vn * nx;
          const rz = dz - 2 * vn * nz;
          return { x, z, kind: "rail", cueDirX: rx, cueDirZ: rz };
        }
      }
    }
  }
  if (bestBall >= 0 && bestT <= maxDist) {
    const x = cue.x + dx * bestT;
    const z = cue.z + dz * bestT;
    const b = s.balls[bestBall];
    let nx = b.x - x;
    let nz = b.z - z;
    const d = Math.hypot(nx, nz) || 1;
    nx /= d;
    nz /= d;
    const cut = Math.max(0, dx * nx + dz * nz);
    // A branca sai pela tangente
    let cx = dx - cut * nx;
    let cz = dz - cut * nz;
    const cl = Math.hypot(cx, cz);
    if (cl > 1e-6) {
      cx /= cl;
      cz /= cl;
    } else {
      cx = 0;
      cz = 0;
    }
    return { x, z, kind: "ball", ball: bestBall, targetDirX: nx, targetDirZ: nz, cut, cueDirX: cx, cueDirZ: cz };
  }
  return { x: cue.x + dx * maxDist, z: cue.z + dz * maxDist, kind: "none" };
}

export function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}
