/** Avatars habillés : modèle, tenue, animations, et bras ajustés en direct. */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Moods, type Habit, type Sense } from './life.ts';
import type { Assets } from '../core/assets.ts';
import { makeProbe, probeMat } from '../world/shading.ts';
import { faceOf, SHOES, SKINS, worn, type Gender, type Look } from './wardrobe.ts';

export type Pose = 'idle' | 'walk' | 'run' | 'sit';
export type Gesture = 'pick' | 'put' | 'drink' | 'stroke';
const POSES = ['idle', 'walk', 'run', 'sit'] as const;
/** poses des photos */
export const STANCES = ['libre', 'coucou', 'joie', 'hanches', 'coeur', 'bras', 'penser'] as const;
export type Stance = (typeof STANCES)[number];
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
  /** pousse une boule de neige : penché en avant */
  pushing = false;
  stance: Stance = 'libre';
  private posed: Stance = 'libre'; private firm = 0;
  private stoop = 0;
  /** gestes spontanés, regard et inclinaison */
  readonly moods = new Moods();
  sense: Sense = { calm: false, cold: false, fire: false, cat: false, snow: false, tree: false };
  gaze: THREE.Vector3 | null = null;
  /** penche dans les virages (radians) */
  lean = 0;
  private habit: Habit = 'regarder';
  private life = 0;
  private breath = Math.random() * 6;
  private eye = { yaw: 0, pitch: 0 };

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
    // marche et course s'enchaînent sur le même pied
    const from = this.pose, to = pose;
    if (from !== to && (from === 'walk' || from === 'run' || to === 'walk' || to === 'run') && (to === 'walk' || to === 'run')) {
      const beat = from === 'walk' || from === 'run' ? this.legs[from].time / this.legs[from].getClip().duration + (from === 'walk' ? 0.4 : -0.4) : to === 'walk' ? 0.95 : 0.35;
      for (const l of [this.legs, this.arms]) l[to].time = ((beat + 1) % 1) * l[to].getClip().duration;
    }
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
  /** ce que le personnage fait de lui-même */
  get mood() { return this.moods.now; }
  private length = 1;
  private face: THREE.Texture | null = null;
  private blink = 2;
  /** yeux : ouverts, mi-clos, fermés ; et le sourire quand on boit ou qu'on caresse le chat */
  private expression(dt: number) {
    if ((this.blink -= dt) < -0.2) this.blink = Math.random() < 0.18 ? 0.12 : 2.2 + Math.random() * 3.2;
    const t = -this.blink, u = 1 - this.left / this.length, glad = (this.act === 'stroke' && u > 0.15) || (this.act === 'drink' && u > 0.42) || this.firm > 0.5 || (this.life > 0.5 && !this.act && ['admirer', 'chat', 'neige', 'chauffer'].includes(this.habit));
    const shut = this.life > 0.5 && (this.habit === 'bailler' || (this.habit === 'etirer' && this.moods.u > 0.25 && this.moods.u < 0.7));
    const n = shut ? 2 : glad ? 3 : t < 0 ? 0 : t < 0.045 || t > 0.14 ? 1 : 2;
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
    this.alive(dt);
    this.swing(dt);
    // assis, les mains se posent sur les cuisses sans s'y enfoncer
    const seated = Math.max(this.legs.sit.getEffectiveWeight(), this.once.getEffectiveWeight() * THREE.MathUtils.smoothstep(this.once.time / this.once.getClip().duration, 0.4, 0.8));
    this.playing += ((this.keys ? 1 : 0) - this.playing) * k;
    if (this.keys) for (const s of ['l', 'r'] as const) this.reach(s, this.keys[s].clone().add(this.pushing ? this.dir(0, 0, -0.06) : this.dir(0, 0.045, -0.1)), this.playing);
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
  /** pivote un os autour d'un axe du personnage */
  private bend(name: string, x: number, y: number, z: number, angle: number) {
    if (Math.abs(angle) < 0.0005) return;
    const b = this.bones.get(name)!, w = b.parent!.getWorldQuaternion(new THREE.Quaternion()), q = new THREE.Quaternion().setFromAxisAngle(this.dir(x, y, z), angle);
    if (!this.kept.some(([o]) => o === b)) this.kept.push([b, b.quaternion.clone()]);
    b.quaternion.premultiply(w.clone().invert().multiply(q).multiply(w)); b.updateMatrixWorld(true);
  }
  /** tient la pose de la photo, en respirant */
  private strike(dt: number, t: number) {
    const on = this.stance !== 'libre' && this.pose === 'idle' && !this.carrying && !this.holding && !this.act;
    const same = this.posed === this.stance; this.firm += ((on && same ? 1 : 0) - this.firm) * (1 - Math.exp(-dt * 8)); if (!same && this.firm < 0.06 && on) this.posed = this.stance;
    const w = this.firm, H = this.height, p = this.posed; if (w < 0.004) return;
    const hand = (s: 'l' | 'r', x: number, y: number, z: number, follow = 1) => this.reach(s, this.root.localToWorld(new THREE.Vector3(x * H, y * H, z * H)), w, follow), air = Math.sin(t) * 0.004;
    const up = (s: 'l' | 'r', a: number) => { const d = s === 'l' ? 1 : -1; this.bend(`clavicle_${s}`, 0, 0, 1, d * 0.24 * w); this.reach(s, this.spot(`upperarm_${s}`).add(this.dir(d * Math.cos(a) * 0.29 * H, Math.sin(a) * 0.29 * H, 0.04 * H)), w, 1); };
    const hip = (s: 'l' | 'r') => { const d = s === 'l' ? 1 : -1; this.reach(s, this.root.localToWorld(new THREE.Vector3(d * 0.118 * H, 0.6 * H, 0.03 * H)), w, 1, 1.2 * d * w); };
    if (p === 'coucou') { hand('r', -0.2 - Math.sin(t * 4.5) * 0.028, 0.9, 0.09); this.bend('head', 0, 0, 1, -0.09 * w); this.bend('spine_01', 0, 0, 1, -0.03 * w); }
    else if (p === 'joie') { up('l', 1.02 + air * 6); up('r', 1.02 + air * 6); this.bend('spine_03', 1, 0, 0, -0.08 * w); this.bend('head', 1, 0, 0, -0.08 * w); }
    else if (p === 'hanches') { hip('l'); hip('r'); this.bend('spine_03', 1, 0, 0, -0.05 * w); this.bend('head', 0, 0, 1, 0.05 * w); }
    else if (p === 'coeur') { hand('l', 0.024, 0.71 + air, 0.165); hand('r', -0.024, 0.7 + air, 0.172); this.bend('head', 0, 0, 1, 0.12 * w); }
    else if (p === 'bras') { hand('l', -0.075, 0.665 + air, 0.15); hand('r', 0.08, 0.64 + air, 0.17); this.bend('spine_03', 1, 0, 0, -0.04 * w); }
    else if (p === 'penser') { hand('l', -0.06, 0.62, 0.165); this.bend('head', 0, 0, 1, -0.11 * w); this.reach('r', this.spot('head').add(this.dir(-0.03, -0.115, 0.135)), w, 1); }
  }
  /** respiration, regard, inclinaison, puis le geste spontané du moment */
  private alive(dt: number) {
    const m = this.moods, still = this.pose === 'idle' && !this.act && this.transit <= 0 && !this.carrying && !this.holding && !this.keys;
    m.update(dt, { ...this.sense, calm: this.sense.calm && still && this.stance === 'libre' });
    if (m.now) this.habit = m.now;
    const { smoothstep: S, clamp } = THREE.MathUtils, goal = m.now ? S(m.u, 0, 0.16) * (1 - S(m.u, 0.82, 1)) : 0;
    // un geste interrompu s'efface en douceur
    this.life += (goal - this.life) * (1 - Math.exp(-dt * (m.now ? 14 : 9)));
    const w = this.life < 0.004 ? 0 : this.life, h = this.habit, u = m.u, H = this.height, t = (this.breath += dt * (this.pose === 'run' ? 5 : h === 'frisson' && w > 0.3 ? 3 : 1.7));
    const air = Math.sin(t);
    this.bend('spine_02', 1, 0, 0, -0.012 * air); this.bend('spine_03', 1, 0, 0, -0.016 * air);
    for (const [s, d] of [['l', 1], ['r', -1]] as const) this.bend(`clavicle_${s}`, 0, 0, 1, d * 0.018 * air);
    this.stoop += ((this.pushing ? 1 : 0) - this.stoop) * (1 - Math.exp(-dt * 6));
    if (this.stoop > 0.01) { this.bend('spine_01', 1, 0, 0, 0.42 * this.stoop); this.bend('spine_02', 1, 0, 0, 0.24 * this.stoop); this.bend('head', 1, 0, 0, -0.45 * this.stoop); }
    this.bend('spine_01', 0, 0, 1, -this.lean * 0.6); this.bend('spine_02', 0, 0, 1, -this.lean * 0.4); this.bend('head', 0, 0, 1, this.lean * 0.5);
    // le regard : tête et cou, jamais au-delà du naturel
    let yaw = 0, pitch = 0;
    if (this.gaze && !this.act) {
      const v = this.gaze.clone().sub(this.spot('head')).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()).invert()), a = Math.atan2(v.x, v.z);
      if (Math.abs(a) < 1.9 && v.length() > 0.25) { const f = this.pose === 'idle' || this.pose === 'sit' ? 1 : 0.5; yaw = clamp(a, -0.95, 0.95) * f; pitch = clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)), -0.5, 0.42) * f; }
    }
    if (w && h === 'regarder') { yaw = yaw * (1 - w) + w * (0.85 * (S(u, 0.08, 0.3) - 2 * S(u, 0.42, 0.68))); pitch = pitch * (1 - w) - 0.06 * w; }
    if (w && h === 'neige') pitch = pitch * (1 - w) - 0.5 * w;
    if (this.carrying) pitch *= 0.4;
    const g = 1 - Math.exp(-dt * 4.5); this.eye.yaw += (yaw - this.eye.yaw) * g; this.eye.pitch += (pitch - this.eye.pitch) * g;
    this.bend('spine_03', 0, 1, 0, this.eye.yaw * 0.16);
    for (const [b, q] of [['neck_01', 0.34], ['head', 0.5]] as const) { this.bend(b, 0, 1, 0, this.eye.yaw * q); this.bend(b, Math.cos(this.eye.yaw), 0, -Math.sin(this.eye.yaw), this.eye.pitch * q); }
    this.strike(dt, t);
    if (!w) return;
    const at = (x: number, y: number, z: number) => this.root.localToWorld(new THREE.Vector3(x * H, y * H, z * H)), hand = (s: 'l' | 'r', x: number, y: number, z: number, follow = 1, q = w) => this.reach(s, at(x, y, z), q, follow);
    if (h === 'etirer') {
      // les bras montent par les côtés, puis redescendent
      const up = S(u, 0.02, 0.34) * (1 - S(u, 0.68, 0.98)), a = -1.25 + up * 2.45;
      this.bend('spine_01', 1, 0, 0, -0.05 * up); this.bend('spine_03', 1, 0, 0, -0.1 * up); this.bend('head', 1, 0, 0, -0.12 * up);
      for (const [s, d] of [['l', 1], ['r', -1]] as const) { this.bend(`clavicle_${s}`, 0, 0, 1, d * 0.28 * up); const p = this.spot(`upperarm_${s}`); this.reach(s, p.add(this.dir(d * Math.cos(a) * 0.3 * H, Math.sin(a) * 0.3 * H, 0.03 * H)), w, 1); }
    } else if (h === 'frotter') {
      const r = Math.sin(u * 46) * 0.014;
      hand('l', 0.022, 0.655 + r, 0.2 + r, 1); hand('r', -0.022, 0.655 - r, 0.2 - r, 1); this.bend('head', 1, 0, 0, 0.12 * w);
    } else if (h === 'admirer') {
      hand('l', 0.026, 0.7, 0.165); hand('r', -0.026, 0.69, 0.175); this.bend('head', 0, 0, 1, 0.1 * w);
    } else if (h === 'cheveux') {
      const r = Math.sin(u * 20) * 0.012; this.bend('head', 0, 0, 1, 0.13 * w); const p = this.spot('head').add(this.dir(-0.15, -0.01 + r, 0.05 + r));
      this.reach('r', p, w, 1);
    } else if (h === 'bailler') {
      const o = S(u, 0.12, 0.42) * (1 - S(u, 0.66, 0.92)); this.bend('spine_03', 1, 0, 0, -0.07 * o); this.bend('head', 1, 0, 0, -0.2 * o);
      this.reach('r', this.spot('head').add(this.dir(-0.045, -0.095, 0.15)), w, 1);
    } else if (h === 'frisson') {
      const f = Math.sin(t * 13) * 0.012 * w; this.bend('spine_01', 1, 0, 0, 0.09 * w); this.bend('spine_03', 0, 1, 0, f); this.bend('head', 1, 0, 0, 0.1 * w); this.bend('head', 0, 1, 0, -f * 1.6);
      for (const [s, d] of [['l', 1], ['r', -1]] as const) this.bend(`clavicle_${s}`, 0, 0, 1, d * 0.12 * w);
      hand('l', -0.07, 0.7, 0.15 + f * 0.3); hand('r', 0.075, 0.665, 0.172 - f * 0.3);
    } else if (h === 'chauffer') {
      const r = Math.sin(u * 16) * 0.01; this.bend('spine_01', 1, 0, 0, 0.05 * w);
      hand('l', 0.085, 0.6 + r, 0.255); hand('r', -0.085, 0.6 - r, 0.255);
      for (const s of ['l', 'r']) this.bend(`hand_${s}`, 1, 0, 0, -0.75 * w);
    } else if (h === 'neige') {
      hand('l', 0.12, 0.64, 0.24); this.bend('spine_03', 1, 0, 0, -0.06 * w);
    }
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
  /** Amène une main à un point du monde : épaule et coude pivotent. La main garde son orientation, ou suit l'avant-bras (follow = 1). */
  reach(side: 'l' | 'r', to: THREE.Vector3, weight: number, follow = 0, elbow = 0) {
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
    // coude écarté : le bras tourne autour de la ligne épaule-main
    if (elbow) turn(up, new THREE.Quaternion().setFromAxisAngle(P(hand).sub(a).normalize(), elbow));
    const p = Q(hand.parent!), loose = hand.quaternion.clone();
    hand.quaternion.copy(p.invert().multiply(palm)); if (follow) hand.quaternion.slerp(loose, follow);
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
