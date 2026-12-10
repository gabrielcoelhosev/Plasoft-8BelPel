/**
 * Cenário da Plasoft: prédio da sede (Rua Josefina Amorim, 45, Lages/SC, modelado a partir
 * das fotos do site), outdoors com a marca e frases do site, arquibancada, logo na grama e serra.
 *
 * Logos oficiais em client/public/brand (extraídos de plasoft.com.br).
 */
import * as THREE from "three";
import { pointAt, type Track } from "@plasoft/shared";

export const BRAND = {
  navy: "#2b3a52",
  navyDark: "#1f2a3d",
  red: "#e82028",
  white: "#f4f5f7",
};

// ------------------------------------------------------------------ logos (carregam assíncronos)

type LogoKind = "dark" | "white";
const logos: Record<LogoKind, HTMLImageElement> = {
  dark: loadImage("/brand/plasoft-logo.png"),
  white: loadImage("/brand/plasoft-logo-white.png"),
};
const liveTextures: { tex: THREE.CanvasTexture; redraw: () => void }[] = [];

function loadImage(src: string) {
  const img = new Image();
  img.onload = () => liveTextures.forEach((t) => t.redraw());
  img.src = src;
  return img;
}

function logoReady(kind: LogoKind) {
  const img = logos[kind];
  return img.complete && img.naturalWidth > 0;
}

/** Desenha o logo centralizado na largura `w` (mantém a proporção). */
export function drawLogo(g: CanvasRenderingContext2D, kind: LogoKind, cx: number, cy: number, w: number) {
  if (!logoReady(kind)) return;
  const img = logos[kind];
  const h = (w * img.naturalHeight) / img.naturalWidth;
  g.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

/** Textura de canvas que se redesenha quando os logos terminam de carregar. */
export function brandTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const redraw = () => {
    g.clearRect(0, 0, w, h);
    draw(g);
    tex.needsUpdate = true;
  };
  redraw();
  liveTextures.push({ tex, redraw });
  return tex;
}

function fitText(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = "900") {
  let s = size;
  do {
    g.font = `${weight} ${s}px "Trebuchet MS", "Segoe UI", sans-serif`;
    s -= 2;
  } while (g.measureText(text).width > maxW && s > 10);
}

// ------------------------------------------------------------------ outdoors

type BoardKind = "logo" | "slogan" | "passo" | "produtos" | "fiscal" | "valores";

function boardTexture(kind: BoardKind) {
  return brandTexture(1024, 384, (g) => {
    const W = 1024;
    const H = 384;
    // Fundo azul-marinho com faixa vermelha
    g.fillStyle = BRAND.navy;
    g.fillRect(0, 0, W, H);
    g.fillStyle = BRAND.red;
    g.fillRect(0, H - 26, W, 26);
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    switch (kind) {
      case "logo":
        drawLogo(g, "white", W / 2, H / 2 - 12, 760);
        break;
      case "slogan":
        drawLogo(g, "white", W / 2, 110, 380);
        fitText(g, "30 anos rodando empresas", W - 80, 64);
        g.fillText("30 anos rodando empresas", W / 2, 228);
        fitText(g, "que não podem parar", W - 80, 64);
        g.fillText("que não podem parar", W / 2, 300);
        break;
      case "passo":
        fitText(g, "Sempre um passo à frente.", W - 100, 74);
        g.fillText("Sempre um passo à frente.", W / 2, 140);
        drawLogo(g, "white", W / 2, 262, 420);
        break;
      case "produtos":
        drawLogo(g, "white", 250, H / 2 - 12, 400);
        g.textAlign = "left";
        g.font = '900 52px "Trebuchet MS", sans-serif';
        ["Venda Mobile", "BI · E-Commerce", "WhatsApp · PIX"].forEach((t, i) => g.fillText(t, 500, 108 + i * 84));
        break;
      case "fiscal":
        g.font = '900 60px "Trebuchet MS", sans-serif';
        g.fillText("NF-e · NFC-e · CT-e · MDF-e", W / 2, 120);
        g.fillStyle = "#c9d3e3";
        g.font = '700 42px "Trebuchet MS", sans-serif';
        g.fillText("Gestão tributária sem susto", W / 2, 196);
        drawLogo(g, "white", W / 2, 288, 300);
        break;
      case "valores":
        g.font = '900 54px "Trebuchet MS", sans-serif';
        g.fillText("Inovação · Confiança", W / 2, 112);
        g.fillText("Fidelidade · Pessoas", W / 2, 186);
        drawLogo(g, "white", W / 2, 284, 320);
        break;
    }
  });
}

function billboard(kind: BoardKind, width = 16) {
  const h = width * 0.375;
  const group = new THREE.Group();
  const tex = boardTexture(kind);
  // Leve brilho próprio: dá para ler de longe mesmo na sombra
  const face = new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.22, roughness: 0.6 });
  const back = new THREE.MeshStandardMaterial({ color: BRAND.navyDark, roughness: 0.8 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.4), [back, back, back, back, face, back]);
  board.position.y = 3 + h / 2;
  board.castShadow = true;
  group.add(board);
  const postMat = new THREE.MeshStandardMaterial({ color: "#8c939e", metalness: 0.5, roughness: 0.4 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3 + h / 2), postMat);
    post.position.set(s * width * 0.32, (3 + h / 2) / 2, -0.4);
    post.castShadow = true;
    group.add(post);
  }
  return group;
}

// ------------------------------------------------------------------ prédio da Plasoft

/**
 * Sede da Plasoft: torre branca estreita de 7 andares, faixa vertical cinza-escura,
 * frisos cinza entre os andares, janelas de vidro azul, varanda de vidro na cobertura
 * e a placa "plasoft" na fachada escura do térreo. Frente do prédio = +z local.
 */
export function buildPlasoftHQ() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#eef0f2", roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: "#3b3f46", roughness: 0.7 });
  const gray = new THREE.MeshStandardMaterial({ color: "#a9adb3", roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: "#2f5f9e", roughness: 0.08, metalness: 0.65, emissive: "#0d2547", emissiveIntensity: 0.35 });
  const glassRail = new THREE.MeshStandardMaterial({ color: "#8fc3ff", transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.3 });

  const W = 14; // largura da fachada
  const D = 13; // profundidade
  const floorH = 3.4;
  const floors = 7;
  const base = 4.6; // térreo
  const top = base + floors * floorH;

  // Corpo principal branco
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, top, D), white);
  body.position.set(0, top / 2, 0);
  body.castShadow = body.receiveShadow = true;
  g.add(body);

  // Faixa vertical escura à esquerda da fachada, subindo acima do telhado
  const band = new THREE.Mesh(new THREE.BoxGeometry(4.2, top + 7, D + 0.6), dark);
  band.position.set(-W / 2 + 1.6, (top + 7) / 2, 0);
  band.castShadow = true;
  g.add(band);
  // Topo da faixa em degrau (como na foto)
  const step = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3, D * 0.55), white);
  step.position.set(-W / 2 + 1.6, top + 7 + 1.5, -D * 0.2);
  g.add(step);

  // Janelas e frisos por andar (fachada +z)
  for (let f = 0; f < floors; f++) {
    const y0 = base + f * floorH;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(W - 2, 0.45, 1.0), gray);
    ledge.position.set(1.3, y0, D / 2 + 0.35);
    ledge.castShadow = true;
    g.add(ledge);
    for (const [x, w] of [
      [-1.2, 4.8],
      [3.6, 3.2],
    ] as const) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w, floorH - 0.9, 0.25), glass);
      win.position.set(x, y0 + floorH / 2 + 0.15, D / 2 + 0.05);
      g.add(win);
    }
    // Janelas da lateral (+x) e ar-condicionado
    for (const z of [-3.5, 1.5]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.25, floorH - 1.2, 2.4), glass);
      sw.position.set(W / 2 + 0.05, y0 + floorH / 2, z);
      g.add(sw);
    }
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 1), gray);
    ac.position.set(W / 2 + 0.35, y0 + floorH - 0.6, -0.8);
    g.add(ac);
  }
  // Friso do topo
  const topLedge = new THREE.Mesh(new THREE.BoxGeometry(W - 2, 0.5, 1.2), gray);
  topLedge.position.set(1.3, top, D / 2 + 0.4);
  g.add(topLedge);

  // Cobertura: varanda de vidro
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W - 4.4, 0.3, D - 2), gray);
  deck.position.set(1.6, top + 0.15, 0);
  g.add(deck);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(W - 4.4, 1.4, 0.12), glassRail);
  rail.position.set(1.6, top + 1, D / 2 - 1);
  g.add(rail);
  const roofRoom = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 5), white);
  roofRoom.position.set(3, top + 1.5, -2.5);
  g.add(roofRoom);

  // Térreo: fachada escura com a placa "plasoft" e entrada de vidro
  const ground = new THREE.Mesh(new THREE.BoxGeometry(W + 1, base, 1.2), dark);
  ground.position.set(0.5, base / 2, D / 2 + 0.6);
  ground.castShadow = true;
  g.add(ground);
  const signTex = brandTexture(1024, 320, (c) => {
    c.fillStyle = "#33373e";
    c.fillRect(0, 0, 1024, 320);
    drawLogo(c, "white", 512, 160, 820);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshStandardMaterial({ map: signTex, emissive: "#ffffff", emissiveMap: signTex, emissiveIntensity: 0.35 }));
  sign.position.set(-0.5, base - 1.7, D / 2 + 1.22);
  g.add(sign);
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3, 0.2), glass);
  door.position.set(5.2, 1.5, D / 2 + 1.25);
  g.add(door);
  // Marquise
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.25, 2.4), dark);
  canopy.position.set(5.2, 3.3, D / 2 + 2.2);
  g.add(canopy);

  // Logo grande no alto da faixa escura (para dar para ver da pista)
  const bigTex = brandTexture(512, 1024, (c) => {
    c.fillStyle = "#3b3f46";
    c.fillRect(0, 0, 512, 1024);
    c.save();
    c.translate(256, 512);
    c.rotate(-Math.PI / 2);
    drawLogo(c, "white", 0, 0, 900);
    c.restore();
  });
  const big = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 13), new THREE.MeshStandardMaterial({ map: bigTex, emissive: "#ffffff", emissiveMap: bigTex, emissiveIntensity: 0.3 }));
  big.position.set(-W / 2 + 1.6, top - 4, D / 2 + 0.32);
  g.add(big);

  // Palmeiras na frente (como na foto)
  for (const [x, z] of [
    [-6, D / 2 + 5],
    [8.5, D / 2 + 6.5],
  ] as const) g.add(palm(x, z));

  return g;
}

export function palm(x: number, z: number) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#8a6a45", flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: "#3f8f3a", flatShading: true, side: THREE.DoubleSide });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 6, 7), trunkMat);
  trunk.position.y = 3;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.6, 4, 1, true), leafMat);
    leaf.position.set(0, 6.1, 0);
    leaf.rotation.set(Math.PI / 2 - 0.5, (i / 7) * Math.PI * 2, 0, "YXZ");
    leaf.translateY(1.6);
    leaf.castShadow = true;
    g.add(leaf);
  }
  g.position.set(x, 0, z);
  return g;
}

// ------------------------------------------------------------------ arquibancada

function grandstand(length: number) {
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: BRAND.navy, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: "#e6e8ec", roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: BRAND.red, roughness: 0.7 });
  // Degraus (frente = +z local, virada para a pista)
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(length, 0.9, 1.6), i % 2 ? navy : white);
    step.position.set(0, 0.45 + i * 0.9, -i * 1.6);
    step.castShadow = step.receiveShadow = true;
    g.add(step);
  }
  // Torcida: bonequinhos coloridos (InstancedMesh)
  const fanGeo = new THREE.CapsuleGeometry(0.28, 0.5, 3, 6);
  const fans = new THREE.InstancedMesh(fanGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 160);
  const m = new THREE.Matrix4();
  const colors = [BRAND.red, BRAND.navy, "#ffffff", "#ffcc00", "#2f7be6", "#22a06b"];
  let n = 0;
  for (let row = 0; row < 6 && n < 160; row++) {
    for (let x = -length / 2 + 1; x < length / 2 - 1 && n < 160; x += 1.6 + ((row * 7 + x) % 3) * 0.3) {
      m.makeTranslation(x, 1.5 + row * 0.9, -row * 1.6);
      fans.setMatrixAt(n, m);
      fans.setColorAt(n, new THREE.Color(colors[(n * 7 + row) % colors.length]));
      n++;
    }
  }
  fans.count = n;
  g.add(fans);
  // Cobertura com faixa da marca
  const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 2, 0.4, 11), navy);
  roof.position.set(0, 9.2, -4);
  roof.castShadow = true;
  g.add(roof);
  for (const x of [-length / 2, 0, length / 2]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.2, 0.5), white);
    p.position.set(x, 4.6, -9);
    g.add(p);
  }
  const fasciaTex = brandTexture(2048, 160, (c) => {
    c.fillStyle = BRAND.navy;
    c.fillRect(0, 0, 2048, 160);
    c.fillStyle = BRAND.red;
    c.fillRect(0, 130, 2048, 30);
    for (const x of [340, 1024, 1708]) drawLogo(c, "white", x, 70, 400);
  });
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(length + 2, 1.8), new THREE.MeshStandardMaterial({ map: fasciaTex }));
  fascia.position.set(0, 8.4, 1.52);
  g.add(fascia);
  const fasciaRed = new THREE.Mesh(new THREE.BoxGeometry(length + 2, 0.3, 0.3), red);
  fasciaRed.position.set(0, 9.4, 1.4);
  g.add(fasciaRed);
  return g;
}

// ------------------------------------------------------------------ montagem

/** Coloca um objeto ao lado da pista, na distância `d`, virado para a pista. */
export function besideTrack(track: Track, obj: THREE.Object3D, d: number, side: 1 | -1, offset: number, angleToTraffic = 0) {
  const p = pointAt(track, d, side * offset);
  obj.position.set(p.x, 0, p.z);
  // Frente do objeto (+z local) virada para a pista: do lado esquerdo (side -1) aponta
  // para a direita de quem corre (heading - 90°), do lado direito, para a esquerda (heading + 90°).
  // `angleToTraffic` gira a frente em direção a quem está vindo.
  const toTrack = p.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
  obj.rotation.y = toTrack + side * angleToTraffic;
  return obj;
}

export function buildPlasoftScenery(track: Track, isClear: (x: number, z: number, r: number) => boolean) {
  const group = new THREE.Group();

  // Prédio da Plasoft do lado de fora da reta principal (lado esquerdo de quem larga)
  const hq = buildPlasoftHQ();
  besideTrack(track, hq, track.length * 0.035, -1, track.wallDist + 19, 0.35);
  group.add(hq);

  // Arquibancada do outro lado da reta, de frente para o prédio
  const stand = grandstand(40);
  besideTrack(track, stand, track.length * 0.99, 1, track.wallDist + 6);
  group.add(stand);

  // Outdoors pela pista (viram um pouco para quem vem). Só onde tiver espaço.
  const boards: [number, 1 | -1, BoardKind][] = [
    [0.07, 1, "slogan"],
    [0.14, -1, "logo"],
    [0.2, -1, "produtos"],
    [0.27, -1, "passo"],
    [0.36, 1, "fiscal"],
    [0.42, -1, "logo"],
    [0.52, -1, "valores"],
    [0.58, -1, "slogan"],
    [0.66, -1, "logo"],
    [0.74, -1, "produtos"],
    [0.82, 1, "passo"],
    [0.9, -1, "logo"],
  ];
  for (const [f, side, kind] of boards) {
    const b = billboard(kind);
    besideTrack(track, b, f * track.length, side, track.wallDist + 4, 0.55);
    if (!isClear(b.position.x, b.position.z, track.wallDist + 2)) continue;
    group.add(b);
  }

  // Logo gigante gravado na grama, no miolo da pista
  const groundTex = brandTexture(2048, 640, (c) => {
    drawLogo(c, "dark", 1024, 320, 1980);
  });
  const groundLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(84, 26.3),
    new THREE.MeshStandardMaterial({ map: groundTex, transparent: true, roughness: 1, depthWrite: false }),
  );
  groundLogo.rotation.x = -Math.PI / 2;
  groundLogo.rotation.z = Math.PI / 2;
  groundLogo.position.set(58, 0.03, 45);
  groundLogo.receiveShadow = true;
  group.add(groundLogo);

  return group;
}

/** Serra ao fundo (Lages fica na serra catarinense). */
export function buildHills(cx: number, cz: number, radius: number) {
  const group = new THREE.Group();
  const mats = ["#5f9a4e", "#4f8a45", "#6aa857"].map((c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 }));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.1;
    const r = radius + rnd() * 160;
    const h = 40 + rnd() * 90;
    const w = 90 + rnd() * 120;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7, 1), mats[i % 3]);
    hill.position.set(cx + Math.cos(a) * r, h / 2 - 2, cz + Math.sin(a) * r);
    hill.rotation.y = rnd() * 3;
    group.add(hill);
  }
  return group;
}
