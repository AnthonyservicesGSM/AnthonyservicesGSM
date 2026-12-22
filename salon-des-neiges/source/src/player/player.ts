/** Personnage : modèle animé, remplaçable en partie 2 (même interface Avatar). */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cardGeometry, cardMaterial } from '../tree/tree.ts';
import { makeProbe, probeAt, probeMat } from '../world/shading.ts';

export type Pose = 'idle' | 'walk' | 'run' | 'sit';
/** Contrat à respecter pour brancher un autre personnage plus tard. */
export interface Avatar {
  readonly root: THREE.Object3D;
  /** vitesse en m/s, sert à caler les pas */
  setPose(pose: Pose, speed: number): void;
  sitDown(): number;
  standUp(): number;
  carry(color: THREE.Color | null): void;
  update(dt: number): void;
  onStep: () => void;
}
const ARMS = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
const NATIVE = { walk: 1.25, run: 2.9 };
const SCALE = 0.9;

export class Player implements Avatar {
  root = new THREE.Group();
  onStep = () => {};
  heading = Math.PI;
  private mixer: THREE.AnimationMixer;
  private legs: Record<string, THREE.AnimationAction> = {};
  private arms: Record<string, THREE.AnimationAction> = {};
  private once: THREE.AnimationAction;
  private pose: Pose = 'idle';
  private carrying = false;
  private card: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private phase = 0;
  private probe = makeProbe();

  constructor(gltf: GLTF, knit: THREE.Texture, wool: THREE.Texture) {
    const model = gltf.scene;
    model.scale.setScalar(SCALE);
    this.root.rotation.y = this.heading;
    this.root.add(model);
    knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
    const plain = probeMat({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.7 }, this.probe);
    const sweater = probeMat({ vertexColors: true, map: knit, normalMap: wool, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.95, envMapIntensity: 0.4 }, this.probe);
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.material = (m.material as THREE.Material).name === 'knit' ? sweater : plain;
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
    });
    this.mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => { const c = gltf.animations.find((a) => a.name === n); if (!c) throw new Error(`Animation absente : ${n}`); return c; };
    const part = (n: string, arms: boolean) => { const c = clip(n); return this.mixer.clipAction(new THREE.AnimationClip(`${n}-${arms ? 'bras' : 'corps'}`, c.duration, c.tracks.filter((t) => ARMS.test(t.name) === arms))); };
    for (const n of ['idle', 'walk', 'run', 'sit']) {
      this.legs[n] = part(n, false); this.arms[n] = part(n, true);
      for (const a of [this.legs[n], this.arms[n]]) a.play().setEffectiveWeight(n === 'idle' ? 1 : 0);
    }
    this.arms.carry = part('carry', true).play().setEffectiveWeight(0);
    this.once = this.mixer.clipAction(clip('sitdown'));
    this.once.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true;
    this.card = new THREE.Mesh(cardGeometry(), cardMaterial(this.probe));
    this.card.visible = false;
    this.card.position.set(0, 1.18, 0.36);
    this.card.rotation.x = -0.5;
    this.root.add(this.card);
    this.mixer.update(0);
  }
  private clock = 0;
  private transit = 0;
  setPose(pose: Pose, speed: number) {
    this.pose = pose;
    this.legs.walk.timeScale = this.arms.walk.timeScale = Math.max(0.5, speed / NATIVE.walk);
    this.legs.run.timeScale = this.arms.run.timeScale = Math.max(0.6, speed / NATIVE.run);
  }
  sitDown() { return this.play(1.35, 1); }
  standUp() { return this.play(1.6, -1); }
  /** joue la transition assis/debout ; renvoie sa durée */
  private play(rate: number, dir: 1 | -1) {
    const a = this.once, d = a.getClip().duration;
    a.reset().play();
    a.time = dir > 0 ? 0 : d;
    a.timeScale = rate * dir;
    a.setEffectiveWeight(1);
    this.transit = d / rate;
    return this.transit;
  }
  carry(color: THREE.Color | null) {
    this.carrying = color !== null;
    this.card.visible = this.carrying;
    if (color) this.card.material.color.copy(color);
  }
  update(dt: number) {
    this.clock += dt;
    this.transit = Math.max(0, this.transit - dt);
    const k = 1 - Math.exp(-dt * 11), moving = this.transit > 0.18;
    const ease = (a: THREE.AnimationAction, w: number) => { const v = a.getEffectiveWeight(); a.setEffectiveWeight(Math.abs(w - v) < 0.003 ? w : v + (w - v) * k); };
    ease(this.once, moving ? 1 : 0);
    for (const n of ['idle', 'walk', 'run', 'sit']) {
      const on = !moving && this.pose === n ? 1 : 0;
      ease(this.legs[n], on);
      ease(this.arms[n], this.carrying ? 0 : on);
    }
    ease(this.arms.carry, this.carrying && !moving ? 1 : 0);
    this.arms.carry.timeScale = this.pose === 'idle' ? 0.05 : this.legs[this.pose === 'run' ? 'run' : 'walk'].timeScale * 1.2;
    this.mixer.update(dt);
    if (this.pose === 'walk' || this.pose === 'run') {
      const a = this.legs[this.pose], p = Math.floor((a.time / a.getClip().duration) * 2);
      if (p !== this.phase) { this.phase = p; this.onStep(); }
    }
    this.card.position.y = 1.16 + Math.sin(this.clock * (this.pose === 'idle' ? 1.6 : 7)) * (this.pose === 'idle' ? 0.003 : 0.012);
    probeAt({ x: this.root.position.x, y: 1.1, z: this.root.position.z }, this.probe);
  }
  /** Oriente en douceur vers un cap (radians). */
  turn(to: number, dt: number, speed = 11) {
    let d = (to - this.heading) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    this.heading += d * (1 - Math.exp(-dt * speed));
    this.root.rotation.y = this.heading;
  }
}
