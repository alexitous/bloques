// Pantallas de inventario: jugador (fabricación 2x2), mesa (3x3), horno, cofre y paleta creativa.
import { ALL, HOTBAR, MAIN, Furnace, addToSlots, consumeGrid, craftResult, mk, type Inventory, type Slot, type Stack } from './inventory';
import { ALL_ITEMS, COOK_TIME, FUEL, SMELT, itemDef, itemName, maxStack } from './items';

export type Screen = 'player' | 'table' | 'furnace' | 'chest' | 'creative';
export interface UIDeps {
  inv: Inventory;
  icon(id: number): string;
  drop(st: Stack): void;
  changed(): void;
  close(): void;
}
type Group = 'hot' | 'main' | 'grid' | 'out' | 'chest' | 'fin' | 'ffuel' | 'fout' | 'palette';
interface Ref { get(): Slot; set(s: Slot): void; group: Group; id?: number }

export class InventoryUI {
  open = false;
  screen: Screen = 'player';
  cursor: Slot = null;
  grid: Slot[] = [];
  gw = 2;
  furnace: Furnace | null = null;
  chest: Slot[] | null = null;
  private root: HTMLElement;
  private cur: HTMLElement;
  private lastX = 0; private lastY = 0;

  constructor(private d: UIDeps, private backdrop: HTMLElement) {
    this.root = backdrop.querySelector('#inventory') as HTMLElement;
    this.cur = document.getElementById('cursor-stack')!;
    document.addEventListener('pointermove', (e) => { this.lastX = e.clientX; this.lastY = e.clientY; this.moveCursor(); });
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target !== backdrop) return;
      e.preventDefault();
      if (this.cursor) {
        if (e.button === 2) { this.d.drop(mk(this.cursor.id, 1, this.cursor.dmg)); this.cursor.n--; if (this.cursor.n <= 0) this.cursor = null; }
        else { this.d.drop(this.cursor); this.cursor = null; }
        this.render();
      } else this.d.close();
    });
  }

  show(screen: Screen, ctx?: Furnace | Slot[]) {
    this.open = true;
    this.screen = screen;
    this.gw = screen === 'table' ? 3 : 2;
    this.grid = new Array(this.gw * this.gw).fill(null);
    this.furnace = screen === 'furnace' ? (ctx as Furnace) : null;
    this.chest = screen === 'chest' ? (ctx as Slot[]) : null;
    this.backdrop.classList.remove('hidden');
    this.render();
  }

  hide() {
    if (!this.open) return;
    this.open = false;
    for (const s of [...this.grid, this.cursor]) if (s) { const left = this.d.inv.add(s); if (left > 0) this.d.drop(mk(s.id, left, s.dmg)); }
    this.grid = []; this.cursor = null;
    this.backdrop.classList.add('hidden');
    this.cur.style.display = 'none';
    this.d.changed();
  }

  private moveCursor() {
    if (!this.cursor || !this.open) { this.cur.style.display = 'none'; return; }
    this.cur.style.display = 'block';
    this.cur.style.left = this.lastX + 'px'; this.cur.style.top = this.lastY + 'px';
  }

  private slotHTML(s: Slot, extra = ''): string {
    if (!s) return '';
    const d = itemDef(s.id);
    const dur = d.durability && s.dmg > 0 ? (() => {
      const f = Math.max(0, 1 - s.dmg / d.durability);
      return `<span class="dur"><i style="width:${(f * 100).toFixed(0)}%;background:hsl(${(f * 120).toFixed(0)},90%,45%)"></i></span>`;
    })() : '';
    return `<img src="${this.d.icon(s.id)}" alt="">${s.n > 1 ? `<span class="cnt">${s.n}</span>` : ''}${dur}${extra}`;
  }

  private slotEl(ref: Ref, cls = ''): HTMLElement {
    const el = document.createElement('div');
    el.className = 'slot ' + cls;
    const s = ref.get();
    el.innerHTML = this.slotHTML(s);
    if (s) el.title = itemName(s.id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.click(ref, e.button === 2 ? 2 : 0, e.shiftKey);
    });
    return el;
  }

  private ref(arr: Slot[], i: number, group: Group): Ref { return { get: () => arr[i], set: (s) => (arr[i] = s), group }; }

  private accepts(ref: Ref, s: Stack): boolean {
    if (ref.group === 'out' || ref.group === 'fout' || ref.group === 'palette') return false;
    if (ref.group === 'ffuel') return FUEL[s.id] !== undefined;
    return true;
  }

  click(ref: Ref, button: 0 | 2, shift: boolean) {
    const inv = this.d.inv;
    if (ref.group === 'palette') {
      const id = ref.id!;
      if (this.cursor) this.cursor = null;
      else if (shift) inv.add(mk(id, maxStack(id)));
      else this.cursor = mk(id, button === 2 ? 1 : maxStack(id));
      return this.after();
    }
    if (ref.group === 'out') return this.craftClick(shift);
    const s = ref.get(), c = this.cursor;
    if (shift && s) { this.quickMove(ref); return this.after(); }
    if (ref.group === 'fout') {
      if (!s) return;
      if (!c) { this.cursor = s; ref.set(null); }
      else if (c.id === s.id && c.n + s.n <= maxStack(s.id)) { c.n += s.n; ref.set(null); }
      return this.after();
    }
    if (button === 0) {
      if (!c) { if (s) { this.cursor = s; ref.set(null); } }
      else if (!s) { if (this.accepts(ref, c)) { ref.set(c); this.cursor = null; } }
      else if (s.id === c.id && maxStack(s.id) > 1) { const k = Math.min(maxStack(s.id) - s.n, c.n); s.n += k; c.n -= k; if (c.n <= 0) this.cursor = null; }
      else if (this.accepts(ref, c)) { ref.set(c); this.cursor = s; }
    } else {
      if (!c) { if (s) { const half = Math.ceil(s.n / 2); this.cursor = mk(s.id, half, s.dmg); s.n -= half; if (s.n <= 0) ref.set(null); } }
      else if (!s) { if (this.accepts(ref, c)) { ref.set(mk(c.id, 1, c.dmg)); c.n--; } }
      else if (s.id === c.id && s.n < maxStack(s.id)) { s.n++; c.n--; }
      if (this.cursor && this.cursor.n <= 0) this.cursor = null;
    }
    this.after();
  }

  private craftClick(shift: boolean) {
    const inv = this.d.inv;
    if (shift) {
      for (let k = 0; k < 64; k++) {
        const r = craftResult(this.grid, this.gw);
        if (!r) break;
        const test = inv.slots.map((s) => (s ? { ...s } : null));
        if (addToSlots(test, r, ALL) > 0) break;
        inv.add(r); consumeGrid(this.grid);
      }
    } else {
      const r = craftResult(this.grid, this.gw);
      if (!r) return;
      const c = this.cursor;
      if (!c) { this.cursor = r; consumeGrid(this.grid); }
      else if (c.id === r.id && c.n + r.n <= maxStack(r.id)) { c.n += r.n; consumeGrid(this.grid); }
    }
    this.after();
  }

  private intoSlot(get: () => Slot, set: (s: Slot) => void, s: Stack): number {
    const t = get();
    if (!t) { set({ ...s }); return 0; }
    if (t.id !== s.id) return s.n;
    const k = Math.min(maxStack(s.id) - t.n, s.n); t.n += k; return s.n - k;
  }

  private quickMove(ref: Ref) {
    const s = ref.get()!;
    const inv = this.d.inv;
    let left = s.n;
    const g = ref.group;
    if (g === 'grid' || g === 'chest' || g === 'fin' || g === 'ffuel') left = inv.add(s);
    else if (this.chest) left = addToSlots(this.chest, s, this.chest.map((_, i) => i));
    else if (this.furnace && SMELT[s.id] !== undefined) left = this.intoSlot(() => this.furnace!.input, (x) => (this.furnace!.input = x), s);
    else if (this.furnace && FUEL[s.id] !== undefined) left = this.intoSlot(() => this.furnace!.fuel, (x) => (this.furnace!.fuel = x), s);
    else left = addToSlots(inv.slots, s, g === 'hot' ? MAIN : HOTBAR);
    if (left <= 0) ref.set(null); else s.n = left;
  }

  private after() { this.d.changed(); this.render(); }

  render() {
    if (!this.open) return;
    const inv = this.d.inv;
    const r = this.root;
    r.innerHTML = '';
    const title = { player: 'Inventario', table: 'Mesa de trabajo', furnace: 'Horno', chest: 'Cofre', creative: 'Creativo' }[this.screen];
    const h = document.createElement('div'); h.className = 'inv-title'; h.textContent = title; r.appendChild(h);
    const top = document.createElement('div'); top.className = 'inv-top';
    r.appendChild(top);
    if (this.screen === 'player' || this.screen === 'table') {
      const g = document.createElement('div'); g.className = 'craft-grid'; g.style.gridTemplateColumns = `repeat(${this.gw}, auto)`;
      this.grid.forEach((_, i) => g.appendChild(this.slotEl(this.ref(this.grid, i, 'grid'))));
      const res = craftResult(this.grid, this.gw);
      const out = this.slotEl({ get: () => res, set: () => {}, group: 'out' }, 'big');
      const arrow = document.createElement('div'); arrow.className = 'arrow'; arrow.textContent = '➜';
      top.append(g, arrow, out);
    } else if (this.screen === 'furnace' && this.furnace) {
      const f = this.furnace;
      const col = document.createElement('div'); col.className = 'furnace-col';
      const flame = document.createElement('div'); flame.className = 'flame';
      flame.innerHTML = `<i style="height:${f.burnMax ? ((f.burn / f.burnMax) * 100).toFixed(0) : 0}%"></i>`;
      col.append(this.slotEl({ get: () => f.input, set: (s) => (f.input = s), group: 'fin' }), flame, this.slotEl({ get: () => f.fuel, set: (s) => (f.fuel = s), group: 'ffuel' }));
      const arrow = document.createElement('div'); arrow.className = 'progress';
      arrow.innerHTML = `<i style="width:${((f.cook / COOK_TIME) * 100).toFixed(0)}%"></i>`;
      top.append(col, arrow, this.slotEl({ get: () => f.output, set: (s) => (f.output = s), group: 'fout' }, 'big'));
    } else if (this.screen === 'chest' && this.chest) {
      const g = document.createElement('div'); g.className = 'grid9';
      this.chest.forEach((_, i) => g.appendChild(this.slotEl(this.ref(this.chest!, i, 'chest'))));
      top.appendChild(g);
    } else if (this.screen === 'creative') {
      const g = document.createElement('div'); g.className = 'palette';
      for (const id of ALL_ITEMS) g.appendChild(this.slotEl({ get: () => mk(id), set: () => {}, group: 'palette', id }));
      top.appendChild(g);
      const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = 'Clic: coger · clic derecho: uno · Mayús+clic: al inventario · suelta sobre la paleta para borrar';
      r.appendChild(hint);
    }
    const lab = document.createElement('div'); lab.className = 'inv-sub'; lab.textContent = 'Inventario'; r.appendChild(lab);
    const main = document.createElement('div'); main.className = 'grid9';
    MAIN.forEach((i) => main.appendChild(this.slotEl(this.ref(inv.slots, i, 'main'))));
    const hot = document.createElement('div'); hot.className = 'grid9 hot';
    HOTBAR.forEach((i) => hot.appendChild(this.slotEl(this.ref(inv.slots, i, 'hot'))));
    r.append(main, hot);
    const close = document.createElement('button'); close.textContent = 'Cerrar'; close.className = 'secondary inv-close';
    close.addEventListener('click', () => this.d.close());
    r.appendChild(close);
    this.cur.innerHTML = this.cursor ? this.slotHTML(this.cursor) : '';
    this.moveCursor();
  }
}
