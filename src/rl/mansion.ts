// Plano de la mansión que construye la IA: 25 x 20 bloques, 3 plantas, escaleras interiores,
// tejado a cuatro aguas y 4 torres con almenas en las esquinas. Todo generado por código.
import { B } from '../blocks';

export interface Blueprint {
  /** tamaño de la caja (x, y, z) */
  sx: number; sy: number; sz: number;
  /** bloque de cada celda (0 = nada que construir); índice (y * sz + z) * sx + x */
  cells: Uint8Array;
  /** posición en la caja de la esquina del cuerpo principal */
  bx: number; bz: number;
  count: number;
}

export const bpIndex = (bp: Blueprint, x: number, y: number, z: number) => (y * bp.sz + z) * bp.sx + x;

export function mansion(): Blueprint {
  const W = 25, D = 20, T = 2;                 // cuerpo 25 x 20; las torres sobresalen 2 por cada lado
  const sx = W + 2 * T, sz = D + 2 * T, sy = 26;
  const cells = new Uint8Array(sx * sy * sz);
  const bp: Blueprint = { sx, sy, sz, cells, bx: T, bz: T, count: 0 };
  const set = (x: number, y: number, z: number, id: number) => {
    x += T; z += T;
    if (x < 0 || z < 0 || x >= sx || z >= sz || y < 0 || y >= sy) return;
    cells[bpIndex(bp, x, y, z)] = id;
  };
  const FLOORS = 3, FH = 5;                    // cada planta: suelo + 4 de pared
  // escalera: 2 de ancho junto a la pared del fondo, sube 4 escalones por planta
  const stairX0 = 14, stairZ = [D - 3, D - 2];
  for (let L = 0; L < FLOORS; L++) {
    const y0 = L * FH;
    // suelo (la planta baja va sobre la hierba: suelo de piedra pulida)
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const hole = L > 0 && x >= stairX0 && x <= stairX0 + 4 && stairZ.includes(z);
      if (!hole) set(x, y0, z, L === 0 ? B.STONE_BRICKS : B.PLANKS);
    }
    // paredes exteriores
    for (let y = y0 + 1; y <= y0 + 4; y++) {
      for (let x = 0; x < W; x++) for (const z of [0, D - 1]) set(x, y, z, wallBlock(x, y - y0, L, W, z === 0 && L === 0));
      for (let z = 1; z < D - 1; z++) for (const x of [0, W - 1]) set(x, y, z, wallBlock(z, y - y0, L, D, false));
    }
    // tabique central con puerta
    for (let y = y0 + 1; y <= y0 + 4; y++) for (let z = 1; z < D - 4; z++) {
      const door = (z === 8 || z === 9) && y <= y0 + 3;
      if (!door) set(12, y, z, B.PLANKS);
    }
    // escalones hacia la planta de arriba (las dos últimas plantas suben; la de arriba sube al tejado no)
    if (L < FLOORS - 1) for (let s = 0; s < 4; s++) for (const z of stairZ) set(stairX0 + s, y0 + 1 + s, z, B.COBBLE);
  }
  // techo de la última planta y tejado a cuatro aguas (anillos que se van estrechando)
  const yr = FLOORS * FH;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) set(x, yr, z, B.BRICKS);
  for (let k = 1; ; k++) {
    const x0 = k, x1 = W - 1 - k, z0 = k, z1 = D - 1 - k;
    if (x0 > x1 || z0 > z1) break;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++)
      if (x <= x0 + 1 || x >= x1 - 1 || z <= z0 + 1 || z >= z1 - 1) set(x, yr + k, z, B.BRICKS);   // 2 de grueso: cada anillo se apoya en el de abajo
  }
  // torres en las esquinas: 5 x 5, huecas, más altas que el tejado, con almenas
  const TOP = yr + 6;
  for (const cx of [0, W - 1]) for (const cz of [0, D - 1]) {
    for (let y = 0; y <= TOP + 1; y++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx, z = cz + dz, edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      if (y === TOP + 1) { if (edge && (dx + dz) % 2 === 0) set(x, y, z, B.STONE_BRICKS); continue; }  // almenas
      if (edge) {
        // puertas hacia la casa en cada planta (por los dos lados interiores), para no quedarse encerrado
        const inX = dx === (cx === 0 ? 2 : -2) && dz === (cz === 0 ? 1 : -1);
        const inZ = dz === (cz === 0 ? 2 : -2) && dx === (cx === 0 ? 1 : -1);
        if ((inX || inZ) && (y % FH === 1 || y % FH === 2)) { set(x, y, z, 0); continue; }
        const window = (y % FH === 2 || y % FH === 3) && (dx === 0 || dz === 0) && y > 0;
        set(x, y, z, window ? B.GLASS : B.STONE_BRICKS);
      } else set(x, y, z, y % FH === 0 ? (y === 0 ? B.STONE_BRICKS : B.PLANKS) : 0);
    }
  }
  let n = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i]) n++;
  bp.count = n;
  return bp;
}

/** Bloque de una pared exterior: troncos en las esquinas y cada 6, ventanas, puerta en la fachada. */
function wallBlock(a: number, h: number, L: number, len: number, front: boolean): number {
  const mid = Math.floor(len / 2);
  if (front && Math.abs(a - mid) <= 1 && h <= 3) return 0;          // puerta de entrada (3 de ancho)
  if (a === 0 || a === len - 1 || a % 6 === 0) return B.LOG;
  if ((h === 2 || h === 3) && a % 6 >= 2 && a % 6 <= 4) return B.GLASS;
  return L === 0 ? B.STONE_BRICKS : B.PLANKS;
}
