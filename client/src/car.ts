/**
 * Hatch compacto branco (estilo Gol G6) plotado com a marca da Plasoft, estacionado na garagem.
 * Coordenadas: comprimento em x (frente = +x), largura em z, chão em y = 0. ~3,9 m × 1,65 m.
 */
import * as THREE from "three";

const WIDTH = 1.58;
const CABIN_W = 1.36;
const FRONT_AXLE = 1.2;
const REAR_AXLE = -1.27;
const WHEEL_R = 0.3;
const ARCH_R = 0.37;

function std(color: string, roughness = 0.5, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function boxAt(parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function extrude(shape: THREE.Shape, depth: number, mat: THREE.Material, bevel = 0.03) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, mat);
}

/** Quadrilátero de vidro numa aresta inclinada do perfil (para-brisa e vigia), largura em z. */
function slopeGlass(ax: number, ay: number, bx: number, by: number, width: number, mat: THREE.Material, inset = 0.06) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  // Normal apontando para fora da cabine (para cima)
  let nx = -uy;
  let ny = ux;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const off = 0.035;
  const p0 = [ax + ux * inset + nx * off, ay + uy * inset + ny * off];
  const p1 = [bx - ux * inset + nx * off, by - uy * inset + ny * off];
  const hz = width / 2;
  const pos = new Float32Array([p0[0], p0[1], -hz, p1[0], p1[1], -hz, p1[0], p1[1], hz, p0[0], p0[1], hz]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Faixa da plotagem: ondas azul-marinho e vermelha como o "S" do logo. */
function stripeTex() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2e3a52";
  g.beginPath();
  g.moveTo(0, 128);
  g.bezierCurveTo(300, 120, 600, 20, 1024, 40);
  g.lineTo(1024, 128);
  g.closePath();
  g.fill();
  g.fillStyle = "#ee2a32";
  g.beginPath();
  g.moveTo(0, 128);
  g.bezierCurveTo(320, 128, 640, 70, 1024, 84);
  g.lineTo(1024, 128);
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wheel(x: number, z: number) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.19, 28), std("#171717", 0.9));
  tyre.rotation.x = Math.PI / 2;
  g.add(tyre);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.195, 20), std("#c3c7cc", 0.3, 0.8));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 12), std("#555", 0.4, 0.6));
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  // Raios do aro
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.2), std("#8e939a", 0.35, 0.7));
    spoke.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.002);
    spoke.rotation.z = a;
    g.add(spoke);
  }
  g.position.set(x, WHEEL_R, z);
  return g;
}

export function buildGolCar(): THREE.Group {
  const car = new THREE.Group();
  const white = std("#f3f4f1", 0.28, 0.1);
  const glass = std("#1b222a", 0.08, 0.4);
  glass.side = THREE.DoubleSide;
  const black = std("#151515", 0.7);
  const chrome = std("#d8dbde", 0.2, 0.9);

  // ---------------------------------------------------------------- lataria (perfil lateral extrudado)
  const body = new THREE.Shape();
  body.moveTo(-1.93, 0.45);
  body.lineTo(-1.92, 0.3);
  body.lineTo(REAR_AXLE - ARCH_R, 0.3);
  body.absarc(REAR_AXLE, 0.3, ARCH_R, Math.PI, 0, true);
  body.lineTo(-0.8, 0.24);
  body.lineTo(0.72, 0.24);
  body.lineTo(FRONT_AXLE - ARCH_R, 0.3);
  body.absarc(FRONT_AXLE, 0.3, ARCH_R, Math.PI, 0, true);
  body.lineTo(1.88, 0.3);
  body.lineTo(1.95, 0.42);
  body.lineTo(1.96, 0.6);
  body.quadraticCurveTo(1.95, 0.74, 1.76, 0.78);
  body.lineTo(0.95, 0.9);
  body.lineTo(-1.82, 0.95);
  body.quadraticCurveTo(-1.95, 0.94, -1.94, 0.78);
  body.lineTo(-1.93, 0.45);
  const lower = extrude(body, WIDTH - 0.06, white);
  car.add(lower);

  // Cabine
  const cabin = new THREE.Shape();
  cabin.moveTo(0.95, 0.9);
  cabin.lineTo(0.08, 1.4);
  cabin.quadraticCurveTo(-0.6, 1.47, -1.5, 1.43);
  cabin.lineTo(-1.78, 1.18);
  cabin.lineTo(-1.83, 0.95);
  cabin.lineTo(0.95, 0.9);
  const cab = extrude(cabin, CABIN_W - 0.04, white, 0.02);
  car.add(cab);

  // Vidros laterais (um recorte por dentro da cabine), colunas B pretas
  const side = new THREE.Shape();
  side.moveTo(0.78, 0.99);
  side.lineTo(0.06, 1.35);
  side.quadraticCurveTo(-0.6, 1.4, -1.42, 1.37);
  side.lineTo(-1.64, 1.12);
  side.lineTo(-1.66, 1.0);
  side.lineTo(0.78, 0.99);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.ShapeGeometry(side), glass);
    win.position.z = s * (CABIN_W / 2 + 0.003);
    car.add(win);
    boxAt(car, 0.07, 0.4, 0.01, black, -0.42, 1.18, s * (CABIN_W / 2 + 0.006));
    boxAt(car, 0.05, 0.36, 0.01, black, -1.12, 1.18, s * (CABIN_W / 2 + 0.006));
  }
  car.add(slopeGlass(0.95, 0.9, 0.08, 1.4, CABIN_W - 0.12, glass));
  car.add(slopeGlass(-1.5, 1.43, -1.78, 1.18, CABIN_W - 0.16, glass, 0.04));

  // ---------------------------------------------------------------- frente e traseira
  // Faróis, grade e para-choque
  for (const s of [-1, 1]) {
    const lamp = boxAt(car, 0.12, 0.11, 0.34, std("#e9eef2", 0.1, 0.6), 1.9, 0.68, s * 0.52);
    lamp.rotation.z = -0.35;
    boxAt(car, 0.06, 0.16, 0.24, std("#b3121b", 0.3), -1.96, 0.8, s * 0.56);
    // Retrovisor
    boxAt(car, 0.16, 0.1, 0.14, black, 0.78, 1.0, s * (WIDTH / 2 + 0.06));
    // Maçaneta
    boxAt(car, 0.14, 0.03, 0.02, black, 0.18, 0.86, s * (WIDTH / 2 + 0.01));
    boxAt(car, 0.14, 0.03, 0.02, black, -0.82, 0.88, s * (WIDTH / 2 + 0.01));
  }
  boxAt(car, 0.05, 0.08, 0.66, black, 1.97, 0.66, 0);
  boxAt(car, 0.05, 0.16, 1.0, black, 1.97, 0.42, 0);
  boxAt(car, 0.02, 0.11, 0.38, std("#ffffff", 0.6), 1.99, 0.42, 0);
  boxAt(car, 0.02, 0.11, 0.38, std("#ffffff", 0.6), -1.97, 0.58, 0);
  boxAt(car, 0.06, 0.1, 1.2, black, -1.95, 0.38, 0);
  boxAt(car, 0.03, 0.03, 0.4, chrome, -1.96, 0.72, 0);

  // Rodas
  for (const x of [FRONT_AXLE, REAR_AXLE]) for (const s of [-1, 1]) car.add(wheel(x, s * (WIDTH / 2 - 0.09)));
  // Caixa de roda escura (não dá para ver através do carro)
  for (const x of [FRONT_AXLE, REAR_AXLE]) boxAt(car, ARCH_R * 2 - 0.04, 0.32, WIDTH - 0.4, black, x, 0.48, 0);

  // ---------------------------------------------------------------- plotagem da Plasoft
  const stripe = new THREE.MeshBasicMaterial({ map: stripeTex(), transparent: true });
  const logoMat = new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, roughness: 0.35 });
  new THREE.TextureLoader().load("/brand/plasoft-logo.png", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    logoMat.map = t;
    logoMat.needsUpdate = true;
  });
  const sideZ = (WIDTH - 0.06) / 2 + 0.032;
  for (const s of [-1, 1]) {
    // Logo nas portas
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), logoMat);
    logo.position.set(-0.32, 0.6, s * sideZ);
    if (s < 0) logo.rotation.y = Math.PI;
    car.add(logo);
    // Faixa na parte de baixo, entre as rodas
    const st = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.2), stripe);
    st.position.set(-0.04, 0.33, s * (sideZ + 0.001));
    if (s < 0) st.rotation.y = Math.PI;
    car.add(st);
  }
  // Logo no capô e na tampa traseira
  const hood = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), logoMat);
  hood.rotation.order = "YXZ";
  hood.rotation.set(-Math.PI / 2 + 0.147, Math.PI / 2, 0);
  hood.position.set(1.38, 0.875, 0);
  car.add(hood);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.22), logoMat);
  back.rotation.y = -Math.PI / 2;
  back.position.set(-1.975, 0.82, 0);
  car.add(back);

  car.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  return car;
}
