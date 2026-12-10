/**
 * O boteco da Plasoft: salão com piso de taco, paredes de tijolinho, balcão com garrafas,
 * letreiro neon, logo da empresa, porta-tacos, lousa e a luminária em cima da mesa.
 */
import * as THREE from "three";
import { FLOOR_Y } from "./table3d";

const ROOM_X = 6.5;
const ROOM_Z = 5;
const ROOM_H = 3.2;

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

function floorTex() {
  return canvasTex(
    512,
    512,
    (g) => {
      // Taco de madeira em espinha
      for (let y = 0; y < 512; y += 32) {
        for (let x = 0; x < 512; x += 128) {
          const off = (y / 32) % 2 ? 64 : 0;
          const l = 38 + Math.random() * 10;
          g.fillStyle = `hsl(${24 + Math.random() * 6}, ${45 + Math.random() * 10}%, ${l}%)`;
          g.fillRect(x + off - 128, y, 128, 32);
          g.fillRect(x + off, y, 128, 32);
          g.strokeStyle = "rgba(0,0,0,0.35)";
          g.strokeRect(x + off, y, 128, 32);
        }
      }
    },
    [6, 6],
  );
}

function brickTex() {
  return canvasTex(
    512,
    256,
    (g) => {
      g.fillStyle = "#cfc4b4";
      g.fillRect(0, 0, 512, 256);
      for (let row = 0; row < 8; row++) {
        const off = row % 2 ? 32 : 0;
        for (let x = -64; x < 512; x += 64) {
          const l = 34 + Math.random() * 10;
          g.fillStyle = `hsl(${12 + Math.random() * 8}, 45%, ${l}%)`;
          g.fillRect(x + off + 2, row * 32 + 2, 60, 28);
        }
      }
    },
    [5, 2],
  );
}

function neonSign(text: string, sub: string) {
  return canvasTex(1024, 300, (g) => {
    g.fillStyle = "#0b0b12";
    g.fillRect(0, 0, 1024, 300);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "#ff2a6d";
    g.shadowBlur = 30;
    g.fillStyle = "#ff5c8a";
    g.font = "italic bold 120px 'Trebuchet MS', sans-serif";
    g.fillText(text, 512, 120);
    g.shadowColor = "#21d4fd";
    g.fillStyle = "#7fe8ff";
    g.font = "bold 58px 'Trebuchet MS', sans-serif";
    g.fillText(sub, 512, 240);
  });
}

function chalkboard() {
  return canvasTex(512, 384, (g) => {
    g.fillStyle = "#6b4423";
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#1e2b22";
    g.fillRect(18, 18, 476, 348);
    g.fillStyle = "rgba(255,255,255,0.88)";
    g.font = "bold 40px 'Comic Sans MS', 'Trebuchet MS', cursive";
    g.textAlign = "center";
    g.fillText("REGRAS DA CASA", 256, 70);
    g.font = "28px 'Comic Sans MS', 'Trebuchet MS', cursive";
    const lines = ["• Quem ganha fica", "• Quem perde paga o café", "• Branca na caçapa = falta", "• 8 antes da hora = perdeu", "• Proibido taco no pé do Zela"];
    lines.forEach((l, i) => g.fillText(l, 256, 130 + i * 46));
  });
}

export interface BarView {
  root: THREE.Group;
  /** Luz principal sobre a mesa (sombras das bolas). */
  lamp: THREE.DirectionalLight;
  /** Luminária (escondida quando a câmera sobe acima dela, para não tapar a mesa). */
  fixture: THREE.Group;
  animate(t: number): void;
}

export function buildBar(scene: THREE.Scene): BarView {
  const root = new THREE.Group();
  scene.add(root);
  scene.background = new THREE.Color("#140d09");
  scene.fog = new THREE.Fog("#140d09", 9, 18);

  // Luzes: ambiente quente fraquinha + luminária da mesa forte
  root.add(new THREE.HemisphereLight("#ffe2bd", "#2a1a10", 0.55));
  const lamp = new THREE.DirectionalLight("#fff3dc", 2.4);
  lamp.position.set(0.3, 3, 0.2);
  lamp.target.position.set(0, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  const sc = lamp.shadow.camera;
  sc.left = -1.8;
  sc.right = 1.8;
  sc.top = 1.2;
  sc.bottom = -1.2;
  sc.near = 0.5;
  sc.far = 5;
  lamp.shadow.bias = -0.0005;
  lamp.shadow.radius = 3;
  root.add(lamp, lamp.target);
  // Luz pontual quente nos cantos do bar
  for (const [x, z, c] of [
    [-5, -3.6, "#ffb46b"],
    [5, 3.6, "#ff7a59"],
    [4.5, -3.8, "#7fd3ff"],
  ] as const) {
    const p = new THREE.PointLight(c, 6, 7, 1.6);
    p.position.set(x, 2.4, z);
    root.add(p);
  }

  // Piso e teto
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  root.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), new THREE.MeshStandardMaterial({ color: "#2a1d15", roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = FLOOR_Y + ROOM_H;
  root.add(ceil);

  // Paredes
  const brick = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.95 });
  const walls: [number, number, number, number][] = [
    [0, -ROOM_Z, 0, ROOM_X * 2],
    [0, ROOM_Z, Math.PI, ROOM_X * 2],
    [-ROOM_X, 0, Math.PI / 2, ROOM_Z * 2],
    [ROOM_X, 0, -Math.PI / 2, ROOM_Z * 2],
  ];
  for (const [x, z, ry, w] of walls) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, ROOM_H), brick);
    wall.position.set(x, FLOOR_Y + ROOM_H / 2, z);
    wall.rotation.y = ry;
    wall.receiveShadow = true;
    root.add(wall);
    // Rodapé de madeira
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.04), new THREE.MeshStandardMaterial({ color: "#4a2a17", roughness: 0.6 }));
    base.position.set(x, FLOOR_Y + 0.45, z);
    base.rotation.y = ry;
    base.translateZ(0.02);
    root.add(base);
  }

  // Luminária comprida em cima da mesa
  const fixture = new THREE.Group();
  root.add(fixture);
  {
    const shadeMat = new THREE.MeshStandardMaterial({ color: "#16522f", roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
    const glow = new THREE.MeshBasicMaterial({ color: "#fff6dd" });
    const lampY = 1.05;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.38), shadeMat);
    box.position.y = lampY;
    fixture.add(box);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 0.34), glow);
    under.rotation.x = Math.PI / 2;
    under.position.y = lampY - 0.071;
    fixture.add(under);
    for (const x of [-0.7, 0.7]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, ROOM_H + FLOOR_Y - lampY, 6), new THREE.MeshStandardMaterial({ color: "#c9a54a", metalness: 0.9, roughness: 0.3 }));
      chain.position.set(x, (lampY + FLOOR_Y + ROOM_H) / 2, 0);
      fixture.add(chain);
    }
    const brand = canvasTex(512, 64, (g) => {
      g.fillStyle = "#16522f";
      g.fillRect(0, 0, 512, 64);
      g.fillStyle = "#f1e6c8";
      g.font = "bold 40px 'Trebuchet MS', sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("PLASOFT • SINUCA", 256, 34);
    });
    for (const s of [-1, 1]) {
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.1), new THREE.MeshStandardMaterial({ map: brand, roughness: 0.6 }));
      label.position.set(0, lampY, s * 0.191);
      if (s < 0) label.rotation.y = Math.PI;
      fixture.add(label);
    }
  }

  // Letreiro neon na parede do fundo
  const neonTex = neonSign("Boteco Plasoft", "SINUCA • BOLA 8 • QUEM GANHA FICA");
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1), new THREE.MeshBasicMaterial({ map: neonTex }));
  neon.position.set(0, FLOOR_Y + 2.35, -ROOM_Z + 0.03);
  root.add(neon);
  const neonLight = new THREE.PointLight("#ff4f8b", 3, 5, 1.5);
  neonLight.position.set(0, FLOOR_Y + 2.3, -ROOM_Z + 0.6);
  root.add(neonLight);

  // Logo da Plasoft num quadro na parede lateral
  {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 1.9), new THREE.MeshStandardMaterial({ color: "#2b3a52", roughness: 0.5 }));
    frame.position.set(-ROOM_X + 0.03, FLOOR_Y + 1.9, -1.6);
    root.add(frame);
    const logoMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true });
    new THREE.TextureLoader().load("/brand/plasoft-logo-white.png", (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      logoMat.map = t;
      logoMat.needsUpdate = true;
      const img = t.image as HTMLImageElement;
      const aspect = img.width / img.height || 4;
      logo.scale.set(Math.min(1.7, 0.7 * aspect), Math.min(0.7, 1.7 / aspect), 1);
    });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), logoMat);
    logo.position.set(-ROOM_X + 0.06, FLOOR_Y + 1.9, -1.6);
    logo.rotation.y = Math.PI / 2;
    root.add(logo);
  }

  // Lousa com as regras da casa
  {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.05), new THREE.MeshStandardMaterial({ map: chalkboard(), roughness: 0.9 }));
    board.position.set(-ROOM_X + 0.03, FLOOR_Y + 1.75, 1.6);
    board.rotation.y = Math.PI / 2;
    root.add(board);
  }

  // Quadro com a foto do Zela: funcionário do mês
  {
    const W = 0.75;
    const H = 1.33;
    const wallX = ROOM_X - 0.03;
    const z = 1.3;
    const y = FLOOR_Y + 1.85;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, H + 0.12, W + 0.12), new THREE.MeshStandardMaterial({ color: "#c9a54a", metalness: 0.7, roughness: 0.35 }));
    frame.position.set(wallX, y, z);
    root.add(frame);
    const photoMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
    new THREE.TextureLoader().load("/fotos/zela.jpeg", (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      photoMat.map = t;
      photoMat.needsUpdate = true;
    });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), photoMat);
    photo.position.set(wallX - 0.03, y, z);
    photo.rotation.y = -Math.PI / 2;
    root.add(photo);
    // Plaquinha embaixo
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.2),
      new THREE.MeshStandardMaterial({
        map: canvasTex(512, 112, (g) => {
          g.fillStyle = "#2b2b2b";
          g.fillRect(0, 0, 512, 112);
          g.fillStyle = "#e5c15a";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.font = "bold 42px 'Trebuchet MS', sans-serif";
          g.fillText("FUNCIONÁRIO DO MÊS", 256, 40);
          g.font = "italic 30px 'Trebuchet MS', sans-serif";
          g.fillText("Zelazowki • O mais safado!", 256, 84);
        }),
        metalness: 0.4,
        roughness: 0.4,
      }),
    );
    plate.position.set(wallX - 0.03, y - H / 2 - 0.2, z);
    plate.rotation.y = -Math.PI / 2;
    root.add(plate);
    // Luzinha de destaque em cima do quadro
    const spot = new THREE.PointLight("#fff1d0", 2.5, 2.5, 1.5);
    spot.position.set(wallX - 0.5, y + 0.9, z);
    root.add(spot);
  }

  // Porta-tacos na parede da direita
  {
    const rack = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#5a2f17", roughness: 0.5 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.3), wood);
    top.position.y = 1.6;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.3), wood);
    bottom.position.y = 0.2;
    rack.add(top, bottom);
    const colors = ["#d62828", "#2f7be6", "#2a9d3f", "#7b2cbf", "#a4133c", "#d49a00", "#5b6b3a"];
    colors.forEach((c, i) => {
      const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 1.45, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }));
      cue.position.set(0, 0.95, -0.55 + i * 0.18);
      rack.add(cue);
    });
    rack.position.set(ROOM_X - 0.08, FLOOR_Y, -1.8);
    root.add(rack);
  }

  // Balcão com garrafas e banquinhos (parede da frente)
  {
    const counterMat = new THREE.MeshStandardMaterial({ color: "#4a2a17", roughness: 0.45 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, 0.7), counterMat);
    counter.position.set(0.5, FLOOR_Y + 0.55, ROOM_Z - 1.1);
    counter.castShadow = true;
    counter.receiveShadow = true;
    root.add(counter);
    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.05, 0.8), new THREE.MeshStandardMaterial({ color: "#2a2a2a", roughness: 0.2, metalness: 0.2 }));
    topSlab.position.set(0.5, FLOOR_Y + 1.125, ROOM_Z - 1.1);
    root.add(topSlab);
    // Prateleira
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.04, 0.3), counterMat);
    shelf.position.set(0.5, FLOOR_Y + 1.7, ROOM_Z - 0.18);
    root.add(shelf);
    const bottleColors = ["#2e7d32", "#8d6e63", "#c62828", "#f9a825", "#1565c0", "#6a1b9a", "#e0e0e0"];
    for (let i = 0; i < 18; i++) {
      const c = bottleColors[i % bottleColors.length];
      const b = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.22, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, transparent: true, opacity: 0.85 }));
      body.position.y = 0.11;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.1, 8), body.material);
      neck.position.y = 0.27;
      b.add(body, neck);
      b.position.set(-1.6 + i * 0.24, FLOOR_Y + 1.72, ROOM_Z - 0.18);
      root.add(b);
    }
    // Copos de café em cima do balcão (quem perde paga)
    for (let i = 0; i < 4; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.09, 12), new THREE.MeshStandardMaterial({ color: "#f4f1e8", roughness: 0.4 }));
      cup.position.set(-1.2 + i * 0.5, FLOOR_Y + 1.195, ROOM_Z - 1.2);
      root.add(cup);
    }
  }

  // Mesinhas redondas nos cantos
  for (const [x, z] of [
    [-4.8, -3.6],
    [4.8, -3.4],
    [-4.8, 3.3],
  ]) {
    const t = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 24), new THREE.MeshStandardMaterial({ color: "#7a1f1f", roughness: 0.5 }));
    top.position.y = 0.75;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), new THREE.MeshStandardMaterial({ color: "#333", metalness: 0.7 }));
    leg.position.y = 0.375;
    t.add(top, leg);
    t.position.set(x, FLOOR_Y, z);
    t.traverse((o) => (o.castShadow = true));
    root.add(t);
  }

  return {
    root,
    lamp,
    fixture,
    animate(t) {
      // Neon piscando de leve
      const flick = Math.sin(t * 17) > 0.96 ? 0.4 : 1;
      neonLight.intensity = 3 * flick;
      (neon.material as THREE.MeshBasicMaterial).color.setScalar(0.85 + 0.15 * flick);
    },
  };
}
