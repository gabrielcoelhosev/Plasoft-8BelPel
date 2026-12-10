/**
 * Vitrine 3D do piloto selecionado (menu e lobby): o kart com o piloto girando.
 * Um único renderizador que é movido para o container da tela visível.
 */
import * as THREE from "three";
import { getCharacter } from "@plasoft/shared";
import { buildKart, type KartView } from "./kartModel";

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let turntable: THREE.Group;
let current: { id: string; view: KartView } | null = null;
let angle = -0.6;
/** Quando troca de piloto, dá uma "pulada" no giro para chamar atenção. */
let pop = 0;
let lastT = 0;
let running = false;
let dragging = false;
let dragX = 0;

function init() {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = "showcase-canvas";

  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#ffffff", "#7a8aa0", 1.5));
  const key = new THREE.DirectionalLight("#ffffff", 2);
  key.position.set(4, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -4;
  key.shadow.camera.right = key.shadow.camera.top = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#bcd4ff", 1);
  rim.position.set(-5, 4, -6);
  scene.add(rim);

  // Pedestal redondo
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.5, 0.3, 48),
    new THREE.MeshStandardMaterial({ color: "#dfe6f2", roughness: 0.6 }),
  );
  base.position.y = -0.15;
  base.receiveShadow = true;
  scene.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.06, 8, 64), new THREE.MeshStandardMaterial({ color: "#2f7be6" }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);
  const shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(2.35, 48), new THREE.ShadowMaterial({ opacity: 0.25 }));
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0.005;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  turntable = new THREE.Group();
  scene.add(turntable);

  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 3.6, 9.5);
  camera.lookAt(0, 1.55, 0);

  // Arrastar com o mouse/dedo gira na mão
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => {
    dragging = true;
    dragX = e.clientX;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    angle += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  });
  const stop = () => (dragging = false);
  el.addEventListener("pointerup", stop);
  el.addEventListener("pointercancel", stop);
  return true;
}

/** Coloca a vitrine dentro do container e mostra o piloto. */
export function showcase(container: HTMLElement, characterId: string) {
  if (!init() || !renderer) return;
  if (renderer.domElement.parentElement !== container) container.prepend(renderer.domElement);

  const ch = getCharacter(characterId);
  if (current?.id !== ch.id) {
    if (current) turntable.remove(current.view.root);
    const view = buildKart(ch.id, ch.name, false);
    view.nameTag.visible = false;
    view.root.traverse((o) => (o.castShadow = true));
    turntable.add(view.root);
    current = { id: ch.id, view };
    pop = 1;
  }
  const label = container.querySelector<HTMLElement>(".showcase-name");
  if (label) {
    label.textContent = ch.name;
    label.style.background = ch.kartColor;
  }
  const num = container.querySelector<HTMLElement>(".showcase-number");
  if (num) num.textContent = `Kart nº ${ch.number}`;

  if (!running) {
    running = true;
    lastT = performance.now();
    requestAnimationFrame(loop);
  }
}

/** Afasta a câmera o suficiente para o kart inteiro caber, girando, em qualquer formato de tela. */
function fitCamera() {
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const byWidth = 2.55 / (half * camera.aspect);
  const byHeight = 2.4 / half;
  const dist = Math.max(byWidth, byHeight);
  camera.position.set(0, 1.4 + dist * 0.28, dist);
  // Mira um pouco abaixo do centro do boneco: o kart fica mais pra cima, longe do nome
  camera.lookAt(0, 0.9, 0);
}

function loop(t: number) {
  if (!renderer) return;
  const canvas = renderer.domElement;
  // Para quando o container some (entrou na corrida)
  if (!canvas.isConnected || canvas.offsetParent === null) {
    running = false;
    return;
  }
  const dt = Math.min(0.05, (t - lastT) / 1000);
  lastT = t;

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w && h && (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio()))) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitCamera();
  }

  if (!dragging) angle += dt * (0.9 + pop * 6);
  pop = Math.max(0, pop - dt * 1.6);
  turntable.rotation.y = angle;
  current?.view.animate?.(t / 1000, 0);
  turntable.position.y = Math.sin(pop * Math.PI) * 0.35;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
