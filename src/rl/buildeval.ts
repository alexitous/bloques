// Evaluación de la IA constructora: la mansión desde cero, sin límite de 2000 pasos.
// Uso: node rl/buildeval.mjs rl/build1/agent.json [partidas] [semilla] [pasos máx]
import fs from 'fs';
import { BuildEnv, RESCUE_AFTER } from './buildenv';
import { BGRID, BNX } from './build';
import { BUILD_DIMS } from './builddriver';
import { Policy } from './policy';

const pol = new Policy(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), BUILD_DIMS);
const n = Number(process.argv[3] || 3);
let seed = Number(process.argv[4] || 1) >>> 0;
const MAXS = Number(process.argv[5] || 40000);
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rnd;
const g = new Uint8Array(BGRID), x = new Float32Array(BNX);
const t0 = performance.now();
const res: { done: number; total: number; steps: number; scaff: number }[] = [];
for (let e = 0; e < n; e++) {
  const env = new BuildEnv(rnd);
  env.reset(true);
  const b = env.body;
  let s = 0, marks = '';
  for (; s < MAXS && b.nDone < b.n; s++) {
    b.observe(g, x, (s % 2000) / 2000, env.oy);
    const p = pol.forward(g, x, (a) => b.canAct(a));
    b.act(pol.sample(p, rnd));
    if (b.idle >= RESCUE_AFTER) b.rescue();
    if (b.placedNow) b.scan(true);
    if (env.player.p[1] < 30) { marks += ' (cayó)'; break; }
    if ((s + 1) % 5000 === 0) marks += ` ${s + 1}:${b.nDone}`;
  }
  res.push({ done: b.nDone, total: b.n, steps: s, scaff: b.scaffolds.length });
  console.log(`ep ${e}: ${b.nDone}/${b.n} bloques (${((b.nDone / b.n) * 100).toFixed(1)} %) en ${s} pasos (${(s * 0.15 / 60).toFixed(1)} min de juego), recolocada ${b.rescues} veces |${marks}`);
}
const m = res.reduce((a, r) => a + r.done / r.total, 0) / n;
console.log(JSON.stringify({ n, mean_pct: +(m * 100).toFixed(1), complete: res.filter((r) => r.done === r.total).length, sec: Math.round((performance.now() - t0) / 1000) }));
