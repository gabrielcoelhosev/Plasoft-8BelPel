/**
 * Visualizar pista (só para desenvolvimento): http://localhost:5173/trackview.html
 * Monta o cenário de uma pista com alguns karts parados e põe a câmera num ponto da volta.
 * Parâmetros: ?track=lages  &at=0.785 (fração da volta)  &cam=chase|aerial|side|map  &lat=0 (deslocamento lateral)
 */
import * as THREE from "three";
import { buildTrack, CHARACTERS, getTrackDef, pointAt } from "@plasoft/shared";
import { buildKart, CHASE_CAMERA } from "./kartModel";
import { buildWorld } from "./world";

const params = new URLSearchParams(location.search);
const track = buildTrack(getTrackDef(params.get("track") ?? undefined));
const at = Number(params.get("at") ?? 0);
const lat = Number(params.get("lat") ?? 0);
const cam = params.get("cam") ?? "chase";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const world = buildWorld(scene, track);
const camera = new THREE.PerspectiveCamera(70, 1, 0.5, 2000);

// Karts parados à frente da câmera (como num pelotão)
const d0 = at * track.length;
CHARACTERS.slice(0, 5).forEach((c, i) => {
  const p = pointAt(track, d0 + 10 + i * 7, ((i % 3) - 1) * 5);
  const k = buildKart(c.id, c.name, false);
  k.root.position.set(p.x, track.heights[p.index], p.z);
  k.root.rotation.y = p.heading;
  scene.add(k.root);
});

function place() {
  const p = pointAt(track, d0, lat);
  const y = track.heights[p.index];
  const fx = Math.sin(p.heading);
  const fz = Math.cos(p.heading);
  if (cam === "map") {
    const xs = track.points.map((q) => q.x);
    const zs = track.points.map((q) => q.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    camera.position.set(cx, 520, cz + 260);
    camera.lookAt(cx, 0, cz);
  } else if (cam === "aerial") {
    camera.position.set(p.x - fx * 45, y + 40, p.z - fz * 45);
    camera.lookAt(p.x + fx * 30, y, p.z + fz * 30);
  } else if (cam === "side") {
    camera.position.set(p.x + fz * 60, y + 12, p.z - fx * 60);
    camera.lookAt(p.x, y + 3, p.z);
  } else {
    camera.position.set(p.x - fx * CHASE_CAMERA.back, y + CHASE_CAMERA.height, p.z - fz * CHASE_CAMERA.back);
    camera.lookAt(p.x + fx * CHASE_CAMERA.lookAhead, y + CHASE_CAMERA.lookHeight, p.z + fz * CHASE_CAMERA.lookAhead);
  }
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
place();
renderer.setAnimationLoop((t) => {
  world.update(t / 1000, []);
  renderer.render(scene, camera);
});
