// Modo «mansión» en el juego: la red constructora levanta la mansión del plano en el mundo real.
import type { Player } from '../player';
import type { World } from '../world';
import { BACTIONS, BGRID, BNA, BNX, BuildBody, type BuildHooks } from './build';
import { STEP_DT } from './core';
import type { Blueprint } from './mansion';
import { Policy } from './policy';
import { RESCUE_AFTER } from './buildenv';

export const BUILD_DIMS = { grid: BGRID, ncat: 7, nx: BNX, na: BNA };
const SPEEDS = [1, 4, 16];

export class BuildDriver {
  body: BuildBody;
  acc = 0; steps = 0; last = 0; speed = 1;
  finishedAt = 0;
  onRescue: () => void = () => {};
  private grid = new Uint8Array(BGRID); private x = new Float32Array(BNX);
  constructor(public policy: Policy, world: World, player: Player, bp: Blueprint, ox: number, oy: number, oz: number,
              hooks: BuildHooks, private panel: HTMLElement, onCam: () => void = () => {}) {
    this.body = new BuildBody(world, player, bp, ox, oy, oz, hooks);
    this.body.scan(true); this.body.updateAim();
    panel.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-speed]') as HTMLElement | null;
      if (b) { this.speed = Number(b.dataset.speed); this.render(); }
      if ((e.target as HTMLElement).closest('[data-cam]')) onCam();
    });
    this.render();
  }

  get finished() { return this.body.nDone >= this.body.n; }

  /** Avanza el tiempo; devuelve los bloques puestos en este fotograma. */
  update(dt: number): number {
    if (this.finished) return 0;
    this.acc += dt * this.speed;
    let placed = 0, n = 0;
    while (this.acc >= STEP_DT && n < 64) {
      this.acc -= STEP_DT; n++;
      // el tiempo que ve la red se repite cada 2000 pasos (así entrenó: episodios de 2000)
      this.body.observe(this.grid, this.x, (this.steps % 2000) / 2000, this.body.oy);
      const p = this.policy.forward(this.grid, this.x, (a) => this.body.canAct(a));
      const a = this.policy.sample(p);
      this.body.act(a);
      if (this.body.idle >= RESCUE_AFTER && this.body.rescue()) this.onRescue();
      if (this.body.placedNow) this.body.scan(true);
      placed += this.body.placedNow;
      this.last = a; this.steps++;
      if (this.finished) { this.finishedAt = this.steps; break; }
    }
    if (n > 0) this.render();
    return placed;
  }

  private render() {
    const t = Math.floor(this.steps * STEP_DT), b = this.body;
    const pct = ((b.nDone / b.n) * 100).toFixed(1);
    const probs = this.policy.probs;
    const top = [...Array(BNA).keys()].sort((a, c) => probs[c] - probs[a]).slice(0, 3)
      .map((a) => `${BACTIONS[a]} ${(probs[a] * 100).toFixed(0)}%`).join(' · ');
    const sp = SPEEDS.map((s) => `<button data-speed="${s}" class="${s === this.speed ? 'on' : ''}">x${s}</button>`).join('');
    this.panel.innerHTML = `<b>🏰 IA construyendo</b> <span class="tiny">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} de juego</span>
      <div class="ai-bar"><i style="width:${pct}%"></i></div>
      <div>${b.nDone} / ${b.n} bloques (${pct} %)</div>
      ${b.rescues ? `<div class="tiny">Atascada y recolocada: ${b.rescues} ${b.rescues === 1 ? 'vez' : 'veces'}</div>` : ''}
      <div class="ai-act">${this.finished ? '¡Terminada!' : BACTIONS[this.last]}</div><div class="tiny">${top}</div>
      <div class="ai-speed">Velocidad ${sp} <button data-cam>📷 Cámara</button></div>
      <div class="tiny">Esc / ❚❚: menú</div>`;
  }
}
