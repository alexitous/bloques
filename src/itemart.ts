// Sprites de ítems (16x16 pixel-art), grietas de minado e iconos del HUD, todo generado por código.
import { I, ITEM_SPRITES, MATERIALS, TOOL_TYPES, itemDef } from './items';
import { mulberry32 } from './noise';

export const ITEM_COLS = 16;
type Px = (x: number, y: number, c: string) => void;

function line(px: Px, x0: number, y0: number, x1: number, y1: number, c: string) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}
function blob(px: Px, cx: number, cy: number, r: number, pal: string[], rnd: () => number, outline?: string) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d < r - 0.8) px(x, y, pal[Math.floor(rnd() * pal.length)]);
    else if (d < r && outline) px(x, y, outline);
  }
}
function handle(px: Px, from = 2, to = 9) {
  for (let i = from; i <= to; i++) { px(i, 15 - i, '#7a5a2e'); px(i + 1, 15 - i, '#4f3818'); }
}

function drawTool(px: Px, type: string, color: string, dark: string) {
  if (type === 'sword') {
    for (let i = 4; i <= 13; i++) { px(i, 15 - i, color); px(i - 1, 15 - i, dark); px(i, 16 - i, dark); }
    px(13, 2, '#ffffff');
    line(px, 2, 9, 6, 13, '#3d2a12'); line(px, 3, 9, 6, 12, '#5e4426');
    px(1, 14, '#7a5a2e'); px(2, 13, '#7a5a2e'); px(3, 12, '#7a5a2e'); px(0, 15, '#4f3818');
    return;
  }
  handle(px, 1, type === 'shovel' ? 9 : 10);
  if (type === 'pickaxe') {
    line(px, 4, 2, 9, 1, dark); line(px, 9, 1, 12, 3, dark); line(px, 12, 3, 14, 7, dark); line(px, 14, 7, 14, 11, dark);
    line(px, 4, 3, 9, 2, color); line(px, 9, 2, 12, 4, color); line(px, 12, 4, 13, 7, color); line(px, 13, 7, 13, 11, color);
    px(10, 3, color); px(11, 4, color); px(11, 5, dark);
  } else if (type === 'axe') {
    for (let y = 1; y < 8; y++) for (let x = 7; x < 14; x++) {
      const inside = (x - 7) + (y - 1) > 2 && x + y < 19 && (x - 10) * (x - 10) + (y - 4) * (y - 4) < 14;
      if (inside) px(x, y, (x + y) % 5 === 0 ? dark : color);
    }
    line(px, 9, 1, 13, 4, dark); line(px, 13, 4, 12, 8, dark);
  } else if (type === 'shovel') {
    for (let y = 1; y < 8; y++) for (let x = 8; x < 15; x++) {
      const u = (x - y - 7) / 2.2, v = (x + y - 15) / 3.4;
      if (u * u + v * v < 1) px(x, y, u * u + v * v > 0.6 ? dark : color);
    }
  }
}

const SPRITES: Record<number, (px: Px, rnd: () => number) => void> = {
  [I.STICK]: (px) => { for (let i = 3; i <= 12; i++) { px(i, 15 - i, '#86602f'); px(i + 1, 15 - i, '#4f3818'); } },
  [I.COAL]: (px, r) => blob(px, 8, 8.5, 5.5, ['#262626', '#1a1a1a', '#333333', '#3d3d3d'], r, '#0d0d0d'),
  [I.IRON_INGOT]: (px) => ingot(px, '#e6e6e6', '#a8a8a8', '#6e6e6e'),
  [I.GOLD_INGOT]: (px) => ingot(px, '#ffe95c', '#e0b324', '#9c7410'),
  [I.DIAMOND]: (px) => {
    for (let y = 2; y < 15; y++) for (let x = 2; x < 15; x++) {
      const d = Math.abs(x - 8) + Math.abs(y - 8) * 1.1;
      if (d < 5) px(x, y, (x < 8 && y < 8) ? '#d6fffb' : '#5decf5');
      else if (d < 6.2) px(x, y, '#1a9c94');
    }
  },
  [I.APPLE]: (px, r) => { blob(px, 8, 9.5, 5.5, ['#d42a2a', '#c21f1f', '#e33b3b'], r, '#7a0f0f'); px(6, 7, '#ff9a9a'); px(8, 3, '#5e4426'); px(8, 4, '#5e4426'); px(9, 3, '#3f9a2a'); px(10, 2, '#3f9a2a'); },
  [I.PORK_RAW]: (px, r) => meat(px, r, ['#f2a0a0', '#e88e8e', '#f7b5b5'], '#b85a5a'),
  [I.PORK_COOKED]: (px, r) => meat(px, r, ['#c98a4b', '#b8773a', '#d69a5a'], '#7a4a1e'),
  [I.ROTTEN_FLESH]: (px, r) => { meat(px, r, ['#a8563a', '#8f4a30', '#6b8a3a'], '#5a2e1e'); },
  [I.CLAY_BALL]: (px, r) => blob(px, 8, 8.5, 4.5, ['#a1a7b3', '#adb3bf', '#959ba7'], r, '#6c717b'),
  [I.BRICK]: (px) => { for (let y = 6; y < 11; y++) for (let x = 2; x < 14; x++) px(x + (y - 6 >> 1), y, y === 6 ? '#c4664e' : y === 10 || x === 13 ? '#6e2e20' : '#9a4a36'); },
};
function ingot(px: Px, light: string, mid: string, dark: string) {
  for (let y = 5; y < 12; y++) {
    const inset = Math.max(0, 7 - y) + 1;
    for (let x = 1 + inset; x < 15 - inset + (y > 8 ? 1 : 0); x++) px(x, y, y === 5 ? light : y > 9 ? dark : mid);
  }
  line(px, 4, 6, 10, 6, light);
}
function meat(px: Px, r: () => number, pal: string[], edge: string) {
  for (let y = 3; y < 14; y++) for (let x = 2; x < 15; x++) {
    const u = (x - 8.5) / 6, v = (y - 8.5) / 4.6, d = u * u + v * v;
    if (d < 0.78) px(x, y, pal[Math.floor(r() * pal.length)]);
    else if (d < 1) px(x, y, edge);
  }
  for (let x = 5; x < 12; x++) px(x, 7, '#ffffff55');
}
for (const t of TOOL_TYPES) for (const m of MATERIALS) {
  const id = (I as Record<string, number>)[`${m.key}_${t.key}`];
  SPRITES[id] = (px) => drawTool(px, t.type, m.color, m.dark);
}

/** Atlas de ítems: 16 columnas x N filas de 16 px. */
export function buildItemAtlas(): HTMLCanvasElement {
  const rows = Math.ceil(ITEM_SPRITES / ITEM_COLS);
  const c = document.createElement('canvas');
  c.width = ITEM_COLS * 16; c.height = Math.max(1, rows) * 16;
  const g = c.getContext('2d')!;
  for (const key of Object.keys(SPRITES)) {
    const id = Number(key), s = itemDef(id).sprite;
    const ox = (s % ITEM_COLS) * 16, oy = Math.floor(s / ITEM_COLS) * 16;
    const px: Px = (x, y, col) => { if (x < 0 || y < 0 || x > 15 || y > 15) return; g.fillStyle = col; g.fillRect(ox + x, oy + y, 1, 1); };
    SPRITES[id](px, mulberry32(id * 31));
  }
  return c;
}

export function itemIcon(atlas: HTMLCanvasElement, id: number): string {
  const s = itemDef(id).sprite;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!; g.imageSmoothingEnabled = false;
  g.drawImage(atlas, (s % ITEM_COLS) * 16, Math.floor(s / ITEM_COLS) * 16, 16, 16, 0, 0, 32, 32);
  return c.toDataURL();
}

/** 10 etapas de grietas (canvas 160x16). */
export function buildCracks(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 160; c.height = 16;
  const g = c.getContext('2d')!;
  const rnd = mulberry32(77);
  const segs: number[][] = [];
  for (let k = 0; k < 40; k++) {
    const last = segs.length && rnd() < 0.7 ? segs[Math.floor(rnd() * segs.length)] : [7 + rnd() * 2, 7 + rnd() * 2];
    const a = rnd() * Math.PI * 2, l = 2 + rnd() * 4;
    segs.push([last[0] + Math.cos(a) * l, last[1] + Math.sin(a) * l, last[0], last[1]]);
  }
  for (let st = 0; st < 10; st++) {
    const n = Math.floor(((st + 1) / 10) * segs.length);
    for (let i = 0; i < n; i++) {
      const s = segs[i];
      const steps = 8;
      for (let t = 0; t <= steps; t++) {
        const x = Math.floor(s[2] + ((s[0] - s[2]) * t) / steps), y = Math.floor(s[3] + ((s[1] - s[3]) * t) / steps);
        if (x < 0 || y < 0 || x > 15 || y > 15) continue;
        g.fillStyle = 'rgba(20,20,20,0.85)'; g.fillRect(st * 16 + x, y, 1, 1);
      }
    }
  }
  return c;
}

/** Iconos 9x9 del HUD: corazón, comida, burbuja (lleno/medio/vacío). */
export function hudIcon(kind: 'heart' | 'food' | 'bubble', fill: 0 | 1 | 2): string {
  const c = document.createElement('canvas'); c.width = c.height = 9;
  const g = c.getContext('2d')!;
  const masks: Record<string, string[]> = {
    heart: ['.XX...XX.', 'XooX.XooX', 'XoooXoooX', 'XoooooooX', '.XoooooX.', '..XoooX..', '...XoX...', '....X....', '.........'],
    food: ['......XX.', '.....XooX', '....XoooX', '...XoooX.', '..XoooX..', '.XoooX...', 'XooXX....', 'XooX.....', '.XX......'],
    bubble: ['..XXXXX..', '.XowwoXX.', 'XowoooooX', 'XooooooX.', 'XooooooX.', 'XooooooX.', '.XooooX..', '..XXXX...', '.........'],
  };
  const col = { heart: ['#ff1f1f', '#b30000'], food: ['#c98a4b', '#7a4a1e'], bubble: ['#5ab0ff', '#1d5fb8'] }[kind];
  masks[kind].forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    let color = '#1a1a1a';
    if (ch !== 'X') {
      const filled = fill === 2 || (fill === 1 && x < 5);
      color = filled ? (ch === 'w' ? '#ffffff' : col[0]) : '#3a3a3a';
      if (!filled && kind === 'bubble') return;
    }
    g.fillStyle = color; g.fillRect(x, y, 1, 1);
  }));
  return c.toDataURL();
}
