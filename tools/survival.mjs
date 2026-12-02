// Prueba de supervivencia: picar a mano, recoger, fabricar con la interfaz, horno, comer,
// caída, zombis, cerdos y antorchas. Capturas en shots/s_*.png.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve('dist');
const REMOTE = process.argv.find((a) => a.startsWith('http'));
const OUT = path.resolve('shots');
fs.mkdirSync(OUT, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith(path.sep) || f === ROOT) f = path.join(ROOT, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
}).listen(8769);
const URL0 = REMOTE || 'http://localhost:8769/';
const browser = await chromium.launch({
  executablePath: '/root/.hermes/tools/chromium-1248/chrome-linux64/chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };
async function open(viewport, touch, extra = '') {
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${URL0}?capture&seed=12345&rd=4&mode=survival${extra}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction('window.lab && window.lab.ready', null, { timeout: 120000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, 's_' + name + '.png'), timeout: 120000 });
const page = await open({ width: 1280, height: 720 }, false);
const ev = (fn, arg) => page.evaluate(fn, arg);

// 1. talar un árbol a mano
await ev(() => { lab.time(0.1); lab.step(1 / 30, 10); });
const log = await ev(() => {
  const p = lab.player.p, w = lab.world;
  let best = null;
  for (let dx = -40; dx <= 40; dx++) for (let dz = -40; dz <= 40; dz++) {
    const x = Math.floor(p[0]) + dx, z = Math.floor(p[2]) + dz, s = w.surface(x, z);
    for (let y = s; y > s - 8; y--) if (w.getBlock(x, y, z) === 6 && w.getBlock(x, y - 1, z) !== 6) {
      const d = dx * dx + dz * dz; if (!best || d < best.d) best = { x, y, z, d }; break;
    }
  }
  return best;
});
check('hay un árbol cerca', !!log, JSON.stringify(log));
if (log) {
  const r = await ev((t) => {
    // colocarse al lado (lado -x) mirando al tronco
    lab.teleport(t.x - 1.5, t.z + 0.5, t.y);
    for (let y = t.y; y < t.y + 2; y++) { lab.world.setBlock(t.x - 2, y, t.z, 0); lab.world.setBlock(t.x - 1, y, t.z, 0); }
    lab.world.setBlock(t.x - 2, t.y - 1, t.z, 3); lab.world.setBlock(t.x - 1, t.y - 1, t.z, 3);
    lab.look(-Math.PI / 2, -0.35);
    lab.step(1 / 30, 10);
    const tgt = lab.state().target;
    let secs = 0;
    while (tgt && lab.world.getBlock(tgt.x, tgt.y, tgt.z) === 6 && secs < 8) { lab.step(1 / 30, 3, { mine: true }); secs += 0.1; }
    lab.step(1 / 30, 40);
    return { tgt, secs, logs: lab.inv.count(6) };
  }, log);
  check('picar tronco a mano tarda ~3 s', r.secs > 2 && r.secs < 4.5, JSON.stringify(r));
  check('recoge el tronco', r.logs >= 1, `troncos=${r.logs}`);
}
await shot(page, '1_talar');

// 2. fabricar con clics en la interfaz: tronco -> tablones
await ev(() => { lab.inv.clear(); lab.setSlot(0, 6, 3); lab.openUI('player'); });
const clickSlot = (i, button = 'left') => page.locator('#inventory .slot').nth(i).click({ button });
// orden: 4 rejilla, 1 salida, 27 inventario, 9 barra
await clickSlot(32); await clickSlot(0); await clickSlot(4);
await shot(page, '2_inventario');
await clickSlot(33);
let st = await ev(() => ({ planks: lab.inv.count(5), logs: lab.inv.count(6) }));
await ev(() => lab.closeUI());
check('fabrica tablones con la rejilla 2x2', st.planks === 4, JSON.stringify(st));

// 3. mesa de trabajo 3x3 -> pico de madera
const r3 = await ev(() => {
  lab.inv.clear(); lab.setSlot(0, 5, 3); lab.setSlot(1, 256, 2);
  lab.openUI('table');
  const g = lab.ui.grid, take = (i, n) => { const s = lab.inv.slots[i]; s.n -= n; if (!s.n) lab.inv.slots[i] = null; return { id: s.id, n, dmg: 0 }; };
  g[0] = take(0, 1); g[1] = take(0, 1); g[2] = take(0, 1); g[4] = take(1, 1); g[7] = take(1, 1);
  lab.ui.render();
  return true;
});
await shot(page, '3_mesa');
await clickSlot(9, 'left');   // salida de la mesa (9 casillas antes)
await clickSlot(10 + 27);    // a la barra (casilla 0)
st = await ev(() => { const s = { pick: lab.inv.count(270) }; lab.closeUI(); return s; });
check('fabrica un pico de madera en la mesa', st.pick === 1, JSON.stringify(st));

// 4. horno
await ev(() => {
  const p = lab.player.p, x = Math.floor(p[0]) + 2, z = Math.floor(p[2]), y = Math.floor(p[1]);
  lab.world.setBlock(x, y, z, 31);
  const f = new (lab.containers.constructor)();
  lab.inv.clear(); lab.setSlot(0, 14, 3); lab.setSlot(1, 257, 2);
});
const furn = await ev(() => {
  const p = lab.player.p, x = Math.floor(p[0]) + 2, z = Math.floor(p[2]), y = Math.floor(p[1]);
  lab.look(-Math.PI / 2, -0.3); lab.step(1 / 30, 3);
  const tgt = lab.state().target;
  lab.use();
  const f = lab.ui.furnace;
  if (!f) return { tgt, open: false };
  f.input = lab.inv.slots[0]; f.fuel = lab.inv.slots[1]; lab.inv.slots[0] = lab.inv.slots[1] = null;
  lab.step(1 / 10, 100);
  return { tgt, open: true, out: f.output, cook: f.cook };
});
await shot(page, '4_horno');
check('el horno funde hierro', furn.open && furn.out && furn.out.id === 258 && furn.out.n >= 1, JSON.stringify(furn));
await ev(() => lab.closeUI());

// 5. comer
const eat = await ev(() => { lab.stats.food = 10; lab.inv.clear(); lab.setSlot(0, 261, 2); lab.select(0); lab.look(0, 1.5); lab.step(1 / 30, 2); lab.use(); lab.step(1 / 30, 50); return { food: lab.stats.food, apples: lab.inv.count(261) }; });
check('comer una manzana', eat.food === 14 && eat.apples === 1, JSON.stringify(eat));

// 6. caída
const fall = await ev(() => { lab.stats.health = 20; lab.stats.invuln = 0; const p = lab.player.p; lab.teleport(p[0], p[2]); lab.step(1 / 30, 5); const q = lab.player.p; lab.teleport(q[0], q[2], q[1] + 10); lab.step(1 / 30, 60); return lab.stats.health; });
check('daño por caída', fall < 20 && fall > 10, `vida=${fall}`);

// 7. zombi de noche
const z = await ev(() => {
  lab.stats.health = 20; lab.time(0.75);
  const p = lab.player.p;
  let m = null;
  for (const [dx, dz] of [[3, 0], [0, 3], [-3, 0], [0, -3], [2, 2], [-2, -2], [4, 1]]) if (!m) m = lab.mobs.spawn('zombie', p[0] + dx, p[1] + 0.2, p[2] + dz);
  lab.look(-Math.PI / 2, -0.1);
  lab.step(1 / 30, 90);
  return { spawned: !!m, health: lab.stats.health, alive: m && m.deathT < 0 };
});
check('el zombi ataca de noche', z.spawned && z.health < 20, JSON.stringify(z));
await shot(page, '5_zombi');
const kill = await ev(() => {
  lab.stats.health = 20;
  lab.setSlot(0, 284); lab.select(0);
  const zb = lab.mobs.list.find((m) => m.type === 'zombie');
  lab.mobs.list.slice().forEach((m) => { if (m !== zb) { lab.scene.remove(m.group); lab.mobs.list.splice(lab.mobs.list.indexOf(m), 1); } });
  let hits = 0;
  for (let i = 0; i < 60 && zb && zb.deathT < 0; i++) {
    const p = lab.player.p, dx = zb.p[0] - p[0], dz = zb.p[2] - p[2];
    lab.look(Math.atan2(-dx, -dz), -0.25); lab.step(1 / 30, 1);
    if (lab.state().targetMob) { lab.attack(); hits++; }
    lab.step(1 / 30, 14);
  }
  lab.step(1 / 30, 40);
  return { hits, dead: !zb || zb.deathT >= 0, drops: lab.drops.list.length };
});
check('matar al zombi con espada de hierro', kill.dead && kill.hits > 0, JSON.stringify(kill));

// 8. antorchas de noche
await ev(() => {
  lab.mobs.clear(); lab.time(0.75); lab.stats.health = 20;
  const p = lab.player.p, w = lab.world;
  const x = Math.floor(p[0]), y = Math.floor(p[1]), zz = Math.floor(p[2]);
  for (const [dx, dz] of [[3, 0], [-3, 2], [0, -4], [2, 4]]) { w.setBlock(x + dx, y - 1, zz + dz, 4); w.setBlock(x + dx, y, zz + dz, 33); }
  lab.look(0.4, -0.45); lab.step(1 / 30, 5);
});
await shot(page, '6_antorchas_noche');

// 9. cerdos de día
const pig = await ev(() => {
  lab.time(0.12);
  const p = lab.player.p;
  for (let i = 0; i < 3; i++) lab.mobs.spawn('pig', p[0] + 3 + i, p[1] + 1, p[2] - 3 + i);
  lab.look(-2.2, -0.25); lab.step(1 / 30, 40);
  return lab.mobs.list.filter((m) => m.type === 'pig').length;
});
check('aparecen cerdos', pig >= 1, `cerdos=${pig}`);
await shot(page, '7_cerdos');
await ev(() => { lab.inv.clear(); [270, 271, 284, 5, 6, 33, 261, 263, 31].forEach((id, i) => lab.setSlot(i, id, i > 2 ? 12 : 1)); lab.openUI('player'); });
await shot(page, '8_inventario_lleno');
await ev(() => { lab.closeUI(); lab.openUI('creative'); });
await shot(page, '9_creativo');
await ev(() => lab.closeUI());
await page.close();

const mob = await open({ width: 844, height: 390 }, true, '&touch');
await mob.evaluate(() => { lab.time(0.12); lab.stats.health = 15; lab.stats.food = 17; lab.step(1 / 30, 20); });
await mob.screenshot({ path: path.join(OUT, 's_10_movil.png') });
await mob.evaluate(() => { lab.give(5, 20); lab.openUI('table'); });
await mob.screenshot({ path: path.join(OUT, 's_11_movil_mesa.png') });
await mob.close();

check('sin errores de consola', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close(); srv.close();
console.log(failed ? `${failed} FALLOS` : 'TODO OK');
process.exit(failed ? 1 : 0);
