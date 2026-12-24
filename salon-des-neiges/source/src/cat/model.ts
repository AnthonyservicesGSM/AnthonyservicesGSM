/** Le chat : modelé d'une seule peau, animé par poses ; ses pattes restent plantées au sol. */
import * as THREE from 'three';
import { at, BONES, I, PAWS, type P3 } from './bones.ts';
import type { Pieces } from '../core/pack.ts';
import { makeProbe, probeAt, probeMat } from '../world/shading.ts';
import { Kit } from '../tree/kit.ts';

export type CatPose = 'stand' | 'walk' | 'sit' | 'sleep' | 'groom' | 'eat' | 'litter' | 'stretch' | 'lie' | 'play';
const S = 1.22; // taille : un peu plus grand que nature, pour se voir de loin
/* ----------------------------------------------------------------- visage */
type Eyes = 'open' | 'closed' | 'happy';
function faceAtlas() {
  // rangée du haut : œil bleu ouvert, œil doré ouvert ; puis fermé, heureux ; bas : bouche fermée, ouverte
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const x = c.getContext('2d')!, INK = '#2a2350';
  const eye = (ox: number, top: string, mid: string, low: string, dir: number) => {
    x.save(); x.translate(ox + 64, 128);
    x.beginPath(); x.ellipse(0, 0, 47, 60, 0, 0, 7); x.fillStyle = INK; x.fill();
    const g = x.createLinearGradient(0, -50, 0, 54); g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
    x.beginPath(); x.ellipse(0, 4, 39, 50, 0, 0, 7); x.fillStyle = g; x.fill();
    x.beginPath(); x.ellipse(0, 2, 17, 32, 0, 0, 7); x.fillStyle = INK; x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-14, -23, 14, 17, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(15, 24, 7, 8, 0, 0, 7); x.fill();
    // trait de paupière et cils
    x.strokeStyle = INK; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.ellipse(0, 0, 49, 60, 0, Math.PI * 1.08, Math.PI * 1.92); x.stroke();
    x.beginPath(); x.moveTo(dir * 44, -28); x.lineTo(dir * 58, -40); x.stroke();
    x.restore();
  };
  eye(0, '#1b2f8f', '#2f7bff', '#9fe6ff', 1); eye(128, '#9a5200', '#ffb02e', '#fff0a0', -1);
  x.strokeStyle = INK; x.lineWidth = 11; x.lineCap = 'round';
  x.beginPath(); x.arc(256 + 64, 108, 44, 0.45, Math.PI - 0.45); x.stroke();
  x.beginPath(); x.arc(384 + 64, 166, 44, Math.PI + 0.45, -0.45); x.stroke();
  for (const [ox, open] of [[0, false], [256, true]] as const) {
    x.save(); x.translate(ox + 128, 256 + 128);
    if (open) { x.beginPath(); x.moveTo(-34, 8); x.quadraticCurveTo(0, 26, 34, 8); x.quadraticCurveTo(24, 82, 0, 84); x.quadraticCurveTo(-24, 82, -34, 8); x.fillStyle = '#8d2146'; x.fill(); x.beginPath(); x.ellipse(0, 66, 18, 13, 0, 0, 7); x.fillStyle = '#ff7fa8'; x.fill(); }
    x.strokeStyle = INK; x.lineWidth = 8;
    x.beginPath(); x.moveTo(-52, 0); x.quadraticCurveTo(-28, 30, 0, 4); x.quadraticCurveTo(28, 30, 52, 0); x.stroke();
    x.beginPath(); x.moveTo(0, -22); x.lineTo(0, 4); x.stroke();
    x.beginPath(); x.moveTo(-21, -42); x.quadraticCurveTo(0, -52, 21, -42); x.quadraticCurveTo(16, -20, 0, -18); x.quadraticCurveTo(-16, -20, -21, -42); x.fillStyle = '#ff6f9f'; x.fill();
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** cadre une pastille sur une case de l'atlas */
const cell = (g: THREE.BufferGeometry, u: number, v: number, w: number, h: number) => {
  const a = g.attributes.uv as THREE.BufferAttribute, base = (g.userData.uv ??= Float32Array.from({ length: a.count * 2 }, (_, i) => (i & 1 ? a.getY(i >> 1) : a.getX(i >> 1)))) as Float32Array;
  for (let i = 0; i < a.count; i++) a.setXY(i, u + base[i * 2] * w, 1 - v - h + base[i * 2 + 1] * h);
  a.needsUpdate = true;
};

/* ------------------------------------------------------------------ poses */
type Rig = {
  /** hauteur et avance du bassin, puis inclinaisons (positif : vers le bas) */
  y: number; z: number; hips: number; spine: number; chest: number; curl: number;
  /** tête, dans le repère du monde */
  head: number; yaw: number; roll: number; tuck: number;
  /** cible des pattes (avant, arrière) : avance, hauteur ; pli des pattes arrière (-1 : normal, 1 : assis) */
  fz: number; fy: number; bz: number; by: number; bend: number; spread: number;
  tail: number[]; wrap: number;
};
const BASE: Rig = { y: 0.19, z: 0, hips: 0, spine: 0, chest: 0, curl: 0, head: 0, yaw: 0, roll: 0, tuck: 0, fz: 0, fy: 0, bz: 0, by: 0, bend: -1, spread: 0, tail: [0.55, 0.35, 0.1, -0.25, -0.5], wrap: 0 };
const POSES: Record<CatPose, Rig> = {
  stand: BASE,
  walk: { ...BASE, tail: [0.95, 0.35, 0, -0.35, -0.55] },
  sit: { ...BASE, y: 0.09, z: 0.03, hips: -0.66, spine: -0.08, chest: 0.12, fz: -0.045, bz: 0.115, bend: 1, spread: 0.022, tail: [0.56, 0, 0, 0, 0], wrap: 0.5 },
  groom: { ...BASE, y: 0.09, z: 0.03, hips: -0.66, spine: -0.03, chest: 0.24, head: 0.55, yaw: 0.35, roll: 0.15, fz: -0.045, bz: 0.115, bend: 1, spread: 0.022, tail: [0.56, 0, 0, 0, 0], wrap: 0.5 },
  sleep: { ...BASE, y: 0.066, z: 0.04, hips: -0.04, spine: 0.02, chest: 0.06, curl: 0.95, head: 0.42, yaw: 0.35, roll: 0.5, tuck: 0.075, fz: -0.02, fy: 0.004, bz: 0.08, by: 0.004, bend: 1, spread: 0.01, tail: [-0.16, -0.05, 0, 0, 0], wrap: -0.85 },
  lie: { ...BASE, y: 0.07, z: 0.02, hips: -0.05, spine: -0.02, chest: 0.05, curl: 0.12, head: 0.12, yaw: 0.15, fz: 0.05, fy: 0.002, bz: 0.085, by: 0.002, bend: 1, spread: 0.012, tail: [-0.1, -0.05, 0, 0, 0], wrap: 0.6 },
  play: { ...BASE, y: 0.17, hips: 0.2, spine: 0.1, chest: 0.1, head: 0.5, fz: 0.02, tail: [1.05, 0.4, 0.2, 0, -0.3] },
  eat: { ...BASE, y: 0.165, hips: 0.2, spine: 0.16, chest: 0.42, head: 0.92, fz: 0.035, tail: [0.1, 0.15, 0.1, 0, -0.2] },
  litter: { ...BASE, y: 0.13, hips: -0.42, spine: 0.05, chest: 0.15, head: -0.05, fz: -0.02, bz: 0.03, bend: -0.4, spread: 0.012, tail: [1.2, 0.2, 0.1, 0, 0] },
  stretch: { ...BASE, y: 0.2, hips: 0.42, spine: 0.12, chest: -0.15, head: -0.25, fz: 0.115, tail: [1.0, 0.3, 0.2, 0.2, 0.1] },
};
const len = (a: P3, b: P3) => Math.hypot(a[1] - b[1], a[2] - b[2]), ang = (y: number, z: number) => Math.atan2(z, y);

export class CatModel {
  readonly root = new THREE.Group();
  readonly probe = makeProbe();
  private bones: THREE.Bone[] = [];
  private rig: Rig = { ...BASE, tail: [...BASE.tail] };
  private pose: CatPose = 'sit';
  private eyes: THREE.BufferGeometry[] = [];
  private mouth: THREE.BufferGeometry;
  private look: Eyes | '' = '';
  private open = false;
  private t = Math.random() * 9;
  private phase = 0;
  private blink = 2;
  private speed = 0;
  private bell!: THREE.Object3D;
  /** tête tournée vers un point : écarts de cap et de hauteur, en radians */
  gaze: { yaw: number; pitch: number } | null = null;
  private g = { yaw: 0, pitch: 0, k: 0 };
  /** parle : la bouche bouge */
  talking = 0;
  happy = 0;

  constructor(p: Pieces) {
    const mat = probeMat({ vertexColors: true, roughness: 0.9 }, this.probe);
    const mesh = new THREE.SkinnedMesh(p.skin, mat);
    BONES.forEach(([n, parent, c]) => {
      const b = new THREE.Bone(); b.name = n;
      const q = parent < 0 ? [0, 0, 0] : BONES[parent][2];
      b.position.set(c[0] - q[0], c[1] - q[1], c[2] - q[2]);
      if (parent < 0) mesh.add(b); else this.bones[parent].add(b);
      this.bones.push(b);
    });
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    // visage et accessoires, attachés aux os
    const head = this.bones[I.head], h0 = at('head'), atlas = faceAtlas();
    const face = probeMat({ map: atlas, transparent: true, depthWrite: false, roughness: 0.35 }, this.probe);
    const stick = (g: THREE.BufferGeometry, m: THREE.Material, bone: THREE.Object3D, o?: P3) => { if (o) g.translate(-o[0], -o[1], -o[2]); const q = new THREE.Mesh(g, m); q.renderOrder = 1; bone.add(q); return q; };
    this.eyes = [p.eyeL, p.eyeR];
    this.mouth = p.mouth;
    for (const g of [...this.eyes, this.mouth]) stick(g, face, head);
    const pink = probeMat({ color: 0xffa9c6, roughness: 0.9 }, this.probe);
    stick(p.earL, pink, this.bones[I.earL]); stick(p.earR, pink, this.bones[I.earR]);
    // moustaches
    const w = new Kit();
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) w.add(new THREE.CylinderGeometry(0.0006, 0.0011, 0.085, 4).rotateZ(-s * (Math.PI / 2 + k * 0.16)).translate(s * 0.042, 0, 0).rotateY(s * 0.35), 0xb9b4d8, s * 0.045, 0.284 - k * 0.008, 0.238);
    stick(w.done(), probeMat({ vertexColors: true }, this.probe), head, h0);
    // collier rouge et grelot doré
    const chest = this.bones[I.chest], c0 = at('chest'), collar = new Kit();
    collar.add(new THREE.TorusGeometry(0.063, 0.0095, 8, 36).rotateX(Math.PI / 2 + 0.55), 0xe23b3b, 0, 0.226, 0.133);
    stick(collar.done(), probeMat({ vertexColors: true, roughness: 0.5 }, this.probe), chest, c0).castShadow = true;
    const bell = new Kit().add(new THREE.SphereGeometry(0.0165, 16, 12), 0xffc94a, 0, -0.012, 0).add(new THREE.TorusGeometry(0.0168, 0.0022, 6, 18).rotateX(Math.PI / 2), 0xe0a21e, 0, -0.013, 0).add(new THREE.BoxGeometry(0.003, 0.012, 0.006), 0x2a2350, 0, -0.022, 0.0135);
    this.bell = new THREE.Mesh(bell.done(), probeMat({ vertexColors: true, roughness: 0.25 }, this.probe));
    this.bell.position.set(0, 0.186 - c0[1], 0.196 - c0[2]);
    chest.add(this.bell);
    // ombre douce sous le corps
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.56).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: 'varying vec2 v; void main() { gl_FragColor = vec4( .16, .14, .34, .34 * smoothstep( 1., .15, length( v ) ) ); }' }));
    sh.position.y = 0.004;
    this.root.add(mesh, sh);
    this.root.scale.setScalar(S);
    this.face('open');
    this.update(0.016);
  }
  private face(e: Eyes) {
    if (e === this.look) return;
    this.look = e;
    this.eyes.forEach((g, i) => cell(g, e === 'open' ? i * 0.25 : e === 'closed' ? 0.5 : 0.75, 0, 0.25, 0.5));
  }
  set(pose: CatPose, speed = 0) { this.pose = pose; this.speed = speed; }
  /** point au-dessus de la tête, dans le monde */
  top(out: THREE.Vector3) { return out.set(0, 0.24, 0.03).applyMatrix4(this.bones[I.head].matrixWorld); }

  update(dt: number) {
    const t = (this.t += dt), to = POSES[this.pose], r = this.rig, k = 1 - Math.exp(-dt * (this.pose === 'walk' ? 9 : 5));
    for (const q of Object.keys(to) as (keyof Rig)[]) if (q !== 'tail') (r[q] as number) += ((to[q] as number) - (r[q] as number)) * k;
    to.tail.forEach((v, i) => { r.tail[i] += (v - r.tail[i]) * k; });
    const B = this.bones, asleep = this.pose === 'sleep', breath = Math.sin(t * (asleep ? 1.7 : 2.6));
    // marche : chaque patte recule exactement à la vitesse du corps tant qu'elle touche le sol
    const v = this.speed / S, stride = 0.13 + Math.min(0.1, v * 0.075), DUTY = 0.62;
    this.phase = (this.phase + (dt * v * DUTY) / stride) % 1;
    const walking = this.pose === 'walk' ? 1 : 0;
    const paw = [0.25, 0.75, 0, 0.5].map((o, i) => {
      const f = (this.phase + o) % 1, front = i < 2;
      let z = 0, y = 0;
      if (walking) { if (f < DUTY) z = stride * (0.5 - f / DUTY); else { const u = (f - DUTY) / (1 - DUTY), e = u * u * (3 - 2 * u); z = stride * (e - 0.5); y = Math.sin(u * Math.PI) * 0.032; } }
      return { z: PAWS[i][2] + z + (front ? r.fz : r.bz), y: PAWS[i][1] + y + (front ? r.fy : r.by) };
    });
    const bob = walking * Math.sin(this.phase * Math.PI * 4) * 0.004;
    const eating = this.pose === 'eat' ? Math.sin(t * 7) : 0;
    if (this.pose === 'groom') { // lèche sa patte, puis la passe derrière l'oreille
      const u = (t * 0.32) % 1, wipe = u > 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) : 0;
      paw[0].y = 0.175 + Math.sin(t * 6.5) * 0.008 * (1 - wipe) + wipe * 0.06; paw[0].z = 0.16 + Math.sin(t * 6.5) * 0.008 - wipe * 0.02;
    }
    if (this.pose === 'play') { const u = Math.max(0, Math.sin(t * 6)); paw[Math.floor((t * 6) / (Math.PI * 4)) % 2].y += u * 0.07; paw[Math.floor((t * 6) / (Math.PI * 4)) % 2].z += u * 0.06; }
    if (this.pose === 'litter') { const u = (t * 0.45) % 3; if (u > 2) { paw[0].z += Math.sin(t * 13) * 0.03; paw[0].y += Math.max(0, Math.cos(t * 13)) * 0.025; } }
    // tronc
    B[0].position.set(0, r.y + bob + (asleep ? breath * 0.0012 : 0), BONES[0][2][2] + r.z);
    B[0].rotation.x = r.hips; B[1].rotation.set(r.spine, r.curl * 0.8, 0); B[2].rotation.set(r.chest, r.curl, 0);
    const br = 1 + breath * (asleep ? 0.022 : 0.009); B[1].scale.set(br, br, 1); B[2].scale.set(1 / br, 1 / br, 1);
    // tête : regarde un point, ou suit la pose
    const g = this.g, want = this.gaze && !asleep ? this.gaze : null, gk = 1 - Math.exp(-dt * 6);
    g.k += ((want ? 1 : 0) - g.k) * gk; if (want) { g.yaw += (want.yaw - g.yaw) * gk; g.pitch += (want.pitch - g.pitch) * gk; }
    const trunk = r.hips + r.spine + r.chest, idle = Math.sin(t * 0.43) * Math.sin(t * 0.21 + 1) * 0.35 * (asleep || walking ? 0 : 1);
    B[3].rotation.set((r.head + g.pitch * g.k + eating * 0.07) - trunk, (r.yaw + idle) * (1 - g.k) + g.yaw * g.k, r.roll + Math.sin(t * 0.7) * 0.04 * (1 - +asleep) + (this.happy > 0 ? Math.sin(t * 2.2) * 0.1 : 0), 'YXZ');
    B[3].position.set(0, at('head')[1] - at('chest')[1] - r.tuck, at('head')[2] - at('chest')[2]);
    for (const [i, s] of [[4, 1], [5, -1]]) { const tw = Math.max(0, Math.sin(t * 0.9 + i * 2.1) - 0.93) * 6; B[i].rotation.set(tw * 0.5 * Math.sin(t * 30), 0, -s * (0.06 + tw * 0.25 + (asleep ? 0.12 : 0))); }
    // pattes : deux segments, dans le plan du corps
    const sy = (p: number, y: number, z: number) => [y * Math.cos(p) - z * Math.sin(p), y * Math.sin(p) + z * Math.cos(p)];
    const hip = B[0].position, [cy1, cz1] = sy(r.hips, 0.01, 0.11), [cy2, cz2] = sy(r.hips + r.spine, 0, 0.11), chest = { y: hip.y + cy1 + cy2, z: hip.z + cz1 + cz2 };
    [6, 8, 10, 12].forEach((b, i) => {
      const front = i < 2, base = front ? chest : hip, pitch = front ? trunk : r.hips, p0 = BONES[front ? 2 : 0][2], u0 = BONES[b][2], e0 = BONES[b + 1][2], f0 = PAWS[i];
      const [oy, oz] = sy(pitch, u0[1] - p0[1], u0[2] - p0[2]), L1 = len(u0, e0), L2 = len(e0, f0), dy = paw[i].y - base.y - oy, dz = paw[i].z - base.z - oz;
      // une patte tendue s'étire un peu plutôt que de quitter le sol
      B[b].scale.y = Math.min(1.3, Math.max(1, Math.hypot(dy, dz) / (L1 + L2)));
      const d = Math.min(L1 + L2 - 0.0005, Math.max(Math.abs(L1 - L2) + 0.004, Math.hypot(dy, dz))), aim = ang(dy, dz);
      const inner = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), outer = Math.acos(Math.min(1, Math.max(-1, (L2 * L2 + d * d - L1 * L1) / (2 * L2 * d))));
      // vers le bas, un angle qui diminue recule le genou : coude et jarret pointent en arrière
      const side = front ? (this.pose === 'groom' && i === 0 ? 1 : 1) : -r.bend, a1 = aim + inner * side, a2 = aim - outer * side;
      const w1 = a1 - ang(e0[1] - u0[1], e0[2] - u0[2]), w2 = a2 - ang(f0[1] - e0[1], f0[2] - e0[2]);
      B[b].rotation.set(w1 - pitch, 0, front ? 0 : (i === 2 ? 1 : -1) * r.spread * 10 * 0.6); B[b + 1].rotation.x = w2 - w1;
    });
    // queue
    for (let i = 0; i < 5; i++) B[14 + i].rotation.set(r.tail[i] - (i === 0 && walking ? 0 : 0), r.wrap * (i === 0 ? 0.9 : 1) + Math.sin(t * (walking ? 3 : 1.3) - i * 0.7) * (asleep ? 0.01 : Math.abs(r.wrap) > 0.2 ? (i > 2 ? 0.16 : 0.01) : 0.11), 0);
    this.bell.rotation.x = -trunk * 0.6 + Math.sin(t * 9) * 0.12 * walking;
    // yeux et bouche
    this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3.5;
    this.happy = Math.max(0, this.happy - dt); this.talking = Math.max(0, this.talking - dt);
    this.face(asleep ? 'closed' : this.happy > 0 || this.pose === 'groom' || (this.pose === 'lie' && Math.sin(t * 0.35) > 0.1) ? 'happy' : this.blink < 0 ? 'closed' : 'open');
    const open = this.talking > 0 && Math.sin(t * 17) > -0.1;
    if (open !== this.open || !this.mouth.userData.uv) { this.open = open; cell(this.mouth, open ? 0.5 : 0, 0.5, 0.5, 0.5); }
    probeAt({ x: this.root.position.x, y: 0.3, z: this.root.position.z }, this.probe);
  }
}
