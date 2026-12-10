/**
 * Bot da sinuca. Monta tacadas candidatas pela "bola fantasma" (onde a branca precisa encostar
 * para mandar a bola na caçapa), descarta as que têm bola no caminho, simula as melhores com a
 * física de verdade e escolhe a de melhor resultado (caçapar sem falta e deixar a branca boa
 * para a próxima). A dificuldade muda o erro na execução e o quanto ele pensa.
 */
import {
  canPlaceCue,
  clampCuePlacement,
  cloneState,
  evaluateShot,
  FOOT_SPOT,
  HALF_L,
  HALF_W,
  HEAD_STRING_X,
  isOnEight,
  legalTargets,
  PHYS,
  POCKETS,
  R,
  simulate,
  type Difficulty,
  type RulesState,
  type Shot,
  type TableState,
} from "@plasoft/shared";

export interface BotPlan {
  shot: Shot;
  /** Bola na mão: onde colocar a branca. */
  place?: { x: number; z: number };
  /** Só para debug/benchmark: nota da tacada escolhida. */
  score: number;
}

export const DIFFICULTY_TUNING: Record<Difficulty, { angleNoiseDeg: number; powerNoise: number; candidates: number; pickTop: number }> = {
  // Erra uns graus e às vezes não escolhe a melhor
  normal: { angleNoiseDeg: 1.1, powerNoise: 0.1, candidates: 8, pickTop: 3 },
  dificil: { angleNoiseDeg: 0.4, powerNoise: 0.05, candidates: 14, pickTop: 1 },
  insano: { angleNoiseDeg: 0.12, powerNoise: 0.02, candidates: 22, pickTop: 1 },
};

interface Candidate {
  angle: number;
  geo: number;
  /** Velocidade estimada que a branca precisa ter. */
  speed: number;
}

/** Força (0..1) que dá essa velocidade na branca (inverso da curva de applyShot). */
export function speedToPower(v: number) {
  const k = Math.min(1, Math.max(0, v / PHYS.maxShotSpeed));
  // 0.88 p² + 0.12 p - k = 0
  return Math.min(1, (-0.12 + Math.sqrt(0.0144 + 4 * 0.88 * k)) / (2 * 0.88));
}

/** Velocidade para uma bola andar `d` metros e ainda chegar com `vEnd`. */
function speedFor(d: number, vEnd: number) {
  return Math.sqrt(vEnd * vEnd + 2 * PHYS.rollDecel * d) + PHYS.drag * d;
}

/** Tem bola (fora as ignoradas) perto demais do segmento? */
function blocked(s: TableState, ax: number, az: number, bx: number, bz: number, ignore: number[], clearance = 2 * R - 0.002) {
  const ex = bx - ax;
  const ez = bz - az;
  const len2 = ex * ex + ez * ez;
  for (const b of s.balls) {
    if (!b.on || ignore.includes(b.n)) continue;
    let t = ((b.x - ax) * ex + (b.z - az) * ez) / len2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(b.x - (ax + ex * t), b.z - (az + ez * t));
    if (d < clearance) return true;
  }
  return false;
}

/** Ponto de mira dentro da caçapa (um pouco para dentro da mesa, no meio da boca). */
function pocketAim(i: number) {
  const p = POCKETS[i];
  if (p.side) return { x: p.x, z: Math.sign(p.z) * (HALF_W - 0.005) };
  return { x: Math.sign(p.x) * (HALF_L - 0.02), z: Math.sign(p.z) * (HALF_W - 0.02) };
}

/** Tacadas diretas boas a partir da posição atual da branca. */
function directCandidates(s: TableState, targets: number[]): Candidate[] {
  const cue = s.balls[0];
  const out: Candidate[] = [];
  for (const n of targets) {
    const t = s.balls[n];
    for (let i = 0; i < POCKETS.length; i++) {
      const p = pocketAim(i);
      let dx = p.x - t.x;
      let dz = p.z - t.z;
      const d2 = Math.hypot(dx, dz);
      dx /= d2;
      dz /= d2;
      // Caçapa do meio só aceita bola chegando de frente
      if (POCKETS[i].side && Math.abs(dz) < 0.45) continue;
      const gx = t.x - dx * 2 * R;
      const gz = t.z - dz * 2 * R;
      let ax = gx - cue.x;
      let az = gz - cue.z;
      const d1 = Math.hypot(ax, az);
      if (d1 < 1e-4) continue;
      ax /= d1;
      az /= d1;
      const cut = ax * dx + az * dz;
      if (cut < 0.2) continue;
      if (blocked(s, cue.x, cue.z, gx, gz, [0, n])) continue;
      if (blocked(s, t.x, t.z, p.x, p.z, [0, n])) continue;
      const geo = (cut * cut) / (1 + d1 * 0.7 + d2 * 1.1);
      const vObj = speedFor(d2, 0.45);
      const vCue = speedFor(d1, vObj / (0.97 * cut));
      out.push({ angle: Math.atan2(az, ax), geo, speed: vCue });
    }
  }
  return out;
}

/** Nota geométrica da melhor tacada a partir desta mesa (para avaliar a posição da branca). */
function positionValue(s: TableState, targets: number[]) {
  if (!s.balls[0].on) return 0;
  let best = 0;
  for (const c of directCandidates(s, targets)) best = Math.max(best, c.geo);
  return best;
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function gauss(rnd: () => number) {
  const u = Math.max(1e-9, rnd());
  const v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Onde colocar a branca na bola na mão: atrás de uma bola boa, na linha da caçapa. */
function placementCandidates(s: TableState, targets: number[], kitchen: boolean) {
  const spots: { x: number; z: number }[] = [];
  for (const n of targets) {
    const t = s.balls[n];
    for (let i = 0; i < POCKETS.length; i++) {
      const p = pocketAim(i);
      const d = Math.hypot(p.x - t.x, p.z - t.z);
      const dx = (t.x - p.x) / d;
      const dz = (t.z - p.z) / d;
      for (const back of [0.22, 0.4]) {
        // Um pouco fora da linha para não ficar sem ângulo nenhum
        const x = t.x + dx * back + -dz * 0.03;
        const z = t.z + dz * back + dx * 0.03;
        if (canPlaceCue(s, x, z, kitchen)) spots.push({ x, z });
      }
    }
  }
  if (kitchen || !spots.length) {
    for (const z of [-0.4, -0.2, 0, 0.2, 0.4]) {
      const p = clampCuePlacement(s, HEAD_STRING_X - 0.1, z, kitchen);
      spots.push(p);
    }
  }
  return spots;
}

/**
 * Escolhe a tacada. `ballInHand`: pode mexer a branca (`kitchen` = só atrás da linha).
 */
export function planShot(
  table: TableState,
  rules: RulesState,
  ballInHand: boolean,
  kitchen: boolean,
  difficulty: Difficulty,
  rnd: () => number = Math.random,
): BotPlan {
  const tune = DIFFICULTY_TUNING[difficulty];
  const me = rules.turn;
  const group = rules.groups[me];

  // Saída: pancada na ponta do triângulo
  if (rules.breakShot) {
    const place = ballInHand ? clampCuePlacement(table, HEAD_STRING_X - 0.02, (rnd() - 0.5) * 0.3, true) : undefined;
    const cx = place?.x ?? table.balls[0].x;
    const cz = place?.z ?? table.balls[0].z;
    const angle = Math.atan2(FOOT_SPOT.z - cz, FOOT_SPOT.x - cx) + gauss(rnd) * 0.004;
    return { shot: { angle, power: difficulty === "normal" ? 0.88 : 0.97, spinX: 0, spinY: -0.15 }, place, score: 0 };
  }

  const targets = legalTargets(table, group);
  const placements = ballInHand ? placementCandidates(table, targets, kitchen) : [{ x: table.balls[0].x, z: table.balls[0].z }];

  // Candidatos geométricos de todas as posições possíveis da branca
  type Option = { place?: { x: number; z: number }; angle: number; geo: number; speed: number };
  let options: Option[] = [];
  for (const pl of placements) {
    const s = cloneState(table);
    s.balls[0].x = pl.x;
    s.balls[0].z = pl.z;
    s.balls[0].on = true;
    for (const c of directCandidates(s, targets)) options.push({ ...c, place: ballInHand ? pl : undefined });
  }
  options.sort((a, b) => b.geo - a.geo);
  options = options.slice(0, tune.candidates);

  // Sem tacada direta: bate de leve na bola legal mais perto (evita falta)
  if (!options.length) {
    const pl = placements[0];
    const cue = { x: pl.x, z: pl.z };
    let bestN = targets[0];
    let bestD = Infinity;
    for (const n of targets) {
      const b = table.balls[n];
      const d = Math.hypot(b.x - cue.x, b.z - cue.z);
      const s = cloneState(table);
      Object.assign(s.balls[0], { x: cue.x, z: cue.z, on: true });
      if (!blocked(s, cue.x, cue.z, b.x, b.z, [0, n]) && d < bestD) {
        bestD = d;
        bestN = n;
      }
    }
    const b = table.balls[bestN];
    for (const back of [0, 0.004, -0.004, 0.012, -0.012]) {
      options.push({
        angle: Math.atan2(b.z - cue.z, b.x - cue.x) + back,
        geo: 0,
        speed: speedFor(Math.min(4, bestD + 1.2), 0.3),
        place: ballInHand ? pl : undefined,
      });
    }
  }

  // Simula cada candidato em algumas forças e com/sem efeito
  const opponentGroup = rules.groups[1 - me];
  let scored: { plan: BotPlan; score: number }[] = [];
  for (const o of options) {
    const base = speedToPower(o.speed);
    for (const mult of [1, 1.35, 1.8]) {
      for (const spinY of [0, -0.45, 0.4]) {
        const power = Math.min(1, Math.max(0.06, base * mult));
        const shot: Shot = { angle: o.angle, power, spinX: 0, spinY };
        const s = cloneState(table);
        if (o.place) Object.assign(s.balls[0], { x: o.place.x, z: o.place.z, on: true, vx: 0, vz: 0 });
        const { log } = simulate(s, shot, { dt: 1 / 400, maxTime: 14 });
        const out = evaluateShot(rules, s, log);
        let score = 0;
        if (out.win === me) score = 2000;
        else if (out.win !== null) score = -2000;
        else if (out.foul) score = -300;
        else if (out.keepTurn) {
          const myGroup = out.assignGroup ?? group;
          const next = legalTargets(s, myGroup);
          score = 200 + out.pottedOwn.length * 25 + positionValue(s, next) * 400;
          if (isOnEight(s, myGroup) && s.balls[8].on) score += 30;
        } else {
          // Errou sem falta: quanto pior a mesa para o adversário, melhor
          const theirs = legalTargets(s, opponentGroup ?? null);
          score = -positionValue(s, theirs) * 300;
        }
        // Pequena preferência por menos força (mais controle)
        score -= power * 8;
        scored.push({ plan: { shot, place: o.place, score }, score });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const pick = scored[Math.floor(rnd() * Math.min(tune.pickTop, scored.length))] ?? scored[0];
  const plan = pick.plan;

  // Erro de execução
  plan.shot = {
    ...plan.shot,
    angle: wrap(plan.shot.angle + gauss(rnd) * ((tune.angleNoiseDeg * Math.PI) / 180)),
    power: Math.min(1, Math.max(0.04, plan.shot.power * (1 + gauss(rnd) * tune.powerNoise))),
  };
  return plan;
}
