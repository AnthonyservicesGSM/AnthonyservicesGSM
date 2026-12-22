import * as THREE from 'three';
import { eclat, nuit } from './exterieur';
import { canaux } from './lumiere';

const NB = 12, BRINS = 120, TRAINE = 4, PAR = BRINS * TRAINE;
const TEINTES = ['#ffb84d', '#ff4d5e', '#6fb4ff', '#ffe9b0', '#59e0a0', '#d58cff', '#ff8a3c'];
/** Feux d'artifice derrière la baie : trajectoires calculées par la carte graphique, 1 ordre de dessin. */
export class Feux {
  readonly points: THREE.Points;
  private A = Array.from({ length: NB }, () => new THREE.Vector4(0, 0, 0, -99));
  private C = Array.from({ length: NB }, () => new THREE.Vector4());
  private u: Record<string, { value: unknown }>;
  private suivant = 0;
  private prochain = 0;
  private fin = 0;
  private explosions: { t: number; c: THREE.Color; d: number; son: boolean }[] = [];
  surExplosion: (distance: number) => void = () => {};
  constructor() {
    const n = NB * PAR, dir = new Float32Array(n * 3), b = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const j = (i % PAR) % BRINS, y = 1 - (2 * (j + 0.5)) / BRINS, q = Math.sqrt(1 - y * y), a = j * 2.39996;
      dir.set([Math.cos(a) * q, y, Math.sin(a) * q], i * 3);
      b.set([Math.floor(i / PAR), Math.abs(Math.sin(j * 127.1 + Math.floor(i / PAR) * 31.7) * 43758.5) % 1, Math.floor((i % PAR) / BRINS)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('b', new THREE.BufferAttribute(b, 3));
    this.u = { t: { value: 0 }, dpr: { value: 1 }, A: { value: this.A }, C: { value: this.C } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `attribute vec3 b; uniform float t, dpr; uniform vec4 A[${NB}]; uniform vec4 C[${NB}]; varying vec3 c;
        void main(){ int i = int( b.x + 0.5 ); vec4 a = A[ i ]; vec4 k = C[ i ]; float vrai = t - a.w; float age = vrai >= 0.0 ? max( 0.0, vrai - b.z * 0.055 ) : vrai; vec3 p = a.xyz; float o = 0.0; float s = 1.0;
          if ( age < 0.0 && age > -1.1 ) { float m = -age / 1.1; p.y = mix( a.y, -1.0, m * m ) - b.y * 1.2 * m; p.x += sin( b.y * 60.0 + t * 20.0 ) * 0.05; o = step( b.y, 0.22 ) * ( 1.0 - b.y * 4.0 ) * 0.9; c = vec3( 1.0, 0.75, 0.4 ) * o; s = 0.7; }
          else if ( age >= 0.0 && age < 2.8 ) { float v = k.w * ( 0.86 + 0.18 * b.y ); float f = ( 1.0 - exp( -2.4 * age ) ) / 2.4; p += position * v * f * 2.4; p.y -= 0.85 * age * age * 0.6;
            o = pow( 1.0 - age / 2.8, 1.6 ); o *= age > 1.3 ? 0.55 + 0.45 * sin( t * 34.0 + b.y * 90.0 ) : 1.0;
            c = mix( vec3( 1.0, 0.95, 0.85 ) * 2.0, k.rgb * 4.2, smoothstep( 0.0, 0.35, age ) ) * o; s = 1.0 - b.z * 0.2; o *= 1.0 - b.z * 0.2; c *= 1.0 - b.z * 0.22; }
          vec4 q = viewMatrix * vec4( p, 1.0 ); gl_Position = o > 0.0 ? projectionMatrix * q : vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = dpr * s * ( 230.0 + 160.0 * b.y ) / -q.z; }`,
      fragmentShader: 'varying vec3 c; void main(){ float d = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( c * ( smoothstep( 0.45, 0.1, d ) * 1.6 + pow( max( 0.0, 1.0 - d ), 2.0 ) * 0.5 ), 1.0 );\n\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 1;
  }
  regler(dpr: number): void {
    this.u.dpr.value = dpr;
  }
  lancer(t: number, duree: number): void {
    this.fin = t + duree;
    this.prochain = t;
    this.points.visible = true;
  }
  arreter(): void {
    this.fin = 0;
    this.points.visible = false;
    this.explosions = [];
    eclat.value.setRGB(0, 0, 0);
    canaux.ciel.couleur.setRGB(0.3, 0.45, 1);
    canaux.ciel.force = 1;
    nuit.value = 1;
  }
  maj(t: number): void {
    if (!this.points.visible) return;
    this.u.t.value = t;
    nuit.value += ((t < this.fin + 1.5 ? 0.42 : 1) - nuit.value) * 0.03;
    if (t < this.fin && t >= this.prochain) {
      const bouquet = this.fin - t < 4 || Math.random() < 0.25;
      for (let k = 0; k < (bouquet ? 3 : 1); k++) {
        const z = -15 - Math.random() * 11, D = 3.9 - z, c = new THREE.Color(TEINTES[Math.floor(Math.random() * TEINTES.length)]);
        // dans le cadre de la baie, au-dessus des sapins, vu depuis le salon
        const x = (Math.random() - 0.5) * D * 0.62, y = 1.9 + D * (0.09 + Math.random() * 0.12);
        this.A[this.suivant].set(x, y, z, t + 1.1 + k * 0.22);
        this.C[this.suivant].set(c.r, c.g, c.b, 3.4 + Math.random() * 1.9);
        this.explosions.push({ t: t + 1.1 + k * 0.22, c, d: -z, son: false });
        this.suivant = (this.suivant + 1) % NB;
      }
      this.prochain = t + (bouquet ? 1.1 : 0.55) + Math.random() * 0.4;
    }
    eclat.value.setRGB(0, 0, 0);
    for (const e of this.explosions) {
      const a = t - e.t;
      if (a < 0) continue;
      if (!e.son) {
        e.son = true;
        this.surExplosion(e.d);
      }
      eclat.value.add(e.c.clone().multiplyScalar(0.75 * Math.exp(-a * 2.6)));
    }
    this.explosions = this.explosions.filter((e) => t - e.t < 3);
    // le salon reçoit la couleur des explosions à travers la vitre
    const f = eclat.value;
    canaux.ciel.couleur.setRGB(0.3 + f.r * 2.6, 0.45 + f.g * 2.6, 1 + f.b * 2.6);
    if (t > this.fin + 4 && !this.explosions.length) this.arreter();
  }
}
