// Texturas pixel-art generadas por código (sin recursos externos) + iconos isométricos.
import { BLOCKS, Kind, TILE_NAMES, type TileName } from './blocks';
import { mulberry32 } from './noise';

type RGBA = [number, number, number, number];
const hex = (h: string, a = 255): RGBA => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]; };
const CLEAR: RGBA = [0, 0, 0, 0];

type Set = (x: number, y: number, c: RGBA) => void;
type Get = (x: number, y: number) => RGBA;
type Painter = (set: Set, rnd: () => number, get: Get) => void;

const pick = (rnd: () => number, pal: string[]) => hex(pal[Math.floor(rnd() * pal.length)]);
const fill = (set: Set, rnd: () => number, pal: string[]) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, pick(rnd, pal)); };
const shade = (c: RGBA, k: number): RGBA => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k), c[3]];

const DIRT = ['#79553a', '#866043', '#966c4a', '#6c4b31', '#8b6445'];
const STONE = ['#7d7d7d', '#858585', '#747474', '#8e8e8e', '#7a7a7a'];
const GRASS = ['#5f9a31', '#6aa83a', '#54892b', '#73b443', '#5c9530'];

function ore(color: string[]): Painter {
  return (set, rnd) => {
    fill(set, rnd, STONE);
    for (let k = 0; k < 4; k++) {
      const cx = 2 + Math.floor(rnd() * 11), cy = 2 + Math.floor(rnd() * 11);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) if (rnd() < 0.8) set(cx + dx, cy + dy, pick(rnd, color));
    }
  };
}
function wool(base: string): Painter {
  return (set, rnd) => {
    const c = hex(base);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, shade(c, 0.88 + rnd() * 0.12 + ((x + y) % 4 === 0 ? -0.06 : 0)));
  };
}

function metal(set: Set, rnd: () => number, base: string) {
  const c = hex(base);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let k = 0.94 + rnd() * 0.08;
    if (x === 0 || y === 0) k = 1.15; else if (x === 15 || y === 15) k = 0.7;
    else if ((x === 1 || y === 1) && x < 15 && y < 15) k = 1.06;
    set(x, y, shade(c, k));
  }
}

const PAINTERS: Record<TileName, Painter> = {
  grass_top: (set, rnd) => fill(set, rnd, GRASS),
  grass_side: (set, rnd) => {
    fill(set, rnd, DIRT);
    for (let x = 0; x < 16; x++) {
      const d = 3 + (rnd() < 0.5 ? 1 : 0) + (rnd() < 0.25 ? 1 : 0);
      for (let y = 0; y < d; y++) set(x, y, pick(rnd, GRASS));
    }
  },
  dirt: (set, rnd) => fill(set, rnd, DIRT),
  stone: (set, rnd) => {
    fill(set, rnd, STONE);
    for (let k = 0; k < 7; k++) { const x = Math.floor(rnd() * 14), y = Math.floor(rnd() * 16); set(x, y, hex('#666666')); set(x + 1, y, hex('#6b6b6b')); }
  },
  cobblestone: (set, rnd) => {
    const pts = Array.from({ length: 10 }, () => [rnd() * 16, rnd() * 16, 0.75 + rnd() * 0.35]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let d1 = 99, d2 = 99, k1 = 0;
      pts.forEach((p, i) => {
        const dx = Math.min(Math.abs(x + 0.5 - p[0]), 16 - Math.abs(x + 0.5 - p[0]));
        const dy = Math.min(Math.abs(y + 0.5 - p[1]), 16 - Math.abs(y + 0.5 - p[1]));
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; k1 = i; } else if (d < d2) d2 = d;
      });
      if (d2 - d1 < 1.1) set(x, y, hex('#4e4e4e'));
      else set(x, y, shade(hex('#8a8a8a'), pts[k1][2] * (0.92 + rnd() * 0.12) - (d1 > 3 ? 0.05 : 0)));
    }
  },
  planks: (set, rnd) => {
    for (let y = 0; y < 16; y++) {
      const board = y >> 2, seam = (board * 7 + 3) % 16;
      for (let x = 0; x < 16; x++) {
        let c = pick(rnd, ['#a2824e', '#9c7a46', '#ad8b55', '#9a7845']);
        if (y % 4 === 3) c = hex('#6e5430');
        else if (x === seam) c = hex('#7a5d36');
        set(x, y, c);
      }
    }
  },
  log_side: (set, rnd) => {
    const cols = Array.from({ length: 16 }, () => pick(rnd, ['#6b5130', '#5a4327', '#735733', '#4e3a22']));
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, rnd() < 0.15 ? shade(cols[x], 0.8) : cols[x]);
  },
  log_top: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (r > 6.5) set(x, y, pick(rnd, ['#5a4327', '#6b5130']));
      else set(x, y, shade(hex(Math.floor(r) % 2 ? '#b8945a' : '#a07d48'), 0.95 + rnd() * 0.08));
    }
  },
  leaves: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      set(x, y, rnd() < 0.2 ? CLEAR : pick(rnd, ['#3b7d1f', '#2f6a18', '#4a8c2a', '#346f1b', '#56993a']));
  },
  sand: (set, rnd) => fill(set, rnd, ['#dbd3a0', '#e3dbb0', '#d4cb96', '#e8e0b8', '#d9d09c']),
  water: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const wave = Math.sin((x + y * 2) * 0.8) > 0.85;
      set(x, y, wave ? hex('#5a8ae6') : pick(rnd, ['#2f5fd0', '#3466d8', '#2c5ac8']));
    }
  },
  glass: (set) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      const glint = (x - y === 3 && x > 4 && x < 9) || (x - y === 6 && x > 8 && x < 12) || (x - y === -2 && x > 2 && x < 6);
      set(x, y, edge ? hex('#d6ecf2') : glint ? hex('#ffffff') : CLEAR);
    }
  },
  bricks: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2, mortar = y % 4 === 3 || (x % 8) === (row % 2 ? 0 : 4);
      set(x, y, mortar ? pick(rnd, ['#a39d94', '#b3ada4']) : pick(rnd, ['#96503d', '#8a4734', '#a3594a', '#8f4b39']));
    }
  },
  snow: (set, rnd) => fill(set, rnd, ['#f4fbfb', '#ffffff', '#e8f1f3', '#f9ffff']),
  coal_ore: ore(['#2a2a2a', '#1b1b1b', '#3a3a3a']),
  iron_ore: ore(['#d8af93', '#c79a7a', '#e2c0a6']),
  gold_ore: ore(['#fcee4b', '#e8c62c', '#fff59d']),
  diamond_ore: ore(['#5decf5', '#3ad6e0', '#a8fbff']),
  bedrock: (set, rnd) => fill(set, rnd, ['#575757', '#333333', '#1f1f1f', '#7a7a7a', '#444444']),
  gravel: (set, rnd) => {
    for (let y = 0; y < 16; y += 2) for (let x = 0; x < 16; x += 2) {
      const c = pick(rnd, ['#7f7c7a', '#9a9695', '#615e5c', '#8a7e72', '#b0aaa7']);
      for (let k = 0; k < 4; k++) set(x + (k & 1), y + (k >> 1), shade(c, 0.9 + rnd() * 0.15));
    }
  },
  cactus_side: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let c = hex(x % 4 === 0 ? '#3d6b1c' : '#5a8a2a');
      if (x === 0 || x === 15) c = hex('#2f5715');
      if (x % 4 === 2 && y % 5 === 1) c = hex('#e3e3b0');
      set(x, y, shade(c, 0.92 + rnd() * 0.12));
    }
  },
  cactus_top: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      set(x, y, shade(hex(r > 6.5 ? '#2f5715' : r > 4 ? '#5a8a2a' : '#6e9e36'), 0.92 + rnd() * 0.12));
    }
  },
  tallgrass: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, CLEAR);
    for (let b = 0; b < 9; b++) {
      let x = 1 + Math.floor(rnd() * 14); const h = 5 + Math.floor(rnd() * 10), lean = rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < h; i++) { set(x, 15 - i, pick(rnd, GRASS)); if (i > h * 0.6 && rnd() < 0.4) x = Math.max(0, Math.min(15, x + lean)); }
    }
  },
  rose: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, CLEAR);
    for (let y = 7; y < 16; y++) set(7, y, hex('#3f7f22'));
    set(6, 11, hex('#4f9a2a')); set(5, 10, hex('#4f9a2a')); set(8, 12, hex('#4f9a2a')); set(9, 11, hex('#4f9a2a'));
    for (const [x, y] of [[6, 4], [7, 4], [8, 4], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [6, 6], [7, 6], [8, 6], [7, 3], [6, 3]])
      set(x, y, pick(rnd, ['#c41e1e', '#e83a3a', '#9f1414']));
    set(7, 5, hex('#5c0a0a'));
  },
  dandelion: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, CLEAR);
    for (let y = 9; y < 16; y++) set(7, y, hex('#3f7f22'));
    set(8, 13, hex('#4f9a2a')); set(9, 12, hex('#4f9a2a'));
    for (const [x, y] of [[6, 6], [7, 6], [8, 6], [6, 7], [7, 7], [8, 7], [6, 8], [7, 8], [8, 8], [7, 5], [5, 7], [9, 7]])
      set(x, y, pick(rnd, ['#f4d03f', '#e5b81f', '#ffe066']));
  },
  stone_bricks: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 3, mortar = y % 8 === 7 || x === (row ? 0 : 8);
      const ly = y % 8, lx = (x + (row ? 0 : 8)) % 16;
      let c = pick(rnd, ['#7c7c7c', '#858585', '#787878']);
      if (ly === 0 || lx === 1) c = shade(c, 1.12);
      set(x, y, mortar ? hex('#4f4f4f') : c);
    }
  },
  obsidian: (set, rnd) => {
    fill(set, rnd, ['#140f1f', '#1d1430', '#0b0814', '#18112a']);
    for (let k = 0; k < 6; k++) set(Math.floor(rnd() * 16), Math.floor(rnd() * 16), hex('#3d2d5c'));
  },
  crafting_top: (set, rnd) => {
    PAINTERS.planks(set, rnd, () => CLEAR);
    for (let i = 0; i < 16; i++) { set(i, 0, hex('#5e4426')); set(i, 15, hex('#5e4426')); set(0, i, hex('#5e4426')); set(15, i, hex('#5e4426')); }
    for (let i = 2; i < 14; i++) { set(i, 5, hex('#7a5d36')); set(i, 10, hex('#7a5d36')); set(5, i, hex('#7a5d36')); set(10, i, hex('#7a5d36')); }
  },
  crafting_side: (set, rnd) => {
    PAINTERS.planks(set, rnd, () => CLEAR);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 3; y++) set(x, y, hex(y === 2 ? '#5e4426' : '#8a6a3e'));
    // sierra
    for (let x = 3; x < 12; x++) { set(x, 6, hex('#b5b5b5')); set(x, 7, hex('#9a9a9a')); if (x % 2) set(x, 8, hex('#9a9a9a')); }
    for (let y = 5; y < 9; y++) { set(12, y, hex('#6b4a26')); set(13, y, hex('#6b4a26')); }
  },
  crafting_front: (set, rnd) => {
    PAINTERS.planks(set, rnd, () => CLEAR);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 3; y++) set(x, y, hex(y === 2 ? '#5e4426' : '#8a6a3e'));
    // martillo y tenazas
    for (let y = 5; y < 13; y++) set(5, y, hex('#6b4a26'));
    for (let x = 3; x < 8; x++) { set(x, 5, hex('#8a8a8a')); set(x, 6, hex('#6e6e6e')); }
    for (let i = 0; i < 6; i++) { set(9 + i, 6 + i, hex('#8a8a8a')); set(14 - i, 6 + i, hex('#6e6e6e')); }
  },
  furnace_side: (set, rnd) => {
    fill(set, rnd, ['#8a8a8a', '#7e7e7e', '#949494', '#868686']);
    for (let i = 0; i < 16; i++) { set(i, 0, hex('#5c5c5c')); set(i, 15, hex('#5c5c5c')); }
  },
  furnace_top: (set, rnd) => {
    fill(set, rnd, ['#8a8a8a', '#7e7e7e', '#949494', '#868686']);
    for (let i = 0; i < 16; i++) { set(i, 0, hex('#5c5c5c')); set(i, 15, hex('#5c5c5c')); set(0, i, hex('#5c5c5c')); set(15, i, hex('#5c5c5c')); }
  },
  furnace_front: (set, rnd) => {
    PAINTERS.furnace_side(set, rnd, () => CLEAR);
    for (let y = 8; y < 14; y++) for (let x = 3; x < 13; x++) set(x, y, (x === 3 || x === 12 || y === 8) ? hex('#4a4a4a') : hex(y > 11 ? '#2a1a12' : '#151515'));
    for (let x = 4; x < 12; x++) set(x, 3, hex('#5c5c5c'));
    for (let x = 4; x < 12; x++) set(x, 5, hex('#5c5c5c'));
  },
  chest_top: (set, rnd) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      set(x, y, x === 0 || y === 0 || x === 15 || y === 15 ? hex('#3d2a12') : pick(rnd, ['#a26f2b', '#94631f', '#ad7834']));
  },
  chest_side: (set, rnd) => {
    PAINTERS.chest_top(set, rnd, () => CLEAR);
    for (let x = 0; x < 16; x++) set(x, 5, hex('#3d2a12'));
  },
  chest_front: (set, rnd) => {
    PAINTERS.chest_side(set, rnd, () => CLEAR);
    for (let y = 3; y < 8; y++) for (let x = 7; x < 9; x++) set(x, y, hex(y === 3 ? '#e0e0e0' : '#a8a8a8'));
  },
  torch: (set) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, CLEAR);
    for (let y = 8; y < 16; y++) { set(7, y, hex('#6b4a26')); set(8, y, hex('#86602f')); }
    set(7, 6, hex('#fff3a0')); set(8, 6, hex('#ffd23a')); set(7, 7, hex('#ff9a1f')); set(8, 7, hex('#ffc02a'));
    // halo (solo se ve en el icono)
    set(7, 5, hex('#ffe066')); set(8, 5, hex('#ffb31a')); set(7, 4, hex('#ff8c00')); set(6, 6, hex('#ff8c00')); set(9, 6, hex('#ff8c00'));
  },
  iron_block: (set, rnd) => metal(set, rnd, '#dcdcdc'),
  gold_block: (set, rnd) => metal(set, rnd, '#f6d23c'),
  diamond_block: (set, rnd) => metal(set, rnd, '#62e8dc'),
  clay: (set, rnd) => fill(set, rnd, ['#a1a7b3', '#9aa0ac', '#a9afbb', '#959ba7']),
  wool_white: wool('#e9ecec'),
  wool_red: wool('#a12722'),
  wool_blue: wool('#35399d'),
  wool_yellow: wool('#f8c527'),
  bookshelf: (set, rnd) => {
    const books = ['#8b1e1e', '#1e4f8b', '#2d7a2d', '#8b6d1e', '#5a2d7a', '#a35a1e'];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (y === 0 || y === 15 || y === 7 || y === 8) { set(x, y, pick(rnd, ['#a2824e', '#9c7a46'])); continue; }
      set(x, y, hex('#3a2a18'));
    }
    for (const top of [1, 9]) {
      let x = 1;
      while (x < 15) {
        const w = 1 + Math.floor(rnd() * 2), h = 4 + Math.floor(rnd() * 2), c = hex(books[Math.floor(rnd() * books.length)]);
        for (let i = 0; i < w && x + i < 15; i++) for (let j = 0; j < h; j++) set(x + i, top + 5 - j, i === 0 ? c : shade(c, 0.8));
        x += w + (rnd() < 0.25 ? 1 : 0);
      }
    }
  },
};

export interface Atlas { canvas: HTMLCanvasElement; avg: RGBA[] }

export function buildAtlas(): Atlas {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);
  const avg: RGBA[] = [];
  TILE_NAMES.forEach((name, t) => {
    const rnd = mulberry32(1000 + t * 7919);
    const ox = (t % 8) * 16, oy = Math.floor(t / 8) * 16;
    const px: RGBA[] = new Array(256).fill(CLEAR);
    const set: Set = (x, y, c) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) px[y * 16 + x] = c; };
    const get: Get = (x, y) => px[y * 16 + x];
    PAINTERS[name](set, rnd, get);
    const s = [0, 0, 0, 0];
    px.forEach((c, i) => {
      const o = ((oy + (i >> 4)) * 128 + ox + (i & 15)) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3];
      if (c[3] > 0) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; }
    });
    avg[t] = s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], 255] : [255, 255, 255, 255];
  });
  ctx.putImageData(img, 0, 0);
  return { canvas, avg };
}

/** Icono isométrico 32x32 de un bloque (data URL). */
export function blockIcon(atlas: HTMLCanvasElement, id: number): string {
  const b = BLOCKS[id];
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const src = (t: number) => [(t % 8) * 16, Math.floor(t / 8) * 16] as const;
  if (b.kind === Kind.Cross || b.kind === Kind.Torch) {
    const [sx, sy] = src(b.tiles[2]);
    g.drawImage(atlas, sx, sy, 16, 16, 0, 0, 32, 32);
    return c.toDataURL();
  }
  const face = (t: number, m: [number, number, number, number, number, number], dark: number) => {
    const [sx, sy] = src(t);
    g.setTransform(...m);
    g.drawImage(atlas, sx, sy, 16, 16, 0, 0, 16, 16);
    if (dark) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, 16, 16); }
  };
  if (b.id === 9) g.globalAlpha = 0.8;
  face(b.tiles[0], [1, 0.5, -1, 0.5, 16, 0], 0);
  face(b.front >= 0 ? b.front : b.tiles[2], [1, 0.5, 0, 1, 0, 8], 0.22);
  face(b.tiles[2], [1, -0.5, 0, 1, 16, 16], 0.4);
  return c.toDataURL();
}
