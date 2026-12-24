/** Le chat dans le salon : sa journée (brain), son corps (model), ses affaires (things). */
import * as THREE from 'three';
import type { Pieces } from '../core/pack.ts';
import { Brain } from './brain.ts';
import { CatModel } from './model.ts';
import { CatThings, floorAt } from './things.ts';
import { groundAt, isOut } from '../world/layout.ts';

export class Cat {
  readonly group = new THREE.Group();
  readonly brain = new Brain();
  readonly model: CatModel;
  readonly things = new CatThings();
  /** le joueur le caresse */
  petting = 0;
  private bump = 0;
  private purr = 0;
  onPurr: () => void = () => {};
  onLap: (eat: boolean) => void = () => {};
  private lap = 0;
  constructor(p: Pieces) { this.model = new CatModel(p); this.group.add(this.model.root, this.things.group); this.place(0); }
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
    if (this.petting > 0) { this.petting -= dt; m.happy = Math.max(m.happy, 0.3); if ((this.purr -= dt) <= 0) { this.purr = 1.05; this.onPurr(); } }
    if (b.pose === 'eat' && b.speed === 0 && (this.lap -= dt) <= 0) { this.lap = b.doing === 'eat' ? 0.34 : 0.26; this.onLap(b.doing === 'eat'); }
    if (b.food !== food || b.water !== water) this.things.fill(b.food, b.water);
    m.update(dt);
  }
  /** verse des croquettes ou de l'eau */
  pour(what: 'food' | 'water') { this.brain[what] = 1; this.things.fill(this.brain.food, this.brain.water); }
}
