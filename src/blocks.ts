// Catálogo de bloques y texturas del atlas (8x4 casillas de 16 px).

export const TILE_NAMES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobblestone', 'planks', 'log_side', 'log_top',
  'leaves', 'sand', 'water', 'glass', 'bricks', 'snow', 'coal_ore', 'iron_ore',
  'gold_ore', 'diamond_ore', 'bedrock', 'gravel', 'cactus_side', 'cactus_top', 'tallgrass', 'rose',
  'dandelion', 'stone_bricks', 'obsidian', 'wool_white', 'wool_red', 'wool_blue', 'wool_yellow', 'bookshelf',
] as const;
export type TileName = (typeof TILE_NAMES)[number];
const T = (n: TileName) => TILE_NAMES.indexOf(n);

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, PLANKS: 5, LOG: 6, LEAVES: 7, SAND: 8, WATER: 9,
  GLASS: 10, BRICKS: 11, SNOW: 12, COAL: 13, IRON: 14, GOLD: 15, DIAMOND: 16, BEDROCK: 17, GRAVEL: 18,
  CACTUS: 19, TALLGRASS: 20, ROSE: 21, DANDELION: 22, STONE_BRICKS: 23, OBSIDIAN: 24,
  WOOL_WHITE: 25, WOOL_RED: 26, WOOL_BLUE: 27, WOOL_YELLOW: 28, BOOKSHELF: 29,
} as const;

export const Kind = { Cube: 0, Cross: 1, Water: 2 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface BlockDef { id: number; name: string; tiles: [number, number, number]; kind: Kind; solid: boolean; opaque: boolean; cutout: boolean }

export const BLOCKS: BlockDef[] = [];
// Tablas planas para los bucles calientes (índice 255 = "fuera del mundo por abajo").
export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const OCCL = new Uint8Array(256);   // proyecta oclusión ambiental
export const SHADOW = new Uint8Array(256); // bloquea la luz del cielo
export const KIND = new Uint8Array(256);
export const CUTOUT = new Uint8Array(256);
export const TILES: [number, number, number][] = [];
OPAQUE[255] = 1; SOLID[255] = 1;

function def(id: number, name: string, tiles: TileName | [TileName, TileName, TileName], o: Partial<Pick<BlockDef, 'kind' | 'solid' | 'opaque' | 'cutout'>> = {}) {
  const t = typeof tiles === 'string' ? [T(tiles), T(tiles), T(tiles)] as [number, number, number] : tiles.map(T) as [number, number, number];
  const d: BlockDef = { id, name, tiles: t, kind: o.kind ?? Kind.Cube, solid: o.solid ?? true, opaque: o.opaque ?? true, cutout: o.cutout ?? false };
  BLOCKS[id] = d; TILES[id] = t;
  SOLID[id] = +d.solid; OPAQUE[id] = +d.opaque; KIND[id] = d.kind; CUTOUT[id] = +d.cutout;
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

export const PLACEABLE = BLOCKS.filter((b) => b && b.id !== B.AIR).map((b) => b.id);
export const HOTBAR_DEFAULT = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.GLASS, B.BRICKS, B.SAND];
