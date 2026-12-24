/** Avatars habillés : modèle, tenue, animations, et bras ajustés en direct. */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Assets } from '../core/assets.ts';
import { makeProbe, probeMat } from '../world/shading.ts';
import { faceOf, SHOES, SKINS, worn, type Gender, type Look } from './wardrobe.ts';

export type Pose = 'idle' | 'walk' | 'run' | 'sit';
export type Gesture = 'pick' | 'put' | 'drink' | 'stroke';
const POSES = ['idle', 'walk', 'run', 'sit'] as const;
const GESTURES: Record<Gesture, { rate: number; time?: number }> = { pick: { rate: 1.5 }, put: { rate: 1.5 }, drink: { rate: 0.45 }, stroke: { rate: 1, time: 4 } };
const ARMS = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
const HEIGHT = { femme: 1.6, homme: 1.67 };
type Part = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Layer = Record<string, THREE.AnimationAction>;

export class Body {
  readonly root = new THREE.Group();
  readonly probe = makeProbe();
  readonly gender: Gender;
  /** taille en mètres */
  readonly height: number;
  onStep = () => {};
  look: Look | null = null;
  private parts = new Map<string, Part>();
  private full = new Map<string, Uint16Array | Uint32Array>();
  private bones = new Map<string, THREE.Object3D>();
  private soles: number[];
  /** vitesse, en m/s, à laquelle les pieds ne glissent pas */
  private native: { walk: number; run: number };
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer;
  private legs: Layer = {};
  private arms: Layer = {};
  private once: THREE.AnimationAction;
  private pose: Pose = 'idle';
  private transit = 0;
  private phase = 0;
  private act: Gesture | null = null;
  private left = 0;
  private hold = 0;
  carrying = false;
  /** tient un objet dans la main gauche */
  holding = false;
  private grip = 0;
  /** au piano : où poser les mains, dans le monde */
  keys: { l: THREE.Vector3; r: THREE.Vector3 } | null = null;
  private playing = 0;

  constructor(gltf: GLTF, gender: Gender) {
    this.gender = gender; this.height = HEIGHT[gender];
    this.model = gltf.scene;
    this.root.add(this.model);
    let extra = { soles: [0, 0, 0, 0], native: { walk: 1, run: 3 } };
    this.model.traverse((o) => { if (o.userData.soles) extra = o.userData as typeof extra; });
    this.soles = extra.soles; this.native = extra.native;
    this.model.traverse((o) => {
      const m = o as Part;
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o);
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      const hair = name.startsWith('hair'), face = name === 'visage';
      m.material = probeMat({
        roughness: name === 'corps' || face ? 0.7 : hair ? 0.55 : name.startsWith('shoes') ? 0.5 : 0.85, envMapIntensity: 0.4, vertexColors: name !== 'corps' && !face, transparent: face, depthWrite: !face,
      }, this.probe);
      m.name = name; m.visible = false; m.frustumCulled = false;
      m.castShadow = !face; m.receiveShadow = true; m.renderOrder = face ? 1 : 0;
      const g = m.geometry, index = g.index!;
      if (g.attributes._hide) { this.full.set(name, (index.array as Uint16Array).slice()); index.setUsage(THREE.DynamicDrawUsage); }
      this.parts.set(name, m);
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    const clip = (n: string) => { const c = gltf.animations.find((a) => a.name === n); if (!c) throw new Error(`Animation absente : ${n}`); return c; };
    const half = (n: string, arms: boolean) => { const c = clip(n); return this.mixer.clipAction(new THREE.AnimationClip(`${n}-${arms ? 'bras' : 'corps'}`, c.duration, c.tracks.filter((t) => ARMS.test(t.name) === arms))); };
    for (const n of [...POSES, 'carry', ...Object.keys(GESTURES)]) {
      if (n !== 'carry') this.legs[n] = half(n, false).play().setEffectiveWeight(n === 'idle' ? 1 : 0);
      this.arms[n] = half(n, true).play().setEffectiveWeight(n === 'idle' ? 1 : 0);
      if (n in GESTURES && n !== 'stroke') for (const a of [this.legs[n], this.arms[n]]) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.paused = true; }
    }
    this.once = this.mixer.clipAction(clip('sitdown'));
    this.once.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true;
    this.mixer.update(0);
  }

  /** Montre les pièces choisies ; le visage est déjà chargé. */
  wear(look: Look, face: THREE.Texture) {
    const { parts, mask } = worn(look), shown = new Set(parts);
    for (const [name, m] of this.parts) {
      m.visible = shown.has(name);
      if (!m.visible) continue;
      if (name === 'corps') m.material.color.set(SKINS.find((s) => s.id === look.skin)!.swatch);
      if (name === 'visage') { if (!m.material.map) m.material.needsUpdate = true; m.material.map = this.face = face; }
      const full = this.full.get(name);
      if (!full) continue;
      // la peau et le short entièrement couverts ne sont pas dessinés : rien ne peut dépasser
      const hide = m.geometry.attributes._hide, index = m.geometry.index!, out = index.array as Uint16Array;
      let n = 0;
      for (let i = 0; i < full.length; i += 3) if (!(hide.getX(full[i]) & mask && hide.getX(full[i + 1]) & mask && hide.getX(full[i + 2]) & mask)) { out[n++] = full[i]; out[n++] = full[i + 1]; out[n++] = full[i + 2]; }
      m.geometry.setDrawRange(0, n);
      index.needsUpdate = true;
    }
    this.look = look;
    // chaque semelle a son épaisseur
    this.model.position.y = this.soles[look.suit ? 3 : SHOES[look.gender].findIndex((s) => s.id === look[look.gender].shoes)] ?? 0;
  }

  /* ---------------------------------------------------------- animations */
  setPose(pose: Pose, speed: number) {
    this.pose = pose;
    const v = this.native;
    this.legs.walk.timeScale = this.arms.walk.timeScale = Math.max(0.5, speed / v.walk);
    this.legs.run.timeScale = this.arms.run.timeScale = Math.max(0.6, speed / v.run);
  }
  /** joue la transition assis/debout ; renvoie sa durée */
  seat(rate: number, dir: 1 | -1) {
    const a = this.once, d = a.getClip().duration;
    a.reset().play();
    a.time = dir > 0 ? 0 : d;
    a.timeScale = rate * dir;
    a.setEffectiveWeight(1);
    this.act = null;
    this.transit = d / rate;
    return this.transit;
  }
  /** Un geste ponctuel, avec le corps entier à l'arrêt et les bras seuls en marche. Renvoie sa durée. */
  gesture(g: Gesture) {
    const { rate, time } = GESTURES[g];
    for (const a of [this.legs[g], this.arms[g]]) { const w = a.getEffectiveWeight(); a.reset().play().setEffectiveWeight(w); a.timeScale = rate; }
    this.act = g;
    this.left = time ?? this.legs[g].getClip().duration / rate;
    this.length = this.left;
    return this.left;
  }
  get acting() { return this.act; }
  private length = 1;
  private face: THREE.Texture | null = null;
  private blink = 2;
  /** yeux : ouverts, mi-clos, fermés ; et le sourire quand on boit ou qu'on caresse le chat */
  private expression(dt: number) {
    if ((this.blink -= dt) < -0.2) this.blink = Math.random() < 0.18 ? 0.12 : 2.2 + Math.random() * 3.2;
    const t = -this.blink, u = 1 - this.left / this.length, glad = (this.act === 'stroke' && u > 0.15) || (this.act === 'drink' && u > 0.42);
    const n = glad ? 3 : t < 0 ? 0 : t < 0.045 || t > 0.14 ? 1 : 2;
    this.face?.offset.set((n % 2) * 0.5, n > 1 ? 0.5 : 0);
  }
  private sway = { x: 0, z: 0, vx: 0, vz: 0, at: new THREE.Vector3(), y: 0, on: false };
  /** la queue de cheval balance avec retard sur la tête */
  private swing(dt: number) {
    const first = this.bones.get('tail_1'), s = this.sway;
    if (!first || !this.look || this.look.femme.hair !== 'queue') return;
    const p = this.spot('head'), v = p.clone().sub(s.at).divideScalar(Math.max(dt, 0.004)); s.at.copy(p);
    if (!s.on || v.length() > 8) { s.on = true; return; }
    v.applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()).invert());
    const n = Math.max(1, Math.ceil(dt / 0.016)), h = Math.min(dt, 0.1) / n, tx = THREE.MathUtils.clamp(v.z * 0.16 - v.y * 0.35, -0.5, 0.75), tz = THREE.MathUtils.clamp(-v.x * 0.3, -0.5, 0.5);
    for (let i = 0; i < n; i++) { s.vx += ((tx - s.x) * 70 - s.vx * 7) * h; s.vz += ((tz - s.z) * 70 - s.vz * 7) * h; s.x += s.vx * h; s.z += s.vz * h; }
    const side = this.dir(1, 0, 0), ahead = this.dir(0, 0, 1);
    for (const [i, name] of ['tail_1', 'tail_2', 'tail_3'].entries()) {
      const b = this.bones.get(name)!, k = [0.45, 0.6, 0.7][i], w = b.parent!.getWorldQuaternion(new THREE.Quaternion()), q = new THREE.Quaternion().setFromAxisAngle(side, s.x * k).multiply(new THREE.Quaternion().setFromAxisAngle(ahead, s.z * k));
      this.kept.push([b, b.quaternion.clone()]);
      b.quaternion.premultiply(w.clone().invert().multiply(q).multiply(w)); b.updateMatrixWorld(true);
    }
  }
  update(dt: number) {
    this.restore();
    this.expression(dt);
    this.transit = Math.max(0, this.transit - dt);
    if (this.act && ((this.left -= dt) <= 0 || (this.act === 'stroke' && this.pose !== 'idle'))) this.act = null;
    const moving = this.transit > 0.18, act = moving ? null : this.act, slow = this.legs.stroke.getEffectiveWeight() > 0.01 || act === 'stroke';
    const k = 1 - Math.exp(-dt * (slow ? 6 : 11));
    const ease = (a: THREE.AnimationAction, w: number) => { const v = a.getEffectiveWeight(); a.setEffectiveWeight(Math.abs(w - v) < 0.003 ? w : v + (w - v) * k); };
    ease(this.once, moving ? 1 : 0);
    const whole = act !== null && this.pose === 'idle', carry = this.carrying && !act;
    for (const n of POSES) {
      const on = !moving && this.pose === n ? 1 : 0;
      ease(this.legs[n], whole ? 0 : on);
      ease(this.arms[n], act || carry ? 0 : on);
    }
    for (const n of Object.keys(GESTURES)) { ease(this.legs[n], whole && act === n ? 1 : 0); ease(this.arms[n], act === n ? 1 : 0); }
    ease(this.arms.carry, carry && !moving ? 1 : 0);
    this.arms.carry.timeScale = this.pose === 'idle' ? 0.05 : this.legs[this.pose === 'run' ? 'run' : 'walk'].timeScale * 1.2;
    this.mixer.update(dt);
    if (this.pose === 'walk' || this.pose === 'run') {
      const a = this.legs[this.pose], p = Math.floor((a.time / a.getClip().duration) * 2);
      if (p !== this.phase) { this.phase = p; this.onStep(); }
    }
    this.root.updateMatrixWorld(true);
    this.swing(dt);
    // assis, les mains se posent sur les cuisses sans s'y enfoncer
    const seated = Math.max(this.legs.sit.getEffectiveWeight(), this.once.getEffectiveWeight() * THREE.MathUtils.smoothstep(this.once.time / this.once.getClip().duration, 0.4, 0.8));
    this.playing += ((this.keys ? 1 : 0) - this.playing) * k;
    if (this.keys) for (const s of ['l', 'r'] as const) this.reach(s, this.keys[s].clone().add(this.dir(0, 0.045, -0.1)), this.playing);
    else if (seated > 0.02 && !act) for (const s of ['l', 'r'] as const) this.reach(s, this.spot(`hand_${s}`).add(new THREE.Vector3(0, 0.05, 0)), seated);
    // en buvant, la main va jusqu'aux lèvres
    const sip = this.arms.drink.getEffectiveWeight();
    if (sip > 0.02) {
      const u = act === 'drink' ? 1 - this.left / this.length : 1;
      this.reach('l', this.spot('head').add(this.dir(0.045, -0.05, 0.15)), sip * THREE.MathUtils.smoothstep(u, 0.12, 0.38) * (1 - THREE.MathUtils.smoothstep(u, 0.68, 0.92)));
    }
    // un objet tenu d'une main, sur le côté : on le voit aussi de dos
    this.grip += ((this.holding && !act && !moving ? 1 : 0) - this.grip) * k;
    if (this.grip > 0.02) this.reach('l', this.side(new THREE.Vector3()), this.grip);
    // un objet tenu à deux mains
    this.hold += ((carry && !moving ? 1 : 0) - this.hold) * k;
    if (this.hold > 0.02) for (const s of ['l', 'r'] as const) this.reach(s, this.held(new THREE.Vector3()).add(this.dir(s === 'l' ? 0.1 : -0.1, -0.05, -0.07)), this.hold);
  }
  /** Où tenir un objet devant soi, dans le monde. */
  held(out: THREE.Vector3) { return this.root.localToWorld(out.set(0, this.height * 0.665, this.height * 0.235)); }
  side(out: THREE.Vector3) { return this.root.localToWorld(out.set(this.height * 0.165, this.height * 0.62, this.height * 0.2)); }
  /** Position d'un os dans le monde. */
  spot(bone: string) { return this.bones.get(bone)!.getWorldPosition(new THREE.Vector3()); }
  /** vecteur donné dans le repère du personnage */
  private dir(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())); }

  private kept: [THREE.Object3D, THREE.Quaternion][] = [];
  /** défait les ajustements de l'image précédente avant de rejouer l'animation */
  private restore() { for (const [b, q] of this.kept) b.quaternion.copy(q); this.kept.length = 0; }
  /** Amène une main à un point du monde : épaule et coude pivotent, la main garde son orientation. */
  reach(side: 'l' | 'r', to: THREE.Vector3, weight: number) {
    if (weight <= 0.001) return;
    const [up, low, hand] = ['upperarm', 'lowerarm', 'hand'].map((b) => this.bones.get(`${b}_${side}`)!);
    for (const b of [up, low, hand]) if (!this.kept.some(([o]) => o === b)) this.kept.push([b, b.quaternion.clone()]);
    const P = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()), Q = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
    const a = P(up), b = P(low), c = P(hand), t = c.clone().lerp(to, weight), palm = Q(hand);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), d = THREE.MathUtils.clamp(a.distanceTo(t), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.004);
    const turn = (o: THREE.Object3D, q: THREE.Quaternion) => { const p = Q(o.parent!); o.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); o.updateMatrixWorld(true); };
    // coude : l'angle qui donne la bonne distance épaule-main
    const now = a.clone().sub(b).angleTo(c.clone().sub(b)), want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    const axis = a.clone().sub(b).cross(c.clone().sub(b));
    if (axis.lengthSq() < 1e-8) axis.copy(this.dir(1, 0, 0)); else axis.normalize();
    turn(low, new THREE.Quaternion().setFromAxisAngle(axis, want - now));
    turn(up, new THREE.Quaternion().setFromUnitVectors(P(hand).sub(a).normalize(), t.clone().sub(a).normalize()));
    const p = Q(hand.parent!);
    hand.quaternion.copy(p.invert().multiply(palm));
    hand.updateMatrixWorld(true);
  }
}

/** Charge les corps et les vêtements à la demande, et garde ce qui a déjà servi. */
export class Dressing {
  private assets: Assets;
  private bodies = new Map<Gender, Promise<Body>>();
  private last = new Map<Gender, Look>();
  constructor(assets: Assets) { this.assets = assets; }
  private body(g: Gender) {
    let p = this.bodies.get(g);
    if (!p) { p = this.assets.glb(`avatar/${g}.glb`).then((f) => new Body(f, g)); p.catch(() => this.bodies.delete(g)); this.bodies.set(g, p); }
    return p;
  }
  /** Renvoie l'avatar demandé, habillé. Rejette si le réseau flanche : la tenue précédente reste. */
  async dress(look: Look): Promise<Body> {
    this.last.set(look.gender, look);
    const [body, face] = await Promise.all([this.body(look.gender), this.assets.face(faceOf(look))]);
    // un choix plus récent est en route : c'est lui qui habillera l'avatar
    if (this.last.get(look.gender) === look) body.wear(look, face);
    return body;
  }
}
