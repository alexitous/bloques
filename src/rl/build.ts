// IA constructora: lo que ve y lo que puede hacer mientras levanta una construcción siguiendo un plano.
// Lo usan el entorno de entrenamiento (Node, sin gráficos) y el modo «mansión» del navegador.
import { B, SOLID } from '../blocks';
import { EYE, JUMP_V, type Player } from '../player';
import type { World } from '../world';
import { STEP_DT, SUBSTEPS, PITCH_STEP, YAW_STEP } from './core';
import { bpIndex, type Blueprint } from './mansion';

export const SCAFFOLD = B.WOOL_YELLOW;     // andamio: desaparece solo cuando la IA se aleja
export const BACTIONS = [
  'nada', 'avanzar', 'retroceder', 'izquierda', 'derecha', 'girar izq.', 'girar der.', 'mirar arriba', 'mirar abajo',
  'saltar', 'colocar bloque', 'subir (andamio)', 'darse la vuelta',
] as const;
export const BNA = BACTIONS.length;        // 13
// rejilla egocéntrica 11 x 11 x 8 (de 3 por debajo de los pies a 4 por encima)
export const BR = 5, BW = BR * 2 + 1, BY0 = -3, BY1 = 4, BH = BY1 - BY0 + 1;
export const BGRID = BW * BW * BH;         // 968
export const BNCAT = 7;
export const BNX = 4 + 12 + 3 + 3 + BNA;   // 35
const REACH = 4.5, CONE = 0.8;

export interface BuildHooks {
  place(x: number, y: number, z: number, id: number): void;
  remove(x: number, y: number, z: number): void;
}

export class BuildBody {
  /** celdas del plano: posición en el mundo y bloque */
  n: number; cx: Int32Array; cy: Int32Array; cz: Int32Array; cid: Uint8Array;
  /** índice de celda por posición en la caja del plano (-1 = nada) */
  private at: Int32Array;
  /** vecinos sólidos que la sostienen (suelo o bloques del plano ya puestos) */
  supp: Uint8Array;
  done: Uint8Array; nDone = 0;
  scaffolds: number[][] = [];
  compass = [new Float32Array(4), new Float32Array(4), new Float32Array(4)];
  aim = -1; aimCount = 0; reachCount = 0;
  placedNow = 0; scaffoldNow = 0;
  /** pasos seguidos sin poner nada; rescues: veces que se ha recolocado por quedarse atascada */
  idle = 0; rescues = 0;
  private nearK = -1;
  private scanT = 0;

  constructor(public world: World, public player: Player, public bp: Blueprint,
              public ox: number, public oy: number, public oz: number, public hooks: BuildHooks) {
    const list: number[] = [];
    for (let i = 0; i < bp.cells.length; i++) if (bp.cells[i]) list.push(i);
    this.n = list.length;
    this.cx = new Int32Array(this.n); this.cy = new Int32Array(this.n); this.cz = new Int32Array(this.n);
    this.cid = new Uint8Array(this.n); this.at = new Int32Array(bp.cells.length).fill(-1);
    list.forEach((bi, k) => {
      const x = bi % bp.sx, z = Math.floor(bi / bp.sx) % bp.sz, y = Math.floor(bi / (bp.sx * bp.sz));
      this.cx[k] = ox + x; this.cy[k] = oy + y; this.cz[k] = oz + z; this.cid[k] = bp.cells[bi]; this.at[bi] = k;
    });
    this.supp = new Uint8Array(this.n); this.done = new Uint8Array(this.n);
    this.refresh();
  }

  /** Recalcula qué está hecho y qué está sostenido mirando el mundo (al empezar o tras cambios externos). */
  refresh() {
    const w = this.world;
    this.nDone = 0;
    for (let k = 0; k < this.n; k++) {
      this.done[k] = w.getBlock(this.cx[k], this.cy[k], this.cz[k]) === this.cid[k] ? 1 : 0;
      this.nDone += this.done[k];
    }
    for (let k = 0; k < this.n; k++) {
      let s = 0;
      for (const [dx, dy, dz] of NB) {
        const x = this.cx[k] + dx, y = this.cy[k] + dy, z = this.cz[k] + dz, j = this.cellAt(x, y, z);
        if (j >= 0 ? this.done[j] : SOLID[w.getBlock(x, y, z)] && w.getBlock(x, y, z) !== SCAFFOLD) s++;
      }
      this.supp[k] = s;
    }
  }

  cellAt(x: number, y: number, z: number): number {
    const bx = x - this.ox, by = y - this.oy, bz = z - this.oz, bp = this.bp;
    if (bx < 0 || by < 0 || bz < 0 || bx >= bp.sx || by >= bp.sy || bz >= bp.sz) return -1;
    return this.at[bpIndex(bp, bx, by, bz)];
  }

  /** ¿Se puede poner el bloque de la celda k ahora? (vacía o con andamio, apoyada en algo, sin estar dentro del jugador) */
  placeable(k: number): boolean {
    if (this.done[k]) return false;
    const w = this.world, x = this.cx[k], y = this.cy[k], z = this.cz[k], cur = w.getBlock(x, y, z);
    if (cur !== B.AIR && cur !== SCAFFOLD && SOLID[cur]) return false;
    if (this.player.overlaps(x, y, z)) return false;
    if (this.supp[k] > 0) return true;
    for (const [dx, dy, dz] of NB) if (w.getBlock(x + dx, y + dy, z + dz) === SCAFFOLD) return true;
    return false;
  }

  private setDone(k: number) {
    this.done[k] = 1; this.nDone++;
    for (const [dx, dy, dz] of NB) { const j = this.cellAt(this.cx[k] + dx, this.cy[k] + dy, this.cz[k] + dz); if (j >= 0) this.supp[j]++; }
  }

  private put(k: number) {
    const x = this.cx[k], y = this.cy[k], z = this.cz[k];
    if (this.world.getBlock(x, y, z) === SCAFFOLD) this.dropScaffold(x, y, z, false);
    this.hooks.place(x, y, z, this.cid[k]);
    this.setDone(k); this.placedNow++;
  }

  private dropScaffold(x: number, y: number, z: number, remove = true) {
    const i = this.scaffolds.findIndex((s) => s[0] === x && s[1] === y && s[2] === z);
    if (i >= 0) this.scaffolds.splice(i, 1);
    if (remove) this.hooks.remove(x, y, z);
  }

  canAct(a: number): boolean {
    const pl = this.player;
    if (a === 10) return this.aim >= 0;
    if (a === 11) return pl.onGround && !pl.inWater && !SOLID[this.world.getBlock(pl.p[0], pl.p[1] + 2.2, pl.p[2])];
    return true;
  }

  act(a: number) {
    const pl = this.player;
    this.placedNow = 0; this.scaffoldNow = 0;
    if (!this.canAct(a)) a = 0;
    const inp = { f: 0, r: 0, jump: false, down: false, sprint: false };
    if (a === 1) inp.f = 1; else if (a === 2) inp.f = -1; else if (a === 3) inp.r = -1; else if (a === 4) inp.r = 1;
    else if (a === 5) pl.yaw += YAW_STEP; else if (a === 6) pl.yaw -= YAW_STEP; else if (a === 12) pl.yaw += Math.PI;
    else if (a === 7) pl.pitch = Math.min(PITCH_STEP * 2, pl.pitch + PITCH_STEP);
    else if (a === 8) pl.pitch = Math.max(-PITCH_STEP * 3, pl.pitch - PITCH_STEP);
    else if (a === 9) { inp.f = 1; inp.jump = true; }
    pl.yaw = ((pl.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (a === 11) this.pillar();
    else for (let i = 0; i < SUBSTEPS; i++) pl.update(STEP_DT / SUBSTEPS, inp, this.world);
    pl.landed = 0;
    if (a === 10 && this.aim >= 0) this.put(this.aim);
    // andamios que han quedado lejos desaparecen
    const p = pl.p;
    for (let i = this.scaffolds.length - 1; i >= 0; i--) {
      const s = this.scaffolds[i];
      if (Math.max(Math.abs(s[0] + 0.5 - p[0]), Math.abs(s[2] + 0.5 - p[2])) > 2.5) {
        this.scaffolds.splice(i, 1);
        if (this.world.getBlock(s[0], s[1], s[2]) === SCAFFOLD) this.hooks.remove(s[0], s[1], s[2]);
      }
    }
    this.updateAim();
    this.idle = this.placedNow ? 0 : this.idle + 1;
  }

  /** Atascada (encerrada o perdida): se la pone de pie junto a la próxima parte que se puede construir. */
  rescue(): boolean {
    const w = this.world, pl = this.player;
    this.idle = 0;
    const tryCell = (k: number) => {
      const tx = this.cx[k], ty = this.cy[k], tz = this.cz[k];
      for (let r = 1; r <= 3; r++) for (const dy of [0, -1, 1, -2, -3]) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx, y = ty + dy, z = tz + dz;
        if (!SOLID[w.getBlock(x, y - 1, z)] || SOLID[w.getBlock(x, y, z)] || SOLID[w.getBlock(x, y + 1, z)]) continue;
        const j = this.cellAt(x, y, z), j2 = this.cellAt(x, y + 1, z);
        if ((j >= 0 && !this.done[j]) || (j2 >= 0 && !this.done[j2])) continue;   // no ponerse donde falta un bloque
        pl.p = [x + 0.5, y + 0.01, z + 0.5]; pl.v = [0, 0, 0]; pl.landed = 0;
        return true;
      }
      return false;
    };
    const order: number[] = [];
    if (this.nearK >= 0) order.push(this.nearK);
    for (let k = 0; k < this.n && order.length < 40; k++) if (!this.done[k] && this.supp[k]) order.push(k);
    for (const k of order) if (tryCell(k)) { this.rescues++; this.scan(true); this.updateAim(); return true; }
    return false;
  }

  /** Salta y pone un bloque bajo los pies: el del plano si toca ahí, si no, andamio. */
  private pillar() {
    const pl = this.player, p = pl.p;
    const fx = Math.floor(p[0]), fy = Math.floor(p[1] + 0.01), fz = Math.floor(p[2]);
    pl.v[0] = pl.v[2] = 0; pl.v[1] = JUMP_V; pl.jumps++;
    const still = { f: 0, r: 0, jump: false, down: false, sprint: false };
    for (let i = 0; i < 24 && p[1] < fy + 1; i++) pl.update(0.0125, still, this.world);
    const cur = this.world.getBlock(fx, fy, fz);
    if (p[1] >= fy + 1 - 1e-3 && !SOLID[cur] && !pl.overlaps(fx, fy, fz)) {
      const k = this.cellAt(fx, fy, fz);
      if (k >= 0 && !this.done[k]) this.put(k);
      else { this.hooks.place(fx, fy, fz, SCAFFOLD); this.scaffolds.push([fx, fy, fz]); this.scaffoldNow++; }
    }
  }

  /** Busca la celda del plano a la que apunta (dentro del alcance y cerca del centro de la mirada). */
  updateAim() {
    const pl = this.player, cp = Math.cos(pl.pitch);
    const d = [-Math.sin(pl.yaw) * cp, Math.sin(pl.pitch), -Math.cos(pl.yaw) * cp];
    const ex = pl.p[0], ey = pl.p[1] + EYE, ez = pl.p[2];
    let best = -1, bc = CONE, n = 0, nr = 0;
    const x0 = Math.floor(ex), y0 = Math.floor(ey), z0 = Math.floor(ez);
    for (let y = y0 - 5; y <= y0 + 5; y++) for (let z = z0 - 5; z <= z0 + 5; z++) for (let x = x0 - 5; x <= x0 + 5; x++) {
      const k = this.cellAt(x, y, z);
      if (k < 0 || this.done[k]) continue;
      const vx = x + 0.5 - ex, vy = y + 0.5 - ey, vz = z + 0.5 - ez, dist = Math.hypot(vx, vy, vz);
      if (dist > REACH || !this.placeable(k)) continue;
      nr++;
      const c = (vx * d[0] + vy * d[1] + vz * d[2]) / (dist || 1);
      if (c >= CONE) { n++; if (c > bc) { bc = c; best = k; } }
    }
    this.aim = best; this.aimCount = n; this.reachCount = nr;
  }

  /** Brújulas: celda pendiente más cercana que ya se puede poner, la más cercana de la capa más baja, y el centro. */
  scan(force = false) {
    if (!force && --this.scanT > 0) return;
    this.scanT = 2;
    const p = this.player.p, ey = p[1] + 1;
    let a = -1, ad = Infinity, ymin = Infinity, b = -1, bd = Infinity;
    for (let k = 0; k < this.n; k++) {
      if (this.done[k] || !this.supp[k]) continue;
      const d = (this.cx[k] + 0.5 - p[0]) ** 2 + (this.cy[k] + 0.5 - ey) ** 2 + (this.cz[k] + 0.5 - p[2]) ** 2;
      if (d < ad) { ad = d; a = k; }
      const y = this.cy[k];
      if (y < ymin || (y === ymin && d < bd)) { ymin = y; bd = d; b = k; }
    }
    const q = (k: number) => (k < 0 ? null : [this.cx[k] + 0.5, this.cy[k] + 0.5, this.cz[k] + 0.5]);
    this.nearK = a;
    this.write(this.compass[0], q(a));
    this.write(this.compass[1], q(b));
    const bp = this.bp;
    this.write(this.compass[2], [this.ox + bp.sx / 2, this.oy, this.oz + bp.sz / 2]);
  }

  private write(out: Float32Array, q: number[] | null) {
    if (!q) { out.fill(0); return; }
    const p = this.player.p;
    const dx = q[0] - p[0], dy = q[1] - (p[1] + 1), dz = q[2] - p[2];
    const sy = Math.sin(this.player.yaw), cy = Math.cos(this.player.yaw);
    const fwd = -sy * dx - cy * dz, right = cy * dx - sy * dz, d = Math.hypot(dx, dy, dz) || 1;
    out[0] = fwd / d; out[1] = right / d; out[2] = Math.max(-1, Math.min(1, dy / 8)); out[3] = Math.min(1, d / 24);
  }

  cat(x: number, y: number, z: number): number {
    const b = this.world.getBlock(x, y, z), k = this.cellAt(Math.floor(x), Math.floor(y), Math.floor(z));
    if (k >= 0) {
      if (this.done[k]) return 5;
      if (b === B.AIR || b === SCAFFOLD || !SOLID[b]) return this.supp[k] ? 3 : 4;
      return 6;
    }
    if (b === SCAFFOLD) return 2;
    if (!SOLID[b] || b === B.WATER) return 0;
    if (b === B.GRASS || b === B.DIRT || b === B.STONE || b === B.SAND || b === B.BEDROCK) return 1;
    return 6;
  }

  observe(grid: Uint8Array, x: Float32Array, timeFrac: number, groundY: number) {
    const pl = this.player, p = pl.p;
    const yaw = Math.round(pl.yaw / YAW_STEP) * YAW_STEP, sy = Math.sin(yaw), cy = Math.cos(yaw);
    let i = 0;
    for (let dy = BY0; dy <= BY1; dy++) for (let f = -BR; f <= BR; f++) for (let r = -BR; r <= BR; r++)
      grid[i++] = this.cat(Math.floor(p[0] - sy * f + cy * r), Math.floor(p[1] + 0.01 + dy), Math.floor(p[2] - cy * f - sy * r));
    this.scan();
    let k = 0;
    x[k++] = pl.pitch / (Math.PI / 2);
    x[k++] = pl.onGround ? 1 : 0;
    x[k++] = pl.inWater ? 1 : 0;
    x[k++] = (p[1] - groundY) / 20;
    for (const c of this.compass) for (let j = 0; j < 4; j++) x[k++] = c[j];
    x[k++] = this.aim >= 0 ? 1 : 0;
    x[k++] = Math.min(this.aimCount, 20) / 10;
    x[k++] = Math.min(this.reachCount, 40) / 20;
    x[k++] = this.nDone / this.n;
    x[k++] = timeFrac;
    x[k++] = this.world.getBlock(p[0], p[1] - 0.5, p[2]) === SCAFFOLD ? 1 : 0;
    for (let a = 0; a < BNA; a++) x[k++] = this.canAct(a) ? 1 : 0;
    if (k !== BNX) throw new Error(`BNX ${k} != ${BNX}`);
  }
}

const NB = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
