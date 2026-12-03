import { describe, expect, it } from 'vitest';
import { B } from '../blocks';
import { BuildEnv, G } from './buildenv';
import { BGRID, BNX, SCAFFOLD } from './build';
import { mansion } from './mansion';

describe('IA constructora', () => {
  it('la mansión es grande y se puede construir entera apoyando cada bloque en otro', () => {
    const bp = mansion();
    expect(bp.count).toBeGreaterThan(4000);
    const env = new BuildEnv(() => 0.1);   // 0.1 < 0.3: empieza sin obra
    env.reset();
    const b = env.body;
    expect(b.nDone).toBe(0);
    // construir «a mano» poniendo siempre algo apoyado hasta acabar
    let progress = true;
    while (progress) {
      progress = false;
      for (let k = 0; k < b.n; k++) if (!b.done[k] && b.supp[k] > 0) {
        env.world.setBlock(b.cx[k], b.cy[k], b.cz[k], b.cid[k]);
        b.done[k] = 1; b.nDone++;
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const j = b.cellAt(b.cx[k] + dx, b.cy[k] + dy, b.cz[k] + dz); if (j >= 0) b.supp[j]++;
        }
        progress = true;
      }
    }
    expect(b.nDone).toBe(b.n);
  });

  it('colocar pone el bloque al que mira y subir pone andamio que luego desaparece', () => {
    const env = new BuildEnv(() => 0.1);
    env.reset();
    const b = env.body, pl = env.player;
    // junto a la esquina del suelo de la planta baja, mirando hacia ella y hacia abajo
    pl.p = [b.ox + 6.5, G + 1.01, b.oz + 0.5 - 2];   // delante de la fachada (z menor)
    pl.yaw = 0; pl.pitch = -Math.PI / 6;              // yaw 0 = mirar hacia -z... se corrige abajo
    pl.yaw = Math.PI; b.updateAim();
    expect(b.aim).toBeGreaterThanOrEqual(0);
    const before = b.nDone;
    const { r } = env.step(10);
    expect(b.nDone).toBe(before + 1);
    expect(r).toBeGreaterThan(0.05);
    // andamio: en campo abierto, lejos de la obra
    pl.p = [b.ox - 8.5, G + 1.01, b.oz - 8.5];
    for (let i = 0; i < 5; i++) env.step(0);
    env.step(11);
    expect(env.world.getBlock(pl.p[0], G + 1, pl.p[2])).toBe(SCAFFOLD);
    expect(pl.p[1]).toBeCloseTo(G + 2, 1);
    pl.p = [b.ox - 14.5, G + 2.01, b.oz - 8.5];
    for (let i = 0; i < 10; i++) env.step(0);
    expect(env.world.getBlock(b.ox - 9, G + 1, b.oz - 9)).toBe(B.AIR);
  });

  it('observaciones del tamaño correcto con acciones al azar', () => {
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const env = new BuildEnv(rnd);
    env.reset();
    const g = new Uint8Array(BGRID), x = new Float32Array(BNX);
    for (let i = 0; i < 400; i++) {
      env.observe(g, x);
      expect(Math.max(...g)).toBeLessThan(7);
      const { done } = env.step(Math.floor(rnd() * 13));
      if (done) env.reset();
    }
  });
});
