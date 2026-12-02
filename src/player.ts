// Cuerpos con física de cajas (jugador y criaturas): gravedad, colisiones por ejes, nado y vuelo.
import { B, SOLID } from './blocks';

export interface WorldLike { getBlock(x: number, y: number, z: number): number }
export interface MoveInput { f: number; r: number; jump: boolean; down: boolean; sprint: boolean }

export const PW = 0.3, PH = 1.8, EYE = 1.62, JUMP_V = 8.7;

export class Body {
  p = [0, 80, 0];
  v = [0, 0, 0];
  onGround = false; hitWall = false; inWater = false;
  /** distancia de la última caída al tocar suelo (la consume quien la use) */
  landed = 0;
  protected peakY = 0;
  protected airborne = false;
  sneaking = false;
  constructor(public hw = PW, public h = PH) {}

  collides(w: WorldLike): boolean {
    const p = this.p, e = 1e-4, hw = this.hw;
    for (let y = Math.floor(p[1] + e); y <= Math.floor(p[1] + this.h - e); y++)
      for (let z = Math.floor(p[2] - hw + e); z <= Math.floor(p[2] + hw - e); z++)
        for (let x = Math.floor(p[0] - hw + e); x <= Math.floor(p[0] + hw - e); x++)
          if (SOLID[w.getBlock(x, y, z)]) return true;
    return false;
  }

  /** Integra la velocidad con subpasos y resuelve colisiones. */
  protected integrate(dt: number, w: WorldLike, noFall = false) {
    const p = this.p, v = this.v;
    const wasGround = this.onGround;
    const dist = Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.35)), sdt = dt / n;
    this.onGround = false; this.hitWall = false;
    for (let i = 0; i < n; i++) {
      this.moveAxis(1, v[1] * sdt, w);
      this.moveAxis(0, v[0] * sdt, w, wasGround);
      this.moveAxis(2, v[2] * sdt, w, wasGround);
    }
    // seguimiento de caída
    if (this.onGround || this.inWater || noFall) {
      if (this.airborne && this.onGround && !this.inWater && !noFall) this.landed = Math.max(0, this.peakY - p[1]);
      this.airborne = false; this.peakY = p[1];
    } else {
      if (!this.airborne) { this.airborne = true; this.peakY = p[1]; }
      this.peakY = Math.max(this.peakY, p[1]);
    }
  }

  protected moveAxis(a: number, d: number, w: WorldLike, wasGround = false) {
    if (d === 0) return;
    const p = this.p, e = 1e-4, hw = this.hw;
    const prev = p[a];
    p[a] += d;
    // agacharse evita caer por los bordes
    if (a !== 1 && this.sneaking && wasGround) {
      p[1] -= 0.6;
      const support = this.collides(w);
      p[1] += 0.6;
      if (!support) { p[a] = prev; this.v[a] = 0; return; }
    }
    let hit = false, best = d > 0 ? Infinity : -Infinity;
    for (let y = Math.floor(p[1] + e); y <= Math.floor(p[1] + this.h - e); y++)
      for (let z = Math.floor(p[2] - hw + e); z <= Math.floor(p[2] + hw - e); z++)
        for (let x = Math.floor(p[0] - hw + e); x <= Math.floor(p[0] + hw - e); x++) {
          if (!SOLID[w.getBlock(x, y, z)]) continue;
          hit = true;
          const c = a === 0 ? x : a === 1 ? y : z;
          best = d > 0 ? Math.min(best, c) : Math.max(best, c);
        }
    if (!hit) return;
    const lo = a === 1 ? 0 : hw, hi = a === 1 ? this.h : hw;
    p[a] = d > 0 ? best - hi : best + 1 + lo;
    this.v[a] = 0;
    if (a === 1 && d < 0) this.onGround = true;
    if (a !== 1) this.hitWall = true;
  }

  /** ¿Se solapa la caja con el bloque (x,y,z)? */
  overlaps(x: number, y: number, z: number): boolean {
    const p = this.p, hw = this.hw;
    return p[0] + hw > x && p[0] - hw < x + 1 && p[1] + this.h > y && p[1] < y + 1 && p[2] + hw > z && p[2] - hw < z + 1;
  }

  /** Intersección rayo-caja: distancia o -1. */
  rayHit(o: number[], d: number[], maxD: number): number {
    const p = this.p, hw = this.hw;
    const mn = [p[0] - hw, p[1], p[2] - hw], mx = [p[0] + hw, p[1] + this.h, p[2] + hw];
    let t0 = 0, t1 = maxD;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < mn[a] || o[a] > mx[a]) return -1; continue; }
      let ta = (mn[a] - o[a]) / d[a], tb = (mx[a] - o[a]) / d[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) return -1;
    }
    return t0;
  }
}

export class Player extends Body {
  yaw = 0; pitch = 0;
  flying = false; eyeInWater = false;
  autoJump = false; sprinting = false; canSprint = true;
  walked = 0;
  jumps = 0;   // saltos dados (para el hambre)

  update(dt: number, inp: MoveInput, w: WorldLike) {
    const p = this.p, v = this.v;
    let f = Math.max(-1, Math.min(1, inp.f)), r = Math.max(-1, Math.min(1, inp.r));
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = -sy * f + cy * r, wz = -cy * f - sy * r;
    this.inWater = w.getBlock(p[0], p[1] + 0.4, p[2]) === B.WATER;
    this.eyeInWater = w.getBlock(p[0], p[1] + EYE, p[2]) === B.WATER;
    this.sprinting = inp.sprint && f > 0.3 && (this.canSprint || this.flying);
    this.sneaking = !this.flying && inp.down && !this.inWater;
    const speed = this.flying ? (this.sprinting ? 21 : 10.9) : this.inWater ? 3 : this.sprinting ? 5.6 : this.sneaking ? 1.4 : 4.3;
    const acc = this.flying ? 8 : this.onGround ? 18 : this.inWater ? 6 : 5;
    const k = 1 - Math.exp(-acc * dt);
    v[0] += (wx * speed - v[0]) * k;
    v[2] += (wz * speed - v[2]) * k;
    if (this.flying) {
      const ty = ((inp.jump ? 1 : 0) - (inp.down ? 1 : 0)) * speed * 0.75;
      v[1] += (ty - v[1]) * k;
    } else if (this.inWater) {
      v[1] -= 12 * dt;
      v[1] *= Math.exp(-2.5 * dt);
      if (inp.jump) v[1] = Math.min(v[1] + 30 * dt, 3.8);
      v[1] = Math.max(v[1], -4.5);
    } else {
      v[1] = Math.max(-60, v[1] - 32 * dt);
      if (inp.jump && this.onGround) { v[1] = JUMP_V; this.jumps++; }
    }
    const ox = p[0], oz = p[2];
    this.integrate(dt, w, this.flying);
    if (this.onGround) this.walked += Math.hypot(p[0] - ox, p[2] - oz);
    if (this.autoJump && this.hitWall && this.onGround && !this.flying && len > 0.2) { v[1] = JUMP_V; this.jumps++; }
    if (this.flying && this.onGround) this.flying = false;
  }
}

export interface Hit { x: number; y: number; z: number; id: number; nx: number; ny: number; nz: number; t: number }

/** Recorrido de vóxeles (Amanatides & Woo). */
export function raycast(w: WorldLike, o: number[], d: number[], maxD: number, pick: (id: number) => boolean): Hit | null {
  let x = Math.floor(o[0]), y = Math.floor(o[1]), z = Math.floor(o[2]);
  const sx = Math.sign(d[0]), sy = Math.sign(d[1]), sz = Math.sign(d[2]);
  const tdx = sx ? Math.abs(1 / d[0]) : Infinity, tdy = sy ? Math.abs(1 / d[1]) : Infinity, tdz = sz ? Math.abs(1 / d[2]) : Infinity;
  let tmx = sx > 0 ? (x + 1 - o[0]) * tdx : sx < 0 ? (o[0] - x) * tdx : Infinity;
  let tmy = sy > 0 ? (y + 1 - o[1]) * tdy : sy < 0 ? (o[1] - y) * tdy : Infinity;
  let tmz = sz > 0 ? (z + 1 - o[2]) * tdz : sz < 0 ? (o[2] - z) * tdz : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  for (let i = 0; i < 256 && t <= maxD; i++) {
    const id = w.getBlock(x, y, z);
    if (id && pick(id)) return { x, y, z, id, nx, ny, nz, t };
    if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
