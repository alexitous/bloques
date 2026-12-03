// Entorno de entrenamiento sin gráficos: un mundo nuevo por episodio.
// Objetivo: del árbol al pico de piedra y de ahí al pico de hierro (roca, horno, mena de hierro, fundir, fabricar).
import { B } from '../blocks';
import { I } from '../items';
import { Furnace } from '../inventory';
import { Player } from '../player';
import { Biome, CS, SEA, World, ckey } from '../world';
import { AgentBody, GRID, NX, STAGES, STEP_DT, type AgentInv } from './core';

export class MapInv implements AgentInv {
  m = new Map<number, number>();
  count(id: number) { return this.m.get(id) ?? 0; }
  add(id: number, n: number) { this.m.set(id, this.count(id) + n); }
  remove(id: number, n: number) { this.m.set(id, Math.max(0, this.count(id) - n)); }
}

export const MAX_STEPS = 3000;
const GOAL = STAGES.length - 1;   // pico de hierro

export class Env {
  world!: World; player!: Player; inv!: MapInv; body!: AgentBody;
  furnaces = new Map<string, Furnace>();
  t = 0; stage = 0; logs = 0; cobble = 0; iron = 0; ingots = 0; ret = 0;
  private phi = 0;
  private prog = new Map<string, number>();
  private lastPhase = 0;
  private dug = 0;
  constructor(private rnd: () => number = Math.random) {}

  private ensureChunks(r = 2) {
    const cx = Math.floor(this.player.p[0] / CS), cz = Math.floor(this.player.p[2] / CS);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++)
      if (!this.world.chunks.has(ckey(cx + dx, cz + dz))) this.world.generate(cx + dx, cz + dz);
  }

  reset() {
    for (let tries = 0; ; tries++) {
      this.world = new World(Math.floor(this.rnd() * 2 ** 31));
      this.furnaces = new Map();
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
      const fur = this.furnaces;
      this.body = new AgentBody(this.world, this.player, this.inv, {
        breakBlock: (x, y, z) => { this.world.setBlock(x, y, z, B.AIR); fur.delete(`${x},${y},${z}`); },
        placeBlock: (x, y, z, bid) => {
          const ok = this.world.setBlock(x, y, z, bid);
          if (ok && bid === B.FURNACE) fur.set(`${x},${y},${z}`, new Furnace());
          return ok;
        },
        furnace: (x, y, z) => fur.get(`${x},${y},${z}`) ?? null,
      });
      this.body.scan(true);
      if (this.body.compass[0][3] === 0 && tries < 20) continue;   // sin árbol cerca: otro sitio
      break;
    }
    this.t = 0; this.stage = 0; this.logs = 0; this.cobble = 0; this.iron = 0; this.ingots = 0;
    this.ret = 0; this.prog.clear(); this.dug = 0;
    this.body.updateTarget();
    [this.lastPhase, this.phi] = this.potential();
  }

  /** Fase del objetivo y potencial para guiar hacia el siguiente sitio (árbol, piedra, mesa, hierro, horno). */
  private potential(): [number, number] {
    const c = (id: number) => this.inv.count(id), cp = this.body.compass;
    const pot = (q: Float32Array, k: number) => (q[3] === 0 ? 0 : -q[3] * 24 * k);
    if (!c(I.WOOD_PICK) && !c(I.STONE_PICK) && !c(I.IRON_PICK)) return this.logs < 3 ? [0, pot(cp[0], 0.03)] : [1, 0];
    if (!c(I.STONE_PICK) && !c(I.IRON_PICK)) return [c(B.COBBLE) >= 3 ? 3 : 2, pot(cp[1], 0.1)];
    const furnaceExists = c(B.FURNACE) > 0 || this.body.furnaces.length > 0;
    if (!furnaceExists) return [c(B.COBBLE) >= 8 ? 5 : 4, pot(cp[1], 0.05)];
    if (this.body.ironTotal() < 3) return [6, pot(cp[2], 0.1)];
    // con las 3: volver al horno a fundir y, con los lingotes, a la mesa (más empuje)
    if (c(I.IRON_INGOT) < 3) return [7, pot(cp[3], 0.2)];
    return [8, pot(cp[1], 0.25)];
  }

  step(a: number): { r: number; done: boolean } {
    const inv = this.inv, c = (id: number) => inv.count(id);
    const before = { log: c(B.LOG), cob: c(B.COBBLE), iron: c(B.IRON), ing: c(I.IRON_INGOT) };
    this.body.act(a);
    for (const f of this.furnaces.values()) f.tick(STEP_DT);
    this.ensureChunks();
    this.t++;
    let r = 0;
    // pequeña recompensa por avanzar en picar un bloque útil (solo el máximo alcanzado por bloque, no se puede repetir)
    const m = this.body.mining, tg = this.body.target;
    if (a === 10 && m && tg) {
      const hasPick = c(I.WOOD_PICK) + c(I.STONE_PICK) + c(I.IRON_PICK) > 0;
      const stonePick = c(I.STONE_PICK) + c(I.IRON_PICK) > 0;
      const soft = tg.id === B.DIRT || tg.id === B.GRASS || tg.id === B.SAND || tg.id === B.GRAVEL;
      const digDown = soft && this.dug < 6 && hasPick && this.cobble < 3 && tg.y < this.player.p[1] - 0.01 && this.body.compass[1][2] < 0;
      const useful = tg.id === B.LOG ? this.logs < 5
        : (tg.id === B.STONE || tg.id === B.COBBLE) ? hasPick && this.cobble < 11
        : tg.id === B.IRON ? stonePick && this.iron < 3
        : digDown;
      if (useful) {
        const k = `${m.x},${m.y},${m.z}`, prev = this.prog.get(k) ?? 0;
        if (m.prog > prev) { r += (tg.id === B.IRON ? 0.6 : 0.3) * (Math.min(1, m.prog) - prev); this.prog.set(k, Math.min(1, m.prog)); if (soft && !prev) this.dug++; }
      }
    }
    const gotLog = c(B.LOG) - before.log, gotCob = c(B.COBBLE) - before.cob, gotIron = c(B.IRON) - before.iron, gotIng = c(I.IRON_INGOT) - before.ing;
    for (let i = 0; i < gotLog; i++) { const n = this.logs + i; r += n < 3 ? 1 : n < 5 ? 0.5 : 0; }
    for (let i = 0; i < gotCob; i++) { const n = this.cobble + i; r += n < 3 ? 1 : n < 11 ? 0.3 : 0; }
    for (let i = 0; i < gotIron; i++) if (this.iron + i < 3) r += 2;
    for (let i = 0; i < gotIng; i++) if (this.ingots + i < 3) r += 1.5;
    if (gotLog > 0) this.logs += gotLog;
    if (gotCob > 0) this.cobble += gotCob;
    if (gotIron > 0) this.iron += gotIron;
    if (gotIng > 0) this.ingots += gotIng;
    const ach = (s: number, cond: boolean, rew: number) => { if (cond && !(this.stage & (1 << s))) { this.stage |= 1 << s; r += rew; } };
    ach(0, this.logs > 0, 0);
    ach(1, c(B.PLANKS) > 0, 0.5);
    ach(2, c(I.STICK) > 0, 0.5);
    ach(3, c(B.CRAFTING_TABLE) > 0 || (this.stage & 16) > 0, 1);
    ach(4, a === 14 && c(B.CRAFTING_TABLE) === 0 && this.body.tableNear(), 1);
    ach(5, c(I.WOOD_PICK) > 0, 2);
    ach(6, this.cobble > 0, 0);
    ach(7, c(I.STONE_PICK) > 0, 5);
    ach(8, c(B.FURNACE) > 0 || this.body.furnaces.length > 0, 2);
    ach(9, this.body.furnaces.length > 0, 1);
    ach(10, this.iron > 0, 0);
    ach(11, this.ingots > 0, 0);
    ach(12, c(I.IRON_PICK) > 0, 10 + 5 * (1 - this.t / MAX_STEPS));   // antes = mejor
    if (a === 20 && !(this.stage & (1 << 13))) { this.stage |= 1 << 13; r += 1; }   // primera carga del horno (no es etapa visible)
    const [ph0] = this.potential();
    if (ph0 !== this.lastPhase) this.body.scan(true);
    const [ph, phi] = this.potential();
    if (ph === this.lastPhase) r += 0.997 * phi - this.phi;   // al cambiar de objetivo no se cobra/castiga el salto
    this.phi = phi; this.lastPhase = ph;
    if (this.player.p[1] < 1) r -= 1;
    const done = (this.stage & (1 << GOAL)) !== 0 || this.t >= MAX_STEPS || this.player.p[1] < 1;
    this.ret += r;
    return { r, done };
  }

  /** Etapa más alta alcanzada (0 = nada, 13 = pico de hierro). */
  bestStage(): number { let s = 0; for (let i = 0; i <= GOAL; i++) if (this.stage & (1 << i)) s = i + 1; return s; }

  observe(grid: Uint8Array, x: Float32Array) { this.body.observe(grid, x, this.t / MAX_STEPS); }
}

export { GRID, NX };
