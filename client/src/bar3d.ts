/**
 * A sala de jogos da Plasoft, montada a partir das fotos: piso de madeira, paredes cinza-claras,
 * janela com o porta-tacos do lado, hidrante, bancada alta branca com
 * banquetas e pendentes, pilar revestido de madeira, portas brancas, porta de vidro para o
 * pátio de grama, adesivo "Nossos Valores", pufes e o pendente preto em cima da mesa.
 *
 * Cada parede tem um grupo próprio com coordenadas locais (u ao longo da parede, da esquerda para
 * a direita de quem olha para ela; y a partir do chão; d saindo da parede para dentro da sala).
 */
import * as THREE from "three";
import { FLOOR_Y } from "./table3d";
import { buildGolCar } from "./car";

export const ROOM_X = 5.5;
export const ROOM_Z = 4.5;
const ROOM_H = 2.9;

const WALL_COLOR = "#c9c6c0";
const NAVY = "#2f3f7d";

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

const std = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function box(parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// ------------------------------------------------------------------ texturas

/** Piso laminado: réguas compridas em tons de madeira média. Um quadro = 2,5 m. */
function floorTex() {
  return canvasTex(
    1024,
    1024,
    (g) => {
      const rows = 13;
      const rh = 1024 / rows;
      for (let r = 0; r < rows; r++) {
        let x = -Math.random() * 400;
        while (x < 1024) {
          const len = 380 + Math.random() * 260;
          const l = 31 + Math.random() * 11;
          g.fillStyle = `hsl(${24 + Math.random() * 7}, ${30 + Math.random() * 10}%, ${l}%)`;
          g.fillRect(x, r * rh, len, rh);
          // Veios
          for (let i = 0; i < 7; i++) {
            const y = r * rh + Math.random() * rh;
            g.strokeStyle = `rgba(${Math.random() < 0.5 ? "60,30,10" : "255,225,190"},${0.06 + Math.random() * 0.08})`;
            g.lineWidth = 1 + Math.random() * 2;
            g.beginPath();
            g.moveTo(x, y);
            for (let k = 0; k <= len; k += 40) g.lineTo(x + k, y + Math.sin(k / 70 + i * 3) * 2.5);
            g.stroke();
          }
          g.fillStyle = "rgba(30,15,5,0.55)";
          g.fillRect(x, r * rh, 2, rh);
          x += len;
        }
        g.fillStyle = "rgba(30,15,5,0.45)";
        g.fillRect(0, r * rh, 1024, 2);
      }
    },
    [(ROOM_X * 2) / 2.5, (ROOM_Z * 2) / 2.5],
  );
}

/** Revestimento do pilar: ripas horizontais de madeira em tons alternados. */
function slatTex() {
  return canvasTex(256, 1024, (g) => {
    const n = 24;
    const h = 1024 / n;
    for (let i = 0; i < n; i++) {
      const l = 30 + Math.random() * 16;
      g.fillStyle = `hsl(${24 + Math.random() * 8}, ${28 + Math.random() * 12}%, ${l}%)`;
      g.fillRect(0, i * h, 256, h);
      for (let k = 0; k < 6; k++) {
        const y = i * h + Math.random() * h;
        g.strokeStyle = `rgba(${Math.random() < 0.5 ? "40,20,8" : "240,210,170"},${0.08 + Math.random() * 0.1})`;
        g.lineWidth = 1 + Math.random() * 1.5;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x / 40 + k) * 2);
        g.stroke();
      }
      g.fillStyle = "rgba(20,10,4,0.5)";
      g.fillRect(0, i * h, 256, 2);
    }
  });
}

/** Grama sintética do pátio, em placas. */
function grassTex() {
  return canvasTex(
    256,
    256,
    (g) => {
      g.fillStyle = "#2f9e62";
      g.fillRect(0, 0, 256, 256);
      const img = g.getImageData(0, 0, 256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 40;
        img.data[i] += n * 0.5;
        img.data[i + 1] += n;
        img.data[i + 2] += n * 0.6;
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = "rgba(255,255,255,0.12)";
      g.lineWidth = 2;
      g.strokeRect(1, 1, 254, 254);
    },
    [8, 8],
  );
}

/** Adesivo "Nossos Valores" da parede, com os ícones de traço azul-marinho. */
function valuesTex() {
  return canvasTex(1400, 900, (g) => {
    g.clearRect(0, 0, 1400, 900);
    g.fillStyle = NAVY;
    g.strokeStyle = NAVY;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.textAlign = "center";
    g.textBaseline = "middle";

    const label = (t: string, x: number, y: number) => {
      g.font = "bold 34px 'Arial Narrow', 'Roboto Condensed', Arial, sans-serif";
      g.fillText(t, x, y);
    };
    const person = (x: number, y: number, s: number) => {
      g.beginPath();
      g.arc(x, y - s * 0.55, s * 0.32, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(x, y + s * 0.35, s * 0.55, s * 0.5, 0, Math.PI, 0);
      g.fill();
    };
    const star = (x: number, y: number, r: number) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
    };

    // Linha de cima: inovação, clientes, excelência, metas
    {
      const x = 190;
      const y = 290;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(x, y - 12, 36, Math.PI * 0.8, Math.PI * 2.2);
      g.lineTo(x + 16, y + 34);
      g.lineTo(x - 16, y + 34);
      g.closePath();
      g.stroke();
      g.fillRect(x - 16, y + 42, 32, 8);
      g.fillRect(x - 12, y + 54, 24, 7);
      for (const a of [-2.6, -2.1, -1.57, -1.05, -0.55]) {
        g.beginPath();
        g.moveTo(x + Math.cos(a) * 52, y - 12 + Math.sin(a) * 52);
        g.lineTo(x + Math.cos(a) * 66, y - 12 + Math.sin(a) * 66);
        g.stroke();
      }
      label("INOVAÇÃO", x, y + 105);
    }
    {
      const x = 520;
      const y = 300;
      label("CLIENTES", x, y - 100);
      person(x - 48, y + 6, 40);
      person(x + 48, y + 6, 40);
      person(x, y - 8, 52);
    }
    {
      const x = 850;
      const y = 280;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(x, y, 46, 0, Math.PI * 2);
      g.stroke();
      star(x, y, 28);
      g.beginPath();
      g.moveTo(x - 30, y + 38);
      g.lineTo(x - 44, y + 92);
      g.lineTo(x - 24, y + 80);
      g.lineTo(x - 10, y + 96);
      g.lineTo(x - 2, y + 46);
      g.fill();
      g.beginPath();
      g.moveTo(x + 30, y + 38);
      g.lineTo(x + 44, y + 92);
      g.lineTo(x + 24, y + 80);
      g.lineTo(x + 10, y + 96);
      g.lineTo(x + 2, y + 46);
      g.fill();
      label("EXCELÊNCIA", x, y + 130);
    }
    {
      const x = 1180;
      const y = 300;
      label("METAS", x, y - 100);
      g.lineWidth = 8;
      for (const r of [50, 32, 14]) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 62, y - 62);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 62, y - 62);
      g.lineTo(x + 40, y - 66);
      g.lineTo(x + 58, y - 84);
      g.lineTo(x + 66, y - 84);
      g.lineTo(x + 66, y - 76);
      g.lineTo(x + 84, y - 58);
      g.lineTo(x + 66, y - 40);
      g.closePath();
      g.fill();
    }

    // Título
    g.save();
    g.translate(700, 520);
    g.scale(0.72, 1);
    g.font = "bold 190px 'Arial Narrow', 'Roboto Condensed', Impact, Arial, sans-serif";
    g.fillText("NOSSOS VALORES", 0, 0);
    g.restore();

    // Linha de baixo: trabalho em equipe, confiança, ética, responsabilidade
    {
      const x = 200;
      const y = 720;
      label("TRABALHO EM EQUIPE", x, y - 80);
      person(x - 34, y + 10, 30);
      person(x + 34, y + 10, 30);
      person(x, y + 22, 36);
    }
    {
      const x = 520;
      const y = 720;
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(x - 70, y - 10);
      g.lineTo(x - 30, y - 10);
      g.lineTo(x + 20, y + 30);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 70, y - 10);
      g.lineTo(x + 30, y - 10);
      g.lineTo(x - 18, y + 30);
      g.stroke();
      g.beginPath();
      g.ellipse(x, y + 12, 26, 18, 0, 0, Math.PI * 2);
      g.fill();
      label("CONFIANÇA", x, y + 85);
    }
    {
      const x = 830;
      const y = 700;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(x, y - 50);
      g.lineTo(x, y + 50);
      g.moveTo(x - 30, y + 52);
      g.lineTo(x + 30, y + 52);
      g.moveTo(x - 60, y - 36);
      g.lineTo(x + 60, y - 36);
      for (const s of [-1, 1]) {
        g.moveTo(x + s * 60, y - 36);
        g.lineTo(x + s * 80, y + 10);
        g.moveTo(x + s * 60, y - 36);
        g.lineTo(x + s * 40, y + 10);
      }
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(x + s * 60, y + 10, 22, 0, Math.PI);
        g.fill();
      }
      label("ÉTICA", x, y + 105);
    }
    {
      const x = 1170;
      const y = 700;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(x, y + 6, 46, Math.PI * 0.1, Math.PI * 0.9);
      g.stroke();
      g.beginPath();
      g.moveTo(x, y + 40);
      g.lineTo(x, y - 30);
      g.stroke();
      g.beginPath();
      g.ellipse(x - 22, y - 24, 22, 11, -0.6, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(x + 22, y - 40, 22, 11, 0.6, 0, Math.PI * 2);
      g.fill();
      label("RESPONSABILIDADE", x, y + 105);
    }
  });
}

// ------------------------------------------------------------------ paredes

type Side = "back" | "front" | "left" | "right";
type Hole = { u0: number; u1: number; v0: number; v1: number };

const SIDES: Record<Side, { len: number; ry: number; x: number; z: number }> = {
  /** Fundo: porta de vidro para o pátio, pilar azul, uma porta e a bandeira do Zela. */
  back: { len: ROOM_X * 2, ry: 0, x: 0, z: -ROOM_Z },
  /** Frente: porta, janela, porta-tacos, quadro do Zela, hidrante e bateria. */
  front: { len: ROOM_X * 2, ry: Math.PI, x: 0, z: ROOM_Z },
  /** Esquerda: logo, porta, pilar de madeira e a bancada alta com banquetas. */
  left: { len: ROOM_Z * 2, ry: Math.PI / 2, x: -ROOM_X, z: 0 },
  /** Direita: Nossos Valores, pilar azul e armário de vestiário. */
  right: { len: ROOM_Z * 2, ry: -Math.PI / 2, x: ROOM_X, z: 0 },
};

function buildWall(root: THREE.Object3D, side: Side, holes: Hole[], wallMat: THREE.Material, trimMat: THREE.Material) {
  const { len, ry, x, z } = SIDES[side];
  const g = new THREE.Group();
  g.position.set(x, FLOOR_Y, z);
  g.rotation.y = ry;
  root.add(g);
  const s = new THREE.Shape();
  s.moveTo(-len / 2, 0);
  s.lineTo(len / 2, 0);
  s.lineTo(len / 2, ROOM_H);
  s.lineTo(-len / 2, ROOM_H);
  s.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    p.moveTo(h.u0, Math.max(h.v0, 0.002));
    p.lineTo(h.u1, Math.max(h.v0, 0.002));
    p.lineTo(h.u1, h.v1);
    p.lineTo(h.u0, h.v1);
    p.closePath();
    s.holes.push(p);
    // Espessura da parede no vão
    const depth = 0.16;
    box(g, h.u1 - h.u0, 0.01, depth, wallMat, (h.u0 + h.u1) / 2, h.v1, -depth / 2);
    if (h.v0 > 0.01) box(g, h.u1 - h.u0, 0.01, depth, wallMat, (h.u0 + h.u1) / 2, h.v0, -depth / 2);
    for (const u of [h.u0, h.u1]) box(g, 0.01, h.v1 - h.v0, depth, wallMat, u, (h.v0 + h.v1) / 2, -depth / 2);
  }
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(s), wallMat);
  wall.receiveShadow = true;
  g.add(wall);
  // Rodapé branco, interrompido nas portas
  const cuts = holes.filter((h) => h.v0 < 0.01).sort((a, b) => a.u0 - b.u0);
  let from = -len / 2;
  for (const c of [...cuts, { u0: len / 2, u1: len / 2 }]) {
    if (c.u0 - from > 0.01) box(g, c.u0 - from, 0.07, 0.012, trimMat, (from + c.u0) / 2, 0.035, 0.006);
    from = c.u1;
  }
  return g;
}

// ------------------------------------------------------------------ móveis

function barStool() {
  const g = new THREE.Group();
  const metal = std("#141414", 0.35, 0.6);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.06, 24), std("#1a1a1a", 0.45));
  seat.position.y = 0.74;
  g.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.74, 8), metal);
    leg.position.set(Math.cos(a) * 0.15, 0.37, Math.sin(a) * 0.15);
    leg.rotation.set(Math.sin(a) * -0.08, 0, Math.cos(a) * 0.08);
    g.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.01, 6, 24), metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.28;
  g.add(ring);
  // Encosto
  for (const s of [-1, 1]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.3, 6), metal);
    rod.position.set(s * 0.12, 0.9, 0.16);
    g.add(rod);
  }
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 20, 1, true, -Math.PI / 4, Math.PI / 2), std("#1a1a1a", 0.45));
  back.material.side = THREE.DoubleSide;
  back.position.set(0, 1.0, -0.03);
  g.add(back);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function sofa(width: number) {
  const g = new THREE.Group();
  const fabric = std("#4b4f56", 0.95);
  const cushion = std("#565b63", 0.95);
  const depth = 0.85;
  const arm = 0.16;
  // Base, braços e encosto (o grupo tem o encosto em z = 0, de costas para a parede)
  const base = box(g, width, 0.22, depth, fabric, 0, 0.19, depth / 2);
  base.castShadow = true;
  for (const s of [-1, 1]) box(g, arm, 0.62, depth, fabric, s * (width / 2 - arm / 2), 0.39, depth / 2).castShadow = true;
  box(g, width, 0.5, 0.18, fabric, 0, 0.55, 0.09).castShadow = true;
  // Almofadas de assento e de encosto
  const n = 3;
  const inner = width - arm * 2;
  const cw = inner / n;
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    const seat = box(g, cw - 0.02, 0.14, depth - 0.24, cushion, x, 0.37, 0.18 + (depth - 0.24) / 2 + 0.03);
    seat.castShadow = true;
    const back = box(g, cw - 0.03, 0.36, 0.14, cushion, x, 0.62, 0.25);
    back.rotation.x = -0.12;
  }
  // Pezinhos pretos
  for (const sx of [-1, 1]) {
    for (const sz of [0.06, depth - 0.06]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.08, 8), std("#111", 0.5));
      foot.position.set(sx * (width / 2 - 0.08), 0.04, sz);
      g.add(foot);
    }
  }
  return g;
}

/** Bateria vermelha: bumbo virado para +z (sala), banquinho do baterista em -z (parede). */
function drumKit() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: "#c1121f", roughness: 0.25, metalness: 0.45 });
  const head = std("#f3f1ea", 0.7);
  const chrome = std("#d8dadc", 0.2, 0.95);
  const brass = std("#c9a24a", 0.3, 0.9);
  const black = std("#141414", 0.6);

  const drum = (r: number, h: number) => {
    const d = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), [red, head, head]);
    shell.castShadow = true;
    d.add(shell);
    for (const s of [-1, 1]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.004, 0.006, 6, 32), chrome);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = (s * h) / 2;
      d.add(hoop);
    }
    return d;
  };
  const rod = (x: number, y0: number, y1: number, z: number, r = 0.008) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 8), chrome);
    m.position.set(x, (y0 + y1) / 2, z);
    g.add(m);
    return m;
  };
  const tripod = (x: number, z: number) => {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.32, 6), chrome);
      leg.position.set(x + Math.cos(a) * 0.1, 0.12, z + Math.sin(a) * 0.1);
      leg.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      g.add(leg);
    }
  };
  const cymbal = (x: number, y: number, z: number, r: number, tilt: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.015, r, 0.02, 32), brass);
    c.position.set(x, y, z);
    c.rotation.x = tilt;
    c.castShadow = true;
    g.add(c);
    return c;
  };

  // Bumbo deitado
  const kick = drum(0.27, 0.4);
  kick.rotation.x = Math.PI / 2;
  kick.position.set(0, 0.28, 0.2);
  g.add(kick);
  // Tons em cima do bumbo, inclinados para o baterista
  for (const x of [-0.14, 0.14]) {
    const tom = drum(0.11, 0.17);
    tom.position.set(x, 0.75, 0.08);
    tom.rotation.x = -0.35;
    g.add(tom);
  }
  rod(0, 0.55, 0.68, 0.12);
  // Surdo com três pés
  const floorTom = drum(0.17, 0.3);
  floorTom.position.set(-0.45, 0.5, -0.15);
  g.add(floorTom);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    rod(-0.45 + Math.cos(a) * 0.19, 0, 0.5, -0.15 + Math.sin(a) * 0.19, 0.006);
  }
  // Caixa na estante
  const snare = drum(0.17, 0.13);
  snare.position.set(0.3, 0.62, -0.25);
  snare.rotation.x = -0.12;
  g.add(snare);
  tripod(0.3, -0.25);
  rod(0.3, 0.1, 0.55, -0.25);
  // Chimbal
  tripod(0.58, -0.2);
  rod(0.58, 0.1, 0.98, -0.2);
  cymbal(0.58, 0.9, -0.2, 0.18, 0);
  cymbal(0.58, 0.93, -0.2, 0.18, Math.PI).rotation.x = Math.PI;
  // Ataque e condução
  tripod(-0.2, 0.25);
  rod(-0.2, 0.1, 1.22, 0.25);
  cymbal(-0.2, 1.23, 0.25, 0.22, -0.3);
  tripod(-0.62, 0.15);
  rod(-0.62, 0.1, 1.02, 0.15);
  cymbal(-0.62, 1.03, 0.15, 0.25, -0.2);
  // Banquinho do baterista
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 24), black);
  seat.position.set(0, 0.5, -0.55);
  g.add(seat);
  rod(0, 0.1, 0.46, -0.55, 0.015);
  tripod(0, -0.55);
  // Baquetas em cima da caixa
  for (const s of [-1, 1]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.4, 6), std("#d9b98a", 0.5));
    stick.rotation.set(Math.PI / 2, 0, s * 0.25);
    stick.position.set(0.3 + s * 0.03, 0.7, -0.25);
    g.add(stick);
  }
  return g;
}

/** Porta de armário de academia: chapa preta com as aletas de ventilação em cima e embaixo. */
function lockerDoorTex() {
  return canvasTex(128, 160, (g) => {
    g.fillStyle = "#1b1c1e";
    g.fillRect(0, 0, 128, 160);
    g.fillStyle = "#050505";
    for (const y0 of [14, 124]) {
      for (let i = 0; i < 4; i++) g.fillRect(30, y0 + i * 6, 68, 3);
    }
    g.strokeStyle = "rgba(255,255,255,0.06)";
    g.lineWidth = 2;
    g.strokeRect(3, 3, 122, 154);
  });
}

/**
 * Armário de vestiário preto, do chão, com 2 andares (duas portas por coluna).
 * O grupo tem o fundo em z = 0 (parede) e começa em x = 0, crescendo para +x.
 */
function lockers(length: number) {
  const g = new THREE.Group();
  const body = std("#141416", 0.55, 0.3);
  const doorMat = new THREE.MeshStandardMaterial({ map: lockerDoorTex(), roughness: 0.45, metalness: 0.35 });
  const chrome = std("#c9ccd0", 0.25, 0.9);
  const depth = 0.45;
  const plinth = 0.08;
  const doorH = 0.5;
  const cols = Math.round(length / 0.4);
  const colW = length / cols;
  const height = plinth + doorH * 2 + 0.03;
  // Carcaça
  const carcass = box(g, length, height, depth, body, length / 2, height / 2, depth / 2);
  carcass.castShadow = true;
  carcass.receiveShadow = true;
  for (let c = 0; c < cols; c++) {
    const x = colW * (c + 0.5);
    for (let r = 0; r < 2; r++) {
      const y = plinth + 0.01 + doorH * (r + 0.5);
      box(g, colW - 0.018, doorH - 0.018, 0.02, doorMat, x, y, depth + 0.01);
      // Puxador e fechadura
      box(g, 0.016, 0.07, 0.02, chrome, x + colW / 2 - 0.06, y, depth + 0.03);
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 12), chrome);
      lock.rotation.x = Math.PI / 2;
      lock.position.set(x + colW / 2 - 0.06, y + 0.07, depth + 0.025);
      g.add(lock);
      // Plaquinha do número
      box(g, 0.05, 0.025, 0.005, chrome, x, y + doorH / 2 - 0.09, depth + 0.022);
    }
  }
  return g;
}

/** Porta branca fechada, com almofadas, batente e maçaneta, no grupo de uma parede (u = centro). */
function closedDoor(g: THREE.Group, u: number, trim: THREE.Material) {
  const w = 0.85;
  const h = 2.1;
  const leaf = box(g, w, h, 0.04, std("#f1f0ec", 0.5), u, h / 2, 0.02);
  leaf.receiveShadow = true;
  // Almofadas em baixo-relevo
  const panel = std("#e8e7e2", 0.55);
  box(g, w - 0.2, 0.75, 0.01, panel, u, 0.55, 0.045);
  box(g, w - 0.2, 0.95, 0.01, panel, u, 1.5, 0.045);
  // Batente
  box(g, 0.06, h + 0.06, 0.05, trim, u - w / 2 - 0.03, (h + 0.06) / 2, 0.025);
  box(g, 0.06, h + 0.06, 0.05, trim, u + w / 2 + 0.03, (h + 0.06) / 2, 0.025);
  box(g, w + 0.18, 0.06, 0.05, trim, u, h + 0.03, 0.025);
  // Maçaneta de alavanca
  const metal = std("#c9ccd0", 0.25, 0.9);
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 16), metal);
  rose.rotation.x = Math.PI / 2;
  rose.position.set(u + w / 2 - 0.08, 1.0, 0.046);
  g.add(rose);
  box(g, 0.13, 0.018, 0.018, metal, u + w / 2 - 0.13, 1.0, 0.07);
  box(g, 0.018, 0.018, 0.03, metal, u + w / 2 - 0.08, 1.0, 0.057);
}

/** Bandeira "ZELA REI DELAS": pano preto com coroa dourada, levemente ondulado, pendurado numa haste. */
function zelaFlag() {
  const g = new THREE.Group();
  const W = 1.8;
  const H = 1.1;
  const tex = canvasTex(1024, 626, (c) => {
    c.fillStyle = "#111114";
    c.fillRect(0, 0, 1024, 626);
    // Faixas douradas em cima e embaixo
    c.fillStyle = "#d4a93a";
    c.fillRect(0, 26, 1024, 14);
    c.fillRect(0, 586, 1024, 14);
    // Coroa
    c.save();
    c.translate(512, 150);
    c.fillStyle = "#e5bd4f";
    c.beginPath();
    c.moveTo(-110, 60);
    c.lineTo(-130, -50);
    c.lineTo(-60, 5);
    c.lineTo(0, -75);
    c.lineTo(60, 5);
    c.lineTo(130, -50);
    c.lineTo(110, 60);
    c.closePath();
    c.fill();
    c.fillRect(-112, 66, 224, 22);
    c.fillStyle = "#c62828";
    for (const [x, y] of [[-130, -50], [0, -75], [130, -50]]) {
      c.beginPath();
      c.arc(x, y, 14, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#ffffff";
    c.font = "900 170px Impact, 'Arial Black', sans-serif";
    c.fillText("ZELA", 512, 345);
    c.fillStyle = "#e5bd4f";
    c.font = "900 96px Impact, 'Arial Black', sans-serif";
    c.fillText("REI DELAS", 512, 500);
  });
  const geo = new THREE.PlaneGeometry(W, H, 24, 8);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    // Ondas mais fundas embaixo, onde o pano está solto
    p.setZ(i, 0.06 + Math.sin(x * 5.5) * 0.025 * (0.3 + (H / 2 - y) / H));
  }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
  cloth.position.y = -H / 2 - 0.03;
  g.add(cloth);
  // Haste dourada com ponteiras e o cordão até o prego
  const gold = std("#c9a24a", 0.3, 0.85);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, W + 0.16, 12), gold);
  rod.rotation.z = Math.PI / 2;
  rod.position.z = 0.06;
  g.add(rod);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), gold);
    tip.position.set(s * (W / 2 + 0.08), 0, 0.06);
    g.add(tip);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.36, 4), std("#222"));
    cord.position.set(s * (W / 4), 0.15, 0.025);
    cord.rotation.set(0.1, 0, s * 1.0);
    g.add(cord);
  }
  // Franja dourada embaixo
  for (let i = 0; i < 36; i++) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4), gold);
    const x = -W / 2 + (W * (i + 0.5)) / 36;
    f.position.set(x, -H - 0.065, 0.06 + Math.sin(x * 5.5) * 0.025 * 1.3);
    g.add(f);
  }
  return g;
}

function beanBag(color: string, roughness: number) {
  const geo = new THREE.SphereGeometry(0.42, 32, 20);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + 0.06 * Math.sin(v.x * 11 + v.z * 7) * Math.cos(v.y * 9);
    v.multiplyScalar(n);
    // Achatado em baixo, com a "afundada" de quem sentou em cima
    v.y = v.y < 0 ? v.y * 0.35 : v.y * 0.8 - 0.12 * Math.exp(-(v.x * v.x + v.z * v.z) * 12);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std(color, roughness));
  m.position.y = 0.15;
  m.castShadow = true;
  m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

// ------------------------------------------------------------------ sala

export interface BarView {
  root: THREE.Group;
  /** Luz principal sobre a mesa (sombras das bolas). */
  lamp: THREE.DirectionalLight;
  /** Luminária (escondida quando a câmera sobe acima dela, para não tapar a mesa). */
  fixture: THREE.Group;
  /** Áreas onde dá para andar (mundo, x0 < x1, z0 < z1): sala, vão da porta aberta e pátio. */
  walkable: Rect[];
  /** Pátio lá fora (onde dá para fumar um pod). */
  patio: Rect;
  animate(t: number): void;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Céu em volta de tudo: azul em cima, clareando no horizonte, com umas nuvens. Visto só pelas janelas e portas. */
function skyDome() {
  const tex = canvasTex(1024, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#3f86d6");
    grad.addColorStop(0.35, "#7fb6ea");
    grad.addColorStop(0.5, "#cfe3f2");
    grad.addColorStop(1, "#dfe9ef");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 512);
    // Nuvens: grupos de bolinhas brancas translúcidas
    for (let i = 0; i < 26; i++) {
      const cx = Math.random() * 1024;
      const cy = 60 + Math.random() * 170;
      const n = 5 + Math.floor(Math.random() * 6);
      for (let k = 0; k < n; k++) {
        const r = 10 + Math.random() * 22;
        g.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.35})`;
        g.beginPath();
        g.ellipse(cx + (Math.random() - 0.5) * 90, cy + (Math.random() - 0.5) * 16, r * 1.8, r, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -1;
  return sky;
}

/** Janela de alumínio numa fachada virada para +x (centro em x, z; peitoril a 1 m do chão). */
function buildingWindow(x: number, z: number) {
  const g = new THREE.Group();
  const w = 1.2;
  const h = 1.1;
  const y = 1.0 + h / 2;
  const frame = new THREE.MeshBasicMaterial({ color: "#d4d8db" });
  const glassTex = canvasTex(128, 128, (c) => {
    const grad = c.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, "#8fb4d4");
    grad.addColorStop(0.45, "#2c3e5e");
    grad.addColorStop(1, "#1c2840");
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    // Reflexo do céu
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.beginPath();
    c.moveTo(10, 0);
    c.lineTo(50, 0);
    c.lineTo(0, 70);
    c.lineTo(0, 20);
    c.fill();
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glassTex }));
  glass.rotation.y = Math.PI / 2;
  glass.position.set(0.005, y, 0);
  g.add(glass);
  const t = 0.06;
  box(g, 0.07, t, w + t * 2, frame, 0.03, y + h / 2 + t / 2, 0);
  box(g, 0.07, t, w + t * 2, frame, 0.03, y - h / 2 - t / 2, 0);
  box(g, 0.07, h, t, frame, 0.03, y, w / 2 + t / 2);
  box(g, 0.07, h, t, frame, 0.03, y, -w / 2 - t / 2);
  box(g, 0.05, h, 0.04, frame, 0.03, y, 0);
  // Peitoril
  box(g, 0.14, 0.04, w + 0.25, frame, 0.07, y - h / 2 - t - 0.02, 0);
  g.position.set(x, 0, z);
  return g;
}

/** Bloco de prédio comercial azul com fileiras de janelas: base de x0..x1, z0..z1 (chão em y = 0). */
function blueBuilding(x0: number, x1: number, z0: number, z1: number, plainPlusX = false) {
  const H = 16;
  const W = Math.abs(x1 - x0);
  const D = Math.abs(z1 - z0);
  // Um quadro da fachada = 2 janelas × 2 andares (2,4 m × 6,4 m)
  const tile = (base: string) =>
    canvasTex(256, 512, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 256, 512);
      for (let f = 0; f < 2; f++) {
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.fillRect(0, f * 256, 256, 8);
        for (let c = 0; c < 2; c++) {
          const lit = (f + c) % 3 === 0;
          g.fillStyle = lit ? "#a9c4dc" : "#26355f";
          g.fillRect(c * 128 + 14, f * 256 + 40, 100, 170);
          g.fillStyle = "rgba(255,255,255,0.12)";
          g.fillRect(c * 128 + 14, f * 256 + 40, 35, 170);
        }
      }
    });
  const face = (base: string, width: number) => {
    const t = tile(base);
    t.repeat.set(width / 2.4, H / 6.4);
    return new THREE.MeshBasicMaterial({ map: t });
  };
  const roof = new THREE.MeshBasicMaterial({ color: "#2b3866" });
  // Ordem das faces do BoxGeometry: +x, -x, +y, -y, +z, -z
  const plain = new THREE.MeshBasicMaterial({ color: "#3a4c88" });
  const mats = [plainPlusX ? plain : face("#33447a", D), face("#3d4f8c", D), roof, roof, face("#3d4f8c", W), face("#33447a", W)];
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats);
  b.position.y = H / 2;
  g.add(b);
  // Platibanda e caixa d'água em cima
  const top = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.4, D + 0.2), roof);
  top.position.y = H + 0.2;
  g.add(top);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.6), new THREE.MeshBasicMaterial({ color: "#d9dcdf" }));
  tank.position.set(0, H + 1, 0);
  g.add(tank);
  g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  return g;
}

/**
 * Garagem do lado de fora da janela da frente: muros brancos (como os do pátio), chão de concreto,
 * portão de correr no fundo e o Gol branco plotado da Plasoft estacionado de lado.
 * Coordenadas da parede (x ao longo dela, -z para fora).
 */
function garage(winU0: number, winU1: number) {
  const g = new THREE.Group();
  g.position.z = -0.16;
  const cx = (winU0 + winU1) / 2;
  const u0 = cx - 2.7;
  // Mais comprida para o lado do portão (direita de quem olha de dentro)
  const u1 = cx + 4.2;
  const w = u1 - u0;
  const mid = (u0 + u1) / 2;
  const d = 3.6;
  const wallH = 2.2;
  const t = 0.14;

  const concrete = canvasTex(256, 256, (c) => {
    c.fillStyle = "#b9bab5";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) {
      const v = 150 + Math.random() * 60;
      c.fillStyle = `rgba(${v},${v},${v - 4},0.35)`;
      c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    c.strokeStyle = "rgba(80,80,80,0.35)";
    c.lineWidth = 2;
    c.strokeRect(0, 0, 256, 256);
  }, [w / 1.8, d / 1.8]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: concrete }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(mid, 0.002, -d / 2);
  g.add(floor);
  // Mancha de óleo embaixo do motor
  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), new THREE.MeshBasicMaterial({ color: "#6f706c", transparent: true, opacity: 0.45, depthWrite: false }));
  oil.rotation.x = -Math.PI / 2;
  oil.scale.set(1.4, 1, 1);
  oil.position.set(cx + 1.6, 0.004, -d / 2);
  g.add(oil);

  const lit = new THREE.MeshBasicMaterial({ color: "#e4e8e5" });
  const shade = new THREE.MeshBasicMaterial({ color: "#c9cfcc" });
  const coping = new THREE.MeshBasicMaterial({ color: "#a9b0ad" });
  const farMat = new THREE.MeshBasicMaterial({ color: "#d6dbd8" });
  // Esquerda e fundo: muro liso
  box(g, t, wallH, d, lit, u0 - t / 2, wallH / 2, -d / 2);
  box(g, w + t * 2, wallH, t, farMat, mid, wallH / 2, -d - t / 2);
  box(g, t + 0.04, 0.04, d + 0.04, coping, u0 - t / 2, wallH + 0.02, -d / 2);
  box(g, w + t * 2 + 0.04, 0.04, t + 0.04, coping, mid, wallH + 0.02, -d - t / 2);

  // Direita (na frente do carro): portão de correr de chapa cinza entre dois pedaços de muro
  const gateW = 3.0;
  const gateZ = -d / 2 - 0.05;
  const z0 = gateZ + gateW / 2;
  const z1 = gateZ - gateW / 2;
  box(g, t, wallH, -z0, shade, u1 + t / 2, wallH / 2, z0 / 2);
  box(g, t, wallH, z1 + d + t, shade, u1 + t / 2, wallH / 2, (z1 - d - t) / 2);
  box(g, t + 0.04, 0.04, -z0 + 0.02, coping, u1 + t / 2, wallH + 0.02, z0 / 2);
  box(g, t + 0.04, 0.04, z1 + d + t + 0.02, coping, u1 + t / 2, wallH + 0.02, (z1 - d - t) / 2);
  const gateTex = canvasTex(512, 256, (c) => {
    c.fillStyle = "#6d7378";
    c.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 16) {
      c.fillStyle = "#7e858a";
      c.fillRect(x, 0, 8, 256);
      c.fillStyle = "#5b6064";
      c.fillRect(x + 8, 0, 2, 256);
    }
    c.fillStyle = "#4a4f53";
    c.fillRect(0, 0, 512, 10);
    c.fillRect(0, 246, 512, 10);
  });
  box(g, 0.05, wallH - 0.1, gateW, new THREE.MeshBasicMaterial({ map: gateTex }), u1 + 0.04, (wallH - 0.1) / 2, gateZ);
  // Trilho no chão e puxador
  box(g, 0.06, 0.03, gateW + 0.4, std("#3a3d40", 0.5, 0.5), u1 - 0.02, 0.015, gateZ);
  box(g, 0.04, 0.3, 0.04, std("#2a2a2a", 0.5, 0.5), u1, 1.05, z1 + 0.15);

  // Arandela no muro
  box(g, 0.14, 0.2, 0.08, std("#2a2a2a", 0.5), u0 + 0.02, 1.9, -1.6).rotation.y = Math.PI / 2;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: "#fff6d8" }));
  bulb.position.set(u0 + 0.08, 1.85, -1.6);
  g.add(bulb);

  // O Gol, de lado para a janela, de frente para o portão (direita de quem olha de dentro)
  const car = buildGolCar();
  car.position.set(cx + 0.25, 0, gateZ);
  g.add(car);
  return g;
}

export function buildBar(scene: THREE.Scene): BarView {
  const root = new THREE.Group();
  scene.add(root);
  scene.background = new THREE.Color("#cfe3f2");
  root.add(skyDome());
  scene.fog = null;
  const CEIL = FLOOR_Y + ROOM_H;
  const walkable: Rect[] = [{ x0: -ROOM_X, x1: ROOM_X, z0: -ROOM_Z, z1: ROOM_Z }];
  let patio: Rect = { x0: 0, x1: 0, z0: 0, z1: 0 };

  // Luz: sala clara de escritório + pendente quente em cima da mesa
  root.add(new THREE.HemisphereLight("#ffffff", "#8a7460", 1.25));
  const lamp = new THREE.DirectionalLight("#fff1dc", 2.2);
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

  const glow = new THREE.MeshBasicMaterial({ color: "#fffaf0" });
  // Plafons quadrados no teto
  for (const [x, z] of [
    [-2.8, -1.8],
    [2.8, -1.8],
    [-2.8, 1.6],
    [2.8, 1.6],
  ]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), glow);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(x, CEIL - 0.005, z);
    root.add(panel);
    const p = new THREE.PointLight("#fff6ea", 5, 9, 1.4);
    p.position.set(x, CEIL - 0.3, z);
    root.add(p);
  }

  // Piso e teto
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.45 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  root.add(floor);
  const ceilMat = std("#f2f1ee", 1);
  ceilMat.emissive.set("#e8e6e2");
  ceilMat.emissiveIntensity = 0.45;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = CEIL;
  root.add(ceil);

  const wallMat = std(WALL_COLOR, 0.95);
  const trim = std("#efeeea", 0.6);
  const alu = std("#d9dcdd", 0.35, 0.6);
  const darkAlu = std("#3a3d40", 0.4, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: "#d8eef0", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false });

  // ---------------------------------------------------------------- fundo: porta de vidro para o pátio
  {
    const door: Hole = { u0: 0.9, u1: 3.7, v0: 0, v1: 2.35 };
    const g = buildWall(root, "back", [door], wallMat, trim);
    // Pátio: grama sintética, muros brancos, prédio azul lá no fundo
    const outside = new THREE.Group();
    outside.position.z = -0.16;
    g.add(outside);
    // Pátio fechado: os muros dos lados saem rente às bordas da porta e vão até o muro do fundo
    const yardD = 7;
    const yardW = door.u1 - door.u0;
    const yardX = (door.u0 + door.u1) / 2;
    const wallH = 2.2;
    const wallT = 0.14;
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(yardW + 0.4, yardD + 0.2), new THREE.MeshBasicMaterial({ map: grassTex(), color: "#bfe8cf" }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(yardX, 0.001, -yardD / 2);
    outside.add(grass);
    const shade = new THREE.MeshBasicMaterial({ color: "#c9cfcc" });
    const far = new THREE.MeshBasicMaterial({ color: "#d6dbd8" });
    const coping = new THREE.MeshBasicMaterial({ color: "#a9b0ad" });
    // Esquerda: a fachada do prédio azul. Direita (na sombra) e fundo: muro
    box(outside, wallT, wallH, yardD, shade, door.u1 + wallT / 2, wallH / 2, -yardD / 2);
    box(outside, yardW + wallT, wallH, wallT, far, yardX + wallT / 2, wallH / 2, -yardD - wallT / 2);
    // Pingadeira em cima dos muros
    box(outside, wallT + 0.04, 0.04, yardD + 0.04, coping, door.u1 + wallT / 2, wallH + 0.02, -yardD / 2);
    box(outside, yardW + wallT + 0.04, 0.04, wallT + 0.04, coping, yardX + wallT / 2, wallH + 0.02, -yardD - wallT / 2);
    // Faixa mais escura no pé dos muros (respingo da chuva)
    const dirt = new THREE.MeshBasicMaterial({ color: "#b7bdb9" });
    box(outside, 0.005, 0.12, yardD, dirt, door.u1 - 0.003, 0.06, -yardD / 2);
    box(outside, yardW, 0.12, 0.005, dirt, yardX, 0.06, -yardD + 0.003);
    // Prédio azul do vizinho, em L: a fachada dele é a parede da esquerda do pátio, e ele
    // continua por trás do muro do fundo. Sai do chão e sobe bem alto.
    outside.add(blueBuilding(door.u0 - 6, door.u0, 0, -14, true));
    // Duas janelas na fachada lisa do prédio (viradas para o pátio)
    for (const wz of [-2, -4.6]) outside.add(buildingWindow(door.u0, wz));
    outside.add(blueBuilding(door.u0 - 0.01, 2.6, -yardD - 1.2, -14));
    // Duas folhas de correr de vidro, com perfil de alumínio. A da esquerda fica aberta
    // (correu para trás da outra), para dar para sair no pátio.
    const w = (door.u1 - door.u0) / 2;
    const slide = w * 0.85;
    for (let i = 0; i < 2; i++) {
      const cx = door.u0 + w / 2 + i * w + (i === 0 ? slide : 0);
      const dz = i === 0 ? -0.05 : -0.1;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, door.v1), glass);
      pane.position.set(cx, door.v1 / 2, dz);
      g.add(pane);
      box(g, 0.03, door.v1, 0.03, alu, cx - w / 2 + 0.015, door.v1 / 2, dz);
      box(g, 0.03, door.v1, 0.03, alu, cx + w / 2 - 0.015, door.v1 / 2, dz);
      box(g, w, 0.04, 0.03, alu, cx, door.v1 - 0.02, dz);
      box(g, w, 0.04, 0.03, alu, cx, 0.02, dz);
    }
    box(g, 0.02, 0.3, 0.03, darkAlu, door.u0 + w - 0.06 + slide, 1.05, -0.02);
    // Áreas de andar (a parede do fundo não gira: x local = x do mundo)
    const wallZ = SIDES.back.z;
    const outZ = wallZ - 0.16;
    walkable.push({ x0: door.u0, x1: door.u0 + slide, z0: outZ - 0.4, z1: wallZ + 0.4 });
    patio = { x0: door.u0, x1: door.u1, z0: outZ - yardD, z1: outZ };
    walkable.push(patio);

    // Pilar azul-marinho (igual ao da parede dos valores) e uma porta à esquerda dele
    box(g, 0.7, ROOM_H, 0.3, std(NAVY, 0.9), -0.65, ROOM_H / 2, 0.15);
    closedDoor(g, -1.65, trim);

    // Bandeira "ZELA REI DELAS" entre o canto e essa porta
    {
      const flag = zelaFlag();
      flag.position.set(-3.8, 2.35, 0);
      g.add(flag);
    }
  }

  // ---------------------------------------------------------------- direita: valores, pilar azul e armário
  {
    const g = buildWall(root, "right", [], wallMat, trim);

    // Adesivo "Nossos Valores"
    const values = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.35),
      new THREE.MeshStandardMaterial({ map: valuesTex(), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    values.position.set(-2.9, 1.75, 0.004);
    g.add(values);

    // Pilar azul-marinho
    box(g, 0.7, ROOM_H, 0.3, std(NAVY, 0.9), -1.05, ROOM_H / 2, 0.15);

    // Armário de vestiário preto do pilar azul até o canto da parede do Zela
    {
      const from = -0.7;
      const l = lockers(ROOM_Z - from);
      l.position.x = from;
      g.add(l);
    }
  }

  // ---------------------------------------------------------------- frente: porta, janela, porta-tacos, quadro do Zela, hidrante e bateria
  {
    const win: Hole = { u0: -2.5, u1: -0.8, v0: 1.0, v1: 2.25 };
    const g = buildWall(root, "front", [win], wallMat, trim);

    // Janela entre a porta e o porta-tacos: caixilho branco, vidro, vista do vizinho e a caixa da persiana
    {
      g.add(garage(win.u0, win.u1));
      const cx = (win.u0 + win.u1) / 2;
      const w = win.u1 - win.u0;
      const h = win.v1 - win.v0;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
      pane.position.set(cx, (win.v0 + win.v1) / 2, -0.08);
      g.add(pane);
      const t = 0.045;
      box(g, w, t, 0.06, trim, cx, win.v0 + t / 2, -0.06);
      box(g, w, t, 0.06, trim, cx, win.v1 - t / 2, -0.06);
      box(g, t, h, 0.06, trim, win.u0 + t / 2, (win.v0 + win.v1) / 2, -0.06);
      box(g, t, h, 0.06, trim, win.u1 - t / 2, (win.v0 + win.v1) / 2, -0.06);
      box(g, t, h, 0.06, trim, cx, (win.v0 + win.v1) / 2, -0.06);
      box(g, w, t * 0.8, 0.06, trim, cx, win.v0 + h * 0.32, -0.06);
      box(g, w + 0.1, 0.03, 0.2, trim, cx, win.v0 - 0.015, 0.02);
      box(g, w + 0.2, 0.13, 0.11, std("#2b2d30", 0.6), cx, win.v1 + 0.08, 0.055);
    }



    const wash = new THREE.PointLight("#fff1dc", 3, 5, 1.5);
    wash.position.set(1.2, ROOM_H - 0.5, 0.8);
    g.add(wash);

    // Bateria vermelha no chão, na frente do hidrante
    {
      const kit = drumKit();
      kit.position.set(4.25, 0, 0.95);
      g.add(kit);
    }

    // Hidrante: nicho branco com a caixa vermelha, e o extintor ao lado (ponta direita da parede)
    box(g, 0.62, 0.86, 0.1, std("#f1f0ec", 0.6), 4.45, 1.3, 0.05);
    box(g, 0.5, 0.72, 0.06, std("#c8161d", 0.45), 4.45, 1.3, 0.12);
    const seal = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), std("#2a2a2a", 0.4));
    seal.position.set(4.45, 1.36, 0.151);
    g.add(seal);
    const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 16), std("#c8161d", 0.35, 0.2));
    ext.position.set(3.95, 0.55, 0.1);
    g.add(ext);
    box(g, 0.025, 0.08, 0.025, std("#222", 0.5), 3.95, 0.82, 0.1);


    // Porta-tacos de parede, à esquerda do quadro do Zela, com os tacos em pé
    {
      const rack = new THREE.Group();
      rack.position.set(0.45, 0, 0);
      g.add(rack);
      const frame = std("#161616", 0.5);
      box(rack, 0.36, 0.05, 0.1, frame, 0, 0.92, 0.05);
      box(rack, 0.36, 0.05, 0.08, frame, 0, 1.55, 0.04);
      for (const s of [-1, 1]) box(rack, 0.04, 0.68, 0.08, frame, s * 0.16, 1.24, 0.04);
      for (let i = 0; i < 6; i++) {
        const x = -0.125 + i * 0.05;
        const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.55, 10), std(i % 2 ? "#2a1810" : "#3b2416", 0.4));
        butt.position.set(x, 1.22, 0.06);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.012, 0.92, 10), std("#d9b98a", 0.45));
        shaft.position.set(x, 1.955, 0.06);
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.02, 8), std("#f2f2f2", 0.5));
        tip.position.set(x, 2.425, 0.06);
        rack.add(butt, shaft, tip);
      }
    }

    // Sofá embaixo do porta-tacos e do quadro do Zela
    {
      const so = sofa(2.1);
      so.position.set(0.95, 0, 0.02);
      g.add(so);
    }

    // Quadro com a foto do Zela: funcionário do mês
    {
      const W = 0.75;
      const H = 1.33;
      const u = 1.4;
      const y = 1.85;
      box(g, W + 0.12, H + 0.12, 0.05, std("#c9a54a", 0.35, 0.7), u, y, 0.025);
      const photoMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
      new THREE.TextureLoader().load("/fotos/zela.jpeg", (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        photoMat.map = t;
        photoMat.needsUpdate = true;
      });
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), photoMat);
      photo.position.set(u, y, 0.052);
      g.add(photo);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.2),
        new THREE.MeshStandardMaterial({
          map: canvasTex(512, 112, (c) => {
            c.fillStyle = "#2b2b2b";
            c.fillRect(0, 0, 512, 112);
            c.fillStyle = "#e5c15a";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.font = "bold 42px 'Trebuchet MS', sans-serif";
            c.fillText("FUNCIONÁRIO DO MÊS", 256, 40);
            c.font = "italic 30px 'Trebuchet MS', sans-serif";
            c.fillText("Zelazowki • O mais safado!", 256, 84);
          }),
          metalness: 0.4,
          roughness: 0.4,
        }),
      );
      plate.position.set(u, y - H / 2 - 0.2, 0.01);
      g.add(plate);
    }

    // Porta fechada (igual às outras) no canto, ao lado do armário
    closedDoor(g, -4.325, trim);
  }

  // ---------------------------------------------------------------- esquerda: logo, porta, pilar de madeira e a bancada alta
  {
    const g = buildWall(root, "left", [], wallMat, trim);

    // Logo da Plasoft num quadro
    {
      box(g, 1.9, 0.9, 0.04, std("#2b3a52", 0.5), -3.0, 1.8, 0.02);
      const logoMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true });
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), logoMat);
      logo.position.set(-3.0, 1.8, 0.045);
      g.add(logo);
      new THREE.TextureLoader().load("/brand/plasoft-logo-white.png", (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        logoMat.map = t;
        logoMat.needsUpdate = true;
        const img = t.image as HTMLImageElement;
        const aspect = img.width / img.height || 4;
        logo.scale.set(Math.min(1.7, 0.7 * aspect), Math.min(0.7, 1.7 / aspect), 1);
      });
    }

    // Porta fechada entre a bancada e o canto da porta de vidro
    closedDoor(g, 2.9, trim);

    // Conjunto da bancada (pilar, tampos, pendentes e banquetas), puxado para perto da bateria
    const bar = new THREE.Group();
    bar.position.x = -1.8;
    g.add(bar);
    // Pilar revestido de ripas de madeira, no meio da bancada e um pouco à frente dela
    const PILLAR_U = 1.15;
    const PILLAR_W = 0.5;
    const PILLAR_D = 0.72;
    {
      const tex = slatTex();
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
      box(bar, PILLAR_W, ROOM_H, PILLAR_D, m, PILLAR_U, ROOM_H / 2, PILLAR_D / 2);
    }

    // Bancada alta branca, com as pontas descendo até o chão
    {
      const white = std("#f4f4f2", 0.35);
      const u0 = -0.6;
      const u1 = 2.9;
      // Dois tampos, um de cada lado do pilar, encostados nele
      for (const [a, b] of [
        [u0, PILLAR_U - PILLAR_W / 2],
        [PILLAR_U + PILLAR_W / 2, u1],
      ]) {
        const top = box(bar, b - a, 0.06, 0.58, white, (a + b) / 2, 1.05, 0.31);
        top.castShadow = true;
      }
      for (const u of [u0 + 0.03, u1 - 0.03]) box(bar, 0.06, 1.05, 0.58, white, u, 0.525, 0.31);
      // Pendentes tubulares pretos
      for (const u of [0.2, 2.1, 2.65]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, ROOM_H - 2.45, 4), std("#111"));
        cord.position.set(u, (ROOM_H + 2.45) / 2, 0.55);
        bar.add(cord);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 16), std("#111", 0.4, 0.4));
        tube.position.set(u, 2.2, 0.55);
        bar.add(tube);
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), glow);
        bulb.rotation.x = Math.PI / 2;
        bulb.position.set(u, 1.949, 0.55);
        bar.add(bulb);
      }
      for (const u of [-0.25, 2.45]) {
        const s = barStool();
        s.position.set(u, 0, 0.85);
        bar.add(s);
      }
    }

  }

  // ---------------------------------------------------------------- pufes no canto do pátio
  {
    const black = beanBag("#151515", 0.3);
    black.position.set(ROOM_X - 1.9, FLOOR_Y, -ROOM_Z + 0.55);
    black.rotation.y = 0.4;
    root.add(black);
    const yellow = beanBag("#f0b11d", 0.65);
    yellow.position.set(ROOM_X - 0.55, FLOOR_Y, -ROOM_Z + 1.25);
    yellow.rotation.y = -0.3;
    yellow.scale.setScalar(1.1);
    root.add(yellow);
  }

  // ---------------------------------------------------------------- pendente preto em cima da mesa
  const fixture = new THREE.Group();
  root.add(fixture);
  {
    const lampY = 1.0;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * (Math.PI / 2);
      pts.push(new THREE.Vector2(0.025 + Math.sin(a) * 0.3, Math.cos(a) * 0.24));
    }
    // A LatheGeometry vira as faces para dentro: a casca preta usa o verso, o interior a frente
    const shellMat = std("#141414", 0.55, 0.3);
    shellMat.side = THREE.BackSide;
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), shellMat);
    shell.position.y = lampY;
    fixture.add(shell);
    const inner = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshBasicMaterial({ color: "#e9a35c" }));
    inner.scale.setScalar(0.99);
    inner.position.y = lampY;
    fixture.add(inner);
    const diffuser = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshBasicMaterial({ color: "#fff3da" }));
    diffuser.rotation.x = Math.PI / 2;
    diffuser.position.y = lampY + 0.03;
    fixture.add(diffuser);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 16), std("#141414", 0.5, 0.3));
    cap.position.y = lampY + 0.26;
    fixture.add(cap);
    const cordLen = CEIL - (lampY + 0.29);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, cordLen, 6), std("#111"));
    cord.position.y = lampY + 0.29 + cordLen / 2;
    fixture.add(cord);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), std("#141414", 0.5));
    rose.position.y = CEIL - 0.015;
    fixture.add(rose);
  }

  return {
    root,
    lamp,
    fixture,
    walkable,
    patio,
    animate() {},
  };
}
