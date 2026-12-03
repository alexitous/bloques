/// <reference types="node" />
// Proceso de trabajo de la IA constructora: N entornos; protocolo binario por stdin/stdout.
// Entrada: N bytes (acciones). Salida por entorno: GRID bytes (relleno a múltiplo de 4) + float32[NX + 3] (extras, recompensa, fin, etapa final).
import { BuildEnv as Env, GRID, NX } from './buildenv';

const N = Number(process.argv[2] || 16);
let seed = Number(process.argv[3] || 1) >>> 0;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rnd;
const GP = Math.ceil(GRID / 4) * 4, REC = GP + 4 * (NX + 3);
const envs = Array.from({ length: N }, () => { const e = new Env(rnd); e.reset(); return e; });
const out = Buffer.alloc(N * REC);
const meta = { r: new Float32Array(N), d: new Float32Array(N), s: new Float32Array(N) };

function write() {
  for (let i = 0; i < N; i++) {
    const o = i * REC;
    const g = new Uint8Array(out.buffer, out.byteOffset + o, GRID);
    const x = new Float32Array(out.buffer, out.byteOffset + o + GP, NX + 3);
    envs[i].observe(g, x);
    x[NX] = meta.r[i]; x[NX + 1] = meta.d[i]; x[NX + 2] = meta.s[i];
  }
  process.stdout.write(out);
}

let buf = Buffer.alloc(0);
process.stdin.on('data', (d: Buffer) => {
  buf = Buffer.concat([buf, d]);
  while (buf.length >= N) {
    const acts = buf.subarray(0, N);
    for (let i = 0; i < N; i++) {
      const e = envs[i];
      const { r, done } = e.step(acts[i]);
      meta.r[i] = r; meta.d[i] = done ? 1 : 0; meta.s[i] = done ? e.bestStage() : -1;
      if (done) e.reset();
    }
    buf = buf.subarray(N);
    write();
  }
});
process.stdin.on('end', () => process.exit(0));
write();
