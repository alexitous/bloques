/// <reference types="node" />
// Evalúa un agente exportado (agent.json) con la misma red en JS que usa el navegador.
// Uso: node rl/eval.mjs rl/run1/agent.json [episodios] [semilla]
import fs from 'fs';
import { Env } from './env';
import { STAGES, GRID, NX } from './core';
import { Policy } from './policy';

const pol = new Policy(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const n = Number(process.argv[3] || 20);
let seed = Number(process.argv[4] || 4242) >>> 0;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = rnd;
const env = new Env(rnd);
const g = new Uint8Array(GRID), x = new Float32Array(NX);
const reach = new Array(STAGES.length + 1).fill(0), lens: number[] = [];
const t0 = performance.now();
for (let e = 0; e < n; e++) {
  env.reset();
  let done = false;
  while (!done) {
    env.observe(g, x);
    const p = pol.forward(g, x, (a) => env.body.canAct(a));
    done = env.step(pol.sample(p, rnd)).done;
  }
  const s = env.bestStage();
  for (let k = 0; k <= s; k++) reach[k]++;
  lens.push(env.t);
  process.stdout.write(`ep ${e}: etapa ${s} en ${env.t} pasos inv=${JSON.stringify([...env.inv.m].filter((kv) => kv[1]))} mesa=${env.body.compass[1][3].toFixed(2)} y=${env.player.p[1].toFixed(0)}\n`);
}
console.log(JSON.stringify({ n, reach: reach.slice(1).map((r) => +(r / n).toFixed(2)), meanLen: Math.round(lens.reduce((a, b) => a + b, 0) / n), sec: Math.round((performance.now() - t0) / 1000) }));
