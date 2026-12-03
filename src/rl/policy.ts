// Red del agente (exportada desde rl/train.py) ejecutada en el navegador: sin dependencias.
import { GRID as GRID0, NA as NA0, NCAT as NCAT0, NX as NX0 } from './core';

interface Raw { grid: number; ncat: number; nx: number; na: number; h: number; emb_q: string; emb_s: string; [k: string]: string | number }

const f32 = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); };
const i8 = (b64: string) => { const s = atob(b64), u = new Int8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = (s.charCodeAt(i) << 24) >> 24; return u; };

export class Policy {
  h: number;
  private embQ: Int8Array; private embS: Float32Array;
  private xw: Float32Array; private xb: Float32Array; private w1: Float32Array; private b1: Float32Array;
  private pw: Float32Array; private pb: Float32Array;
  private z0: Float32Array; private z1: Float32Array;
  readonly probs: Float32Array;
  readonly grid: number; readonly ncat: number; readonly nx: number; readonly na: number;

  /** dims: tamaños que espera quien la usa (por defecto, la IA que juega; la constructora pasa los suyos) */
  constructor(raw: Raw, dims: { grid: number; ncat: number; nx: number; na: number } = { grid: GRID0, ncat: NCAT0, nx: NX0, na: NA0 }) {
    if (raw.grid !== dims.grid || raw.ncat !== dims.ncat || raw.nx !== dims.nx || raw.na !== dims.na) throw new Error('agente incompatible');
    this.grid = raw.grid; this.ncat = raw.ncat; this.nx = raw.nx; this.na = raw.na;
    this.probs = new Float32Array(this.na);
    this.h = raw.h;
    this.embQ = i8(raw.emb_q); this.embS = f32(raw.emb_s);
    this.xw = f32(raw.xin_w as string); this.xb = f32(raw.xin_b as string);
    this.w1 = f32(raw.h1_w as string); this.b1 = f32(raw.h1_b as string);
    this.pw = f32(raw.pi_w as string); this.pb = f32(raw.pi_b as string);
    this.z0 = new Float32Array(this.h); this.z1 = new Float32Array(this.h);
  }

  static async load(url: string, dims?: { grid: number; ncat: number; nx: number; na: number }) {
    const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return new Policy(await r.json(), dims);
  }

  /** Probabilidades de cada acción (las acciones no válidas quedan a 0). */
  forward(grid: Uint8Array, x: Float32Array, mask: (a: number) => boolean): Float32Array {
    const h = this.h, z0 = this.z0, z1 = this.z1, NX = this.nx, NCAT = this.ncat, GRID = this.grid, NA = this.na;
    // capa 1: suma de filas de la tabla (una por casilla) + lineal de extras
    for (let j = 0; j < h; j++) { let s = this.xb[j]; const o = j * NX; for (let k = 0; k < NX; k++) s += this.xw[o + k] * x[k]; z0[j] = s; }
    for (let c = 0; c < GRID; c++) {
      const row = c * NCAT + grid[c], sc = this.embS[row], o = row * h;
      for (let j = 0; j < h; j++) z0[j] += this.embQ[o + j] * sc;
    }
    for (let j = 0; j < h; j++) if (z0[j] < 0) z0[j] = 0;
    for (let j = 0; j < h; j++) { let s = this.b1[j]; const o = j * h; for (let k = 0; k < h; k++) s += this.w1[o + k] * z0[k]; z1[j] = s > 0 ? s : 0; }
    let mx = -Infinity;
    const p = this.probs;
    for (let a = 0; a < NA; a++) {
      if (!mask(a)) { p[a] = -Infinity; continue; }
      let s = this.pb[a]; const o = a * h; for (let k = 0; k < h; k++) s += this.pw[o + k] * z1[k];
      p[a] = s; if (s > mx) mx = s;
    }
    let sum = 0;
    for (let a = 0; a < NA; a++) { p[a] = p[a] === -Infinity ? 0 : Math.exp(p[a] - mx); sum += p[a]; }
    for (let a = 0; a < NA; a++) p[a] /= sum;
    return p;
  }

  sample(p: Float32Array, rnd = Math.random): number {
    const NA = this.na;
    let u = rnd(), a = 0;
    for (; a < NA - 1; a++) { u -= p[a]; if (u <= 0) break; }
    return a;
  }
}
