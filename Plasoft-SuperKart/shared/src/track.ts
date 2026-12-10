/**
 * Pista: uma linha central fechada (spline Catmull-Rom) com largura fixa.
 * Servidor e cliente geram exatamente a mesma pista a partir dos mesmos pontos.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface TrackDef {
  /** Identificador usado no protocolo (lobby → servidor). */
  id: string;
  name: string;
  /** Pontos de controle da linha central, em ordem, formando um circuito fechado. */
  controlPoints: [number, number][];
  /** Meia largura do asfalto. */
  halfWidth: number;
  /** Distância extra de grama até o muro. */
  grassMargin: number;
  /** Distâncias (ao longo da pista) onde ficam as fileiras de caixas de item. */
  itemRows: number[];
  /** Placas de turbo no asfalto: [distância ao longo da pista (fração da volta), deslocamento lateral]. */
  boostPads: [number, number][];
  /**
   * Trechos elevados (ponte/viaduto): centro (fração da volta), altura (m), meio comprimento
   * do trecho plano em cima (m) e comprimento de cada rampa (m).
   */
  bridges?: { at: number; height: number; flat: number; ramp: number }[];
  /** Trechos dentro da água (vau, beira do rio): de/até (frações da volta, sem passar da largada). */
  water?: { from: number; to: number }[];
}

/** Na água a máxima cai para esta fração (o kart "patina" no rio). */
export const WATER_TOP_FACTOR = 0.8;
/** Diferença de altura a partir da qual dois karts (ou kart e item) estão em andares diferentes. */
export const LEVEL_GAP = 3;

/** Tamanho da placa de turbo (meia largura / meio comprimento, em m). */
export const BOOST_PAD = { halfWidth: 2.6, halfLength: 3.2 };

/**
 * Pista 1: "Circuito Plasoft" (Lages/SC). O sentido da corrida segue a ordem dos pontos.
 * Reta principal na frente do prédio da Plasoft → curva rápida → grampo → "S" →
 * reta oposta (boa para o café) → curvão → chicane → última curva.
 * ~1,36 km por volta, 26 m de asfalto: dá para andar lado a lado e ultrapassar.
 */
export const PLASOFT_CIRCUIT: TrackDef = {
  id: "plasoft",
  name: "Circuito Plasoft",
  controlPoints: [
    [0, 110], // largada/chegada
    [0, -40],
    [6, -110],
    [35, -160], // curva 1: rápida para a direita
    [90, -180],
    [150, -175],
    [195, -150], // grampo
    [205, -110],
    [180, -88],
    [140, -95],
    [105, -80], // "S"
    [95, -45],
    [120, -15],
    [150, 0],
    [200, 10], // reta oposta
    [270, 15],
    [310, 45], // curvão
    [315, 100],
    [285, 140],
    [230, 150],
    [190, 125], // chicane
    [160, 140],
    [120, 175],
    [70, 185],
    [25, 165], // última curva para a reta
  ],
  halfWidth: 13,
  grassMargin: 7,
  itemRows: [0.1, 0.32, 0.5, 0.68, 0.86],
  // Reta principal, saída do grampo, reta oposta e saída da chicane
  boostPads: [
    [0.05, -6],
    [0.05, 6],
    [0.385, -5],
    [0.55, 0],
    [0.83, 7],
  ],
};

/**
 * Pista 2: "Parque Jonas Ramos" (o Tanque, Lages/SC), em volta do lago, seguindo o desenho
 * do parque no mapa (x = leste, z = sul). O lago fica sempre à direita de quem corre.
 * Reta principal no lado leste (calçadão da rua) → curva para a diagonal sul → grampo na
 * ponta sudoeste → "S" pelo lado oeste do lago → subida pela Rua Zeca Neves, com a
 * biblioteca por dentro → grampo da rotatória → volta para a reta.
 * ~1,55 km por volta, 24 m de asfalto.
 */
export const JONAS_RAMOS_PARK: TrackDef = {
  id: "jonas-ramos",
  name: "Parque Jonas Ramos",
  controlPoints: [
    [176, -213], // largada/chegada, no calçadão do lado leste
    [177, -123],
    [171, -39],
    [146, 17], // curva para a diagonal sul
    [95, 54],
    [28, 92],
    [-28, 120],
    [-78, 157],
    [-129, 193],
    [-174, 222], // grampo da ponta sudoeste
    [-213, 233],
    [-232, 207],
    [-207, 168],
    [-162, 140],
    [-140, 101], // "S" do lado oeste do lago
    [-140, 56],
    [-115, 17],
    [-84, -9],
    [-59, -47],
    [-37, -90],
    [-8, -132],
    [28, -159], // Rua Zeca Neves, com a biblioteca à direita
    [64, -190],
    [86, -233],
    [102, -280],
    [120, -319], // grampo da rotatória
    [151, -345],
    [185, -334],
    [192, -291],
    [183, -258],
  ],
  halfWidth: 12,
  grassMargin: 6,
  itemRows: [0.12, 0.34, 0.52, 0.7, 0.88],
  // Reta do calçadão, diagonal sul, saída do grampo sudoeste, reta do lado oeste e Rua Zeca Neves
  boostPads: [
    [0.04, 0],
    [0.21, -5],
    [0.21, 5],
    [0.47, 4],
    [0.63, 0],
    [0.79, -5],
  ],
};

/**
 * Pista 3: "Volta de Lages", um 8 pela cidade. A diagonal de ida passa POR BAIXO do viaduto
 * e a de volta passa POR CIMA dele. Reta da largada em frente à Catedral → grampo do sudoeste →
 * diagonal por baixo do viaduto → curvão norte → "S" com o vau do Rio Caveiras (pista dentro
 * da água) → curvão sul → subida do viaduto "Princesa da Serra" → curvão noroeste → reta.
 * ~1,77 km por volta, 24 m de asfalto. O cruzamento fica em (0, 0).
 */
export const LAGES_TOUR: TrackDef = {
  id: "lages",
  name: "Volta de Lages",
  controlPoints: [
    [-264, -62], // largada/chegada, em frente à Catedral
    [-264, 40],
    [-252, 108], // grampo do sudoeste
    [-210, 128],
    [-178, 104],
    [-145, 92],
    [-115, 108],
    [-79, 79], // diagonal de ida: por baixo do viaduto
    [-40, 40],
    [40, -40],
    [79, -79],
    [123, -128], // curvão norte
    [185, -154],
    [235, -140],
    [250, -100], // "S" com o vau do rio
    [215, -60],
    [215, -15],
    [260, 20],
    [268, 70], // curvão sul
    [230, 115],
    [163, 132],
    [110, 110],
    [79, 79], // diagonal de volta: sobe o viaduto
    [40, 40],
    [-40, -40],
    [-79, -79],
    [-123, -128], // curvão noroeste
    [-185, -154],
    [-238, -128],
  ],
  halfWidth: 12,
  grassMargin: 6,
  itemRows: [0.1, 0.33, 0.47, 0.64, 0.92],
  // Reta da largada, saída do grampo, saída do "S", em cima do viaduto e na volta para a reta
  boostPads: [
    [0.03, -5],
    [0.03, 5],
    [0.21, 0],
    [0.6, -4],
    [0.785, 0],
    [0.95, 4],
  ],
  bridges: [{ at: 0.785, height: 8, flat: 36, ramp: 75 }],
  water: [{ from: 0.509, to: 0.527 }],
};

/**
 * Pista 4: "Praia de Água Doce" (Pará). O meme do Frantchelle: praia sim, mas de rio.
 * Reta da largada na areia → entrada no rio (166 m com água até a roda, mais lento) →
 * grampo da saída da água → chicane apertada → curvão → grampo do sul → "S" pela mata
 * das redes → curva final. ~1,46 km, 22 m de asfalto: curta e travada, para brigar o tempo todo.
 * O rio fica ao norte (z negativo).
 */
export const FRESHWATER_BEACH: TrackDef = {
  id: "praia",
  name: "Praia de Água Doce",
  controlPoints: [
    [-180, -20], // largada/chegada, na areia
    [-60, -20],
    [20, -30],
    [70, -62], // entra no rio
    [125, -88],
    [180, -78],
    [215, -42], // grampo da saída da água
    [212, 8],
    [178, 36], // chicane
    [132, 28],
    [100, 58],
    [128, 98],
    [182, 118], // curvão
    [214, 158],
    [176, 200], // grampo do sul
    [112, 192],
    [45, 152], // "S" da mata das redes
    [-18, 172],
    [-78, 140],
    [-132, 166],
    [-192, 138],
    [-232, 84], // curva final
    [-238, 24],
    [-216, -12],
  ],
  halfWidth: 11,
  grassMargin: 6,
  itemRows: [0.07, 0.24, 0.47, 0.66, 0.86],
  // Linhas alternativas: um turbo de cada lado no rio, um só de um lado na reta e no "S"
  boostPads: [
    [0.04, -5],
    [0.2, 5],
    [0.25, -5],
    [0.5, 0],
    [0.73, 5],
    [0.94, -4],
  ],
  water: [{ from: 0.165, to: 0.285 }],
};

/** Pistas que o anfitrião pode escolher no lobby (a primeira é a padrão). */
export const TRACKS: TrackDef[] = [PLASOFT_CIRCUIT, JONAS_RAMOS_PARK, LAGES_TOUR, FRESHWATER_BEACH];
export const DEFAULT_TRACK = PLASOFT_CIRCUIT.id;

export function getTrackDef(id: string | undefined): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export interface Track {
  def: TrackDef;
  /** Amostras da linha central, espaçadas uniformemente. */
  points: Vec2[];
  /** Tangente unitária em cada amostra (direção da corrida). */
  tangents: Vec2[];
  /** Distância acumulada desde a largada em cada amostra. */
  dist: number[];
  /** Comprimento total da volta. */
  length: number;
  /** Espaçamento entre amostras. */
  step: number;
  halfWidth: number;
  wallDist: number;
  /** Placas de turbo: distância ao longo da pista e deslocamento lateral (+ = direita). */
  boostPads: { d: number; lateral: number }[];
  /** Altura do asfalto em cada amostra (0 = chão; ponte acima). */
  heights: number[];
  /** Trechos dentro da água: índices das amostras (de/até, inclusive). */
  water: { from: number; to: number }[];
}

const SAMPLE_STEP = 1.5;

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrack(def: TrackDef): Track {
  const cp = def.controlPoints;
  const n = cp.length;

  // 1) Amostragem densa da spline.
  const dense: Vec2[] = [];
  const perSeg = 60;
  for (let i = 0; i < n; i++) {
    const p0 = cp[(i - 1 + n) % n];
    const p1 = cp[i];
    const p2 = cp[(i + 1) % n];
    const p3 = cp[(i + 2) % n];
    for (let s = 0; s < perSeg; s++) {
      const t = s / perSeg;
      dense.push({ x: catmullRom(p0[0], p1[0], p2[0], p3[0], t), z: catmullRom(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }

  // 2) Reamostragem por comprimento de arco (espaçamento uniforme).
  const cum: number[] = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cum[dense.length];
  const count = Math.round(total / SAMPLE_STEP);
  const step = total / count;
  const points: Vec2[] = [];
  let j = 0;
  for (let k = 0; k < count; k++) {
    const d = k * step;
    while (cum[j + 1] < d) j++;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const f = (d - cum[j]) / (cum[j + 1] - cum[j] || 1);
    points.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f });
  }

  const tangents: Vec2[] = points.map((_, i) => {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  });

  // Altura: rampas suaves (smoothstep) subindo até o trecho plano de cada ponte
  const heights = points.map((_, i) => {
    let h = 0;
    for (const b of def.bridges ?? []) {
      let along = Math.abs(i * step - b.at * total);
      along = Math.min(along, total - along);
      const t = 1 - (along - b.flat) / b.ramp;
      const k = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      h = Math.max(h, b.height * k);
    }
    return h;
  });

  return {
    def,
    points,
    tangents,
    heights,
    water: (def.water ?? []).map((w) => ({ from: Math.round(w.from * count), to: Math.round(w.to * count) })),
    dist: points.map((_, i) => i * step),
    length: total,
    step,
    halfWidth: def.halfWidth,
    wallDist: def.halfWidth + def.grassMargin,
    boostPads: def.boostPads.map(([f, lateral]) => ({ d: f * total, lateral })),
  };
}

/** Altura do asfalto no ponto (x, z) perto da amostra `index` (interpola até a próxima amostra). */
export function heightAt(track: Track, index: number, x: number, z: number): number {
  const n = track.points.length;
  const p = track.points[index];
  const t = track.tangents[index];
  const along = (x - p.x) * t.x + (z - p.z) * t.z;
  const j = along >= 0 ? (index + 1) % n : (index - 1 + n) % n;
  const f = Math.min(1, Math.abs(along) / track.step);
  return track.heights[index] + (track.heights[j] - track.heights[index]) * f;
}

/** Inclinação da pista (subida por metro, no sentido da corrida) na amostra `index`. */
export function slopeAt(track: Track, index: number): number {
  const n = track.points.length;
  return (track.heights[(index + 1) % n] - track.heights[(index - 1 + n) % n]) / (2 * track.step);
}

/** A amostra `index` está num trecho dentro da água? (de muro a muro) */
export function inWater(track: Track, index: number): boolean {
  for (const w of track.water) if (index >= w.from && index <= w.to) return true;
  return false;
}

/** O ponto (amostra `index`, deslocamento `lateral`) está em cima de alguma placa de turbo? */
export function onBoostPad(track: Track, index: number, lateral: number): boolean {
  const d = track.dist[index];
  for (const pad of track.boostPads) {
    let along = d - pad.d;
    if (along > track.length / 2) along -= track.length;
    else if (along < -track.length / 2) along += track.length;
    if (Math.abs(along) < BOOST_PAD.halfLength && Math.abs(lateral - pad.lateral) < BOOST_PAD.halfWidth) return true;
  }
  return false;
}

export interface TrackQuery {
  /** Índice da amostra mais próxima. */
  index: number;
  /** Deslocamento lateral com sinal (positivo = à direita de quem corre). */
  lateral: number;
}

/**
 * Procura a amostra mais próxima perto de um índice conhecido (busca local).
 * A busca local impede que o kart "pule" para outro trecho da pista que passe perto.
 */
export function queryTrack(track: Track, x: number, z: number, hint: number, window = 25): TrackQuery {
  const n = track.points.length;
  let best = hint;
  let bestD = Infinity;
  for (let o = -window; o <= window; o++) {
    const i = (((hint + o) % n) + n) % n;
    const p = track.points[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = track.points[best];
  const t = track.tangents[best];
  // Direita de quem corre = (-t.z, t.x) quando a frente é (sin h, cos h) com y para cima.
  const lateral = (x - p.x) * -t.z + (z - p.z) * t.x;
  return { index: best, lateral };
}

/** Busca global (usada só na largada/reaparecimento). */
export function nearestIndex(track: Track, x: number, z: number): number {
  let best = 0;
  let bestD = Infinity;
  track.points.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Posição a uma distância `d` ao longo da pista, com deslocamento lateral. */
export function pointAt(track: Track, d: number, lateral = 0): { x: number; z: number; heading: number; index: number } {
  const n = track.points.length;
  const idx = ((Math.round(d / track.step) % n) + n) % n;
  const p = track.points[idx];
  const t = track.tangents[idx];
  // Direita de quem corre = (-t.z, t.x); ver queryTrack.
  const rx = -t.z;
  const rz = t.x;
  return {
    x: p.x + rx * lateral,
    z: p.z + rz * lateral,
    heading: Math.atan2(t.x, t.z),
    index: idx,
  };
}

/** Posições do grid de largada (atrás da linha), duas filas alternadas. */
export function gridPositions(track: Track, count: number) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const d = track.length - 6 - row * 6 - (i % 2) * 2.5;
    out.push(pointAt(track, d, side * 4.5));
  }
  return out;
}

/** Posições das caixas de item (`y` = altura do asfalto embaixo delas). */
export function itemBoxPositions(track: Track): (Vec2 & { y: number })[] {
  const out: (Vec2 & { y: number })[] = [];
  for (const f of track.def.itemRows) {
    const w = track.halfWidth * 0.62;
    for (const lat of [-w, -w / 3, w / 3, w]) {
      const p = pointAt(track, f * track.length, lat);
      out.push({ x: p.x, z: p.z, y: track.heights[p.index] });
    }
  }
  return out;
}
