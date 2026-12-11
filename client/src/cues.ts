/**
 * Tacos temáticos: cada jogador tem o seu, combinando com o meme dele.
 * Todos têm o mesmo comprimento e a ponta no mesmo lugar (a física é igual para todos).
 *
 * Coordenadas do taco: a ponta fica em x = 0 e o cabo vai até x = -CUE_LENGTH.
 */
import * as THREE from "three";
import { getCharacter } from "@plasoft/shared";

export const CUE_LENGTH = 1.45;

type Mat = THREE.Material;

function std(color: string, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...opts });
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rx = 1, ry = 1) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

/**
 * Texto escrito AO LONGO do taco (não em volta dele), repetido dos dois lados.
 * O cilindro mapeia v no comprimento, então o texto é desenhado de lado no canvas.
 */
function lengthTex(text: string, bg: string, fg: string, italic = false) {
  return canvasTex(
    128,
    1024,
    (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 1024);
      g.save();
      g.translate(64, 512);
      g.rotate(Math.PI / 2);
      g.fillStyle = fg;
      g.font = `${italic ? "italic " : ""}bold 92px 'Trebuchet MS', sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, 0, 4, 980);
      g.restore();
    },
    2,
    1,
  );
}

/** Montador de pedaços ao longo do eixo x (da ponta para o cabo). */
class Builder {
  root = new THREE.Group();
  x = 0;

  /** Cilindro cônico de comprimento `len`: raio `r0` do lado da ponta, `r1` do lado do cabo. */
  seg(len: number, r0: number, r1: number, mat: Mat, radial = 16) {
    const geo = new THREE.CylinderGeometry(r0, r1, len, radial);
    geo.rotateZ(Math.PI / 2); // topo do cilindro (r0) aponta para +x
    const m = new THREE.Mesh(geo, mat);
    m.position.x = this.x - len / 2;
    this.root.add(m);
    this.x -= len;
    return m;
  }

  /** Objeto solto, posicionado em x a partir da ponta. */
  add(o: THREE.Object3D, x: number, y = 0, z = 0) {
    o.position.set(x, y, z);
    this.root.add(o);
    return o;
  }

  done() {
    this.root.traverse((o) => (o.castShadow = true));
    return this.root;
  }
}

/** Couro azul na ponta (todo taco tem, para o contato parecer de verdade). */
function tip(b: Builder, r = 0.0063) {
  b.seg(0.008, r - 0.0002, r, std("#3a78c9", { roughness: 0.9 }));
}

// ------------------------------------------------------------------ padrão

function classicCue(color: string, accent: string) {
  const b = new Builder();
  tip(b);
  b.seg(0.022, 0.0064, 0.0066, std("#f4f1e8", { roughness: 0.4 }));
  b.seg(0.68, 0.0066, 0.0105, std("#e6c896", { roughness: 0.35 }));
  b.seg(0.012, 0.0105, 0.0108, std(accent, { metalness: 0.8, roughness: 0.3 }));
  b.seg(0.32, 0.0108, 0.0135, std(color, { roughness: 0.4 }));
  b.seg(0.3, 0.0135, 0.0148, std("#111", { roughness: 0.9 }));
  b.seg(0.1, 0.0148, 0.015, std(color, { roughness: 0.4 }));
  return b.done();
}

// ------------------------------------------------------------------ José: espiga de milho

function cornCue() {
  const b = new Builder();
  const kernels = canvasTex(
    64,
    64,
    (g) => {
      g.fillStyle = "#c99a1a";
      g.fillRect(0, 0, 64, 64);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const off = row % 2 ? 8 : 0;
          const l = 52 + Math.random() * 10;
          g.fillStyle = `hsl(${46 + Math.random() * 6}, 90%, ${l}%)`;
          g.beginPath();
          g.roundRect(col * 16 + off + 1.5, row * 16 + 1.5, 13, 13, 5);
          g.fill();
          g.fillStyle = "rgba(255,255,255,0.45)";
          g.fillRect(col * 16 + off + 4, row * 16 + 4, 4, 3);
        }
      }
    },
    10,
    60,
  );
  const corn = std("#ffffff", { map: kernels, roughness: 0.45 });
  tip(b, 0.0068);
  // A espiga engrossa até o cabo
  b.seg(0.45, 0.0068, 0.011, corn, 14);
  b.seg(0.5, 0.011, 0.017, corn, 14);
  b.seg(0.3, 0.017, 0.02, corn, 14);
  // Palha verde abrindo no cabo
  const husk = std("#5d9b37", { roughness: 0.8, side: THREE.DoubleSide });
  const huskDark = std("#3f7a26", { roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.42, 3, 1, true), i % 2 ? husk : huskDark);
    leaf.scale.set(1, 1, 0.35);
    const a = (i / 7) * Math.PI * 2;
    leaf.rotation.set(a, 0, Math.PI / 2 - 0.22);
    leaf.position.set(-CUE_LENGTH + 0.28, Math.sin(a) * 0.016, Math.cos(a) * 0.016);
    b.root.add(leaf);
  }
  // Talo no fim
  b.x = -CUE_LENGTH + 0.2;
  b.seg(0.2, 0.012, 0.009, std("#7a8f3a", { roughness: 0.9 }));
  return b.done();
}

// ------------------------------------------------------------------ Gabriel: taco do Verdão (palmeirense)

function palmeirasCue() {
  const b = new Builder();
  const green = std("#006437", { roughness: 0.35 });
  const white = std("#f7f7f2", { roughness: 0.35 });
  tip(b);
  b.seg(0.022, 0.0064, 0.0066, white);
  b.seg(0.06, 0.0066, 0.0071, std("#e6c896", { roughness: 0.35 }));
  // "PALMEIRAS" escrito na ponta
  b.seg(0.012, 0.0071, 0.0072, white);
  b.seg(0.3, 0.0072, 0.0086, std("#ffffff", { map: lengthTex("PALMEIRAS", "#006437", "#ffffff"), roughness: 0.35 }), 20);
  b.seg(0.012, 0.0086, 0.0087, white);
  b.seg(0.24, 0.0087, 0.0102, std("#e6c896", { roughness: 0.35 }));
  // Listras verde e branco
  for (let i = 0; i < 6; i++) b.seg(0.04, 0.0102 + i * 0.0002, 0.0104 + i * 0.0002, i % 2 ? white : green);
  // Faixa "VERDÃO"
  b.seg(0.2, 0.0116, 0.0126, std("#ffffff", { map: lengthTex("VERDÃO", "#006437", "#ffffff"), roughness: 0.4 }), 20);
  b.seg(0.012, 0.0126, 0.0128, white);
  b.seg(0.3, 0.0128, 0.0145, green);
  b.seg(0.012, 0.0145, 0.0147, white);
  b.seg(0.04, 0.0147, 0.015, green);
  // Porquinho mascote no cabo
  const pig = new THREE.Group();
  const pink = std("#f4a7b9", { roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), pink);
  pig.add(body);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.012, 14), std("#ee8fa5"));
  snout.rotation.z = Math.PI / 2;
  snout.position.x = -0.034;
  pig.add(snout);
  for (const sz of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 6, 4), std("#7a3344"));
    nostril.position.set(-0.041, 0, sz * 0.005);
    pig.add(nostril);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 6), std("#111"));
    eye.position.set(-0.027, 0.013, sz * 0.012);
    pig.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.018, 6), pink);
    ear.position.set(-0.01, 0.031, sz * 0.015);
    ear.rotation.set(sz * 0.3, 0, 0.4);
    pig.add(ear);
  }
  // Camisa verde do porquinho
  const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.022, 16, 1, true), std("#006437", { side: THREE.DoubleSide }));
  shirt.rotation.z = Math.PI / 2;
  shirt.position.x = 0.014;
  pig.add(shirt);
  pig.position.x = -CUE_LENGTH - 0.028;
  b.root.add(pig);
  return b.done();
}

// ------------------------------------------------------------------ Tio Cleiton: macarrão de piscina

function noodleCue(color: string) {
  const b = new Builder();
  tip(b, 0.0095);
  const foam = std(color, { roughness: 0.95 });
  b.seg(1.25, 0.0095, 0.019, foam, 9); // 9 lados: macarrão de espuma é estriado
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), std("#222", { roughness: 1 }));
  hole.rotation.y = -Math.PI / 2;
  b.add(hole, b.x - 0.0005);
  // Boia de pato no cabo (o jet ski não cabia)
  const duck = new THREE.Group();
  const yellow = std("#ffd23f", { roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.024, 12, 24), yellow);
  ring.rotation.y = Math.PI / 2;
  duck.add(ring);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), yellow);
  head.position.set(0, 0.068, 0);
  duck.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 8), std("#f26a0a"));
  beak.rotation.z = Math.PI / 2;
  beak.position.set(0.03, 0.066, 0);
  duck.add(beak);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), std("#111"));
    eye.position.set(0.022, 0.078, s * 0.014);
    duck.add(eye);
  }
  b.add(duck, -1.14);
  return b.done();
}

// ------------------------------------------------------------------ Zela: espeto de X-Zela

function burgerCue() {
  const b = new Builder();
  // Ponta de ketchup
  b.seg(0.012, 0.006, 0.0066, std("#c8102e", { roughness: 0.25 }));
  // Batata frita comprida (seção quadrada)
  const fry = std("#f2c14e", { roughness: 0.6 });
  const fryDark = std("#d9982b", { roughness: 0.6 });
  b.seg(0.6, 0.0075, 0.011, fry, 4);
  b.seg(0.012, 0.011, 0.0112, fryDark, 4);
  // Palito de churrasco segurando os hambúrgueres
  const stick = std("#d9b98a", { roughness: 0.8 });
  b.seg(0.83, 0.005, 0.005, stick, 8);
  const burger = (x: number, s: number) => {
    const g = new THREE.Group();
    const layer = (h: number, r: number, mat: Mat, y: number, sphere = false) => {
      const geo = sphere ? new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.CylinderGeometry(r, r, h, 18);
      const m = new THREE.Mesh(geo, mat);
      if (sphere) m.scale.y = h / r;
      m.position.y = y;
      g.add(m);
    };
    layer(0.012, 0.042, std("#d58f3e"), -0.022);
    layer(0.016, 0.044, std("#5a2d17", { roughness: 0.9 }), -0.008);
    layer(0.004, 0.047, std("#ffcc33"), 0.002);
    layer(0.006, 0.046, std("#4caf50", { roughness: 0.8 }), 0.007);
    layer(0.024, 0.043, std("#d58f3e"), 0.01, true);
    // Gergelim
    for (let i = 0; i < 8; i++) {
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.003, 5, 4), std("#fff6dd"));
      const a = i * 2.4;
      seed.position.set(Math.cos(a) * 0.022, 0.03, Math.sin(a) * 0.022);
      g.add(seed);
    }
    g.rotation.z = Math.PI / 2; // o palito atravessa o meio do hambúrguer
    g.scale.setScalar(s);
    b.add(g, x);
  };
  burger(-0.8, 0.75);
  burger(-1.02, 0.9);
  burger(-1.26, 1);
  // Bandeirinha X-ZELA no fim
  const flagTex = canvasTex(128, 64, (g) => {
    g.fillStyle = "#e82028";
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = "#fff";
    g.font = "bold 30px 'Trebuchet MS', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("X-ZELA", 64, 34);
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), std("#ffffff", { map: flagTex, side: THREE.DoubleSide }));
  b.add(flag, -CUE_LENGTH + 0.04, 0.03, 0);
  return b.done();
}

// ------------------------------------------------------------------ Frantchelle: galho com banana

function branchCue() {
  const b = new Builder();
  const bark = std("#6b4a2b", { roughness: 0.95 });
  const barkDark = std("#4e341d", { roughness: 0.95 });
  tip(b, 0.0066);
  // Galho meio torto: vários pedaços com espessuras diferentes
  const parts: [number, number, number][] = [
    [0.25, 0.0066, 0.0085],
    [0.22, 0.0085, 0.0095],
    [0.2, 0.0098, 0.012],
    [0.25, 0.012, 0.0135],
    [0.27, 0.0138, 0.016],
    [0.25, 0.016, 0.02],
  ];
  parts.forEach(([len, r0, r1], i) => {
    const m = b.seg(len, r0, r1, i % 2 ? barkDark : bark, 7);
    m.rotation.x = i * 0.7;
  });
  // Nós e galhinhos
  for (const [x, a] of [
    [-0.55, 0.6],
    [-0.9, -0.9],
    [-1.2, 2.2],
  ]) {
    const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.005, 0.1, 5), bark);
    twig.position.set(x, Math.cos(a) * 0.03, Math.sin(a) * 0.03);
    twig.rotation.set(a, 0, -0.9);
    b.root.add(twig);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), std(x < -1 ? "#2e7d32" : "#43a047", { roughness: 0.8 }));
    leaf.scale.set(1.6, 0.25, 0.8);
    leaf.position.set(x - 0.045, Math.cos(a) * 0.075, Math.sin(a) * 0.075);
    leaf.rotation.set(a, 0, 0.3);
    b.root.add(leaf);
  }
  // Cacho de banana pendurado no cabo
  const yellow = std("#f6d02f", { roughness: 0.55 });
  const brown = std("#5a3d1e");
  for (let i = 0; i < 4; i++) {
    const banana = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 14, Math.PI * 0.55), yellow);
    banana.position.set(-1.3 + i * 0.012, -0.03, -0.03 + i * 0.02);
    banana.rotation.set(0.2 * i, Math.PI / 2, Math.PI * 0.95);
    b.root.add(banana);
    const end = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), brown);
    end.position.set(-1.3 + i * 0.012, -0.028, -0.03 + i * 0.02 + 0.06);
    b.root.add(end);
  }
  return b.done();
}

// ------------------------------------------------------------------ Luiz Felipe: cigarrão

function cigaretteCue() {
  const b = new Builder();
  // Ponta acesa: brasa e cinza
  b.seg(0.006, 0.0062, 0.0064, std("#ff5a1f", { emissive: "#ff3d00", emissiveIntensity: 1.4, roughness: 0.6 }));
  b.seg(0.03, 0.0064, 0.0068, std("#8f8f8f", { roughness: 1 }));
  b.seg(0.012, 0.0068, 0.007, std("#3a3a3a", { roughness: 1 }));
  // Papel branco (engrossa pouco até o filtro)
  const paperTex = canvasTex(64, 64, (g) => {
    g.fillStyle = "#f6f4ee";
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = "rgba(0,0,0,0.06)";
    for (let y = 0; y < 64; y += 8) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(64, y);
      g.stroke();
    }
  });
  b.seg(1.0, 0.007, 0.0125, std("#ffffff", { map: paperTex, roughness: 0.85 }));
  // Marca escrita no papel
  b.seg(0.1, 0.0125, 0.0127, std("#ffffff", { map: lengthTex("Malandro", "#f6f4ee", "#b0102b", true), roughness: 0.85 }), 20);
  b.seg(0.006, 0.0127, 0.0128, std("#d4af37", { metalness: 0.8, roughness: 0.3 }));
  // Filtro laranja pintadinho
  const filterTex = canvasTex(64, 64, (g) => {
    g.fillStyle = "#d98a3a";
    g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${120 + Math.random() * 60},70,20,0.6)`;
      g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2);
    }
  });
  b.seg(CUE_LENGTH + b.x, 0.0128, 0.013, std("#ffffff", { map: filterTex, roughness: 0.9 }));
  // Fumacinha saindo da brasa
  const smokeMat = new THREE.MeshBasicMaterial({ color: "#dddddd", transparent: true, opacity: 0.35, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.01 + i * 0.006, 8, 6), smokeMat);
    puff.position.set(0.004 + i * 0.006, 0.014 + i * 0.022, Math.sin(i * 1.7) * 0.01);
    puff.name = "fumaca";
    b.root.add(puff);
  }
  return b.done();
}

// ------------------------------------------------------------------ Felipão: cano de escapamento batido

function wreckCue() {
  const b = new Builder();
  const rustTex = canvasTex(
    128,
    64,
    (g) => {
      g.fillStyle = "#7d8475";
      g.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(${130 + Math.random() * 60},${60 + Math.random() * 30},20,${0.3 + Math.random() * 0.5})`;
        g.beginPath();
        g.ellipse(Math.random() * 128, Math.random() * 64, 2 + Math.random() * 9, 1 + Math.random() * 4, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
    },
    1,
    4,
  );
  const metal = std("#ffffff", { map: rustTex, metalness: 0.6, roughness: 0.6 });
  const tape = std("#c4c7cc", { metalness: 0.5, roughness: 0.4 });
  tip(b);
  b.seg(0.3, 0.0063, 0.008, metal, 10);
  // Amassados: pedaços achatados
  const dent = b.seg(0.12, 0.008, 0.0095, metal, 10);
  dent.scale.set(1, 0.7, 1.2);
  b.seg(0.05, 0.0105, 0.0105, tape, 10);
  b.seg(0.3, 0.0095, 0.012, metal, 10);
  const dent2 = b.seg(0.1, 0.012, 0.013, metal, 10);
  dent2.scale.set(1, 1.25, 0.75);
  b.seg(0.06, 0.0142, 0.0142, tape, 10);
  // Fim entortado (bateu de novo)
  const bend = new THREE.Group();
  const endLen = CUE_LENGTH + b.x;
  const geo = new THREE.CylinderGeometry(0.013, 0.016, endLen, 10);
  geo.rotateZ(Math.PI / 2);
  geo.translate(-endLen / 2, 0, 0);
  bend.add(new THREE.Mesh(geo, metal));
  const pipeEnd = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 6, 14), std("#2a2a2a", { metalness: 0.7 }));
  pipeEnd.rotation.y = Math.PI / 2;
  pipeEnd.position.x = -endLen;
  bend.add(pipeEnd);
  const soot = new THREE.Mesh(new THREE.CircleGeometry(0.013, 12), std("#111", { roughness: 1 }));
  soot.rotation.y = -Math.PI / 2;
  soot.position.x = -endLen - 0.001;
  bend.add(soot);
  bend.position.x = b.x;
  bend.rotation.z = -0.12;
  bend.rotation.y = 0.08;
  b.root.add(bend);
  // Retrovisor pendurado por um fio
  const mirror = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.07), std("#1a1a1a", { roughness: 0.5 }));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.036), std("#b9d6ee", { metalness: 1, roughness: 0.05 }));
  glass.rotation.y = Math.PI / 2;
  glass.position.x = 0.011;
  // Trincado
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.002), std("#ffffff"));
  crack.rotation.set(0, Math.PI / 2, 0.6);
  crack.position.x = 0.0115;
  mirror.add(housing, glass, crack);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.06, 4), std("#333"));
  wire.position.y = 0.05;
  mirror.add(wire);
  mirror.position.set(-1.0, -0.075, 0);
  mirror.rotation.y = 0.5;
  b.root.add(mirror);
  return b.done();
}

// ------------------------------------------------------------------ Mateus: bafômetro

function breathalyzerCue() {
  const b = new Builder();
  const yellow = std("#f2c230", { roughness: 0.35 });
  const black = std("#1a1a1a", { roughness: 0.8 });
  tip(b);
  // Bocal descartável: canudinho de plástico transparente
  b.seg(0.13, 0.0064, 0.0068, std("#e8f4ff", { transparent: true, opacity: 0.6, roughness: 0.1 }));
  b.seg(0.015, 0.0068, 0.011, black);
  // Cabeça do aparelho (com o visor)
  const headX = b.x;
  b.seg(0.22, 0.011, 0.0135, yellow, 20);
  b.seg(0.006, 0.0135, 0.0136, black);
  // Corpo com o nome escrito
  b.seg(0.5, 0.0136, 0.0142, std("#ffffff", { map: lengthTex("BAFÔMETRO", "#f2c230", "#1a1a1a"), roughness: 0.35 }), 20);
  b.seg(0.006, 0.0142, 0.0143, black);
  // Pegada de borracha com frisos
  const grip = canvasTex(
    64,
    64,
    (g) => {
      g.fillStyle = "#1a1a1a";
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = "#2e2e2e";
      for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 64, 4);
    },
    1,
    10,
  );
  b.seg(0.36, 0.0143, 0.0148, std("#ffffff", { map: grip, roughness: 0.95 }), 20);
  b.seg(CUE_LENGTH + b.x, 0.0148, 0.015, yellow, 20);

  // Visor com a leitura (sempre "zerado", claro)
  const screenTex = canvasTex(256, 64, (g) => {
    g.fillStyle = "#0d1a10";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#58ff7a";
    g.font = "bold 44px 'Courier New', monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("0,00 g/L", 128, 34);
  });
  screenTex.repeat.set(1, 1);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 0.017), black);
  b.add(bezel, headX - 0.11, 0.0128);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, 0.013),
    new THREE.MeshStandardMaterial({ map: screenTex, emissive: "#ffffff", emissiveMap: screenTex, emissiveIntensity: 0.7, roughness: 0.3 }),
  );
  screen.rotation.x = -Math.PI / 2;
  b.add(screen, headX - 0.11, 0.0151);
  // LED e botões
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 10, 8), std("#ff2a2a", { emissive: "#ff0000", emissiveIntensity: 1.5 }));
  b.add(led, headX - 0.035, 0.0125);
  for (const [dx, c] of [
    [-0.185, "#2a9d3f"],
    [-0.205, "#d62828"],
  ] as const) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.004, 12), std(c, { roughness: 0.5 }));
    b.add(btn, headX + dx, 0.0135);
  }
  return b.done();
}

// ------------------------------------------------------------------ escolha

const BUILDERS: Record<string, () => THREE.Group> = {
  jose: cornCue,
  "gabriel-coelho": palmeirasCue,
  "tio-cleiton": () => noodleCue("#ff3d7f"),
  zelazowki: burgerCue,
  frantchelle: branchCue,
  "luiz-felipe": cigaretteCue,
  felipao: wreckCue,
  mateus: breathalyzerCue,
};

/** Taco do personagem (um objeto novo a cada chamada). */
export function buildCueModel(characterId: string): THREE.Group {
  const ch = getCharacter(characterId);
  return (BUILDERS[ch.id] ?? (() => classicCue(ch.color, ch.accent)))();
}
