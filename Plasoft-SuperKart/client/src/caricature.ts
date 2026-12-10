/**
 * Boneco caricato (cabeção + corpinho) montado só com geometrias do Three.js,
 * a partir de `CharacterDef.look`. Nada de modelo externo.
 *
 * Sistema de coordenadas do piloto: +z é a frente, +y é para cima, origem no assento.
 */
import * as THREE from "three";
import type { CharacterDef, CharacterLook } from "@plasoft/shared";

// ------------------------------------------------------------------ utilidades

const Z = new THREE.Vector3(0, 0, 1);

function makeMats() {
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  return (color: string, opts: THREE.MeshStandardMaterialParameters = {}) => {
    const key = color + JSON.stringify(opts);
    let m = cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...opts });
      cache.set(key, m);
    }
    return m;
  };
}

/** Gerador pseudoaleatório com semente (o mesmo boneco sempre sai igual). */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a: string, b: string, t: number) {
  return "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

function shade(c: string, f: number) {
  const col = new THREE.Color(c);
  col.multiplyScalar(f);
  return "#" + col.getHexString();
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = shadow;
  return o;
}

/** Cápsula ligando dois pontos (braços). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const o = mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - r * 2), 4, 10), m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return o;
}

/**
 * Superfície da cabeça (elipsoide). `yaw` gira para os lados (0 = frente),
 * `pitch` sobe/desce (0 = altura dos olhos), `out` afasta da pele.
 */
class HeadFrame {
  constructor(
    public a: number,
    public b: number,
    public c: number,
  ) {}

  point(yaw: number, pitch: number, out = 0) {
    const d = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
    const p = new THREE.Vector3(d.x * this.a, d.y * this.b, d.z * this.c);
    return p.add(this.normalAt(p).multiplyScalar(out));
  }

  normalAt(p: THREE.Vector3) {
    return new THREE.Vector3(p.x / this.a ** 2, p.y / this.b ** 2, p.z / this.c ** 2).normalize();
  }

  /** Coloca o objeto na superfície, com o +z dele apontando para fora da cabeça. */
  place(o: THREE.Object3D, yaw: number, pitch: number, out = 0, roll = 0) {
    const p = this.point(yaw, pitch, out);
    o.position.copy(p);
    o.quaternion.setFromUnitVectors(Z, this.normalAt(this.point(yaw, pitch)));
    if (roll) o.rotateZ(roll);
    return o;
  }
}

// ------------------------------------------------------------------ textura da camisa floral

const floralCache = new Map<string, THREE.Texture>();
function floralTexture(base: string, flower: string) {
  const key = base + flower;
  const hit = floralCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  const rnd = seeded("floral");
  g.fillStyle = flower;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    const r = 4 + rnd() * 5;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 + rnd();
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7, r * 0.45, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  floralCache.set(key, tex);
  return tex;
}

// ------------------------------------------------------------------ boneco

export interface DriverView {
  root: THREE.Group;
  head: THREE.Group;
  /** Altura do centro da cabeça (coordenadas do piloto). */
  headY: number;
}

/** Raio base do cabeção. */
const R = 0.72;

/**
 * Monta o piloto. `hands` é onde ficam as mãos (no volante), em coordenadas do piloto.
 */
export function buildDriver(ch: CharacterDef, hands = new THREE.Vector3(0, 0.38, 0.9)): DriverView {
  const L = ch.look;
  const mat = makeMats();
  const rnd = seeded(ch.id);
  const root = new THREE.Group();

  const skin = mat(L.skin);
  const shirtless = L.outfit.style === "cueca";
  const gorilla = L.outfit.style === "gorila";
  const furMat = mat(L.outfit.color, { roughness: 1 });
  const outfitMat = shirtless
    ? skin
    : gorilla
      ? furMat
    : L.outfit.floral
      ? new THREE.MeshStandardMaterial({ color: "#ffffff", map: floralTexture(L.outfit.color, L.outfit.detail ?? shade(L.outfit.color, 0.6)), roughness: 0.7 })
      : mat(L.outfit.color, { roughness: 0.85 });
  const fat = Math.max(0, L.build - 1);

  // ---------------------------------------------------------------- corpo
  const bw = L.build;
  const torso = mesh(new THREE.CapsuleGeometry(0.4, 0.38, 6, 14), outfitMat);
  torso.scale.set(1.1 * bw, 1 + fat * 0.15, 0.78 * Math.min(1.15 + fat * 0.6, bw));
  torso.position.set(0, 0.6, 0);
  root.add(torso);

  // Barriga
  const belly = L.belly ?? 0;
  if (belly > 0) {
    const r = 0.3 + belly * 0.22;
    const pança = mesh(new THREE.SphereGeometry(r, 20, 16), outfitMat);
    pança.scale.set(1.15 * Math.max(1, bw * 0.8), 0.95, 1);
    pança.position.set(0, 0.42, 0.2 + belly * 0.18);
    root.add(pança);
    if (shirtless) {
      const umbigo = mesh(new THREE.SphereGeometry(0.03, 6, 6), mat(shade(L.skin, 0.6)), false);
      umbigo.position.set(0, 0.36, pança.position.z + r * 0.98);
      root.add(umbigo);
    }
  }

  // Pernas (aparecem pouco, sentado). Calça arriada/cueca: pernas de fora + calça amontoada no tornozelo.
  const pants = mat(L.outfit.pants, { roughness: 0.9 });
  const bareLegs = L.pantsDown || shirtless;
  const legR = 0.17 + fat * 0.08;
  for (const s of [-1, 1]) {
    const hip = new THREE.Vector3((0.2 + fat * 0.08) * s, 0.2, 0.1);
    const foot = new THREE.Vector3((0.24 + fat * 0.08) * s, 0.25, 0.85);
    root.add(limb(hip, foot, legR, bareLegs ? skin : pants));
    if (L.pantsDown) {
      const bunch = mesh(new THREE.TorusGeometry(legR + 0.04, 0.09, 8, 14), pants);
      bunch.position.copy(foot).add(new THREE.Vector3(0, 0, -0.08));
      bunch.scale.set(1, 1, 2.2);
      root.add(bunch);
      const cuff = mesh(new THREE.TorusGeometry(legR + 0.06, 0.07, 8, 14), mat(shade(L.outfit.pants, 0.8)));
      cuff.position.copy(foot).add(new THREE.Vector3(0, 0, 0.06));
      root.add(cuff);
    }
  }
  if (shirtless) addUnderwear(root, L, mat, bw, fat);

  const neckTop = 1.2 + fat * 0.08;
  const neck = mesh(new THREE.CylinderGeometry(0.16 + fat * 0.1, 0.18 + fat * 0.12, 0.3, 10), skin);
  neck.position.set(0, neckTop - 0.1, 0.02);
  root.add(neck);

  // Braços até o volante
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Vector3(0.44 * bw * s, 0.92, 0.02);
    const elbow = new THREE.Vector3(0.5 * bw * s, 0.62, 0.45);
    const hand = new THREE.Vector3(hands.x + 0.26 * s, hands.y, hands.z);
    root.add(limb(shoulder, elbow, 0.13 + fat * 0.07, outfitMat));
    root.add(limb(elbow, hand, 0.115 + fat * 0.06, outfitMat));
    // Fantasia de gorila: mãozona de couro escuro
    const h = gorilla ? mesh(new THREE.SphereGeometry(0.17, 10, 8), mat("#3a3a40", { roughness: 0.9 })) : mesh(new THREE.SphereGeometry(0.12, 10, 8), skin);
    h.position.copy(hand);
    root.add(h);
  }

  addOutfitDetails(root, L, mat, bw);
  if (gorilla) addGorillaSuit(root, L, mat, bw, rnd);

  // ---------------------------------------------------------------- cabeça
  const a = R * L.head.w;
  const b = R * L.head.h;
  const c = R * L.head.d;
  const F = new HeadFrame(a, b, c);
  const head = new THREE.Group();
  const headY = neckTop + b * 0.82;
  head.position.set(0, headY, 0.06);
  root.add(head);

  const skull = mesh(new THREE.SphereGeometry(1, 32, 24), skin);
  skull.scale.set(a, b, c);
  head.add(skull);


  // Orelhas
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
    ear.scale.set(0.45, 1, 0.75);
    ear.position.copy(F.point((Math.PI / 2) * s, -0.02, -0.03));
    head.add(ear);
    const inner = mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(shade(L.skin, 0.8)), false);
    inner.scale.set(0.3, 1, 0.7);
    inner.position.copy(ear.position).add(new THREE.Vector3(0.035 * s, 0, 0.01));
    head.add(inner);
  }

  // Papada
  if (L.doubleChin) {
    const chin = mesh(new THREE.SphereGeometry(1, 20, 14), skin);
    chin.scale.set(a * 0.6, b * 0.24, c * 0.5);
    chin.position.set(0, -b * 0.78, c * 0.36);
    head.add(chin);
  }

  // Bochechas
  if (L.cheeks) {
    for (const s of [-1, 1]) {
      const ck = mesh(new THREE.SphereGeometry(0.16, 12, 10), skin);
      F.place(ck, 0.42 * s, -0.2, -0.06);
      ck.scale.set(1, 0.8, 0.7);
      head.add(ck);
      const blush = mesh(new THREE.CircleGeometry(0.09, 14), mat("#e8857a", { transparent: true, opacity: 0.45 }), false);
      F.place(blush, 0.46 * s, -0.17, 0.05);
      head.add(blush);
    }
  }

  // Nariz
  const nose = mesh(new THREE.SphereGeometry(0.12 * L.nose, 12, 10), skin);
  F.place(nose, 0, -0.1, 0.02);
  nose.scale.set(0.9, 1.15 * L.nose, 1);
  head.add(nose);
  const tip = mesh(new THREE.SphereGeometry(0.075 * L.nose, 10, 8), skin);
  F.place(tip, 0, -0.17, 0.09 * L.nose);
  head.add(tip);

  // Olhos
  if (!L.sunglasses) addEyes(head, F, L, mat);
  // Sobrancelhas
  const browMat = mat(shade(L.hair, 0.9));
  for (const s of [-1, 1]) {
    const brow = mesh(new THREE.CapsuleGeometry(0.035 * L.brows, 0.2, 4, 8), browMat, false);
    brow.rotation.z = Math.PI / 2;
    const g = new THREE.Group();
    g.add(brow);
    F.place(g, 0.33 * s, L.sunglasses ? 0.34 : 0.3, 0.02, -0.12 * s * (L.mouth === "sorrisao" ? -1 : 1));
    head.add(g);
  }

  addBeard(head, F, L, mat);
  addMouth(head, F, L, mat);
  if (gorilla) addGorillaHood(head, F, L, mat, rnd);
  else addHair(head, F, L, mat, rnd);
  if (L.sunglasses) addSunglasses(head, F, L.sunglasses, mat);

  return { root, head, headY };
}

// ------------------------------------------------------------------ rosto

function addEyes(head: THREE.Group, F: HeadFrame, L: CharacterLook, mat: ReturnType<typeof makeMats>) {
  for (const s of [-1, 1]) {
    if (L.eyes === "sorrindo") {
      // Olhinho fechado de quem está rindo: ∩
      const arc = mesh(new THREE.TorusGeometry(0.085, 0.025, 6, 14, Math.PI), mat("#1a1210"), false);
      F.place(arc, 0.3 * s, 0.1, 0.0);
      head.add(arc);
      continue;
    }
    const eye = new THREE.Group();
    const white = mesh(new THREE.SphereGeometry(0.13, 14, 12), mat("#ffffff", { roughness: 0.3 }), false);
    white.scale.set(1, 1.12, 0.5);
    eye.add(white);
    const iris = mesh(new THREE.SphereGeometry(0.075, 12, 10), mat(L.iris, { roughness: 0.3 }), false);
    iris.scale.set(1, 1, 0.4);
    iris.position.set(0, -0.01, 0.055);
    eye.add(iris);
    const pupil = mesh(new THREE.SphereGeometry(0.04, 10, 8), mat("#050505", { roughness: 0.2 }), false);
    pupil.scale.set(1, 1, 0.4);
    pupil.position.set(0, -0.01, 0.075);
    eye.add(pupil);
    const glint = mesh(new THREE.SphereGeometry(0.018, 6, 6), mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.6 }), false);
    glint.position.set(0.025, 0.02, 0.085);
    eye.add(glint);
    // Pálpebra de cima (dá expressão)
    const lid = mesh(new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), mat(shade(L.skin, 0.95)), false);
    lid.scale.set(1, 1.12, 0.55);
    eye.add(lid);
    F.place(eye, 0.3 * s, 0.1, -0.02);
    head.add(eye);
  }
}

function addMouth(head: THREE.Group, F: HeadFrame, L: CharacterLook, mat: ReturnType<typeof makeMats>) {
  const beardOut = L.beard === "cheia" ? 0.09 : L.beard === "curta" ? 0.05 : 0;
  const g = new THREE.Group();
  if (L.mouth === "sorrisao") {
    // Boca aberta em "D" deitado, com dentes em cima
    const w = 0.2;
    const inside = mesh(new THREE.CircleGeometry(w, 20, Math.PI, Math.PI), mat("#5b1515"), false);
    inside.scale.y = 0.85;
    g.add(inside);
    const teeth = mesh(new THREE.PlaneGeometry(w * 1.7, 0.065), mat("#fbfbf5", { roughness: 0.3 }), false);
    teeth.position.set(0, -0.035, 0.004);
    g.add(teeth);
    const tongue = mesh(new THREE.CircleGeometry(w * 0.5, 14, Math.PI, Math.PI), mat("#d0605a"), false);
    tongue.position.set(0, -w * 0.62, 0.003);
    tongue.scale.set(1, -0.5, 1);
    g.add(tongue);
    const lip = mesh(new THREE.TorusGeometry(w, 0.018, 6, 20, Math.PI), mat(shade(L.skin, 0.75)), false);
    lip.rotation.z = Math.PI;
    lip.scale.y = 0.85;
    g.add(lip);
    F.place(g, 0, -0.33, 0.025 + beardOut);
  } else if (L.mouth === "sorriso") {
    const arc = mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 16, Math.PI), mat("#6e2a24"), false);
    arc.rotation.z = Math.PI;
    g.add(arc);
    F.place(g, 0, -0.3, 0.02 + beardOut);
  } else {
    // Boca fechada: lábios
    const lips = mesh(new THREE.CapsuleGeometry(0.035, 0.14, 4, 8), mat(mix(L.skin, "#b5554f", 0.45)), false);
    lips.rotation.z = Math.PI / 2;
    lips.scale.set(1, 1, 0.5);
    g.add(lips);
    const line = mesh(new THREE.CapsuleGeometry(0.008, 0.16, 2, 6), mat("#4a2420"), false);
    line.rotation.z = Math.PI / 2;
    line.position.z = 0.018;
    g.add(line);
    F.place(g, 0, -0.34, 0.015 + beardOut);
  }
  head.add(g);
}

function addBeard(head: THREE.Group, F: HeadFrame, L: CharacterLook, mat: ReturnType<typeof makeMats>) {
  if (L.beard === "nenhuma") return;
  const base = L.beardColor ?? L.hair;
  // Barba curta fica um pouco "rala" (mistura com a pele)
  const m = mat(L.beard === "curta" ? mix(base, L.skin, 0.12) : L.beard === "cavanhaque" ? mix(base, L.skin, 0.2) : base, { roughness: 0.95, side: THREE.DoubleSide });
  if (L.beard === "cheia" || L.beard === "curta") {
    const full = L.beard === "cheia";
    const grow = full ? 1.06 : 1.025;
    // Casca cobrindo a mandíbula, de orelha a orelha (começa abaixo das maçãs do rosto)
    const top = Math.PI * (full ? 0.58 : 0.6);
    const shell = mesh(new THREE.SphereGeometry(1, 28, 16, Math.PI / 2 - 1.7, 3.4, top, Math.PI - top), m);
    shell.scale.set(F.a * grow, F.b * (full ? 1.14 : 1.05), F.c * grow);
    shell.position.set(0, full ? -0.03 : -0.01, 0.01);
    head.add(shell);
    // Queixo da barba (a cheia é mais comprida)
    if (full) {
      const chin = mesh(new THREE.SphereGeometry(0.26, 14, 10), m);
      chin.scale.set(1.3, 0.85, 0.8);
      chin.position.copy(F.point(0, -0.85, -0.02));
      head.add(chin);
    }
    // Bigode
    const stache = mesh(new THREE.CapsuleGeometry(full ? 0.055 : 0.04, 0.24, 4, 10), m);
    const g = new THREE.Group();
    stache.rotation.z = Math.PI / 2;
    g.add(stache);
    F.place(g, 0, -0.24, full ? 0.05 : 0.03);
    head.add(g);
    // Costeletas ligando ao cabelo
    for (const s of [-1, 1]) {
      const sb = mesh(new THREE.CapsuleGeometry(0.06, 0.2, 4, 8), m);
      sb.position.copy(F.point(1.32 * s, -0.05, 0.0));
      head.add(sb);
    }
  } else if (L.beard === "cavanhaque") {
    const goatee = mesh(new THREE.CapsuleGeometry(0.045, 0.06, 4, 8), m);
    goatee.scale.set(1.8, 1, 0.5);
    F.place(goatee, 0, -0.72, 0.0);
    head.add(goatee);
    const stache = mesh(new THREE.CapsuleGeometry(0.022, 0.2, 4, 8), m);
    const g = new THREE.Group();
    stache.rotation.z = Math.PI / 2;
    g.add(stache);
    F.place(g, 0, -0.25, 0.02);
    head.add(g);
  }
}

function addSunglasses(head: THREE.Group, F: HeadFrame, lens: string, mat: ReturnType<typeof makeMats>) {
  const frame = mat("#1a1a1a", { metalness: 0.6, roughness: 0.3 });
  const glass = mat(lens, { metalness: 0.5, roughness: 0.15, emissive: lens, emissiveIntensity: 0.25 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const l = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 20), glass, false);
    l.rotation.x = Math.PI / 2;
    l.scale.set(1.25, 1, 0.75);
    g.add(l);
    const rim = mesh(new THREE.TorusGeometry(0.15, 0.018, 6, 20), frame, false);
    rim.scale.set(1.25, 0.75, 1);
    g.add(rim);
    F.place(g, 0.3 * s, 0.1, 0.07);
    head.add(g);
    // Haste até a orelha
    const p1 = F.point(0.62 * s, 0.12, 0.07);
    const p2 = F.point(1.5 * s, 0.08, 0.02);
    head.add(limb(p1, p2, 0.016, frame));
  }
  const bridge = mesh(new THREE.CapsuleGeometry(0.016, 0.12, 2, 6), frame, false);
  const g = new THREE.Group();
  bridge.rotation.z = Math.PI / 2;
  g.add(bridge);
  F.place(g, 0, 0.16, 0.1);
  head.add(g);
}

// ------------------------------------------------------------------ cabelo

/** Calota de cabelo: cobre topo e nuca, deixando a testa livre. */
function hairCap(F: HeadFrame, m: THREE.Material, grow: number, frontAngle = 0.95, backAngle = 2.05) {
  const len = (frontAngle + backAngle) / 2;
  const tilt = (backAngle - frontAngle) / 2;
  // Gira a esfera unitária antes de esticar no formato da cabeça (senão a pele "vaza")
  const geo = new THREE.SphereGeometry(1, 30, 20, 0, Math.PI * 2, 0, len).rotateX(-tilt);
  const cap = mesh(geo, m);
  cap.scale.set(F.a * grow, F.b * grow, F.c * grow);
  return cap;
}

/** Pontos espalhados na área do cabelo (para cachos). */
function hairPoints(F: HeadFrame, n: number, rnd: () => number, frontPitch: number, backPitch: number) {
  const pts: { yaw: number; pitch: number }[] = [];
  let guard = 0;
  while (pts.length < n && guard++ < n * 20) {
    const yaw = (rnd() * 2 - 1) * Math.PI;
    // Área de cabelo: na frente começa mais alto (testa), atrás desce até a nuca
    const front = (Math.cos(yaw) + 1) / 2;
    const minPitch = backPitch + (frontPitch - backPitch) * front;
    // Distribuição uniforme na esfera (mais pontos perto do "equador" da área)
    const pitch = Math.asin(Math.sin(minPitch) + rnd() * (1 - Math.sin(minPitch)));
    pts.push({ yaw, pitch });
  }
  return pts;
}

function curlsMesh(F: HeadFrame, pts: { yaw: number; pitch: number }[], radius: (i: number) => number, out: (i: number) => number, m: THREE.Material) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const inst = new THREE.InstancedMesh(geo, m, pts.length);
  inst.castShadow = true;
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  pts.forEach((p, i) => {
    const r = radius(i);
    const pos = F.point(p.yaw, p.pitch, out(i));
    q.setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i * 0.9));
    mtx.compose(pos, q, new THREE.Vector3(r, r, r));
    inst.setMatrixAt(i, mtx);
  });
  return inst;
}

function addHair(head: THREE.Group, F: HeadFrame, L: CharacterLook, mat: ReturnType<typeof makeMats>, rnd: () => number) {
  const m = mat(L.hair, { roughness: 0.9 });
  switch (L.hairStyle) {
    case "careca":
      return;

    case "liso-curto": {
      head.add(hairCap(F, m, 1.045, 0.78, 2.0));
      // Franja penteada para o lado, rente à testa
      for (const [yaw, pitch, sx] of [
        [-0.25, 0.7, 0.42],
        [0.15, 0.73, 0.36],
        [0.45, 0.66, 0.26],
      ] as const) {
        const lock = mesh(new THREE.SphereGeometry(1, 16, 10), m);
        F.place(lock, yaw, pitch, 0.0, 0.25);
        lock.scale.set(F.a * sx, F.b * 0.13, 0.06);
        head.add(lock);
      }
      sideburns(head, F, m, 0.12);
      return;
    }

    case "curto": {
      head.add(hairCap(F, m, 1.08, 0.9, 2.05));
      const pts = hairPoints(F, 22, rnd, 0.75, 0.6);
      head.add(curlsMesh(F, pts, () => 0.13 + rnd() * 0.06, () => 0.04, m));
      return;
    }

    case "crespo-baixo": {
      head.add(hairCap(F, m, 1.05, 0.9, 2.1));
      const pts = hairPoints(F, 140, rnd, 0.72, -0.35);
      head.add(curlsMesh(F, pts, () => 0.045 + rnd() * 0.025, () => 0.04, m));
      sideburns(head, F, m, 0.1);
      return;
    }

    case "cacheado": {
      head.add(hairCap(F, m, 1.08, 0.85, 2.15));
      // Volume: cachos grandes por cima e pelos lados
      const big = hairPoints(F, 70, rnd, 0.5, -0.45);
      const light = mat(mix(L.hair, "#a88763", 0.25), { roughness: 0.9 });
      head.add(curlsMesh(F, big, () => 0.15 + rnd() * 0.08, (i) => 0.1 + (big[i].pitch > 0.6 ? 0.12 : 0) + rnd() * 0.06, m));
      const tips = hairPoints(F, 40, rnd, 0.75, 0.1);
      head.add(curlsMesh(F, tips, () => 0.12 + rnd() * 0.05, () => 0.22 + rnd() * 0.08, light));
      // Cachinhos caindo na testa
      for (let i = 0; i < 5; i++) {
        const curl = mesh(new THREE.TorusGeometry(0.06, 0.03, 6, 10), m);
        F.place(curl, -0.45 + i * 0.22, 0.6 + rnd() * 0.05, 0.08, rnd() * 3);
        head.add(curl);
      }
      return;
    }

    case "topete-degrade": {
      // Laterais raspadinhas: cor do cabelo misturada com a pele
      const fade = mat(mix(L.hair, L.skin, 0.3), { roughness: 0.95 });
      head.add(hairCap(F, fade, 1.02, 0.95, 2.15));
      // Parte de cima mais escura e cheia
      head.add(hairCap(F, m, 1.07, 0.72, 1.45));
      // Topete: volume na frente, subindo e caindo pra trás
      const quiff = mesh(new THREE.SphereGeometry(1, 22, 14), m);
      quiff.scale.set(F.a * 0.66, F.b * 0.26, F.c * 0.75);
      quiff.position.set(0, F.b * 0.86, F.c * 0.18);
      quiff.rotation.x = -0.35;
      head.add(quiff);
      return;
    }

    case "degrade": {
      // Laterais raspadinhas e em cima curtinho, rente, penteado para trás
      const fade = mat(mix(L.hair, L.skin, 0.35), { roughness: 0.95 });
      head.add(hairCap(F, fade, 1.02, 0.95, 2.15));
      head.add(hairCap(F, m, 1.05, 0.74, 1.5));
      return;
    }
  }
}

function sideburns(head: THREE.Group, F: HeadFrame, m: THREE.Material, len: number) {
  for (const s of [-1, 1]) {
    const sb = mesh(new THREE.CapsuleGeometry(0.05, len, 4, 8), m);
    sb.position.copy(F.point(1.3 * s, 0.1, 0.0));
    head.add(sb);
  }
}

// ------------------------------------------------------------------ roupa e acessórios

/** Fantasia de gorila: peitoral prateado e tufos de pelo nos ombros e braços. */
function addGorillaSuit(root: THREE.Group, L: CharacterLook, mat: ReturnType<typeof makeMats>, bw: number, rnd: () => number) {
  const chestZ = 0.33 * Math.min(1.6, bw);
  const chest = mesh(new THREE.SphereGeometry(1, 20, 14), mat(L.outfit.detail ?? "#6b6b72", { roughness: 0.85 }));
  chest.scale.set(0.34 * bw, 0.3, 0.12);
  chest.position.set(0, 0.72, chestZ - 0.02);
  root.add(chest);
  // Tufos de pelo (cones pequenos) espalhados pelos ombros e costas
  const tuftGeo = new THREE.ConeGeometry(0.06, 0.18, 5);
  const tufts = new THREE.InstancedMesh(tuftGeo, mat(L.outfit.color, { roughness: 1 }), 70);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2;
    const y = 0.45 + rnd() * 0.6;
    const r = 0.42 * bw;
    const pos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.8 - 0.02);
    // Não cobre o peitoral da frente
    if (pos.z > chestZ * 0.6 && Math.abs(pos.x) < 0.28 * bw) continue;
    const out = new THREE.Vector3(pos.x, 0.25, pos.z).normalize();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    m.compose(pos, q, new THREE.Vector3(1, 0.8 + rnd() * 0.6, 1));
    tufts.setMatrixAt(i, m);
  }
  tufts.castShadow = true;
  root.add(tufts);
}

/**
 * Capuz da fantasia de gorila: pelo em volta do rosto (cobre cabelo e orelhas) e
 * a máscara de gorila levantada no alto da cabeça, como um boné.
 */
function addGorillaHood(head: THREE.Group, F: HeadFrame, L: CharacterLook, mat: ReturnType<typeof makeMats>, rnd: () => number) {
  const fur = mat(L.outfit.color, { roughness: 1, side: THREE.DoubleSide });
  // Capuz: calota grande deixando o rosto livre
  // Abertura de ~50° virada para a frente (levemente para baixo): o rosto inteiro aparece
  const hood = mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.72).rotateX(-1.45), fur);
  hood.scale.set(F.a * 1.16, F.b * 1.12, F.c * 1.14);
  head.add(hood);
  // Borda peluda em volta do rosto
  const rim = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), fur, 26);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const p = F.point(Math.sin(a) * 0.86, Math.cos(a) * 0.82 - 0.05, 0.14);
    const s = 0.09 + rnd() * 0.05;
    m.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, 0)), new THREE.Vector3(s, s, s));
    rim.setMatrixAt(i, m);
  }
  head.add(rim);

  // Máscara de gorila levantada no topo da cabeça
  const mask = new THREE.Group();
  const face = mat("#3b3b42", { roughness: 0.9 });
  const muzzleMat = mat("#55555d", { roughness: 0.85 });
  const dome = mesh(new THREE.SphereGeometry(0.42, 18, 14), fur);
  dome.scale.set(1.1, 0.85, 0.9);
  mask.add(dome);
  const brow = mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 10), face);
  brow.rotation.z = Math.PI / 2;
  brow.position.set(0, 0.06, 0.34);
  mask.add(brow);
  const muzzle = mesh(new THREE.SphereGeometry(0.26, 16, 12), muzzleMat);
  muzzle.scale.set(1.25, 0.8, 0.8);
  muzzle.position.set(0, -0.16, 0.32);
  mask.add(muzzle);
  for (const s of [-1, 1]) {
    const nostril = mesh(new THREE.SphereGeometry(0.05, 8, 6), mat("#141416"), false);
    nostril.position.set(0.08 * s, -0.08, 0.53);
    mask.add(nostril);
    const eye = mesh(new THREE.SphereGeometry(0.055, 8, 6), mat("#0c0c0d", { roughness: 0.3 }), false);
    eye.position.set(0.15 * s, 0.0, 0.4);
    mask.add(eye);
    const ear = mesh(new THREE.SphereGeometry(0.09, 8, 6), face);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(0.45 * s, -0.02, 0.02);
    mask.add(ear);
  }
  const mouth = mesh(new THREE.CapsuleGeometry(0.025, 0.2, 2, 6), mat("#141416"), false);
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.27, 0.5);
  mask.add(mouth);
  mask.position.set(0, F.b * 1.02, -F.c * 0.08);
  mask.rotation.x = -0.75; // olhando para cima/frente, como máscara levantada
  head.add(mask);
}

/** Textura da samba-canção: fundo branco com coraçõezinhos. */
let boxerTex: THREE.CanvasTexture | null = null;
function boxerTexture(base: string, heart: string) {
  if (boxerTex) return boxerTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = heart;
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const cx = x * 32 + (y % 2) * 16 + 8;
      const cy = y * 32 + 12;
      g.beginPath();
      g.moveTo(cx, cy + 9);
      g.bezierCurveTo(cx - 12, cy, cx - 6, cy - 9, cx, cy - 3);
      g.bezierCurveTo(cx + 6, cy - 9, cx + 12, cy, cx, cy + 9);
      g.fill();
    }
  boxerTex = new THREE.CanvasTexture(c);
  boxerTex.colorSpace = THREE.SRGBColorSpace;
  boxerTex.wrapS = boxerTex.wrapT = THREE.RepeatWrapping;
  boxerTex.repeat.set(2, 1);
  return boxerTex;
}

/** Cueca samba-canção + pelinho no peito (para quem está "só de cueca"). */
function addUnderwear(root: THREE.Group, L: CharacterLook, mat: ReturnType<typeof makeMats>, bw: number, fat: number) {
  const boxer = new THREE.MeshStandardMaterial({ map: boxerTexture(L.outfit.color, L.outfit.detail ?? "#e63946"), roughness: 0.9 });
  const hips = mesh(new THREE.SphereGeometry(1, 20, 14), boxer);
  hips.scale.set(0.52 * bw + fat * 0.1, 0.3, 0.42 + fat * 0.1);
  hips.position.set(0, 0.24, 0.08);
  root.add(hips);
  // Pernas da samba-canção
  for (const s of [-1, 1]) {
    const leg = mesh(new THREE.CylinderGeometry(0.22 + fat * 0.08, 0.2 + fat * 0.08, 0.38, 14), boxer);
    leg.rotation.x = Math.PI / 2 - 0.05;
    leg.position.set((0.21 + fat * 0.08) * s, 0.22, 0.33);
    root.add(leg);
  }
  const band = mesh(new THREE.TorusGeometry(0.46 * bw, 0.04, 6, 24), mat("#f4f4f4"));
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, 0.85, 1);
  band.position.set(0, 0.42, 0.06);
  root.add(band);
  // Pelinho no peito (discreto: pontinhos espalhados, cor misturada com a pele)
  const hair = mat(mix(L.hair, L.skin, 0.35), { roughness: 1 });
  const rnd = seeded("peito");
  for (let i = 0; i < 16; i++) {
    const tuft = mesh(new THREE.SphereGeometry(0.022, 5, 4), hair, false);
    const x = (rnd() - 0.5) * 0.34;
    const y = 0.74 + rnd() * 0.22 - Math.abs(x) * 0.3;
    tuft.scale.set(1, 1.6, 0.5);
    tuft.rotation.z = (rnd() - 0.5) * 1.2;
    tuft.position.set(x, y, 0.32 * Math.min(1.15, bw) + 0.015);
    root.add(tuft);
  }
}

function addOutfitDetails(root: THREE.Group, L: CharacterLook, mat: ReturnType<typeof makeMats>, bw: number) {
  const o = L.outfit;
  const chestZ = 0.33 * Math.min(1.15, bw);
  if (o.style === "camiseta") {
    // Gola redonda
    const collar = mesh(new THREE.TorusGeometry(0.19, 0.035, 6, 16), mat(shade(o.color, 0.85)), false);
    collar.rotation.x = Math.PI / 2 - 0.25;
    collar.position.set(0, 1.03, 0.04);
    root.add(collar);
    if (o.detail) {
      // Estampa no peito
      const logo = mesh(new THREE.BoxGeometry(0.3, 0.16, 0.02), mat(o.detail), false);
      logo.position.set(0.1, 0.62, chestZ + 0.01);
      logo.rotation.x = -0.12;
      root.add(logo);
    }
  } else if (o.style === "camisa") {
    // Colarinho
    const cm = mat(o.detail ?? shade(o.color, 0.8));
    for (const s of [-1, 1]) {
      const flap = mesh(new THREE.BoxGeometry(0.2, 0.05, 0.16), cm, false);
      flap.position.set(0.12 * s, 1.08, 0.12);
      flap.rotation.set(-0.6, 0.5 * s, 0.5 * s);
      root.add(flap);
    }
    // Botões
    for (let i = 0; i < 3; i++) {
      const btn = mesh(new THREE.SphereGeometry(0.022, 6, 6), mat("#d9d4c8"), false);
      btn.position.set(0, 0.9 - i * 0.2, chestZ + 0.005 - i * 0.004);
      root.add(btn);
    }
  } else if (o.style === "jaqueta") {
    // Gola alta de moletom/fleece
    const collar = mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.2, 14, 1, true), mat(o.color, { roughness: 0.95, side: THREE.DoubleSide }));
    collar.position.set(0, 1.08, 0.02);
    root.add(collar);
    // Camiseta por baixo e zíper aberto
    const tee = mesh(new THREE.BoxGeometry(0.22, 0.5, 0.02), mat(o.detail ?? "#111111"), false);
    tee.position.set(0, 0.78, chestZ + 0.0);
    tee.rotation.x = -0.1;
    root.add(tee);
    for (const s of [-1, 1]) {
      const zip = mesh(new THREE.BoxGeometry(0.02, 0.6, 0.02), mat("#9aa0a8", { metalness: 0.6 }), false);
      zip.position.set(0.12 * s, 0.68, chestZ + 0.015);
      zip.rotation.x = -0.08;
      root.add(zip);
    }
  }

  if (L.chain) {
    const chain = mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 24, Math.PI), mat("#e3e3e3", { metalness: 0.9, roughness: 0.2 }), false);
    chain.rotation.z = Math.PI;
    chain.scale.set(1, 1.5, 1);
    chain.position.set(0, 1.02, chestZ - 0.03);
    chain.rotation.x = -0.25;
    root.add(chain);
  }
  if (L.neckTattoo) {
    const tat = mesh(new THREE.CircleGeometry(0.06, 10), mat("#3b3f52", { transparent: true, opacity: 0.85 }), false);
    tat.position.set(-0.135, 1.12, 0.08);
    tat.rotation.y = -1.0;
    root.add(tat);
  }
}
