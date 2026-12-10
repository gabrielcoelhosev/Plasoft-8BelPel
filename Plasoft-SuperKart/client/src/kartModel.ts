/**
 * Kart padrão (o mesmo modelo para todos; só mudam as cores e o número)
 * + piloto caricato de client/src/caricature.ts.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { getCharacter, type CharacterDef } from "@plasoft/shared";
import { buildDriver } from "./caricature";
import { buildBurger, buildCorn, buildJetski, buildToilet, buildWreck, type VehicleParts } from "./vehicles";

export interface KartView {
  root: THREE.Group;
  /** Parte que gira quando o kart é atingido. */
  body: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Group[];
  boostFlame: THREE.Object3D;
  /** Nuvem do narguilé em volta da cabeça (visível para todo mundo). */
  smokeCloud: THREE.Group;
  /** Camisinha (escudo) vestida no piloto. */
  shield: THREE.Group;
  nameTag: THREE.Sprite;
  /** Animação própria do veículo (água do jet ski, papel higiênico…). */
  animate?: (t: number, speed: number) => void;
  /** Estado da animação do chassi (giro e aceleração suavizados, para inclinar na curva e no freio). */
  motion: { heading: number; speed: number; y: number; yawRate: number; accel: number; climb: number; index: number; ready: boolean };
  /** Água espirrando nas rodas (atravessando o rio). */
  splash: THREE.Group;
}

const SMOKE_GEO = new THREE.IcosahedronGeometry(1, 1);

/**
 * Camisinha gigante vestida no piloto: tubo de látex translúcido com ponta (reservatório)
 * em cima e o anel enrolado embaixo. Origem no assento.
 */
const SHIELD_GEO = (() => {
  const prof: THREE.Vector2[] = [];
  const r = 1.25;
  for (let i = 0; i <= 6; i++) prof.push(new THREE.Vector2(r, -0.25 + (i / 6) * 2.35)); // tubo
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2) * 0.86; // cúpula até perto do topo
    prof.push(new THREE.Vector2(r * Math.cos(a), 2.1 + Math.sin(a) * 1.05));
  }
  // Pescoço e reservatório da ponta
  prof.push(new THREE.Vector2(0.24, 3.2), new THREE.Vector2(0.26, 3.45), new THREE.Vector2(0.2, 3.6), new THREE.Vector2(0.001, 3.65));
  return new THREE.LatheGeometry(prof, 24);
})();
const SHIELD_RING_GEO = new THREE.TorusGeometry(1.25, 0.14, 8, 28).rotateX(Math.PI / 2);

function buildShield() {
  const g = new THREE.Group();
  const latex = new THREE.MeshStandardMaterial({
    color: "#ffb3d1",
    emissive: "#ff6fa8",
    emissiveIntensity: 0.15,
    roughness: 0.15,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.MeshStandardMaterial({ color: "#ff8fbd", roughness: 0.3, transparent: true, opacity: 0.85 });
  g.add(new THREE.Mesh(SHIELD_GEO, latex));
  const r = new THREE.Mesh(SHIELD_RING_GEO, ring);
  r.position.y = -0.25;
  g.add(r);
  g.visible = false;
  return g;
}

/** Balanço de borracha da camisinha. */
export function animateShield(shield: THREE.Group, t: number) {
  const s = Math.sin(t * 7);
  shield.scale.set(1 + s * 0.04, 1 - s * 0.05, 1 + s * 0.04);
  shield.rotation.z = Math.sin(t * 3.1) * 0.06;
}

function buildSmokeCloud() {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(
      SMOKE_GEO,
      new THREE.MeshStandardMaterial({ color: i % 3 ? "#d9d9d9" : "#bdbdbd", transparent: true, opacity: 0.75, roughness: 1, depthWrite: false }),
    );
    const a = (i / 9) * Math.PI * 2;
    m.userData = { a, r: 0.9 + (i % 3) * 0.35, y: 2.2 + (i % 4) * 0.35, s: 0.55 + (i % 3) * 0.2, sp: 0.8 + (i % 5) * 0.25 };
    g.add(m);
  }
  g.visible = false;
  return g;
}

/** Anima a nuvem (chamar todo frame quando visível). */
/** Leque de gotas de água atrás das rodas (some quando sai do rio). */
function buildSplash() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#e8f6ff", transparent: true, opacity: 0.75, roughness: 0.2 });
  const geo = new THREE.IcosahedronGeometry(0.22, 0);
  for (let i = 0; i < 18; i++) {
    const d = new THREE.Mesh(geo, mat);
    d.userData.seed = i * 0.61803;
    d.userData.side = i % 2 ? 1 : -1;
    g.add(d);
  }
  g.visible = false;
  return g;
}

/** Gotas sobem e caem em arco para os lados e para trás; `amount` 0..1 pela velocidade. */
export function animateSplash(splash: THREE.Group, t: number, amount: number) {
  for (const d of splash.children) {
    const ph = (t * 2.2 + d.userData.seed) % 1;
    const side = d.userData.side as number;
    d.position.set(side * (1.0 + ph * 1.6 * amount), 0.2 + Math.sin(ph * Math.PI) * 1.4 * amount, -0.8 - ph * 2.2);
    d.scale.setScalar((1 - ph) * (0.6 + amount));
  }
}

export function animateSmoke(cloud: THREE.Group, t: number, amount: number) {
  cloud.children.forEach((m, i) => {
    const d = m.userData as { a: number; r: number; y: number; s: number; sp: number };
    const a = d.a + t * d.sp * 0.6;
    const breathe = 1 + Math.sin(t * d.sp * 2 + i) * 0.18;
    m.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * d.sp + i) * 0.25, Math.sin(a) * d.r);
    m.scale.setScalar(d.s * breathe * (0.4 + 0.6 * amount));
    ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.75 * amount;
  });
}

// Geometrias compartilhadas entre todos os karts
const GEO = {
  tireFront: new THREE.CylinderGeometry(0.4, 0.4, 0.42, 18).rotateZ(Math.PI / 2),
  tireRear: new THREE.CylinderGeometry(0.46, 0.46, 0.55, 18).rotateZ(Math.PI / 2),
  hubFront: new THREE.CylinderGeometry(0.2, 0.2, 0.44, 10).rotateZ(Math.PI / 2),
  hubRear: new THREE.CylinderGeometry(0.23, 0.23, 0.57, 10).rotateZ(Math.PI / 2),
  exhaust: new THREE.CylinderGeometry(0.09, 0.11, 0.6, 10).rotateX(Math.PI / 2),
  flame: new THREE.ConeGeometry(0.16, 1.0, 8).rotateX(-Math.PI / 2),
};

function rbox(w: number, h: number, d: number, r: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

function numberTexture(n: number, color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(64, 64, 60, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = "#111";
  g.font = "900 84px Trebuchet MS, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeNameTag(text: string, bg: string, bot: boolean): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.font = "bold 54px Trebuchet MS, sans-serif";
  const w = Math.min(500, g.measureText(text).width + 50);
  const x = (512 - w) / 2;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x, 50, w, 70, 26);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = "#111";
  g.stroke();
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 87);
  if (bot) {
    g.fillStyle = "#111";
    g.beginPath();
    g.roundRect(216, 6, 80, 40, 10);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 30px Trebuchet MS, sans-serif";
    g.fillText("BOT", 256, 27);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  sprite.scale.set(4, 1, 1);
  return sprite;
}

/** Posição do piloto no kart e escala do boneco. */
export const DRIVER_SEAT = new THREE.Vector3(0, 0.62, -0.45);
export const DRIVER_SCALE = 0.85;

/** Veículo do piloto: kart padrão ou um dos veículos de meme. */
export function buildVehicle(ch: CharacterDef): VehicleParts {
  if (ch.vehicle === "kart") return standardVehicle(ch);
  const builders = { jetski: buildJetski, privada: buildToilet, hamburguer: buildBurger, milho: buildCorn, batido: buildWreck };
  const parts = builders[ch.vehicle](ch);
  return normalizeSize(parts, ch);
}

function standardVehicle(ch: CharacterDef): VehicleParts {
  return { ...buildKartBody(ch), seat: DRIVER_SEAT.clone(), hands: new THREE.Vector3(0, 1.04, 0.48) };
}

/** Área ocupada (largura em x, comprimento em z) pelas partes visíveis do veículo. */
function footprint(obj: THREE.Object3D, skip: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    // Chama do turbo não conta
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === skip) return;
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
  });
  return { w: box.max.x - box.min.x, l: box.max.z - box.min.z, cz: (box.max.z + box.min.z) / 2 };
}

let standardSize: { w: number; l: number } | null = null;

/**
 * Deixa o veículo de meme com o mesmo tamanho (largura × comprimento) do kart padrão,
 * para nenhum parecer alvo maior. A física já é igual para todos; isto é só visual.
 */
function normalizeSize(parts: VehicleParts, ch: CharacterDef): VehicleParts {
  if (!standardSize) {
    const std = standardVehicle(ch);
    standardSize = footprint(std.body, std.boostFlame);
  }
  const f = footprint(parts.body, parts.boostFlame);
  const k = Math.max(0.7, Math.min(1.15, Math.min(standardSize.w / f.w, standardSize.l / f.l)));
  const inner = parts.body;
  inner.scale.setScalar(k);
  inner.position.z = -f.cz * k; // centraliza no mesmo lugar do kart
  const outer = new THREE.Group();
  outer.add(inner);
  const shift = (v: THREE.Vector3) => v.clone().multiplyScalar(k).add(new THREE.Vector3(0, 0, -f.cz * k));
  return { ...parts, body: outer, seat: shift(parts.seat), hands: shift(parts.hands) };
}

/** Câmera de perseguição (atrás e acima do kart), usada no jogo e na prévia. */
export const CHASE_CAMERA = {
  /** Distância atrás do kart. */
  back: 8.2,
  /** Altura da câmera. */
  height: 5.2,
  /** Ponto para onde ela olha: à frente do kart, nesta altura. */
  lookAhead: 9,
  lookHeight: 1.6,
};

/** Só o kart padrão (sem piloto). */
export function buildKartBody(ch: CharacterDef) {
  const body = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: ch.kartColor, roughness: 0.35, metalness: 0.15 });
  const accent = new THREE.MeshStandardMaterial({ color: ch.accentColor, roughness: 0.4, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1c1c1f", roughness: 0.8 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.95 });
  const chrome = new THREE.MeshStandardMaterial({ color: "#c9ced6", roughness: 0.2, metalness: 0.9 });

  // Assoalho e chassi
  body.add(rbox(1.5, 0.16, 3.0, 0.06, dark, 0, 0.3, 0));
  body.add(rbox(1.25, 0.34, 2.0, 0.14, paint, 0, 0.5, 0.15)); // banheira
  // Bico
  const nose = rbox(1.1, 0.32, 1.0, 0.15, paint, 0, 0.52, 1.35);
  nose.rotation.x = 0.12;
  body.add(nose);
  body.add(rbox(0.32, 0.05, 1.7, 0.02, accent, 0, 0.69, 0.75)); // faixa central
  // Placa com o número
  const plate = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), new THREE.MeshStandardMaterial({ map: numberTexture(ch.number, ch.kartColor), roughness: 0.5 }));
  plate.position.set(0, 0.66, 1.86);
  plate.rotation.x = -0.35;
  body.add(plate);
  // Para-choque dianteiro
  body.add(rbox(1.9, 0.18, 0.28, 0.08, accent, 0, 0.36, 1.82));
  // Laterais (side pods)
  for (const s of [-1, 1]) {
    body.add(rbox(0.42, 0.34, 1.6, 0.14, paint, 0.85 * s, 0.46, -0.05));
    body.add(rbox(0.44, 0.06, 1.2, 0.03, accent, 0.85 * s, 0.64, -0.05));
  }
  // Banco
  body.add(rbox(0.85, 0.2, 0.7, 0.08, dark, 0, 0.72, -0.4));
  const back = rbox(0.85, 0.75, 0.18, 0.08, dark, 0, 1.0, -0.82);
  back.rotation.x = -0.18;
  body.add(back);
  // Coluna e volante
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), dark);
  column.position.set(0, 0.85, 0.75);
  column.rotation.x = 0.9;
  body.add(column);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 18), dark);
  wheel.position.set(0, 1.06, 0.5);
  wheel.rotation.x = -0.75;
  body.add(wheel);
  const wheelCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), accent);
  wheelCenter.position.copy(wheel.position);
  wheelCenter.rotation.x = Math.PI / 2 - 0.75;
  body.add(wheelCenter);
  // Motor e escapamentos
  body.add(rbox(0.7, 0.4, 0.55, 0.08, chrome, 0, 0.62, -1.25));
  body.add(rbox(0.5, 0.18, 0.4, 0.06, dark, 0, 0.88, -1.25));
  const exhausts: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    const ex = new THREE.Mesh(GEO.exhaust, chrome);
    ex.position.set(0.28 * s, 0.62, -1.62);
    ex.rotation.x = -0.25;
    body.add(ex);
    exhausts.push(new THREE.Vector3(0.28 * s, 0.68, -2.05));
  }
  // Para-choque traseiro
  body.add(rbox(1.7, 0.18, 0.25, 0.08, accent, 0, 0.36, -1.62));
  // Aerofólio
  for (const s of [-1, 1]) body.add(rbox(0.08, 0.5, 0.18, 0.03, dark, 0.55 * s, 1.0, -1.55));
  body.add(rbox(1.9, 0.08, 0.45, 0.04, accent, 0, 1.27, -1.6));
  for (const s of [-1, 1]) body.add(rbox(0.07, 0.3, 0.5, 0.03, paint, 0.95 * s, 1.27, -1.6));

  // Rodas
  const wheels: THREE.Mesh[] = [];
  const frontWheels: THREE.Group[] = [];
  for (const [x, z, front] of [
    [-0.98, 1.1, true],
    [0.98, 1.1, true],
    [-1.05, -1.05, false],
    [1.05, -1.05, false],
  ] as const) {
    const pivot = new THREE.Group();
    const r = front ? 0.4 : 0.46;
    pivot.position.set(x, r, z);
    const tire = new THREE.Mesh(front ? GEO.tireFront : GEO.tireRear, rubber);
    tire.castShadow = true;
    const hub = new THREE.Mesh(front ? GEO.hubFront : GEO.hubRear, accent);
    tire.add(hub);
    // Raio do aro, para dar para ver a roda girando
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(front ? 0.45 : 0.58, 0.06, 0.32), chrome);
    tire.add(spoke);
    pivot.add(tire);
    body.add(pivot);
    wheels.push(tire);
    if (front) frontWheels.push(pivot);
  }

  // Chamas do turbo saindo dos escapamentos
  const boostFlame = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({ color: "#ffb703", transparent: true, opacity: 0.9 });
  const coreMat = new THREE.MeshBasicMaterial({ color: "#fff3b0" });
  for (const p of exhausts) {
    const f = new THREE.Mesh(GEO.flame, flameMat);
    f.position.copy(p);
    const core = new THREE.Mesh(GEO.flame, coreMat);
    core.scale.setScalar(0.55);
    core.position.copy(p).add(new THREE.Vector3(0, 0, 0.15));
    boostFlame.add(f, core);
  }
  boostFlame.visible = false;
  body.add(boostFlame);

  return { body, wheels, frontWheels, boostFlame };
}

export function buildKart(characterId: string, name: string, bot: boolean): KartView {
  const ch = getCharacter(characterId);
  const root = new THREE.Group();
  const { body, wheels, frontWheels, boostFlame, seat, hands: wheelPos, animate } = buildVehicle(ch);
  root.add(body);

  // Volante em coordenadas do piloto (para as mãos)
  const hands = wheelPos.clone().sub(seat).divideScalar(DRIVER_SCALE);
  const driver = buildDriver(ch, hands);
  driver.root.position.copy(seat);
  driver.root.scale.setScalar(DRIVER_SCALE);
  body.add(driver.root);

  const smokeCloud = buildSmokeCloud();
  body.add(smokeCloud);
  smokeCloud.position.y = seat.y - DRIVER_SEAT.y; // acompanha a altura da cabeça em cada veículo

  const shield = buildShield();
  shield.position.copy(seat);
  body.add(shield);

  const nameTag = makeNameTag(name, ch.kartColor, bot);
  nameTag.position.set(0, seat.y + 4.05, 0); // acima da ponta da camisinha (escudo)
  root.add(nameTag);

  const motion = { heading: 0, speed: 0, y: 0, yawRate: 0, accel: 0, climb: 0, index: -1, ready: false };
  root.rotation.order = "YXZ"; // vira (y) e depois empina na rampa (x)
  const splash = buildSplash();
  root.add(splash);
  return { root, body, wheels, frontWheels, boostFlame, smokeCloud, shield, nameTag, animate, motion, splash };
}
