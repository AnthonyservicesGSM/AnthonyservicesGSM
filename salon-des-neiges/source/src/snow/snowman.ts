/** Le bonhomme de neige : rouler les boules, les empiler, le décorer. */
import * as THREE from 'three';
import type { Interactable, PanelView } from '../core/proximity.ts';
import type { Sound } from '../core/audio.ts';
import type { Outside } from '../world/outside.ts';
import type { ItemId } from '../kitchen/state.ts';
import { groundAt, isOut, SAND, SLATE, SNOWMAN, TERRACE } from '../world/layout.ts';
import { shared } from '../world/shading.ts';
import { Kit } from '../tree/kit.ts';
import { PARTS, sanitizeMan, SnowState, START_R, type Part } from './state.ts';

const KEY = 'salon-des-neiges-bonhomme', W = 0xfafbff, INK = 0x1b1d2b, WOOD = 0x7a4a2a, RED = 0xe23b3b;
export type SnowHost = {
  sound: Sound;
  gesture: () => void;
  toast: (t: string, i?: 'snow' | 'warn') => void;
  confirm: (yes: () => void) => void;
  /** objet de la cuisine dans la main, et comment s'en défaire */
  hand: () => ItemId | null; spend: () => void;
  you: () => { x: number; z: number; heading: number };
};
const USE: Partial<Record<ItemId, 'carrot' | 'buttons' | 'scarf' | 'hat'>> = { carrots: 'carrot', buttons: 'buttons', scarf: 'scarf', hat: 'hat' };
const NAMES = { carrot: 'la carotte', buttons: 'les boutons', scarf: 'l’écharpe', hat: 'le chapeau', branch: 'la branche' } as const;
const WHERE: Record<Part, string> = { carrot: 'Son nez : carotte du frigo', buttons: 'Boutons : tiroirs de la cuisine', armL: 'Bras : branche, au sol, près d’ici', armR: 'Bras : branche, au sol, près d’ici', scarf: 'Écharpe : tiroirs de la cuisine', hat: 'Chapeau : tiroirs de la cuisine' };
/** branches tombées, à ramasser */
const TWIGS = [{ x: 2.7, z: -12.1, a: 0.5 }, { x: -2.9, z: -12.6, a: 2.2 }];
const snowball = (r: number, seed: number) => {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = 1 + 0.018 * Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) + 0.012 * Math.sin(v.z * 11 + seed * 3); p.setXYZ(i, v.x * r * q, v.y * r * q, v.z * r * q); }
  const n = g.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
};
const twig = (k: Kit, x: number, y: number, z: number, s: number, rot: [number, number, number]) => {
  const e = new THREE.Euler(...rot), at = (u: number, v: number) => new THREE.Vector3(u * s, v * s, 0).applyEuler(e).add(new THREE.Vector3(x, y, z));
  const stick = (u0: number, v0: number, u1: number, v1: number, r: number) => { const a = at(u0, v0), b = at(u1, v1), d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.6, r, d.length(), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.add(g, WOOD, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
  stick(0, 0, 0.5, 0.06, 0.016); stick(0.34, 0.04, 0.46, 0.17, 0.01); stick(0.4, 0.05, 0.56, -0.05, 0.009); stick(0.18, 0.02, 0.26, 0.11, 0.008);
};

export class Snowman {
  readonly group = new THREE.Group();
  readonly state = new SnowState();
  /** branche dans la main */
  twig: THREE.Object3D | null = null;
  private body = new THREE.Group();
  private rolling: THREE.Mesh;
  private ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private ghostKey = '';
  private twigs: THREE.Mesh[] = [];
  private gone = new Set<number>(); private holding = -1;
  private host: SnowHost;
  private mat: THREE.ShaderMaterial; private snow: THREE.ShaderMaterial;
  private pop = 1;
  /** taille selon la fonte */
  size = 1;
  constructor(host: SnowHost, outside: Outside) {
    this.host = host;
    this.mat = outside.paint({ snow: 0 }); this.snow = outside.paint({ snow: 1 });
    const g = snowball(1, 4), c = new Float32Array(g.attributes.position.count * 3).fill(0.97); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.rolling = new THREE.Mesh(g, this.snow); this.rolling.visible = false;
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false })); this.ghost.visible = false; this.ghost.renderOrder = 6;
    this.group.add(this.body, this.rolling, this.ghost);
    TWIGS.forEach((t) => { const k = new Kit(); twig(k, -0.25, 0.03, 0, 1, [0, 0, 0]); const m = new THREE.Mesh(k.done(), this.mat); m.position.set(t.x, groundAt(t.x, t.z), t.z); m.rotation.y = t.a; this.twigs.push(m); this.group.add(m); });
    try { this.state.man = sanitizeMan(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { /* sauvegarde illisible : on repart de rien */ }
    this.state.onSave = () => { try { if (this.state.man) localStorage.setItem(KEY, JSON.stringify(this.state.man)); else localStorage.removeItem(KEY); } catch { /* navigation privée */ } this.build(); };
    this.build();
  }
  /** centres des boules, en hauteur */
  private heights(b: number[]) { const y: number[] = []; let top = 0; b.forEach((r, i) => { const c = i ? top + r * 0.72 : r * 0.88; y.push(c); top = c + r * (i === b.length - 1 ? 1 : 0.86); }); return { y, top }; }
  private piece(p: Part | 'ball', k: Kit) {
    const m = this.state.man!, [r0, r1 = 0.3, r2 = 0.2] = m.balls, { y } = this.heights([r0, r1, r2]), [, y1, y2] = y;
    if (p === 'carrot') k.add(new THREE.ConeGeometry(r2 * 0.16, r2 * 1.15, 12).rotateX(Math.PI / 2), 0xff8a2e, 0, y2, r2 * 1.42);
    if (p === 'buttons') {
      // yeux, sourire et trois boutons de ventre
      for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(r2 * 0.12, 12, 10).scale(1, 1.25, 0.55), INK, s * r2 * 0.34, y2 + r2 * 0.32, r2 * 0.9);
      for (const a of [-0.62, -0.32, 0, 0.32, 0.62]) k.add(new THREE.SphereGeometry(r2 * 0.055, 8, 6), INK, Math.sin(a) * r2 * 0.72, y2 - r2 * (0.5 - (a * a) * 0.32), r2 * (0.86 - Math.abs(a) * 0.14));
      for (const a of [-0.32, 0.02, 0.36]) k.add(new THREE.CylinderGeometry(r1 * 0.095, r1 * 0.095, 0.02, 16).rotateX(Math.PI / 2 - a), INK, 0, y1 + Math.sin(a) * r1 * 1.0, Math.cos(a) * r1 * 1.0);
    }
    if (p === 'armL') twig(k, r1 * 0.86, y1 + r1 * 0.2, 0, 1, [0, 0, 0.5]);
    if (p === 'armR') twig(k, -r1 * 0.86, y1 + r1 * 0.2, 0, 1, [0, Math.PI, 0.5]);
    if (p === 'scarf') {
      const ny = (y1 + r1 * 0.8 + y2 - r2 * 0.7) / 2; k.add(new THREE.TorusGeometry(r2 * 0.86, r2 * 0.2, 10, 30).rotateX(Math.PI / 2), RED, 0, ny, 0);
      for (let i = 0; i < 5; i++) { const y = ny - r2 * (0.16 + i * 0.22), x = r2 * 0.5, u = Math.max(-0.95, Math.min(0.95, (y - y1) / r1)); k.add(new THREE.BoxGeometry(r2 * 0.42, r2 * 0.25, 0.035), i % 2 ? W : RED, x, y, Math.max(r2 * 0.95, Math.sqrt(Math.max(0, r1 * r1 * (1 - u * u) - x * x)) + 0.012), [-Math.asin(u), 0, 0]); }
    }
    if (p === 'hat') k.add(new THREE.CylinderGeometry(r2 * 1.02, r2 * 1.02, 0.025, 30), INK, 0, y2 + r2 * 0.78, 0).add(new THREE.CylinderGeometry(r2 * 0.66, r2 * 0.6, r2 * 1.05, 30), INK, 0, y2 + r2 * 1.3, 0).add(new THREE.CylinderGeometry(r2 * 0.63, r2 * 0.62, r2 * 0.24, 30), RED, 0, y2 + r2 * 0.94, 0);
    return k;
  }
  private build() {
    for (const o of [...this.body.children]) { (o as THREE.Mesh).geometry.dispose(); o.removeFromParent(); }
    const m = this.state.man; this.pop = 0; if (!m) { this.gone.clear(); this.twigs.forEach((t) => { t.visible = true; }); return; }
    const { y } = this.heights(m.balls), s = new Kit(), k = new Kit();
    m.balls.forEach((r, i) => s.add(snowball(r, i * 3 + 1), W, 0, y[i], 0));
    this.body.add(new THREE.Mesh(s.done(), this.snow));
    if (m.parts.length) { for (const p of m.parts) this.piece(p, k); this.body.add(new THREE.Mesh(k.done(), this.mat)); }
    this.body.position.set(m.x, groundAt(m.x, m.z), m.z); this.body.rotation.y = m.face;
    const arms = m.parts.filter((p) => p.startsWith('arm')).length;
    this.twigs.forEach((t, i) => { if (i < arms - [...this.gone].filter((g) => g !== this.holding).length) this.gone.add(i); t.visible = !this.gone.has(i); });
  }
  /** silhouette pour l'ombre au sol et les collisions */
  get shape() { const m = this.state.man; return m ? { x: m.x, z: m.z, r: m.balls[0] * this.size, h: this.heights(m.balls).top * this.size } : null; }
  private take(i: number) { this.gone.add(i); this.holding = i; this.twigs[i].visible = false; const k = new Kit(); twig(k, -0.2, 0, 0, 0.9, [0, 0, 0]); this.twig = new THREE.Mesh(k.done(), this.mat); this.host.gesture(); this.host.sound.crack(); }
  /** lâche la branche : elle retourne à sa place */
  drop() { if (this.holding >= 0) { this.gone.delete(this.holding); this.twigs[this.holding].visible = true; } this.holding = -1; this.twig = null; }
  private use() { const h = this.host.hand(); return this.twig ? ('branch' as const) : h ? USE[h] ?? null : null; }

  update(dt: number, snow: number) {
    const s = this.state, b = s.roll;
    // au dégel, il s'affaisse ; il reprend sa taille quand la neige revient
    this.size += (0.5 + 0.5 * THREE.MathUtils.smoothstep(snow, 0.05, 0.7) - this.size) * Math.min(1, dt * 0.6);
    this.pop = Math.min(1, this.pop + dt * 3.2);
    const e = 1 + Math.sin(this.pop * Math.PI) * 0.06; this.body.scale.set((this.size * 0.75 + 0.25) * e, this.size / e, (this.size * 0.75 + 0.25) * e);
    this.rolling.visible = !!b;
    if (b) {
      const old = this.rolling.position.clone(); this.rolling.position.set(b.x, groundAt(b.x, b.z) + b.r * 0.92, b.z); this.rolling.scale.setScalar(b.r);
      const d = this.rolling.position.clone().sub(old); d.y = 0; const l = d.length(); if (l > 0.0005 && l < 0.5) this.rolling.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(d.z / l, 0, -d.x / l), l / b.r));
    }
    this.preview();
  }
  /** aperçu : clair si la place est bonne, rouge sinon */
  private preview() {
    const s = this.state, b = s.roll, m = s.man, g = this.ghost, you = this.host.you(); let key = '', bad = false;
    if (b && m) { const y = this.heights([...m.balls, b.r]).y[m.balls.length]; key = `b${b.r.toFixed(2)}`; bad = s.trouble() !== null; if (key !== this.ghostKey) { g.geometry.dispose(); g.geometry = new THREE.SphereGeometry(b.r * 1.02, 24, 16); } g.position.set(m.x, groundAt(m.x, m.z) + y, m.z); g.rotation.y = 0; }
    else if (b) { key = `r${b.r.toFixed(2)}`; bad = s.trouble() !== null; if (key !== this.ghostKey) { g.geometry.dispose(); g.geometry = new THREE.RingGeometry(b.r + 0.08, b.r + 0.17, 40).rotateX(-Math.PI / 2); } g.position.set(b.x, groundAt(b.x, b.z) + 0.05, b.z); }
    else if (m && Math.hypot(you.x - m.x, you.z - m.z) < 2.2) {
      const u = this.use(), a = u && s.aim(u, you);
      if (a && m.balls.length === 3 && !m.parts.includes(a.part)) { key = a.part; bad = !!a.bad; if (key !== this.ghostKey) { g.geometry.dispose(); g.geometry = this.piece(a.part, new Kit()).done(); } g.position.copy(this.body.position); g.rotation.y = m.face; }
    }
    this.ghostKey = key; g.visible = key !== ''; g.material.color.set(bad ? 0xff2d3d : 0x5fd0ff); g.material.opacity = 0.4 + Math.sin(shared.uTime.value * 5) * 0.12;
  }
  /** la boule avance devant le joueur ; renvoie de combien le repousser */
  push(you: { x: number; z: number; heading: number }) {
    const b = this.state.roll; if (!b) return null;
    const d = 0.33 + b.r * 0.95, r = b.rolled, back = this.state.push({ x: you.x + Math.sin(you.heading) * d, z: you.z + Math.cos(you.heading) * d }, you, shared.uCover.value > 0.45);
    if (Math.floor(b.rolled / 0.55) !== Math.floor(r / 0.55)) this.host.sound.squeak();
    return back;
  }
  /** mains sur la boule */
  hands(l: THREE.Vector3, r: THREE.Vector3, heading: number) {
    const b = this.state.roll; if (!b) return false;
    const y = groundAt(b.x, b.z) + b.r * 1.25, sx = Math.cos(heading), sz = -Math.sin(heading), w = Math.min(0.16, b.r * 0.6), back = b.r * 0.55;
    for (const [v, s] of [[l, 1], [r, -1]] as const) v.set(b.x + sx * w * s - Math.sin(heading) * back, y, b.z + sz * w * s - Math.cos(heading) * back);
    return true;
  }
  rollPanel(): PanelView {
    const s = this.state, bad = s.trouble(), what = ['La base', 'Le ventre', 'La tête'][s.step];
    return { key: `roll-${bad}-${s.step}`, icon: bad ? 'snow' : 'check', tip: bad ?? `${what} est prête : posez-la`.replace('Le ventre est prête : posez-la', 'Le ventre est prêt : posez-le'), actions: [
      ...(bad ? [] : [{ key: 'cross' as const, label: s.step ? 'Empiler la boule' : 'Poser la boule', short: s.step ? 'Empiler' : 'Poser', run: () => { const h = this.host.you(); if (s.place(h)) { this.host.gesture(); this.host.sound.thump(); this.host.toast(['Et maintenant, le ventre', 'Il ne manque que la tête', 'Il est debout ! Décorez-le'][s.step - 1], 'snow'); } } }]),
      { key: 'triangle' as const, label: 'Lâcher la boule', short: 'Lâcher', run: () => { s.drop(); this.host.sound.thump(); } }] };
  }
  interactables(): Interactable[] {
    const s = this.state, busy = () => this.host.hand() !== null || this.twig !== null;
    const zone = (x: number, z: number) => { const c = s.man ?? SNOWMAN, on = (r: { x0: number; x1: number; z0: number; z1: number }) => x > r.x0 - 0.6 && x < r.x1 + 0.6 && z > r.z0 - 0.6 && z < r.z1 + 0.6; return isOut(z) && s.step < 3 && Math.hypot(x - c.x, z - c.z) < 7 && !on(SAND) && !on(SLATE) && !on(TERRACE) ? 0.6 : 9; };
    return [
      { id: 'snow', name: 'Neige', bonus: -0.5, distance: zone, target: (x, z) => ({ x, z }), panel: () => {
        const low = shared.uCover.value < 0.45;
        return { key: `snow-${low}-${s.step}-${busy()}`, icon: 'snow', tip: low ? 'Pas assez de neige aujourd’hui' : busy() ? 'Il faut les deux mains libres' : ['Un bonhomme de neige ?', 'Il lui faut un ventre', 'Il lui faut une tête'][s.step], actions: low || busy() ? [] : [{ key: 'square', label: 'Faire une boule de neige', short: 'Boule', run: () => { const y = this.host.you(); s.start(y.x + Math.sin(y.heading) * 0.45, y.z + Math.cos(y.heading) * 0.45); this.rolling.position.set(s.roll!.x, START_R, s.roll!.z); this.host.sound.squeak(); this.host.toast('Marchez : la boule grossit', 'snow'); } }] };
      } },
      ...TWIGS.map((t, i): Interactable => ({ id: `twig-${i}`, name: 'Branche', bonus: 0.15, distance: (x, z) => (this.gone.has(i) || s.step < 3 ? 9 : Math.hypot(x - t.x, z - t.z)), target: () => t, panel: () => ({ key: `twig-${busy()}`, icon: 'tree', tip: busy() ? 'Il faut les deux mains libres' : 'Une branche : un bras !', actions: busy() ? [] : [{ key: 'square', label: 'Ramasser la branche', short: 'Prendre', run: () => this.take(i) }] }) })),
      { id: 'snowman', name: 'Bonhomme de neige', open: 1.1, close: 1.6, bonus: 0.3, distance: (x, z) => (s.man ? Math.max(0, Math.hypot(x - s.man.x, z - s.man.z) - s.man.balls[0]) : 9), target: () => s.man ?? SNOWMAN, panel: () => {
        const u = this.use(), a = u && s.aim(u, this.host.you()), miss = PARTS.find((p) => !s.man?.parts.includes(p)), undo = { key: 'triangle' as const, label: 'Défaire le bonhomme', short: 'Défaire', run: () => this.host.confirm(() => { this.drop(); s.clear(); this.host.sound.thump(); }) };
        const tip = a?.bad ?? (u ? `Ici, ${NAMES[u]} ?` : s.step < 3 ? 'Roulez la boule suivante' : miss ? WHERE[miss] : 'Il vous sourit de tout son cœur');
        return { key: `man-${tip}`, icon: a?.bad ? 'warn' : 'snow', tip, actions: [...(u && a && !a.bad ? [{ key: 'cross' as const, label: `Mettre ${NAMES[u]}`, short: 'Mettre', run: () => { if (!s.add(a.part)) return; if (u === 'branch') { this.holding = -1; this.twig = null; } else this.host.spend(); this.host.gesture(); this.host.sound.pick(); if (s.done) { this.host.sound.hang(); this.host.toast('Il est magnifique !', 'snow'); } } }] : []), undo] };
      } },
    ];
  }
}
