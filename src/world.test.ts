import { describe, expect, it } from 'vitest';
import { B, SOLID } from './blocks';
import { CS, H, SEA, World } from './world';
import { meshChunk } from './mesher';
import { Player, raycast } from './player';

function gen(w: World, r = 1) { for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) w.generate(x, z); }

describe('mundo', () => {
  it('es determinista con la misma semilla', () => {
    const a = new World(42), b = new World(42);
    expect(a.generate(3, -2).data).toEqual(b.generate(3, -2).data);
    expect(new World(43).generate(3, -2).data).not.toEqual(a.generate(3, -2).data);
  });
  it('tiene lecho de roca, superficie razonable y agua al nivel del mar', () => {
    const w = new World(7); gen(w, 2);
    let water = 0, land = 0;
    for (let x = -32; x < 32; x += 3) for (let z = -32; z < 32; z += 3) {
      expect(w.getBlock(x, 0, z)).toBe(B.BEDROCK);
      const s = w.surface(x, z);
      expect(s).toBeGreaterThan(3); expect(s).toBeLessThan(H - 1);
      if (w.getBlock(x, s, z) === B.WATER) water++; else land++;
    }
    expect(land + water).toBeGreaterThan(0);
  });
  it('setBlock registra cambios, marca chunks y los reaplica al regenerar', () => {
    const w = new World(1); gen(w);
    w.dirty.clear();
    w.setBlock(15, 70, 3, B.BRICKS);
    expect(w.getBlock(15, 70, 3)).toBe(B.BRICKS);
    expect([...w.dirty].sort()).toEqual(['0,0', '1,0']);
    const saved = w.exportEdits();
    const w2 = new World(1); w2.importEdits(saved); w2.generate(0, 0);
    expect(w2.getBlock(15, 70, 3)).toBe(B.BRICKS);
  });
  it('coordenadas negativas', () => {
    const w = new World(1); gen(w);
    w.setBlock(-1, 100, -16, B.GLASS);
    expect(w.getChunk(-1, -1)!.data[(100 * CS + 0) * CS + 15]).toBe(B.GLASS);
    expect(w.getBlock(-0.5, 100.2, -15.9)).toBe(B.GLASS);
  });
});

describe('mallado', () => {
  it('un bloque aislado en el aire produce 6 caras', () => {
    const w = new World(5); gen(w);
    const before = meshChunk(w, 0, 0).opaque.index.length;
    w.setBlock(8, H - 2, 8, B.STONE);
    const after = meshChunk(w, 0, 0).opaque.index.length;
    expect(after - before).toBe(6 * 6);
  });
  it('dos bloques juntos ocultan la cara compartida', () => {
    const w = new World(5); gen(w);
    const before = meshChunk(w, 0, 0).opaque.index.length;
    w.setBlock(8, H - 2, 8, B.STONE); w.setBlock(9, H - 2, 8, B.STONE);
    expect(meshChunk(w, 0, 0).opaque.index.length - before).toBe(10 * 6);
  });
});

describe('jugador', () => {
  it('cae y se apoya en el suelo', () => {
    const w = new World(9); gen(w);
    let s = w.surface(4, 4);
    while (!SOLID[w.getBlock(4, s, 4)]) s--;
    const p = new Player(); p.p = [4.5, s + 6, 4.5];
    for (let i = 0; i < 120; i++) p.update(1 / 60, { f: 0, r: 0, jump: false, down: false, sprint: false }, w);
    expect(p.onGround || p.inWater).toBe(true);
    if (p.onGround) expect(p.p[1]).toBeCloseTo(s + 1, 3);
  });
  it('no atraviesa paredes', () => {
    const w = new World(9); gen(w);
    for (let y = 100; y < 104; y++) for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) w.setBlock(x, y, z, y === 100 ? B.STONE : 0);
    for (let y = 101; y < 104; y++) for (let x = 0; x < 16; x++) w.setBlock(x, y, 10, B.STONE);
    const p = new Player(); p.p = [5.5, 101, 5.5]; p.yaw = Math.PI; // mira hacia +z
    for (let i = 0; i < 180; i++) p.update(1 / 60, { f: 1, r: 0, jump: false, down: false, sprint: false }, w);
    expect(p.p[2]).toBeLessThanOrEqual(10 - 0.3 + 1e-6);
    expect(p.p[2]).toBeGreaterThan(9);
  });
  it('raycast encuentra el bloque y la normal', () => {
    const w = new World(9); gen(w);
    for (let x = 0; x < 16; x++) w.setBlock(x, 110, 4, 0);
    w.setBlock(6, 110, 4, B.PLANKS);
    const h = raycast(w, [2.5, 110.5, 4.5], [1, 0, 0], 10, (id) => id !== B.WATER)!;
    expect([h.x, h.y, h.z, h.nx, h.id]).toEqual([6, 110, 4, -1, B.PLANKS]);
    expect(SOLID[B.WATER]).toBe(0);
    expect(SEA).toBeLessThan(H);
  });
});
