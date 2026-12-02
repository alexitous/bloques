import { describe, expect, it } from 'vitest';
import { B } from './blocks';
import { I, breakTime, canHarvest, harvestDrops, matchRecipe } from './items';
import { Furnace, Inventory, consumeGrid, craftResult, mk, wear, type Slot } from './inventory';
import { Stats } from './survival';
import { World } from './world';
import { meshChunk } from './mesher';

const grid = (ids: number[]): Slot[] => ids.map((id) => (id ? mk(id) : null));
const P = B.PLANKS, S = I.STICK, C = B.COBBLE;

describe('fabricación', () => {
  it('tronco -> 4 tablones en cualquier casilla', () => {
    expect(craftResult(grid([0, 0, 0, B.LOG]), 2)).toEqual(mk(B.PLANKS, 4));
    expect(craftResult(grid([0, 0, 0, 0, B.LOG, 0, 0, 0, 0]), 3)).toEqual(mk(B.PLANKS, 4));
  });
  it('palos, mesa y antorchas', () => {
    expect(craftResult(grid([P, 0, P, 0]), 2)).toEqual(mk(S, 4));
    expect(craftResult(grid([0, P, 0, P]), 2)).toEqual(mk(S, 4));
    expect(craftResult(grid([P, P, P, P]), 2)).toEqual(mk(B.CRAFTING_TABLE, 1));
    expect(craftResult(grid([I.COAL, 0, S, 0]), 2)).toEqual(mk(B.TORCH, 4));
  });
  it('herramientas en la mesa 3x3 (y espejo del hacha)', () => {
    expect(craftResult(grid([P, P, P, 0, S, 0, 0, S, 0]), 3)).toEqual(mk(I.WOOD_PICK, 1));
    expect(craftResult(grid([C, C, C, 0, S, 0, 0, S, 0]), 3)).toEqual(mk(I.STONE_PICK, 1));
    expect(craftResult(grid([C, C, 0, C, S, 0, 0, S, 0]), 3)).toEqual(mk(I.STONE_AXE, 1));
    expect(craftResult(grid([0, C, C, 0, S, C, 0, S, 0]), 3)).toEqual(mk(I.STONE_AXE, 1));
    expect(craftResult(grid([0, I.DIAMOND, 0, 0, I.DIAMOND, 0, 0, S, 0]), 3)).toEqual(mk(I.DIAMOND_SWORD, 1));
    expect(craftResult(grid([C, C, C, C, 0, C, C, C, C]), 3)).toEqual(mk(B.FURNACE, 1));
    expect(craftResult(grid([P, P, P, P, 0, P, P, P, P]), 3)).toEqual(mk(B.CHEST, 1));
  });
  it('no encaja lo que no es receta; el pico no cabe en 2x2', () => {
    expect(matchRecipe([P, S, 0, 0], 2)).toBeNull();
    expect(craftResult(grid([P, P, 0, S]), 2)).toBeNull();
  });
  it('consumir la rejilla gasta uno de cada', () => {
    const g: Slot[] = [mk(B.LOG, 3), null, null, null];
    consumeGrid(g);
    expect(g[0]!.n).toBe(2);
  });
});

describe('minado', () => {
  it('la piedra necesita pico y da roca', () => {
    expect(canHarvest(B.STONE, 0)).toBe(false);
    expect(harvestDrops(B.STONE, 0)).toEqual([]);
    expect(harvestDrops(B.STONE, I.WOOD_PICK)).toEqual([[B.COBBLE, 1]]);
    expect(breakTime(B.STONE, I.WOOD_PICK)).toBeLessThan(breakTime(B.STONE, 0));
    expect(breakTime(B.STONE, I.DIAMOND_PICK)).toBeLessThan(breakTime(B.STONE, I.STONE_PICK));
  });
  it('niveles: hierro con piedra, diamante con hierro', () => {
    expect(canHarvest(B.IRON, I.WOOD_PICK)).toBe(false);
    expect(canHarvest(B.IRON, I.STONE_PICK)).toBe(true);
    expect(canHarvest(B.DIAMOND, I.STONE_PICK)).toBe(false);
    expect(harvestDrops(B.DIAMOND, I.IRON_PICK)).toEqual([[I.DIAMOND, 1]]);
  });
  it('madera y tierra se pueden coger a mano; lecho de roca irrompible', () => {
    expect(harvestDrops(B.LOG, 0)).toEqual([[B.LOG, 1]]);
    expect(harvestDrops(B.GRASS, 0)).toEqual([[B.DIRT, 1]]);
    expect(breakTime(B.LOG, I.STONE_AXE)).toBeLessThan(breakTime(B.LOG, 0));
    expect(breakTime(B.BEDROCK, I.DIAMOND_PICK)).toBe(Infinity);
    expect(breakTime(B.TALLGRASS, 0)).toBe(0);
  });
  it('las herramientas se desgastan', () => {
    const s = mk(I.WOOD_PICK);
    for (let i = 0; i < 58; i++) expect(wear(s)).toBe(false);
    expect(wear(s)).toBe(true);
  });
});

describe('inventario y horno', () => {
  it('apila hasta 64 y llena la barra primero', () => {
    const inv = new Inventory();
    expect(inv.add(mk(B.DIRT, 100))).toBe(0);
    expect(inv.slots[0]!.n).toBe(64);
    expect(inv.slots[1]!.n).toBe(36);
    inv.add(mk(I.WOOD_PICK)); inv.add(mk(I.WOOD_PICK));
    expect(inv.count(I.WOOD_PICK)).toBe(2);
    expect(inv.slots[2]!.id).toBe(I.WOOD_PICK);
    expect(inv.slots[3]!.id).toBe(I.WOOD_PICK);
  });
  it('se llena y devuelve lo que no cabe', () => {
    const inv = new Inventory();
    expect(inv.add(mk(B.STONE, 64 * 36 + 5))).toBe(5);
  });
  it('el horno funde con combustible', () => {
    const f = new Furnace();
    f.input = mk(B.IRON, 2); f.fuel = mk(I.COAL, 1);
    for (let i = 0; i < 200; i++) f.tick(0.1);
    expect(f.output).toEqual(mk(I.IRON_INGOT, 2));
    expect(f.input).toBeNull();
    expect(f.fuel).toBeNull();
  });
  it('sin combustible no hace nada', () => {
    const f = new Furnace();
    f.input = mk(B.SAND, 1);
    for (let i = 0; i < 200; i++) f.tick(0.1);
    expect(f.output).toBeNull();
  });
});

describe('vida y hambre', () => {
  it('daño, invulnerabilidad breve y muerte', () => {
    const s = new Stats();
    expect(s.damage(5)).toBe(true);
    expect(s.damage(5)).toBe(false);
    s.tick(1, { underwater: false, peaceful: false });
    s.damage(100);
    expect(s.dead).toBe(true);
  });
  it('el esfuerzo gasta saturación y luego hambre; comer recupera', () => {
    const s = new Stats();
    s.exhaust(4 * 5 + 4 * 3);
    expect(s.sat).toBe(0);
    expect(s.food).toBe(17);
    s.eat(8, 12.8);
    expect(s.food).toBe(20);
  });
  it('bajo el agua se acaba el aire y ahoga', () => {
    const s = new Stats();
    let hurt = 0;
    for (let i = 0; i < 200; i++) hurt += s.tick(0.1, { underwater: true, peaceful: false });
    expect(s.air).toBe(0);
    expect(hurt).toBeGreaterThan(0);
  });
});

describe('antorchas', () => {
  it('iluminan las caras cercanas (canal G) y se registran como fuente', () => {
    const w = new World(3);
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) w.generate(x, z);
    const before = meshChunk(w, 0, 0).opaque.col;
    const maxG = (c: Float32Array) => { let m = 0; for (let i = 1; i < c.length; i += 3) m = Math.max(m, c[i]); return m; };
    expect(maxG(before)).toBe(0);
    const y = w.surface(8, 8) + 1;
    w.setBlock(8, y, 8, B.TORCH);
    expect(w.lightSources(0, 0).length).toBe(4);
    expect(maxG(meshChunk(w, 0, 0).opaque.col)).toBeGreaterThan(0.1);
    expect(w.dirty.size).toBeGreaterThan(1);
    expect(w.blockLightAt(8.5, y + 0.5, 8.5)).toBe(14);
  });
});
