/** Le son du piano, calculé par le navigateur : une note sur trois est fabriquée, les autres en découlent. */
export const FIRST = 21, LAST = 108; // la0 à do8, 88 touches
export const pitch = (n: number) => 440 * 2 ** ((n - 69) / 12);
export const isBlack = (n: number) => [1, 3, 6, 8, 10].includes(n % 12);
const RATE = 24_000;
/** une corde frappée : partiels légèrement faux, comme sur un vrai piano, qui s'éteignent d'autant plus vite qu'ils sont aigus */
export function string(n: number) {
  const f = pitch(n), sec = Math.max(1.1, 5.2 - (n - FIRST) * 0.048), len = Math.round(RATE * sec), out = new Float32Array(len), B = 0.00025 * 2 ** ((n - 60) / 14);
  const count = Math.min(14, Math.floor((RATE * 0.46) / f)), low = Math.min(1, f / 130);
  for (let k = 1; k <= count; k++) {
    const w = (2 * Math.PI * f * k * Math.sqrt(1 + B * k * k)) / RATE, a = (k === 1 ? 0.55 + 0.45 * low : 1) * k ** -1.25 * Math.exp(-k * 0.09) * (k % 7 === 0 ? 0.25 : 1), d = (0.75 + k * 0.32) * (f / 220) ** 0.55;
    // deux cordes presque accordées : le son bat doucement
    const c = 2 * Math.cos(w), w2 = w * 1.0006, c2 = 2 * Math.cos(w2);
    let y1 = -Math.sin(w), y0 = 0, z1 = -Math.sin(w2), z0 = 0;
    const fast = Math.exp(-d / RATE), slow = Math.exp((-d * 0.32) / RATE);
    let e = a * 0.7, s = a * 0.3;
    for (let i = 0; i < len; i++) { out[i] += y0 * e + z0 * s; const y = c * y0 - y1; y1 = y0; y0 = y; const z = c2 * z0 - z1; z1 = z0; z0 = z; e *= fast; s *= slow; }
  }
  // le marteau
  let seed = n * 7919; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  let lp = 0; for (let i = 0; i < RATE * 0.03; i++) { lp += (rnd() - lp) * 0.25; out[i] += lp * 0.22 * (1 - i / (RATE * 0.03)) ** 2; }
  let top = 0; for (const v of out) top = Math.max(top, Math.abs(v));
  const fade = RATE * 0.25; for (let i = 0; i < len; i++) out[i] *= (0.9 / top) * Math.min(1, i / 40) * Math.min(1, (len - i) / fade);
  return out;
}
type Voice = { g: GainNode; s: AudioBufferSourceNode; held: boolean };
export class PianoVoice {
  private bank = new Map<number, AudioBuffer>();
  private on = new Map<number, Voice>();
  private ctx: AudioContext; private to: AudioNode;
  pedal = false;
  constructor(ctx: AudioContext, to: AudioNode) { this.ctx = ctx; this.to = to; }
  private buffer(n: number) {
    const base = FIRST + Math.min(29, Math.round((n - FIRST) / 3)) * 3;
    let b = this.bank.get(base);
    if (!b) { const d = string(base); b = this.ctx.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); this.bank.set(base, b); }
    return { b, rate: 2 ** ((n - base) / 12) };
  }
  /** prépare les notes d'une octave, sans à-coup quand on jouera */
  warm(from: number, to: number) { for (let n = from; n <= to; n++) this.buffer(Math.min(LAST, Math.max(FIRST, n))); }
  down(n: number, force = 0.8) {
    this.stop(n, 0.05);
    const c = this.ctx, { b, rate } = this.buffer(n), s = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = 0.42 * force; s.connect(g).connect(this.to); s.start(t);
    const v: Voice = { g, s, held: true };
    s.onended = () => { g.disconnect(); if (this.on.get(n) === v) this.on.delete(n); };
    this.on.set(n, v);
    if (this.on.size > 20) this.stop(this.on.keys().next().value!, 0.08);
  }
  up(n: number) { const v = this.on.get(n); if (!v) return; v.held = false; if (!this.pedal) this.stop(n, 0.22); }
  setPedal(on: boolean) { this.pedal = on; if (!on) for (const [n, v] of [...this.on]) if (!v.held) this.stop(n, 0.3); }
  private stop(n: number, sec: number) { const v = this.on.get(n); if (!v) return; this.on.delete(n); const t = this.ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, sec / 4); v.s.stop(t + sec * 1.5); }
}
