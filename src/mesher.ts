// Convierte un chunk en geometría: caras visibles, oclusión ambiental por vértice y luz de cielo por columna.
import { B, CUTOUT, KIND, Kind, OCCL, OPAQUE, SHADOW, TILES } from './blocks';
import { CS, H, World } from './world';

export const ATLAS_COLS = 8, ATLAS_ROWS = 4;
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
  vert(x: number, y: number, z: number, uv: Float32Array, uvi: number, c: number) {
    const n = this.n++;
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z;
    this.uv[n * 2] = uv[uvi]; this.uv[n * 2 + 1] = uv[uvi + 1];
    this.col[n * 3] = this.col[n * 3 + 1] = this.col[n * 3 + 2] = c;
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
const LIGHT_LIN = new Float32Array(H + 2);   // por profundidad bajo la sombra
for (let d = 0; d < LIGHT_LIN.length; d++) LIGHT_LIN[d] = lin(d === 0 ? 1 : Math.max(0.3, 0.66 - d * 0.03));

const PW = CS + 2, PH = H + 2;   // relleno: x,z en -1..CS, y en -1..H
const SX = 1, SZ = PW, SY = PW * PW;
// desplazamientos (en el array relleno) de los 3 vecinos de oclusión de cada esquina
const AO_OFF: Int32Array[] = FACES.map((F) => {
  const ax = F.dir[0] !== 0 ? 0 : F.dir[1] !== 0 ? 1 : 2;
  const ua = ax === 0 ? 1 : 0, va = ax === 2 ? 1 : 2;
  const stride = [SX, SY, SZ];
  const base = F.dir[0] * SX + F.dir[1] * SY + F.dir[2] * SZ;
  const o = new Int32Array(12);
  F.corners.forEach((c, k) => {
    const su = (c[ua] ? 1 : -1) * stride[ua], sv = (c[va] ? 1 : -1) * stride[va];
    o[k * 3] = base + su; o[k * 3 + 1] = base + sv; o[k * 3 + 2] = base + su + sv;
  });
  return o;
});
const NOFF = FACES.map((F) => F.dir[0] * SX + F.dir[1] * SY + F.dir[2] * SZ);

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

  const O = new Buf(), C = new Buf(), W = new Buf();
  const ao = [0, 0, 0, 0];

  for (let y = 0; y <= maxY; y++) for (let z = 1; z <= CS; z++) for (let x = 1; x <= CS; x++) {
    const i = (y + 1) * SY + z * SZ + x;
    const id = pad[i];
    if (!id) continue;
    const kind = KIND[id];
    if (kind === Kind.Cross) {
      const t = hm[z * PW + x], l = LIGHT_LIN[y >= t ? 0 : t - y] * 0.9, uv = UVT[TILES[id][2]];
      for (const q of [[0.15, 0.15, 0.85, 0.85], [0.15, 0.85, 0.85, 0.15]]) {
        C.reserve(4, 12);
        const b = C.n;
        C.vert(x - 1 + q[0], y, z - 1 + q[1], uv, 0, l);
        C.vert(x - 1 + q[2], y, z - 1 + q[3], uv, 4, l);
        C.vert(x - 1 + q[0], y + 1, z - 1 + q[1], uv, 2, l);
        C.vert(x - 1 + q[2], y + 1, z - 1 + q[3], uv, 6, l);
        C.tri(b, b + 1, b + 2); C.tri(b + 2, b + 1, b + 3); C.tri(b, b + 2, b + 1); C.tri(b + 2, b + 3, b + 1);
      }
      continue;
    }
    const water = kind === Kind.Water;
    const aboveWater = pad[i + SY] === B.WATER;
    const buf = water ? W : CUTOUT[id] ? C : O;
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
      const k0 = SHADE_LIN[f] * light;
      const uv = UVT[TILES[id][F.slot]];
      const off = AO_OFF[f];
      buf.reserve(4, 6);
      const base = buf.n;
      for (let k = 0; k < 4; k++) {
        const c = F.corners[k];
        let a = 3;
        if (!water && ny >= 0 && ny < H) {
          const s1 = OCCL[pad[i + off[k * 3]]], s2 = OCCL[pad[i + off[k * 3 + 1]]], s3 = OCCL[pad[i + off[k * 3 + 2]]];
          a = s1 && s2 ? 0 : 3 - (s1 + s2 + s3);
        }
        ao[k] = a;
        const py = water && c[1] === 1 && !aboveWater ? y + 0.88 : y + c[1];
        buf.vert(x - 1 + c[0], py, z - 1 + c[2], uv, (c[3] * 2 + c[4]) * 2, k0 * AO_LIN[a]);
      }
      if (ao[0] + ao[3] > ao[1] + ao[2]) { buf.tri(base, base + 1, base + 3); buf.tri(base, base + 3, base + 2); }
      else { buf.tri(base, base + 1, base + 2); buf.tri(base + 2, base + 1, base + 3); }
    }
  }
  return { opaque: O.out(), cutout: C.out(), water: W.out() };
}
