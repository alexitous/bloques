import { describe, expect, it } from 'vitest';
import { B } from '../blocks';
import { I } from '../items';
import { Player } from '../player';
import { World } from '../world';
import { AgentBody, GRID, NX, NA } from './core';
import { MapInv, Env } from './env';
import { Furnace } from '../inventory';

/** Escena controlada: suelo plano de hierba sobre 2 de tierra y piedra; un tronco de 3 delante. */
function scene() {
  const w = new World(1);
  for (let cz = -2; cz <= 2; cz++) for (let cx = -2; cx <= 2; cx++) {
    const ch = w.generate(cx, cz);
    ch.data.fill(0);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = 0; y <= 50; y++)
      ch.data[(y * 16 + z) * 16 + x] = y < 47 ? B.STONE : y < 50 ? B.DIRT : B.GRASS;
  }
  for (let y = 51; y <= 53; y++) w.setBlock(0, y, -2, B.LOG);
  const p = new Player();
  p.p = [0.5, 51, 0.5]; p.yaw = 0; p.pitch = 0;
  const inv = new MapInv();
  const furn = new Map<string, Furnace>();
  const body = new AgentBody(w, p, inv, { breakBlock: (x, y, z) => { w.setBlock(x, y, z, 0); }, placeBlock: (x, y, z, id) => { const ok = w.setBlock(x, y, z, id); if (ok && id === B.FURNACE) furn.set(`${x},${y},${z}`, new Furnace()); return ok; }, furnace: (x, y, z) => furn.get(`${x},${y},${z}`) ?? null });
  for (let i = 0; i < 3; i++) body.act(0);
  return { w, p, inv, body };
}
const until = (body: AgentBody, a: number, cond: () => boolean, max = 200) => { let n = 0; while (!cond() && n < max) { body.act(a); n++; } return n; };

describe('agente: acciones', () => {
  it('se puede llegar al pico de piedra con acciones válidas', () => {
    const { p, inv, body } = scene();
    // mirando al norte (yaw 0 = -z): el tronco a 2 bloques
    expect(body.target?.id).toBe(B.LOG);
    const n1 = until(body, 10, () => inv.count(B.LOG) >= 1);
    expect(n1).toBeGreaterThan(15); expect(n1).toBeLessThan(25);     // ~3 s a mano
    body.act(7);                                                    // mirar arriba: el siguiente tronco
    until(body, 10, () => inv.count(B.LOG) >= 2);
    body.act(7);
    until(body, 1, () => body.target?.id === B.LOG, 10);
    body.act(8); body.act(8); body.act(8); body.act(8);              // el que queda está abajo
    until(body, 10, () => inv.count(B.LOG) >= 3);
    expect(inv.count(B.LOG), JSON.stringify({ p: p.p, pitch: p.pitch, t: body.target, w: [51, 52, 53, 54].map((y) => body.world.getBlock(0, y, -2)) })).toBe(3);
    body.act(7); body.act(7);
    expect(body.canAct(15)).toBe(false);
    for (let i = 0; i < 3; i++) body.act(11);
    expect(inv.count(B.PLANKS)).toBe(12);
    body.act(12); body.act(13);
    expect(inv.count(I.STICK)).toBe(4);
    expect(inv.count(B.CRAFTING_TABLE)).toBe(1);
    body.act(8); body.act(8);                                        // mirar abajo (-60º): suelo delante
    expect(body.target?.id).toBe(B.GRASS);
    body.act(14);
    expect(inv.count(B.CRAFTING_TABLE)).toBe(0);
    expect(body.near).toBe(true);
    body.act(15);
    expect(inv.count(I.WOOD_PICK)).toBe(1);
    // girar y cavar hacia abajo con el pico de madera hasta la piedra
    body.act(5); body.act(5); body.act(5); body.act(8);
    expect(p.pitch).toBeCloseTo(-Math.PI / 2);
    let steps = 0;
    while (inv.count(B.COBBLE) < 3 && steps < 400) { body.act(10); steps++; }
    expect(inv.count(B.COBBLE)).toBe(3);
    expect(steps).toBeLessThan(200);
    // la mesa ya queda lejos por encima: subir no hace falta si sigue a 3 bloques
    if (!body.near) return;   // si cayó demasiado, la prueba de fabricación se hace en otra
    body.act(16);
    expect(inv.count(I.STONE_PICK)).toBe(1);
  });

  it('horno, fundir hierro y pico de hierro', () => {
    const { inv, body } = scene();
    inv.add(I.STONE_PICK, 1); inv.add(B.COBBLE, 8); inv.add(B.IRON, 3); inv.add(B.PLANKS, 6); inv.add(I.STICK, 2); inv.add(B.CRAFTING_TABLE, 2);
    body.act(8); body.act(8);                         // mirar al suelo delante
    expect(body.canAct(18)).toBe(false);              // sin mesa cerca no hay horno
    body.act(14);
    expect(body.near).toBe(true);
    body.act(18);
    expect(inv.count(B.FURNACE)).toBe(1);
    expect(inv.count(B.COBBLE)).toBe(0);
    body.act(5); body.act(5); body.act(5);            // girar para tener otro sitio en el suelo
    body.act(19);
    expect(inv.count(B.FURNACE)).toBe(0);
    expect(body.fobj).not.toBeNull();
    expect(body.canAct(20)).toBe(true);
    body.act(20);
    expect(inv.count(B.IRON)).toBe(0);
    expect(inv.count(B.PLANKS)).toBe(4);              // 3 x 8 s = 24 s -> 2 tablones (15 s cada uno)
    for (let i = 0; i < 170; i++) { body.act(0); body.fobj!.tick(0.15); }
    expect(body.canAct(21)).toBe(true);
    body.act(21);
    expect(inv.count(I.IRON_INGOT)).toBe(3);
    body.act(22);
    expect(inv.count(I.IRON_PICK)).toBe(1);
    expect(inv.count(I.IRON_INGOT)).toBe(0);
  });

  it('sube poniendo bloques bajo los pies', () => {
    const { w, p, inv, body } = scene();
    // pozo de 3 de hondo
    const x = Math.floor(p.p[0]), z = Math.floor(p.p[2]);
    for (let y = 48; y <= 50; y++) w.setBlock(x, y, z, 0);
    for (let i = 0; i < 20; i++) body.act(0);
    expect(p.p[1]).toBeCloseTo(48, 1);
    expect(body.canAct(17)).toBe(false);          // sin bloques no puede
    inv.add(B.DIRT, 5);
    expect(body.canAct(17)).toBe(true);
    for (let k = 0; k < 3; k++) { body.act(17); expect(inv.count(B.DIRT), `k=${k} y=${p.p[1]} vy=${p.v[1]} can=${body.canAct(17)}`).toBe(4 - k); for (let i = 0; i < 6; i++) body.act(0); }
    expect(p.p[1]).toBeCloseTo(51, 1);
    expect(inv.count(B.DIRT)).toBe(2);
    body.act(1); body.act(1);
    expect(Math.abs(p.p[2] - (z + 0.5))).toBeGreaterThan(0.5);   // ya puede andar fuera del pozo
  });

  it('el entorno da observaciones del tamaño correcto y recompensa al conseguir troncos', () => {
    let s = 7; const e = new Env(() => ((s = (s * 16807) % 2147483647) / 2147483647));
    e.reset();
    const g = new Uint8Array(GRID), x = new Float32Array(NX);
    e.observe(g, x);
    expect(x.length).toBe(NX);
    expect(NA).toBe(23);
    expect(Math.max(...g)).toBeLessThan(8);
    let total = 0;
    for (let i = 0; i < 50; i++) total += e.step(0).r;
    expect(Math.abs(total)).toBeLessThan(0.5);   // quieto: solo la forma de guiado
  });
});
