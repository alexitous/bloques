// Criaturas: cerdos (pasivos, dan chuletas) y zombis (de noche y en cuevas, atacan al jugador).
import * as THREE from 'three';
import { B, SHADOW, SOLID } from './blocks';
import { I } from './items';
import { Body } from './player';
import type { World } from './world';
import { H } from './world';

export type MobType = 'pig' | 'zombie';

const SH = [0.8, 0.8, 1, 0.55, 0.9, 0.9].map((s) => s ** 2.2);
function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const col: number[] = [];
  for (let i = 0; i < 24; i++) { const s = SH[Math.floor(i / 4)]; col.push(c.r * s, c.g * s, c.b * s); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface MobCtx {
  player: number[] | null;       // pies del jugador si es atacable
  day: number;                   // 0 noche .. 1 día
  attack(dmg: number, mob: Mob): void;
  light(x: number, y: number, z: number): number; // multiplicador lineal
}

export class Mob extends Body {
  yaw = Math.random() * Math.PI * 2;
  wishYaw = this.yaw;
  health: number;
  group = new THREE.Group();
  mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  legs: THREE.Object3D[] = [];
  arms: THREE.Object3D[] = [];
  walk = 0; aiT = 0; moving = false; hurtT = 0; deathT = -1; attackCD = 0; panicT = 0; burnT = 0; armSwing = 0;

  constructor(public type: MobType, x: number, y: number, z: number) {
    super(type === 'pig' ? 0.45 : 0.3, type === 'pig' ? 0.9 : 1.95);
    this.p = [x, y, z];
    this.health = type === 'pig' ? 10 : 20;
    const add = (g: THREE.BufferGeometry, parent: THREE.Object3D = this.group) => { const m = new THREE.Mesh(g, this.mat); parent.add(m); return m; };
    const pivot = (x: number, y: number, z: number) => { const o = new THREE.Group(); o.position.set(x, y, z); this.group.add(o); return o; };
    if (type === 'pig') {
      add(box(0.62, 0.5, 0.95, '#f0a5a2', 0, 0.63, 0.05));
      add(box(0.5, 0.5, 0.5, '#f2adaa', 0, 0.8, -0.6));
      add(box(0.26, 0.18, 0.06, '#e07c78', 0, 0.72, -0.88));
      for (const s of [-1, 1]) {
        add(box(0.09, 0.09, 0.02, '#ffffff', s * 0.15, 0.9, -0.86));
        add(box(0.045, 0.09, 0.02, '#111111', s * 0.175, 0.9, -0.865));
      }
      for (const [lx, lz] of [[-0.18, -0.3], [0.18, -0.3], [-0.18, 0.38], [0.18, 0.38]]) {
        const pv = pivot(lx, 0.38, lz); add(box(0.2, 0.38, 0.2, '#e8999a', 0, -0.19, 0), pv); this.legs.push(pv);
      }
    } else {
      for (const s of [-1, 1]) { const pv = pivot(s * 0.125, 0.75, 0); add(box(0.25, 0.75, 0.25, '#3b3f9e', 0, -0.375, 0), pv); this.legs.push(pv); }
      add(box(0.5, 0.75, 0.25, '#2a9a9a', 0, 1.125, 0));
      add(box(0.5, 0.5, 0.5, '#5f8f3e', 0, 1.75, 0));
      for (const s of [-1, 1]) add(box(0.11, 0.06, 0.02, '#101810', s * 0.11, 1.76, -0.255));
      add(box(0.16, 0.05, 0.02, '#3f6a28', 0, 1.6, -0.255));
      for (const s of [-1, 1]) {
        const pv = pivot(s * 0.375, 1.4, 0); add(box(0.25, 0.75, 0.25, '#5f8f3e', 0, -0.3, 0), pv);
        pv.rotation.x = Math.PI / 2; this.arms.push(pv);
      }
    }
  }

  hurt(dmg: number, from: number[] | null) {
    if (this.deathT >= 0) return;
    this.health -= dmg;
    this.hurtT = 0.35;
    if (from) {
      const dx = this.p[0] - from[0], dz = this.p[2] - from[2], l = Math.hypot(dx, dz) || 1;
      this.v[0] = (dx / l) * 7; this.v[2] = (dz / l) * 7; this.v[1] = 5.5;
    }
    if (this.type === 'pig') this.panicT = 5;
    if (this.health <= 0) this.deathT = 0;
  }

  /** Devuelve true cuando hay que retirarla. */
  update(dt: number, w: World, ctx: MobCtx): boolean {
    const p = this.p, v = this.v;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.attackCD -= dt; this.panicT -= dt; this.armSwing = Math.max(0, this.armSwing - dt * 3);
    if (this.deathT >= 0) {
      this.deathT += dt;
      this.group.rotation.z = Math.min(1, this.deathT / 0.45) * Math.PI / 2;
      this.mat.color.setRGB(1, 0.3, 0.3);
      return this.deathT > 0.9;
    }
    let speed = 0;
    const pl = ctx.player;
    let chasing = false;
    if (this.type === 'zombie' && pl) {
      const dx = pl[0] - p[0], dz = pl[2] - p[2], dist = Math.hypot(dx, dz);
      if (dist < 22 && Math.abs(pl[1] - p[1]) < 10) {
        chasing = true;
        this.wishYaw = Math.atan2(-dx, -dz);
        speed = dist > 1.0 ? 2.5 : 0;
        if (dist < 1.6 && Math.abs(pl[1] - p[1]) < 1.7 && this.attackCD <= 0) { ctx.attack(3, this); this.attackCD = 1; this.armSwing = 1; }
      }
    }
    if (!chasing) {
      this.aiT -= dt;
      if (this.aiT <= 0 || (this.panicT > 0 && this.aiT > 1)) {
        this.moving = Math.random() < (this.panicT > 0 ? 1 : 0.55);
        this.wishYaw = Math.random() * Math.PI * 2;
        this.aiT = this.panicT > 0 ? 0.8 + Math.random() : 2 + Math.random() * 4;
      }
      if (this.moving) speed = this.panicT > 0 ? 3.2 : this.type === 'pig' ? 1.1 : 1.3;
    }
    let dy = this.wishYaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 6);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const k = 1 - Math.exp(-(this.onGround ? 10 : 2) * dt);
    if (this.hurtT <= 0.2) { v[0] += (fx * speed - v[0]) * k; v[2] += (fz * speed - v[2]) * k; }
    this.inWater = w.getBlock(p[0], p[1] + 0.3, p[2]) === B.WATER;
    if (this.inWater) { v[1] = Math.min(v[1] + 20 * dt, 2); }
    else v[1] = Math.max(-50, v[1] - 32 * dt);
    if (this.hitWall && this.onGround && speed > 0) v[1] = 8.2;
    const ox = p[0], oz = p[2];
    this.integrate(dt, w);
    if (this.landed > 3.5) this.hurt(Math.floor(this.landed - 3), null);
    this.landed = 0;
    // al sol los zombis arden
    if (this.type !== 'zombie' || ctx.day <= 0.55) this.burnT = 0;
    else {
      const hx = Math.floor(p[0]), hy = Math.floor(p[1] + 1.7), hz = Math.floor(p[2]);
      let exposed = true;
      for (let y = hy + 1; y < H && exposed; y++) if (SHADOW[w.getBlock(hx, y, hz)]) exposed = false;
      if (exposed) { this.burnT += dt; if (this.burnT >= 1) { this.burnT = 0.01; this.hurt(1, null); } } else this.burnT = 0;
    }
    // animación
    this.walk += Math.hypot(p[0] - ox, p[2] - oz) * 5;
    const sw = Math.sin(this.walk) * 0.7;
    this.legs.forEach((l, i) => (l.rotation.x = i % 2 ? sw : -sw));
    this.arms.forEach((a, i) => (a.rotation.x = Math.PI / 2 - this.armSwing * 0.9 + (i ? 1 : -1) * sw * 0.15));
    this.group.position.set(p[0], p[1], p[2]);
    this.group.rotation.y = this.yaw;
    const l = ctx.light(p[0], p[1] + this.h * 0.7, p[2]);
    if (this.hurtT > 0) this.mat.color.setRGB(Math.max(l, 0.6), l * 0.25, l * 0.25);
    else if (this.burnT > 0.6) this.mat.color.setRGB(Math.max(l, 0.8), l * 0.55, l * 0.2);
    else this.mat.color.setScalar(l);
    return p[1] < -20;
  }
}

export class MobManager {
  list: Mob[] = [];
  private spawnT = 0;
  constructor(private scene: THREE.Scene, private world: World) {}

  spawn(type: MobType, x: number, y: number, z: number): Mob | null {
    const m = new Mob(type, x, y, z);
    if (m.collides(this.world)) return null;
    this.list.push(m);
    this.scene.add(m.group);
    return m;
  }
  private removeAt(i: number) { this.scene.remove(this.list[i].group); this.list[i].mat.dispose(); this.list.splice(i, 1); }
  clear(type?: MobType) { for (let i = this.list.length - 1; i >= 0; i--) if (!type || this.list[i].type === type) this.removeAt(i); }

  /** Rayo contra las criaturas vivas. */
  raycast(o: number[], d: number[], maxD: number): { mob: Mob; t: number } | null {
    let best: { mob: Mob; t: number } | null = null;
    for (const m of this.list) {
      if (m.deathT >= 0) continue;
      const t = m.rayHit(o, d, maxD);
      if (t >= 0 && (!best || t < best.t)) best = { mob: m, t };
    }
    return best;
  }

  update(dt: number, ctx: MobCtx & { center: number[]; hostile: boolean; ready(x: number, z: number): boolean; drop(id: number, n: number, x: number, y: number, z: number): void; poof(x: number, y: number, z: number): void }) {
    const c = ctx.center;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      const far = Math.hypot(m.p[0] - c[0], m.p[2] - c[2]);
      if (far > 110 || (m.type === 'zombie' && !ctx.hostile)) { this.removeAt(i); continue; }
      if (!ctx.ready(m.p[0], m.p[2])) continue;   // chunk sin cargar: congelada
      const wasAlive = m.deathT < 0;
      if (m.update(dt, this.world, ctx)) {
        if (!wasAlive || m.deathT >= 0) {
          ctx.poof(m.p[0], m.p[1] + 0.5, m.p[2]);
          if (m.type === 'pig') ctx.drop(I.PORK_RAW, 1 + Math.floor(Math.random() * 3), m.p[0], m.p[1] + 0.5, m.p[2]);
          else {
            const n = Math.floor(Math.random() * 3);
            if (n) ctx.drop(I.ROTTEN_FLESH, n, m.p[0], m.p[1] + 0.5, m.p[2]);
            if (Math.random() < 0.03) ctx.drop(I.IRON_INGOT, 1, m.p[0], m.p[1] + 0.5, m.p[2]);
          }
        }
        this.removeAt(i);
      }
    }
    // aparición
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 1;
    const pigs = this.list.filter((m) => m.type === 'pig').length;
    const zombies = this.list.length - pigs;
    const w = this.world;
    const tryAt = (minD: number, maxD: number) => {
      const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD);
      const x = Math.floor(c[0] + Math.cos(a) * d), z = Math.floor(c[2] + Math.sin(a) * d);
      return ctx.ready(x, z) ? [x, z] : null;
    };
    if (pigs < 7 && Math.random() < 0.5) {
      const q = tryAt(20, 48);
      if (q) {
        const y = w.surface(q[0], q[1]);
        if (w.getBlock(q[0], y, q[1]) === B.GRASS) {
          const n = 1 + Math.floor(Math.random() * 3);
          for (let k = 0; k < n; k++) this.spawn('pig', q[0] + 0.5 + k * 0.7, y + 1, q[1] + 0.5);
        }
      }
    }
    if (ctx.hostile && zombies < 7) {
      const q = tryAt(18, 40);
      if (!q) return;
      if (ctx.day < 0.3 && Math.random() < 0.6) {
        const y = w.surface(q[0], q[1]), top = w.getBlock(q[0], y, q[1]);
        if (SOLID[top] && top !== B.LEAVES && ctx.light(q[0] + 0.5, y + 1.5, q[1] + 0.5) < 0.1) this.spawn('zombie', q[0] + 0.5, y + 1, q[1] + 0.5);
      } else if (Math.random() < 0.35) {
        // cuevas: buscar hueco oscuro bajo la superficie
        const top = w.surface(q[0], q[1]);
        for (let tries = 0; tries < 6; tries++) {
          const y = 5 + Math.floor(Math.random() * Math.max(1, top - 12));
          if (SOLID[w.getBlock(q[0], y - 1, q[1])] && !w.getBlock(q[0], y, q[1]) && !w.getBlock(q[0], y + 1, q[1])
            && ctx.light(q[0] + 0.5, y + 1, q[1] + 0.5) < 0.03) { this.spawn('zombie', q[0] + 0.5, y, q[1] + 0.5); break; }
        }
      }
    }
  }
}
