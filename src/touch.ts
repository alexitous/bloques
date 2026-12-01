// Controles táctiles: joystick a la izquierda, arrastrar para mirar a la derecha,
// toque corto = poner bloque, mantener = romper.
export class TouchControls {
  mx = 0; my = 0;          // joystick (-1..1), my>0 = adelante
  lookX = 0; lookY = 0;    // píxeles acumulados (los consume el bucle)
  jump = false; down = false;
  onTap: () => void = () => {};
  onHold: () => void = () => {};

  private joyId: number | null = null;
  private joyX = 0; private joyY = 0;
  private lookId: number | null = null;
  private lastX = 0; private lastY = 0; private moved = 0; private t0 = 0; private holding = false;
  private holdTimer = 0; private repeatTimer = 0;

  constructor(zone: HTMLElement, private base: HTMLElement, private knob: HTMLElement) {
    zone.addEventListener('touchstart', (e) => this.start(e), { passive: false });
    zone.addEventListener('touchmove', (e) => this.move(e), { passive: false });
    zone.addEventListener('touchend', (e) => this.end(e), { passive: false });
    zone.addEventListener('touchcancel', (e) => this.end(e), { passive: false });
  }

  private start(e: TouchEvent) {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < innerWidth * 0.4 && this.joyId === null) {
        this.joyId = t.identifier; this.joyX = t.clientX; this.joyY = t.clientY;
        this.base.style.display = 'block';
        this.base.style.left = t.clientX + 'px'; this.base.style.top = t.clientY + 'px';
        this.knob.style.transform = 'translate(-50%,-50%)';
      } else if (this.lookId === null) {
        this.lookId = t.identifier; this.lastX = t.clientX; this.lastY = t.clientY;
        this.moved = 0; this.t0 = performance.now(); this.holding = false;
        this.holdTimer = window.setTimeout(() => {
          if (this.moved < 14) {
            this.holding = true; this.onHold();
            this.repeatTimer = window.setInterval(() => this.onHold(), 260);
          }
        }, 330);
      }
    }
  }

  private move(e: TouchEvent) {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joyId) {
        let dx = t.clientX - this.joyX, dy = t.clientY - this.joyY;
        const r = 55, l = Math.hypot(dx, dy);
        if (l > r) { dx *= r / l; dy *= r / l; }
        this.mx = dx / r; this.my = -dy / r;
        this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (t.identifier === this.lookId) {
        const dx = t.clientX - this.lastX, dy = t.clientY - this.lastY;
        this.lookX += dx; this.lookY += dy; this.moved += Math.abs(dx) + Math.abs(dy);
        this.lastX = t.clientX; this.lastY = t.clientY;
      }
    }
  }

  private end(e: TouchEvent) {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.joyId) {
        this.joyId = null; this.mx = this.my = 0; this.base.style.display = 'none';
      } else if (t.identifier === this.lookId) {
        this.lookId = null;
        clearTimeout(this.holdTimer); clearInterval(this.repeatTimer);
        if (!this.holding && this.moved < 14 && performance.now() - this.t0 < 330) this.onTap();
        this.holding = false;
      }
    }
  }

  /** Botón que se mantiene pulsado. */
  static hold(el: HTMLElement, set: (v: boolean) => void) {
    const on = (e: Event) => { e.preventDefault(); e.stopPropagation(); set(true); el.classList.add('on'); };
    const off = (e: Event) => { e.preventDefault(); e.stopPropagation(); set(false); el.classList.remove('on'); };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
  }
  static tap(el: HTMLElement, fn: () => void) {
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
    el.addEventListener('click', (e) => { e.preventDefault(); fn(); });
  }
}
