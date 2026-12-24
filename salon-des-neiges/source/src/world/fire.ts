/** Feu horizontal derrière sa vitre : flammes en aplats, étincelles, reflet. */
import * as THREE from 'three';
import { FIREPLACE, SALON } from './layout.ts';
import { shared } from './shading.ts';

const NOISE = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1. ), f.x ), f.y ); }`;
const H = FIREPLACE.hearth, LONG = H.z1 - H.z0, FACE = SALON.x0 + FIREPLACE.breast;

export class Fire {
  group = new THREE.Group();
  private power = { value: 1 };
  private boost = 0;
  /** allumé ou éteint */
  on = true;
  /** intensité lumineuse du foyer, 0.7 à 1.8 environ */
  level = 1;

  constructor() {
    const u = { uTime: shared.uTime, uPower: this.power };
    const vert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`;
    const plane = (w: number, h: number, x: number, y: number) => new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(x, y, FIREPLACE.z);
    // deux nappes de flammes, trois tons francs chacune
    const flame = (x: number, seed: number, k: number) => new THREE.Mesh(plane(LONG - 0.1, (H.y1 - H.y0) * 0.98, x, (H.y0 + H.y1) / 2), new THREE.ShaderMaterial({
      uniforms: { ...u, uSeed: { value: seed }, uK: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert,
      fragmentShader: `varying vec2 vUv; uniform float uTime, uPower, uSeed, uK; ${NOISE}
        void main() { float x = vUv.x * 9. + uSeed, y = vUv.y, t = uTime * 1.5;
          x += ( vn( vec2( x * .8, y * 2.2 - t ) ) - .5 ) * 1.1 * y;
          float tongue = pow( abs( sin( x * 1.7 + sin( t * .7 + x ) * .5 ) ), .8 ) * .5 + vn( vec2( x * 1.6, t * 1.1 ) ) * .55;
          float ends = smoothstep( 0., .1, vUv.x ) * smoothstep( 0., .1, 1. - vUv.x ) * smoothstep( 0., .6, uPower );
          float top = ( .16 + .62 * tongue ) * ends * uK * ( .72 + .28 * uPower ), f = 1. - y / max( .001, top );
          if ( f <= 0. ) discard;
          float w = fwidth( f ) * 1.5; vec3 c = mix( vec3( 1.5, .3, .1 ), vec3( 1.9, .72, .14 ), smoothstep( .3 - w, .3 + w, f ) ); c = mix( c, vec3( 2.3, 1.5, .55 ), smoothstep( .62 - w, .62 + w, f ) );
          gl_FragColor = vec4( c * ( .8 + .2 * uPower ), smoothstep( 0., w + .04, f ) ); }`,
    }));
    const n = 34, seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    eg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const embers = new THREE.Points(eg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u, uPx: { value: 800 } },
      vertexShader: `attribute vec4 seed; uniform float uTime, uPower, uPx; varying float vL;
        void main() { float t = fract( uTime * ( .25 + seed.x * .4 ) + seed.y ); vL = ( 1. - t ) * step( seed.w, .2 + uPower * .3 );
          vec3 p = vec3( ${(FACE - 0.22).toFixed(3)} + seed.z * .12, ${(H.y0 + 0.05).toFixed(3)} + t * ${(H.y1 - H.y0 - 0.08).toFixed(3)}, ${(H.z0 + 0.1).toFixed(3)} + fract( seed.w * 7.3 + seed.x ) * ${(LONG - 0.2).toFixed(3)} ); p.z += sin( t * 9. + seed.y * 30. ) * .03;
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = max( 1.5, uPx * .008 / -v.z ); }`,
      fragmentShader: `varying float vL; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vec3( 2.6, 1.2, .35 ) * vL * smoothstep( .5, .3, d ), 1. ); }`,
    }));
    embers.frustumCulled = false;
    embers.onBeforeRender = (r) => { (embers.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
    // vitre : deux reflets obliques, à la façon des dessins animés
    const glass = new THREE.Mesh(plane(LONG, H.y1 - H.y0, FACE - 0.012, (H.y0 + H.y1) / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: vert,
      fragmentShader: `varying vec2 vUv; void main() { float d = vUv.x * ${(LONG / (H.y1 - H.y0)).toFixed(3)} - vUv.y * .55; float a = step( .55, d ) * step( d, .82 ) + step( .92, d ) * step( d, .98 ); gl_FragColor = vec4( vec3( 1. ), .06 + a * .11 ); }`,
    }));
    [flame(FACE - 0.3, 3.1, 1), flame(FACE - 0.2, 7.7, 0.72), embers, glass].forEach((m, i) => { m.renderOrder = 5 + i * 0.1; this.group.add(m); });
  }
  stir() { this.on = true; this.boost = 1; }
  update(dt: number, t: number) {
    this.boost = Math.max(0, this.boost - dt / 14);
    const p = this.on ? 1 + this.boost * 0.9 : 0;
    this.group.children.forEach((m, i) => { if (i < 3) m.visible = this.power.value > 0.02; });
    this.power.value += (p - this.power.value) * Math.min(1, dt * 3);
    this.level = this.power.value * (0.86 + 0.1 * Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1) + 0.07 * Math.sin(t * 13.7 + 2) + 0.05 * Math.sin(t * 23));
  }
}
