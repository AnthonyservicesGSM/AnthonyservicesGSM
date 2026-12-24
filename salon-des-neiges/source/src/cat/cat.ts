/** Le chat dans le salon : sa journée (brain), son corps (model), ses affaires (things). */
import * as THREE from 'three';
import { Kit } from '../tree/kit.ts';
import { makeProbe, probeAt, probeMat } from '../world/shading.ts';
import type { Pieces } from '../core/pack.ts';
import { Brain } from './brain.ts';
import { CatModel } from './model.ts';
import { CatThings, floorAt } from './things.ts';
import { groundAt, isOut } from '../world/layout.ts';

const BALL_R = 0.075;
/** une boule du sapin, rose à bande dorée */
function makeBall() {
  const k = new Kit(), probe = makeProbe(); probeAt({ x: 1.9, y: 0.2, z: 0.4 }, probe);
  k.add(new THREE.SphereGeometry(BALL_R, 22, 16), 0xff5fa2).add(new THREE.TorusGeometry(BALL_R * 0.985, 0.006, 6, 30).rotateX(Math.PI / 2), 0xffc94a).add(new THREE.CylinderGeometry(0.018, 0.02, 0.016, 12), 0xffc94a, 0, BALL_R + 0.004, 0);
  const m = new THREE.Mesh(k.done(), probeMat({ vertexColors: true, roughness: 0.25 }, probe)); m.castShadow = true; m.rotation.z = 0.7;
  return m;
}
export class Cat {
  readonly group = new THREE.Group();
  readonly brain = new Brain();
  readonly model: CatModel;
  readonly things = new CatThings();
  /** le joueur le caresse */
  petting = 0;
  private bump = 0;
  private time = 0;
  readonly ball = makeBall();
  private rollBall(dt: number) {
    const b = this.brain.ball, m = this.ball, v = Math.hypot(b.vx, b.vz);
    m.position.set(b.x, BALL_R, b.z);
    if (v > 0.02) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(b.vz / v, 0, -b.vx / v), (v * dt) / BALL_R));
  }
  private purr = 0;
  onPurr: () => void = () => {};
  onLap: (eat: boolean) => void = () => {};
  private lap = 0;
  constructor(p: Pieces) { this.model = new CatModel(p); this.group.add(this.model.root, this.things.group, this.ball); this.place(0); }
  private place(dt: number) {
    const b = this.brain, r = this.model.root, k = dt ? 1 - Math.exp(-dt * 12) : 1, x = b.x, z = b.z;
    this.bump += (floorAt(x, z) + (isOut(z) ? groundAt(x, z) : 0) - this.bump) * k;
    r.position.set(x, this.bump, z); r.rotation.y = b.heading;
  }
  update(dt: number, player: { x: number; z: number }) {
    const b = this.brain, m = this.model, food = b.food, water = b.water;
    b.update(dt, player);
    this.place(dt);
    m.set(this.petting > 0 && b.pose === 'groom' ? 'sit' : b.pose, b.speed);
    const d = Math.hypot(player.x - b.x, player.z - b.z), yaw = Math.atan2(player.x - b.x, player.z - b.z) - b.heading, y = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    // il suit le joueur des yeux quand il est proche et devant lui
    m.gaze = d < 2.8 && Math.abs(y) < 1.5 && (b.pose === 'sit' || b.pose === 'stand') ? { yaw: THREE.MathUtils.clamp(y, -0.95, 0.95), pitch: this.petting > 0 ? -0.05 : -THREE.MathUtils.clamp(Math.atan2(1.05, Math.max(0.6, d)) * 0.62, 0, 0.6) } : null;
    // devant la baie, il suit les flocons ; en jouant, il fixe la boule
    if (b.doing === 'watch' && d > 1.2) m.gaze = { yaw: Math.sin(this.time * 0.6) * 0.55, pitch: -0.25 + Math.sin(this.time * 0.9) * 0.16 };
    this.time += dt; this.rollBall(dt);
    if (this.petting > 0) { this.petting -= dt; m.happy = Math.max(m.happy, 0.3); if ((this.purr -= dt) <= 0) { this.purr = 1.05; this.onPurr(); } }
    if (b.pose === 'eat' && b.speed === 0 && (this.lap -= dt) <= 0) { this.lap = b.doing === 'eat' ? 0.34 : 0.26; this.onLap(b.doing === 'eat'); }
    if (b.food !== food || b.water !== water) this.things.fill(b.food, b.water);
    m.update(dt);
  }
  /** verse des croquettes ou de l'eau */
  pour(what: 'food' | 'water') { this.brain[what] = 1; this.things.fill(this.brain.food, this.brain.water); }
}
