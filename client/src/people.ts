/**
 * Jogadores em 3D: a caricatura do Superkart (cabeção) sentada num banquinho alto de bar,
 * segurando o taco. Usado na vitrine do menu e em volta da mesa.
 *
 * Coordenadas do boneco: +z é a frente, origem no chão, embaixo do banquinho.
 */
import * as THREE from "three";
import type { CharacterDef } from "@plasoft/shared";
import { buildDriver } from "./caricature";
import { buildCueModel } from "./cues";

/** Escala da caricatura em relação ao boneco do kart. */
export const PERSON_SCALE = 0.5;
/** Altura do assento do banquinho. */
export const STOOL_HEIGHT = 0.66;

export interface PersonView {
  root: THREE.Group;
  head: THREE.Group;
  nameTag: THREE.Sprite;
  /** Taco na mão (escondido quando é a vez dele: o taco "de verdade" fica na mesa). */
  cue: THREE.Group;
  animate(t: number, active: boolean): void;
}

function stool(color: string) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#9aa0a8", metalness: 0.8, roughness: 0.3 });
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.07, 24), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  seat.position.y = STOOL_HEIGHT - 0.035;
  seat.castShadow = true;
  g.add(seat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, STOOL_HEIGHT - 0.06, 10), metal);
  pole.position.y = (STOOL_HEIGHT - 0.06) / 2;
  g.add(pole);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 24), metal);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = STOOL_HEIGHT * 0.38;
  g.add(ring);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.03, 24), metal);
  base.position.y = 0.015;
  base.castShadow = true;
  g.add(base);
  return g;
}

/** Plaquinha com o nome em cima da cabeça. */
export function makeNameTag(text: string, bg: string, bot: boolean): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 112;
  const g = c.getContext("2d")!;
  g.font = "bold 52px 'Trebuchet MS', sans-serif";
  const label = bot ? `${text} 🤖` : text;
  const w = Math.min(500, g.measureText(label).width + 56);
  const x0 = (512 - w) / 2;
  g.fillStyle = "rgba(0,0,0,0.55)";
  g.beginPath();
  g.roundRect(x0 + 4, 14, w, 84, 30);
  g.fill();
  g.fillStyle = bg;
  g.strokeStyle = "#111";
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(x0, 8, w, 84, 30);
  g.fill();
  g.stroke();
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 256, 52, 470);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(0.8, 0.175, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Taco temático segurado na vertical, encostado no ombro (ponta pra cima). */
function handCue(characterId: string) {
  const g = new THREE.Group();
  const model = buildCueModel(characterId);
  model.rotation.z = Math.PI / 2;
  model.position.y = 0.96;
  g.add(model);
  return g;
}

export function buildPerson(ch: CharacterDef, name: string, bot: boolean): PersonView {
  const root = new THREE.Group();
  root.add(stool(ch.color));

  // Mãos juntas na frente do peito, como quem segura o taco
  const driver = buildDriver(ch, new THREE.Vector3(0, 0.62, 0.62));
  driver.root.scale.setScalar(PERSON_SCALE);
  driver.root.position.y = STOOL_HEIGHT;
  driver.root.traverse((o) => (o.castShadow = true));
  root.add(driver.root);

  const cue = handCue(ch.id);
  cue.position.set(0.04, STOOL_HEIGHT + 0.31, 0.31);
  cue.rotation.set(-0.12, 0, -0.18);
  root.add(cue);

  const nameTag = makeNameTag(name, ch.color, bot);
  nameTag.position.y = STOOL_HEIGHT + (driver.headY + 0.95) * PERSON_SCALE;
  root.add(nameTag);

  const head = driver.head;
  const baseY = head.position.y;
  const phase = Math.random() * 10;
  return {
    root,
    head,
    nameTag,
    cue,
    animate(t, active) {
      // Respira e mexe a cabeça; na vez dele, olha mais para a mesa
      const k = t + phase;
      head.position.y = baseY + Math.sin(k * 2.1) * 0.02;
      head.rotation.y = Math.sin(k * 0.7) * (active ? 0.08 : 0.25);
      head.rotation.z = Math.sin(k * 1.3) * 0.04;
      head.rotation.x = active ? 0.18 : Math.sin(k * 0.5) * 0.05;
    },
  };
}
