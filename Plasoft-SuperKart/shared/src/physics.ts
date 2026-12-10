/**
 * Física arcade do kart, compartilhada entre servidor (autoritativo)
 * e cliente (predição do próprio kart para os controles responderem na hora).
 *
 * Convenção: frente do kart = (sin(heading), cos(heading)) no plano XZ.
 * Aumentar o heading vira para a ESQUERDA.
 */
import { heightAt, inWater, LEVEL_GAP, onBoostPad, queryTrack, WATER_TOP_FACTOR, type Track } from "./track.js";

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  /** Q pressionado: câmera olhando para trás. */
  lookBack: boolean;
}

export const EMPTY_INPUT: InputState = { up: false, down: false, left: false, right: false, lookBack: false };

export interface KartPhysics {
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Índice da amostra da pista mais próxima (usado como dica de busca). */
  trackIndex: number;
  /** Tempo restante rodando depois de ser atingido (s). */
  spin: number;
  /** Tempo restante de turbo (s). */
  boost: number;
  /** Está fora do asfalto? */
  offroad: boolean;
  /** Velocidade de empurrão (batidas), separada da velocidade do motor. Some aos poucos. */
  pushX: number;
  pushZ: number;
  /** Altura do asfalto embaixo do kart (ponte). Batidas e itens só valem no mesmo andar. */
  y: number;
  /** Deslize lateral (m/s, para a direita do kart) que o pneu ainda não comeu. */
  slip: number;
  /** Está acelerando para frente neste passo. Kart parado sem acelerar fica "plantado". */
  drive: boolean;
}

export const PHYS = {
  maxSpeed: 30,
  boostSpeed: 45,
  /** Fora do asfalto a máxima cai para esta fração (e o kart perde um pouco a mais por arrasto). */
  offroadTopFactor: 0.55,
  /** Arrasto proporcional na grama (1/s): mesmo acelerando, segura o kart. */
  offroadDrag: 0.3,
  /** Quão rápido (m/s²) o kart perde o excesso de velocidade (fim do turbo, entrada na grama). */
  overspeedDecel: 10,
  offroadOverspeedDecel: 22,
  reverseMax: 8,
  reverseAccel: 14,
  /**
   * Aceleração exponencial: cada segundo fecha boa parte da diferença até a máxima
   * (forte saindo do lugar, lenta chegando no limite). Limitada a `maxAccel`.
   */
  accelTau: 0.85,
  maxAccel: 34,
  /** No turbo o kart chega na máxima bem mais rápido. */
  boostTauFactor: 0.3,
  brake: 42,
  coastDrag: 5,
  /** Giro máximo (rad/s) em baixa velocidade. */
  steerRate: 2.15,
  /** Velocidade a partir da qual a direção responde 100%. */
  steerFullSpeed: 7,
  /** Direção mais dura em alta: perto da máxima o giro cai esta fração (a partir de `steerLossFrom`). */
  steerTopLoss: 0.22,
  steerLossFrom: 12,
  /**
   * Aderência lateral dos pneus (1/s). O kart gira, mas a velocidade fica um pouco para trás
   * e escorrega de lado; o pneu come esse deslize. É isso que faz a curva custar velocidade.
   */
  grip: 14,
  /** Turbo dado por uma placa de turbo na pista (s). */
  padBoost: 1.0,
  wallBounce: 0.45,
  /** Distância mínima do centro do kart ao muro. */
  kartRadius: 1.5,
  /**
   * Caixa de colisão do kart (meia largura / meio comprimento), do tamanho do kart desenhado
   * (2,68 × 3,9 m com as rodas). Usada nas batidas entre karts e no acerto dos itens.
   */
  kartHalfWidth: 1.3,
  kartHalfLength: 1.92,
  /** Atrito entre karts encostados (segura o kart de deslizar pelo lado do outro). */
  contactFriction: 0.35,
  /** Quão rápido o empurrão some (1/s): o pneu "segura" o kart de novo. */
  pushGrip: 4.5,
  maxPush: 26,
  /** Velocidade mínima com que um kart no turbo arremessa quem está na frente. */
  boostShove: 17,
  /** Rodada de quem é atropelado por alguém no turbo (s). */
  shoveSpin: 0.4,
  /** Abaixo desta velocidade, sem acelerar, o kart conta como parado (plantado). */
  plantedSpeed: 2.5,
  /**
   * Quanto uma batida pode desencaixar os karts num único passo (m). Sobreposição maior
   * (ex.: kart do outro jogador que "pulou" com o atraso da rede) é desfeita aos poucos,
   * em vez de arremessar o kart para o outro lado.
   */
  maxSeparation: 0.35,
};

/** Giro (rad/s) do kart nesta velocidade: sobe até `steerFullSpeed` e fica mais duro perto da máxima. */
export function turnRate(speed: number, top = PHYS.maxSpeed): number {
  const v = Math.abs(speed);
  const low = Math.min(1, v / PHYS.steerFullSpeed);
  const loss = PHYS.steerTopLoss * clamp01((v - PHYS.steerLossFrom) / Math.max(1, top - PHYS.steerLossFrom));
  return PHYS.steerRate * low * (1 - loss);
}

function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function approach(v: number, target: number, step: number) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

export function stepKart(k: KartPhysics, input: InputState, dt: number, track: Track, speedFactor = 1): void {
  const spinning = k.spin > 0;
  const prevHeading = k.heading;
  if (k.spin > 0) k.spin = Math.max(0, k.spin - dt);
  if (k.boost > 0) k.boost = Math.max(0, k.boost - dt);

  const up = !spinning && input.up;
  k.drive = up;
  const down = !spinning && input.down;
  const steer = spinning ? 0 : (input.left ? 1 : 0) - (input.right ? 1 : 0);

  const boosting = k.boost > 0;
  const top = (boosting ? PHYS.boostSpeed : PHYS.maxSpeed) * speedFactor;
  let max = k.offroad && !boosting ? top * PHYS.offroadTopFactor : top;
  // Dentro do rio (vau) o kart anda mais devagar
  if (!boosting && inWater(track, k.trackIndex)) max *= WATER_TOP_FACTOR;

  // Direção: proporcional à velocidade, mais dura em alta; invertida na ré, como num carro de verdade
  if (spinning) k.heading += 10 * dt;
  else k.heading += steer * turnRate(k.speed, PHYS.maxSpeed * speedFactor) * Math.sign(k.speed) * dt;

  // O kart girou mas a velocidade ainda não: reprojeta na nova direção (parte vira deslize lateral)
  const vx = Math.sin(prevHeading) * k.speed + Math.cos(prevHeading) * k.slip;
  const vz = Math.cos(prevHeading) * k.speed - Math.sin(prevHeading) * k.slip;
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  k.speed = vx * fx + vz * fz;
  k.slip = vx * fz - vz * fx;
  k.slip *= Math.exp(-PHYS.grip * dt);

  // Aceleração / freio / ré
  if (spinning) {
    k.speed *= Math.pow(0.15, dt);
  } else if (down) {
    k.speed = k.speed > 0.5 ? Math.max(0, k.speed - PHYS.brake * dt) : approach(k.speed, -PHYS.reverseMax, PHYS.reverseAccel * dt);
  } else if (up || boosting) {
    if (k.speed < max) {
      const tau = PHYS.accelTau * (boosting ? PHYS.boostTauFactor : 1);
      let a = Math.min((max - k.speed) / tau, PHYS.maxAccel);
      if (k.speed < 0) a = Math.max(a, PHYS.brake * 0.7);
      k.speed = Math.min(max, k.speed + a * dt);
    } else {
      // O excesso some aos poucos (fim do turbo suave; entrar na grama freia forte)
      const decel = k.offroad && !boosting ? PHYS.offroadOverspeedDecel : PHYS.overspeedDecel;
      k.speed = approach(k.speed, max, decel * dt);
    }
  } else {
    k.speed = approach(k.speed, 0, PHYS.coastDrag * (k.offroad ? 2 : 1) * dt);
  }
  if (k.offroad && !boosting) k.speed *= Math.exp(-PHYS.offroadDrag * dt);

  // Movimento (motor + deslize lateral + empurrão das batidas)
  const [mx, mz] = kartVelocity(k);
  k.x += mx * dt;
  k.z += mz * dt;
  const grip = Math.exp(-PHYS.pushGrip * dt);
  k.pushX *= grip;
  k.pushZ *= grip;
  if (Math.abs(k.pushX) < 0.05) k.pushX = 0;
  if (Math.abs(k.pushZ) < 0.05) k.pushZ = 0;

  // Pista: grama e muro
  const q = queryTrack(track, k.x, k.z, k.trackIndex);
  k.trackIndex = q.index;
  k.y = heightAt(track, q.index, k.x, k.z);
  const abs = Math.abs(q.lateral);
  k.offroad = abs > track.halfWidth;
  if (!spinning && onBoostPad(track, q.index, q.lateral)) k.boost = Math.max(k.boost, PHYS.padBoost);
  const wall = track.wallDist - PHYS.kartRadius;
  if (abs > wall) {
    // Empurra de volta para dentro e perde velocidade
    const t = track.tangents[q.index];
    const rx = -t.z;
    const rz = t.x;
    const push = abs - wall;
    const s = Math.sign(q.lateral);
    k.x -= rx * push * s;
    k.z -= rz * push * s;
    // Empurrão contra o muro morre no muro (quica um pouquinho)
    const pn = (k.pushX * rx + k.pushZ * rz) * s;
    if (pn > 0) {
      k.pushX -= rx * s * pn * 1.3;
      k.pushZ -= rz * s * pn * 1.3;
    }
    // Deslize lateral contra o muro morre no muro
    const sn = (fz * rx - fx * rz) * s * k.slip;
    if (sn > 0) k.slip = 0;
    // Raspa no muro: perde velocidade conforme o ângulo da batida e é alinhado com o muro
    const along = Math.atan2(t.x, t.z) + (Math.cos(k.heading - Math.atan2(t.x, t.z)) < 0 ? Math.PI : 0);
    let diff = along - k.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const impact = Math.abs(Math.sin(diff));
    k.speed *= 1 - (1 - PHYS.wallBounce) * impact;
    k.heading += diff * 0.35;
  }
}

export function newKartPhysics(x: number, z: number, heading: number, trackIndex: number): KartPhysics {
  return { x, z, heading, speed: 0, trackIndex, spin: 0, boost: 0, offroad: false, pushX: 0, pushZ: 0, slip: 0, drive: false, y: 0 };
}

// ------------------------------------------------------------------ acerto de itens

export interface Pose {
  x: number;
  z: number;
  heading: number;
}

/** Ponto no espaço do kart: x = para a direita, z = para frente. */
function toKartLocal(px: number, pz: number, k: Pose) {
  const dx = px - k.x;
  const dz = pz - k.z;
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  return { x: dx * fz - dz * fx, z: dx * fx + dz * fz };
}

/**
 * O item (círculo de raio `r`) encostou no kart durante este passo?
 * Teste contínuo: segue o caminho do item RELATIVO ao kart (pose do kart e posição do item
 * no começo e no fim do passo) contra a caixa do kart aumentada pelo raio do item.
 * Assim item rápido não "atravessa" e banana parada pega quem passa por cima dela.
 */
export function itemHitsKart(kartBefore: Pose, kartAfter: Pose, ox0: number, oz0: number, ox1: number, oz1: number, r: number): boolean {
  const a = toKartLocal(ox0, oz0, kartBefore);
  const b = toKartLocal(ox1, oz1, kartAfter);
  const hx = PHYS.kartHalfWidth + r;
  const hz = PHYS.kartHalfLength + r;
  // Segmento a→b contra a caixa [-hx,hx]×[-hz,hz] (método das "lajes")
  let t0 = 0;
  let t1 = 1;
  const d = [b.x - a.x, b.z - a.z];
  const p = [a.x, a.z];
  const h = [hx, hz];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (p[i] < -h[i] || p[i] > h[i]) return false;
      continue;
    }
    let ta = (-h[i] - p[i]) / d[i];
    let tb = (h[i] - p[i]) / d[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  // Cantos arredondados: perto da quina, confere a distância real até a caixa sem o raio
  const t = t0;
  const cx = a.x + d[0] * t;
  const cz = a.z + d[1] * t;
  const ex = Math.max(0, Math.abs(cx) - PHYS.kartHalfWidth);
  const ez = Math.max(0, Math.abs(cz) - PHYS.kartHalfLength);
  if (ex > 0 && ez > 0 && Math.hypot(ex, ez) > r) {
    // Passou raspando a quina: confere alguns pontos do resto do caminho
    for (let s = 1; s <= 4; s++) {
      const tt = t0 + ((t1 - t0) * s) / 4;
      const qx = Math.max(0, Math.abs(a.x + d[0] * tt) - PHYS.kartHalfWidth);
      const qz = Math.max(0, Math.abs(a.z + d[1] * tt) - PHYS.kartHalfLength);
      if (Math.hypot(qx, qz) <= r) return true;
    }
    return false;
  }
  return true;
}

// ------------------------------------------------------------------ batidas entre karts

/**
 * "Massa inversa" do kart numa batida (0 = imóvel).
 * - Turbo (café): pesado, empurra todo mundo.
 * - Parado sem acelerar: plantado, quem vem atrás fica travado. Só o turbo tira do lugar.
 * - Rodando (atingido por item): leve.
 */
export function kartInvMass(k: KartPhysics, other: KartPhysics): number {
  if (k.boost > 0) return 0.2;
  if (k.spin > 0) return 1.4;
  const planted = !k.drive && Math.abs(k.speed) < PHYS.plantedSpeed;
  if (planted) return other.boost > 0 ? 1 : 0.02;
  return 1;
}

/**
 * Batida entre dois retângulos orientados (SAT): devolve a normal (de A para B)
 * e a profundidade, ou null se não encostam. Para-choque reto: bater de frente
 * na traseira de alguém empurra exatamente para frente (não escorrega de lado).
 */
function boxContact(a: KartPhysics, b: KartPhysics) {
  const hw = PHYS.kartHalfWidth;
  const hl = PHYS.kartHalfLength;
  const af = [Math.sin(a.heading), Math.cos(a.heading)];
  const ar = [af[1], -af[0]];
  const bf = [Math.sin(b.heading), Math.cos(b.heading)];
  const br = [bf[1], -bf[0]];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let best = Infinity;
  let nx = 0;
  let nz = 0;
  for (const u of [af, ar, bf, br]) {
    const ra = hl * Math.abs(af[0] * u[0] + af[1] * u[1]) + hw * Math.abs(ar[0] * u[0] + ar[1] * u[1]);
    const rb = hl * Math.abs(bf[0] * u[0] + bf[1] * u[1]) + hw * Math.abs(br[0] * u[0] + br[1] * u[1]);
    const dist = dx * u[0] + dz * u[1];
    const overlap = ra + rb - Math.abs(dist);
    if (overlap <= 0) return null;
    if (overlap < best) {
      best = overlap;
      const sgn = dist >= 0 ? 1 : -1;
      nx = u[0] * sgn;
      nz = u[1] * sgn;
    }
  }
  return { nx, nz, pen: best };
}

/** Velocidade real do kart no mundo (motor + deslize lateral + empurrão). */
export function kartVelocity(k: Pick<KartPhysics, "heading" | "speed" | "slip" | "pushX" | "pushZ">): [number, number] {
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  return [fx * k.speed + fz * k.slip + k.pushX, fz * k.speed - fx * k.slip + k.pushZ];
}

function setVelocity(k: KartPhysics, vx: number, vz: number) {
  const fx = Math.sin(k.heading);
  const fz = Math.cos(k.heading);
  // Parte na direção do kart vira velocidade do motor; o resto vira empurrão lateral
  const s = vx * fx + vz * fz;
  k.speed = s;
  k.slip = 0;
  k.pushX = vx - fx * s;
  k.pushZ = vz - fz * s;
  const m = Math.hypot(k.pushX, k.pushZ);
  if (m > PHYS.maxPush) {
    k.pushX *= PHYS.maxPush / m;
    k.pushZ *= PHYS.maxPush / m;
  }
}

export interface ContactResult {
  /** Velocidade relativa da batida (para efeitos). */
  impact: number;
  /** Alguém no turbo arremessou o outro. */
  shove: boolean;
}

/**
 * Resolve a batida entre dois karts: separa as cápsulas (de acordo com a massa)
 * e troca impulso. `moveB = false` trata B como obstáculo (predição no cliente).
 */
export function resolveKartContact(a: KartPhysics, b: KartPhysics, moveB = true): ContactResult | null {
  // Teste rápido por distância dos centros
  const cdx = b.x - a.x, cdz = b.z - a.z;
  const reach = 2 * Math.hypot(PHYS.kartHalfWidth, PHYS.kartHalfLength);
  if (cdx * cdx + cdz * cdz > reach * reach) return null;
  if (Math.abs(a.y - b.y) > LEVEL_GAP) return null; // um na ponte, o outro passando embaixo
  const c = boxContact(a, b);
  if (!c) return null;
  const { nx, nz, pen } = c;

  const ima = kartInvMass(a, b);
  const imb = moveB ? kartInvMass(b, a) : Math.min(kartInvMass(b, a), 1);
  const sum = ima + imb;
  if (sum <= 0) return null;

  // 1) Separação proporcional à massa (o plantado não sai do lugar)
  const corr = Math.min(PHYS.maxSeparation, Math.max(0, pen - 0.01));
  a.x -= nx * corr * (ima / sum);
  a.z -= nz * corr * (ima / sum);
  if (moveB) {
    b.x += nx * corr * (imb / sum);
    b.z += nz * corr * (imb / sum);
  }

  // 2) Impulso
  let [vax, vaz] = kartVelocity(a);
  let [vbx, vbz] = kartVelocity(b);
  const vn = (vbx - vax) * nx + (vbz - vaz) * nz;
  if (vn >= 0) return { impact: 0, shove: false }; // já estão se afastando

  const restitution = a.boost > 0 || b.boost > 0 ? 0.35 : 0.12;
  const j = (-(1 + restitution) * vn) / sum;
  vax -= nx * j * ima;
  vaz -= nz * j * ima;
  vbx += nx * j * imb;
  vbz += nz * j * imb;

  // Atrito no contato: tira parte do deslize lateral entre os dois
  const tx = -nz;
  const tz = nx;
  const vt = (vbx - vax) * tx + (vbz - vaz) * tz;
  const jt = Math.max(-PHYS.contactFriction * j, Math.min(PHYS.contactFriction * j, -vt / sum));
  vax -= tx * jt * ima;
  vaz -= tz * jt * ima;
  vbx += tx * jt * imb;
  vbz += tz * jt * imb;

  // 3) Café: quem está no turbo arremessa o outro para longe
  let shove = false;
  if (a.boost > 0 && b.boost <= 0) {
    const bn = vbx * nx + vbz * nz;
    if (bn < PHYS.boostShove) {
      vbx += nx * (PHYS.boostShove - bn);
      vbz += nz * (PHYS.boostShove - bn);
    }
    shove = true;
  } else if (b.boost > 0 && a.boost <= 0) {
    const an = -(vax * nx + vaz * nz);
    if (an < PHYS.boostShove) {
      vax -= nx * (PHYS.boostShove - an);
      vaz -= nz * (PHYS.boostShove - an);
    }
    shove = true;
  }

  const preA = a.speed;
  const preB = b.speed;
  setVelocity(a, vax, vaz);
  if (moveB) setVelocity(b, vbx, vbz);
  // Quem é atropelado no turbo NÃO ganha velocidade de motor (não pode "pegar carona"):
  // o ganho vira empurrão, que some rápido, e o kart dá uma rodadinha se a batida foi forte.
  if (shove) {
    const victim = a.boost > 0 ? b : a;
    if (victim !== b || moveB) {
      const before = victim === a ? preA : preB;
      const extra = victim.speed - Math.max(0, before);
      if (extra > 0) {
        victim.speed -= extra;
        victim.pushX += Math.sin(victim.heading) * extra;
        victim.pushZ += Math.cos(victim.heading) * extra;
      }
      if (-vn > 12) victim.spin = Math.max(victim.spin, PHYS.shoveSpin);
    }
  }
  return { impact: -vn, shove };
}

/** Resolve todas as batidas (algumas iterações, para filas de karts encostados). */
export function collideKarts(karts: KartPhysics[], onContact?: (a: number, b: number, r: ContactResult) => void, iterations = 3) {
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < karts.length; i++) {
      for (let j = i + 1; j < karts.length; j++) {
        const r = resolveKartContact(karts[i], karts[j]);
        if (r && it === 0 && onContact) onContact(i, j, r);
      }
    }
  }
}
