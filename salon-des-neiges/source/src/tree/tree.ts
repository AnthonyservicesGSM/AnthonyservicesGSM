/** Sapin : feuillage, décorations du calendrier, guirlande lumineuse, étoile, cartes. */
import * as THREE from 'three';
import type { Profile } from '../core/quality.ts';
import { SEASON_DAYS, type FinaleState } from '../core/clock.ts';
import { CARD_COLORS, SLOTS, type Wish } from '../core/wishes.ts';
import { TREE } from '../world/layout.ts';
import { makeProbe, patch, probeAt, probeMat, shared } from '../world/shading.ts';
import { firGeometry, treeRadius } from './foliage.ts';
import { Kit, rng } from './kit.ts';

/* -------------------------------------------------- calendrier des décorations */
export type Shape = 'ball' | 'drop' | 'cane' | 'star' | 'stripe' | 'flake' | 'bow';
export type Family = { name: string; shape: Shape; color?: number; from: number; to: number; count: number };
export const FAMILIES: Family[] = [
  { name: 'Boules rouges', shape: 'ball', color: 0xe23b3b, from: 1, to: 4, count: 16 },
  { name: 'Gouttes bleu ciel', shape: 'drop', color: 0x7fc4ff, from: 5, to: 7, count: 10 },
  { name: 'Boules dorées', shape: 'ball', color: 0xffc94a, from: 8, to: 11, count: 16 },
  { name: 'Sucres d’orge', shape: 'cane', from: 12, to: 14, count: 11 },
  { name: 'Étoiles roses', shape: 'star', color: 0xff5fa2, from: 15, to: 18, count: 12 },
  { name: 'Boules bleu vif', shape: 'ball', color: 0x0b3cf5, from: 19, to: 21, count: 12 },
  { name: 'Boules rayées', shape: 'stripe', from: 22, to: 25, count: 9 },
  { name: 'Flocons blancs', shape: 'flake', from: 26, to: 28, count: 10 },
  { name: 'Nœuds roses', shape: 'bow', from: 29, to: 31, count: 9 },
];
/** Posées par le final seulement. */
export const LAST = 20;
/** Jour où la j-ième décoration d'une famille apparaît. */
export const unlockDay = (f: Family, j: number) => f.from + Math.floor((j * (f.to - f.from + 1)) / f.count);
export const familyOfDay = (day: number) => FAMILIES.find((f) => day >= f.from && day <= f.to) ?? null;
export const shownOn = (day: number) => FAMILIES.reduce((n, f) => n + Array.from({ length: f.count }, (_, j) => unlockDay(f, j)).filter((d) => d <= day).length, 0);

/* -------------------------------------------------- emplacements des cartes */
export type Slot = { pos: THREE.Vector3; angle: number };
export const slots: Slot[] = Array.from({ length: SLOTS }, (_, i) => {
  const ring = Math.floor(i / 7), y = [1.12, 1.42, 1.72, 2.0][ring];
  const angle = ((i % 7) + ring * 0.37) * ((Math.PI * 2) / 7) + 0.3;
  const r = treeRadius(y) * 0.98 + 0.07;
  return { angle, pos: new THREE.Vector3(TREE.x + Math.cos(angle) * r, y, TREE.z + Math.sin(angle) * r) };
});

type Item = { shape: Shape; day: number; pos: THREE.Vector3; angle: number; scale: number; color: THREE.Color; index: number; roll: number };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function shapes(): Record<Shape, THREE.BufferGeometry> {
  const gold = 0xffc94a, S = 1.5; // décorations un peu surdimensionnées, lisibles de loin
  const cap = (k: Kit) => k.add(new THREE.CylinderGeometry(0.011, 0.013, 0.014, 10), gold, 0, -0.012, 0).add(new THREE.TorusGeometry(0.007, 0.002, 5, 10), gold, 0, 0, 0);
  const drop = cap(new Kit()).add(new THREE.LatheGeometry(new THREE.SplineCurve([[0.001, -0.016], [0.011, -0.03], [0.033, -0.072], [0.03, -0.1], [0.001, -0.118]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(14).reverse(), 18), 0xffffff);
  const cane = new Kit();
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(V(0, -0.14, 0), V(0, -0.03, 0)));
  path.add(new THREE.CubicBezierCurve3(V(0, -0.03, 0), V(0, 0.012, 0), V(0.046, 0.012, 0), V(0.046, -0.03, 0)));
  for (let i = 0; i < 14; i++) {
    const a = path.getPointAt(i / 14), b = path.getPointAt((i + 1) / 14), d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(0.0095, 0.0095, d.length() * 1.12, 8, 1, i > 0 && i < 13);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    cane.add(g, i % 2 ? 0xe23b3b : 0xffffff, (a.x + b.x) / 2, (a.y + b.y) / 2, 0);
  }
  const star = cap(new Kit());
  {
    const P: number[] = [], at = (k: number) => { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, R = k % 2 ? 0.026 : 0.056; return [Math.cos(a) * R, Math.sin(a) * R, 0]; };
    for (let i = 0; i < 10; i++) P.push(...at(i), ...at(i + 1), 0, 0, 0.02, ...at(i + 1), ...at(i), 0, 0, -0.02);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.computeVertexNormals();
    star.add(g, 0xffffff, 0, -0.064, 0);
  }
  const stripe = cap(new Kit());
  for (let i = 0; i < 5; i++) stripe.add(new THREE.SphereGeometry(0.043, 18, 3, 0, Math.PI * 2, (i / 5) * Math.PI, Math.PI / 5), [0xff5fa2, 0xffffff, 0x0b3cf5, 0xffffff, 0xff5fa2][i], 0, -0.058, 0);
  const flake = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = (len: number, off: number, rot: number) => new THREE.BoxGeometry(0.008, len, 0.006).translate(0, len / 2, 0).rotateZ(rot).translate(0, off, 0).rotateZ(a);
    flake.add(arm(0.062, 0, 0), 0xffffff, 0, -0.07, 0);
    for (const s of [-1, 1]) flake.add(arm(0.022, 0.03, s * 0.95), 0xffffff, 0, -0.07, 0);
  }
  const bow = new Kit();
  for (const s of [-1, 1]) {
    bow.add(new THREE.TorusGeometry(0.026, 0.012, 7, 16).scale(1.25, 0.8, 0.8), 0xff5fa2, s * 0.034, 0, 0);
    bow.add(new THREE.BoxGeometry(0.02, 0.085, 0.006).rotateZ(s * 0.32), 0xe8438a, s * 0.02, -0.052, 0);
  }
  bow.add(new THREE.SphereGeometry(0.014, 10, 8), 0xffffff);
  const all = {
    ball: cap(new Kit()).add(new THREE.SphereGeometry(0.043, 20, 14), 0xffffff, 0, -0.058, 0).done(),
    drop: drop.done(), cane: cane.done(), star: star.done(), stripe: stripe.done(), flake: flake.done(), bow: bow.done(),
  };
  for (const g of Object.values(all)) g.scale(S, S, S);
  return all;
}

export class Tree {
  group = new THREE.Group();
  statics: THREE.Mesh[] = [];
  private items: Item[] = [];
  private meshes = {} as Record<Shape, THREE.InstancedMesh>;
  private bulbs: THREE.Points;
  private uLit = { value: 0.3 };
  private uGlow = { value: 0 };
  private uPx = { value: 800 };
  private star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private halo: THREE.Sprite;
  private cards: THREE.InstancedMesh;
  private marker: THREE.Mesh;
  private probe = makeProbe();
  private base = { up: new THREE.Color(), down: new THREE.Color() };
  private state = '';

  constructor(q: Profile, glowTex: THREE.Texture) {
    probeAt({ x: TREE.x, y: 1.9, z: TREE.z }, this.probe);
    this.base.up.copy(this.probe.up.value); this.base.down.copy(this.probe.down.value);
    const needles = new THREE.Mesh(firGeometry(), foliageMaterial(this.probe, { uGlow: this.uGlow }));
    needles.position.set(TREE.x, 0, TREE.z);
    needles.castShadow = needles.receiveShadow = true;
    this.group.add(needles);
    this.statics.push(needles);
    this.place();
    // décorations
    const geo = shapes();
    const mats: Record<Shape, THREE.MeshStandardMaterialParameters> = {
      ball: { roughness: 0.18 }, drop: { roughness: 0.18 }, cane: { roughness: 0.3 }, star: { roughness: 0.4 }, stripe: { roughness: 0.2 }, flake: { roughness: 0.6 }, bow: { roughness: 0.8 },
    };
    for (const s of Object.keys(geo) as Shape[]) {
      const list = this.items.filter((i) => i.shape === s);
      const m = new THREE.InstancedMesh(geo[s], probeMat({ ...mats[s], vertexColors: true, envMapIntensity: 1.6 }, this.probe), list.length);
      list.forEach((it, i) => { it.index = i; m.setColorAt(i, it.color); });
      m.frustumCulled = false;
      m.receiveShadow = true;
      this.meshes[s] = m;
      this.group.add(m);
    }
    // guirlande : hélice de petites ampoules
    const n = q.bulbs, pos = new Float32Array(n * 3), rank = new Float32Array(n * 2), r = rng(21);
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) ** 0.6, y = 4.0 - t * 3.25, a = 2 * Math.PI * 9 * t ** 0.85 + r() * 0.2, R = treeRadius(y) * (0.93 + r() * 0.1);
      pos.set([TREE.x + Math.cos(a) * R, y - 0.03, TREE.z + Math.sin(a) * R], i * 3);
      rank.set([r(), r()], i * 2);
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    bg.setAttribute('rank', new THREE.BufferAttribute(rank, 2));
    this.bulbs = new THREE.Points(bg, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uLit: this.uLit, uPx: this.uPx }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 rank; uniform float uTime, uLit, uPx; varying float vL; varying vec3 vC;
        void main() { float h = fract( rank.y * 7. ) * 4.; vC = h < 1.4 ? vec3( 1., .88, .62 ) : h < 2.2 ? vec3( 1., .5, .72 ) : h < 3. ? vec3( .5, .68, 1. ) : vec3( 1., .74, .3 ); vL = step( rank.x, uLit ) * ( .78 + .22 * sin( uTime * ( .7 + rank.y ) + rank.y * 40. ) ); vec4 v = modelViewMatrix * vec4( position, 1. ); v.z += .05; gl_Position = projectionMatrix * v; gl_PointSize = clamp( uPx * .14 / -v.z, 6., 90. ); }`,
      fragmentShader: `varying float vL; varying vec3 vC; void main() { if ( vL < .01 ) discard; float d = length( gl_PointCoord - .5 ) * 2.; float core = smoothstep( .15, .05, d ), h = max( 0., exp( -d * 5.5 ) - .004 );
        gl_FragColor = vec4( ( vC * core * 3.4 + vC * h * .7 ) * vL, 1. ); }`,
    }));
    this.bulbs.onBeforeRender = (rd) => { this.uPx.value = rd.getDrawingBufferSize(new THREE.Vector2()).y; };
    this.bulbs.renderOrder = 7;
    this.group.add(this.bulbs);
    // étoile à facettes
    const sg = new THREE.BufferGeometry(), P: number[] = [];
    for (let i = 0; i < 10; i++) {
      const at = (k: number) => { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, R = k % 2 ? 0.092 : 0.2; return [Math.cos(a) * R, Math.sin(a) * R, 0]; };
      P.push(...at(i), ...at(i + 1), 0, 0, 0.065, ...at(i + 1), ...at(i), 0, 0, -0.065);
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    sg.computeVertexNormals();
    this.star = new THREE.Mesh(sg, probeMat({ color: 0xffc94a, roughness: 0.35, emissive: 0xffc94a, emissiveIntensity: 0 }, this.probe));
    this.star.position.set(TREE.x, TREE.h + 0.14, TREE.z);
    this.star.rotation.y = 0.7;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb450, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.halo.position.copy(this.star.position);
    this.halo.scale.setScalar(2.2);
    this.halo.renderOrder = 8;
    this.group.add(this.star, this.halo);
    // cartes accrochées
    const card = cardGeometry();
    this.cards = new THREE.InstancedMesh(card, cardMaterial(this.probe), SLOTS);
    this.cards.frustumCulled = false;
    this.cards.count = 0;
    this.cards.receiveShadow = true;
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.112, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.5, 1.2), transparent: true, side: THREE.DoubleSide, depthTest: false }));
    this.marker.visible = false;
    this.marker.renderOrder = 9;
    this.group.add(this.cards, this.marker);
  }

  /** Répartit les décorations sans qu'elles se touchent ni gênent les cartes. */
  private place() {
    const r = rng(77);
    const put: THREE.Vector3[] = slots.map((s) => s.pos);
    const one = () => {
      let best = V(0, 0, 0), ba = 0, bd = -1;
      for (let k = 0; k < 24; k++) {
        const y = 3.95 - 3.2 * Math.sqrt(r()), a = r() * Math.PI * 2, R = treeRadius(y) * 0.98 + 0.05;
        const p = V(TREE.x + Math.cos(a) * R, y, TREE.z + Math.sin(a) * R);
        const d = put.reduce((m, q) => Math.min(m, q.distanceTo(p)), 9) * (y > 3 ? 1.15 : 1);
        if (d > bd) { bd = d; best = p; ba = a; }
      }
      put.push(best);
      return { pos: best, angle: ba };
    };
    const push = (shape: Shape, day: number, color: number) => this.items.push({ ...one(), shape, day, scale: 0.9 + r() * 0.4, color: new THREE.Color(color), index: 0, roll: (r() - 0.5) * 0.3 });
    // le mélange évite qu'une famille occupe une seule zone
    for (const f of FAMILIES) for (let j = 0; j < f.count; j++) push(f.shape, unlockDay(f, j), f.color ?? 0xffffff);
    for (let j = 0; j < LAST; j++) push(j % 3 === 2 ? 'flake' : 'ball', SEASON_DAYS + 1, j % 3 === 2 ? 0xffffff : j % 3 ? 0xffffff : 0xffc94a);
  }

  /** day : jour de saison ; f : état du final */
  update(day: number, f: FinaleState, time: number) {
    const past = day > SEASON_DAYS;
    this.uLit.value = past ? f.lights : 0.5 * (0.35 + 0.65 * (day / SEASON_DAYS));
    const warm = this.uLit.value;
    this.uGlow.value = warm * 0.5;
    this.star.material.emissiveIntensity = f.star * 2.6;
    this.halo.material.opacity = f.star * (0.62 + 0.05 * Math.sin(time * 1.7));
    this.halo.visible = f.star > 0.01;
    const flying = past && f.fly < 1;
    const key = `${day}|${flying ? f.fly : ''}`;
    if (key === this.state) return;
    this.state = key;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(0, 0, 0), s = V(1, 1, 1);
    let k = 0;
    for (const it of this.items) {
      const last = it.day > SEASON_DAYS;
      let scale = day >= it.day ? it.scale : 0;
      p.copy(it.pos);
      let spin = 0;
      if (last && flying) {
        const start = (k / LAST) * 0.62, t = Math.min(1, Math.max(0, (f.fly - start) / 0.38)), u = t * t * (3 - 2 * t);
        const a = it.angle + (1 - u) * 5.2, R = treeRadius(it.pos.y) * 0.97 + 0.02 + (1 - u) * 1.15;
        p.set(TREE.x + Math.cos(a) * R, it.pos.y * u + (1 - u) * 0.5 + Math.sin(u * Math.PI) * 0.7, TREE.z + Math.sin(a) * R);
        spin = (1 - u) * 9;
        scale = it.scale * Math.min(1, t * 8);
      }
      if (last) k++;
      e.set(0, Math.PI / 2 - it.angle + spin, it.roll, 'YXZ');
      m.compose(p, q.setFromEuler(e), s.setScalar(scale));
      this.meshes[it.shape].setMatrixAt(it.index, m);
    }
    for (const x of Object.values(this.meshes)) x.instanceMatrix.needsUpdate = true;
  }

  setCards(list: Wish[]) {
    const m = new THREE.Matrix4();
    list.forEach((w, i) => {
      const s = slots[w.slot];
      m.compose(s.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, Math.PI / 2 - s.angle, ((w.slot * 37) % 9 - 4) * 0.02, 'YXZ')), V(1, 1, 1));
      this.cards.setMatrixAt(i, m);
      this.cards.setColorAt(i, new THREE.Color(CARD_COLORS[w.color]));
    });
    this.cards.count = list.length;
    this.cards.instanceMatrix.needsUpdate = true;
    if (this.cards.instanceColor) this.cards.instanceColor.needsUpdate = true;
  }
  /** Montre l'emplacement visé (ou rien). */
  mark(slot: number | null, time: number) {
    this.marker.visible = slot !== null;
    if (slot === null) return;
    const s = slots[slot];
    this.marker.position.set(s.pos.x + Math.cos(s.angle) * 0.03, s.pos.y - 0.12, s.pos.z + Math.sin(s.angle) * 0.03);
    this.marker.rotation.y = Math.PI / 2 - s.angle;
    this.marker.scale.setScalar(1 + 0.08 * Math.sin(time * 4));
  }
}

export function foliageMaterial(probe: ReturnType<typeof makeProbe>, uniforms: Record<string, THREE.IUniform>) {
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.2 }), probe, { uniforms: { uGlow: { value: 0 }, ...uniforms }, head: 'uniform float uGlow;' });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      .replace('irradiance += baked;', 'baked += vec3( 1., .8, .45 ) * uGlow; irradiance += baked;');
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `fir${key.call(mat)}`;
  return mat;
}
/** Carte : 13 x 18 cm, accrochée par un ruban ; origine en haut du ruban. */
export function cardGeometry() {
  return new Kit().add(new THREE.BoxGeometry(0.13, 0.18, 0.004), 0xffffff, 0, -0.135, 0)
    .add(new THREE.TorusGeometry(0.018, 0.0022, 4, 12).scale(0.6, 1.3, 1), 0xffc94a, 0, -0.022, 0).done();
}
let cardTex: THREE.CanvasTexture | null = null;
export function cardMaterial(probe: ReturnType<typeof makeProbe>) {
  if (!cardTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 176;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 176);
    g.strokeStyle = 'rgba(20,24,58,.35)'; g.lineWidth = 2; g.strokeRect(9, 9, 110, 158);
    g.strokeStyle = 'rgba(20,24,58,.55)'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = 24; x < (i === 5 ? 70 : 104); x += 5) g.lineTo(x, 52 + i * 18 + Math.sin(x * 0.9 + i * 2) * 2.4); g.stroke(); }
    g.beginPath(); g.arc(64, 26, 6, 0, 7); g.fillStyle = 'rgba(20,24,58,.5)'; g.fill();
    cardTex = new THREE.CanvasTexture(c); cardTex.colorSpace = THREE.SRGBColorSpace;
  }
  return probeMat({ map: cardTex, roughness: 0.85, vertexColors: true }, probe);
}
