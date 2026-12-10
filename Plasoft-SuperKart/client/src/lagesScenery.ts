/**
 * Cenário da "Volta de Lages": Catedral Diocesana na reta da largada, Rio Caveiras cruzando a
 * pista (vau) e desaguando numa lagoa, Monumento ao Tropeiro, Festa Nacional do Pinhão,
 * faixa "Princesa da Serra" no viaduto, gado, araucárias e a torcida barriguda.
 */
import * as THREE from "three";
import { pointAt, type Track } from "@plasoft/shared";
import { araucaria } from "./jonasRamosScenery";
import { besideTrack } from "./plasoftScenery";

type Pt = [number, number];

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

/** Placa com texto centralizado (frente = +z). */
function sign(text: string, w: number, h: number, bg: string, fg: string, font = "900") {
  const tex = textTexture(1024, Math.round((1024 * h) / w), (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = g.canvas.height * 0.62;
    do g.font = `${font} ${(size -= 4)}px Trebuchet MS, sans-serif`;
    while (g.measureText(text).width > g.canvas.width * 0.92);
    g.fillText(text, 512, g.canvas.height / 2 + 4);
  });
  const face = new THREE.MeshBasicMaterial({ map: tex });
  const edge = new THREE.MeshStandardMaterial({ color: bg });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.25), [edge, edge, edge, edge, face, face]);
}

// ------------------------------------------------------------------ Catedral

/** Catedral Diocesana de Lages: pedra cinza, nave comprida e uma torre central com flecha. Frente = +z. */
function cathedral() {
  const g = new THREE.Group();
  const stoneTex = textTexture(128, 128, (c) => {
    c.fillStyle = "#8d8f93";
    c.fillRect(0, 0, 128, 128);
    const r = rng(9);
    for (let y = 0; y < 128; y += 16)
      for (let x = (y / 16) % 2 ? -16 : 0; x < 128; x += 32) {
        const v = 120 + Math.floor(r() * 30);
        c.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
        c.fillRect(x + 1, y + 1, 30, 14);
      }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping;
  const stone = (rx: number, ry: number) => {
    const t = stoneTex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  };
  const roof = new THREE.MeshStandardMaterial({ color: "#4d555e", roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: "#2b3d66", emissive: "#1b2a55", emissiveIntensity: 0.35, roughness: 0.2 });

  // Nave com telhado de duas águas
  const nave = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 44), stone(4, 3));
  nave.position.set(0, 8, -22);
  g.add(nave);
  const roofGeo = new THREE.CylinderGeometry(0.01, 12.5, 9, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 3.6);
  const naveRoof = new THREE.Mesh(roofGeo, roof);
  naveRoof.position.set(0, 20.5, -22);
  g.add(naveRoof);
  // Janelas ogivais nas laterais
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 2), glass);
      win.position.set(s * 10.05, 8, -6 - i * 6.5);
      g.add(win);
      const arch = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.6, 4).rotateY(Math.PI / 4).scale(0.2, 1, 1), glass);
      arch.position.set(s * 10.05, 11.8, -6 - i * 6.5);
      g.add(arch);
    }

  // Fachada com torre central
  const front = new THREE.Mesh(new THREE.BoxGeometry(22, 20, 3), stone(4, 4));
  front.position.set(0, 10, 0.5);
  g.add(front);
  const gable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 13, 7, 3).rotateZ(0).scale(1, 1, 0.25), stone(3, 1));
  gable.rotation.y = Math.PI / 2;
  gable.position.set(0, 22, 0.5);
  g.add(gable);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 38, 8), stone(2, 8));
  tower.position.set(0, 19, 3);
  g.add(tower);
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2, 8.6), stone(2, 1));
  belfry.position.set(0, 38, 3);
  g.add(belfry);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 22, 4).rotateY(Math.PI / 4), roof);
  spire.position.set(0, 50, 3);
  g.add(spire);
  const cross = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: "#d9c27a", metalness: 0.8, roughness: 0.3 });
  cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.35, 3, 0.35), gold));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.35), gold);
  bar.position.y = 0.6;
  cross.add(bar);
  cross.position.set(0, 62.5, 3);
  g.add(cross);
  // Pináculos nos cantos da fachada
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.ConeGeometry(1.2, 8, 4).rotateY(Math.PI / 4), roof);
    p.position.set(s * 10.4, 24, 1);
    g.add(p);
    const col = new THREE.Mesh(new THREE.BoxGeometry(2, 22, 2), stone(1, 4));
    col.position.set(s * 10.4, 11, 1.4);
    g.add(col);
  }
  // Rosácea, relógio, portal e janelas da torre
  const rose = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), glass);
  rose.position.set(0, 23, 7.05);
  g.add(rose);
  const clock = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 24),
    new THREE.MeshStandardMaterial({
      map: textTexture(128, 128, (c) => {
        c.fillStyle = "#f4f0e2";
        c.beginPath();
        c.arc(64, 64, 62, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#222";
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(64, 64);
        c.lineTo(64, 22);
        c.moveTo(64, 64);
        c.lineTo(94, 72);
        c.stroke();
      }),
    }),
  );
  clock.position.set(0, 31, 7.05);
  g.add(clock);
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.6, 6.5, 0.3), new THREE.MeshStandardMaterial({ color: "#4a2c1a", roughness: 0.8 }));
  door.position.set(0, 3.25, 7.05);
  g.add(door);
  const doorArch = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2, 4).rotateY(Math.PI / 4).scale(1, 1, 0.15), new THREE.MeshStandardMaterial({ color: "#4a2c1a" }));
  doorArch.position.set(0, 7.5, 7.05);
  g.add(doorArch);
  for (const y of [14, 18]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3, 0.2), glass);
    w.position.set(0, y, 7.05);
    g.add(w);
  }
  // Escadaria
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(14 - i * 2, 0.4, 3 - i * 0.6), stone(3, 0.3));
    step.position.set(0, 0.2 + i * 0.4, 8.6 - i * 0.6);
    g.add(step);
  }
  return shadowed(g);
}

// ------------------------------------------------------------------ Monumento ao Tropeiro

/** Tropeiro a cavalo, de chapéu e poncho, em cima de um pedestal de pedra. Frente = +z. */
function tropeiroMonument() {
  const g = new THREE.Group();
  const bronze = new THREE.MeshStandardMaterial({ color: "#6e4b2a", metalness: 0.75, roughness: 0.35 });
  const granite = new THREE.MeshStandardMaterial({ color: "#a8a39a", roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 1, 11), granite);
  base.position.y = 0.5;
  const ped = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 8), granite);
  ped.position.y = 3.5;
  g.add(base, ped);
  const plaque = sign("MONUMENTO AO TROPEIRO", 5, 0.9, "#3b3a36", "#e8d9a8");
  plaque.position.set(0, 3.6, 4.05);
  g.add(plaque);

  const horse = new THREE.Group();
  horse.position.y = 6;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 3, 6, 10).rotateX(Math.PI / 2), bronze);
  body.position.y = 3;
  horse.add(body);
  for (const [x, z] of [[-0.6, 1.4], [0.6, 1.4], [-0.6, -1.4], [0.6, -1.4]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 2.6, 6), bronze);
    leg.position.set(x, 1.3, z);
    horse.add(leg);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 2.4, 8), bronze);
  neck.position.set(0, 4.4, 2.3);
  neck.rotation.x = 0.6;
  horse.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 1.9), bronze);
  head.position.set(0, 5.3, 3.4);
  head.rotation.x = 0.35;
  horse.add(head);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.2, 6), bronze);
  tail.position.set(0, 2.6, -2.8);
  tail.rotation.x = -0.4;
  horse.add(tail);
  // Tropeiro
  const rider = new THREE.Group();
  rider.position.set(0, 4.2, -0.2);
  const poncho = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.2, 8), bronze);
  poncho.position.y = 1.1;
  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bronze);
  riderHead.position.y = 2.5;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 14), bronze);
  brim.position.y = 2.8;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.5, 10), bronze);
  crown.position.y = 3.05;
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 6), bronze);
    leg.position.set(s * 1.1, -0.2, 0.2);
    leg.rotation.z = s * 0.3;
    rider.add(leg);
  }
  rider.add(poncho, riderHead, brim, crown);
  horse.add(rider);
  g.add(horse);
  return shadowed(g);
}

// ------------------------------------------------------------------ Festa do Pinhão

function pinhao(len: number, shell: THREE.Material, tip: THREE.Material) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), shell);
  body.scale.set(len * 0.28, len * 0.5, len * 0.28);
  body.position.y = len * 0.5;
  const point = new THREE.Mesh(new THREE.ConeGeometry(len * 0.17, len * 0.32, 12), tip);
  point.position.y = len * 1.06;
  g.add(body, point);
  return g;
}

/** Pórtico, pinhão gigante, barracas listradas e fogueira do pinhão quente. Frente = +z. */
function pinhaoFestival() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#7b4a26", roughness: 0.9 });
  const shell = new THREE.MeshStandardMaterial({ color: "#7a3b1d", roughness: 0.55 });
  const tip = new THREE.MeshStandardMaterial({ color: "#c79a5c", roughness: 0.6 });
  // Pórtico
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 1.4), wood);
    post.position.set(s * 11, 5, 12);
    g.add(post);
    const top = pinhao(3, shell, tip);
    top.position.set(s * 11, 10, 12);
    g.add(top);
  }
  const banner = sign("FESTA NACIONAL DO PINHÃO", 21, 2.6, "#b5121b", "#ffe07a");
  banner.position.set(0, 9.2, 12);
  g.add(banner);
  // Pinhão gigante no meio da festa
  const giant = pinhao(9, shell, tip);
  giant.position.set(0, 0, -2);
  giant.rotation.z = 0.12;
  g.add(giant);
  // Barracas
  const stripes = textTexture(64, 64, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#f3efe3" : "#c1121f";
      c.fillRect(i * 8, 0, 8, 64);
    }
  });
  const tentMat = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 });
  for (const [x, z] of [[-14, -6], [14, -6], [-16, 4], [16, 4], [-8, -14], [8, -14]] as Pt[]) {
    const tent = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 5), new THREE.MeshStandardMaterial({ color: "#f3efe3" }));
    base.position.y = 1.3;
    const top = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.6, 4).rotateY(Math.PI / 4), tentMat);
    top.position.y = 3.9;
    tent.add(base, top);
    tent.position.set(x, 0, z);
    g.add(tent);
  }
  // Fogueira com panela de pinhão
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 7), new THREE.MeshBasicMaterial({ color: "#ff8a1a" }));
  fire.position.set(6, 0.9, 5);
  fire.name = "fire";
  g.add(fire);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 1, 12), new THREE.MeshStandardMaterial({ color: "#2b2b2b", metalness: 0.6 }));
  pot.position.set(6, 2.1, 5);
  g.add(pot);
  return shadowed(g);
}

// ------------------------------------------------------------------ torcida barriguda

const SKINS = ["#f0c9a6", "#d9a47c", "#a86c45", "#7a4b2c"];

/**
 * Líder de torcida barrigudo: cropped vermelho e branco, saia de pregas, barrigão de fora e
 * pompons. `jump`, `arms` e `belly` são animados no update. Frente = +z.
 */
function cheerleader(i: number) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: SKINS[i % SKINS.length], roughness: 0.7 });
  const top = new THREE.MeshStandardMaterial({ color: i % 2 ? "#c1121f" : "#f5f5f5", roughness: 0.6 });
  const skirt = new THREE.MeshStandardMaterial({ color: i % 2 ? "#f5f5f5" : "#c1121f", roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: ["#2a1a10", "#5a3a1c", "#d9b15a", "#111"][i % 4], roughness: 0.9 });
  const pom = new THREE.MeshStandardMaterial({ color: i % 2 ? "#ffd400" : "#c1121f", roughness: 0.9, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: "#1a1a1a" });

  const bodyG = new THREE.Group();
  g.add(bodyG);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 1.4, 8), skin);
    leg.position.set(s * 0.32, 0.7, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.55), new THREE.MeshStandardMaterial({ color: "#fff" }));
    shoe.position.set(s * 0.32, 0.1, 0.1);
    bodyG.add(leg, shoe);
  }
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 0.6, 12, 1, true), skirt);
  sk.position.y = 1.55;
  (sk.material as THREE.Material).side = THREE.DoubleSide;
  bodyG.add(sk);
  // Barrigão de fora (a piada), com umbigo
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), skin);
  belly.position.set(0, 2.2, 0.15);
  belly.scale.set(1, 0.95, 1.05);
  belly.name = "belly";
  bodyG.add(belly);
  const navel = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), dark);
  navel.position.set(0, -0.05, 0.86);
  belly.add(navel);
  // Cropped só no peito
  const crop = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.55, 14), top);
  crop.position.y = 2.95;
  bodyG.add(crop);
  const letter = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.45),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: textTexture(64, 48, (c) => {
        c.fillStyle = i % 2 ? "#fff" : "#c1121f";
        c.font = "900 40px Trebuchet MS, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("LAGES"[i % 5], 32, 26);
      }),
    }),
  );
  letter.position.set(0, 2.95, 0.81);
  bodyG.add(letter);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.3, 8), skin);
  neck.position.y = 3.3;
  bodyG.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), skin);
  head.position.y = 3.8;
  bodyG.add(head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), dark);
    eye.position.set(s * 0.17, 3.9, 0.45);
    bodyG.add(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 12, Math.PI), dark);
  smile.position.set(0, 3.68, 0.46);
  smile.rotation.z = Math.PI;
  bodyG.add(smile);
  if (i % 3 !== 2) {
    // Bigodão
    const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.32, 4, 8).rotateZ(Math.PI / 2), hairMat);
    stache.position.set(0, 3.76, 0.48);
    bodyG.add(stache);
  }
  // Rabo de cavalo ou cabelo curto
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hairMat);
  hair.position.y = 3.85;
  bodyG.add(hair);
  if (i % 2 === 0) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.8, 8), hairMat);
    tail.position.set(0, 3.9, -0.55);
    tail.rotation.x = -2.4;
    bodyG.add(tail);
  }
  // Braços com pompons (giram no ombro)
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.8, 3.0, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 1.2, 8).translate(0, 0.6, 0), skin);
    shoulder.add(arm);
    const pp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), pom);
    pp.position.y = 1.35;
    shoulder.add(pp);
    shoulder.userData.side = s;
    bodyG.add(shoulder);
    arms.push(shoulder);
  }
  g.userData = { bodyG, belly, arms, phase: i * 0.7 };
  return shadowed(g);
}

/** Palquinho com a torcida e uma faixa. Frente = +z. */
function cheerSquad(count: number, banner: string) {
  const g = new THREE.Group();
  const stage = new THREE.Mesh(new THREE.BoxGeometry(count * 2.4 + 2, 1, 4.5), new THREE.MeshStandardMaterial({ color: "#7a1018", roughness: 0.8 }));
  stage.position.y = 0.5;
  g.add(shadowed(stage));
  const squad: THREE.Group[] = [];
  for (let i = 0; i < count; i++) {
    const c = cheerleader(i);
    c.position.set((i - (count - 1) / 2) * 2.4, 1, 0.3);
    g.add(c);
    squad.push(c);
  }
  const b = sign(banner, count * 2.4, 1.6, "#ffffff", "#c1121f");
  b.position.set(0, 6.2, -1.6);
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6.5, 6), new THREE.MeshStandardMaterial({ color: "#999" }));
    pole.position.set(s * count * 1.2, 3.25, -1.6);
    g.add(pole);
  }
  g.add(b);
  return { group: g, squad };
}

function animateSquad(squad: THREE.Group[], t: number) {
  for (const c of squad) {
    const { bodyG, belly, arms, phase } = c.userData as { bodyG: THREE.Group; belly: THREE.Mesh; arms: THREE.Group[]; phase: number };
    const beat = t * 5 + phase;
    const hop = Math.max(0, Math.sin(beat));
    bodyG.position.y = hop * 0.7;
    // A barriga chega atrasada no pulo e balança
    const jiggle = Math.sin(beat - 1.2) * 0.09;
    belly.scale.set(1 + jiggle * 0.6, 0.95 - jiggle, 1.05 + jiggle * 0.4);
    for (const a of arms) {
      const s = a.userData.side as number;
      a.rotation.z = s * (-0.4 - 1.9 * (0.5 + 0.5 * Math.sin(beat * 2 + s)));
      a.rotation.x = Math.sin(beat + s) * 0.3;
    }
  }
}

// ------------------------------------------------------------------ gado

function cow(rand: () => number) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#f3f0ea", roughness: 0.9 });
  const spots = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? "#2a2522" : "#7a4a2a", roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 2.6), white);
  body.position.y = 1.5;
  g.add(body);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.6, 0.7), spots);
    s.position.set(0, 1.6 + (rand() - 0.5) * 0.4, -0.9 + i * 0.9);
    g.add(s);
  }
  for (const [x, z] of [[-0.5, 1], [0.5, 1], [-0.5, -1], [0.5, -1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.9, 0.25), white);
    leg.position.set(x, 0.45, z);
    g.add(leg);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.9), spots);
  head.position.set(0, 1.6, 1.6);
  head.rotation.x = 0.5; // pastando
  g.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.3), new THREE.MeshStandardMaterial({ color: "#e8a8a0" }));
  snout.position.set(0, 1.35, 2.05);
  g.add(snout);
  return shadowed(g);
}

// ------------------------------------------------------------------ montagem

export function buildLagesScenery(track: Track, isClear: (x: number, z: number, r: number) => boolean) {
  const group = new THREE.Group();
  const rand = rng(2526);
  const L = track.length;

  // --- Rio Caveiras: vem do leste, cruza a pista no vau e deságua na lagoa dentro do 8
  const fordRange = track.water[0];
  const ford = fordRange && { d: ((fordRange.from + fordRange.to) / 2) * track.step, half: ((fordRange.to - fordRange.from) / 2) * track.step };
  const riverArea = new THREE.Group();
  let ripples: THREE.CanvasTexture | null = null;
  if (ford) {
    const fp = pointAt(track, ford.d);
    const t = track.tangents[fp.index];
    // Neste trecho a direita de quem corre aponta para dentro do 8: "para fora" é a esquerda
    const right: Pt = [t.z, -t.x];
    ripples = textTexture(256, 256, (c) => {
      c.fillStyle = "#3f86b5";
      c.fillRect(0, 0, 256, 256);
      const r = rng(3);
      for (let i = 0; i < 80; i++) {
        const x = r() * 256;
        const y = r() * 256;
        c.strokeStyle = `rgba(220,240,255,${0.2 + r() * 0.35})`;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 10, y - 3, x + 22, y);
        c.stroke();
      }
    });
    ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
    ripples.repeat.set(1, 12);
    const waterMat = new THREE.MeshStandardMaterial({ map: ripples, roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const bankMat = new THREE.MeshStandardMaterial({ color: "#8a7a5a", roughness: 1 });
    // Eixo do rio: para fora (direita) até sumir no horizonte, para dentro até a lagoa
    const out: Pt[] = [];
    // Sai reto da pista (não encosta no resto do "S") e só depois serpenteia
    for (let s = 420; s >= 0; s -= 20) {
      const wiggle = Math.sin(s / 60) * 14 * Math.max(0, Math.min(1, (s - 70) / 80));
      out.push([fp.x + right[0] * s + wiggle * right[1], fp.z + right[1] * s - wiggle * right[0]]);
    }
    const lakeC: Pt = [fp.x - right[0] * 72, fp.z - right[1] * 72 + 8];
    const inner: Pt[] = [
      [fp.x - right[0] * 25, fp.z - right[1] * 25],
      [fp.x - right[0] * 45, fp.z - right[1] * 45 + 3],
      lakeC,
    ];
    const axis = [...out, ...inner];
    const strip = (half: number, y: number, mat: THREE.Material) => {
      const pos: number[] = [];
      for (let i = 0; i < axis.length - 1; i++) {
        const [ax, az] = axis[i];
        const [bx, bz] = axis[i + 1];
        const dl = Math.hypot(bx - ax, bz - az) || 1;
        const nx = -(bz - az) / dl;
        const nz = (bx - ax) / dl;
        pos.push(ax + nx * half, y, az + nz * half, bx + nx * half, y, bz + nz * half, ax - nx * half, y, az - nz * half);
        pos.push(ax - nx * half, y, az - nz * half, bx + nx * half, y, bz + nz * half, bx - nx * half, y, bz - nz * half);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      // UV simples: a textura corre ao longo do rio
      const uv: number[] = [];
      for (let i = 0; i < pos.length / 18; i++) uv.push(0, i, 0, i + 1, 1, i, 1, i, 0, i + 1, 1, i + 1);
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      (m.material as THREE.Material).side = THREE.DoubleSide;
      m.receiveShadow = true;
      return m;
    };
    riverArea.add(strip(ford.half + 3, 0.0, bankMat), strip(ford.half, 0.01, waterMat));
    const lake = new THREE.Mesh(new THREE.CircleGeometry(26, 32).rotateX(-Math.PI / 2), waterMat);
    lake.position.set(lakeC[0], 0.01, lakeC[1]);
    const lakeBank = new THREE.Mesh(new THREE.CircleGeometry(29, 32).rotateX(-Math.PI / 2), bankMat);
    lakeBank.position.set(lakeC[0], 0.0, lakeC[1]);
    riverArea.add(lake, lakeBank);
    // Juncos na beira da lagoa
    const reedMat = new THREE.MeshStandardMaterial({ color: "#5d7a32" });
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const r = 25 + rand() * 3;
      const reed = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.6 + rand(), 4), reedMat);
      reed.position.set(lakeC[0] + Math.cos(a) * r, 0.8, lakeC[1] + Math.sin(a) * r);
      riverArea.add(reed);
    }
    group.add(riverArea);
    // Placa do vau, antes da água
    const vau = sign("VAU DO RIO CAVEIRAS", 12, 2, "#1d4e89", "#ffffff");
    const vauPost = new THREE.Group();
    vau.position.y = 4;
    vauPost.add(vau);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4, 6), new THREE.MeshStandardMaterial({ color: "#777" }));
      post.position.set(s * 5, 2, 0);
      vauPost.add(post);
    }
    besideTrack(track, vauPost, ford.d - ford.half - 30, 1, track.wallDist + 4, 0.6);
    group.add(shadowed(vauPost));
  }

  // --- Catedral do lado de fora da reta da largada
  const cat = cathedral();
  besideTrack(track, cat, L * 0.035, 1, track.wallDist + 22);
  group.add(cat);

  // --- Torcida barriguda: na reta (lado de dentro) e na beira da diagonal que passa sob o viaduto
  const squads: THREE.Group[][] = [];
  const s1 = cheerSquad(5, "VAI, LAGES!");
  besideTrack(track, s1.group, L * 0.02, -1, track.wallDist + 4.5, 0.3);
  group.add(s1.group);
  squads.push(s1.squad);
  const s2 = cheerSquad(4, "PRINCESA DA SERRA ♥");
  besideTrack(track, s2.group, L * 0.235, 1, track.wallDist + 4.5, 0.4);
  group.add(s2.group);
  squads.push(s2.squad);

  // --- Faixa no viaduto, para quem passa por baixo
  {
    let top = 0;
    track.heights.forEach((h, i) => (h > track.heights[top] ? (top = i) : null));
    // O meio do trecho mais alto (o cruzamento)
    const high = track.heights.map((h, i) => (h > track.heights[top] - 0.01 ? i : -1)).filter((i) => i >= 0);
    const mid = high[Math.floor(high.length / 2)];
    const h = track.heights[mid];
    for (const side of [-1, 1] as const) {
      const b = sign("LAGES • PRINCESA DA SERRA", 28, 2.2, "#0f3d7a", "#ffd23f");
      const p = pointAt(track, track.dist[mid], side * (track.wallDist + 0.2));
      b.position.set(p.x, h - 0.05, p.z);
      b.rotation.y = p.heading + Math.PI / 2;
      group.add(b);
    }
  }

  // --- Monumento ao Tropeiro dentro da volta oeste e Festa do Pinhão no sul, entre as voltas
  const monument = tropeiroMonument();
  monument.position.set(-170, 0, -20);
  monument.rotation.y = -Math.PI / 2; // olhando para a reta da largada (oeste)
  if (isClear(-170, -20, track.wallDist + 10)) group.add(monument);
  const fest = pinhaoFestival();
  fest.position.set(0, 0, 135);
  fest.rotation.y = Math.PI; // pórtico virado para o cruzamento
  if (isClear(0, 135, track.wallDist + 18)) group.add(fest);
  const fire = fest.getObjectByName("fire")!;

  // --- Outdoor do turismo rural
  const board = new THREE.Group();
  const face = sign("LAGES • BERÇO DO TURISMO RURAL", 18, 4, "#2f6b2a", "#ffffff");
  face.position.y = 6;
  board.add(face);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), new THREE.MeshStandardMaterial({ color: "#5a4632" }));
    post.position.set(s * 7, 3, -0.3);
    board.add(post);
  }
  besideTrack(track, board, L * 0.42, 1, track.wallDist + 8, 0.5);
  group.add(shadowed(board));

  // --- Gado pastando nos campos
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 900;
    const z = (rand() - 0.5) * 700;
    if (!isClear(x, z, track.wallDist + 12)) continue;
    if (Math.hypot(x + 170, z + 20) < 20 || Math.hypot(x, z - 135) < 30) continue;
    const c = cow(rand);
    c.position.set(x, 0, z);
    c.rotation.y = rand() * Math.PI * 2;
    group.add(c);
  }

  // --- Araucárias (bastante: é a serra)
  const leaf = new THREE.MeshStandardMaterial({ color: "#2f5a2a", flatShading: true, side: THREE.DoubleSide });
  const trunk = new THREE.MeshStandardMaterial({ color: "#6b4a30", flatShading: true });
  for (let i = 0; i < 140; i++) {
    const x = (rand() - 0.5) * 1000;
    const z = (rand() - 0.5) * 800;
    if (!isClear(x, z, track.wallDist + 8)) continue;
    if (Math.hypot(x + 170, z + 20) < 16 || Math.hypot(x, z - 135) < 30) continue;
    const a = araucaria(leaf, trunk, 12 + rand() * 10);
    a.position.set(x, 0, z);
    group.add(a);
  }

  return {
    group,
    update(time: number) {
      for (const s of squads) animateSquad(s, time);
      if (ripples) ripples.offset.y = -time * 0.25;
      fire.scale.set(1 + Math.sin(time * 13) * 0.12, 1 + Math.sin(time * 17) * 0.2, 1 + Math.cos(time * 11) * 0.12);
    },
  };
}
