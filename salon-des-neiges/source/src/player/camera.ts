/** Caméra troisième personne : jamais dans un mur, transitions de 0,6 s. */
import * as THREE from 'three';
import type { Physics } from '../core/physics.ts';

const DIST = 3.8, HEIGHT = 1.8, FOCUS = 1.42, BLEND = 0.6;
export type Shot = { pos: [number, number, number]; look: [number, number, number]; drift?: [number, number, number] };
export class FollowCamera {
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90);
  /** cap du regard (0 = nord, -Z) */
  yaw = 0;
  pitch = Math.asin((HEIGHT - FOCUS) / DIST);
  /** distance réelle au personnage */
  dist = DIST;
  private goalYaw: number | null = null;
  private shot: Shot | null = null;
  private shotT = 0;
  private t = 1;
  private fromP = new THREE.Vector3();
  private fromQ = new THREE.Quaternion();
  private aim = new THREE.Object3D();
  private focus = new THREE.Vector3();
  private started = false;

  private shift = { x: 0, y: 0 };
  private goal = { x: 0, y: 0 };
  /** grand-angle doux */
  wide = true;
  /** vue plus haute et de côté, pour voir la boule de neige poussée */
  over = false;
  private above = 0;
  /** décale l'image (en pixels) pour laisser la place à un panneau */
  pan(to: { x: number; y: number } | null) { this.goal = to ?? { x: 0, y: 0 }; }
  resize(w: number, h: number) {
    const a = w / h;
    this.camera.aspect = a;
    // en portrait on ouvre l'angle pour garder la pièce lisible
    const open = this.wide ? 13 : 0;
    this.camera.fov = open + (a >= 1.3 ? 50 : THREE.MathUtils.lerp(68, 50, Math.max(0, (a - 0.46) / 0.84)));
    this.camera.updateProjectionMatrix();
  }
  rotate(dx: number, dy: number) {
    if (this.shot) return;
    this.goalYaw = null;
    this.yaw -= dx;
    this.pitch = Math.min(1.05, Math.max(-0.42, this.pitch + dy));
  }
  /** tourne doucement vers un cap */
  face(yaw: number, pitch?: number) { this.goalYaw = yaw; if (pitch !== undefined) this.goalPitch = pitch; }
  private goalPitch: number | null = null;
  /** passe en plan fixe, ou revient derrière le joueur (null) */
  setShot(s: Shot | null) {
    if (s === this.shot) return;
    this.shot = s;
    this.shotT = 0;
    this.fromP.copy(this.camera.position); this.fromQ.copy(this.camera.quaternion);
    this.t = this.started ? 0 : 1;
  }
  get fixed() { return this.shot !== null; }
  get forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }

  update(dt: number, p: { x: number; y: number; z: number }, physics: Physics) {
    if (this.goalYaw !== null) {
      const d = Math.atan2(Math.sin(this.goalYaw - this.yaw), Math.cos(this.goalYaw - this.yaw));
      this.yaw += d * (1 - Math.exp(-dt * 7));
      if (Math.abs(d) < 0.004) this.goalYaw = null;
    }
    if (this.goalPitch !== null) {
      this.pitch += (this.goalPitch - this.pitch) * (1 - Math.exp(-dt * 7));
      if (Math.abs(this.goalPitch - this.pitch) < 0.004) this.goalPitch = null;
    }
    const target = new THREE.Vector3(p.x, p.y + FOCUS, p.z);
    if (!this.started) this.focus.copy(target);
    this.focus.lerp(target, 1 - Math.exp(-dt * 16));
    const back = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const free = physics.sight(this.focus, back, DIST);
    // un obstacle rapproche la caméra aussitôt ; elle recule ensuite sans à-coup
    this.dist = !this.started || free < this.dist ? free : this.dist + (free - this.dist) * (1 - Math.exp(-dt * 4));
    this.above += ((this.over ? 1 : 0) - this.above) * (1 - Math.exp(-dt * 3));
    const near = 1 - Math.min(1, this.dist / 1.9);
    // de près, on passe par-dessus l'épaule
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const shift = near > 0 ? Math.min(0.72 * near * Math.min(1, Math.max(0.3, this.camera.aspect * 0.7)), Math.max(0, physics.sight(this.focus, right, 0.8) - 0.05)) : 0;
    const lift = near * 0.42 + this.above * 0.95;
    this.aim.position.copy(this.focus).addScaledVector(back, this.dist).addScaledVector(right, shift + this.above * 0.95);
    this.aim.position.y += Math.max(0, physics.sight(this.aim.position, { x: 0, y: 1, z: 0 }, lift + 0.01) - 0.01);
    const look = this.focus.clone().addScaledVector(right, shift + this.above * 0.3).addScaledVector(back, -1.2 - near * 3);
    if (this.shot) {
      this.shotT += dt;
      const s = this.shot, dr = s.drift ?? [0, 0, 0], k = Math.min(this.shotT, 24);
      this.aim.position.set(s.pos[0] + dr[0] * k, s.pos[1] + dr[1] * k, s.pos[2] + dr[2] * k);
      look.fromArray(s.look);
    }
    // Object3D.lookAt oriente +Z vers la cible ; une caméra regarde vers -Z
    const m = new THREE.Matrix4().lookAt(this.aim.position, look, new THREE.Vector3(0, 1, 0));
    this.aim.quaternion.setFromRotationMatrix(m);
    this.t = Math.min(1, this.t + dt / BLEND);
    const e = this.t * this.t * (3 - 2 * this.t);
    this.camera.position.lerpVectors(this.fromP, this.aim.position, e);
    this.camera.quaternion.slerpQuaternions(this.fromQ, this.aim.quaternion, e);
    const s = this.shift, g = this.goal, k = 1 - Math.exp(-dt * 7);
    if (s.x !== g.x || s.y !== g.y) {
      s.x += (g.x - s.x) * k; s.y += (g.y - s.y) * k;
      if (Math.hypot(g.x - s.x, g.y - s.y) < 0.5) { s.x = g.x; s.y = g.y; }
      if (s.x || s.y) this.camera.setViewOffset(innerWidth, innerHeight, -s.x, -s.y, innerWidth, innerHeight); else this.camera.clearViewOffset();
    }
    this.started = true;
  }
}
