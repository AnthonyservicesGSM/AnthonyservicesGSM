/** Joueur : place l'avatar choisi dans le salon, l'oriente et lui fait tenir les cartes. */
import * as THREE from 'three';
import { cardGeometry, cardMaterial } from '../tree/tree.ts';
import { makeProbe, probeAt } from '../world/shading.ts';
import type { Body, Gesture, Pose } from './avatar.ts';

export class Player {
  readonly root = new THREE.Group();
  onStep = () => {};
  heading = Math.PI;
  body: Body | null = null;
  private pose: Pose = 'idle';
  private speed = 0;
  private color: THREE.Color | null = null;
  private card: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private probe = makeProbe();
  private taken = 1;
  private clock = 0;
  private was = Math.PI;
  /** à l'ombre d'un sapin, 0 à 1 */
  shade = 0;

  constructor() {
    this.root.rotation.y = this.heading;
    this.card = new THREE.Mesh(cardGeometry(), cardMaterial(this.probe));
    this.card.visible = false;
    this.card.rotation.x = -0.5;
    this.root.add(this.card);
  }
  /** Prend l'apparence d'un avatar déjà habillé. */
  use(body: Body) {
    if (this.body === body) return;
    this.body?.root.removeFromParent();
    this.body = body;
    body.root.position.set(0, 0, 0); body.root.rotation.set(0, 0, 0);
    body.onStep = () => this.onStep();
    this.root.add(body.root);
    this.carry(this.color);
    this.setPose(this.pose, this.speed);
  }
  setPose(pose: Pose, speed: number) { this.pose = pose; this.speed = speed; this.body?.setPose(pose, speed); }
  sitDown() { return this.body?.seat(1.35, 1) ?? 1; }
  standUp() { return this.body?.seat(1.6, -1) ?? 1; }
  gesture(g: Gesture) { return this.body?.gesture(g) ?? 0; }
  carry(color: THREE.Color | null) {
    if (color && !this.color) this.taken = 0;
    this.color = color;
    this.card.visible = color !== null;
    if (color) this.card.material.color.copy(color);
    if (this.body) this.body.carrying = color !== null;
  }
  private item: THREE.Object3D | null = null;
  private lift = 0;
  /** tient un objet de la cuisine ; grip : hauteur où la main le saisit */
  hold(o: THREE.Object3D | null, grip = 0) {
    this.lift = grip;
    if (o === this.item) return;
    this.item = o;
    if (o) { this.root.add(o); o.rotation.set(0, Math.PI / 2, 0); }
    if (this.body) this.body.holding = o !== null;
  }
  update(dt: number) {
    const b = this.body;
    if (!b) return;
    this.clock += dt;
    probeAt({ x: this.root.position.x, y: 1.1, z: this.root.position.z }, this.probe, this.shade);
    b.probe.up.value.copy(this.probe.up.value); b.probe.down.value.copy(this.probe.down.value); b.probe.sun.value.copy(this.probe.sun.value);
    // on penche dans les virages, d'autant plus qu'on va vite
    let d = (this.heading - this.was) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.was = this.heading;
    const lean = this.pose === 'walk' || this.pose === 'run' ? THREE.MathUtils.clamp((d / Math.max(dt, 0.004)) * this.speed * 0.022, -0.2, 0.2) : 0;
    b.lean += (lean - b.lean) * (1 - Math.exp(-dt * 7));
    this.root.updateMatrixWorld();
    b.update(dt);
    if (this.item) {
      // l'objet suit la main, juste devant la paume, et penche quand on boit
      b.holding = true;
      const at = this.root.worldToLocal(b.spot('hand_l')), sip = b.acting === 'drink';
      this.item.position.set(at.x - (sip ? 0.03 : 0.015), at.y - this.lift + (sip ? 0.02 : -0.02), at.z + (sip ? 0.03 : 0.075));
      this.item.rotation.x += ((sip ? -0.5 : 0) - this.item.rotation.x) * Math.min(1, dt * 5);
    }
    // la carte suit la main qui la saisit, puis se tient à deux mains
    if (this.color) {
      this.taken = b.acting === 'pick' ? 0 : Math.min(1, this.taken + dt * 3);
      const still = this.pose === 'idle', at = b.held(new THREE.Vector3());
      at.y += 0.06 + Math.sin(this.clock * (still ? 1.6 : 7)) * (still ? 0.003 : 0.01);
      this.card.position.copy(this.root.worldToLocal(b.spot('hand_l').lerp(at, this.taken)));
    }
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
