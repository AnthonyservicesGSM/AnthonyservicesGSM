/** La cuisine qui sert : portes, tiroirs, provisions dans la main, distributeur et chocolat chaud. */
import * as THREE from 'three';
import type { Action, Interactable, Key, PanelView } from '../core/proximity.ts';
import type { Sound } from '../core/audio.ts';
import type { Shot } from '../player/camera.ts';
import type { Gesture } from '../player/avatar.ts';
import { byId, distanceTo, DISPENSER, STORES } from '../world/layout.ts';
import { makeProbe, probeAt, probeMat, shared, type Probe } from '../world/shading.ts';
import { Kit } from '../tree/kit.ts';
import { ADDS, BREW, IDS, isAdd, isCup, ITEMS, KitchenState, MOUTH, SPOTS, STORE_NAMES, type ItemId, type StoreId } from './state.ts';
import { CUP, GRIP, HOMES, itemGeometry } from './items.ts';

const W = 0xfbfbfd, BLUE = 0x0b3cf5, PINK = 0xff5fa2, GOLD = 0xffc94a, INK = 0x1b1d2b;
type Leaf = { store: StoreId; node: THREE.Object3D; /** angle, ou glissement vers le joueur */ turn?: number; slide?: number };
export type Host = {
  sound: Sound;
  gesture: (g: Gesture) => void;
  toast: (t: string) => void;
  /** une carte de vœu occupe déjà les mains */
  card: () => boolean;
  /** place le joueur devant ce qu'il ouvre */
  stand: (x: number, z: number, face: number) => void;
};
const STORE_IDS = Object.keys(STORES) as StoreId[];
const mid = (s: StoreId) => (STORES[s].z0 + STORES[s].z1) / 2;
/** vue rapprochée de chaque rangement */
const VIEWS: Record<StoreId | 'machine', Shot> = {
  sweets: { pos: [8.3, 1.72, mid('sweets') - 0.42], look: [9.75, 1.64, mid('sweets') + 0.02] }, cups: { pos: [8.3, 1.72, mid('cups') - 0.42], look: [9.75, 1.64, mid('cups') + 0.02] },
  fridge: { pos: [8.35, 1.66, mid('fridge') - 0.62], look: [9.6, 1.43, mid('fridge')] }, pantry: { pos: [8.4, 1.25, mid('pantry') + 0.62], look: [9.6, 0.36, mid('pantry')] },
  drawers: { pos: [8.55, 1.72, mid('drawers') - 0.42], look: [9.4, 0.66, mid('drawers')] }, machine: { pos: [8.62, 1.42, DISPENSER.z - 0.42], look: [9.7, 1.12, DISPENSER.z + 0.04] },
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export class Kitchen {
  readonly group = new THREE.Group();
  readonly state = new KitchenState();
  /** l'objet que le joueur tient, à poser dans sa main */
  held: THREE.Object3D | null = null;
  view: Shot | null = null;
  private probe: Probe = makeProbe();
  private items = {} as Record<ItemId, THREE.Group>;
  private fills = {} as Record<'cup-blue' | 'cup-pink' | 'cup-gold', { liquid: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; marsh: THREE.Mesh; steam: THREE.Points }>;
  private leaves: Leaf[] = [];
  private inside = {} as Record<StoreId, THREE.Group>;
  private arrow: THREE.Mesh;
  private pick = 0;
  private host: Host;
  private open: Record<StoreId, number> = { pantry: 0, sweets: 0, cups: 0, drawers: 0, fridge: 0 };
  private screen: THREE.CanvasTexture; private shown = '';
  private stream: THREE.Mesh; private button: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private push = 0;
  private hiss = 0;
  readonly statics: THREE.Mesh[] = [];

  constructor(host: Host) {
    this.host = host;
    probeAt({ x: 9.3, y: 1.3, z: 1.7 }, this.probe);
    // sous les spots, le plan de travail est plus clair que le milieu de la pièce
    const paint = probeMat({ vertexColors: true, roughness: 0.55 }, this.probe);
    const mesh = (k: Kit, parent: THREE.Object3D = this.group) => { const m = new THREE.Mesh(k.done(), paint); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    for (const s of STORE_IDS) { this.inside[s] = new THREE.Group(); this.group.add(this.inside[s]); }
    /** porte : charnière en (x, z), battant vers dz ; poignée de couleur du côté libre */
    const door = (store: StoreId, x: number, y0: number, y1: number, zHinge: number, zEnd: number, color: number, th = 0.02, handleY = 0.5) => {
      const node = new THREE.Group(), w = zEnd - zHinge, h = y1 - y0, dir = Math.sign(w), k = new Kit();
      node.position.set(x, y0, zHinge);
      k.add(new THREE.BoxGeometry(th, h - 0.008, Math.abs(w) - 0.006), W, 0, h / 2, w / 2);
      const hz = w - dir * 0.045, hy = h * handleY;
      k.add(new THREE.CapsuleGeometry(0.0085, 0.13, 6, 12), color, -th / 2 - 0.02, hy, hz);
      for (const q of [-1, 1]) k.add(new THREE.CylinderGeometry(0.005, 0.005, 0.022, 8).rotateZ(Math.PI / 2), color, -th / 2 - 0.01, hy + q * 0.05, hz);
      mesh(k, node); this.group.add(node);
      // vers -X, donc vers le joueur
      this.leaves.push({ store, node, turn: -dir * 1.75 });
      return node;
    };
    for (const [s, c] of [['sweets', PINK], ['cups', BLUE]] as const) { const q = STORES[s], m = (q.z0 + q.z1) / 2; door(s, 9.66, q.y0, q.y1, q.z0, m, c, 0.02, 0.18); door(s, 9.66, q.y0, q.y1, q.z1, m, c, 0.02, 0.18); }
    door('pantry', 9.43, STORES.pantry.y0, 0.85, STORES.pantry.z0, STORES.pantry.z1, GOLD, 0.02, 0.8);
    const fr = door('fridge', 9.33, STORES.fridge.y0, STORES.fridge.y1, STORES.fridge.z1, STORES.fridge.z0, BLUE, 0.036, 0.3);
    { // aimants de la porte
      const k = new Kit();
      for (const [y, z, c] of [[0.55, -0.24, PINK], [0.63, -0.37, GOLD], [0.42, -0.41, 0x1f8a55], [0.67, -0.18, BLUE]]) k.add(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 18).rotateZ(Math.PI / 2), c, -0.022, y, z);
      mesh(k, fr);
    }
    { // tiroirs : celui du haut s'ouvre, les deux autres sont pleins
      const d = STORES.drawers, w = d.z1 - d.z0, c = (d.z0 + d.z1) / 2, node = new THREE.Group(), k = new Kit(), f = new Kit();
      const pull = (q: Kit, y: number) => q.add(new THREE.CapsuleGeometry(0.0085, 0.16, 6, 12).rotateX(Math.PI / 2), GOLD, -0.03, y, 0);
      k.add(new THREE.BoxGeometry(0.02, 0.232, w - 0.006), W, 0, 0.73, 0).add(new THREE.BoxGeometry(0.42, 0.012, w - 0.06), 0xe9ecfa, 0.21, 0.632, 0).add(new THREE.BoxGeometry(0.012, 0.14, w - 0.06), 0xdfe4f8, 0.42, 0.7, 0);
      for (const q of [-1, 1]) k.add(new THREE.BoxGeometry(0.42, 0.14, 0.012), 0xdfe4f8, 0.21, 0.7, q * (w / 2 - 0.035));
      pull(k, 0.79);
      node.position.set(9.43, 0, c); mesh(k, node); this.group.add(node); this.leaves.push({ store: 'drawers', node, slide: 0.27 });
      for (const y of [0.225, 0.475]) { f.add(new THREE.BoxGeometry(0.02, 0.242, w - 0.006), W, 0, y, 0); pull(f, y + 0.06); }
      mesh(f).position.set(9.43, 0, c);
    }
    { // vaisselle du haut, visible porte ouverte
      const k = new Kit(), j = new Kit();
      for (let i = 0; i < 5; i++) k.add(new THREE.CylinderGeometry(0.1, 0.065, 0.012, 28), i % 2 ? 0x7fc4ff : W, 9.83, 1.928 + i * 0.014, 2.52);
      for (let i = 0; i < 4; i++) k.add(new THREE.CylinderGeometry(0.075, 0.04, 0.035, 26, 1, true), [PINK, W, GOLD, W][i], 9.83, 1.94 + i * 0.022, 2.95);
      for (const [z, c, h] of [[0.25, 0x1f8a55, 0.16], [0.45, GOLD, 0.2], [0.64, 0x7fc4ff, 0.14], [0.84, 0xe23b3b, 0.18]]) j.add(new THREE.CylinderGeometry(0.05, 0.05, h, 24), W, 9.84, 1.92 + h / 2, z).add(new THREE.CylinderGeometry(0.053, 0.053, 0.03, 24), c, 9.84, 1.92 + h, z);
      mesh(k, this.inside.cups); mesh(j, this.inside.sweets);
    }

    /* --------------------------------------------------- distributeur */
    const { x, y, z } = DISPENSER, m = new Kit(), round = (w: number, h: number, d: number, r: number) => { const s = new THREE.Shape(), [a, b] = [d / 2 - r, h / 2 - r]; s.absarc(a, b, r, 0, Math.PI / 2, false); s.absarc(-a, b, r, Math.PI / 2, Math.PI, false); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5, false); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2, false); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(w / 2, 0, 0); };
    m.add(round(0.16, 0.47, 0.32, 0.05), W, x + 0.1, y + 0.242, z);              // colonne
    m.add(round(0.24, 0.17, 0.32, 0.05), BLUE, x - 0.07, y + 0.385, z);          // tête
    m.add(round(0.23, 0.026, 0.3, 0.012), W, x - 0.08, y + 0.02, z);             // plateau
    m.add(new THREE.CylinderGeometry(0.062, 0.062, 0.004, 30), INK, MOUTH.x, y + 0.036, z);
    m.add(new THREE.CylinderGeometry(0.03, 0.018, 0.045, 20), GOLD, MOUTH.x, y + 0.282, z); // bec
    m.add(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 30), 0xffe3ee, x + 0.09, y + 0.53, z).add(new THREE.CylinderGeometry(0.079, 0.079, 0.02, 30), PINK, x + 0.09, y + 0.58, z); // réservoir
    mesh(m);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    this.screen = new THREE.CanvasTexture(cv); this.screen.colorSpace = THREE.SRGBColorSpace; this.screen.anisotropy = 4;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.075).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.screen }));
    panel.position.set(x - 0.198, y + 0.405, z - 0.055);
    this.button = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.02, 28).rotateZ(Math.PI / 2), probeMat({ color: PINK, emissive: PINK, emissiveIntensity: 0, roughness: 0.35 }, this.probe));
    this.button.position.set(x - 0.205, y + 0.405, z + 0.09);
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0045, 0.2, 10), probeMat({ color: 0x6b3417, roughness: 0.3 }, this.probe));
    this.stream.position.set(MOUTH.x, y + 0.165, z); this.stream.visible = false;
    this.group.add(panel, this.button, this.stream);
    this.draw('PRÊT', 0);

    /* ------------------------------------------------------ provisions */
    const steam = () => {
      const n = 16, g = new THREE.BufferGeometry(), s = new Float32Array(n * 3);
      for (let i = 0; i < s.length; i++) s[i] = Math.random();
      g.setAttribute('position', new THREE.BufferAttribute(s, 3));
      const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 0 }, uPx: { value: 800 } },
        vertexShader: `uniform float uTime, uK, uPx; varying float a; void main() { float t = fract( uTime * .42 * ( .7 + position.x * .5 ) + position.y );
          float r = .008 + t * .035; vec3 p = vec3( sin( t * 5. + position.z * 40. ) * r, .085 + t * .2, cos( t * 4. + position.x * 30. ) * r );
          a = uK * smoothstep( 0., .18, t ) * ( 1. - t ); vec4 v = modelViewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = uPx * ( .022 + t * .045 ) / -v.z; }`,
        fragmentShader: 'varying float a; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vec3( 1. ), .5 * a * smoothstep( .5, .1, d ) ); }' }));
      p.frustumCulled = false; p.renderOrder = 6;
      p.onBeforeRender = (r) => { (p.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
      return p;
    };
    const bits = new Kit();
    for (const [a, r, c] of [[0.4, 0.016, W], [2.5, 0.018, PINK], [4.4, 0.017, W]]) bits.add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.014, 12), c, Math.cos(a) * r, 0.004, Math.sin(a) * r, [0.3 * Math.sin(a), 0, 0.3]);
    const bitGeo = bits.done();
    for (const id of IDS) {
      const g = this.items[id] = new THREE.Group(), body = new THREE.Mesh(itemGeometry(id), paint);
      body.castShadow = body.receiveShadow = true; g.add(body); this.group.add(g);
      if (!isCup(id)) continue;
      const liquid = new THREE.Mesh(new THREE.CircleGeometry(CUP.r - 0.0065, 28).rotateX(-Math.PI / 2), probeMat({ color: 0x7a4326, roughness: 0.35 }, this.probe)), marsh = new THREE.Mesh(bitGeo, paint), fog = steam();
      g.add(liquid, marsh, fog); this.fills[id] = { liquid, marsh, steam: fog };
    }
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.035, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: GOLD }));
    this.group.add(this.arrow);
    this.state.onDone = () => { this.host.sound.hang(); this.host.toast('Votre chocolat est prêt'); };
    this.update(0.016, { x: 0, z: 0 });
  }
  private draw(text: string, part: number) {
    const id = `${text}-${part.toFixed(2)}`;
    if (id === this.shown) return;
    this.shown = id;
    const x = (this.screen.image as HTMLCanvasElement).getContext('2d')!;
    x.fillStyle = '#10132e'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#fff'; x.font = '800 62px Figtree, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 54);
    x.fillStyle = '#39407c'; x.fillRect(28, 98, 200, 10); x.fillStyle = '#ffc94a'; x.fillRect(28, 98, 200 * part, 10);
    this.screen.needsUpdate = true;
  }

  /* ------------------------------------------------------------- image */
  private player = { x: 0, z: 0 };
  update(dt: number, p: { x: number; z: number }) {
    const s = this.state;
    this.player = p;
    s.update(dt);
    // on s'éloigne : le rangement se referme tout seul
    if (s.open && Math.hypot(p.x - 9.2, p.z - mid(s.open)) > 1.75) this.close();
    for (const id of STORE_IDS) { const to = s.open === id ? 1 : 0, v = this.open[id]; this.open[id] = Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-dt * 7)); this.inside[id].visible = this.open[id] > 0.01; }
    for (const l of this.leaves) { const v = this.open[l.store]; if (l.turn) l.node.rotation.y = l.turn * v; if (l.slide) l.node.position.x = 9.43 - l.slide * v; }
    const list = s.open && !s.hand ? s.inStore(s.open) : [], chosen = list.length ? list[this.pick % list.length] : null, bob = Math.sin(shared.uTime.value * 4) * 0.006;
    this.arrow.visible = !!chosen && this.open[s.open!] > 0.8;
    for (const id of IDS) {
      const g = this.items[id], w = s.where[id], st = ITEMS[id].store;
      g.visible = true;
      if (w.at === 'hand') { if (this.held !== g) this.held = g; continue; }
      if (g.parent !== this.group) this.group.add(g);
      g.rotation.set(0, 0, 0);
      if (w.at === 'store') {
        const h = HOMES[id], o = this.open[st];
        g.visible = o > 0.01;
        const base = st === 'drawers' ? 0.64 : (st === 'pantry' ? 0.112 : h.up ? STORES[st].shelf : STORES[st].y0 + 0.02);
        g.position.set(h.x - (st === 'drawers' ? 0.27 * o : 0), base + (id === chosen ? 0.014 + bob : 0), h.z);
        if (id === chosen) this.arrow.position.set(g.position.x - 0.03, base + GRIP[id] * 2 + 0.07 + bob, h.z);
      } else if (w.at === 'machine') g.position.set(MOUTH.x, MOUTH.y + 0.006, MOUTH.z);
      else { const q = SPOTS[w.spot]; g.position.set(q.x, q.y, q.z); if (q.on === 'island') g.rotation.y = 0.4; }
    }
    if (!s.hand) this.held = null;
    // tasses : niveau, couleur, vapeur
    for (const id of ['cup-blue', 'cup-pink', 'cup-gold'] as const) {
      const c = s.cups[id], f = this.fills[id], on = s.onMachine === id, level = on && s.left > 0 ? s.pouring : c.level;
      const raw = !level && c.adds.length > 0; // ingrédients au fond, pas encore préparés
      f.liquid.visible = level > 0.01 || raw;
      f.liquid.position.y = raw ? 0.014 + c.adds.length * 0.006 : 0.012 + level * 0.068;
      f.liquid.scale.setScalar(level > 0.45 ? 1 : 0.86);
      f.liquid.material.color.set(raw && !c.adds.includes('choco') ? 0xfff6e8 : raw && !c.adds.includes('milk') ? 0x4e2a17 : 0x8a4f2e);
      f.marsh.visible = c.adds.includes('marsh') && (level > 0.3 || raw); f.marsh.position.y = f.liquid.position.y;
      const u = (f.steam.material as THREE.ShaderMaterial).uniforms.uK, hot = level > 0.05 ? 0.5 + 0.7 * (on && s.left > 0 ? 1 : 0.5) : 0;
      u.value += (hot - u.value) * Math.min(1, dt * 3); f.steam.visible = u.value > 0.02;
    }
    this.stream.visible = s.left > 0.3 && s.left < BREW - 0.6;
    if (s.left > 0 && (this.hiss -= dt) <= 0) { this.hiss = 0.42; this.host.sound.steam(); }
    this.push = Math.max(0, this.push - dt * 3);
    this.button.position.x = DISPENSER.x - 0.205 + 0.008 * this.push;
    this.button.material.emissiveIntensity = s.ready ? 0.75 + 0.45 * Math.sin(shared.uTime.value * 5) : s.left > 0 ? 0.3 : 0;
    const c = s.onMachine;
    if (s.left > 0) this.draw(`${Math.ceil(s.left)} s`, 1 - s.left / BREW); else this.draw(c && s.cups[c].level > 0 ? 'SERVI' : 'PRÊT', c && s.cups[c].level > 0 ? 1 : 0);
  }
  close() { if (!this.state.open) return; this.state.open = null; this.view = null; this.host.sound.door(false); }

  /* ----------------------------------------------------------- panneaux */
  private hands() { return this.host.card() ? 'Accrochez d’abord votre carte' : null; }
  private took(i: ItemId) { this.host.gesture('pick'); this.host.sound.pick(); this.pick = 0; void i; }
  private storePanel(id: StoreId): PanelView {
    const s = this.state, title = STORE_NAMES[id], hand = s.hand, open = s.open === id, list = s.inStore(id), i = list[this.pick % Math.max(1, list.length)], acts: Action[] = [], icon = 'box' as const;
    const key = `k-${id}-${open}-${hand}-${i}-${list.length}-${this.host.card()}`;
    const shut: Action = { key: 'square', label: 'Fermer', short: 'Fermer', run: () => this.close() };
    if (!open) return { key, icon, tip: title, actions: [{ key: 'square', label: 'Ouvrir', short: 'Ouvrir', run: () => {
      if (s.open) this.close();
      s.open = id; this.pick = 0; this.view = VIEWS[id];
      this.host.sound.door(true); this.host.stand(id === 'fridge' ? 8.72 : 8.86, mid(id) + (id === 'pantry' ? -0.05 : id === 'fridge' ? 0.05 : 0.36), Math.PI / 2);
    } }] };
    if (hand) {
      const mine = ITEMS[hand].store === id;
      if (mine) acts.push({ key: 'cross', label: `Ranger ${ITEMS[hand].the}`, short: 'Ranger', run: () => { s.tidy(); this.host.gesture('put'); this.host.sound.pick(); } });
      return { key, icon, tip: `Vous tenez ${ITEMS[hand].the}`, actions: [...acts, shut] };
    }
    const no = this.hands();
    if (!list.length || no) return { key, icon, tip: no ?? 'Tout est déjà sorti', actions: [shut] };
    acts.push({ key: 'cross', label: `Prendre ${ITEMS[i].the}`, short: 'Prendre', run: () => { if (s.take(i)) this.took(i); } });
    if (list.length > 1) acts.push({ key: 'triangle', label: 'Suivant', short: 'Suivant', run: () => { this.pick = (this.pick + 1) % list.length; this.host.sound.click(); } });
    return { key, icon, tip: list.length > 1 ? `${ITEMS[i].name} (${(this.pick % list.length) + 1} sur ${list.length})` : ITEMS[i].name, actions: [...acts, shut] };
  }
  private machinePanel(): PanelView {
    const s = this.state, h = s.hand, c = s.onMachine, cup = c ? s.cups[c] : null, side = s.onSpots('top'), acts: Action[] = [], icon = 'cup' as const;
    const key = `k-machine-${h}-${c}-${cup?.adds}-${cup?.level}-${s.left > 0}-${side}-${this.pick}-${this.host.card()}`;
    if (s.left > 0) return { key, icon, tip: 'Le chocolat chaud se prépare', actions: [] };
    if (h) {
      if (isCup(h) && !c && s.cups[h].level === 0) acts.push({ key: 'cross', label: 'Poser la tasse', short: 'Poser', run: () => { s.setCup(); this.host.gesture('put'); this.host.sound.pick(); this.view = VIEWS.machine; } });
      else if (isAdd(h) && s.canPour()) acts.push({ key: 'cross', label: `Verser ${ADDS[h]}`, short: 'Verser', run: () => { s.pour(); this.host.gesture('put'); this.host.sound.pour(h === 'milk'); } });
      else if (s.freeSpot('top', 0) >= 0) acts.push({ key: 'cross', label: 'Poser à côté', short: 'Poser', run: () => { s.putDown('top'); this.host.gesture('put'); this.host.sound.pick(); } });
    } else if (!this.hands()) {
      if (cup && (cup.level > 0 || !s.ready)) acts.push({ key: 'cross', label: cup.level > 0 ? 'Prendre la tasse' : 'Reprendre la tasse', short: 'Prendre', run: () => { if (c && s.take(c)) { this.took(c); this.view = null; } } });
      if (side.length) { const i = side[this.pick % side.length]; acts.push({ key: 'triangle', label: `Prendre ${ITEMS[i].the}`, short: 'À côté', run: () => { if (s.take(i)) this.took(i); } }); }
    }
    if (s.ready) acts.unshift({ key: 'square', label: 'Appuyer sur le bouton', short: 'Lancer', run: () => { if (s.press()) { this.push = 1; this.hiss = 0; this.host.sound.click(); this.host.gesture('put'); this.view = VIEWS.machine; } } });
    const miss = s.missing(), tip = this.hands() ?? (!cup ? (isCup(h) ? 'Posez la tasse sous le bec' : 'Il faut tasse, chocolat et lait')
      : cup.level > 0 ? (cup.adds.includes('marsh') ? 'C’est prêt. Attention, c’est chaud' : 'C’est prêt. Une guimauve dessus ?')
      : miss.length ? `Il manque ${miss.map((a) => ADDS[a]).join(' et ')}` : 'Tout y est : lancez la machine');
    return { key, icon, tip, actions: acts };
  }
  private islandPanel(): PanelView {
    const s = this.state, h = s.hand, list = s.onSpots('island'), i = list[this.pick % Math.max(1, list.length)], key = `k-island-${h}-${list}-${i}-${this.host.card()}`, icon = 'box' as const;
    if (h) return { key, icon, tip: s.freeSpot('island', 0) < 0 ? 'Plus de place ici' : 'L’îlot : posez ici', actions: s.freeSpot('island', this.player.z) < 0 ? [] : [{ key: 'cross', label: `Poser ${ITEMS[h].the}`, short: 'Poser', run: () => { s.putDown('island', this.player.z); this.host.gesture('put'); this.host.sound.pick(); } }] };
    const no = this.hands();
    if (!list.length || no) return { key, icon, tip: no ?? 'L’îlot : on y pose ses affaires', actions: [] };
    return { key, icon, tip: `Sur l’îlot : ${ITEMS[i].the}`, actions: [{ key: 'cross', label: `Prendre ${ITEMS[i].the}`, short: 'Prendre', run: () => { if (s.take(i)) this.took(i); } }, ...(list.length > 1 ? [{ key: 'triangle' as Key, label: 'Suivant', short: 'Suivant', run: () => { this.pick++; } }] : [])] };
  }
  interactables(): Interactable[] {
    const band = (z0: number, z1: number, x0: number) => (x: number, z: number) => Math.hypot(Math.max(0, x0 - x), Math.max(0, z0 - z, z - z1));
    const out: Interactable[] = STORE_IDS.map((id) => { const q = STORES[id], c = mid(id), face = id === 'fridge' ? 9.31 : 9.41; return { id: `k-${id}`, name: STORE_NAMES[id], distance: band(c - 0.2, c + 0.2, face), target: () => ({ x: (face + 9.8) / 2, z: Math.min(q.z1, c) }), panel: () => this.storePanel(id), bonus: this.state.open === id ? 0.5 : 0 }; });
    // un rangement ouvert garde la priorité tant qu'on est devant
    for (const o of out) Object.defineProperty(o, 'bonus', { get: () => (this.state.open && `k-${this.state.open}` === o.id ? 0.6 : 0) });
    out.push({ id: 'k-machine', name: 'Boissons chaudes', distance: band(DISPENSER.z - 0.2, DISPENSER.z + 0.2, 9.41), target: () => ({ x: 9.6, z: DISPENSER.z }), panel: () => this.machinePanel(), bonus: 0.12 });
    const isle = byId('island');
    out.push({ id: 'k-island', name: 'Îlot', open: 0.8, close: 1.1, distance: (x, z) => distanceTo(isle, x, z), target: (x, z) => ({ x: Math.min(isle.x + 0.4, Math.max(isle.x - 0.4, x)), z: Math.min(isle.z + 0.9, Math.max(isle.z - 0.9, z)) }), panel: () => this.islandPanel() });
    return out;
  }
  /* ---------------------------------------------------- objet en main */
  /** ce qu'on tient, dit en clair */
  label(): { name: string; drink: boolean } | null {
    const h = this.state.hand, c = this.state.handCup;
    if (!h) return null;
    return { name: c && c.level > 0 ? 'Chocolat chaud' : ITEMS[h].name, drink: !!c && c.level > 0 };
  }
  drink() {
    if (!this.label()?.drink) return false;
    this.host.gesture('drink');
    this.host.sound.sip();
    setTimeout(() => { if (this.state.sip() && this.state.handCup?.level === 0) this.host.toast('Il ne reste plus une goutte'); }, 1100);
    return true;
  }
  tidy() { const h = this.state.tidy(); if (h) { this.host.toast(`${cap(ITEMS[h].the)} : à sa place`); this.host.sound.pick(); } }
}
