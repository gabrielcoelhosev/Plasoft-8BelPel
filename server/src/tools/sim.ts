/**
 * Teste offline: bot contra bot, sem servidor.
 *   npm run sim -w server -- [dificuldade] [partidas]
 * Mostra quantas tacadas cada partida levou, quem ganhou e o tempo médio que o bot leva para pensar.
 */
import {
  clampCuePlacement,
  DIFFICULTIES,
  emptyState,
  evaluateShot,
  FOOT_SPOT,
  HEAD_SPOT,
  rackPositions,
  simulate,
  spotBall,
  type Difficulty,
  type Group,
} from "@plasoft/shared";
import { planShot } from "../bot.js";

const diff = (DIFFICULTIES.find((d) => d.id === process.argv[2])?.id ?? "dificil") as Difficulty;
const games = Number(process.argv[3]) || 10;

let totalShots = 0;
let thinkMs = 0;
let plans = 0;
let fouls = 0;
let maxRoll = 0;
const reasons = new Map<string, number>();

for (let g = 0; g < games; g++) {
  const s = emptyState();
  for (const r of rackPositions()) Object.assign(s.balls[r.n], { x: r.x, z: r.z, on: true });
  Object.assign(s.balls[0], { x: HEAD_SPOT.x, z: HEAD_SPOT.z, on: true });
  const groups: [Group | null, Group | null] = [null, null];
  let turn: 0 | 1 = 0;
  let breakShot = true;
  let ballInHand = true;
  let kitchen = true;
  let shots = 0;
  let result = "";
  while (shots < 200) {
    const t0 = performance.now();
    const plan = planShot(s, { groups, turn, breakShot }, ballInHand, kitchen, diff);
    thinkMs += performance.now() - t0;
    plans++;
    if (plan.place) Object.assign(s.balls[0], { x: plan.place.x, z: plan.place.z, on: true });
    const { log, time } = simulate(s, plan.shot, { dt: 1 / 720, maxTime: 30 });
    maxRoll = Math.max(maxRoll, time);
    shots++;
    const out = evaluateShot({ groups, turn, breakShot }, s, log);
    if (out.foul) fouls++;
    if (out.win !== null) {
      result = `jogador ${out.win + 1} (${out.winReason})`;
      reasons.set(out.winReason!.replace(/\(.*\)/, "(falta)"), (reasons.get(out.winReason!.replace(/\(.*\)/, "(falta)")) ?? 0) + 1);
      break;
    }
    if (out.respot8) spotBall(s, 8, FOOT_SPOT.x);
    if (out.assignGroup) {
      groups[turn] = out.assignGroup;
      groups[1 - turn] = out.assignGroup === "lisas" ? "listradas" : "lisas";
    }
    if (!s.balls[0].on) {
      const p = clampCuePlacement(s, HEAD_SPOT.x, 0, false);
      Object.assign(s.balls[0], { x: p.x, z: p.z, on: true });
    }
    breakShot = false;
    kitchen = false;
    ballInHand = out.ballInHand;
    if (!out.keepTurn) turn = (1 - turn) as 0 | 1;
  }
  totalShots += shots;
  console.log(`partida ${g + 1}: ${shots} tacadas, venceu ${result || "ninguém (limite)"}`);
}
console.log(`\n[${diff}] média ${(totalShots / games).toFixed(1)} tacadas/partida, faltas ${fouls}, bot pensa ${(thinkMs / plans).toFixed(0)} ms, tacada mais longa ${maxRoll.toFixed(1)} s`);
console.log("fins:", Object.fromEntries(reasons));
