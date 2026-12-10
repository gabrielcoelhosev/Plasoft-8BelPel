/** Testa tacadas em direção às caçapas de canto e do meio: a bola tem que cair. */
import { emptyState, simulate, POCKETS, HALF_L, HALF_W } from "@plasoft/shared";
let ok = 0, bad = 0;
for (let i = 0; i < 4000; i++) {
  const s = emptyState();
  const x = (Math.random() * 2 - 1) * (HALF_L - 0.1);
  const z = (Math.random() * 2 - 1) * (HALF_W - 0.1);
  Object.assign(s.balls[0], { x, z, on: true });
  const p = POCKETS[i % 6];
  // mira no ponto da boca (um pouco pra dentro da mesa)
  const tx = p.side ? 0 : Math.sign(p.x) * (HALF_L - 0.02);
  const tz = Math.sign(p.z) * (HALF_W - (p.side ? 0.0 : 0.02));
  const ang = Math.atan2(tz - z, tx - x) + (Math.random() - 0.5) * 0.004;
  const pow = 0.5 + Math.random() * 0.5;
  if (p.side && Math.abs(Math.sin(ang)) < 0.6) continue; // caçapa do meio de lado não vale
  const { log } = simulate(s, { angle: ang, power: pow, spinX: 0, spinY: 0 });
  if (log.pocketed.includes(0)) ok++;
  else { bad++; if (bad < 6) console.log("não caiu:", { pocket: i % 6, x: x.toFixed(2), z: z.toFixed(2), pow: pow.toFixed(2) }); }
}
console.log(`caíram ${ok}, não caíram ${bad} (${((100 * ok) / (ok + bad)).toFixed(1)}%)`);
