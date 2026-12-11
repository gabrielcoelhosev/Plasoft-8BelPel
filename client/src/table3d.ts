/**
 * Mesa 3D: pano com os buracos das caçapas, tabelas, madeira, bolas numeradas, taco e linha de mira.
 * Tudo montado com geometria do Three.js e texturas desenhadas em canvas (nada de arquivo).
 *
 * Coordenadas: as mesmas da física (x ao longo da mesa, z na largura), y para cima,
 * pano em y = 0.
 */
import * as THREE from "three";
import { buildCueModel, CUE_LENGTH } from "./cues";
import { ballColor, HALF_L, HALF_W, isStripe, POCKETS, R, TABLE, type AimTrace } from "@plasoft/shared";

/** Largura da tabela de borracha (do nariz até a madeira). */
const CUSHION_W = 0.05;
/** Largura da madeira em volta. */
const RAIL_W = 0.14;
const RAIL_TOP = 0.046;
/** Altura do pano em relação ao chão. */
export const TABLE_HEIGHT = 0.8;
export const FLOOR_Y = -TABLE_HEIGHT;

const CLOTH = "#1f7a4d";
const CUSHION_CLOTH = "#1a6b43";
const WOOD = "#1c1c1e";

// ------------------------------------------------------------------ contorno com as caçapas

type P = { x: number; z: number };

/**
 * Pontos de um arco do círculo (c, r) de p0 até p1. Dos dois arcos possíveis, usa o que tem o
 * meio dentro do retângulo (X, Z) quando `inside` (pano), ou fora (buraco na madeira).
 */
function arc(c: P, r: number, p0: P, p1: P, inside: boolean, X: number, Z: number, steps = 18): P[] {
  const a0 = Math.atan2(p0.z - c.z, p0.x - c.x);
  const a1 = Math.atan2(p1.z - c.z, p1.x - c.x);
  let d = a1 - a0;
  while (d <= -Math.PI) d += Math.PI * 2;
  while (d > Math.PI) d -= Math.PI * 2;
  const mid = a0 + d / 2;
  const mx = c.x + Math.cos(mid) * r;
  const mz = c.z + Math.sin(mid) * r;
  const midInside = Math.abs(mx) < X && Math.abs(mz) < Z;
  if (midInside !== inside) d = d > 0 ? d - Math.PI * 2 : d + Math.PI * 2;
  const out: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (d * i) / steps;
    out.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r });
  }
  return out;
}

/**
 * Contorno do retângulo (meia-medida X, Z) com as caçapas: `inside` = mordida para dentro
 * (pano), senão bojo para fora (buraco na madeira).
 */
function pocketOutline(X: number, Z: number, r: number, inside: boolean): P[] {
  const pts: P[] = [];
  const corner = (sx: number, sz: number): [P, P, P] => {
    const p = POCKETS.find((q) => !q.side && Math.sign(q.x) === sx && Math.sign(q.z) === sz)!;
    const c = { x: p.x, z: p.z };
    const e = Z - Math.abs(c.z);
    const d = X - Math.abs(c.x);
    const onLong = { x: c.x - sx * Math.sqrt(r * r - e * e), z: sz * Z };
    const onShort = { x: sx * X, z: c.z - sz * Math.sqrt(r * r - d * d) };
    return [c, onLong, onShort];
  };
  const side = (sz: number): [P, P, P] => {
    const p = POCKETS.find((q) => q.side && Math.sign(q.z) === sz)!;
    const c = { x: p.x, z: p.z };
    const e = Z - Math.abs(c.z);
    const w = Math.sqrt(r * r - e * e);
    return [c, { x: -w, z: sz * Z }, { x: w, z: sz * Z }];
  };
  // Borda de baixo (z = -Z), da esquerda para a direita
  {
    const [c, onLong, onShort] = corner(-1, -1);
    pts.push(...arc(c, r, onShort, onLong, inside, X, Z));
  }
  {
    const [c, a, b] = side(-1);
    pts.push(...arc(c, r, a, b, inside, X, Z));
  }
  {
    const [c, onLong, onShort] = corner(1, -1);
    pts.push(...arc(c, r, onLong, onShort, inside, X, Z));
  }
  {
    const [c, onLong, onShort] = corner(1, 1);
    pts.push(...arc(c, r, onShort, onLong, inside, X, Z));
  }
  {
    const [c, a, b] = side(1);
    pts.push(...arc(c, r, b, a, inside, X, Z));
  }
  {
    const [c, onLong, onShort] = corner(-1, 1);
    pts.push(...arc(c, r, onLong, onShort, inside, X, Z));
  }
  return pts;
}

/** Shape no plano XY do Three a partir de pontos (x, z): y = -z, para girar -90° em x depois. */
function toShapePath<T extends THREE.Path>(path: T, pts: P[]) {
  pts.forEach((p, i) => (i === 0 ? path.moveTo(p.x, -p.z) : path.lineTo(p.x, -p.z)));
  path.closePath?.();
  return path;
}

// ------------------------------------------------------------------ texturas

function clothTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = CLOTH;
  g.fillRect(0, 0, 256, 256);
  // Feltro: pontinhos claros e escuros
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function woodTexture(base = WOOD) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 60; i++) {
    const y = Math.random() * 64;
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,220,180"},${0.05 + Math.random() * 0.08})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x / 60 + i) * 3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ballTexCache = new Map<number, THREE.Texture>();
/** Textura equiretangular da bola: cor (ou listra) e o número em dois lados. */
export function ballTexture(n: number) {
  const hit = ballTexCache.get(n);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const col = ballColor(n);
  if (n === 0) {
    g.fillStyle = col;
    g.fillRect(0, 0, 512, 256);
    // Pintinhas vermelhas (branca de treino), ajudam a ver o giro
    g.fillStyle = "#d11f1f";
    for (const [u, v] of [[128, 128], [384, 128], [0, 128], [256, 40], [256, 216]]) {
      g.beginPath();
      g.arc(u, v, 9, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.fillStyle = isStripe(n) ? "#f5f2e8" : col;
    g.fillRect(0, 0, 512, 256);
    if (isStripe(n)) {
      g.fillStyle = col;
      g.fillRect(0, 74, 512, 108);
    }
    for (const u of [128, 384]) {
      g.fillStyle = "#f8f6ee";
      g.beginPath();
      g.arc(u, 128, 40, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#111";
      g.font = "bold 48px 'Trebuchet MS', sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), u, 131);
      if (n === 6 || n === 9) g.fillRect(u - 14, 158, 28, 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  ballTexCache.set(n, t);
  return t;
}

// ------------------------------------------------------------------ mesa

export function buildTable(): THREE.Group {
  const root = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: clothTexture(), roughness: 0.95 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: CUSHION_CLOTH, roughness: 0.9 });
  const woodTex = woodTexture();
  const woodMat = new THREE.MeshStandardMaterial({ color: "#5c5c5c", map: woodTex, roughness: 0.5, metalness: 0 });
  const darkWood = new THREE.MeshStandardMaterial({ color: "#141415", roughness: 0.45 });
  const black = new THREE.MeshBasicMaterial({ color: "#020202" });

  const X = HALF_L + CUSHION_W;
  const Z = HALF_W + CUSHION_W;
  const pr = TABLE.pocketRadius;

  // Pano (com as mordidas das caçapas)
  const clothShape = toShapePath(new THREE.Shape(), pocketOutline(X, Z, pr, true));
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(clothShape, 4), clothMat);
  cloth.rotation.x = -Math.PI / 2;
  cloth.receiveShadow = true;
  // UV: a ShapeGeometry usa as coordenadas em metros; o repeat da textura cuida do resto
  root.add(cloth);

  // Linha de saída e marcas (bem discretas)
  const markMat = new THREE.MeshBasicMaterial({ color: "#d8efe0", transparent: true, opacity: 0.25 });
  const headLine = new THREE.Mesh(new THREE.PlaneGeometry(0.003, TABLE.width), markMat);
  headLine.rotation.x = -Math.PI / 2;
  headLine.position.set(-TABLE.length / 4, 0.0008, 0);
  root.add(headLine);
  for (const x of [-TABLE.length / 4, TABLE.length / 4]) {
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), markMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(x, 0.0009, 0);
    root.add(spot);
  }

  // Madeira em volta, com os buracos das caçapas
  const outer = new THREE.Shape();
  const OX = X + RAIL_W;
  const OZ = Z + RAIL_W;
  outer.moveTo(-OX, -OZ);
  outer.lineTo(OX, -OZ);
  outer.lineTo(OX, OZ);
  outer.lineTo(-OX, OZ);
  outer.closePath();
  // O bevel da madeira "fecha" 12 mm para dentro: o buraco é desenhado 12 mm maior
  outer.holes.push(toShapePath(new THREE.Path(), pocketOutline(X + 0.012, Z + 0.012, pr + 0.012, false)));
  const railGeo = new THREE.ExtrudeGeometry(outer, { depth: RAIL_TOP + 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 4 });
  const rail = new THREE.Mesh(railGeo, woodMat);
  rail.rotation.x = -Math.PI / 2;
  rail.position.y = -0.03 - 0.012;
  rail.castShadow = true;
  rail.receiveShadow = true;
  root.add(rail);
  // UV da madeira: ajusta a escala (ExtrudeGeometry usa metros)
  woodTex.repeat.set(2, 2);

  // Tabelas de borracha (trapézios com as bocas a 45°)
  const cushionPolys: P[][] = [];
  const cm = TABLE.cornerMouth;
  const sm = TABLE.sideMouth;
  for (const s of [-1, 1]) {
    const z = s * HALF_W;
    const zb = s * Z;
    cushionPolys.push([
      { x: -HALF_L + cm, z },
      { x: -sm, z },
      { x: -sm - 0.004, z: zb },
      { x: -HALF_L + cm - CUSHION_W, z: zb },
    ]);
    cushionPolys.push([
      { x: sm, z },
      { x: HALF_L - cm, z },
      { x: HALF_L - cm + CUSHION_W, z: zb },
      { x: sm + 0.004, z: zb },
    ]);
  }
  for (const s of [-1, 1]) {
    const x = s * HALF_L;
    const xb = s * X;
    cushionPolys.push([
      { x, z: -HALF_W + cm },
      { x, z: HALF_W - cm },
      { x: xb, z: HALF_W - cm + CUSHION_W },
      { x: xb, z: -HALF_W + cm - CUSHION_W },
    ]);
  }
  for (const poly of cushionPolys) {
    const shape = toShapePath(new THREE.Shape(), poly);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
    const m = new THREE.Mesh(geo, cushionMat);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }

  // Caçapas: só o buraco (copo preto aberto em cima, com fundo)
  for (const p of POCKETS) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 0.85, 0.09, 24, 1, true), new THREE.MeshStandardMaterial({ color: "#0a0a0a", side: THREE.DoubleSide, roughness: 1 }));
    cup.position.set(p.x, RAIL_TOP - 0.045, p.z);
    root.add(cup);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(pr * 0.85, 24), black);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(p.x, RAIL_TOP - 0.089, p.z);
    root.add(bottom);
  }

  // Diamantes nas laterais
  const diamondMat = new THREE.MeshStandardMaterial({ color: "#f1e6c8", roughness: 0.3, metalness: 0.3 });
  const dGeo = new THREE.CircleGeometry(0.008, 4);
  const railMid = RAIL_W / 2 + CUSHION_W;
  for (const s of [-1, 1]) {
    for (let i = 1; i < 8; i++) {
      if (i === 4) continue;
      const d = new THREE.Mesh(dGeo, diamondMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(-HALF_L + (TABLE.length * i) / 8, RAIL_TOP + 0.0125, s * (HALF_W + railMid));
      root.add(d);
    }
    for (let i = 1; i < 4; i++) {
      const d = new THREE.Mesh(dGeo, diamondMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(s * (HALF_L + railMid), RAIL_TOP + 0.0125, -HALF_W + (TABLE.width * i) / 4);
      root.add(d);
    }
  }

  // Plaquinha "PLASOFT" na cabeceira
  {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 48;
    const g = c.getContext("2d")!;
    g.fillStyle = "#c9a54a";
    g.fillRect(0, 0, 256, 48);
    g.fillStyle = "#3a1d0e";
    g.font = "bold 30px 'Trebuchet MS', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("PLASOFT", 128, 26);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.03), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.35 }));
    plate.rotation.x = -Math.PI / 2;
    plate.rotation.z = Math.PI / 2;
    plate.position.set(-(HALF_L + railMid), RAIL_TOP + 0.0126, 0);
    root.add(plate);
  }

  // Corpo (saia) e pés
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2 * OX - 0.06, 0.24, 2 * OZ - 0.06), darkWood);
  skirt.position.y = -0.17;
  skirt.castShadow = true;
  root.add(skirt);
  // Pés quadrados e robustos, recuados dos cantos, com travessas nas cabeceiras
  const legH = TABLE_HEIGHT - 0.29;
  const legX = OX - 0.34;
  const legZ = OZ - 0.2;
  const legGeo = new THREE.BoxGeometry(0.17, legH, 0.17);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, darkWood);
      leg.position.set(sx * legX, FLOOR_Y + legH / 2, sz * legZ);
      leg.castShadow = true;
      root.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.06, 0.21), darkWood);
      foot.position.set(leg.position.x, FLOOR_Y + 0.03, leg.position.z);
      root.add(foot);
    }
    for (const [y, dx] of [
      [0.16, 0],
      [0.3, 0.14],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 2 * legZ), darkWood);
      bar.position.set(sx * (legX + dx), FLOOR_Y + y, 0);
      bar.castShadow = true;
      root.add(bar);
    }
  }
  // Viga do meio
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * legX, 0.1, 0.12), darkWood);
  beam.position.y = FLOOR_Y + 0.22;
  root.add(beam);

  // Redinhas de macramê penduradas nas caçapas (azul com contas laranja)
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(0.006 + Math.sin(t * Math.PI * 0.85) * 0.07 * (1 - t * 0.35), -t * 0.26));
  }
  pts.reverse();
  const netGeo = new THREE.LatheGeometry(pts, 10);
  const netMat = new THREE.MeshStandardMaterial({ color: "#2a3e86", roughness: 0.9, wireframe: true });
  const netFill = new THREE.MeshStandardMaterial({ color: "#16224d", roughness: 1, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const beadMat = new THREE.MeshStandardMaterial({ color: "#e0782e", roughness: 0.5 });
  for (const p of POCKETS) {
    const nx = p.side ? 0 : Math.sign(p.x) * (OX - 0.02);
    const nz = Math.sign(p.z) * (OZ - (p.side ? 0.01 : 0.02));
    const net = new THREE.Group();
    net.position.set(nx, -0.06, nz);
    net.add(new THREE.Mesh(netGeo, netMat), new THREE.Mesh(netGeo, netFill));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.005, 6, 20), beadMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.015;
    net.add(ring);
    for (let i = 0; i < 3; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), beadMat);
      bead.position.set(Math.cos(i * 2.1) * 0.03, -0.12 - i * 0.04, Math.sin(i * 2.1) * 0.03);
      net.add(bead);
    }
    root.add(net);
  }
  return root;
}

// ------------------------------------------------------------------ bolas

export interface BallView {
  n: number;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  /** Última posição desenhada (para o giro). */
  lastX: number;
  lastZ: number;
  /** Animação de cair na caçapa (0 = na mesa, 1 = sumiu). */
  drop: number;
  on: boolean;
}

const ballGeo = new THREE.SphereGeometry(R, 32, 20);
const blobTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

export function buildBall(n: number): BallView {
  const mesh = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({ map: ballTexture(n), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }));
  mesh.castShadow = true;
  // Orientação aleatória: os números não ficam todos virados pra cima
  mesh.quaternion.setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.2, R * 3.2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.0012;
  return { n, mesh, shadow, lastX: 0, lastZ: 0, drop: 0, on: true };
}

const tmpQ = new THREE.Quaternion();
const tmpAxis = new THREE.Vector3();

/** Põe a bola em (x, z), girando como se tivesse rolado até lá. */
export function placeBall(b: BallView, x: number, z: number, on: boolean, dt: number) {
  const dx = x - b.lastX;
  const dz = z - b.lastZ;
  const dist = Math.hypot(dx, dz);
  if (dist > 1e-6 && dist < 0.5 && b.on) {
    tmpAxis.set(dz / dist, 0, -dx / dist);
    tmpQ.setFromAxisAngle(tmpAxis, dist / R);
    b.mesh.quaternion.premultiply(tmpQ);
  }
  b.lastX = x;
  b.lastZ = z;
  if (on) {
    b.on = true;
    b.drop = 0;
    b.mesh.visible = true;
    b.shadow.visible = true;
    b.mesh.scale.setScalar(1);
    b.mesh.position.set(x, R, z);
    b.shadow.position.set(x, 0.0012, z);
  } else {
    if (b.on) b.drop = 0.0001;
    b.on = false;
    b.shadow.visible = false;
    if (b.drop > 0 && b.drop < 1) {
      b.drop = Math.min(1, b.drop + dt / 0.35);
      b.mesh.visible = true;
      b.mesh.position.set(x, R - b.drop * 0.07, z);
    } else {
      b.mesh.visible = false;
    }
  }
}

// ------------------------------------------------------------------ taco

export interface CueView {
  root: THREE.Group;
  /** Grupo inclinado (o taco em si). */
  stick: THREE.Group;
  /** Troca o modelo pelo taco do personagem. */
  setCharacter(id: string): void;
  /** Transparência (1 = sólido), para não tapar a mira quando passa na frente da câmera. */
  setOpacity(o: number): void;
}

export { CUE_LENGTH };

export function buildCue(): CueView {
  const root = new THREE.Group();
  const stick = new THREE.Group();
  root.add(stick);
  const cache = new Map<string, THREE.Group>();
  let current = "";
  let opacity = 1;
  const applyOpacity = () => {
    const model = cache.get(current);
    model?.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!mat || o.name === "fumaca") return;
      const solid = opacity >= 0.999;
      if (mat.userData.baseOpacity === undefined) mat.userData.baseOpacity = mat.opacity;
      mat.transparent = !solid || mat.userData.baseOpacity < 1;
      mat.opacity = mat.userData.baseOpacity * opacity;
      mat.depthWrite = solid;
      (o as THREE.Mesh).castShadow = solid;
    });
  };
  return {
    root,
    stick,
    setCharacter(id: string) {
      if (id === current) return;
      current = id;
      stick.clear();
      let model = cache.get(id);
      if (!model) {
        model = buildCueModel(id);
        // Na mesa, sem fumaça do cigarro: atrapalha a mira
        model.traverse((o) => o.name === "fumaca" && (o.visible = false));
        cache.set(id, model);
      }
      stick.add(model);
      applyOpacity();
    },
    setOpacity(o: number) {
      const q = Math.round(o * 20) / 20;
      if (q === opacity) return;
      opacity = q;
      applyOpacity();
    },
  };
}

/** Coloca o taco mirando `angle`, com a ponta a `gap` da branca, inclinado `elev`. */
export function poseCue(cue: CueView, x: number, z: number, angle: number, gap: number, elev = 0.1) {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const back = R + gap;
  cue.root.position.set(x - dx * back, R + Math.sin(elev) * back * 0.2, z - dz * back);
  cue.root.rotation.set(0, -angle, 0);
  cue.stick.rotation.set(0, 0, -elev);
}

// ------------------------------------------------------------------ linha de mira

export interface GuideView {
  root: THREE.Group;
  update(cueX: number, cueZ: number, trace: AimTrace | null, short: boolean, color: string): void;
}

export function buildGuide(): GuideView {
  const root = new THREE.Group();
  const y = 0.004;
  const mk = (opacity: number, dashed = false) => {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color: "#ffffff", dashSize: 0.02, gapSize: 0.014, transparent: true, opacity })
      : new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity });
    const line = new THREE.Line(geo, mat);
    root.add(line);
    return line;
  };
  const main = mk(0.85);
  const target = mk(0.75);
  const cueOut = mk(0.4, true);
  const ghostGeo = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 33 }, (_, i) => new THREE.Vector3(Math.cos((i / 32) * Math.PI * 2) * R, 0, Math.sin((i / 32) * Math.PI * 2) * R)),
  );
  const ghost = new THREE.Line(ghostGeo, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }));
  root.add(ghost);

  const set = (line: THREE.Line, ax: number, az: number, bx: number, bz: number) => {
    const pos = line.geometry.getAttribute("position") as THREE.BufferAttribute;
    pos.setXYZ(0, ax, y, az);
    pos.setXYZ(1, bx, y, bz);
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    if (line.material instanceof THREE.LineDashedMaterial) line.computeLineDistances();
    line.visible = true;
  };

  return {
    root,
    update(cueX, cueZ, trace, short, color) {
      for (const l of [main, target, cueOut, ghost]) l.visible = false;
      if (!trace) return;
      (main.material as THREE.LineBasicMaterial).color.set(color);
      (ghost.material as THREE.LineBasicMaterial).color.set(color);
      if (short) {
        const dx = trace.x - cueX;
        const dz = trace.z - cueZ;
        const d = Math.hypot(dx, dz) || 1;
        const len = Math.min(d, 0.32);
        set(main, cueX, cueZ, cueX + (dx / d) * len, cueZ + (dz / d) * len);
        return;
      }
      set(main, cueX, cueZ, trace.x, trace.z);
      ghost.position.set(trace.x, y, trace.z);
      ghost.visible = true;
      if (trace.kind === "ball" && trace.targetDirX !== undefined) {
        const cut = trace.cut ?? 0;
        const tl = 0.08 + cut * 0.35;
        const bx = trace.x + trace.targetDirX * 2 * R;
        const bz = trace.z + trace.targetDirZ! * 2 * R;
        set(target, bx, bz, bx + trace.targetDirX * tl, bz + trace.targetDirZ! * tl);
        if (trace.cueDirX || trace.cueDirZ) {
          const cl = 0.06 + (1 - cut) * 0.25;
          set(cueOut, trace.x, trace.z, trace.x + trace.cueDirX! * cl, trace.z + trace.cueDirZ! * cl);
        }
      } else if (trace.kind === "rail" && trace.cueDirX !== undefined) {
        set(cueOut, trace.x, trace.z, trace.x + trace.cueDirX * 0.25, trace.z + trace.cueDirZ! * 0.25);
      }
    },
  };
}
