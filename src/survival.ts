// Vida, hambre, saturación y aire del jugador en supervivencia.
export class Stats {
  health = 20; food = 20; sat = 5; exh = 0; air = 15;
  regenT = 0; starveT = 0; drownT = 0; invuln = 0;
  dead = false;

  exhaust(x: number) {
    this.exh += x;
    while (this.exh >= 4) {
      this.exh -= 4;
      if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else this.food = Math.max(0, this.food - 1);
    }
  }
  /** Daño; devuelve true si se aplicó. */
  damage(n: number, ignoreInvuln = false): boolean {
    if (this.dead || n <= 0 || (!ignoreInvuln && this.invuln > 0)) return false;
    this.health = Math.max(0, this.health - n);
    this.invuln = 0.5;
    this.exhaust(0.1);
    if (this.health <= 0) this.dead = true;
    return true;
  }
  eat(hunger: number, sat: number) {
    this.food = Math.min(20, this.food + hunger);
    this.sat = Math.min(this.food, this.sat + sat);
  }
  /** Avanza el tiempo. Devuelve el daño sufrido en este paso (para efectos). */
  tick(dt: number, o: { underwater: boolean; peaceful: boolean }): number {
    if (this.dead) return 0;
    this.invuln = Math.max(0, this.invuln - dt);
    let hurt = 0;
    if (o.peaceful) { this.food = 20; this.regenT += dt; if (this.regenT > 1 && this.health < 20) { this.health++; this.regenT = 0; } }
    if (this.food >= 18 && this.health < 20) {
      this.regenT += dt;
      const every = this.food >= 20 && this.sat > 0 ? 0.5 : 4;
      if (this.regenT >= every) { this.regenT = 0; this.health = Math.min(20, this.health + 1); this.exhaust(6); }
    } else if (this.food <= 0) {
      this.starveT += dt;
      if (this.starveT >= 4) { this.starveT = 0; if (this.health > 1 && this.damage(1, true)) hurt += 1; }
    } else { this.regenT = 0; this.starveT = 0; }
    if (o.underwater) {
      this.air = Math.max(0, this.air - dt);
      if (this.air <= 0) {
        this.drownT += dt;
        if (this.drownT >= 1) { this.drownT = 0; if (this.damage(2, true)) hurt += 2; }
      }
    } else { this.air = Math.min(15, this.air + dt * 5); this.drownT = 0; }
    return hurt;
  }
  reset() { Object.assign(this, new Stats()); }
  toJSON() { return { health: this.health, food: this.food, sat: this.sat, air: this.air }; }
}
