/**
 * Câmera livre em primeira pessoa: andar pelo bar enquanto espera a vez.
 * - WASD / setas andam, mouse olha (clique trava o mouse; Esc solta), Shift corre.
 * - Colisão simples em 2D: só anda dentro das áreas liberadas (sala, vão da porta, pátio),
 *   desviando da mesa e dos móveis (caixas dos meshes do cenário).
 */
import * as THREE from "three";
import { HALF_L, HALF_W } from "@plasoft/shared";
import { FLOOR_Y } from "./table3d";
import type { Rect } from "./bar3d";

const EYE = 1.62;
const RADIUS = 0.22;
const WALK = 1.6;
const RUN = 3.2;
/** Borda de madeira da mesa (tabela + trilho). */
const TABLE_X = HALF_L + 0.2;
const TABLE_Z = HALF_W + 0.2;

interface Box2 {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export class FreeCam {
  active = false;
  private x = 0;
  private z = 0;
  private yaw = 0;
  private pitch = 0;
  private bob = 0;
  private colliders: Box2[] = [];
  private areas: Box2[];

  constructor(
    private canvas: HTMLCanvasElement,
    sceneRoot: THREE.Object3D,
    walkable: Rect[],
  ) {
    // Áreas encolhidas pelo raio do corpo. A primeira é a sala e a última o pátio; o vão da porta
    // (no meio) só encolhe em x, para emendar uma na outra.
    this.areas = walkable.map((r, i) => ({
      x0: r.x0 + RADIUS + 0.05,
      x1: r.x1 - RADIUS - 0.05,
      z0: r.z0 + (i === 0 ? RADIUS + 0.05 : i === walkable.length - 1 ? RADIUS : 0),
      z1: r.z1 - (i === 0 ? RADIUS + 0.05 : i === walkable.length - 1 ? RADIUS : 0),
    }));
    this.colliders.push({ x0: -TABLE_X, x1: TABLE_X, z0: -TABLE_Z, z1: TABLE_Z });
    // Móveis: tudo que fica na altura do corpo e não é parede/chão (peças grandes ficam de fora)
    sceneRoot.updateMatrixWorld(true);
    const b = new THREE.Box3();
    sceneRoot.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const mat = mesh.material as THREE.Material;
      if (mat && !Array.isArray(mat) && mat.transparent && mat.opacity < 0.5) return;
      b.setFromObject(mesh);
      if (b.isEmpty()) return;
      if (b.min.y > FLOOR_Y + 1.3 || b.max.y < FLOOR_Y + 0.25) return;
      const w = b.max.x - b.min.x;
      const d = b.max.z - b.min.z;
      if (w > 3 || d > 3) return;
      this.colliders.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z });
    });
  }

  /** Posição atual (x, z) no mundo. */
  get position() {
    return { x: this.x, z: this.z };
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  enter(from: THREE.Camera) {
    this.active = true;
    const dir = new THREE.Vector3();
    from.getWorldDirection(dir);
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = 0;
    this.x = from.position.x;
    this.z = from.position.z;
    this.resolve();
  }

  exit() {
    this.active = false;
    if (this.locked) document.exitPointerLock();
  }

  requestLock() {
    if (!this.locked) this.canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0025;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - dy * 0.0025));
  }

  /** forward/strafe em -1..1. */
  update(dt: number, forward: number, strafe: number, run: boolean, cam: THREE.PerspectiveCamera) {
    const len = Math.hypot(forward, strafe);
    if (len > 0) {
      const sp = ((run ? RUN : WALK) * dt) / len;
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      // Direita = frente girada -90° (olhando de cima, y para cima)
      this.x += (fx * forward - fz * strafe) * sp;
      this.z += (fz * forward + fx * strafe) * sp;
      this.resolve();
      this.bob += dt * (run ? 13 : 9);
    }
    const y = FLOOR_Y + EYE + (len > 0 ? Math.sin(this.bob) * 0.025 : 0);
    cam.position.set(this.x, y, this.z);
    const cp = Math.cos(this.pitch);
    cam.lookAt(this.x + Math.sin(this.yaw) * cp, y + Math.sin(this.pitch), this.z + Math.cos(this.yaw) * cp);
  }

  /** Empurra para fora das paredes e dos móveis. */
  private resolve() {
    for (let iter = 0; iter < 3; iter++) {
      for (const c of this.colliders) {
        const nx = Math.max(c.x0, Math.min(c.x1, this.x));
        const nz = Math.max(c.z0, Math.min(c.z1, this.z));
        const dx = this.x - nx;
        const dz = this.z - nz;
        const d = Math.hypot(dx, dz);
        if (d >= RADIUS) continue;
        if (d > 1e-6) {
          this.x = nx + (dx / d) * RADIUS;
          this.z = nz + (dz / d) * RADIUS;
        } else {
          // Dentro da caixa: sai pelo lado mais perto
          const opts = [
            [c.x0 - RADIUS - this.x, 0],
            [c.x1 + RADIUS - this.x, 0],
            [0, c.z0 - RADIUS - this.z],
            [0, c.z1 + RADIUS - this.z],
          ].sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - (Math.abs(b[0]) + Math.abs(b[1])));
          this.x += opts[0][0];
          this.z += opts[0][1];
        }
      }
      this.clampToAreas();
    }
  }

  /** Fica dentro de alguma área de andar: se saiu de todas, volta para o ponto mais perto. */
  private clampToAreas() {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const a of this.areas) {
      const x = Math.max(a.x0, Math.min(a.x1, this.x));
      const z = Math.max(a.z0, Math.min(a.z1, this.z));
      const d = (x - this.x) ** 2 + (z - this.z) ** 2;
      if (d === 0) return;
      if (d < bestD) {
        bestD = d;
        best = [x, z];
      }
    }
    if (best) [this.x, this.z] = best;
  }
}
