/** Sons fabriqués par le navigateur : aucun fichier à télécharger. */
export const BUSES = ['music', 'steps', 'fire', 'weather', 'cat', 'kitchen'] as const;
export type Bus = (typeof BUSES)[number];
export type Mix = Record<Bus, number>;
/** sur quoi marche le joueur */
export type Floor = 'tapis' | 'carrelage' | 'bois' | 'neige' | 'sable' | 'herbe';
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private fireGain!: GainNode;
  private trainGain!: GainNode;
  private trainPan!: StereoPannerNode;
  private volume = 0.7;
  private bus = {} as Record<Bus, GainNode>;
  /** étouffe ce qui se passe dans la maison quand on est dehors, porte fermée */
  private indoor!: BiquadFilterNode;
  private mix: Mix = { music: 0.8, steps: 0.8, fire: 0.8, weather: 0.8, cat: 0.8, kitchen: 0.8 };
  /** où part le prochain son */
  private out!: AudioNode;
  private wind!: GainNode; private rain!: GainNode; private drip = 0;
  private crackle = 0;
  private chuff = 0;

  /** À appeler au premier geste : les navigateurs interdisent le son avant. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(comp);
    this.indoor = c.createBiquadFilter(); this.indoor.type = 'lowpass'; this.indoor.frequency.value = 18000; this.indoor.Q.value = 0.3; this.indoor.connect(this.master);
    for (const b of BUSES) { const g = this.bus[b] = c.createGain(); g.gain.value = this.mix[b] / 0.8; g.connect(b === 'fire' || b === 'kitchen' ? this.indoor : this.master); }
    this.out = this.master;
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, f: number, q: number) => {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      s.connect(b).connect(g); s.start();
      return g;
    };
    this.fireGain = loop('lowpass', 240, 0.4); this.fireGain.connect(this.bus.fire);
    this.wind = loop('bandpass', 420, 0.5); this.wind.connect(this.bus.weather);
    this.rain = loop('highpass', 2600, 0.3); this.rain.connect(this.bus.weather);
    this.trainGain = loop('bandpass', 900, 0.8);
    this.trainPan = c.createStereoPanner(); this.trainGain.connect(this.trainPan).connect(this.indoor);
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.08); }
  setMix(m: Mix) { this.mix = m; if (this.ctx) for (const b of BUSES) this.bus[b].gain.setTargetAtTime(m[b] / 0.8, this.ctx.currentTime, 0.08); }
  /** le moteur de son et la sortie de la musique, pour les morceaux du visiteur et le piano */
  get engine() { return this.ctx ? { ctx: this.ctx, music: this.bus.music, master: this.master } : null; }
  private via(b: Bus | null, f: () => void) { if (!this.ctx) return; this.out = b ? this.bus[b] : this.master; f(); this.out = this.master; }
  /** out : le joueur est dehors ; open : porte ouverte ; rain, blow : force de la pluie et du vent, 0 à 1 */
  weather(dt: number, o: { out: boolean; open: number; rain: number; blow: number }) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime, k = o.out ? 1 : 0.22 + 0.4 * o.open;
    this.wind.gain.setTargetAtTime((0.012 + 0.03 * o.blow * (0.7 + 0.3 * Math.sin(t * 0.4) * Math.sin(t * 0.17))) * k, t, 0.5);
    this.rain.gain.setTargetAtTime(o.rain * 0.075 * k, t, 0.3);
    this.indoor.frequency.setTargetAtTime(o.out ? 900 + 5000 * o.open : 18000, t, 0.25);
    if (o.rain > 0.05 && (this.drip -= dt) <= 0) { this.drip = 0.05 + Math.random() * 0.16; this.via('weather', () => this.burst({ f: 1600 + Math.random() * 2600, q: 5, gain: 0.03 * o.rain * (o.out ? 1 : 0.8), dur: 0.03, pan: Math.random() * 1.6 - 0.8 })); }
  }
  slide(open: boolean) { this.burst({ f: open ? 500 : 700, to: open ? 900 : 420, q: 0.8, gain: 0.07, dur: 0.75 }); this.burst({ f: 180, type: 'lowpass', gain: 0.25, dur: 0.1, at: 0.82 }); }
  pause(p: boolean) { if (this.ctx) void (p ? this.ctx.suspend() : this.ctx.resume()); }

  private burst(o: { f: number; q?: number; type?: BiquadFilterType; gain: number; dur: number; pan?: number; at?: number; to?: number }) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.volume === 0) return;
    const t = c.currentTime + (o.at ?? 0), s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    b.type = o.type ?? 'bandpass'; b.frequency.setValueAtTime(o.f, t); b.Q.value = o.q ?? 1;
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain, t + Math.min(0.006, o.dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    p.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0));
    s.connect(b).connect(g).connect(p).connect(this.out);
    s.start(t, Math.random() * 1.2, o.dur + 0.05);
  }
  private tone(f: number, gain: number, dur: number, at = 0, type: OscillatorType = 'sine') {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  /** near : 0 (loin) à 1 (contre l'objet) ; pan : -1 à 1 */
  ambience(dt: number, fire: { near: number; pan: number; level: number }, train: { near: number; pan: number; speed: number }) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    this.fireGain.gain.setTargetAtTime(0.05 + fire.near * 0.3 * fire.level, c.currentTime, 0.12);
    this.crackle -= dt * fire.level;
    if (this.crackle <= 0) {
      this.crackle = 0.04 + Math.random() ** 2 * 0.55;
      this.via('fire', () => this.burst({ f: 1200 + Math.random() * 3800, q: 2.5, gain: (0.02 + fire.near * 0.16) * (0.3 + Math.random()), dur: 0.02 + Math.random() * 0.05, pan: fire.pan }));
    }
    this.trainPan.pan.setTargetAtTime(train.pan, c.currentTime, 0.1);
    this.trainGain.gain.setTargetAtTime(train.near * train.speed * 0.035, c.currentTime, 0.1);
    this.chuff -= dt * train.speed;
    if (this.chuff <= 0 && train.speed > 0.05) { this.chuff = 0.19; this.burst({ f: 620, to: 300, q: 0.9, gain: 0.004 + train.near * 0.07, dur: 0.12, pan: train.pan }); }
  }
  step(run: boolean, on: Floor) {
    const k = run ? 1.3 : 1;
    this.via('steps', () => {
      if (on === 'neige') { for (let i = 0; i < 5; i++) this.burst({ f: 1500 + Math.random() * 1600, q: 1.1, gain: 0.05 * k, dur: 0.045, at: i * 0.022 }); this.burst({ f: 330, type: 'lowpass', gain: 0.14 * k, dur: 0.13 }); return; }
      if (on === 'sable') { this.burst({ f: 2600, to: 1500, q: 0.7, gain: 0.05 * k, dur: 0.15 }); return; }
      if (on === 'herbe') { this.burst({ f: 1900, to: 900, q: 0.8, gain: 0.035 * k, dur: 0.1 }); this.burst({ f: 200, type: 'lowpass', gain: 0.12 * k, dur: 0.09 }); return; }
      if (on === 'bois') { this.burst({ f: 210, q: 2.4, gain: 0.3 * k, dur: 0.11 }); this.burst({ f: 900, q: 1.4, gain: 0.03 * k, dur: 0.03 }); return; }
      const soft = on === 'tapis';
      this.burst({ f: soft ? 170 : 260, type: 'lowpass', gain: (soft ? 0.16 : 0.22) * k, dur: 0.09 });
      if (!soft) this.burst({ f: 1500, q: 1.4, gain: 0.025, dur: 0.03, at: 0.008 });
    });
  }
  /** voix du chat : une note qui monte puis retombe, plus ou moins longue */
  meow(short = false) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime, d = short ? 0.24 : 0.5 + Math.random() * 0.12, f = 560 + Math.random() * 110, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), b = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.86, t); o.frequency.exponentialRampToValueAtTime(f * 1.34, t + d * 0.32); o.frequency.exponentialRampToValueAtTime(f * (short ? 1.2 : 0.8), t + d);
    v.frequency.value = 7; vg.gain.value = 9; v.connect(vg).connect(o.frequency);
    b.type = 'bandpass'; b.Q.value = 2.4; b.frequency.setValueAtTime(850, t); b.frequency.exponentialRampToValueAtTime(2100, t + d * 0.4); b.frequency.exponentialRampToValueAtTime(900, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + d * 0.18); g.gain.setValueAtTime(0.13, t + d * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(b).connect(g).connect(this.bus.cat); o.start(t); v.start(t); o.stop(t + d + 0.05); v.stop(t + d + 0.05);
  }
  /** la boule poussée par le chat */
  bauble() { this.via('cat', () => { for (const [i, f] of [2100, 3150, 1650].entries()) this.burst({ f, q: 14, type: 'bandpass', gain: 0.16 - i * 0.04, dur: 0.07, at: i * 0.045 }); }); }
  purr() { this.via('cat', () => { for (let i = 0; i < 24; i++) this.burst({ f: 150, type: 'lowpass', gain: 0.055 * (0.55 + 0.45 * Math.sin((i / 24) * Math.PI)), dur: 0.036, at: i * 0.043 }); }); }
  door(open: boolean) { this.via('kitchen', () => { this.burst({ f: open ? 420 : 300, to: open ? 640 : 180, q: 1.2, gain: 0.07, dur: 0.16 }); if (!open) this.burst({ f: 160, type: 'lowpass', gain: 0.22, dur: 0.09, at: 0.13 }); }); }
  /** neige tassée, boule posée, branche cassée */
  squeak() { this.via('steps', () => { for (let i = 0; i < 3; i++) this.burst({ f: 1100 + Math.random() * 700, q: 3, gain: 0.07, dur: 0.05, at: i * 0.035 }); }); }
  thump() { this.via('steps', () => { this.burst({ f: 180, type: 'lowpass', gain: 0.35, dur: 0.12 }); this.burst({ f: 900, q: 1, gain: 0.09, dur: 0.1, at: 0.02 }); }); }
  crack() { this.via('steps', () => { for (const [i, f] of [2600, 1900].entries()) this.burst({ f, q: 2, gain: 0.14, dur: 0.025, at: i * 0.03 }); }); }
  /** la maison apparaît : des clochettes qui montent */
  arrive() { this.via('kitchen', () => { [523, 659, 784, 988, 1175, 1318, 1568, 1976].forEach((f, i) => this.bell(f, 0.02 + i * 0.0025, i * 0.33, 1.8)); }); }
  /** déclic de l'appareil photo */
  shutter() { this.via('kitchen', () => { this.burst({ f: 2600, q: 1.5, gain: 0.16, dur: 0.03 }); this.burst({ f: 1500, q: 1.5, gain: 0.14, dur: 0.05, at: 0.07 }); }); }
  /** doigt dans le sable ou la neige */
  rub(snow: boolean) { this.via('steps', () => this.burst({ f: (snow ? 2300 : 3400) + Math.random() * 500, q: 0.8, gain: 0.035, dur: 0.09 })); }
  pick() { this.via('kitchen', () => { this.burst({ f: 1500, q: 2, gain: 0.05, dur: 0.04 }); this.tone(520, 0.025, 0.07, 0.01); }); }
  steam() { this.via('kitchen', () => { this.burst({ f: 3800, to: 2400, q: 0.5, gain: 0.045, dur: 0.5 }); this.burst({ f: 420, to: 620, q: 5, gain: 0.05, dur: 0.4 }); }); }
  sip() { this.via('kitchen', () => { this.burst({ f: 900, to: 1900, q: 4, gain: 0.03, dur: 0.35, at: 0.7 }); this.burst({ f: 260, type: 'lowpass', gain: 0.1, dur: 0.09, at: 1.3 }); }); }
  crunch() { this.via('cat', () => { this.burst({ f: 2300 + Math.random() * 900, q: 1.6, gain: 0.035, dur: 0.05 }); }); }
  lick() { this.via('cat', () => { this.burst({ f: 1100, to: 700, q: 3, gain: 0.02, dur: 0.05 }); }); }
  pour(water = false) { this.via('kitchen', () => { for (let i = 0; i < 22; i++) this.burst(water ? { f: 700 + Math.random() * 900, q: 6, gain: 0.035, dur: 0.07, at: i * 0.045 } : { f: 2600 + Math.random() * 2200, q: 2.5, gain: 0.05, dur: 0.03, at: i * 0.04 + Math.random() * 0.03 }); }); }
  click() { this.tone(720, 0.05, 0.09); }
  paper() { this.burst({ f: 3400, q: 0.7, gain: 0.07, dur: 0.16, to: 5200 }); }
  whistle() { for (const f of [932, 1175, 1397]) { this.tone(f, 0.035, 0.32, 0, 'triangle'); this.tone(f, 0.035, 0.6, 0.38, 'triangle'); } }
  private bell(f: number, gain: number, at: number, dur = 3.2) { [[0.5, 0.35, 1.3], [1, 1, 1], [1.19, 0.5, 0.8], [1.5, 0.35, 0.7], [2, 0.6, 0.55], [2.74, 0.25, 0.35], [4.1, 0.12, 0.2]].forEach(([m, a, d]) => this.tone(f * m, gain * a, dur * d, at)); }
  hang() { this.bell(1318, 0.045, 0, 1.4); this.bell(1760, 0.035, 0.11, 1.4); }
  /** douze coups, pendant l'envol des décorations */
  midnight() { for (let i = 0; i < 12; i++) this.bell(i === 11 ? 392 : 330, 0.12, i * 0.82, 3.4); }
  carillon() { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this.bell(f, 0.09, i * 0.17, 2.6)); }
  boom(pan: number) {
    this.burst({ f: 150, to: 45, type: 'lowpass', gain: 0.5, dur: 1.1, pan, at: 0.06 });
    for (let i = 0; i < 9; i++) this.burst({ f: 3000 + Math.random() * 3000, q: 3, gain: 0.02, dur: 0.03, pan, at: 0.6 + Math.random() * 0.9 });
  }
}
