/** Feux d'artifice derrière la baie : mouvement calculé par la carte graphique. */
import * as THREE from 'three';

const MAX = 9;
const COLORS = [[1, 0.62, 0.2], [1, 0.22, 0.2], [0.35, 0.95, 0.5], [0.4, 0.6, 1], [1, 0.85, 0.6], [0.95, 0.4, 0.8]];
const RISE = 1.15;
export class Fireworks {
  points: THREE.Points;
  active = false;
  /** appelé à chaque explosion (x de -1 à 1) */
  onBurst: (pan: number) => void = () => {};
  private next = 0;
  private cursor = 0;
  private bursts = Array.from({ length: MAX }, () => ({ t: 99, popped: true, pos: new THREE.Vector3(), color: new THREE.Color(), kind: 0 }));
  private u: { uAge: { value: number[] }; uPos: { value: THREE.Vector3[] }; uCol: { value: THREE.Color[] }; uKind: { value: number[] }; uPx: { value: number } };

  constructor(per: number, flash: { value: THREE.Color }) {
    this.flash = flash;
    const n = per * MAX, dir = new Float32Array(n * 4), b = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * ((i % per) + 0.5)) / per, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      dir.set([Math.cos(a) * r, y, Math.sin(a) * r, 0.82 + Math.random() * 0.24], i * 4);
      b.set([Math.floor(i / per), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('dir', new THREE.BufferAttribute(dir, 4));
    g.setAttribute('b', new THREE.BufferAttribute(b, 2));
    this.u = { uAge: { value: this.bursts.map(() => 99) }, uPos: { value: this.bursts.map((k) => k.pos) }, uCol: { value: this.bursts.map((k) => k.color) }, uKind: { value: this.bursts.map(() => 0) }, uPx: { value: 800 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 dir; attribute vec2 b; uniform float uAge[${MAX}], uKind[${MAX}], uPx; uniform vec3 uPos[${MAX}], uCol[${MAX}]; varying vec3 vC;
        void main() { int i = int( b.x + .5 ); float t = uAge[i]; vec3 p; float a, s = .3;
          if ( t < ${RISE} ) { float k = t / ${RISE}, lag = b.y * .28; float q = clamp( k - lag * k, 0., 1. ); p = vec3( uPos[i].x + sin( q * 5. ) * .15, mix( -1., uPos[i].y, 1. - ( 1. - q ) * ( 1. - q ) ), uPos[i].z ); a = b.y < .3 ? ( 1. - b.y * 3.3 ) : 0.; vC = vec3( 1.6, .9, .4 ) * a; s = .2; }
          else { float e = t - ${RISE}; float sp = ( 6.4 + 2. * uKind[i] ) * dir.w; vec3 d = dir.xyz; if ( uKind[i] > 1.5 ) d = normalize( vec3( dir.x, dir.y * .18, dir.z ) );
            p = uPos[i] + d * sp * ( 1. - exp( -e * 1.7 ) ) / 1.7 - vec3( 0., .75 * e * e, 0. );
            a = exp( -e * 1.35 ) * smoothstep( 3.6, 2.4, e ) * ( e > .9 ? .55 + .45 * sin( e * 34. + b.y * 60. ) : 1. );
            vC = mix( uCol[i], vec3( 1., .92, .8 ), exp( -e * 5. ) ) * a * 4.; }
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = dot( vC, vec3( 1. ) ) < .02 ? 0. : clamp( uPx * s / -v.z, 2., 26. ); }`,
      fragmentShader: `varying vec3 vC; void main() { float d = length( gl_PointCoord - .5 ) * 2.; gl_FragColor = vec4( vC * ( exp( -d * d * 5. ) * 1.3 ), 1. ); }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = -5;
    this.points.onBeforeRender = (r) => { this.u.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
  }
  private flash: { value: THREE.Color };
  update(dt: number) {
    if (this.active) {
      this.next -= dt;
      if (this.next <= 0) {
        this.next = 0.28 + Math.random() * 0.75;
        const i = this.cursor = (this.cursor + 1) % MAX, b = this.bursts[i];
        b.t = 0; b.popped = false; b.kind = [0, 0, 0.6, 2][Math.floor(Math.random() * 4)];
        b.pos.set((Math.random() - 0.5) * 19, 5 + Math.random() * 4.5, -19 - Math.random() * 13);
        b.color.setRGB(...(COLORS[Math.floor(Math.random() * COLORS.length)] as [number, number, number]));
      }
    }
    let alive = false;
    this.flash.value.setRGB(0, 0, 0);
    this.bursts.forEach((b, i) => {
      b.t += dt;
      if (b.t < 5) alive = true;
      if (!b.popped && b.t >= RISE) { b.popped = true; this.onBurst(b.pos.x / 11); }
      if (b.t >= RISE) { const k = Math.exp(-(b.t - RISE) * 2.6) * 0.62; this.flash.value.r += b.color.r * k; this.flash.value.g += b.color.g * k; this.flash.value.b += b.color.b * k; }
      this.u.uAge.value[i] = b.t; this.u.uKind.value[i] = b.kind;
    });
    this.points.visible = alive;
  }
}
