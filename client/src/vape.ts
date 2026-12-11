/**
 * Pod (vape) no pátio: na câmera livre, lá fora, aparece o pod na mão. Apertando F dá um pega:
 * o pod sobe até a boca, a luzinha acende e depois sai aquela nuvem de vapor.
 */
import * as THREE from "three";

const INHALE = 1.3;
const EXHALE = 1.4;
const PUFF_LIFE = 3.6;
const MAX_PUFFS = 90;

type State = "idle" | "inhale" | "exhale";

interface Puff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  size: number;
}

function softDot() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildPod() {
  const g = new THREE.Group();
  // Corpo: degradê roxo/azul metálico
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#7b2cff");
  grad.addColorStop(0.5, "#c040ff");
  grad.addColorStop(1, "#2a8cff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.075, 0.012), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.6 }));
  g.add(body);
  // Bocal preto em cima
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.008), new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.4 }));
  tip.position.y = 0.046;
  g.add(tip);
  // Tanque transparente com o líquido
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.0125), new THREE.MeshStandardMaterial({ color: "#ff5fa8", transparent: true, opacity: 0.75, roughness: 0.1 }));
  tank.position.y = 0.03;
  g.add(tank);
  // Luzinha que acende quando puxa
  const ledMat = new THREE.MeshBasicMaterial({ color: "#3a1a4a" });
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.003, 12), ledMat);
  led.position.set(0, -0.022, 0.0065);
  g.add(led);
  return { root: g, ledMat };
}

export class Vape {
  private pod = buildPod();
  private state: State = "idle";
  private t = 0;
  private shown = 0;
  private puffs: Puff[] = [];
  private tex = softDot();
  private spawnAcc = 0;
  /** Quantos pegas já deu. */
  hits = 0;

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    camera.add(this.pod.root);
    this.pod.root.visible = false;
  }

  get busy() {
    return this.state !== "idle";
  }

  /** Texto para a dica na tela (null = esconder). */
  prompt(available: boolean): string | null {
    if (this.state === "inhale") return "Puxando… 😮‍💨";
    if (this.state === "exhale") return "Fffffff… 💨";
    if (!available) return null;
    return this.hits ? `F — dar outro pega no pod 💨 (${this.hits})` : "F — dar um pega no pod 💨";
  }

  update(dt: number, available: boolean, pressed: boolean) {
    if (pressed && available && this.state === "idle") {
      this.state = "inhale";
      this.t = 0;
    }
    this.t += dt;
    if (this.state === "inhale" && this.t >= INHALE) {
      this.state = "exhale";
      this.t = 0;
      this.hits++;
    } else if (this.state === "exhale" && this.t >= EXHALE) {
      this.state = "idle";
      this.t = 0;
    }

    // Pod aparece/some na mão com uma transição
    const want = available || this.state !== "idle" ? 1 : 0;
    this.shown += (want - this.shown) * Math.min(1, dt * 8);
    const p = this.pod.root;
    p.visible = this.shown > 0.02;
    // Mão: perto da boca puxando, embaixo à direita no resto
    const k = this.state === "inhale" ? Math.min(1, this.t / 0.35) : this.state === "exhale" ? Math.max(0, 1 - this.t / 0.4) : 0;
    const e = k * k * (3 - 2 * k);
    const hidden = (1 - this.shown) * 0.15;
    p.position.set(0.1 * (1 - e) + 0.01 * e, -0.11 + 0.035 * e - hidden, -0.26 + 0.07 * e);
    p.rotation.set(0.25 + 0.75 * e, -0.35 * (1 - e), 0.2 * (1 - e) - 0.15 * e);
    this.pod.ledMat.color.set(this.state === "inhale" ? "#ff3df5" : "#3a1a4a");

    // Vapor saindo da boca enquanto solta
    if (this.state === "exhale" && this.t < EXHALE * 0.85) {
      this.spawnAcc += dt * 40 * (1 - this.t / EXHALE);
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        this.spawn();
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const f = this.puffs[i];
      f.age += dt;
      if (f.age >= PUFF_LIFE) {
        this.scene.remove(f.sprite);
        f.sprite.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      // Desacelera e sobe devagar
      f.vel.multiplyScalar(Math.exp(-dt * 1.6));
      f.vel.y += dt * 0.08;
      f.sprite.position.addScaledVector(f.vel, dt);
      const a = f.age / PUFF_LIFE;
      const s = f.size * (0.25 + a * 2.2);
      f.sprite.scale.set(s, s, s);
      f.sprite.material.opacity = 0.75 * Math.min(1, f.age * 6) * (1 - a) ** 1.3;
    }
  }

  private spawn() {
    if (this.puffs.length >= MAX_PUFFS) return;
    const cam = this.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, cam.up).normalize();
    const pos = cam.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 0.12).add(new THREE.Vector3(0, -0.07, 0));
    const vel = fwd
      .clone()
      .multiplyScalar(0.9 + Math.random() * 0.5)
      .addScaledVector(right, (Math.random() - 0.5) * 0.4)
      .add(new THREE.Vector3(0, 0.05 + Math.random() * 0.15, 0));
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
    sprite.position.copy(pos);
    this.scene.add(sprite);
    this.puffs.push({ sprite, vel, age: 0, size: 0.18 + Math.random() * 0.14 });
  }
}
