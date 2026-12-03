// Entorno de entrenamiento de la IA constructora: mundo llano, la mansión del plano a medio hacer
// (para practicar todas las partes: cimientos, plantas altas, tejado y torres) y la IA cerca.
import { B } from '../blocks';
import { Player } from '../player';
import { CS, Chunk, H, World, cidx, ckey } from '../world';
import { BuildBody, BGRID, BNX, SCAFFOLD } from './build';
import { mansion, type Blueprint } from './mansion';

export const BMAX_STEPS = 2000;
/** pasos sin poner nada antes de recolocarla (60 s de juego) */
export const RESCUE_AFTER = 400;
export const G = 40;                          // altura de la hierba
const FLAT = (() => {
  const d = new Uint8Array(CS * CS * H);
  for (let y = 0; y <= G; y++) {
    const id = y === 0 ? B.BEDROCK : y < G - 3 ? B.STONE : y < G ? B.DIRT : B.GRASS;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) d[cidx(x, y, z)] = id;
  }
  return d;
})();
let BP: Blueprint | null = null;

export class BuildEnv {
  world!: World; player!: Player; body!: BuildBody;
  t = 0; placed = 0; ret = 0;
  ox = 0; oy = G + 1; oz = 0;
  private phi = 0;
  constructor(private rnd: () => number = Math.random) {}

  private ensureChunks(r = 2) {
    const cx = Math.floor(this.player.p[0] / CS), cz = Math.floor(this.player.p[2] / CS);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) this.flatChunk(cx + dx, cz + dz);
  }
  private flatChunk(cx: number, cz: number) {
    const k = ckey(cx, cz);
    if (this.world.chunks.has(k)) return;
    const ch = new Chunk(cx, cz); ch.data.set(FLAT); this.world.chunks.set(k, ch);
  }

  /** fresh: empezar la mansión desde cero y en el suelo (para evaluar). */
  reset(fresh = false) {
    BP ??= mansion();
    const bp = BP, rnd = this.rnd;
    this.world = new World(1);
    this.ox = -Math.floor(bp.sx / 2); this.oz = -Math.floor(bp.sz / 2); this.oy = G + 1;
    for (let cz = -4; cz <= 3; cz++) for (let cx = -4; cx <= 3; cx++) this.flatChunk(cx, cz);
    this.player = new Player();
    const w = this.world;
    this.body = new BuildBody(w, this.player, bp, this.ox, this.oy, this.oz, {
      place: (x, y, z, id) => { w.setBlock(x, y, z, id); },
      remove: (x, y, z) => { w.setBlock(x, y, z, B.AIR); },
    });
    // obra a medio hacer: se colocan las primeras celdas por capas (de abajo arriba, en orden aleatorio dentro de cada capa)
    const body = this.body, n = body.n;
    const frac = fresh || rnd() < 0.3 ? 0 : rnd() * 0.97;
    const order = Array.from({ length: n }, (_, k) => k).map((k) => [body.cy[k] + rnd() * 0.999, k]).sort((a, b) => a[0] - b[0]);
    const pre = Math.floor(frac * n);
    for (let i = 0; i < pre; i++) { const k = order[i][1]; w.setBlock(body.cx[k], body.cy[k], body.cz[k], body.cid[k]); }
    body.refresh();
    // dónde empieza: en el suelo alrededor, o (si hay obra) encima de algo ya construido
    const pl = this.player;
    let placedSpot = false;
    if (pre > 50 && rnd() < 0.5) {
      for (let tries = 0; tries < 50 && !placedSpot; tries++) {
        const k = order[Math.floor(rnd() * pre)][1], x = body.cx[k], y = body.cy[k], z = body.cz[k];
        if (w.getBlock(x, y + 1, z) === B.AIR && w.getBlock(x, y + 2, z) === B.AIR) { pl.p = [x + 0.5, y + 1.01, z + 0.5]; placedSpot = true; }
      }
    }
    if (!placedSpot) {
      for (;;) {
        const x = Math.floor((rnd() - 0.5) * 50), z = Math.floor((rnd() - 0.5) * 46);
        if (body.cellAt(x, this.oy, z) >= 0 || (x >= this.ox - 1 && x <= this.ox + bp.sx && z >= this.oz - 1 && z <= this.oz + bp.sz && rnd() < 0.7)) continue;
        if (w.getBlock(x, G + 1, z) !== B.AIR || w.getBlock(x, G + 2, z) !== B.AIR) continue;
        pl.p = [x + 0.5, G + 1.01, z + 0.5]; break;
      }
    }
    pl.yaw = Math.floor(rnd() * 12) * (Math.PI / 6); pl.pitch = 0;
    this.ensureChunks();
    this.t = 0; this.placed = 0; this.ret = 0;
    body.updateAim(); body.scan(true);
    this.phi = this.potential();
  }

  private potential(): number {
    const c = this.body.compass[0];
    return c[3] === 0 ? 0 : -c[3] * 24 * 0.01;
  }

  step(a: number): { r: number; done: boolean } {
    const body = this.body;
    body.act(a);
    let rescued = false;
    if (body.idle >= RESCUE_AFTER) rescued = body.rescue();
    this.ensureChunks();
    this.t++;
    let r = 0.1 * body.placedNow - 0.03 * body.scaffoldNow - (rescued ? 1 : 0);
    this.placed += body.placedNow;
    body.scan(body.placedNow > 0);
    const phi = this.potential();
    if (body.placedNow === 0 && !rescued) r += 0.997 * phi - this.phi;     // al cambiar de objetivo (tras poner) no se cobra el salto
    this.phi = phi;
    const p = this.player.p;
    const lost = p[1] < G - 5 || Math.abs(p[0]) > 45 || Math.abs(p[2]) > 45;
    if (lost) r -= 1;
    const complete = body.nDone >= body.n;
    if (complete) r += 20;
    const done = complete || lost || this.t >= BMAX_STEPS;
    this.ret += r;
    return { r, done };
  }

  /** Para las estadísticas: bloques puestos en el episodio, en centenas (0..10). */
  bestStage(): number { return Math.min(10, Math.floor(this.placed / 100)); }

  observe(grid: Uint8Array, x: Float32Array) { this.body.observe(grid, x, this.t / BMAX_STEPS, G + 1); }
}

export { BGRID as GRID, BNX as NX, SCAFFOLD };
