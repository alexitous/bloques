// Prueba de humo: sirve dist/, abre Chromium sin GPU, recorre el mundo con window.lab,
// rompe y pone bloques, y guarda capturas en shots/. Sale con código != 0 si algo falla.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve('dist');
const REMOTE = process.argv.find((a) => a.startsWith('http'));
const OUT = path.resolve('shots');
fs.mkdirSync(OUT, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith(path.sep) || f === ROOT) f = path.join(ROOT, 'index.html');
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d);
  });
}).listen(8767);
const URL0 = REMOTE || 'http://localhost:8767/';
const SEED = process.env.SEED || '12345';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/root/.hermes/tools/chromium-1248/chrome-linux64/chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };

async function open(viewport, touch, extra = '') {
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${URL0}?capture&seed=${SEED}&rd=${process.env.RD || 5}${extra.includes('mode=') ? '' : '&mode=creative'}${extra}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction('window.lab && window.lab.ready', null, { timeout: 120000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 120000 });
const ev = (page, fn, arg) => page.evaluate(fn, arg);

const page = await open({ width: 1280, height: 720 }, false);
let s = await ev(page, () => { lab.time(0.1); lab.step(1 / 30, 40); return lab.state(); });
check('arranca y dibuja', s.meshes > 20 && s.triangles > 5000, `mallas=${s.meshes} tris=${s.triangles} p=${s.p.map((n) => n.toFixed(1))}`);
check('jugador en el suelo', s.onGround || s.inWater, JSON.stringify(s.p));
await shot(page, '0_inicio');

// panorámica desde arriba
s = await ev(page, () => { const p = lab.player.p; lab.fly(true); lab.teleport(p[0], p[2], p[1] + 25); lab.look(0.6, -0.45); lab.step(1 / 30, 30); return lab.state(); });
await shot(page, '1_panoramica');
s = await ev(page, () => { lab.look(2.4, -0.3); lab.step(1 / 30, 30); return lab.state(); });
await shot(page, '2_panoramica_b');

// caminar
s = await ev(page, () => { const p = lab.player.p; lab.fly(false); lab.teleport(p[0], p[2]); lab.look(0.6, -0.1); lab.step(1 / 30, 20); return lab.state(); });
const p0 = s.p;
s = await ev(page, () => { lab.step(1 / 30, 45, { f: 1 }); return lab.state(); });
check('camina', Math.hypot(s.p[0] - p0[0], s.p[2] - p0[2]) > 2, `${Math.hypot(s.p[0] - p0[0], s.p[2] - p0[2]).toFixed(2)} bloques`);

// romper y poner
s = await ev(page, () => { lab.look(0, -1.2); lab.step(1 / 30, 2); return lab.state(); });
check('apunta a un bloque', !!s.target, JSON.stringify(s.target));
if (s.target) {
  const t = s.target;
  const r = await ev(page, (t) => {
    lab.breakBlock(); lab.step(1 / 30, 2);
    const after = lab.world.getBlock(t.x, t.y, t.z);
    return { after };
  }, t);
  check('rompe bloque', r.after === 0 || r.after === 9, JSON.stringify(r));
  await shot(page, '3_roto');
  const r2 = await ev(page, () => { lab.select(7); lab.setSlot(7, 11); lab.step(1 / 30, 2); const t = lab.state().target; lab.use(); lab.step(1 / 30, 2); return { t, b: t && lab.world.getBlock(t.x + t.nx, t.y + t.ny, t.z + t.nz) }; });
  check('pone bloque', r2.b === 11, JSON.stringify(r2));
}
// construir una pequeña torre de ladrillo para la foto
await ev(page, () => {
  const p = lab.player.p; const x = Math.floor(p[0]) + 3, z = Math.floor(p[2]) - 3; let y = Math.floor(p[1]);
  for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 3; dx++) for (let dz = 0; dz < 3; dz++) if (dx !== 1 || dz !== 1 || dy === 4) lab.world.setBlock(x + dx, y + dy, z + dz, [11, 10, 23, 5, 25][dy]);
  lab.look(-0.9, 0.0); lab.step(1 / 30, 3);
});
await shot(page, '4_construccion');

// noche
await ev(page, () => { lab.time(0.62); lab.look(-0.9, 0.3); lab.step(1 / 30, 3); });
await shot(page, '5_noche');
await ev(page, () => { lab.time(0.48); lab.look(-1.6, 0.05); lab.step(1 / 30, 3); });
await shot(page, '6_atardecer');

// bajo el agua: buscar océano
const w = await ev(page, () => {
  for (let r = 0; r < 600; r += 16) for (let a = 0; a < 16; a++) {
    const x = Math.round(Math.cos(a / 16 * Math.PI * 2) * r), z = Math.round(Math.sin(a / 16 * Math.PI * 2) * r);
    const c = lab.world.column(x, z); if (c.h < 36) return [x, z, c.h];
  }
  return null;
});
if (w) {
  s = await ev(page, (w) => { lab.time(0.15); lab.teleport(w[0] + 0.5, w[1] + 0.5, 37); lab.look(0.3, -0.2); lab.step(1 / 30, 60); return lab.state(); }, w);
  check('agua', s.inWater, JSON.stringify(s.p));
  await shot(page, '7_bajo_agua');
}
// rendimiento aproximado (swiftshader, sin GPU)
const perf = await ev(page, () => { const t = performance.now(); lab.step(1 / 60, 30); return (performance.now() - t) / 30; });
console.log(`ms/frame (CPU+swiftshader): ${perf.toFixed(1)}`);
for (let i = 0; i < 2; i++) console.log('bench ms/chunk', JSON.stringify(await ev(page, () => lab.bench())));
await page.close();

// móvil
const mob = await open({ width: 844, height: 390 }, true, '&touch');
await ev(mob, () => { lab.time(0.12); lab.step(1 / 30, 30); });
await shot(mob, '8_movil');
await mob.close();

check('sin errores de consola', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
srv.close();
console.log(failed ? `${failed} FALLOS` : 'TODO OK');
process.exit(failed ? 1 : 0);
