// Mundo por chunks de 16x16x128, generación procedural determinista y registro de cambios del jugador.
import { B, EMIT, KIND, Kind } from './blocks';
import { Simplex, hash2, hash3, smoothstep } from './noise';

export const CS = 16;
export const H = 128;
export const SEA = 40;
export const Biome = { Ocean: 0, Plains: 1, Desert: 2, Mountain: 3, Snow: 4, Forest: 5 } as const;

export const cidx = (x: number, y: number, z: number) => (y * CS + z) * CS + x;
export const ckey = (cx: number, cz: number) => cx + ',' + cz;

export class Chunk {
  data = new Uint8Array(CS * CS * H);
  constructor(public cx: number, public cz: number) {}
}

export class World {
  chunks = new Map<string, Chunk>();
  edits = new Map<string, Map<number, number>>();
  dirty = new Set<string>();
  /** fuentes de luz por chunk (índices cidx) */
  emitters = new Map<string, Set<number>>();
  /** orientación de bloques con frente: "x,y,z" -> cara (0..5) */
  facing = new Map<string, number>();
  private nCont: Simplex; private nDet: Simplex; private nRidge: Simplex; private nTemp: Simplex;
  private nForest: Simplex; private nCaveA: Simplex; private nCaveB: Simplex; private nCheese: Simplex;

  constructor(public seed: number) {
    this.nCont = new Simplex(seed);
    this.nDet = new Simplex(seed + 1);
    this.nRidge = new Simplex(seed + 2);
    this.nTemp = new Simplex(seed + 3);
    this.nForest = new Simplex(seed + 4);
    this.nCaveA = new Simplex(seed + 5);
    this.nCaveB = new Simplex(seed + 6);
    this.nCheese = new Simplex(seed + 7);
  }

  /** Altura del terreno y bioma de una columna (función pura de la semilla). */
  column(x: number, z: number): { h: number; biome: number } {
    const c = this.nCont.fbm2(x * 0.0022, z * 0.0022, 4);
    const e = this.nDet.fbm2(x * 0.012, z * 0.012, 3);
    const r = 1 - Math.abs(this.nRidge.fbm2(x * 0.005, z * 0.005, 3));
    const m = smoothstep(0.02, 0.4, c);
    let h = SEA + 3 + c * 22 + e * 5 + m * r * r * 52;
    h = Math.floor(Math.max(3, Math.min(H - 24, h)));
    let biome: number;
    if (h <= SEA + 1) biome = Biome.Ocean;
    else if (h > 84) biome = Biome.Snow;
    else if (h > 74) biome = Biome.Mountain;
    else if (this.nTemp.fbm2(x * 0.0018, z * 0.0018, 2) > 0.22) biome = Biome.Desert;
    else if (this.nForest.fbm2(x * 0.008, z * 0.008, 2) > 0.12) biome = Biome.Forest;
    else biome = Biome.Plains;
    return { h, biome };
  }

  /** Ruido de cuevas muestreado cada 4 bloques e interpolado (mucho más barato que por vóxel). */
  private caveField(x0: number, z0: number, maxY: number): (lx: number, y: number, lz: number) => boolean {
    const NY = (maxY >> 2) + 2, N = 5;
    const A = new Float32Array(N * N * NY), Bn = new Float32Array(N * N * NY), Cn = new Float32Array(N * N * NY);
    for (let gy = 0; gy < NY; gy++) for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const x = x0 + gx * 4, y = gy * 4, z = z0 + gz * 4, i = (gy * N + gz) * N + gx;
      A[i] = this.nCaveA.noise3(x * 0.04, y * 0.07, z * 0.04);
      Bn[i] = this.nCaveB.noise3(x * 0.04, y * 0.07, z * 0.04);
      Cn[i] = y < 40 ? this.nCheese.noise3(x * 0.02, y * 0.045, z * 0.02) : -1;
    }
    const lerp3 = (G: Float32Array, lx: number, y: number, lz: number) => {
      const gx = lx >> 2, gy = y >> 2, gz = lz >> 2, fx = (lx & 3) / 4, fy = (y & 3) / 4, fz = (lz & 3) / 4;
      const i = (gy * N + gz) * N + gx, dy = N * N, dz = N;
      const c00 = G[i] + (G[i + 1] - G[i]) * fx, c01 = G[i + dz] + (G[i + dz + 1] - G[i + dz]) * fx;
      const c10 = G[i + dy] + (G[i + dy + 1] - G[i + dy]) * fx, c11 = G[i + dy + dz] + (G[i + dy + dz + 1] - G[i + dy + dz]) * fx;
      const c0 = c00 + (c01 - c00) * fz, c1 = c10 + (c11 - c10) * fz;
      return c0 + (c1 - c0) * fy;
    };
    return (lx, y, lz) => {
      const a = lerp3(A, lx, y, lz), b = lerp3(Bn, lx, y, lz);
      if (a * a + b * b < 0.011) return true;
      return y < 34 && lerp3(Cn, lx, y, lz) > 0.6;
    };
  }

  /** Olvida la caché del último chunk (llamar al borrar o regenerar chunks). */
  forget() { this.lch = undefined; this.lcx = this.lcz = NaN; }
  getChunk(cx: number, cz: number): Chunk | undefined { return this.chunks.get(ckey(cx, cz)); }

  private lcx = NaN; private lcz = NaN; private lch: Chunk | undefined;
  getBlock(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return B.AIR;
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    const cx = x >> 4, cz = z >> 4;
    let ch = this.lch;
    if (cx !== this.lcx || cz !== this.lcz || !ch) {
      ch = this.chunks.get(ckey(cx, cz));
      if (ch) { this.lcx = cx; this.lcz = cz; this.lch = ch; }
    }
    return ch ? ch.data[cidx(x & 15, y, z & 15)] : B.AIR;
  }

  setBlock(x: number, y: number, z: number, id: number): boolean {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y < 0 || y >= H) return false;
    const cx = x >> 4, cz = z >> 4, k = ckey(cx, cz);
    const ch = this.chunks.get(k);
    if (!ch) return false;
    const lx = x & 15, lz = z & 15, i = cidx(lx, y, lz);
    const old = ch.data[i];
    if (old === id) return false;
    ch.data[i] = id;
    let e = this.edits.get(k);
    if (!e) { e = new Map(); this.edits.set(k, e); }
    e.set(i, id);
    if (EMIT[old] || EMIT[id]) {
      let s = this.emitters.get(k);
      if (!s) { s = new Set(); this.emitters.set(k, s); }
      if (EMIT[id]) s.add(i); else s.delete(i);
    }
    this.dirty.add(k);
    // con luces cerca, el cambio afecta a los chunks vecinos que estén a menos de 15 bloques
    const lit = EMIT[old] || EMIT[id] || this.lightSources(cx, cz).length > 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const ex = dx < 0 ? lx + 1 : dx > 0 ? 16 - lx : 0, ez = dz < 0 ? lz + 1 : dz > 0 ? 16 - lz : 0;
      const touching = (dx === 0 || ex === 1) && (dz === 0 || ez === 1);
      if (touching || (lit && Math.max(ex, ez) <= 15)) this.dirty.add(ckey(cx + dx, cz + dz));
    }
    return true;
  }

  /** Fuentes de luz en el chunk y sus 8 vecinos: [x, y, z, nivel, ...] en coordenadas de mundo. */
  lightSources(cx: number, cz: number): number[] {
    const out: number[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const s = this.emitters.get(ckey(cx + dx, cz + dz));
      const ch = this.chunks.get(ckey(cx + dx, cz + dz));
      if (!s || !ch) continue;
      for (const i of s) {
        const id = ch.data[i];
        if (!EMIT[id]) continue;
        out.push((cx + dx) * CS + (i & 15), i >> 8, (cz + dz) * CS + ((i >> 4) & 15), EMIT[id]);
      }
    }
    return out;
  }

  /** Luz de bloque aproximada (0..15) para entidades: distancia Manhattan a la antorcha más cercana. */
  blockLightAt(x: number, y: number, z: number): number {
    const s = this.lightSources(Math.floor(x) >> 4, Math.floor(z) >> 4);
    let best = 0;
    for (let i = 0; i < s.length; i += 4) {
      const d = Math.abs(s[i] + 0.5 - x) + Math.abs(s[i + 1] + 0.5 - y) + Math.abs(s[i + 2] + 0.5 - z);
      best = Math.max(best, s[i + 3] - d);
    }
    return Math.max(0, Math.min(15, best));
  }

  exportEdits(): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    for (const [k, m] of this.edits) { const a: number[] = []; for (const [i, id] of m) a.push(i, id); if (a.length) out[k] = a; }
    return out;
  }
  importEdits(o: Record<string, number[]> | undefined) {
    if (!o) return;
    for (const k in o) { const m = new Map<number, number>(); const a = o[k]; for (let i = 0; i + 1 < a.length; i += 2) m.set(a[i], a[i + 1]); this.edits.set(k, m); }
  }

  generate(cx: number, cz: number): Chunk {
    const ch = new Chunk(cx, cz);
    const d = ch.data, x0 = cx * CS, z0 = cz * CS, seed = this.seed;
    const hs = new Int16Array(CS * CS), bs = new Uint8Array(CS * CS);
    let maxH = 0;
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const c = this.column(x0 + lx, z0 + lz);
      hs[lz * CS + lx] = c.h; bs[lz * CS + lx] = c.biome; if (c.h > maxH) maxH = c.h;
    }
    const isCave = this.caveField(x0, z0, maxH + 1);

    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const wx = x0 + lx, wz = z0 + lz;
      const h = hs[lz * CS + lx], biome = bs[lz * CS + lx];
      let top: number = B.GRASS, sub: number = B.DIRT;
      if (biome === Biome.Ocean) {
        top = sub = h < SEA - 5 ? (hash2(wx >> 2, wz >> 2, seed) < 0.4 ? B.GRAVEL : B.DIRT) : B.SAND;
        if (h < SEA - 1 && hash2(wx >> 2, wz >> 2, seed + 21) < 0.18) top = B.CLAY;
      }
      else if (biome === Biome.Desert) { top = sub = B.SAND; }
      else if (biome === Biome.Mountain) { top = sub = B.STONE; if (hash2(wx, wz, seed + 9) < 0.35) top = B.GRASS; }
      else if (biome === Biome.Snow) { top = B.SNOW; sub = B.STONE; }
      const depth = biome === Biome.Desert ? 5 : 3;
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id: number;
        if (y === 0 || (y <= 3 && hash3(wx, y, wz, seed) < 0.45 - y * 0.1)) id = B.BEDROCK;
        else if (y < h - depth) id = B.STONE;
        else if (y < h) id = sub;
        else if (y === h) id = top;
        else id = B.WATER;
        d[cidx(lx, y, lz)] = id;
      }
      // minerales en grupos de 2x2x2 y cuevas
      for (let y = 1; y < h; y++) {
        const i = cidx(lx, y, lz);
        if (d[i] === B.STONE) {
          const r = hash3(wx >> 1, y >> 1, wz >> 1, seed + 11);
          if (hash3(wx, y, wz, seed + 12) < 0.55) {
            if (r < 0.006 && y < 16) d[i] = B.DIAMOND;
            else if (r < 0.014 && y < 32) d[i] = B.GOLD;
            else if (r < 0.04 && y < 64) d[i] = B.IRON;
            else if (r < 0.08) d[i] = B.COAL;
          }
        }
        if (d[i] !== B.BEDROCK && y > 3 && !(biome === Biome.Ocean && y > h - 5) && y <= h && isCave(lx, y, lz)) {
          if (y === h || y >= SEA - 2 && biome === Biome.Ocean) continue;
          d[i] = B.AIR;
        }
      }
      if (isCave(lx, h, lz) && biome !== Biome.Ocean && h > SEA + 1) d[cidx(lx, h, lz)] = B.AIR;
    }

    const inside = (x: number, z: number) => x >= x0 && x < x0 + CS && z >= z0 && z < z0 + CS;
    const put = (x: number, y: number, z: number, id: number, replace = false) => {
      if (y < 0 || y >= H || !inside(x, z)) return;
      const i = cidx(x - x0, y, z - z0);
      if (replace || d[i] === B.AIR) d[i] = id;
    };

    // árboles y cactus (se miran 2 bloques de margen para que crucen bordes de chunk)
    for (let wz = z0 - 2; wz < z0 + CS + 2; wz++) for (let wx = x0 - 2; wx < x0 + CS + 2; wx++) {
      const r = hash2(wx, wz, seed + 7);
      if (r > 0.05) continue;
      const { h, biome } = inside(wx, wz) ? { h: hs[(wz - z0) * CS + wx - x0], biome: bs[(wz - z0) * CS + wx - x0] } : this.column(wx, wz);
      if (inside(wx, wz) && d[cidx(wx - x0, h, wz - z0)] === B.AIR) continue;
      if ((biome === Biome.Plains && r < 0.005) || (biome === Biome.Forest && r < 0.045) || (biome === Biome.Mountain && r < 0.004 && h < 80)) {
        const ht = 4 + Math.floor(hash2(wx, wz, seed + 8) * 3), top = h + ht;
        for (let ly = top - 2; ly <= top + 1; ly++) {
          const rad = ly <= top - 1 ? 2 : 1;
          for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && hash3(wx + dx, ly, wz + dz, seed) < 0.6) continue;
            if (ly === top + 1 && Math.abs(dx) + Math.abs(dz) === 2) continue;
            put(wx + dx, ly, wz + dz, B.LEAVES);
          }
        }
        for (let y = h + 1; y <= top; y++) put(wx, y, wz, B.LOG, true);
        put(wx, h, wz, B.DIRT, true);
      } else if (biome === Biome.Desert && r < 0.004 && inside(wx, wz)) {
        const ht = 1 + Math.floor(hash2(wx, wz, seed + 8) * 3);
        for (let y = h + 1; y <= h + ht; y++) put(wx, y, wz, B.CACTUS);
      }
    }

    // plantas
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const h = hs[lz * CS + lx];
      if (h + 1 >= H || d[cidx(lx, h, lz)] !== B.GRASS || d[cidx(lx, h + 1, lz)] !== B.AIR) continue;
      const r = hash2(x0 + lx, z0 + lz, seed + 13);
      const id = r < 0.1 ? B.TALLGRASS : r < 0.108 ? B.ROSE : r < 0.118 ? B.DANDELION : 0;
      if (id) d[cidx(lx, h + 1, lz)] = id;
    }

    const e = this.edits.get(ckey(cx, cz));
    this.emitters.delete(ckey(cx, cz));
    if (e) for (const [i, id] of e) {
      d[i] = id;
      if (EMIT[id]) { let s = this.emitters.get(ckey(cx, cz)); if (!s) { s = new Set(); this.emitters.set(ckey(cx, cz), s); } s.add(i); }
    }
    this.chunks.set(ckey(cx, cz), ch);
    this.forget();
    return ch;
  }

  /** Superficie (primer bloque sólido de arriba abajo) en un chunk ya generado. */
  surface(x: number, z: number): number {
    for (let y = H - 1; y > 0; y--) { const id = this.getBlock(x, y, z); if (id && KIND[id] !== Kind.Cross) return y; }
    return 0;
  }
}
