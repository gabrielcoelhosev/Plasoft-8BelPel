/**
 * Galeria de pilotos (só para desenvolvimento): http://localhost:5173/preview.html
 * Mostra todos os karts lado a lado e os retratos usados no menu.
 * Parâmetros: ?view=front|back|side|close  ?spin=1
 */
import * as THREE from "three";
import { CHARACTERS } from "@plasoft/shared";
import { animateShield, animateSmoke, buildKart, CHASE_CAMERA } from "./kartModel";
import { portrait } from "./portraits";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "front";
const spin = params.get("spin") === "1";
/** ?focus=N: close no rosto do piloto N (0 = primeiro). ?yaw=graus gira o piloto. */
const focus = params.has("focus") ? Number(params.get("focus")) : -1;
const yaw = (Number(params.get("yaw")) || 0) * (Math.PI / 180);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#8fc6ff");
scene.add(new THREE.HemisphereLight("#ffffff", "#5a7a3a", 1.4));
const sun = new THREE.DirectionalLight("#ffffff", 2);
sun.position.set(10, 20, 14);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -20;
sun.shadow.camera.right = sun.shadow.camera.top = 20;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: "#5d5f66" }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const karts = CHARACTERS.map((c, i) => {
  const k = buildKart(c.id, c.name, false);
  k.root.position.x = (i - (CHARACTERS.length - 1) / 2) * 3.6;
  k.root.rotation.y = yaw;
  scene.add(k.root);
  return k;
});

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
function placeCamera() {
  if (focus >= 0) {
    const x = (focus - (CHARACTERS.length - 1) / 2) * 3.6;
    camera.position.set(x, 2.9, 3.4);
    camera.lookAt(x, 2.45, 0);
    camera.fov = 30;
    camera.updateProjectionMatrix();
    return;
  }
  if (view === "chase") {
    // Mesma câmera do jogo, atrás do kart do meio
    // ?only=N põe a câmera atrás do piloto N
    const i = params.has("only") ? Number(params.get("only")) : 2;
    const x = (i - (CHARACTERS.length - 1) / 2) * 3.6;
    camera.position.set(x, CHASE_CAMERA.height, -CHASE_CAMERA.back);
    camera.lookAt(x, CHASE_CAMERA.lookHeight, CHASE_CAMERA.lookAhead);
    camera.fov = 70;
    camera.updateProjectionMatrix();
    return;
  }
  if (view === "solo") {
    // ?view=solo&only=N: só o veículo N, de 3/4 pela frente (use ?yaw= para girar)
    const i = params.has("only") ? Number(params.get("only")) : 0;
    const x = (i - (CHARACTERS.length - 1) / 2) * 3.6;
    camera.position.set(x + 4.2, 2.6, 5.2);
    camera.lookAt(x, 0.9, 0);
    camera.fov = 38;
    camera.updateProjectionMatrix();
    return;
  }
  if (view === "back") camera.position.set(0, 5, -16);
  else if (view === "side") camera.position.set(-20, 4, 6);
  else if (view === "close") camera.position.set(0, 3.2, 5.5);
  else camera.position.set(0, 5, 16);
  camera.lookAt(0, view === "close" ? 2.6 : 1.6, 0);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
placeCamera();

const box = document.getElementById("portraits")!;
for (const c of CHARACTERS) {
  const f = document.createElement("figure");
  f.innerHTML = `<img src="${portrait(c.id)}" alt=""><figcaption>${c.name}</figcaption>`;
  box.appendChild(f);
}

/** ?faces=1: os rostos de todos lado a lado (um viewport por piloto). */
const faces = params.get("faces") === "1";
if (faces) box.style.display = "none";
const faceCam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

/** ?smoke=1: mostra a nuvem do narguilé em todos. */
const smokeOn = params.get("smoke") === "1";
/** ?shield=1: todos vestidos com a camisinha (escudo). */
const shieldOn = params.get("shield") === "1";

renderer.setAnimationLoop((t) => {
  for (const k of karts) k.animate?.(t / 1000, 0);
  if (smokeOn) for (const k of karts) {
    k.smokeCloud.visible = true;
    animateSmoke(k.smokeCloud, t / 1000, 1);
  }
  if (shieldOn) for (const k of karts) {
    k.shield.visible = true;
    animateShield(k.shield, t / 1000);
  }
  if (spin) for (const k of karts) k.root.rotation.y = t / 1500 + yaw;
  if (!faces) {
    renderer.setScissorTest(false);
    renderer.render(scene, camera);
    return;
  }
  const n = CHARACTERS.length;
  renderer.setScissorTest(true);
  const only = params.has("only") ? Number(params.get("only")) : -1;
  const list = only >= 0 ? [only] : CHARACTERS.map((_, i) => i);
  const w2 = innerWidth / list.length;
  faceCam.aspect = w2 / innerHeight;
  faceCam.updateProjectionMatrix();
  list.forEach((idx, i) => {
    const w = w2;
    const x = (idx - (n - 1) / 2) * 3.6;
    faceCam.position.set(x, 2.7, 6.2);
    faceCam.lookAt(x, 2.2, 0);
    renderer.setViewport(i * w, 0, w, innerHeight);
    renderer.setScissor(i * w, 0, w, innerHeight);
    renderer.render(scene, faceCam);
  });
});
