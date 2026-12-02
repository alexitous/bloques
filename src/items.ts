// Objetos (bloques + ítems), reglas de minado, recetas y fundición.
import { B, BLOCKS, Kind } from './blocks';

export const I = {
  STICK: 256, COAL: 257, IRON_INGOT: 258, GOLD_INGOT: 259, DIAMOND: 260, APPLE: 261,
  PORK_RAW: 262, PORK_COOKED: 263, ROTTEN_FLESH: 264, CLAY_BALL: 265, BRICK: 266,
  WOOD_PICK: 270, STONE_PICK: 271, IRON_PICK: 272, DIAMOND_PICK: 273,
  WOOD_AXE: 274, STONE_AXE: 275, IRON_AXE: 276, DIAMOND_AXE: 277,
  WOOD_SHOVEL: 278, STONE_SHOVEL: 279, IRON_SHOVEL: 280, DIAMOND_SHOVEL: 281,
  WOOD_SWORD: 282, STONE_SWORD: 283, IRON_SWORD: 284, DIAMOND_SWORD: 285,
} as const;

export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'sword';
export interface ItemDef {
  id: number; name: string; stack: number; block: boolean;
  tool?: { type: ToolType; tier: number; speed: number };
  damage: number; durability: number; food?: { hunger: number; sat: number };
  sprite: number; // índice en el atlas de ítems (-1 para bloques)
}

const ITEMS = new Map<number, ItemDef>();
let spriteN = 0;
function item(id: number, name: string, o: Partial<ItemDef> = {}) {
  ITEMS.set(id, { id, name, stack: 64, block: false, damage: 1, durability: 0, sprite: spriteN++, ...o });
}
item(I.STICK, 'Palo');
item(I.COAL, 'Carbón');
item(I.IRON_INGOT, 'Lingote de hierro');
item(I.GOLD_INGOT, 'Lingote de oro');
item(I.DIAMOND, 'Diamante');
item(I.APPLE, 'Manzana', { food: { hunger: 4, sat: 2.4 } });
item(I.PORK_RAW, 'Chuleta cruda', { food: { hunger: 3, sat: 1.8 } });
item(I.PORK_COOKED, 'Chuleta cocinada', { food: { hunger: 8, sat: 12.8 } });
item(I.ROTTEN_FLESH, 'Carne podrida', { food: { hunger: 4, sat: 0.8 } });
item(I.CLAY_BALL, 'Bola de arcilla');
item(I.BRICK, 'Ladrillo');
export const MATERIALS = [
  { key: 'WOOD', name: 'madera', tier: 1, speed: 2, dur: 59, color: '#a07d48', dark: '#5e4426' },
  { key: 'STONE', name: 'piedra', tier: 2, speed: 4, dur: 131, color: '#8f8f8f', dark: '#555555' },
  { key: 'IRON', name: 'hierro', tier: 3, speed: 6, dur: 250, color: '#e2e2e2', dark: '#8c8c8c' },
  { key: 'DIAMOND', name: 'diamante', tier: 4, speed: 8, dur: 1561, color: '#55ece0', dark: '#1f9c93' },
] as const;
export const TOOL_TYPES: { type: ToolType; key: string; name: string; dmg: number }[] = [
  { type: 'pickaxe', key: 'PICK', name: 'Pico', dmg: 1 },
  { type: 'axe', key: 'AXE', name: 'Hacha', dmg: 2 },
  { type: 'shovel', key: 'SHOVEL', name: 'Pala', dmg: 0 },
  { type: 'sword', key: 'SWORD', name: 'Espada', dmg: 3 },
];
for (const t of TOOL_TYPES) for (const m of MATERIALS) {
  const id = (I as Record<string, number>)[`${m.key}_${t.key}`];
  item(id, `${t.name} de ${m.name}`, { stack: 1, tool: { type: t.type, tier: m.tier, speed: m.speed }, durability: m.dur, damage: 1 + m.tier + t.dmg });
}
export const ITEM_SPRITES = spriteN;

export function itemDef(id: number): ItemDef {
  const d = ITEMS.get(id);
  if (d) return d;
  const b = BLOCKS[id];
  const def: ItemDef = { id, name: b ? b.name : '?', stack: 64, block: true, damage: 1, durability: 0, sprite: -1 };
  ITEMS.set(id, def);
  return def;
}
export const maxStack = (id: number) => itemDef(id).stack;
export const itemName = (id: number) => itemDef(id).name;
export const isBlockItem = (id: number) => id > 0 && id < 256;
export const ALL_ITEMS = [...BLOCKS.filter((b) => b && b.id !== B.AIR).map((b) => b.id), ...[...ITEMS.keys()].filter((k) => k >= 256)];

// ---------- minado ----------
export interface MineInfo { hardness: number; tool?: ToolType; tier: number; drops?: (rnd: () => number) => [number, number][] }
const MINE: Record<number, MineInfo> = {};
const m = (ids: number[], hardness: number, tool?: ToolType, tier = 0, drops?: MineInfo['drops']) => { for (const id of ids) MINE[id] = { hardness, tool, tier, drops }; };
m([B.DIRT, B.SAND, B.CLAY], 0.5, 'shovel');
m([B.GRASS], 0.6, 'shovel', 0, () => [[B.DIRT, 1]]);
m([B.GRAVEL], 0.6, 'shovel');
m([B.CLAY], 0.6, 'shovel', 0, () => [[I.CLAY_BALL, 4]]);
m([B.SNOW], 0.2, 'shovel');
m([B.STONE], 1.5, 'pickaxe', 1, () => [[B.COBBLE, 1]]);
m([B.COBBLE, B.BRICKS, B.STONE_BRICKS], 2, 'pickaxe', 1);
m([B.FURNACE], 3.5, 'pickaxe', 1);
m([B.COAL], 3, 'pickaxe', 1, () => [[I.COAL, 1]]);
m([B.IRON], 3, 'pickaxe', 2);
m([B.GOLD], 3, 'pickaxe', 3);
m([B.DIAMOND], 3, 'pickaxe', 3, () => [[I.DIAMOND, 1]]);
m([B.IRON_BLOCK], 5, 'pickaxe', 2);
m([B.GOLD_BLOCK, B.DIAMOND_BLOCK], 5, 'pickaxe', 3);
m([B.OBSIDIAN], 50, 'pickaxe', 4);
m([B.PLANKS, B.LOG, B.CRAFTING_TABLE, B.CHEST], 2, 'axe');
m([B.BOOKSHELF], 1.5, 'axe', 0, () => [[B.PLANKS, 3]]);
m([B.LEAVES], 0.2, undefined, 0, (r) => { const v = r(); return v < 0.06 ? [[I.APPLE, 1]] : v < 0.1 ? [[I.STICK, 1]] : []; });
m([B.GLASS], 0.3, undefined, 0, () => []);
m([B.CACTUS], 0.4);
m([B.WOOL_WHITE, B.WOOL_RED, B.WOOL_BLUE, B.WOOL_YELLOW], 0.8);
m([B.TALLGRASS], 0, undefined, 0, () => []);
m([B.ROSE, B.DANDELION, B.TORCH], 0);
m([B.BEDROCK, B.WATER], -1);

export function mineInfo(id: number): MineInfo { return MINE[id] ?? { hardness: 1, tier: 0 }; }

/** ¿Se obtiene algo al romperlo con esta herramienta? */
export function canHarvest(block: number, held: number): boolean {
  const mi = mineInfo(block);
  if (mi.tier === 0) return true;
  const t = itemDef(held).tool;
  return !!t && t.type === mi.tool && t.tier >= mi.tier;
}

/** Segundos para romper un bloque en supervivencia (Infinity = irrompible). */
export function breakTime(block: number, held: number): number {
  const mi = mineInfo(block);
  if (mi.hardness < 0) return Infinity;
  if (mi.hardness === 0) return 0;
  const t = itemDef(held).tool;
  const right = !!t && t.type === mi.tool;
  let speed = right ? t!.speed : 1;
  if (t?.type === 'sword' && (block === B.LEAVES || block === B.CACTUS)) speed = 1.5;
  return (mi.hardness * (canHarvest(block, held) ? 1.5 : 5)) / speed;
}

export function harvestDrops(block: number, held: number, rnd: () => number = Math.random): [number, number][] {
  if (!canHarvest(block, held)) return [];
  const mi = mineInfo(block);
  if (mi.drops) return mi.drops(rnd);
  const k = BLOCKS[block]?.kind;
  if (k === Kind.Water) return [];
  return [[block, 1]];
}

// ---------- recetas ----------
export interface Recipe { out: [number, number]; shape?: string[]; key?: Record<string, number>; shapeless?: number[] }
export const RECIPES: Recipe[] = [
  { out: [B.PLANKS, 4], shapeless: [B.LOG] },
  { out: [I.STICK, 4], shape: ['#', '#'], key: { '#': B.PLANKS } },
  { out: [B.CRAFTING_TABLE, 1], shape: ['##', '##'], key: { '#': B.PLANKS } },
  { out: [B.FURNACE, 1], shape: ['###', '# #', '###'], key: { '#': B.COBBLE } },
  { out: [B.CHEST, 1], shape: ['###', '# #', '###'], key: { '#': B.PLANKS } },
  { out: [B.TORCH, 4], shape: ['c', '|'], key: { c: I.COAL, '|': I.STICK } },
  { out: [B.STONE_BRICKS, 4], shape: ['##', '##'], key: { '#': B.STONE } },
  { out: [B.BRICKS, 1], shape: ['##', '##'], key: { '#': I.BRICK } },
  { out: [B.CLAY, 1], shape: ['##', '##'], key: { '#': I.CLAY_BALL } },
  { out: [B.BOOKSHELF, 1], shape: ['###', '|||', '###'], key: { '#': B.PLANKS, '|': I.STICK } },
  { out: [B.IRON_BLOCK, 1], shape: ['###', '###', '###'], key: { '#': I.IRON_INGOT } },
  { out: [B.GOLD_BLOCK, 1], shape: ['###', '###', '###'], key: { '#': I.GOLD_INGOT } },
  { out: [B.DIAMOND_BLOCK, 1], shape: ['###', '###', '###'], key: { '#': I.DIAMOND } },
  { out: [I.IRON_INGOT, 9], shapeless: [B.IRON_BLOCK] },
  { out: [I.GOLD_INGOT, 9], shapeless: [B.GOLD_BLOCK] },
  { out: [I.DIAMOND, 9], shapeless: [B.DIAMOND_BLOCK] },
];
const MAT_ITEM: Record<string, number> = { WOOD: B.PLANKS, STONE: B.COBBLE, IRON: I.IRON_INGOT, DIAMOND: I.DIAMOND };
const TOOL_SHAPES: Record<string, string[]> = {
  PICK: ['XXX', ' | ', ' | '], AXE: ['XX', 'X|', ' |'], SHOVEL: ['X', '|', '|'], SWORD: ['X', 'X', '|'],
};
for (const t of TOOL_TYPES) for (const mt of MATERIALS)
  RECIPES.push({ out: [(I as Record<string, number>)[`${mt.key}_${t.key}`], 1], shape: TOOL_SHAPES[t.key], key: { X: MAT_ITEM[mt.key], '|': I.STICK } });

/** Busca la receta que encaja con la rejilla (w x w de ids; 0 = vacío). */
export function matchRecipe(grid: number[], w: number): Recipe | null {
  const cells: [number, number, number][] = [];
  grid.forEach((id, i) => { if (id) cells.push([i % w, Math.floor(i / w), id]); });
  if (!cells.length) return null;
  const minX = Math.min(...cells.map((c) => c[0])), maxX = Math.max(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1])), maxY = Math.max(...cells.map((c) => c[1]));
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const at = (x: number, y: number) => grid[(y + minY) * w + x + minX];
  for (const r of RECIPES) {
    if (r.shapeless) {
      const need = [...r.shapeless].sort(), have = cells.map((c) => c[2]).sort();
      if (need.length === have.length && need.every((v, i) => v === have[i])) return r;
      continue;
    }
    const s = r.shape!;
    const sh = s.length, sw = Math.max(...s.map((l) => l.length));
    if (sw !== bw || sh !== bh) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < sh && ok; y++) for (let x = 0; x < sw && ok; x++) {
        const ch = s[y][mirror ? sw - 1 - x : x] ?? ' ';
        const want = ch === ' ' ? 0 : r.key![ch];
        if (at(x, y) !== want) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}

// ---------- horno ----------
export const SMELT: Record<number, number> = {
  [B.IRON]: I.IRON_INGOT, [B.GOLD]: I.GOLD_INGOT, [B.SAND]: B.GLASS, [B.COBBLE]: B.STONE,
  [I.PORK_RAW]: I.PORK_COOKED, [B.LOG]: I.COAL, [I.CLAY_BALL]: I.BRICK, [B.CLAY]: B.BRICKS,
};
export const FUEL: Record<number, number> = {
  [I.COAL]: 80, [B.LOG]: 15, [B.PLANKS]: 15, [I.STICK]: 5, [B.CRAFTING_TABLE]: 15, [B.BOOKSHELF]: 15, [B.CHEST]: 15,
  [I.WOOD_PICK]: 10, [I.WOOD_AXE]: 10, [I.WOOD_SHOVEL]: 10, [I.WOOD_SWORD]: 10,
};
export const COOK_TIME = 8;
