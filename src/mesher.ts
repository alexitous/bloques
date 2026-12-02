// Convierte un chunk en geometría: caras visibles, oclusión ambiental por vértice,
// luz de cielo por columna (canal R) y luz de antorchas propagada (canal G).
import { B, CUTOUT, FRONT, KIND, Kind, OCCL, OPAQUE, SHADOW, TILES } from './blocks';
import { CS, H, World } from './world';

export const ATLAS_COLS = 8, ATLAS_ROWS = 8;
const EPS = 0.002;

export function tileUV(t: number, u: number, v: number): [number, number] {
  const col = t % ATLAS_COLS, row = Math.floor(t / ATLAS_COLS);
  return [(col + EPS + u * (1 - 2 * EPS)) / ATLAS_COLS, 1 - (row + 1 - EPS - v * (1 - 2 * EPS)) / ATLAS_ROWS];
}
// UV precalculadas: [tile][u][v] -> (u,v)
const UVT: Float32Array[] = [];
for (let t = 0; t < ATLAS_COLS * ATLAS_ROWS; t++) {
  const a = new Float32Array(8);
  for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const [x, y] = tileUV(t, u, v); a[(u * 2 + v) * 2] = x; a[(u * 2 + v) * 2 + 1] = y; }
  UVT.push(a);
}

export interface MeshPart { pos: Float32Array; uv: Float32Array; col: Float32Array; index: Uint32Array }
export interface ChunkMesh { opaque: MeshPart; cutout: MeshPart; water: MeshPart }

class Buf {
  pos = new Float32Array(4096 * 3); uv = new Float32Array(4096 * 2); col = new Float32Array(4096 * 3); index = new Uint32Array(6144);
  n = 0; ni = 0;
  reserve(verts: number, idx: number) {
    if ((this.n + verts) * 3 > this.pos.length) {
      const g = (a: Float32Array) => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
      this.pos = g(this.pos); this.uv = g(this.uv); this.col = g(this.col);
    }
    if (this.ni + idx > this.index.length) { const b = new Uint32Array(this.index.length * 2); b.set(this.index); this.index = b; }
  }
  vert(x: number, y: number, z: number, u: number, v: number, sky: number, blk: number) {
    const n = this.n++;
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z;
    this.uv[n * 2] = u; this.uv[n * 2 + 1] = v;
    this.col[n * 3] = sky; this.col[n * 3 + 1] = blk; this.col[n * 3 + 2] = sky;
  }
  tri(a: number, b: number, c: number) { this.index[this.ni++] = a; this.index[this.ni++] = b; this.index[this.ni++] = c; }
  out(): MeshPart {
    return { pos: this.pos.slice(0, this.n * 3), uv: this.uv.slice(0, this.n * 2), col: this.col.slice(0, this.n * 3), index: this.index.slice(0, this.ni) };
  }
}

// slot: 0 = arriba, 1 = abajo, 2 = lado; esquinas: [x, y, z, u, v]
export const FACES = [
  { dir: [-1, 0, 0], slot: 2, shade: 0.72, corners: [[0, 1, 0, 0, 1], [0, 0, 0, 0, 0], [0, 1, 1, 1, 1], [0, 0, 1, 1, 0]] },
  { dir: [1, 0, 0], slot: 2, shade: 0.72, corners: [[1, 1, 1, 0, 1], [1, 0, 1, 0, 0], [1, 1, 0, 1, 1], [1, 0, 0, 1, 0]] },
  { dir: [0, -1, 0], slot: 1, shade: 0.5, corners: [[1, 0, 1, 1, 0], [0, 0, 1, 0, 0], [1, 0, 0, 1, 1], [0, 0, 0, 0, 1]] },
  { dir: [0, 1, 0], slot: 0, shade: 1.0, corners: [[0, 1, 1, 1, 1], [1, 1, 1, 0, 1], [0, 1, 0, 1, 0], [1, 1, 0, 0, 0]] },
  { dir: [0, 0, -1], slot: 2, shade: 0.86, corners: [[1, 0, 0, 0, 0], [0, 0, 0, 1, 0], [1, 1, 0, 0, 1], [0, 1, 0, 1, 1]] },
  { dir: [0, 0, 1], slot: 2, shade: 0.86, corners: [[0, 0, 1, 0, 0], [1, 0, 1, 1, 0], [0, 1, 1, 0, 1], [1, 1, 1, 1, 1]] },
];
const lin = (v: number) => Math.pow(v, 2.2);
const AO_LIN = [0.45, 0.65, 0.82, 1].map(lin);
const SHADE_LIN = FACES.map((f) => lin(f.shade));
const LIGHT_LIN = new Float32Array(H + 2);   // luz de cielo por profundidad bajo la sombra
for (let d = 0; d < LIGHT_LIN.length; d++) LIGHT_LIN[d] = lin(d === 0 ? 1 : Math.max(0.3, 0.66 - d * 0.03));
export const BLOCK_LIGHT = new Float32Array(16);   // luz de antorcha por nivel (lineal)
for (let l = 1; l < 16; l++) BLOCK_LIGHT[l] = lin(Math.pow(0.82, 15 - l));

const PW = CS + 2, PH = H + 2;   // relleno: x,z en -1..CS, y en -1..H
const SX = 1, SZ = PW, SY = PW * PW;
const LR = 15, LW = CS + LR * 2; // región de luz: chunk ± 15 bloques
const LSZ = LW, LSY = LW * LW;
function cornerOffsets(F: (typeof FACES)[number], sx: number, sy: number, sz: number): Int32Array {
  const ax = F.dir[0] !== 0 ? 0 : F.dir[1] !== 0 ? 1 : 2;
  const ua = ax === 0 ? 1 : 0, va = ax === 2 ? 1 : 2;
  const stride = [sx, sy, sz];
  const base = F.dir[0] * sx + F.dir[1] * sy + F.dir[2] * sz;
  const o = new Int32Array(16);
  F.corners.forEach((c, k) => {
    const su = (c[ua] ? 1 : -1) * stride[ua], sv = (c[va] ? 1 : -1) * stride[va];
    o[k * 4] = base; o[k * 4 + 1] = base + su; o[k * 4 + 2] = base + sv; o[k * 4 + 3] = base + su + sv;
  });
  return o;
}
// para cada esquina: [vecino de la cara, lado 1, lado 2, diagonal] en el array relleno y en el de luz
const AO_OFF = FACES.map((F) => cornerOffsets(F, SX, SY, SZ));
const L_OFF = FACES.map((F) => cornerOffsets(F, 1, LSY, LSZ));
const NOFF = FACES.map((F) => F.dir[0] * SX + F.dir[1] * SY + F.dir[2] * SZ);

/** Propaga la luz de las antorchas cercanas en una región de (16+30)² x H. */
function blockLight(world: World, cx: number, cz: number): Uint8Array | null {
  const src = world.lightSources(cx, cz);
  if (!src.length) return null;
  const ox = cx * CS - LR, oz = cz * CS - LR;
  const L = new Uint8Array(LW * LW * H);
  const q = new Int32Array(LW * LW * H > 600000 ? 600000 : LW * LW * H);
  let qh = 0, qt = 0;
  for (let i = 0; i < src.length; i += 4) {
    const x = src[i] - ox, y = src[i + 1], z = src[i + 2] - oz;
    if (x < 0 || z < 0 || x >= LW || z >= LW) continue;
    const j = y * LSY + z * LSZ + x;
    if (L[j] < src[i + 3]) { L[j] = src[i + 3]; q[qt++ % q.length] = j; }
  }
  while (qh < qt) {
    const j = q[qh++ % q.length], l = L[j];
    if (l <= 1) continue;
    const y = Math.floor(j / LSY), z = Math.floor((j % LSY) / LSZ), x = j % LSZ;
    for (let f = 0; f < 6; f++) {
      const nx = x + FACES[f].dir[0], ny = y + FACES[f].dir[1], nz = z + FACES[f].dir[2];
      if (nx < 0 || nz < 0 || ny < 0 || nx >= LW || nz >= LW || ny >= H) continue;
      const k = ny * LSY + nz * LSZ + nx;
      if (L[k] >= l - 1) continue;
      if (OPAQUE[world.getBlock(nx + ox, ny, nz + oz)]) continue;
      L[k] = l - 1; q[qt++ % q.length] = k;
    }
  }
  return L;
}

export function meshChunk(world: World, cx: number, cz: number): ChunkMesh {
  const pad = new Uint8Array(PW * PW * PH);
  pad.fill(255, 0, SY);   // capa y=-1: sólido
  let maxY = 0;
  for (let pz = 0; pz < PW; pz++) for (let px = 0; px < PW; px++) {
    const wx = cx * CS + px - 1, wz = cz * CS + pz - 1;
    const ch = world.getChunk(wx >> 4, wz >> 4);
    if (!ch) continue;
    const d = ch.data, lx = wx & 15, lz = wz & 15;
    const inner = px > 0 && px <= CS && pz > 0 && pz <= CS;
    for (let y = 0; y < H; y++) {
      const id = d[(y * CS + lz) * CS + lx];
      pad[(y + 1) * SY + pz * SZ + px] = id;
      if (id && inner && y > maxY) maxY = y;
    }
  }
  // altura de sombra por columna
  const hm = new Int16Array(PW * PW);
  for (let i = 0; i < PW * PW; i++) {
    let y = H - 1;
    while (y >= 0 && !SHADOW[pad[(y + 1) * SY + i]]) y--;
    hm[i] = y + 1;
  }
  const BL = blockLight(world, cx, cz);
  // índice en BL de la celda (x,y,z) en coordenadas del array relleno
  const lidx = (x: number, y: number, z: number) => y * LSY + (z - 1 + LR) * LSZ + (x - 1 + LR);

  const O = new Buf(), C = new Buf(), W = new Buf();
  const ao = [0, 0, 0, 0];

  for (let y = 0; y <= maxY; y++) for (let z = 1; z <= CS; z++) for (let x = 1; x <= CS; x++) {
    const i = (y + 1) * SY + z * SZ + x;
    const id = pad[i];
    if (!id) continue;
    const kind = KIND[id];
    if (kind === Kind.Cross) {
      const t = hm[z * PW + x], l = LIGHT_LIN[y >= t ? 0 : t - y] * 0.9, uv = UVT[TILES[id][2]];
      const bl = BL ? BLOCK_LIGHT[BL[lidx(x, y, z)]] * 0.9 : 0;
      for (const q of [[0.15, 0.15, 0.85, 0.85], [0.15, 0.85, 0.85, 0.15]]) {
        C.reserve(4, 12);
        const b = C.n;
        C.vert(x - 1 + q[0], y, z - 1 + q[1], uv[0], uv[1], l, bl);
        C.vert(x - 1 + q[2], y, z - 1 + q[3], uv[4], uv[5], l, bl);
        C.vert(x - 1 + q[0], y + 1, z - 1 + q[1], uv[2], uv[3], l, bl);
        C.vert(x - 1 + q[2], y + 1, z - 1 + q[3], uv[6], uv[7], l, bl);
        C.tri(b, b + 1, b + 2); C.tri(b + 2, b + 1, b + 3); C.tri(b, b + 2, b + 1); C.tri(b + 2, b + 3, b + 1);
      }
      continue;
    }
    if (kind === Kind.Torch) {
      // palito de 2/16 x 10/16 con la parte de arriba encendida
      const t = TILES[id][2], a = 7 / 16, b2 = 9 / 16, h = 10 / 16;
      for (let f = 0; f < 6; f++) {
        if (f === 2) continue;
        const F = FACES[f];
        C.reserve(4, 6);
        const base = C.n;
        for (const c of F.corners) {
          const px = c[0] ? b2 : a, py = c[1] ? h : 0, pz = c[2] ? b2 : a;
          let u: number, v: number;
          if (f === 3) { u = c[3] ? b2 : a; v = c[4] ? h : 8 / 16; }
          else { u = c[3] ? b2 : a; v = c[4] ? h : 0; }
          const [uu, vv] = tileUV(t, u, v);
          C.vert(x - 1 + px, y + py, z - 1 + pz, uu, vv, 1, 1);
        }
        C.tri(base, base + 1, base + 2); C.tri(base + 2, base + 1, base + 3);
      }
      continue;
    }
    const water = kind === Kind.Water;
    const aboveWater = pad[i + SY] === B.WATER;
    const buf = water ? W : CUTOUT[id] ? C : O;
    const front = FRONT[id] >= 0 ? world.facing.get(`${cx * CS + x - 1},${y},${cz * CS + z - 1}`) ?? 5 : -1;
    for (let f = 0; f < 6; f++) {
      const ni = i + NOFF[f];
      const n = y === H - 1 && f === 3 ? 0 : pad[ni];
      if (water) { if (n === B.WATER || OPAQUE[n] || (f === 2 && n !== 0)) continue; }
      else if (n !== 0) { if (OPAQUE[n]) continue; if (n === id && id !== B.LEAVES) continue; }
      const F = FACES[f];
      const ny = y + F.dir[1];
      const col = (z + F.dir[2]) * PW + x + F.dir[0];
      const t = hm[col];
      const light = ny >= H || ny >= t ? 1 : LIGHT_LIN[t - ny];
      const k0 = SHADE_LIN[f];
      const uv = UVT[f === front ? FRONT[id] : TILES[id][F.slot]];
      const off = AO_OFF[f], loff = L_OFF[f];
      const li = BL ? lidx(x, y, z) : 0;
      const inside = ny >= 0 && ny < H;
      buf.reserve(4, 6);
      const base = buf.n;
      for (let k = 0; k < 4; k++) {
        const c = F.corners[k];
        let a = 3;
        if (!water && inside) {
          const s1 = OCCL[pad[i + off[k * 4 + 1]]], s2 = OCCL[pad[i + off[k * 4 + 2]]], s3 = OCCL[pad[i + off[k * 4 + 3]]];
          a = s1 && s2 ? 0 : 3 - (s1 + s2 + s3);
        }
        ao[k] = a;
        let bl = 0;
        if (BL && inside) {
          // luz suave: media de las celdas no opacas alrededor de la esquina
          let sum = 0, cnt = 0;
          for (let q = 0; q < 4; q++) {
            if (q > 0 && OPAQUE[pad[i + off[k * 4 + q]]]) continue;
            const lj = li + loff[k * 4 + q];
            if (lj >= 0 && lj < BL.length) { sum += BL[lj]; cnt++; }
          }
          bl = cnt ? BLOCK_LIGHT[Math.round(sum / cnt)] : 0;
        }
        const py = water && c[1] === 1 && !aboveWater ? y + 0.88 : y + c[1];
        const uvi = (c[3] * 2 + c[4]) * 2;
        buf.vert(x - 1 + c[0], py, z - 1 + c[2], uv[uvi], uv[uvi + 1], k0 * AO_LIN[a] * light, k0 * AO_LIN[a] * bl);
      }
      if (ao[0] + ao[3] > ao[1] + ao[2]) { buf.tri(base, base + 1, base + 3); buf.tri(base, base + 3, base + 2); }
      else { buf.tri(base, base + 1, base + 2); buf.tri(base + 2, base + 1, base + 3); }
    }
  }
  return { opaque: O.out(), cutout: C.out(), water: W.out() };
}
