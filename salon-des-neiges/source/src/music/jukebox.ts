/** « Mes musiques » : les fichiers du visiteur, gardés dans son navigateur, joués par les cinq enceintes. Rien n'est envoyé. */
import { vault } from '../core/vault.ts';
import { SPEAKERS } from '../world/layout.ts';

export type Track = { id: string; name: string; at: number; file: Blob; /** pas enregistré : gardé le temps de la visite */ loose?: boolean };
export type Repeat = 'non' | 'tout' | 'une';
export const ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg';
export const trackName = (f: string) => { const n = f.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(); return [...(n || 'Sans titre')].slice(0, 60).join(''); };
/** morceau suivant ou précédent ; null : la liste est finie */
export function nextIndex(i: number, n: number, dir: 1 | -1, o: { shuffle: boolean; repeat: Repeat; auto: boolean; rnd?: () => number }): number | null {
  if (!n) return null;
  if (o.auto && o.repeat === 'une') return i;
  if (o.shuffle && n > 1) { const k = Math.floor((o.rnd ?? Math.random)() * (n - 1)); return k >= i && i >= 0 ? k + 1 : k; }
  const k = i + dir;
  if (k >= 0 && k < n) return k;
  return o.auto && o.repeat === 'non' ? null : (k + n) % n;
}
type Engine = { ctx: AudioContext; music: AudioNode };

export class Jukebox {
  tracks: Track[] = [];
  index = -1;
  shuffle = false;
  repeat: Repeat = 'tout';
  playing = false;
  onChange: () => void = () => {};
  onTrouble: (t: string) => void = () => {};
  private audio = new Audio();
  private url = '';
  private filter: BiquadFilterNode | null = null;
  private duck: GainNode | null = null;
  private engine: () => Engine | null;
  private resume = false;
  constructor(engine: () => Engine | null) {
    this.engine = engine;
    this.audio.preload = 'auto';
    this.audio.addEventListener('ended', () => this.step(1, true));
    this.audio.addEventListener('error', () => { if (!this.url) return; this.playing = false; this.onTrouble('Ce morceau ne se lit pas'); this.onChange(); });
    void vault.all<Track>('musiques').then((l) => { this.tracks = [...l.filter((t) => t?.file instanceof Blob).sort((a, b) => a.at - b.at), ...this.tracks]; this.onChange(); }, () => {});
  }
  get current(): Track | null { return this.tracks[this.index] ?? null; }
  /** position et durée, en secondes */
  get time() { return { at: this.audio.currentTime || 0, of: Number.isFinite(this.audio.duration) ? this.audio.duration : 0 }; }
  seek(k: number) { const d = this.time.of; if (d) this.audio.currentTime = d * k; }
  /** le navigateur sait-il lire ce fichier ? */
  private readable(f: Blob) {
    return new Promise<boolean>((ok) => {
      const a = new Audio(), u = URL.createObjectURL(f), end = (v: boolean) => { clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(u); ok(v); }, t = setTimeout(() => end(false), 9000);
      a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration > 0); a.onerror = () => end(false); a.src = u;
    });
  }
  /** ajoute des fichiers ; renvoie un mot pour le visiteur */
  async add(files: File[]) {
    let ok = 0, bad = 0, loose = 0;
    for (const f of files) {
      if (!f.size || !(await this.readable(f))) { bad++; continue; }
      const t: Track = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name: trackName(f.name), at: Date.now() + ok, file: f };
      try { await vault.put('musiques', t.id, t); } catch { t.loose = true; loose++; }
      this.tracks.push(t); ok++; this.onChange();
    }
    if (bad && !ok) return bad > 1 ? 'Fichiers audio illisibles' : 'Fichier audio illisible';
    if (loose) return 'Mémoire pleine : gardé cette visite';
    if (bad) return `${ok} ajouté${ok > 1 ? 's' : ''}, ${bad} illisible${bad > 1 ? 's' : ''}`;
    return ok > 1 ? `${ok} morceaux ajoutés` : 'Morceau ajouté';
  }
  async remove(id: string) {
    const i = this.tracks.findIndex((t) => t.id === id); if (i < 0) return;
    const was = i === this.index, go = this.playing;
    this.tracks.splice(i, 1);
    if (i < this.index) this.index--;
    if (was) { this.stop(); this.index = Math.min(i, this.tracks.length - 1); if (go && this.tracks.length) await this.play(this.index); }
    this.onChange();
    await vault.drop('musiques', id).catch(() => {});
  }
  private stop() { this.audio.pause(); this.playing = false; this.audio.removeAttribute('src'); this.release(); }
  private release() { if (this.url) URL.revokeObjectURL(this.url); this.url = ''; }
  /** relie le lecteur aux cinq enceintes, au premier morceau : une seule source, donc toujours ensemble */
  private wire() {
    const e = this.engine();
    if (this.filter || !e) return;
    const c = e.ctx, mono = c.createGain();
    mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000; this.filter.Q.value = 0.4;
    this.duck = c.createGain();
    c.createMediaElementSource(this.audio).connect(mono).connect(this.duck).connect(this.filter);
    for (const s of SPEAKERS) { const p = speaker(c, s); this.filter.connect(p); p.connect(e.music); }
  }
  async play(i = this.index < 0 ? 0 : this.index) {
    const t = this.tracks[i]; if (!t) return;
    this.wire();
    if (i !== this.index || !this.url) { this.index = i; this.release(); this.url = URL.createObjectURL(t.file); this.audio.src = this.url; }
    try { await this.audio.play(); this.playing = true; } catch (e) { if ((e as Error).name !== 'AbortError') { this.playing = false; if ((e as Error).name === 'NotAllowedError') this.onTrouble('Touchez Lecture pour l’écouter'); } }
    this.session(); this.onChange();
  }
  pause() { this.audio.pause(); this.playing = false; this.onChange(); }
  toggle() { if (this.playing) this.pause(); else void this.play(); }
  step(dir: 1 | -1, auto = false) {
    if (!auto && dir < 0 && this.audio.currentTime > 4) { this.audio.currentTime = 0; return; }
    const i = nextIndex(this.index, this.tracks.length, dir, { shuffle: this.shuffle, repeat: this.repeat, auto });
    if (i === null) { this.playing = false; this.onChange(); return; }
    if (i === this.index) { this.audio.currentTime = 0; }
    if (auto || this.playing) void this.play(i); else { this.stop(); this.index = i; this.onChange(); }
  }
  /** onglet caché : le morceau attend le retour du visiteur */
  hidden(h: boolean) { if (h) { this.resume = this.playing; if (this.playing) this.audio.pause(); } else if (this.resume) { this.resume = false; void this.play(); } }
  /** dehors : étouffée ; soft : baisse pendant le final */
  update(out: boolean, open: number, soft: boolean) {
    if (!this.filter || !this.duck) return;
    const t = this.filter.context.currentTime;
    this.filter.frequency.setTargetAtTime(out ? 900 + 1500 * open : 18000, t, 0.25);
    this.duck.gain.setTargetAtTime(soft ? 0.25 : 1, t, 0.6);
  }
  private session() {
    const m = navigator.mediaSession; if (!m || !this.current) return;
    try { m.metadata = new MediaMetadata({ title: this.current.name, artist: 'Le Salon des Neiges' }); m.setActionHandler('play', () => void this.play()); m.setActionHandler('pause', () => this.pause()); m.setActionHandler('nexttrack', () => this.step(1)); m.setActionHandler('previoustrack', () => this.step(-1)); } catch { /* commandes du téléphone absentes : sans conséquence */ }
  }
}
/** une source dans l'espace, entendue différemment par chaque oreille */
export function speaker(c: AudioContext, s: { x: number; y: number; z: number }) {
  const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1.2; p.maxDistance = 60;
  if (p.positionX) { p.positionX.value = s.x; p.positionY.value = s.y; p.positionZ.value = s.z; } else p.setPosition(s.x, s.y, s.z);
  return p;
}
/** place les oreilles à la caméra */
export function ears(c: AudioContext, p: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }) {
  const l = c.listener;
  if (l.positionX) { const t = c.currentTime; for (const [a, v] of [[l.positionX, p.x], [l.positionY, p.y], [l.positionZ, p.z], [l.forwardX, f.x], [l.forwardY, f.y], [l.forwardZ, f.z]] as const) a.setTargetAtTime(v, t, 0.03); }
  else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
}
