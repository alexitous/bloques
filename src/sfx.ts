// Sonidos sintetizados con WebAudio: ruido filtrado para golpes y pasos, tonos para recoger y daño.
export type SfxKind = 'break' | 'place' | 'step' | 'hit' | 'hurt' | 'eat' | 'pop' | 'mob' | 'tool';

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

  private tone(ctx: AudioContext, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'square') {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  play(kind: SfxKind, freq = 1) {
    const ctx = this.ensure();
    if (!ctx || !this.noise) return;
    if (kind === 'pop') return this.tone(ctx, 600 * freq, 1400 * freq, 0.08, 0.08, 'sine');
    if (kind === 'hurt') return this.tone(ctx, 220, 110, 0.18, 0.12, 'sawtooth');
    if (kind === 'mob') return this.tone(ctx, 140 * freq, 90 * freq, 0.25, 0.06, 'sawtooth');
    if (kind === 'tool') return this.tone(ctx, 900, 300, 0.25, 0.1, 'triangle');
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const base: Record<string, number> = { break: 1400, place: 900, step: 600, hit: 1000, eat: 2200 };
    f.frequency.value = (base[kind] ?? 900) * freq;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    const vol = kind === 'step' ? 0.08 : kind === 'hit' ? 0.18 : kind === 'eat' ? 0.15 : 0.35;
    const dur = kind === 'break' ? 0.18 : kind === 'place' ? 0.1 : kind === 'eat' ? 0.09 : 0.07;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
