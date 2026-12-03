// Modo IA en el juego: la red entrenada controla al jugador en un mundo nuevo.
import { B } from '../blocks';
import { I } from '../items';
import type { Player } from '../player';
import type { World } from '../world';
import { ACTIONS, AgentBody, GRID, NA, NX, STAGES, STEP_DT, type AgentHooks, type AgentInv } from './core';
import { Policy } from './policy';

export class AIDriver {
  body: AgentBody;
  acc = 0; steps = 0; last = 0;
  done = new Array(STAGES.length).fill(false);
  private grid = new Uint8Array(GRID); private x = new Float32Array(NX);
  private logs = 0; private cobble = 0; private iron = 0;
  private recent: number[] = [];
  constructor(public policy: Policy, world: World, player: Player, public inv: AgentInv, hooks: AgentHooks, private panel: HTMLElement) {
    this.body = new AgentBody(world, player, inv, hooks);
    this.body.scan(true);
    this.body.updateTarget();
  }

  /** Avanza el tiempo; devuelve true si ha dado algún paso. */
  update(dt: number): boolean {
    this.acc += dt;
    let stepped = false;
    while (this.acc >= STEP_DT) {
      this.acc -= STEP_DT;
      this.body.observe(this.grid, this.x, Math.min(this.steps, 2999) / 3000);
      const p = this.policy.forward(this.grid, this.x, (a) => this.body.canAct(a));
      const a = this.policy.sample(p);
      const c = (id: number) => this.inv.count(id);
      const before = [c(B.LOG), c(B.COBBLE), c(B.IRON)];
      this.body.act(a);
      this.logs += Math.max(0, c(B.LOG) - before[0]);
      this.cobble += Math.max(0, c(B.COBBLE) - before[1]);
      this.iron += Math.max(0, c(B.IRON) - before[2]);
      this.last = a; this.steps++; stepped = true;
      this.recent.push(a); if (this.recent.length > 12) this.recent.shift();
      const d = this.done;
      d[0] ||= this.logs > 0; d[1] ||= c(B.PLANKS) > 0 || d[3]; d[2] ||= c(I.STICK) > 0;
      d[3] ||= c(B.CRAFTING_TABLE) > 0; d[4] ||= d[3] && c(B.CRAFTING_TABLE) === 0 && this.body.near;
      d[5] ||= c(I.WOOD_PICK) > 0; d[6] ||= this.cobble > 0; d[7] ||= c(I.STONE_PICK) > 0;
      d[8] ||= c(B.FURNACE) > 0 || this.body.furnaces.length > 0; d[9] ||= this.body.furnaces.length > 0;
      d[10] ||= this.iron > 0; d[11] ||= c(I.IRON_INGOT) > 0; d[12] ||= c(I.IRON_PICK) > 0;
    }
    if (stepped) this.render();
    return stepped;
  }

  private render() {
    const t = Math.floor(this.steps * STEP_DT);
    const items = STAGES.map((s, i) => `<li class="${this.done[i] ? 'ok' : ''}">${this.done[i] ? '✔' : '○'} ${s}</li>`).join('');
    const probs = this.policy.probs;
    const top = [...Array(NA).keys()].sort((a, b) => probs[b] - probs[a]).slice(0, 3)
      .map((a) => `${ACTIONS[a]} ${(probs[a] * 100).toFixed(0)}%`).join(' · ');
    this.panel.innerHTML = `<b>🤖 IA jugando</b> <span class="tiny">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>
      <div class="ai-act">${ACTIONS[this.last]}</div><div class="tiny">${top}</div><ul>${items}</ul>
      <div class="tiny">Esc / ❚❚: menú</div>`;
  }
}
