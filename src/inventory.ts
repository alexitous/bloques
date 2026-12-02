// Pilas de objetos, inventario, cofres y hornos (lógica pura, sin DOM).
import { COOK_TIME, FUEL, SMELT, itemDef, matchRecipe, maxStack } from './items';

export interface Stack { id: number; n: number; dmg: number }
export type Slot = Stack | null;
export const mk = (id: number, n = 1, dmg = 0): Stack => ({ id, n, dmg });
export const clone = (s: Slot): Slot => (s ? { ...s } : null);

/** Mete una pila en los huecos indicados (primero junta con iguales). Devuelve lo que no cabe. */
export function addToSlots(slots: Slot[], st: Stack, order: number[]): number {
  let left = st.n;
  const max = maxStack(st.id);
  if (max > 1) for (const i of order) {
    const s = slots[i];
    if (left <= 0) break;
    if (s && s.id === st.id && s.n < max) { const k = Math.min(max - s.n, left); s.n += k; left -= k; }
  }
  for (const i of order) {
    if (left <= 0) break;
    if (!slots[i]) { const k = Math.min(max, left); slots[i] = mk(st.id, k, st.dmg); left -= k; }
  }
  return left;
}

export const HOTBAR = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const MAIN = Array.from({ length: 27 }, (_, i) => i + 9);
export const ALL = [...HOTBAR, ...MAIN];

export class Inventory {
  slots: Slot[] = new Array(36).fill(null);
  add(st: Stack): number { return addToSlots(this.slots, st, ALL); }
  count(id: number): number { return this.slots.reduce((a, s) => a + (s && s.id === id ? s.n : 0), 0); }
  /** Quita n unidades de la casilla i. */
  take(i: number, n = 1) { const s = this.slots[i]; if (!s) return; s.n -= n; if (s.n <= 0) this.slots[i] = null; }
  clear() { this.slots.fill(null); }
}

/** Resultado de la rejilla de fabricación (o null). */
export function craftResult(grid: Slot[], w: number): Stack | null {
  const r = matchRecipe(grid.map((s) => (s ? s.id : 0)), w);
  return r ? mk(r.out[0], r.out[1]) : null;
}
/** Consume un objeto de cada casilla ocupada. */
export function consumeGrid(grid: Slot[]) { for (let i = 0; i < grid.length; i++) { const s = grid[i]; if (s) { s.n--; if (s.n <= 0) grid[i] = null; } } }

export class Furnace {
  input: Slot = null; fuel: Slot = null; output: Slot = null;
  burn = 0; burnMax = 0; cook = 0;

  private result(): number | null {
    if (!this.input) return null;
    const r = SMELT[this.input.id];
    if (r === undefined) return null;
    if (this.output && (this.output.id !== r || this.output.n >= maxStack(r))) return null;
    return r;
  }
  get lit() { return this.burn > 0; }
  tick(dt: number) {
    const r = this.result();
    if (this.burn <= 0 && r !== null && this.fuel && FUEL[this.fuel.id]) {
      this.burn = this.burnMax = FUEL[this.fuel.id];
      this.fuel.n--; if (this.fuel.n <= 0) this.fuel = null;
    }
    if (this.burn > 0) {
      this.burn = Math.max(0, this.burn - dt);
      if (r !== null) {
        this.cook += dt;
        if (this.cook >= COOK_TIME) {
          this.cook -= COOK_TIME;
          this.input!.n--; if (this.input!.n <= 0) this.input = null;
          if (this.output) this.output.n++; else this.output = mk(r, 1);
        }
      } else this.cook = 0;
    } else this.cook = Math.max(0, this.cook - dt * 2);
  }
  toJSON() { return { input: this.input, fuel: this.fuel, output: this.output, burn: this.burn, burnMax: this.burnMax, cook: this.cook }; }
  static from(o: Partial<Furnace>): Furnace { const f = new Furnace(); Object.assign(f, o); return f; }
}

export type Container = { type: 'furnace'; f: Furnace } | { type: 'chest'; slots: Slot[] };

/** Desgaste de herramienta; devuelve true si se rompe. */
export function wear(s: Stack, n = 1): boolean {
  const d = itemDef(s.id).durability;
  if (!d) return false;
  s.dmg += n;
  return s.dmg >= d;
}
