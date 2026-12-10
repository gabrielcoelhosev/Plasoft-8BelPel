/** Benchmark dos bots (sem rede, sem itens): npm run bench:bots -w server -- dificil   (FIX=1 = todos no mesmo ritmo; TRACK=jonas-ramos, lages ou praia = outra pista) */
import { buildTrack, getTrackDef, gridPositions, newKartPhysics, stepKart, collideKarts, EMPTY_INPUT } from "@plasoft/shared";
import { botInput, makeBotBrain } from "../bot.js";
const track = buildTrack(getTrackDef(process.env.TRACK));
const diff = (process.argv[2] ?? "normal") as any;
const N = 7, dt = 1 / 60;
const grid = gridPositions(track, N);
const karts: any[] = grid.map((g, i) => ({ id: "b" + i, bot: true, phys: newKartPhysics(g.x, g.z, g.heading, g.index), input: { ...EMPTY_INPUT }, lap: 0, place: i + 1, item: null, rolling: 0, finished: false, finishTime: 0, brain: makeBotBrain(diff), speedFactor: 1, baseSpeed: 1, smoke: 0 }));
for (const k of karts) { k.speedFactor = process.env.FIX ? 1 : k.brain.baseSpeed; }
let t = 0, wallHits = 0; const prevSpeed = karts.map(() => 0);
const n = track.points.length;
while (t < 200 && karts.some((k) => !k.finished)) {
  for (const [i, k] of karts.entries()) {
    if (k.finished) continue;
    const input = botInput(k, karts, [], track, dt, () => {}, diff);
    const prev = k.phys.trackIndex;
    stepKart(k.phys, input, dt, track, k.speedFactor);
    const d = k.phys.trackIndex - prev;
    if (d < -n / 2) k.lap++; else if (d > n / 2) k.lap--;
    if (k.lap > 2) { k.finished = true; k.finishTime = t; }
    // batida no muro: perdeu muita velocidade de uma vez sem frear
    if (prevSpeed[i] - k.phys.speed > 4) wallHits++;
    prevSpeed[i] = k.phys.speed;
  }
  collideKarts(karts.map((k) => k.phys));
  t += dt;
}
const times = karts.map((k) => k.finished ? k.finishTime : NaN).sort((a, b) => a - b);
console.log(`${diff}: 2 voltas em ${times.map((x) => x.toFixed(1)).join(" / ")}s | perdas bruscas de velocidade: ${wallHits}`);
