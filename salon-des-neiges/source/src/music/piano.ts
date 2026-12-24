/** Les 88 touches du piano : elles s'enfoncent, s'allument, et des notes de couleur s'envolent. */
import * as THREE from 'three';
import { Kit } from '../tree/kit.ts';
import { PIANO } from '../world/layout.ts';
import { makeProbe, probeAt, probeMat } from '../world/shading.ts';
import { FIRST, isBlack, LAST } from './voice.ts';

export const NOTE_COLORS = [0xff5fa2, 0xff7a6b, 0xffa53d, 0xffc94a, 0xb8dc4a, 0x4fcf86, 0x2fc4c4, 0x3d9bff, 0x4a6bff, 0x7d5cff, 0xb45cff, 0xf05cd8];
const N = LAST - FIRST + 1, WHITE = 52, PITCH = PIANO.keys / WHITE, FLY = 26;
/** abscisse d'une touche : les graves du côté +X, à gauche quand on joue */
const whites: number[] = []; { let w = 0; for (let n = FIRST; n <= LAST; n++) { whites.push(isBlack(n) ? w : w + 0.5); if (!isBlack(n)) w++; } }
export const keyX = (n: number) => PIANO.x + PIANO.keys / 2 - whites[n - FIRST] * PITCH;
type Fly = { t: number; x: number; y: number; z: number; vx: number; spin: number; c: THREE.Color };

export class Piano {
  readonly group = new THREE.Group();
  private white: THREE.InstancedMesh; private black: THREE.InstancedMesh; private notes: THREE.InstancedMesh;
  private depth = new Float32Array(N); private want = new Uint8Array(N); private glow = new Float32Array(N);
  private flying: Fly[] = [];
  private next = 0;
  /** dernière touche jouée par chaque main */
  readonly hands = { l: 52, r: 67 };
  private at = { l: 52, r: 67 };
  constructor() {
    const probe = makeProbe(); probeAt({ x: PIANO.x, y: 1, z: 4.2 }, probe);
    // origine de chaque touche au fond du clavier : c'est là qu'elle bascule
    const w = new Kit().add(new THREE.BoxGeometry(PITCH - 0.0016, 0.022, PIANO.keyLen), 0xffffff, 0, -0.011, -PIANO.keyLen / 2).done(), b = new Kit().add(new THREE.BoxGeometry(PITCH * 0.56, 0.026, PIANO.keyLen * 0.63), 0x20222f, 0, -0.001, -PIANO.keyLen * 0.315).done();
    const mat = (rough: number) => probeMat({ vertexColors: true, roughness: rough }, probe);
    this.white = new THREE.InstancedMesh(w, mat(0.3), WHITE); this.black = new THREE.InstancedMesh(b, mat(0.4), N - WHITE);
    for (const m of [this.white, this.black]) { m.receiveShadow = true; m.frustumCulled = false; }
    const note = new Kit().add(new THREE.SphereGeometry(0.03, 14, 10).scale(1.25, 0.9, 0.7).rotateZ(0.35), 0xffffff, 0, 0, 0).add(new THREE.BoxGeometry(0.009, 0.13, 0.009), 0xffffff, 0.031, 0.068, 0).add(new THREE.BoxGeometry(0.05, 0.014, 0.009).rotateZ(-0.6), 0xffffff, 0.052, 0.118, 0).done();
    this.notes = new THREE.InstancedMesh(note, new THREE.MeshBasicMaterial({ toneMapped: false }), FLY);
    this.notes.frustumCulled = false; this.notes.count = 0;
    this.group.add(this.white, this.black, this.notes);
    for (let i = 0; i < N; i++) this.place(i);
  }
  down(n: number) {
    const i = n - FIRST; if (i < 0 || i >= N) return;
    this.want[i] = 1; this.glow[i] = 1;
    // la main la plus proche joue la note
    const h = Math.abs(n - this.hands.l) + (n > 60 ? 4 : -4) < Math.abs(n - this.hands.r) + (n > 60 ? -4 : 4) ? 'l' : 'r';
    this.hands[h] = n; if (this.hands.l > this.hands.r - 4) this.hands[h === 'l' ? 'r' : 'l'] = h === 'l' ? Math.min(LAST, n + 7) : Math.max(FIRST, n - 7);
    const c = new THREE.Color(NOTE_COLORS[n % 12]);
    this.flying[this.next] = { t: 0, x: keyX(n), y: PIANO.keyY + 0.08, z: 4.42, vx: (Math.random() - 0.5) * 0.25, spin: (Math.random() - 0.5) * 2, c }; this.next = (this.next + 1) % FLY;
  }
  up(n: number) { if (n >= FIRST && n <= LAST) this.want[n - FIRST] = 0; }
  /** où poser une main, dans le monde */
  hand(side: 'l' | 'r', out: THREE.Vector3) { const n = this.at[side], i = Math.round(n) - FIRST; return out.set(THREE.MathUtils.lerp(keyX(Math.floor(n)), keyX(Math.min(LAST, Math.floor(n) + 1)), n % 1), PIANO.keyY + 0.055 - this.depth[i] * 0.012, PIANO.keyZ - 0.045); }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private c = new THREE.Color();
  private place(i: number) {
    const n = i + FIRST, blk = isBlack(n), w = whites[i], k = blk ? i - Math.floor(w) : Math.floor(w), mesh = blk ? this.black : this.white;
    this.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -this.depth[i] * 0.075);
    mesh.setMatrixAt(k, this.m.compose(this.p.set(keyX(n), PIANO.keyY + (blk ? 0.004 : 0), PIANO.keyZ + PIANO.keyLen - 0.012), this.q, this.s));
    this.c.setHex(0xffffff); if (this.glow[i] > 0.01) this.c.lerp(new THREE.Color(NOTE_COLORS[n % 12]).multiplyScalar(blk ? 26 : 1.15), this.glow[i]);
    mesh.setColorAt(k, this.c); mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) {
    for (let i = 0; i < N; i++) {
      const d = this.depth[i], g = this.glow[i], to = this.want[i];
      if (d === to && (to ? g === 1 : g === 0)) continue;
      const v = d + (to - d) * (1 - Math.exp(-dt * (to ? 60 : 22))); this.depth[i] = Math.abs(v - to) < 0.01 ? to : v;
      this.glow[i] = to ? 1 : Math.max(0, g - dt * 2.4);
      this.place(i);
    }
    for (const h of ['l', 'r'] as const) this.at[h] += (this.hands[h] - this.at[h]) * (1 - Math.exp(-dt * 16));
    let n = 0;
    for (const f of this.flying) {
      if (!f || (f.t += dt) > 2.4) continue;
      const u = f.t / 2.4, k = Math.min(1, f.t * 6) * (1 - THREE.MathUtils.smoothstep(u, 0.7, 1));
      this.m.compose(this.p.set(f.x + f.vx * f.t + Math.sin(f.t * 3 + f.spin) * 0.05, f.y + f.t * 0.52, f.z - 0.05 - f.t * 0.12), this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI + Math.sin(f.t * 2 + f.spin) * 0.5), this.s.setScalar(Math.max(0.001, k)));
      this.s.setScalar(1); this.notes.setMatrixAt(n, this.m); this.notes.setColorAt(n++, f.c);
    }
    if (n || this.notes.count) { this.notes.count = n; this.notes.instanceMatrix.needsUpdate = true; if (this.notes.instanceColor) this.notes.instanceColor.needsUpdate = true; }
  }
}
