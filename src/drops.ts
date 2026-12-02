// Objetos tirados en el suelo: caen, giran y el jugador los recoge al acercarse.
import * as THREE from 'three';
import { B, SOLID } from './blocks';
import type { Stack } from './inventory';
import type { ItemMeshes } from './itemmesh';
import type { WorldLike } from './player';

export interface Drop { st: Stack; p: number[]; v: number[]; age: number; delay: number; mesh: THREE.Mesh }

export class Drops {
  list: Drop[] = [];
  constructor(private scene: THREE.Scene, private meshes: ItemMeshes) {}

  spawn(st: Stack, x: number, y: number, z: number, v?: number[], delay = 0.5) {
    if (st.n <= 0) return;
    const mesh = new THREE.Mesh(this.meshes.geometry(st.id), this.meshes.material(st.id));
    mesh.scale.setScalar(this.meshes.flat(st.id) ? 0.42 : 0.26);
    this.scene.add(mesh);
    this.list.push({ st: { ...st }, p: [x, y, z], v: v ?? [(Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3], age: 0, delay, mesh });
    if (this.list.length > 200) this.remove(0);
  }

  private remove(i: number) { this.scene.remove(this.list[i].mesh); this.list.splice(i, 1); }
  clear() { while (this.list.length) this.remove(0); }

  /** give(stack) devuelve lo que no cupo; onPick se llama al recoger algo. */
  update(dt: number, w: WorldLike, player: number[] | null, give: (st: Stack) => number, onPick: () => void) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i], p = d.p, v = d.v;
      d.age += dt;
      if (d.age > 300) { this.remove(i); continue; }
      // recogida
      if (player && d.age > d.delay) {
        const dx = player[0] - p[0], dy = player[1] + 0.8 - (p[1] + 0.25), dz = player[2] - p[2];
        const dist = Math.hypot(dx, dy, dz), hd = Math.hypot(dx, dz);
        if (hd < 1.2 && p[1] > player[1] - 0.7 && p[1] < player[1] + 2.2) {
          const left = give(d.st);
          if (left < d.st.n) onPick();
          if (left <= 0) { this.remove(i); continue; }
          d.st.n = left;
        } else if (dist < 2.6) {
          const k = 9 / dist;
          v[0] = dx * k * 0.5; v[1] = dy * k * 0.5; v[2] = dz * k * 0.5;
        }
      }
      // física sencilla
      const inWater = w.getBlock(p[0], p[1] + 0.1, p[2]) === B.WATER;
      v[1] = inWater ? Math.min(v[1] + 14 * dt, 1.2) : v[1] - 20 * dt;
      const nx = p[0] + v[0] * dt, nz = p[2] + v[2] * dt;
      if (SOLID[w.getBlock(nx, p[1] + 0.1, p[2])]) v[0] *= -0.2; else p[0] = nx;
      if (SOLID[w.getBlock(p[0], p[1] + 0.1, nz)]) v[2] *= -0.2; else p[2] = nz;
      const ny = p[1] + v[1] * dt;
      if (v[1] < 0 && SOLID[w.getBlock(p[0], ny, p[2])]) {
        p[1] = Math.floor(ny) + 1; v[1] = 0;
        const f = Math.pow(0.02, dt); v[0] *= f; v[2] *= f;
      } else p[1] = ny;
      if (SOLID[w.getBlock(p[0], p[1] + 0.05, p[2])]) p[1] = Math.floor(p[1] + 0.05) + 1;
      d.mesh.position.set(p[0], p[1] + 0.22 + Math.sin(d.age * 2.5) * 0.06, p[2]);
      d.mesh.rotation.y = d.age * 1.6;
    }
  }
}
