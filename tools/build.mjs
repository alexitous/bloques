// Prueba del modo mansión: carga ?mansion, deja jugar a la red y hace capturas.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve('dist');
const REMOTE = process.argv.find((a) => a.startsWith('http'));
const SECS = Number(process.env.SECS || 90);
const OUT = path.resolve('shots');
fs.mkdirSync(OUT, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith(path.sep) || f === ROOT) f = path.join(ROOT, 'index.html');
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
}).listen(8771);
const browser = await chromium.launch({
  executablePath: '/root/.hermes/tools/chromium-1248/chrome-linux64/chrome',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${REMOTE || 'http://localhost:8771/'}?mansion&capture&rd=4&seed=${process.env.SEED || 777}`, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction('window.lab && window.lab.ready', null, { timeout: 120000 });
await page.waitForFunction(() => !document.getElementById('ai-panel').classList.contains('hidden'), null, { timeout: 30000 });
if (process.env.SPEED) await page.evaluate((v) => document.querySelector(`[data-speed="${v}"]`)?.click(), process.env.SPEED);
if (process.env.ORBIT) await page.evaluate(() => document.querySelector('[data-cam]')?.click());
let shotN = 0;
for (let t = 0; t < SECS; t += 15) {
  const st = await page.evaluate(() => { lab.step(1 / 30, 450); return { p: lab.player.p.map((v) => +v.toFixed(1)), inv: lab.inv.slots.filter(Boolean).map((s) => `${s.id}x${s.n}`) }; });
  const panel = await page.evaluate(() => document.getElementById('ai-panel').innerText.replace(/\n+/g, ' | '));
  const toasts = await page.evaluate(() => (window.__toasts ?? []).splice(0));
  console.log(`t=${t + 15}s`, JSON.stringify(st), panel, toasts.length ? 'AVISOS: ' + toasts.join(' / ') : '');
  if ((t / 15) % 2 === 1 || t + 15 >= SECS) await page.screenshot({ path: path.join(OUT, `build_${++shotN}.png`) });
}
console.log(errors.length ? 'ERRORES: ' + errors.slice(0, 5).join(' | ') : 'sin errores');
await browser.close(); srv.close();
