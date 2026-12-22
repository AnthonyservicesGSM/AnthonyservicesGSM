/** Tous les sons sont fabriqués dans le navigateur (Web Audio) : aucun fichier, aucune licence. */
export class Sons {
  private c: AudioContext | null = null;
  private sortie!: GainNode;
  private echo!: ConvolverNode;
  private bruit!: AudioBuffer;
  private feu!: GainNode;
  private vent!: GainNode;
  private prochainCrac = 0;
  private prochainTchou = 0;
  private volume = 0.7;
  private muet = false;

  /** À appeler dans un geste de l'utilisateur (exigence des navigateurs). */
  demarrer(): void {
    if (this.c) {
      void this.c.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.c = new AC());
    this.sortie = c.createGain();
    const comp = c.createDynamicsCompressor();
    this.sortie.connect(comp).connect(c.destination);
    this.bruit = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const q = ir.getChannelData(k);
      for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2);
    }
    this.echo = c.createConvolver();
    this.echo.buffer = ir;
    const ge = c.createGain();
    ge.gain.value = 0.32;
    this.echo.connect(ge).connect(this.sortie);
    this.feu = this.nappe(420, 0.6);
    this.vent = this.nappe(210, 0.5);
    this.vent.gain.value = 0.02;
    this.regler(this.volume, this.muet);
    void c.resume();
  }
  private nappe(freq: number, q: number): GainNode {
    const c = this.c!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruit;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.sortie);
    s.start();
    return g;
  }
  regler(volume: number, muet: boolean): void {
    this.volume = volume;
    this.muet = muet;
    if (this.c) this.sortie.gain.setTargetAtTime(muet ? 0 : volume, this.c.currentTime, 0.05);
  }
  pause(oui: boolean): void {
    if (this.c) void (oui ? this.c.suspend() : this.c.resume());
  }
  get actif(): boolean {
    return this.c?.state === 'running';
  }
  private souffle(freq: number, duree: number, force: number, type: BiquadFilterType = 'bandpass', q = 1, retard = 0): void {
    if (!this.c || !this.actif) return;
    const c = this.c, t = c.currentTime + retard, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruit;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(force, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f).connect(g).connect(this.sortie);
    s.start(t, Math.random() * 1.5, duree + 0.05);
  }
  /** Cloche : partiels inharmoniques, avec la réverbération de la pièce. */
  cloche(freq: number, retard = 0, force = 0.16, duree = 3): void {
    if (!this.c || !this.actif) return;
    const c = this.c, t = c.currentTime + retard;
    [[0.5, 0.35], [1, 1], [2.01, 0.6], [2.76, 0.35], [4.1, 0.2], [5.4, 0.1]].forEach(([m, a]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(force * a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree / Math.sqrt(m));
      o.connect(g);
      g.connect(this.sortie);
      g.connect(this.echo);
      o.start(t);
      o.stop(t + duree + 0.1);
    });
  }
  pas(course: boolean, tapis: boolean): void {
    const f = tapis ? 0.03 : 0.075;
    this.souffle(tapis ? 190 : 300 + Math.random() * 60, 0.09, f * (course ? 1.5 : 1), 'lowpass', 1.4);
    if (!tapis) this.souffle(1700 + Math.random() * 500, 0.03, 0.014);
  }
  clic(): void {
    this.souffle(2600, 0.035, 0.05, 'bandpass', 3);
  }
  papier(): void {
    for (let i = 0; i < 4; i++) this.souffle(3800 + Math.random() * 2000, 0.07, 0.035, 'highpass', 0.7, i * 0.05 + Math.random() * 0.02);
  }
  scintillement(k: number): void {
    const g = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349.3, 2637];
    this.cloche(g[Math.min(7, Math.floor(k * 8))] * (Math.random() > 0.6 ? 0.5 : 1), 0, 0.03, 1.4);
  }
  /** Carillon de minuit : une montée de cloches puis douze coups. */
  carillon(): void {
    const n = [392, 493.9, 587.3, 784, 659.3, 784, 987.8, 1174.7];
    n.forEach((f, i) => this.cloche(f, i * 0.32, 0.12, 3.4));
    for (let i = 0; i < 12; i++) this.cloche(196, 3 + i * 1.05, 0.17, 4);
  }
  feuArtifice(distance: number): void {
    const r = distance / 90;
    this.souffle(90, 0.9, 0.5, 'lowpass', 0.8, r);
    this.souffle(2400, 0.5, 0.05, 'highpass', 0.5, r + 0.25);
  }
  attiser(): void {
    this.souffle(500, 0.9, 0.22, 'lowpass', 0.7);
    for (let i = 0; i < 9; i++) this.souffle(1500 + Math.random() * 2500, 0.03, 0.12, 'bandpass', 2, Math.random() * 0.9);
  }
  maj(t: number, dFeu: number, vTrain: number, dTrain: number): void {
    if (!this.c || !this.actif) return;
    const p = 1 / (1 + dFeu * dFeu * 0.13);
    this.feu.gain.setTargetAtTime(0.13 * p, this.c.currentTime, 0.15);
    if (t > this.prochainCrac) {
      this.souffle(900 + Math.random() * 3000, 0.012 + Math.random() * 0.03, (0.05 + Math.random() * 0.14) * p, 'bandpass', 1.5);
      this.prochainCrac = t + 0.05 + Math.random() * Math.random() * 0.9;
    }
    if (vTrain > 0.05 && t > this.prochainTchou) {
      const q = 1 / (1 + dTrain * dTrain * 0.16);
      this.souffle(820, 0.1, 0.07 * q * vTrain * 1.6, 'bandpass', 0.8);
      this.souffle(3200, 0.02, 0.028 * q, 'bandpass', 4, 0.06);
      this.prochainTchou = t + 0.115 / vTrain;
    }
  }
}
