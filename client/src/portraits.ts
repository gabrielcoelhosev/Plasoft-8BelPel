/**
 * Retratos dos pilotos (para menu, lobby e HUD), renderizados a partir do próprio
 * modelo 3D da caricatura. Gerados uma vez e guardados como data URL.
 */
import * as THREE from "three";
import { CHARACTERS, getCharacter } from "@plasoft/shared";
import { buildDriver } from "./caricature";

const cache = new Map<string, string>();

function renderAll(size = 256) {
  const canvas = document.createElement("canvas");
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return; // sem WebGL: o menu mostra só a cor do kart
  }
  renderer.setSize(size, size, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#ffffff", "#8a7a6a", 1.6));
  const key = new THREE.DirectionalLight("#ffffff", 1.8);
  key.position.set(2, 3, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#ffffff", 0.8);
  rim.position.set(-3, 2, -2);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

  for (const ch of CHARACTERS) {
    const d = buildDriver(ch);
    scene.add(d.root);
    camera.position.set(1.1, d.headY + 0.35, 4.6);
    camera.lookAt(0, d.headY - 0.12, 0);
    renderer.render(scene, camera);
    cache.set(ch.id, canvas.toDataURL("image/png"));
    scene.remove(d.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
}

/** URL da imagem do piloto (string vazia se não deu para renderizar). */
export function portrait(id: string): string {
  if (!cache.size) renderAll();
  return cache.get(getCharacter(id).id) ?? "";
}
