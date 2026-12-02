// Catálogo de bloques y texturas del atlas (8x8 casillas de 16 px).

export const TILE_NAMES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobblestone', 'planks', 'log_side', 'log_top',
  'leaves', 'sand', 'water', 'glass', 'bricks', 'snow', 'coal_ore', 'iron_ore',
  'gold_ore', 'diamond_ore', 'bedrock', 'gravel', 'cactus_side', 'cactus_top', 'tallgrass', 'rose',
  'dandelion', 'stone_bricks', 'obsidian', 'wool_white', 'wool_red', 'wool_blue', 'wool_yellow', 'bookshelf',
  'crafting_top', 'crafting_side', 'crafting_front', 'furnace_front', 'furnace_side', 'furnace_top', 'chest_top', 'chest_side',
  'chest_front', 'torch', 'iron_block', 'gold_block', 'diamond_block', 'clay',
] as const;
export type TileName = (typeof TILE_NAMES)[number];
const T = (n: TileName) => TILE_NAMES.indexOf(n);

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, PLANKS: 5, LOG: 6, LEAVES: 7, SAND: 8, WATER: 9,
  GLASS: 10, BRICKS: 11, SNOW: 12, COAL: 13, IRON: 14, GOLD: 15, DIAMOND: 16, BEDROCK: 17, GRAVEL: 18,
  CACTUS: 19, TALLGRASS: 20, ROSE: 21, DANDELION: 22, STONE_BRICKS: 23, OBSIDIAN: 24,
  WOOL_WHITE: 25, WOOL_RED: 26, WOOL_BLUE: 27, WOOL_YELLOW: 28, BOOKSHELF: 29,
  CRAFTING_TABLE: 30, FURNACE: 31, CHEST: 32, TORCH: 33, IRON_BLOCK: 34, GOLD_BLOCK: 35, DIAMOND_BLOCK: 36, CLAY: 37,
} as const;

export const Kind = { Cube: 0, Cross: 1, Water: 2, Torch: 3 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface BlockDef {
  id: number; name: string; tiles: [number, number, number]; front: number; kind: Kind;
  solid: boolean; opaque: boolean; cutout: boolean; emit: number;
}

export const BLOCKS: BlockDef[] = [];
// Tablas planas para los bucles calientes (índice 255 = "fuera del mundo por abajo").
export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const OCCL = new Uint8Array(256);   // proyecta oclusión ambiental
export const SHADOW = new Uint8Array(256); // bloquea la luz del cielo
export const KIND = new Uint8Array(256);
export const CUTOUT = new Uint8Array(256);
export const EMIT = new Uint8Array(256);   // luz propia (antorchas)
export const FRONT = new Int16Array(256).fill(-1); // textura frontal de bloques orientables
export const TILES: [number, number, number][] = [];
OPAQUE[255] = 1; SOLID[255] = 1;

type Opts = Partial<Pick<BlockDef, 'kind' | 'solid' | 'opaque' | 'cutout' | 'emit'>> & { front?: TileName };
function def(id: number, name: string, tiles: TileName | [TileName, TileName, TileName], o: Opts = {}) {
  const t = typeof tiles === 'string' ? [T(tiles), T(tiles), T(tiles)] as [number, number, number] : tiles.map(T) as [number, number, number];
  const d: BlockDef = {
    id, name, tiles: t, front: o.front ? T(o.front) : -1, kind: o.kind ?? Kind.Cube, solid: o.solid ?? true,
    opaque: o.opaque ?? true, cutout: o.cutout ?? false, emit: o.emit ?? 0,
  };
  BLOCKS[id] = d; TILES[id] = t;
  SOLID[id] = +d.solid; OPAQUE[id] = +d.opaque; KIND[id] = d.kind; CUTOUT[id] = +d.cutout; EMIT[id] = d.emit; FRONT[id] = d.front;
  OCCL[id] = +(d.opaque || id === B.LEAVES);
  SHADOW[id] = +(d.opaque || id === B.LEAVES);
}

const plant = { kind: Kind.Cross, solid: false, opaque: false, cutout: true };
def(B.AIR, 'Aire', 'stone', { solid: false, opaque: false });
TILES[0] = [0, 0, 0];
def(B.GRASS, 'Hierba', ['grass_top', 'dirt', 'grass_side']);
def(B.DIRT, 'Tierra', 'dirt');
def(B.STONE, 'Piedra', 'stone');
def(B.COBBLE, 'Roca', 'cobblestone');
def(B.PLANKS, 'Tablones', 'planks');
def(B.LOG, 'Tronco', ['log_top', 'log_top', 'log_side']);
def(B.LEAVES, 'Hojas', 'leaves', { opaque: false, cutout: true });
def(B.SAND, 'Arena', 'sand');
def(B.WATER, 'Agua', 'water', { kind: Kind.Water, solid: false, opaque: false });
def(B.GLASS, 'Cristal', 'glass', { opaque: false, cutout: true });
def(B.BRICKS, 'Ladrillos', 'bricks');
def(B.SNOW, 'Nieve', 'snow');
def(B.COAL, 'Mena de carbón', 'coal_ore');
def(B.IRON, 'Mena de hierro', 'iron_ore');
def(B.GOLD, 'Mena de oro', 'gold_ore');
def(B.DIAMOND, 'Mena de diamante', 'diamond_ore');
def(B.BEDROCK, 'Lecho de roca', 'bedrock');
def(B.GRAVEL, 'Grava', 'gravel');
def(B.CACTUS, 'Cactus', ['cactus_top', 'cactus_top', 'cactus_side']);
def(B.TALLGRASS, 'Hierba alta', 'tallgrass', plant);
def(B.ROSE, 'Rosa', 'rose', plant);
def(B.DANDELION, 'Diente de león', 'dandelion', plant);
def(B.STONE_BRICKS, 'Ladrillos de piedra', 'stone_bricks');
def(B.OBSIDIAN, 'Obsidiana', 'obsidian');
def(B.WOOL_WHITE, 'Lana blanca', 'wool_white');
def(B.WOOL_RED, 'Lana roja', 'wool_red');
def(B.WOOL_BLUE, 'Lana azul', 'wool_blue');
def(B.WOOL_YELLOW, 'Lana amarilla', 'wool_yellow');
def(B.BOOKSHELF, 'Librería', ['planks', 'planks', 'bookshelf']);
def(B.CRAFTING_TABLE, 'Mesa de trabajo', ['crafting_top', 'planks', 'crafting_side'], { front: 'crafting_front' });
def(B.FURNACE, 'Horno', ['furnace_top', 'furnace_top', 'furnace_side'], { front: 'furnace_front' });
def(B.CHEST, 'Cofre', ['chest_top', 'chest_top', 'chest_side'], { front: 'chest_front' });
def(B.TORCH, 'Antorcha', 'torch', { kind: Kind.Torch, solid: false, opaque: false, cutout: true, emit: 14 });
def(B.IRON_BLOCK, 'Bloque de hierro', 'iron_block');
def(B.GOLD_BLOCK, 'Bloque de oro', 'gold_block');
def(B.DIAMOND_BLOCK, 'Bloque de diamante', 'diamond_block');
def(B.CLAY, 'Arcilla', 'clay');

export const PLACEABLE = BLOCKS.filter((b) => b && b.id !== B.AIR).map((b) => b.id);
export const HOTBAR_DEFAULT = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.GLASS, B.TORCH, B.CRAFTING_TABLE];
