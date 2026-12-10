/**
 * Cenário da "Praia de Água Doce" (Pará): o meme do Frantchelle. Areia branca, rio largo
 * (que ele jura que é praia), caras dormindo na rede entre as árvores, barracas de palha,
 * açaí, barco regional, canoas e a Ilha do Amor.
 */
import * as THREE from "three";
import type { Track } from "@plasoft/shared";
import { besideTrack, palm } from "./plasoftScenery";

type Pt = [number, number];

/** Linha da água: ao norte dela é rio. A pista entra na água só no trecho `water` da pista. */
const SHORE: Pt[] = [
  [-900, -52],
  [-150, -50],
  [0, -50],
  [40, -52],
  [90, -55],
  [150, -56],
  [200, -57],
  [240, -70],
  [320, -90],
  [900, -100],
];

export const SAND = "#ead9ad";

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

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
}

/** Placa com até duas linhas de texto (frente = +z, as duas faces mostram o texto). */
function sign(lines: string[], w: number, h: number, bg: string, fg: string) {
  const tex = textTexture(1024, Math.round((1024 * h) / w), (g) => {
    const H = g.canvas.height;
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, H);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((text, i) => {
      const rowH = i === 0 ? (lines.length > 1 ? H * 0.6 : H) : H * 0.4;
      const y0 = i === 0 ? 0 : H * 0.6;
      let size = rowH * 0.72;
      do g.font = `900 ${(size -= 3)}px Trebuchet MS, sans-serif`;
      while (g.measureText(text).width > 1024 * 0.92);
      g.fillText(text, 512, y0 + rowH / 2 + 3);
    });
  });
  const face = new THREE.MeshBasicMaterial({ map: tex });
  const edge = new THREE.MeshStandardMaterial({ color: bg });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.25), [edge, edge, edge, edge, face, face]);
}

function shoreZ(x: number) {
  for (let i = 0; i < SHORE.length - 1; i++) {
    const [ax, az] = SHORE[i];
    const [bx, bz] = SHORE[i + 1];
    if (x >= ax && x <= bx) return az + ((bz - az) * (x - ax)) / (bx - ax);
  }
  return SHORE[SHORE.length - 1][1];
}

// ------------------------------------------------------------------ rede com um cara dormindo

const SKINS = ["#f0c9a6", "#d9a47c", "#a86c45", "#7a4b2c"];
const HAMMOCK_COLORS = [
  ["#e63946", "#f1c453", "#2a9d8f"],
  ["#3a86ff", "#ffbe0b", "#fb5607"],
  ["#8338ec", "#ff006e", "#ffbe0b"],
  ["#06d6a0", "#ef476f", "#ffd166"],
];

/**
 * Rede armada entre dois pontos (eixo x local, de -L/2 a L/2, a `y` de altura) com um cara
 * deitado: barrigão para cima, mão atrás da cabeça, chapéu de palha na cara e um pé de fora.
 * O grupo `swing` balança em volta do eixo da rede.
 */
function hammockWithGuy(L: number, y: number, i: number) {
  const g = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = y;
  g.add(swing);

  const cols = HAMMOCK_COLORS[i % HAMMOCK_COLORS.length];
  const cloth = textTexture(128, 32, (c) => {
    for (let k = 0; k < 16; k++) {
      c.fillStyle = cols[k % 3];
      c.fillRect(k * 8, 0, 8, 32);
    }
  });
  // Pano: plano curvado em "U" (afunda no meio e fecha nas bordas)
  const sag = 1.1;
  const W = 1.3;
  const geo = new THREE.PlaneGeometry(L * 0.8, W, 16, 6).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k);
    const z = pos.getZ(k);
    const u = (2 * x) / (L * 0.8);
    const v = (2 * z) / W;
    pos.setY(k, -sag * (1 - u * u) + 0.5 * v * v * (1 - 0.6 * u * u));
  }
  geo.computeVertexNormals();
  const hammock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: cloth, side: THREE.DoubleSide, roughness: 0.9 }));
  swing.add(hammock);
  const rope = new THREE.MeshStandardMaterial({ color: "#d8c79a" });
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, L * 0.12, 4), rope);
    r.rotation.z = Math.PI / 2;
    r.position.set(s * L * 0.45, 0.25, 0);
    swing.add(r);
  }

  // O cara
  const skin = new THREE.MeshStandardMaterial({ color: SKINS[i % SKINS.length], roughness: 0.7 });
  const shorts = new THREE.MeshStandardMaterial({ color: ["#1d3557", "#e76f51", "#2a9d8f", "#6a4c93"][i % 4] });
  const guy = new THREE.Group();
  guy.position.y = -sag + 0.35;
  swing.add(guy);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), skin);
  belly.scale.set(1.15, 0.85, 0.95);
  belly.position.set(0, 0.25, 0);
  belly.name = "belly";
  guy.add(belly);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.5, 4, 10).rotateZ(Math.PI / 2), skin);
  chest.position.set(-0.75, 0.25, 0);
  guy.add(chest);
  const hip = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.3, 4, 10).rotateZ(Math.PI / 2), shorts);
  hip.position.set(0.6, 0.15, 0);
  guy.add(hip);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), skin);
  head.position.set(-1.45, 0.42, 0);
  guy.add(head);
  // Chapéu de palha tampando a cara
  const straw = new THREE.MeshStandardMaterial({ color: "#d9b45a", roughness: 0.9 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 14), straw);
  brim.position.set(-1.45, 0.78, 0);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.22, 12), straw);
  crown.position.set(-1.45, 0.9, 0);
  guy.add(brim, crown);
  // Braços atrás da cabeça
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.6, 4, 8), skin);
    arm.position.set(-1.3, 0.55, s * 0.45);
    arm.rotation.set(s * 0.9, 0, 1.2);
    guy.add(arm);
  }
  // Uma perna dentro e a outra pendurada para fora da rede
  const legIn = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.9, 4, 8).rotateZ(Math.PI / 2), skin);
  legIn.position.set(1.35, 0.2, -0.2);
  guy.add(legIn);
  const legOut = new THREE.Group();
  legOut.position.set(0.9, 0.2, 0.35);
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.9, 4, 8).translate(0, -0.55, 0), skin);
  legOut.add(shin);
  const flop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.42), new THREE.MeshStandardMaterial({ color: "#ffd166" }));
  flop.position.set(0, -1.15, 0.1);
  legOut.add(flop);
  legOut.rotation.x = 0.9;
  guy.add(legOut);
  // Zzz
  const zTex = textTexture(64, 64, (c) => {
    c.fillStyle = "#ffffff";
    c.font = "900 50px Trebuchet MS, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("Z", 32, 34);
  });
  const zs: THREE.Sprite[] = [];
  for (let k = 0; k < 3; k++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false }));
    g.add(sp);
    zs.push(sp);
  }
  g.userData = { swing, belly, legOut, zs, phase: i * 1.3, headX: -1.45, headY: y - sag + 1.2 };
  return shadowed(g);
}

function animateHammock(h: THREE.Group, t: number) {
  const { swing, belly, legOut, zs, phase, headX, headY } = h.userData as {
    swing: THREE.Group;
    belly: THREE.Mesh;
    legOut: THREE.Group;
    zs: THREE.Sprite[];
    phase: number;
    headX: number;
    headY: number;
  };
  swing.rotation.x = Math.sin(t * 1.4 + phase) * 0.22;
  // Respiração de quem está no quinto sono
  const breath = 1 + Math.sin(t * 1.6 + phase) * 0.05;
  belly.scale.set(1.15 * breath, 0.85 * breath, 0.95 * breath);
  legOut.rotation.x = 0.9 + Math.sin(t * 1.4 + phase - 0.6) * 0.25;
  zs.forEach((z, k) => {
    const f = (t * 0.35 + k / 3 + phase) % 1;
    z.position.set(headX + f * 0.8, headY + f * 2.2, Math.sin(f * 6) * 0.3);
    z.scale.setScalar(0.3 + f * 0.5);
    (z.material as THREE.SpriteMaterial).opacity = 1 - f;
  });
}

/** Duas árvores (tronco reto e copa redonda) com a rede armada entre elas. Frente = +z. */
function hammockSpot(i: number, rand: () => number) {
  const g = new THREE.Group();
  const L = 5.5;
  const trunk = new THREE.MeshStandardMaterial({ color: "#6b4a2e", flatShading: true });
  const leaf = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? "#2e7d32" : "#3d8b37", flatShading: true });
  for (const s of [-1, 1]) {
    const h = 6 + rand() * 3;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, h, 7), trunk);
    t.position.set(s * (L / 2), h / 2, 0);
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6 + rand(), 0), leaf);
    top.position.set(s * (L / 2), h + 1.2, 0);
    g.add(t, top);
  }
  const hm = hammockWithGuy(L, 2.7, i);
  g.add(hm);
  shadowed(g);
  return { group: g, hammock: hm };
}

// ------------------------------------------------------------------ praia

/** Guarda-sol de palha com mesinha e duas cadeiras. */
function strawUmbrella(rand: () => number) {
  const g = new THREE.Group();
  const straw = new THREE.MeshStandardMaterial({ color: "#c9a25a", roughness: 1, flatShading: true });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6), new THREE.MeshStandardMaterial({ color: "#7a5a36" }));
  pole.position.y = 1.6;
  const top = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.2, 10), straw);
  top.position.y = 3.4;
  g.add(pole, top);
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 12), new THREE.MeshStandardMaterial({ color: "#f2f2f2" }));
  table.position.y = 0.75;
  g.add(table);
  const chairMat = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? "#e63946" : "#ffbe0b" });
  for (const s of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.6), chairMat);
    seat.position.set(s * 1.1, 0.45, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.6), chairMat);
    back.position.set(s * 1.4, 0.8, 0);
    g.add(seat, back);
  }
  // Latinha em cima da mesa
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), new THREE.MeshStandardMaterial({ color: "#c1121f", metalness: 0.6 }));
  can.position.set(0.2, 0.89, 0);
  g.add(can);
  return shadowed(g);
}

/** Barraca de praia de madeira com teto de palha e letreiro. Frente = +z. */
function beachShack(name: string, color: string) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#a0703f", roughness: 0.9 });
  const straw = new THREE.MeshStandardMaterial({ color: "#caa45e", roughness: 1, flatShading: true });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7, 1.2, 1.2), wood);
  counter.position.set(0, 0.6, 2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(7, 3, 0.3), wood);
  back.position.set(0, 1.5, -1.5);
  g.add(counter, back);
  for (const [x, z] of [[-3.4, 2.4], [3.4, 2.4], [-3.4, -1.5], [3.4, -1.5]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 6), wood);
    post.position.set(x, 1.7, z);
    g.add(post);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6, 2.2, 4).rotateY(Math.PI / 4).scale(1.2, 1, 0.8), straw);
  roof.position.y = 4.4;
  g.add(roof);
  const s = sign([name], 6, 1.2, color, "#ffffff");
  s.position.set(0, 3.5, 2.5);
  g.add(s);
  return shadowed(g);
}

/** Barco regional de madeira (casco branco com faixa, cabine e toldo). Frente = +z. */
function riverBoat(stripe: string) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.6 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4, 1.6, 14), hullMat);
  hull.position.y = 0.4;
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2, 1.6, 3).rotateX(0).rotateY(Math.PI / 2), hullMat);
  bow.rotation.set(0, 0, 0);
  bow.scale.set(1, 1, 1.4);
  bow.position.set(0, 0.4, 7.9);
  const band = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.35, 14.05), new THREE.MeshStandardMaterial({ color: stripe }));
  band.position.y = 0.9;
  g.add(hull, bow, band);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 8), new THREE.MeshStandardMaterial({ color: "#ffffff" }));
  cabin.position.set(0, 2.3, -1);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 10), new THREE.MeshStandardMaterial({ color: stripe }));
  roof.position.set(0, 3.5, -0.5);
  g.add(cabin, roof);
  for (let k = 0; k < 4; k++)
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 1.2), new THREE.MeshStandardMaterial({ color: "#2b4c6f" }));
      win.position.set(s * 1.72, 2.5, -4 + k * 2);
      g.add(win);
    }
  return shadowed(g);
}

function canoe() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#7a4e2a", roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 4, 4, 10).rotateX(Math.PI / 2), wood);
  body.scale.set(1, 0.6, 1);
  body.position.y = 0.15;
  g.add(body);
  return shadowed(g);
}

// ------------------------------------------------------------------ montagem

export function buildPraiaScenery(track: Track, isClear: (x: number, z: number, r: number) => boolean) {
  const group = new THREE.Group();
  const rand = rng(1907);
  const L = track.length;

  // --- Rio: tudo ao norte da linha da água (com faixa de areia molhada na beira)
  const ripples = textTexture(256, 256, (c) => {
    c.fillStyle = "#3b7fa6";
    c.fillRect(0, 0, 256, 256);
    const r = rng(11);
    for (let k = 0; k < 120; k++) {
      const x = r() * 256;
      const y = r() * 256;
      c.strokeStyle = `rgba(225,245,255,${0.15 + r() * 0.3})`;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 9, y - 3, x + 20, y);
      c.stroke();
    }
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(60, 30);
  const river = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(SHORE[0][0], -SHORE[0][1]);
  for (const [x, z] of SHORE.slice(1)) shape.lineTo(x, -z);
  shape.lineTo(900, 1400);
  shape.lineTo(-900, 1400);
  shape.closePath();
  const waterGeo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  // UV pelo mundo (a textura repete igual em todo o rio)
  const wp = waterGeo.getAttribute("position");
  const uv = new Float32Array(wp.count * 2);
  for (let k = 0; k < wp.count; k++) {
    uv[k * 2] = (wp.getX(k) + 900) / 1800;
    uv[k * 2 + 1] = (wp.getZ(k) + 1400) / 1500;
  }
  waterGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const water = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({ map: ripples, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  );
  water.position.y = 0;
  water.receiveShadow = true;
  river.add(water);
  // Areia molhada na beira
  const wet: number[] = [];
  for (let k = 0; k < SHORE.length - 1; k++) {
    const [ax, az] = SHORE[k];
    const [bx, bz] = SHORE[k + 1];
    wet.push(ax, 0.005, az, bx, 0.005, bz, ax, 0.005, az + 5, ax, 0.005, az + 5, bx, 0.005, bz, bx, 0.005, bz + 5);
  }
  const wetGeo = new THREE.BufferGeometry();
  wetGeo.setAttribute("position", new THREE.Float32BufferAttribute(wet, 3));
  wetGeo.computeVertexNormals();
  river.add(new THREE.Mesh(wetGeo, new THREE.MeshStandardMaterial({ color: "#c9b27e", roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })));
  group.add(river);

  // --- Ilha do Amor: banco de areia no meio do rio, com coqueiros
  const island = new THREE.Group();
  const sandMat = new THREE.MeshStandardMaterial({ color: SAND, roughness: 1 });
  const isl = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), sandMat);
  isl.scale.set(120, 3, 40);
  isl.position.y = -1.5;
  island.add(isl);
  for (let k = 0; k < 10; k++) {
    const p = palm((rand() - 0.5) * 170, (rand() - 0.5) * 45);
    p.scale.setScalar(1.4 + rand() * 0.6);
    island.add(p);
  }
  const amor = sign(["ILHA DO AMOR ♥"], 26, 4, "#ff4d6d", "#ffffff");
  amor.position.set(0, 7, 30);
  const amorPosts = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 7, 6), new THREE.MeshStandardMaterial({ color: "#7a5a36" }));
    post.position.set(s * 11, 3.5, 30);
    amorPosts.add(post);
  }
  island.add(amor, amorPosts);
  island.position.set(-20, 0, -260);
  group.add(shadowed(island));

  // --- Barcos regionais e canoas no rio
  const boats: { obj: THREE.Object3D; phase: number }[] = [];
  for (const [x, z, rot, stripe] of [
    [-170, -120, 0.4, "#1d3557"],
    [60, -170, -1.2, "#e63946"],
    [260, -180, 2.2, "#2a9d8f"],
  ] as [number, number, number, string][]) {
    const b = riverBoat(stripe);
    b.position.set(x, 0, z);
    b.rotation.y = rot;
    group.add(b);
    boats.push({ obj: b, phase: x * 0.01 });
  }
  for (let k = 0; k < 6; k++) {
    const c = canoe();
    const x = -300 + rand() * 600;
    c.position.set(x, 0, shoreZ(x) - 10 - rand() * 60);
    if (Math.abs(c.position.z - shoreZ(x)) < 12 && !isClear(x, c.position.z, track.wallDist + 4)) continue;
    c.rotation.y = rand() * Math.PI;
    group.add(c);
    boats.push({ obj: c, phase: k });
  }

  // --- Título: "PRAIA DE ÁGUA DOCE" na reta, com a garantia do Frantchelle
  const title = new THREE.Group();
  const board = sign(["PRAIA DE ÁGUA DOCE", "SIM, É PRAIA. CONFIA. — FRANTCHELLE"], 26, 7, "#0077b6", "#ffe66d");
  board.position.y = 8;
  title.add(board);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 8, 8), new THREE.MeshStandardMaterial({ color: "#7a5a36" }));
    post.position.set(s * 11, 4, -0.3);
    title.add(post);
  }
  besideTrack(track, title, L * 0.03, 1, track.wallDist + 10, 0.35);
  group.add(shadowed(title));
  // Plaquinha zoeira na entrada do rio
  const warn = new THREE.Group();
  const w = sign(["ÁGUA DOCE, SEM SAL", "PODE BEBER (NÃO BEBA)"], 10, 3.2, "#ffffff", "#d62828");
  w.position.y = 3.6;
  warn.add(w);
  const wp2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3.6, 6), new THREE.MeshStandardMaterial({ color: "#777" }));
  wp2.position.y = 1.8;
  warn.add(wp2);
  besideTrack(track, warn, (track.water[0]?.from ?? 0) * track.step - 25, -1, track.wallDist + 3, 0.6);
  group.add(shadowed(warn));

  // --- Barracas na areia, entre a pista e a água (lado do rio da reta da largada)
  const shacks: [string, string, number][] = [
    ["BARRACA DO TAPAJÓS", "#e76f51", 0.08],
    ["AÇAÍ DO PARÁ", "#6a1b9a", 0.12],
  ];
  for (const [name, color, f] of shacks) {
    const s = beachShack(name, color);
    besideTrack(track, s, L * f, 1, track.wallDist + 4.5);
    // Só se couber na areia antes da água
    if (s.position.z > shoreZ(s.position.x) + 4) group.add(s);
  }
  for (let k = 0; k < 14; k++) {
    const u = strawUmbrella(rand);
    const x = -200 + rand() * 220;
    const z = shoreZ(x) + 6 + rand() * 6;
    if (!isClear(x, z, track.wallDist + 2)) continue;
    u.position.set(x, 0, z);
    group.add(u);
  }

  // --- Mata das redes: árvores com rede e um cara dormindo (o "S" do sul e a beira da reta)
  const hammocks: THREE.Group[] = [];
  let n = 0;
  for (let d = L * 0.62; d < L * 0.9; d += 26) {
    for (const side of [-1, 1] as const) {
      if (rand() < 0.3) continue;
      const spot = hammockSpot(n++, rand);
      besideTrack(track, spot.group, d + rand() * 8, side, track.wallDist + 2.5 + rand() * 2, 0.25);
      const { x, z } = spot.group.position;
      if (!isClear(x, z, track.wallDist + 2)) continue;
      group.add(spot.group);
      hammocks.push(spot.hammock);
    }
  }
  for (const f of [0.0, 0.035, 0.97]) {
    const spot = hammockSpot(n++, rand);
    besideTrack(track, spot.group, L * f, -1, track.wallDist + 6, 0.2);
    group.add(spot.group);
    hammocks.push(spot.hammock);
  }

  // --- Coqueiros na areia
  for (let k = 0; k < 70; k++) {
    const x = (rand() - 0.5) * 900;
    const z = shoreZ(x) + 4 + rand() * 40;
    if (!isClear(x, z, track.wallDist + 4)) continue;
    const p = palm(x, z);
    p.scale.setScalar(1.2 + rand() * 0.6);
    p.rotation.y = rand() * 6;
    group.add(p);
  }

  return {
    group,
    /** Chão de areia em vez de grama. */
    ground: SAND,
    /** Sem prédios em volta: é praia de rio no Pará. */
    skyline: false,
    update(time: number) {
      ripples.offset.set(time * 0.01, time * 0.004);
      for (const h of hammocks) animateHammock(h, time);
      for (const b of boats) {
        b.obj.position.y = Math.sin(time * 1.3 + b.phase) * 0.12;
        b.obj.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.03;
      }
    },
  };
}
