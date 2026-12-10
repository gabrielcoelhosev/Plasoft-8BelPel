/**
 * Mesa de sinuca (bola 8). Unidades em metros; plano x/z, com +x para o lado do triângulo.
 * A mesa é de 9 pés: área de jogo de 2,54 × 1,27 m, bolas de 57,15 mm.
 */

export const TABLE = {
  /** Comprimento da área de jogo (eixo x). */
  length: 2.54,
  /** Largura da área de jogo (eixo z). */
  width: 1.27,
  /** Raio da bola. */
  ballRadius: 0.028575,
  /** Distância do canto até onde a tabela começa (boca da caçapa de canto). */
  cornerMouth: 0.075,
  /** Meia largura da boca da caçapa do meio. */
  sideMouth: 0.068,
  /** Raio de captura das caçapas. */
  pocketRadius: 0.062,
} as const;

export const HALF_L = TABLE.length / 2;
export const HALF_W = TABLE.width / 2;
export const R = TABLE.ballRadius;

/** Linha de saída (cabeceira): a branca fica atrás dela na saída. */
export const HEAD_STRING_X = -TABLE.length / 4;
/** Marca do pé: onde fica a bola da ponta do triângulo. */
export const FOOT_SPOT = { x: TABLE.length / 4, z: 0 };
/** Marca da cabeceira: onde a branca começa. */
export const HEAD_SPOT = { x: -TABLE.length / 4, z: 0 };

export interface Pocket {
  x: number;
  z: number;
  /** Caçapa do meio? */
  side: boolean;
}

export const POCKETS: Pocket[] = [
  { x: -HALF_L - 0.012, z: -HALF_W - 0.012, side: false },
  { x: 0, z: -HALF_W - 0.035, side: true },
  { x: HALF_L + 0.012, z: -HALF_W - 0.012, side: false },
  { x: -HALF_L - 0.012, z: HALF_W + 0.012, side: false },
  { x: 0, z: HALF_W + 0.035, side: true },
  { x: HALF_L + 0.012, z: HALF_W + 0.012, side: false },
];

/** Segmento de tabela (a linha onde o CENTRO da bola encosta é este segmento deslocado de R). */
export interface Cushion {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

const cm = TABLE.cornerMouth;
const sm = TABLE.sideMouth;
/** Profundidade das "bocas": a tabela dobra para dentro da caçapa. */
const JAW = 0.05;

function seg(ax: number, az: number, bx: number, bz: number): Cushion {
  return { ax, az, bx, bz };
}

/**
 * Tabelas: 6 retas entre as caçapas, cada uma com as duas "bochechas" (jaws) dobrando
 * para dentro da caçapa. As pontas são arredondadas (colisão de cápsula).
 */
export const CUSHIONS: Cushion[] = (() => {
  const out: Cushion[] = [];
  for (const s of [-1, 1]) {
    const z = s * HALF_W;
    // Laterais compridas, duas metades (separadas pela caçapa do meio)
    out.push(seg(-HALF_L + cm, z, -sm, z));
    out.push(seg(sm, z, HALF_L - cm, z));
    // Bocas da caçapa do meio
    out.push(seg(-sm, z, -sm + 0.012, z + s * JAW));
    out.push(seg(sm, z, sm - 0.012, z + s * JAW));
    // Bocas das caçapas de canto, no lado comprido
    out.push(seg(-HALF_L + cm, z, -HALF_L + cm - JAW, z + s * JAW));
    out.push(seg(HALF_L - cm, z, HALF_L - cm + JAW, z + s * JAW));
  }
  for (const s of [-1, 1]) {
    const x = s * HALF_L;
    // Cabeceiras
    out.push(seg(x, -HALF_W + cm, x, HALF_W - cm));
    out.push(seg(x, -HALF_W + cm, x + s * JAW, -HALF_W + cm - JAW));
    out.push(seg(x, HALF_W - cm, x + s * JAW, HALF_W - cm + JAW));
  }
  return out;
})();

// ------------------------------------------------------------------ bolas

export type Group = "lisas" | "listradas";

export const GROUP_LABEL: Record<Group, string> = { lisas: "Lisas (1–7)", listradas: "Listradas (9–15)" };

export function groupOf(n: number): Group | null {
  if (n >= 1 && n <= 7) return "lisas";
  if (n >= 9 && n <= 15) return "listradas";
  return null;
}

export function ballsOfGroup(g: Group): number[] {
  return g === "lisas" ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
}

/** Cores oficiais (1–8; 9–15 repetem 1–7 em listra). */
export const BALL_COLORS = ["#f5f2e8", "#f2c600", "#1554c0", "#d11f1f", "#5a2a8c", "#f26a0a", "#137a3a", "#7b1e1e", "#111111"];

export function ballColor(n: number) {
  return n === 0 ? BALL_COLORS[0] : BALL_COLORS[n > 8 ? n - 8 : n];
}

export function isStripe(n: number) {
  return n >= 9;
}

/**
 * Triângulo da bola 8: a ponta na marca do pé, a 8 no meio da terceira fileira,
 * uma lisa e uma listrada nos cantos de trás, o resto embaralhado.
 * `rnd` é um gerador 0..1 (para o servidor poder sortear).
 */
export function rackPositions(rnd: () => number = Math.random): { n: number; x: number; z: number }[] {
  const gap = 0.0004; // folguinha entre as bolas
  const d = 2 * R + gap;
  const rowDx = d * Math.sqrt(3) / 2;
  const slots: { x: number; z: number }[] = [];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      slots.push({ x: FOOT_SPOT.x + row * rowDx, z: (i - row / 2) * d });
    }
  }
  // Índices: 0 ponta; 4 = meio da 3ª fileira; 10 e 14 = cantos de trás
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  shuffle(solids, rnd);
  shuffle(stripes, rnd);
  const order: number[] = new Array(15);
  order[4] = 8;
  const solidBack = rnd() < 0.5;
  order[10] = solidBack ? solids.pop()! : stripes.pop()!;
  order[14] = solidBack ? stripes.pop()! : solids.pop()!;
  const rest = shuffle([...solids, ...stripes], rnd);
  for (let i = 0; i < 15; i++) if (order[i] === undefined) order[i] = rest.pop()!;
  return slots.map((s, i) => ({ n: order[i], x: s.x, z: s.z }));
}

function shuffle<T>(a: T[], rnd: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
