/** Petit train : roule autour du sapin, s'arrête si on se met sur la voie. */
import * as THREE from 'three';
import { STATION, TRAIN } from '../world/layout.ts';
import { makeProbe, probeAt, probeMat, shared } from '../world/shading.ts';
import { Kit } from './kit.ts';

const GAPS = [0, 0.27, 0.51, 0.77]; // distance de chaque véhicule à la locomotive
export const CAR_RADIUS = 0.13;
const cyl = (r: number, l: number, s = 14) => new THREE.CylinderGeometry(r, r, l, s);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

export class Train {
  group = new THREE.Group();
  running = true;
  /** vitesse en m/s */
  speed = 0;
  blocked = false;
  private angle = 0.4;
  private roll = 0;
  private cars: THREE.Mesh[] = [];
  private wheels: THREE.InstancedMesh;
  private wheelAt: [number, number, number, number][] = [];
  private smoke: THREE.Points;
  private uSpeed = { value: 0 };
  private probe = makeProbe();
  /** gros bouton du poste : enfoncé et éclairé quand le train roule */
  private button: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

  constructor() {
    probeAt({ x: TRAIN.x + 1, y: 0.2, z: TRAIN.z + 1 }, this.probe);
    const G = 0x1f5a41, B = 0x17181b, O = 0xd9a441, R = 0x9c1c24, C = 0xeadfc6;
    // avant = +X
    const loco = new Kit().add(box(0.24, 0.018, 0.078), B, 0, 0.062, 0).add(cyl(0.036, 0.135).rotateZ(Math.PI / 2), G, 0.035, 0.11, 0)
      .add(cyl(0.037, 0.02).rotateZ(Math.PI / 2), B, 0.108, 0.11, 0).add(cyl(0.02, 0.006).rotateZ(Math.PI / 2), O, 0.121, 0.11, 0);
    for (const x of [-0.01, 0.035, 0.08]) loco.add(cyl(0.0372, 0.005, 18).rotateZ(Math.PI / 2), O, x, 0.11, 0);
    loco.add(new THREE.CylinderGeometry(0.017, 0.011, 0.045, 12), B, 0.085, 0.163, 0).add(cyl(0.018, 0.006), O, 0.085, 0.187, 0)
      .add(new THREE.SphereGeometry(0.018, 12, 8), O, 0.03, 0.147, 0).add(box(0.07, 0.085, 0.082), G, -0.07, 0.113, 0)
      .add(box(0.034, 0.036, 0.0835), B, -0.066, 0.13, 0).add(box(0.09, 0.009, 0.098), R, -0.07, 0.16, 0)
      .add(box(0.012, 0.028, 0.08), R, 0.124, 0.054, 0).add(cyl(0.01, 0.012).rotateZ(Math.PI / 2), 0xfff0c8, 0.122, 0.154, 0);
    const tender = new Kit().add(box(0.17, 0.016, 0.076), B, 0, 0.06, 0).add(box(0.16, 0.05, 0.078), G, 0, 0.092, 0).add(box(0.162, 0.006, 0.08), O, 0, 0.112, 0);
    for (let i = 0; i < 12; i++) tender.add(new THREE.IcosahedronGeometry(0.014, 0), 0x0d0d0e, -0.062 + (i % 6) * 0.025, 0.118 + (i % 3) * 0.004, i < 6 ? -0.017 : 0.017);
    const flat = new Kit().add(box(0.2, 0.016, 0.08), B, 0, 0.06, 0).add(box(0.2, 0.034, 0.005), R, 0, 0.085, 0.039).add(box(0.2, 0.034, 0.005), R, 0, 0.085, -0.039)
      .add(box(0.005, 0.034, 0.08), R, 0.098, 0.085, 0).add(box(0.005, 0.034, 0.08), R, -0.098, 0.085, 0);
    ([[0.052, 0.05, C, R], [-0.01, 0.062, 0x24407a, O], [-0.066, 0.044, G, C]] as const).forEach(([x, s, c, t]) =>
      flat.add(box(s, s, s), c, x, 0.069 + s / 2, 0).add(box(s * 1.03, s * 1.03, 0.008), t, x, 0.07 + s / 2, 0).add(box(0.008, s * 1.03, s * 1.03), t, x, 0.07 + s / 2, 0));
    const coach = new Kit().add(box(0.23, 0.016, 0.08), B, 0, 0.06, 0).add(box(0.22, 0.078, 0.078), R, 0, 0.107, 0).add(box(0.24, 0.01, 0.09), B, 0, 0.151, 0).add(box(0.222, 0.006, 0.0795), O, 0, 0.082, 0);
    for (let i = 0; i < 5; i++) coach.add(box(0.028, 0.03, 0.0805), 0xffcf86, -0.08 + i * 0.04, 0.12, 0);
    const mat = probeMat({ vertexColors: true, roughness: 0.32, metalness: 0.15, envMapIntensity: 1.2 }, this.probe);
    for (const k of [loco, tender, flat, coach]) {
      const m = new THREE.Mesh(k.done(), mat);
      m.castShadow = m.receiveShadow = true;
      this.cars.push(m);
      this.group.add(m);
    }
    ([[0, 0.085, 0.017], [0, 0.03, 0.026], [0, -0.035, 0.026], [0, -0.088, 0.026], [1, 0.05, 0.019], [1, -0.05, 0.019], [2, 0.062, 0.019], [2, -0.062, 0.019], [3, 0.075, 0.019], [3, -0.075, 0.019]] as const)
      .forEach(([c, x, r]) => { for (const z of [-0.043, 0.043]) this.wheelAt.push([c, x, z, r]); });
    const wheel = new Kit().add(cyl(1, 0.3, 16).rotateX(Math.PI / 2), 0x9c1c24).add(cyl(0.3, 0.42, 8).rotateX(Math.PI / 2), O).add(box(1.7, 0.2, 0.36), O).add(box(0.2, 1.7, 0.36), O).done();
    this.wheels = new THREE.InstancedMesh(wheel, mat, this.wheelAt.length);
    this.wheels.frustumCulled = false;
    this.group.add(this.wheels);
    const ring = new THREE.Mesh(new Kit().add(cyl(0.05, 0.016, 28), O, 0, 0.008, 0).add(cyl(0.04, 0.004, 28), B, 0, 0.017, 0).done(), mat);
    ring.position.set(STATION.x, STATION.h, STATION.z);
    this.button = new THREE.Mesh(new THREE.SphereGeometry(0.036, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), probeMat({ color: 0xb3161f, emissive: 0xff2a18, emissiveIntensity: 0, roughness: 0.25 }, this.probe));
    this.button.position.copy(ring.position);
    this.group.add(ring, this.button);
    // fumée
    const n = 14, id = new Float32Array(n);
    id.forEach((_, i) => { id[i] = i / n; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('id', new THREE.BufferAttribute(id, 1));
    this.smoke = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uSpeed: this.uSpeed, uPx: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float id; uniform float uTime, uSpeed, uPx; varying float vA; void main() { float t = fract( uTime * .8 + id ); vA = ( 1. - t ) * uSpeed * .22 * smoothstep( 0., .1, t );
        vec4 v = modelViewMatrix * vec4( .085 - t * .3 * uSpeed, .19 + t * .2, sin( id * 40. ) * .02 * t, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = uPx * ( .03 + t * .09 ) / -v.z; }`,
      fragmentShader: `varying float vA; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vec3( .8, .74, .68 ), vA * smoothstep( .5, .05, d ) ); }`,
    }));
    this.smoke.frustumCulled = false;
    this.smoke.onBeforeRender = (r) => { (this.smoke.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
    this.cars[0].add(this.smoke);
  }
  /** Position (x, z) et cap de chaque véhicule. */
  positions() {
    return GAPS.map((g) => { const a = this.angle - g / TRAIN.r; return { x: TRAIN.x + Math.cos(a) * TRAIN.r, z: TRAIN.z + Math.sin(a) * TRAIN.r, a }; });
  }
  update(dt: number, player: { x: number; z: number }) {
    // on freine si le joueur est sur la voie, devant ou contre un wagon
    const off = Math.abs(Math.hypot(player.x - TRAIN.x, player.z - TRAIN.z) - TRAIN.r);
    let ahead = Math.atan2(player.z - TRAIN.z, player.x - TRAIN.x) - this.angle;
    ahead = ((ahead % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const dist = ahead * TRAIN.r;
    this.blocked = off < 0.48 && (dist < 0.95 || dist > Math.PI * 2 * TRAIN.r - 1.25);
    const want = this.running && !this.blocked ? 0.62 : 0;
    this.speed += Math.max(-dt * 1.6, Math.min(dt * 0.45, want - this.speed));
    this.angle = (this.angle + (this.speed * dt) / TRAIN.r) % (Math.PI * 2);
    this.roll -= (this.speed * dt) / 0.022;
    this.uSpeed.value = this.speed / 0.62;
    const k = 1 - Math.exp(-dt * 14), on = this.running ? 1 : 0;
    this.button.position.y += (STATION.h + (on ? 0.012 : 0.02) - this.button.position.y) * k;
    this.button.material.emissiveIntensity += (on * 0.55 - this.button.material.emissiveIntensity) * k;
    this.positions().forEach((p, i) => {
      this.cars[i].position.set(p.x, 0.012, p.z);
      this.cars[i].rotation.y = -p.a - Math.PI / 2;
    });
    const m = new THREE.Matrix4(), l = new THREE.Matrix4();
    this.wheelAt.forEach(([c, x, z, r], i) => {
      this.cars[c].updateMatrix();
      l.makeRotationZ(this.roll * (0.022 / r)).scale(new THREE.Vector3(r, r, 0.02)).setPosition(x, r + 0.024, z);
      this.wheels.setMatrixAt(i, m.multiplyMatrices(this.cars[c].matrix, l));
    });
    this.wheels.instanceMatrix.needsUpdate = true;
  }
}
