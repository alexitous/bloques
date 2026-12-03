// Núcleo compartido del agente de IA: lo que "ve" (observación) y lo que puede hacer (acciones).
// Lo usan el entorno de entrenamiento (Node, sin gráficos) y el modo IA del juego en el navegador.
import { B, SOLID } from '../blocks';
import { COOK_TIME, FUEL, I, breakTime, harvestDrops, itemDef } from '../items';
import { mk, type Furnace } from '../inventory';
import { matchRecipe } from '../items';
import { EYE, JUMP_V, raycast, type Hit, type Player } from '../player';
import { CS, H, cidx, type World } from '../world';

// ---- categorías de bloque que distingue el agente ----
export const NCAT = 8;
export const CAT = new Uint8Array(256).fill(7);   // 7 = otro sólido
CAT[B.AIR] = 0;
for (const id of [B.TALLGRASS, B.ROSE, B.DANDELION, B.TORCH]) CAT[id] = 0;
for (const id of [B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SNOW, B.CLAY]) CAT[id] = 1;
for (const id of [B.STONE, B.COBBLE, B.COAL, B.IRON, B.GOLD, B.DIAMOND]) CAT[id] = 2;
CAT[B.LOG] = 3; CAT[B.LEAVES] = 4; CAT[B.WATER] = 5; CAT[B.CRAFTING_TABLE] = 6;

// ---- rejilla egocéntrica: 9 (derecha) x 9 (delante) x 6 (altura) ----
export const GR = 4, GW = GR * 2 + 1, GY0 = -2, GY1 = 3, GH = GY1 - GY0 + 1;
export const GRID = GW * GW * GH;           // 486
export const ITEMS = [B.LOG, B.PLANKS, I.STICK, B.CRAFTING_TABLE, I.WOOD_PICK, B.COBBLE, I.STONE_PICK] as const;

export const ACTIONS = [
  'nada', 'avanzar', 'retroceder', 'izquierda', 'derecha', 'girar izq.', 'girar der.', 'mirar arriba', 'mirar abajo',
  'saltar', 'picar', 'hacer tablones', 'hacer palos', 'hacer mesa', 'poner mesa', 'hacer pico de madera', 'hacer pico de piedra',
  'subir (bloque bajo los pies)',
  'hacer horno', 'poner horno', 'cargar horno', 'sacar del horno', 'hacer pico de hierro',
] as const;
export const NA = ACTIONS.length;            // 23
/** Acciones de la primera versión: su máscara va en medio de los extras; la de las nuevas, al final. */
export const NA1 = 18;
export const ITEMS2 = [B.IRON, I.IRON_INGOT, B.FURNACE, I.IRON_PICK, I.COAL] as const;
// extras v1: pitch(1) + mira(NCAT+2) + inventario(7) + mesa cerca(1) + suelo/agua(2) + brújulas 2x4 + máscara(NA1) + tiempo(1)
// extras v2: inventario(5) + horno cerca/entrada/salida/encendido(4) + mira hierro/horno(2) + brújulas hierro/horno 2x4 + máscara(NA-NA1)
export const NX1 = 1 + NCAT + 2 + ITEMS.length + 1 + 2 + 8 + NA1 + 1;
export const NX = NX1 + ITEMS2.length + 4 + 2 + 8 + (NA - NA1);

export const YAW_STEP = Math.PI / 6, PITCH_STEP = Math.PI / 6;
export const STEP_DT = 0.15, SUBSTEPS = 3;

/** Inventario mínimo que necesita el agente (en el navegador se adapta al inventario real). */
export interface AgentInv { count(id: number): number; add(id: number, n: number): void; remove(id: number, n: number): void }
export interface AgentHooks {
  /** romper un bloque (sin soltar objetos; el agente los recoge directamente) */
  breakBlock(x: number, y: number, z: number): void;
  placeBlock(x: number, y: number, z: number, id: number): boolean;
  /** el horno que hay en esa posición (o null) */
  furnace(x: number, y: number, z: number): Furnace | null;
}

export class AgentBody {
  mining: { x: number; y: number; z: number; prog: number } | null = null;
  target: Hit | null = null;
  compass = [new Float32Array(4), new Float32Array(4), new Float32Array(4), new Float32Array(4)];
  furnaces: number[][] = [];
  fobj: Furnace | null = null;
  private scanT = 0;
  constructor(public world: World, public player: Player, public inv: AgentInv, public hooks: AgentHooks) {}

  bestTool(block: number): number {
    if (block === B.STONE || block === B.COBBLE || block === B.COAL || block === B.IRON || block === B.FURNACE) {
      if (this.inv.count(I.IRON_PICK)) return I.IRON_PICK;
      if (this.inv.count(I.STONE_PICK)) return I.STONE_PICK;
      if (this.inv.count(I.WOOD_PICK)) return I.WOOD_PICK;
    }
    return 0;
  }

  near = false;
  /** mesas que ha puesto el agente (para no rastrear el mundo entero) */
  tables: number[][] = [];
  /** ¿Hay una mesa a 6 bloques o menos? (un poco más que el alcance del jugador, 4,5) */
  tableNear(): boolean {
    const p = this.player.p, w = this.world;
    for (let dy = -1; dy <= 2; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++)
      if (w.getBlock(p[0] + dx, p[1] + dy, p[2] + dz) === B.CRAFTING_TABLE) return true;
    this.tables = this.tables.filter((t) => w.getBlock(t[0], t[1], t[2]) === B.CRAFTING_TABLE);
    for (const t of this.tables) {
      const dx = t[0] + 0.5 - p[0], dy = t[1] + 0.5 - (p[1] + 0.9), dz = t[2] + 0.5 - p[2];
      if (dx * dx + dy * dy + dz * dz <= 36) return true;
    }
    return false;
  }

  /** Recetas en forma de rejilla: se comprueban con el mismo buscador de recetas del juego. */
  private static craftOK(grid: number[], w: number, out: number) { const r = matchRecipe(grid, w); return !!r && r.out[0] === out; }
  canAct(a: number): boolean {
    const c = (id: number) => this.inv.count(id);
    switch (a) {
      case 11: return c(B.LOG) >= 1;
      case 12: return c(B.PLANKS) >= 2;
      case 13: return c(B.PLANKS) >= 4;
      case 14: return c(B.CRAFTING_TABLE) >= 1 && !!this.target;
      case 15: return c(B.PLANKS) >= 3 && c(I.STICK) >= 2 && this.near;
      case 16: return c(B.COBBLE) >= 3 && c(I.STICK) >= 2 && this.near;
      case 17: {
        const p = this.player.p;
        return this.pillarBlock() > 0 && this.player.onGround && !this.player.inWater &&
          !SOLID[this.world.getBlock(p[0], p[1] + 2.2, p[2])];
      }
      case 18: return c(B.COBBLE) >= 8 && this.near;
      case 19: return c(B.FURNACE) >= 1 && !!this.target;
      case 20: { const f = this.fobj; return !!f && c(B.IRON) >= 1 && this.ironTotal() >= 3 && (!f.input || f.input.id === B.IRON) && this.fuelFor(f, c(B.IRON)) !== null; }
      case 21: return !!this.fobj?.output;
      case 22: return c(I.IRON_INGOT) >= 3 && c(I.STICK) >= 2 && this.near;
      default: return true;
    }
  }

  /** Hierro reunido: menas y lingotes encima más lo que hay en sus hornos. */
  ironTotal(): number {
    let n = this.inv.count(B.IRON) + this.inv.count(I.IRON_INGOT);
    for (const t of this.furnaces) {
      const f = this.hooks.furnace(t[0], t[1], t[2]);
      if (f) n += (f.input?.id === B.IRON ? f.input.n : 0) + (f.output?.id === I.IRON_INGOT ? f.output.n : 0);
    }
    return n;
  }

  /** Combustible necesario para fundir n más: [id, unidades] o null si no hay bastante. */
  fuelFor(f: Furnace, n: number): [number, number] | null {
    const queued = (f.input?.n ?? 0) + n;
    const have = f.burn + (f.fuel ? (FUEL[f.fuel.id] ?? 0) * f.fuel.n : 0);
    const need = queued * COOK_TIME - have;
    if (need <= 0) return [0, 0];
    for (const id of [I.COAL, B.LOG, B.PLANKS]) {
      if (f.fuel && f.fuel.id !== id) continue;
      const units = Math.ceil(need / FUEL[id]);
      if (this.inv.count(id) >= units) return [id, units];
    }
    return null;
  }

  private furnaceNear() {
    const p = this.player.p, w = this.world;
    this.furnaces = this.furnaces.filter((t) => w.getBlock(t[0], t[1], t[2]) === B.FURNACE);
    this.fobj = null;
    for (const t of this.furnaces) {
      const dx = t[0] + 0.5 - p[0], dy = t[1] + 0.5 - (p[1] + 0.9), dz = t[2] + 0.5 - p[2];
      if (dx * dx + dy * dy + dz * dz <= 36) { this.fobj = this.hooks.furnace(t[0], t[1], t[2]); if (this.fobj) return; }
    }
  }

  private loadFurnace() {
    // la máscara se calculó antes de moverse: puede que el horno ya no esté al alcance
    const f = this.fobj, n = this.inv.count(B.IRON);
    if (!f || n < 1 || (f.input && f.input.id !== B.IRON)) return;
    const fuel = this.fuelFor(f, n);
    if (!fuel) return;
    this.inv.remove(B.IRON, n);
    if (f.input) f.input.n += n; else f.input = mk(B.IRON, n);
    if (fuel[1] > 0) { this.inv.remove(fuel[0], fuel[1]); if (f.fuel) f.fuel.n += fuel[1]; else f.fuel = mk(fuel[0], fuel[1]); }
  }

  private takeFurnace() {
    const f = this.fobj;
    if (!f?.output) return;
    this.inv.add(f.output.id, f.output.n);
    f.output = null;
  }

  /** Bloque que usaría para subir: tierra primero; roca solo si sobra (la necesita para el pico). */
  pillarBlock(): number {
    for (const id of [B.DIRT, B.SAND, B.GRAVEL]) if (this.inv.count(id) > 0) return id;
    if (this.inv.count(B.COBBLE) > (this.inv.count(I.STONE_PICK) ? 0 : 3)) return B.COBBLE;
    return 0;
  }

  /** Salta y pone un bloque donde tenía los pies (para salir de un pozo). */
  private pillar() {
    const pl = this.player, p = pl.p, id = this.pillarBlock();
    const fx = Math.floor(p[0]), fy = Math.floor(p[1] + 0.01), fz = Math.floor(p[2]);
    pl.v[0] = pl.v[2] = 0; pl.v[1] = JUMP_V; pl.jumps++;
    const still = { f: 0, r: 0, jump: false, down: false, sprint: false };
    // pasos finos: con pasos de 0,05 s el salto no llega a 1 bloque de altura
    for (let i = 0; i < 24 && p[1] < fy + 1; i++) pl.update(0.0125, still, this.world);
    const cur = this.world.getBlock(fx, fy, fz);
    if (p[1] >= fy + 1 - 1e-3 && !SOLID[cur] && !pl.overlaps(fx, fy, fz)) {
      if (this.hooks.placeBlock(fx, fy, fz, id)) this.inv.remove(id, 1);
    }
  }

  private craft(a: number) {
    const P = B.PLANKS, S = I.STICK, C = B.COBBLE, inv = this.inv;
    const run = (grid: number[], w: number, out: number, n: number, cost: [number, number][]) => {
      if (!AgentBody.craftOK(grid, w, out)) return;
      for (const [id, k] of cost) inv.remove(id, k);
      inv.add(out, n);
    };
    if (a === 11) run([B.LOG, 0, 0, 0], 2, P, 4, [[B.LOG, 1]]);
    if (a === 12) run([P, 0, P, 0], 2, S, 4, [[P, 2]]);
    if (a === 13) run([P, P, P, P], 2, B.CRAFTING_TABLE, 1, [[P, 4]]);
    if (a === 15) run([P, P, P, 0, S, 0, 0, S, 0], 3, I.WOOD_PICK, 1, [[P, 3], [S, 2]]);
    if (a === 16) run([C, C, C, 0, S, 0, 0, S, 0], 3, I.STONE_PICK, 1, [[C, 3], [S, 2]]);
    if (a === 18) run([C, C, C, C, 0, C, C, C, C], 3, B.FURNACE, 1, [[C, 8]]);
    const N = I.IRON_INGOT;
    if (a === 22) run([N, N, N, 0, S, 0, 0, S, 0], 3, I.IRON_PICK, 1, [[N, 3], [S, 2]]);
  }

  /** Aplica una acción durante STEP_DT segundos. */
  act(a: number) {
    const pl = this.player;
    if (!this.canAct(a)) a = 0;
    const inp = { f: 0, r: 0, jump: false, down: false, sprint: false };
    if (a === 1) inp.f = 1; else if (a === 2) inp.f = -1; else if (a === 3) inp.r = -1; else if (a === 4) inp.r = 1;
    else if (a === 5) pl.yaw += YAW_STEP; else if (a === 6) pl.yaw -= YAW_STEP;
    else if (a === 7) pl.pitch = Math.min(PITCH_STEP * 2, pl.pitch + PITCH_STEP);
    else if (a === 8) pl.pitch = Math.max(-PITCH_STEP * 3, pl.pitch - PITCH_STEP);
    else if (a === 9) { inp.f = 1; inp.jump = true; }
    pl.yaw = ((pl.yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (a === 17) this.pillar();
    else for (let i = 0; i < SUBSTEPS; i++) pl.update(STEP_DT / SUBSTEPS, inp, this.world);
    pl.landed = 0;
    this.updateTarget();
    if (a === 10) this.mine();
    else if ((a >= 11 && a <= 16 && a !== 14) || a === 18 || a === 22) this.craft(a);
    else if (a === 14) this.placeTable(B.CRAFTING_TABLE);
    else if (a === 19) this.placeTable(B.FURNACE);
    else if (a === 20) this.loadFurnace();
    else if (a === 21) this.takeFurnace();
  }

  updateTarget() {
    const pl = this.player, cp = Math.cos(pl.pitch);
    const dir = [-Math.sin(pl.yaw) * cp, Math.sin(pl.pitch), -Math.cos(pl.yaw) * cp];
    this.target = raycast(this.world, [pl.p[0], pl.p[1] + EYE, pl.p[2]], dir, 4.5, (id) => id !== B.WATER);
    const t = this.target, m = this.mining;
    this.near = this.tableNear();
    this.furnaceNear();
    if (m && (!t || t.x !== m.x || t.y !== m.y || t.z !== m.z)) this.mining = null;
  }

  private mine() {
    const t = this.target;
    if (!t) return;
    const bt = breakTime(t.id, this.bestTool(t.id));
    if (bt === Infinity) return;
    if (!this.mining) this.mining = { x: t.x, y: t.y, z: t.z, prog: 0 };
    this.mining.prog += bt === 0 ? 1 : STEP_DT / bt;
    if (this.mining.prog < 1) return;
    const held = this.bestTool(t.id);
    for (const [id, n] of harvestDrops(t.id, held)) this.inv.add(id, n);
    if (held && itemDef(held).durability) { /* el desgaste se ignora: el agente no maneja herramientas rotas */ }
    this.hooks.breakBlock(t.x, t.y, t.z);
    this.mining = null;
    this.updateTarget();
  }

  private placeTable(id: number) {
    const t = this.target;
    if (!t) return;
    const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
    const cur = this.world.getBlock(x, y, z);
    if (SOLID[cur] || cur === B.WATER || this.player.overlaps(x, y, z)) return;
    if (this.hooks.placeBlock(x, y, z, id)) { this.inv.remove(id, 1); (id === B.FURNACE ? this.furnaces : this.tables).push([x, y, z]); }
    this.updateTarget();
  }

  /** Mesa más cercana: las que puso el agente (sin límite de profundidad) o, si no, buscando alrededor. */
  private nearestTable(): number[] | null {
    const p = this.player.p, w = this.world;
    let best: number[] | null = null, bd = Infinity;
    for (const t of this.tables) {
      if (w.getBlock(t[0], t[1], t[2]) !== B.CRAFTING_TABLE) continue;
      const d = (t[0] + 0.5 - p[0]) ** 2 + (t[1] + 0.5 - p[1]) ** 2 + (t[2] + 0.5 - p[2]) ** 2;
      if (d < bd) { bd = d; best = [t[0] + 0.5, t[1] + 0.5, t[2] + 0.5]; }
    }
    return best ?? this.nearest([B.CRAFTING_TABLE], 20, 12);
  }

  /** Busca el bloque más cercano de unos tipos (para las "brújulas" de árbol y piedra). */
  private nearest(ids: number[], R: number, ry: number): number[] | null {
    const p = this.player.p, w = this.world;
    const px = Math.floor(p[0]), py = Math.floor(p[1]), pz = Math.floor(p[2]);
    const want = new Uint8Array(256);
    for (const id of ids) want[id] = 1;
    let best: number[] | null = null, bd = Infinity;
    const y0 = Math.max(0, py - ry), y1 = Math.min(H - 1, py + ry);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const h2 = dx * dx + dz * dz;
      if (h2 >= bd) continue;
      const x = px + dx, z = pz + dz;
      const ch = w.getChunk(x >> 4, z >> 4);
      if (!ch) continue;
      const d = ch.data, base = cidx(x & 15, 0, z & 15), stride = CS * CS;
      for (let y = y0; y <= y1; y++) {
        if (!want[d[base + y * stride]]) continue;
        const dd = h2 + (y - py) * (y - py) * 2;
        if (dd < bd) { bd = dd; best = [x + 0.5, y + 0.5, z + 0.5]; }
      }
    }
    return best;
  }
  scan(force = false) {
    if (!force && --this.scanT > 0) return;
    this.scanT = 4;
    const p = this.player.p;
    const write = (out: Float32Array, q: number[] | null) => {
      if (!q) { out.fill(0); return; }
      const dx = q[0] - p[0], dy = q[1] - (p[1] + 1), dz = q[2] - p[2];
      const sy = Math.sin(this.player.yaw), cy = Math.cos(this.player.yaw);
      const fwd = -sy * dx - cy * dz, right = cy * dx - sy * dz, d = Math.hypot(dx, dy, dz) || 1;
      out[0] = fwd / d; out[1] = right / d; out[2] = Math.max(-1, Math.min(1, dy / 8)); out[3] = Math.min(1, d / 24);
    };
    write(this.compass[0], this.nearest([B.LOG], 20, 6));
    // con la roca ya conseguida, la segunda brújula apunta a la mesa de trabajo (hay que volver a ella)
    const back = this.inv.count(B.COBBLE) >= 3 && (this.inv.count(I.WOOD_PICK) > 0 || this.inv.count(I.STONE_PICK) > 0);
    const stoneQ = () => this.nearest([B.STONE, B.COBBLE], 10, 8);
    const c = (id: number) => this.inv.count(id);
    if (!c(I.STONE_PICK) && !c(I.IRON_PICK)) { write(this.compass[1], back ? this.nearestTable() : stoneQ()); write(this.compass[2], null); }
    else {
      const furnaceExists = c(B.FURNACE) > 0 || this.furnaces.length > 0;
      // horno: primero 8 de roca y luego a la mesa; con el horno, a la mesa (para el pico de hierro)
      write(this.compass[1], !furnaceExists && c(B.COBBLE) < 8 ? stoneQ() : this.nearestTable());
      // hierro: solo mientras le falte (más alcance: la mena es escasa)
      write(this.compass[2], this.ironTotal() < 3 ? this.nearest([B.IRON], 28, 24) : null);
    }
    let fq: number[] | null = null, fd = Infinity;
    for (const t of this.furnaces) {
      const d = (t[0] - p[0]) ** 2 + (t[1] - p[1]) ** 2 + (t[2] - p[2]) ** 2;
      if (d < fd) { fd = d; fq = [t[0] + 0.5, t[1] + 0.5, t[2] + 0.5]; }
    }
    write(this.compass[3], fq);
  }

  /** Rellena la observación: rejilla (categorías) y extras. */
  observe(grid: Uint8Array, x: Float32Array, timeFrac: number) {
    const pl = this.player, w = this.world, p = pl.p;
    const yaw = Math.round(pl.yaw / YAW_STEP) * YAW_STEP;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    let i = 0;
    for (let dy = GY0; dy <= GY1; dy++) for (let f = -GR; f <= GR; f++) for (let r = -GR; r <= GR; r++) {
      const wx = p[0] - sy * f + cy * r, wz = p[2] - cy * f - sy * r;
      grid[i++] = CAT[w.getBlock(wx, p[1] + 0.01 + dy, wz)];
    }
    this.scan();
    let k = 0;
    x[k++] = pl.pitch / (Math.PI / 2);
    const t = this.target;
    for (let c = 0; c < NCAT; c++) x[k++] = t ? (CAT[t.id] === c ? 1 : 0) : (c === 0 ? 1 : 0);
    x[k++] = t ? t.t / 4.5 : 1;
    x[k++] = this.mining ? this.mining.prog : 0;
    for (const id of ITEMS) x[k++] = Math.min(this.inv.count(id), 8) / 4;
    x[k++] = this.near ? 1 : 0;
    x[k++] = pl.onGround ? 1 : 0;
    x[k++] = pl.inWater ? 1 : 0;
    for (let ci = 0; ci < 2; ci++) for (let j = 0; j < 4; j++) x[k++] = this.compass[ci][j];
    for (let a = 0; a < NA1; a++) x[k++] = this.canAct(a) ? 1 : 0;
    x[k++] = timeFrac;
    // ---- v2: hierro y horno ----
    for (const id of ITEMS2) x[k++] = Math.min(this.inv.count(id), 8) / 4;
    const f = this.fobj;
    x[k++] = f ? 1 : 0;
    x[k++] = f?.input ? Math.min(f.input.n, 6) / 3 : 0;
    x[k++] = f?.output ? Math.min(f.output.n, 6) / 3 : 0;
    x[k++] = f?.lit ? 1 : 0;
    x[k++] = t?.id === B.IRON ? 1 : 0;
    x[k++] = t?.id === B.FURNACE ? 1 : 0;
    for (let ci = 2; ci < 4; ci++) for (let j = 0; j < 4; j++) x[k++] = this.compass[ci][j];
    for (let a = NA1; a < NA; a++) x[k++] = this.canAct(a) ? 1 : 0;
    if (k !== NX) throw new Error(`NX ${k} != ${NX}`);
  }
}

/** Etapas del objetivo (para recompensas y para mostrar el progreso). */
export const STAGES = ['tronco', 'tablones', 'palos', 'mesa', 'mesa puesta', 'pico de madera', 'roca', 'pico de piedra',
  'horno', 'horno puesto', 'mena de hierro', 'lingote de hierro', 'pico de hierro'] as const;
