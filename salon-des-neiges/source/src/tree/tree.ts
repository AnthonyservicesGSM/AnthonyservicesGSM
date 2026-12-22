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
export type Shape = 'ball' | 'cone' | 'cane' | 'straw' | 'bell' | 'flake' | 'bow';
export type Family = { name: string; shape: Shape; color?: number; from: number; to: number; count: number };
export const FAMILIES: Family[] = [
  { name: 'Boules rouges', shape: 'ball', color: 0x9c1420, from: 1, to: 4, count: 16 },
  { name: 'Pommes de pin', shape: 'cone', from: 5, to: 7, count: 10 },
  { name: 'Boules dorées', shape: 'ball', color: 0xd9a03a, from: 8, to: 11, count: 16 },
  { name: 'Sucres d’orge', shape: 'cane', from: 12, to: 14, count: 11 },
  { name: 'Étoiles de paille', shape: 'straw', from: 15, to: 18, count: 12 },
  { name: 'Boules bleu nuit', shape: 'ball', color: 0x16306a, from: 19, to: 21, count: 12 },
  { name: 'Clochettes', shape: 'bell', from: 22, to: 25, count: 9 },
  { name: 'Flocons d’argent', shape: 'flake', from: 26, to: 28, count: 10 },
  { name: 'Nœuds de velours', shape: 'bow', from: 29, to: 31, count: 9 },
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
  const gold = 0xd9a441;
  const cap = (k: Kit) => k.add(new THREE.CylinderGeometry(0.011, 0.012, 0.014, 8), gold, 0, -0.012, 0).add(new THREE.TorusGeometry(0.007, 0.0016, 4, 8), gold, 0, 0, 0);
  const cone = new Kit();
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
    const t = j / 6, r = 0.031 * Math.sin(Math.PI * (0.2 + t * 0.72)), a = ((i + (j % 2) / 2) / 7) * Math.PI * 2;
    const g = new THREE.ConeGeometry(0.014, 0.026, 4).scale(1, 1, 0.45).rotateX(1.9).translate(0, 0, r).rotateY(a);
    cone.add(g, j % 2 ? 0x6b4326 : 0x7c5131, 0, -0.02 - t * 0.08, 0);
  }
  cone.add(new THREE.SphereGeometry(0.022, 8, 6).scale(1, 2, 1), 0x3a2415, 0, -0.055, 0);
  const cane = new Kit();
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(V(0, -0.14, 0), V(0, -0.03, 0)));
  path.add(new THREE.CubicBezierCurve3(V(0, -0.03, 0), V(0, 0.012, 0), V(0.046, 0.012, 0), V(0.046, -0.03, 0)));
  for (let i = 0; i < 16; i++) {
    const a = path.getPointAt(i / 16), b = path.getPointAt((i + 1) / 16), d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(0.0075, 0.0075, d.length() * 1.12, 7, 1, i !== 15);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    cane.add(g, i % 2 ? 0xb01824 : 0xf3ece0, (a.x + b.x) / 2, (a.y + b.y) / 2, 0);
  }
  const straw = new Kit();
  for (let i = 0; i < 6; i++) straw.add(new THREE.BoxGeometry(0.12, 0.006, 0.003).rotateZ((i / 6) * Math.PI), 0xd8b468, 0, -0.065, (i - 3) * 0.0012);
  straw.add(new THREE.TorusGeometry(0.022, 0.003, 4, 14), 0xa8232c, 0, -0.065, 0);
  const bell = new Kit().add(new THREE.LatheGeometry([[0.001, 0], [0.014, -0.002], [0.02, -0.014], [0.023, -0.035], [0.034, -0.056], [0.038, -0.06], [0.033, -0.059], [0.02, -0.036]].map(([x, y]) => new THREE.Vector2(x, y)), 16), gold, 0, -0.012, 0)
    .add(new THREE.SphereGeometry(0.009, 8, 6), 0x8a6420, 0, -0.072, 0).add(new THREE.TorusGeometry(0.007, 0.002, 4, 8), gold, 0, -0.005, 0);
  const flake = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = (len: number, off: number, rot: number) => new THREE.BoxGeometry(0.0055, len, 0.004).translate(0, len / 2, 0).rotateZ(rot).translate(0, off, 0).rotateZ(a);
    flake.add(arm(0.062, 0, 0), 0xe8eef5, 0, -0.07, 0);
    for (const s of [-1, 1]) flake.add(arm(0.021, 0.024, s * 0.95), 0xe8eef5, 0, -0.07, 0).add(arm(0.014, 0.042, s * 0.95), 0xe8eef5, 0, -0.07, 0);
  }
  const bow = new Kit();
  for (const s of [-1, 1]) {
    bow.add(new THREE.TorusGeometry(0.026, 0.011, 6, 14).scale(1.25, 0.8, 0.8), 0x8f1522, s * 0.034, 0, 0);
    bow.add(new THREE.BoxGeometry(0.018, 0.085, 0.004).rotateZ(s * 0.32), 0x7c101c, s * 0.02, -0.052, 0);
  }
  bow.add(new THREE.SphereGeometry(0.013, 10, 8), 0xa81c2b);
  return {
    ball: cap(new Kit()).add(new THREE.SphereGeometry(0.043, 18, 13), 0xffffff, 0, -0.058, 0).done(),
    cone: cone.done(), cane: cane.done(), straw: straw.done(), bell: bell.done(), flake: flake.done(), bow: bow.done(),
  };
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

  constructor(q: Profile, twig: THREE.Texture, glowTex: THREE.Texture) {
    probeAt({ x: TREE.x, y: 1.9, z: TREE.z }, this.probe);
    this.base.up.copy(this.probe.up.value); this.base.down.copy(this.probe.down.value);
    const needles = new THREE.Mesh(firGeometry(q.boughs), foliageMaterial(twig, this.probe, { uGlow: this.uGlow }));
    needles.position.set(TREE.x, 0, TREE.z);
    needles.castShadow = needles.receiveShadow = true;
    this.group.add(needles);
    this.statics.push(needles);
    this.place();
    // décorations
    const geo = shapes();
    const mats: Record<Shape, THREE.MeshStandardMaterialParameters> = {
      ball: { roughness: 0.16, metalness: 0.75 }, cone: { roughness: 0.85 }, cane: { roughness: 0.25 }, straw: { roughness: 0.8 },
      bell: { roughness: 0.25, metalness: 1 }, flake: { roughness: 0.3, metalness: 0.6 }, bow: { roughness: 0.9 },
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
      vertexShader: `attribute vec2 rank; uniform float uTime, uLit, uPx; varying float vL;
        void main() { vL = step( rank.x, uLit ) * ( .78 + .22 * sin( uTime * ( .7 + rank.y ) + rank.y * 40. ) ); vec4 v = modelViewMatrix * vec4( position, 1. ); v.z += .05; gl_Position = projectionMatrix * v; gl_PointSize = clamp( uPx * .14 / -v.z, 6., 90. ); }`,
      fragmentShader: `varying float vL; void main() { if ( vL < .01 ) discard; float d = length( gl_PointCoord - .5 ) * 2.; float core = smoothstep( .15, .05, d ), h = max( 0., exp( -d * 5.5 ) - .004 );
        gl_FragColor = vec4( ( vec3( 1., .86, .6 ) * core * 5. + vec3( 1., .58, .22 ) * h * .8 ) * vL, 1. ); }`,
    }));
    this.bulbs.onBeforeRender = (rd) => { this.uPx.value = rd.getDrawingBufferSize(new THREE.Vector2()).y; };
    this.bulbs.renderOrder = 7;
    this.group.add(this.bulbs);
    // étoile à facettes
    const sg = new THREE.BufferGeometry(), P: number[] = [];
    for (let i = 0; i < 10; i++) {
      const at = (k: number) => { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, R = k % 2 ? 0.066 : 0.165; return [Math.cos(a) * R, Math.sin(a) * R, 0]; };
      P.push(...at(i), ...at(i + 1), 0, 0, 0.045, ...at(i + 1), ...at(i), 0, 0, -0.045);
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    sg.computeVertexNormals();
    this.star = new THREE.Mesh(sg, probeMat({ color: 0xe0a93e, metalness: 1, roughness: 0.28, emissive: 0xffc05a, emissiveIntensity: 0, envMapIntensity: 1.4 }, this.probe));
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
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.112, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.7), transparent: true, side: THREE.DoubleSide, depthTest: false }));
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
        const y = 3.95 - 3.2 * Math.sqrt(r()), a = r() * Math.PI * 2, R = treeRadius(y) * 0.97 + 0.02;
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
    for (let j = 0; j < LAST; j++) push(j % 3 === 2 ? 'flake' : 'ball', SEASON_DAYS + 1, j % 3 === 2 ? 0xffffff : j % 3 ? 0xe8dcc8 : 0xd9a03a);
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

export function foliageMaterial(twig: THREE.Texture, probe: ReturnType<typeof makeProbe>, uniforms: Record<string, THREE.IUniform>) {
  const mat = patch(new THREE.MeshStandardMaterial({ map: twig, alphaTest: 0.4, vertexColors: true, roughness: 0.78, side: THREE.DoubleSide, envMapIntensity: 0.5, color: 0xc4d6b0 }), probe, {
    uniforms: { uGlow: { value: 0 }, ...uniforms }, head: 'uniform float uGlow;', translucent: 0.12,
    tint: 'diffuseColor.rgb = pow( diffuseColor.rgb, vec3( 1.12 ) ) * vec3( .92, 1.05, .9 );',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      .replace('irradiance += baked;', 'baked += vec3( 1., .55, .22 ) * uGlow; irradiance += baked;');
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `fir${key.call(mat)}`;
  return mat;
}
/** Carte : 13 x 18 cm, accrochée par un ruban ; origine en haut du ruban. */
export function cardGeometry() {
  return new Kit().add(new THREE.BoxGeometry(0.13, 0.18, 0.004), 0xffffff, 0, -0.135, 0)
    .add(new THREE.TorusGeometry(0.018, 0.0022, 4, 12).scale(0.6, 1.3, 1), 0xd9a441, 0, -0.022, 0).done();
}
let cardTex: THREE.CanvasTexture | null = null;
export function cardMaterial(probe: ReturnType<typeof makeProbe>) {
  if (!cardTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 176;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 176);
    g.strokeStyle = 'rgba(70,50,20,.55)'; g.lineWidth = 2; g.strokeRect(9, 9, 110, 158);
    g.strokeStyle = 'rgba(40,30,20,.6)'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = 24; x < (i === 5 ? 70 : 104); x += 5) g.lineTo(x, 52 + i * 18 + Math.sin(x * 0.9 + i * 2) * 2.4); g.stroke(); }
    g.beginPath(); g.arc(64, 26, 6, 0, 7); g.fillStyle = 'rgba(120,80,20,.6)'; g.fill();
    cardTex = new THREE.CanvasTexture(c); cardTex.colorSpace = THREE.SRGBColorSpace;
  }
  return probeMat({ map: cardTex, roughness: 0.85, vertexColors: true }, probe);
}
