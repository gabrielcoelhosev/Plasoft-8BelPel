/**
 * Cenário do Parque Jonas Ramos (o "Tanque", Lages/SC), montado a partir do mapa e das fotos:
 * lago de água esverdeada com borda de pedra, calçadão em volta, chafariz no meio,
 * pedalinhos de cisne, postes brancos curvos e de coluna, ciprestes e araucárias,
 * a Biblioteca Pública dentro do grampo da rotatória e prédios brancos em volta do parque.
 *
 * Mesmas coordenadas da pista JONAS_RAMOS_PARK (x = leste, z = sul). O lago fica à direita de quem corre.
 */
import * as THREE from "three";
import { type Track } from "@plasoft/shared";
import { besideTrack, palm } from "./plasoftScenery";

type Pt = [number, number];

/** Contorno do lago (do mapa, um pouco menor para caber o calçadão até o muro). */
const LAKE: Pt[] = [
  [49, -96], [73, -81], [88, -52], [83, -18], [59, 10], [30, 35], [1, 63], [-28, 83],
  [-61, 83], [-81, 54], [-76, 25], [-52, -4], [-23, -43], [1, -76], [25, -94],
];
/** Biblioteca Pública Municipal, entre a Rua Zeca Neves e a reta principal. */
const LIBRARY = { x: 118, z: -212 };

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function textTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ contorno do lago

/** Contorno fechado suavizado (Catmull-Rom). */
function smoothLoop(cp: Pt[], sub = 10): Pt[] {
  const out: Pt[] = [];
  const n = cp.length;
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [cp[(i - 1 + n) % n], cp[i], cp[(i + 1) % n], cp[(i + 2) % n]];
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      out.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  return out;
}

/** Contorno deslocado `d` metros para fora (d < 0: para dentro). */
function offsetLoop(loop: Pt[], d: number): Pt[] {
  const n = loop.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += loop[i][0] * loop[(i + 1) % n][1] - loop[(i + 1) % n][0] * loop[i][1];
  const s = area > 0 ? 1 : -1;
  return loop.map((p, i) => {
    const a = loop[(i - 1 + n) % n];
    const b = loop[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / len;
    const tz = (b[1] - a[1]) / len;
    return [p[0] + tz * s * d, p[1] - tx * s * d];
  });
}

/** Shape do three.js no plano do chão (usar com rotateX(-π/2)). */
function shapeOf(loop: Pt[], holes: Pt[][] = []) {
  const toV = (l: Pt[]) => l.map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(toV(loop));
  for (const h of holes) shape.holes.push(new THREE.Path(toV(h)));
  return shape;
}

/** Pontos a cada `spacing` metros ao longo do contorno, com a direção para fora. */
function alongLoop(loop: Pt[], spacing: number) {
  const out: { x: number; z: number; nx: number; nz: number }[] = [];
  const out1 = offsetLoop(loop, 1);
  let acc = spacing / 2;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc >= spacing) {
      acc = 0;
      out.push({ x: a[0], z: a[1], nx: out1[i][0] - a[0], nz: out1[i][1] - a[1] });
    }
  }
  return out;
}

// ------------------------------------------------------------------ objetos

/** Poste branco curvo (foto do calçadão): haste fina que faz uma curva e termina numa luminária. */
function curvedLamp(mat: THREE.Material, glow: THREE.Material) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 4.5, 0),
    new THREE.Vector3(0.3, 6.2, 0),
    new THREE.Vector3(1.4, 6.8, 0),
    new THREE.Vector3(2.2, 6.5, 0),
  ]);
  const pole = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.09, 6), mat);
  pole.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  lamp.rotation.x = Math.PI;
  lamp.position.set(2.2, 6.45, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), glow);
  bulb.position.set(2.2, 6.35, 0);
  g.add(pole, lamp, bulb);
  return g;
}

/** Poste de coluna quadrada (foto da beira do lago). */
function columnLamp(mat: THREE.Material, glow: THREE.Material) {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 0.45), mat);
  col.position.y = 1.7;
  col.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.7, 0.75), glow);
  head.position.y = 3.75;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), mat);
  cap.position.y = 4.15;
  g.add(col, head, cap);
  return g;
}

function bench(wood: THREE.Material, iron: THREE.Material) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.5), wood);
  seat.position.y = 0.48;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.45, 0.08), wood);
  back.position.set(0, 0.8, -0.24);
  g.add(seat, back);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.45), iron);
    leg.position.set(s * 0.85, 0.24, 0);
    g.add(leg);
  }
  return g;
}

/** Pedalinho de cisne (frente = +z local). */
function swanBoat(body: THREE.Material, beak: THREE.Material, eye: THREE.Material, seat: THREE.Material) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), body);
  hull.scale.set(1.05, 0.55, 1.6);
  hull.position.y = 0.25;
  hull.castShadow = true;
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), body);
    wing.scale.set(0.25, 0.55, 1.1);
    wing.position.set(s * 0.95, 0.65, -0.35);
    wing.rotation.x = -0.35;
    g.add(wing);
  }
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 1), seat);
  cockpit.position.set(0, 0.72, -0.25);
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.6, 1.2),
    new THREE.Vector3(0, 1.4, 1.65),
    new THREE.Vector3(0, 2.3, 1.35),
    new THREE.Vector3(0, 2.75, 1.65),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.2, 8), body);
  neck.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), body);
  head.scale.set(0.9, 0.85, 1.2);
  head.position.set(0, 2.8, 1.72);
  const bill = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.55, 8), beak);
  bill.rotation.x = Math.PI / 2;
  bill.position.set(0, 2.74, 2.15);
  g.add(hull, cockpit, neck, head, bill);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), eye);
    e.position.set(s * 0.25, 2.88, 1.85);
    g.add(e);
  }
  return g;
}

/** Cipreste: cone alto e fechado (a árvore escura das fotos). */
function cypress(leaf: THREE.Material, trunk: THREE.Material, h: number) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.4, 6), trunk);
  t.position.y = 0.7;
  g.add(t);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.1 - i * 0.45, h * 0.55, 8), leaf);
    c.position.y = 1.2 + h * 0.27 + i * h * 0.2;
    c.castShadow = true;
    g.add(c);
  }
  return g;
}

/** Araucária, a árvore símbolo da serra catarinense: tronco alto e copa em "taça". */
export function araucaria(leaf: THREE.Material, trunk: THREE.Material, h: number) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, h, 7), trunk);
  t.position.y = h / 2;
  t.castShadow = true;
  g.add(t);
  const tiers: [number, number, number][] = [
    [h * 0.82, 4.8, 1.2],
    [h * 0.93, 3.6, 1],
    [h * 1.02, 2.2, 0.8],
  ];
  for (const [y, r, th] of tiers) {
    // Cone invertido e achatado: galhos subindo para fora
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, th, 9, 1, true), leaf);
    c.rotation.x = Math.PI;
    c.position.y = y;
    c.castShadow = true;
    g.add(c);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, 0.5, 9), leaf);
    top.position.y = y + th / 2;
    g.add(top);
  }
  return g;
}

/** Biblioteca Pública: prédio baixo de dois andares, branco, com faixa de vidro azul. Frente = +z local. */
function library() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#ece9e2", roughness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: "#5f8fb5", roughness: 0.15, metalness: 0.4 });
  const gray = new THREE.MeshStandardMaterial({ color: "#7d838c", roughness: 0.8 });
  const W = 34;
  const D = 16;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, 8, D), white);
  body.position.y = 4;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  for (const y of [2.2, 6]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(W - 3, 2, D + 0.2), glass);
    band.position.y = y;
    g.add(band);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 1.5, 0.6, D + 1.5), gray);
  roof.position.y = 8.3;
  g.add(roof);
  // Marquise da entrada
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(9, 0.35, 4), gray);
  canopy.position.set(0, 3.4, D / 2 + 2);
  g.add(canopy);
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.4), white);
    col.position.set(s * 4, 1.7, D / 2 + 3.6);
    g.add(col);
  }
  const signTex = textTexture(1024, 128, (c) => {
    c.fillStyle = "#ece9e2";
    c.fillRect(0, 0, 1024, 128);
    c.fillStyle = "#2f3a48";
    c.font = "bold 64px Trebuchet MS, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("BIBLIOTECA PÚBLICA", 512, 66);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }));
  sign.position.set(0, 4.3, D / 2 + 0.12);
  g.add(sign);
  return g;
}

/** Letreiro "PARQUE JONAS RAMOS" na entrada da reta (frente = +z local). */
function parkSign() {
  const g = new THREE.Group();
  const tex = textTexture(1024, 320, (c) => {
    c.fillStyle = "#2e6b3a";
    c.fillRect(0, 0, 1024, 320);
    c.strokeStyle = "#f4f1e8";
    c.lineWidth = 10;
    c.strokeRect(16, 16, 992, 288);
    c.fillStyle = "#f4f1e8";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 104px Trebuchet MS, sans-serif";
    c.fillText("PARQUE JONAS RAMOS", 512, 135);
    c.font = "bold 52px Trebuchet MS, sans-serif";
    c.fillStyle = "#ffd34d";
    c.fillText("O TANQUE · LAGES/SC", 512, 238);
  });
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.2, roughness: 0.7 });
  const stone = new THREE.MeshStandardMaterial({ color: "#8d8478", roughness: 1, flatShading: true });
  const board = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 0.4), [stone, stone, stone, stone, face, stone]);
  board.position.y = 4.6;
  board.castShadow = true;
  const base = new THREE.Mesh(new THREE.BoxGeometry(17, 2.1, 1.4), stone);
  base.position.y = 1.05;
  g.add(board, base);
  return g;
}

// ------------------------------------------------------------------ montagem

export function buildJonasRamosScenery(track: Track, isClear: (x: number, z: number, r: number) => boolean) {
  const group = new THREE.Group();
  const rand = rng(1766);

  // --- Lago: água, borda de pedra e calçadão (um grupo só: as árvores aleatórias não entram aqui)
  const lakeArea = new THREE.Group();
  const shore = smoothLoop(LAKE);
  const flat = (geo: THREE.BufferGeometry, y: number) => geo.rotateX(-Math.PI / 2).translate(0, y, 0);

  // Água verde das fotos, com marolinhas claras (textura repetida que desliza devagar)
  const ripples = textTexture(256, 256, (c) => {
    c.fillStyle = "#5f9478";
    c.fillRect(0, 0, 256, 256);
    const r = rng(5);
    for (let i = 0; i < 90; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const w = 10 + r() * 26;
      c.strokeStyle = `rgba(${r() > 0.5 ? "200,230,215" : "60,110,85"},${0.25 + r() * 0.35})`;
      c.lineWidth = 1.5 + r() * 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + w / 2, y - 3, x + w, y);
      c.stroke();
    }
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(0.06, 0.06);
  const water = new THREE.Mesh(
    flat(new THREE.ShapeGeometry(shapeOf(offsetLoop(shore, 0.4)), 1), 0.22),
    new THREE.MeshStandardMaterial({ map: ripples, roughness: 0.15, metalness: 0.2 }),
  );
  water.receiveShadow = true;
  lakeArea.add(water);

  const rim = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shapeOf(offsetLoop(shore, 1.4), [shore]), { depth: 0.55, bevelEnabled: false }).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#9b958a", roughness: 0.95 }),
  );
  rim.receiveShadow = rim.castShadow = true;
  lakeArea.add(rim);

  const paverTex = textTexture(128, 128, (c) => {
    c.fillStyle = "#b8ad9e";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#9e9384";
    c.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(128, y);
      c.stroke();
      for (let x = (y / 16) % 2 ? 0 : 16; x < 128; x += 32) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, y + 16);
        c.stroke();
      }
    }
  });
  paverTex.wrapS = paverTex.wrapT = THREE.RepeatWrapping;
  paverTex.repeat.set(0.25, 0.25);
  const walk = new THREE.Mesh(
    flat(new THREE.ShapeGeometry(shapeOf(offsetLoop(shore, 7.5), [offsetLoop(shore, 1.4)]), 1), 0.03),
    new THREE.MeshStandardMaterial({ map: paverTex, roughness: 1 }),
  );
  walk.receiveShadow = true;
  lakeArea.add(walk);

  // Postes: curvos brancos e de coluna, alternados, na beira do calçadão virados para o lago
  const white = new THREE.MeshStandardMaterial({ color: "#f3f3f0", roughness: 0.5, metalness: 0.2 });
  const glow = new THREE.MeshStandardMaterial({ color: "#fffbe8", emissive: "#fff3c4", emissiveIntensity: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: "#8a5a35", roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: "#2f3236", roughness: 0.6 });
  alongLoop(offsetLoop(shore, 6), 24).forEach((p, i) => {
    const lamp = i % 2 ? columnLamp(white, glow) : curvedLamp(white, glow);
    lamp.position.set(p.x, 0, p.z);
    // Braço do poste curvo (+x local) apontando para o lago
    lamp.rotation.y = Math.atan2(p.nz, -p.nx);
    lakeArea.add(lamp);
    if (i % 3 === 1) {
      const b = bench(wood, iron);
      b.position.set(p.x - p.nz * 5, 0, p.z + p.nx * 5);
      b.rotation.y = Math.atan2(-p.nx, -p.nz);
      lakeArea.add(b);
    }
  });

  // Chafariz no meio do lago
  const cx = LAKE.reduce((s, p) => s + p[0], 0) / LAKE.length;
  const cz = LAKE.reduce((s, p) => s + p[1], 0) / LAKE.length;
  const fountain = new THREE.Group();
  fountain.position.set(cx, 0, cz);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 20), new THREE.MeshStandardMaterial({ color: "#8f897e", roughness: 0.9 }));
  basin.position.y = 0.3;
  fountain.add(basin);
  const sprayMat = new THREE.MeshStandardMaterial({ color: "#eaf6ff", transparent: true, opacity: 0.6, emissive: "#9fc9e8", emissiveIntensity: 0.3, depthWrite: false });
  const jets: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const jet = new THREE.Mesh(new THREE.ConeGeometry(i === 0 ? 0.5 : 0.25, i === 0 ? 6 : 3, 8, 1, true), sprayMat);
    jet.geometry.translate(0, i === 0 ? 3 : 1.5, 0);
    if (i > 0) {
      const a = (i / 6) * Math.PI * 2;
      jet.position.set(Math.cos(a) * 1.8, 0.6, Math.sin(a) * 1.8);
      jet.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    } else {
      jet.position.y = 0.6;
    }
    jets.push(jet);
    fountain.add(jet);
  }
  lakeArea.add(fountain);

  // Pedalinhos de cisne parados perto da margem norte (e um patinho amarelo)
  const swanWhite = new THREE.MeshStandardMaterial({ color: "#fbfbf7", roughness: 0.55 });
  const duckYellow = new THREE.MeshStandardMaterial({ color: "#f5c518", roughness: 0.55 });
  const beak = new THREE.MeshStandardMaterial({ color: "#f07c1a" });
  const eye = new THREE.MeshStandardMaterial({ color: "#111" });
  const seat = new THREE.MeshStandardMaterial({ color: "#3d6fb0" });
  const boats: { obj: THREE.Group; phase: number }[] = [];
  const boatSpots: [number, number, number, boolean][] = [
    [30, -78, 2.6, false],
    [37, -72, 2.5, false],
    [44, -66, 2.4, false],
    [50, -59, 2.3, false],
    [-30, 50, 0.9, true],
  ];
  boatSpots.forEach(([x, z, rot, duck], i) => {
    const b = swanBoat(duck ? duckYellow : swanWhite, beak, eye, seat);
    b.position.set(x, 0.1, z);
    b.rotation.y = rot;
    lakeArea.add(b);
    boats.push({ obj: b, phase: i * 1.3 });
  });

  // Ciprestes e uma palmeira no calçadão (como nas fotos)
  const darkLeaf = new THREE.MeshStandardMaterial({ color: "#264d2c", flatShading: true });
  const trunk = new THREE.MeshStandardMaterial({ color: "#6b4426", flatShading: true });
  alongLoop(offsetLoop(shore, 4), 31).forEach((p, i) => {
    if (i % 4 === 3) return;
    const t = cypress(darkLeaf, trunk, 7 + rand() * 4);
    t.position.set(p.x, 0, p.z);
    lakeArea.add(t);
  });
  const pt = offsetLoop(shore, 4.5)[Math.floor(shore.length * 0.62)];
  lakeArea.add(palm(pt[0], pt[1]));
  group.add(lakeArea);

  // --- Biblioteca Pública, de frente para o lago
  const lib = library();
  lib.position.set(LIBRARY.x, 0, LIBRARY.z);
  lib.rotation.y = Math.atan2(cx - LIBRARY.x, cz - LIBRARY.z);
  if (isClear(LIBRARY.x, LIBRARY.z, track.wallDist + 18)) group.add(lib);

  // --- Letreiro do parque, do lado de fora da reta principal, virado para quem larga
  const sign = parkSign();
  besideTrack(track, sign, track.length * 0.04, -1, track.wallDist + 7, 0.6);
  group.add(sign);

  // --- Araucárias do lado de fora (cidade na serra)
  const auraLeaf = new THREE.MeshStandardMaterial({ color: "#2c5a2e", flatShading: true, side: THREE.DoubleSide });
  for (let f = 0.03; f < 1; f += 0.085) {
    const a = araucaria(auraLeaf, trunk, 11 + rand() * 6);
    besideTrack(track, a, f * track.length, -1, track.wallDist + 6 + rand() * 3);
    if (isClear(a.position.x, a.position.z, track.wallDist + 4)) group.add(a);
  }

  // --- Prédios brancos e creme em volta do parque (as torres das fotos)
  const facades = ["#f2f1ec", "#ebe5d8", "#dcd8d0", "#f5efe2", "#e3ddd2"].map((bg, i) =>
    textTexture(64, 128, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 64, 128);
      for (let y = 4; y < 128; y += 16) {
        c.fillStyle = i % 2 ? "#d6d0c4" : "#dedad3";
        c.fillRect(0, y + 10, 64, 2); // sacadas
        for (let x = 6; x < 64; x += 16) {
          c.fillStyle = i === 3 ? "#9fb2c4" : "#8aa3ba";
          c.fillRect(x, y + 1, 7, 7);
        }
      }
    }),
  );
  const placed: { x: number; z: number; r: number }[] = [];
  for (let d = 0; d < track.length; d += 22) {
    const w = 13 + rand() * 9;
    const depth = 12 + rand() * 8;
    const h = rand() < 0.35 ? 10 + rand() * 10 : 24 + rand() * 42;
    const r = Math.hypot(w, depth) / 2;
    const b = new THREE.Group();
    besideTrack(track, b, d, -1, track.wallDist + 12 + r + rand() * 8);
    const { x, z } = b.position;
    if (!isClear(x, z, track.wallDist + 6 + r) || placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 3)) continue;
    placed.push({ x, z, r });
    const tex = facades[Math.floor(rand() * facades.length)].clone();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 10, h / 14);
    tex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: h < 20 ? "#b5634a" : "#c9c4ba", roughness: 0.9 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [mat, mat, roofMat, roofMat, mat, mat]);
    tower.position.y = h / 2;
    tower.castShadow = tower.receiveShadow = true;
    b.add(tower);
    group.add(b);
  }

  return {
    group,
    update(time: number) {
      ripples.offset.set(time * 0.004, time * 0.0025);
      jets.forEach((j, i) => (j.scale.y = 0.85 + Math.sin(time * 4 + i) * 0.15));
      for (const b of boats) {
        b.obj.position.y = 0.1 + Math.sin(time * 1.6 + b.phase) * 0.06;
        b.obj.rotation.z = Math.sin(time * 1.2 + b.phase) * 0.04;
      }
    },
  };
}
