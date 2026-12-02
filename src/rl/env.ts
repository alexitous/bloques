// Entorno de entrenamiento sin gráficos: un mundo nuevo por episodio, objetivo "del árbol al pico de piedra".
import { B } from '../blocks';
import { I } from '../items';
import { Player } from '../player';
import { Biome, CS, SEA, World, ckey } from '../world';
import { AgentBody, GRID, NX, type AgentInv } from './core';

export class MapInv implements AgentInv {
  m = new Map<number, number>();
  count(id: number) { return this.m.get(id) ?? 0; }
  add(id: number, n: number) { this.m.set(id, this.count(id) + n); }
  remove(id: number, n: number) { this.m.set(id, Math.max(0, this.count(id) - n)); }
}

export const MAX_STEPS = 1500;

export class Env {
  world!: World; player!: Player; inv!: MapInv; body!: AgentBody;
  t = 0; stage = 0; logs = 0; cobble = 0; ret = 0;
  private phi = 0;
  private prog = new Map<string, number>();
  private lastPhase = 0;
  private dug = 0;
  private phase() { const pick = this.inv.count(I.WOOD_PICK) || this.inv.count(I.STONE_PICK); return pick ? (this.inv.count(B.COBBLE) >= 3 ? 3 : 2) : this.logs < 3 ? 0 : 1; }
  constructor(private rnd: () => number = Math.random) {}

  private ensureChunks(r = 2) {
    const cx = Math.floor(this.player.p[0] / CS), cz = Math.floor(this.player.p[2] / CS);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++)
      if (!this.world.chunks.has(ckey(cx + dx, cz + dz))) this.world.generate(cx + dx, cz + dz);
  }

  reset() {
    for (let tries = 0; ; tries++) {
      this.world = new World(Math.floor(this.rnd() * 2 ** 31));
      const wantForest = this.rnd() < 0.75;
      let sx = 0, sz = 0, found = false;
      for (let k = 0; k < 300 && !found; k++) {
        sx = Math.floor((this.rnd() - 0.5) * 6000); sz = Math.floor((this.rnd() - 0.5) * 6000);
        const c = this.world.column(sx, sz);
        found = c.h > SEA + 1 && c.h < 72 && (c.biome === Biome.Forest || (!wantForest && c.biome === Biome.Plains));
      }
      if (!found && tries < 50) continue;
      this.player = new Player();
      this.player.p = [sx + 0.5, 100, sz + 0.5];
      this.ensureChunks();
      const top = this.world.surface(sx, sz), id = this.world.getBlock(sx, top, sz);
      if ((id === B.LEAVES || id === B.LOG || id === B.WATER) && tries < 50) continue;
      this.player.p[1] = top + 1.01;
      this.player.yaw = Math.floor(this.rnd() * 12) * (Math.PI / 6);
      this.player.pitch = 0;
      this.inv = new MapInv();
      this.body = new AgentBody(this.world, this.player, this.inv, {
        breakBlock: (x, y, z) => { this.world.setBlock(x, y, z, B.AIR); },
        placeBlock: (x, y, z, bid) => this.world.setBlock(x, y, z, bid),
      });
      this.body.scan(true);
      if (this.body.compass[0][3] === 0 && tries < 20) continue;   // sin árbol cerca: otro sitio
      break;
    }
    this.t = 0; this.stage = 0; this.logs = 0; this.cobble = 0; this.ret = 0; this.prog.clear(); this.dug = 0;
    this.body.updateTarget();
    this.phi = this.potential(); this.lastPhase = this.phase();
  }

  /** Potencial para guiar hacia el siguiente objetivo (árbol o piedra). */
  private potential(): number {
    const c = this.inv.count(I.WOOD_PICK) || this.inv.count(I.STONE_PICK) ? this.body.compass[1] : this.logs < 3 ? this.body.compass[0] : null;
    if (!c || c[3] === 0) return 0;
    return -c[3] * 24 * (c === this.body.compass[1] ? 0.1 : 0.03);
  }

  step(a: number): { r: number; done: boolean } {
    const inv = this.inv, before = { log: inv.count(B.LOG), cob: inv.count(B.COBBLE) };
    this.body.act(a);
    this.ensureChunks();
    this.t++;
    let r = 0;
    // pequeña recompensa por avanzar en picar un bloque útil (solo el máximo alcanzado por bloque, no se puede repetir)
    const m = this.body.mining, tg = this.body.target;
    if (a === 10 && m && tg) {
      const hasPick = inv.count(I.WOOD_PICK) + inv.count(I.STONE_PICK) > 0;
      const soft = tg.id === B.DIRT || tg.id === B.GRASS || tg.id === B.SAND || tg.id === B.GRAVEL;
      const digDown = soft && this.dug < 6 && hasPick && this.cobble < 3 && tg.y < this.player.p[1] - 0.01 && this.body.compass[1][2] < 0;
      const useful = tg.id === B.LOG ? this.logs < 3 : (tg.id === B.STONE || tg.id === B.COBBLE) ? hasPick && this.cobble < 3 : digDown;
      if (useful) {
        const k = `${m.x},${m.y},${m.z}`, prev = this.prog.get(k) ?? 0;
        if (m.prog > prev) { r += 0.3 * (Math.min(1, m.prog) - prev); this.prog.set(k, Math.min(1, m.prog)); if (soft && !prev) this.dug++; }
      }
    }
    const gotLog = inv.count(B.LOG) - before.log, gotCob = inv.count(B.COBBLE) - before.cob;
    if (gotLog > 0) { for (let i = 0; i < gotLog; i++) if (this.logs + i < 3) r += 1; this.logs += gotLog; }
    if (gotCob > 0) { for (let i = 0; i < gotCob; i++) if (this.cobble + i < 3) r += 1; this.cobble += gotCob; }
    const ach = (s: number, cond: boolean, rew: number) => { if (cond && !(this.stage & (1 << s))) { this.stage |= 1 << s; r += rew; } };
    ach(0, this.logs > 0, 0);
    ach(1, inv.count(B.PLANKS) > 0, 0.5);
    ach(2, inv.count(I.STICK) > 0, 0.5);
    ach(3, inv.count(B.CRAFTING_TABLE) > 0 || (this.stage & 16) > 0, 1);
    ach(4, a === 14 && inv.count(B.CRAFTING_TABLE) === 0 && this.body.tableNear(), 1);
    ach(5, inv.count(I.WOOD_PICK) > 0, 2);
    ach(6, this.cobble > 0, 0);
    ach(7, inv.count(I.STONE_PICK) > 0, 5);
    if (this.phase() !== this.lastPhase) this.body.scan(true);
    const phi = this.potential(), ph = this.phase();
    if (ph === this.lastPhase) r += 0.997 * phi - this.phi;   // al cambiar de objetivo no se cobra/castiga el salto
    this.phi = phi; this.lastPhase = ph;
    if (this.player.p[1] < 1) r -= 1;
    const done = (this.stage & 128) !== 0 || this.t >= MAX_STEPS || this.player.p[1] < 1;
    this.ret += r;
    return { r, done };
  }

  /** Etapa más alta alcanzada (0 = nada, 8 = pico de piedra). */
  bestStage(): number { let s = 0; for (let i = 0; i < 8; i++) if (this.stage & (1 << i)) s = i + 1; return s; }

  observe(grid: Uint8Array, x: Float32Array) { this.body.observe(grid, x, this.t / MAX_STEPS); }
}

export { GRID, NX };
