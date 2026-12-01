// Sonidos sintetizados con WebAudio (ruido filtrado): romper, poner, pasos.
export class Sfx {
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return null; }
      const len = Math.floor(this.ctx.sampleRate * 0.3);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  play(kind: 'break' | 'place' | 'step', freq = 1) {
    const ctx = this.ensure();
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = (kind === 'break' ? 1400 : kind === 'place' ? 900 : 600) * freq;
    const g = ctx.createGain();
    const t = ctx.currentTime, vol = kind === 'step' ? 0.08 : 0.35, dur = kind === 'break' ? 0.18 : kind === 'place' ? 0.1 : 0.07;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
