/** Feu de cheminée, braises, bougies et ampoules du lustre. */
import * as THREE from 'three';
import { shared } from './shading.ts';

const NOISE = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1. ), f.x ), f.y ); }
float fbm( vec2 p ) { return vn( p ) * .55 + vn( p * 2.1 + 7. ) * .3 + vn( p * 4.3 + 3. ) * .15; }`;

export class Fire {
  group = new THREE.Group();
  private power = { value: 1 };
  private boost = 0;
  /** intensité lumineuse du foyer, 0.7 à 1.8 environ */
  level = 1;

  constructor(anchors: { bulbs: number[][]; candles: number[][] }) {
    const u = { uTime: shared.uTime, uPower: this.power, uRoom: shared.uRoom };
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    // flammes : trois nappes face à la pièce
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    const at: number[] = [];
    for (const [x, y, z, w, h] of [[-5.8, 0.2, 1.02, 0.95, 0.62], [-5.68, 0.24, 0.9, 0.7, 0.55], [-5.58, 0.21, 1.14, 0.62, 0.46]]) at.push(x, y, z, w, h);
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(at), 5);
    g.setAttribute('at', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('size', new THREE.InterleavedBufferAttribute(ib, 2, 3));
    g.instanceCount = 3;
    const flames = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...add, uniforms: u, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 at; attribute vec2 size; varying vec2 vUv; varying float vI; uniform float uPower;
        void main() { vUv = uv; vI = at.z * 7.3; vec3 p = at + vec3( 0., position.y * size.y * ( .75 + .35 * uPower ), -position.x * size.x ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }`,
      fragmentShader: `varying vec2 vUv; varying float vI; uniform float uTime, uPower; ${NOISE}
        void main() { vec2 p = vUv; float t = uTime * 1.35 + vI;
          float sway = ( fbm( vec2( p.x * 2.5 + vI, p.y * 1.6 - t ) ) - .5 ) * p.y * .55;
          float x = ( p.x - .5 + sway ) * 2.;
          float tongues = fbm( vec2( x * 3.4 + vI, p.y * 1.9 - t * 1.5 ) );
          float edge = 1. - smoothstep( .1, 1., abs( x ) );
          float body = edge * ( 1.25 - p.y * 1.35 ) + tongues * 1.15 - .78 - p.y * .28;
          float a = smoothstep( 0., .5, body ) * smoothstep( 0., .06, p.y ) * ( 1. - smoothstep( .8, 1., p.y ) );
          float hot = smoothstep( .15, .95, body );
          vec3 c = mix( vec3( .95, .16, .02 ), vec3( 1., .5, .1 ), smoothstep( 0., .45, hot ) ); c = mix( c, vec3( 1., .86, .5 ), smoothstep( .45, 1., hot ) );
          gl_FragColor = vec4( c * a * ( 1. + hot * 1.5 ) * ( .8 + .3 * uPower ), a ); }`,
    }));
    flames.frustumCulled = false;
    // lit de braises
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.95, 1, 1).rotateX(-Math.PI / 2).translate(-5.66, 0.128, 1), new THREE.ShaderMaterial({
      ...add, uniforms: u,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime, uPower; ${NOISE} void main() { vec2 q = ( vUv - .5 ) * 2.; float n = fbm( vUv * vec2( 9., 20. ) ), k = smoothstep( .42, .8, n + .12 * sin( uTime * 1.7 + n * 20. ) ) * smoothstep( 1., .5, length( q ) );
        gl_FragColor = vec4( vec3( 1., .26, .04 ) * k * 2.4 * uPower, k ); }`,
    }));
    // étincelles
    const n = 46, seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    eg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const embers = new THREE.Points(eg, new THREE.ShaderMaterial({
      ...add, uniforms: { ...u, uPx: { value: 800 } },
      vertexShader: `attribute vec4 seed; uniform float uTime, uPower, uPx; varying float vL;
        void main() { float t = fract( uTime * ( .25 + seed.x * .4 ) + seed.y ); vL = ( 1. - t ) * step( seed.w, .22 + uPower * .28 );
          vec3 p = vec3( -5.7 + seed.z * .22 + t * .05, .24 + t * .66, .62 + seed.w * 3. * .4 + ( seed.x - .5 ) * .5 ); p.z = clamp( p.z, .45, 1.55 ); p.xz += vec2( sin( t * 9. + seed.y * 30. ), cos( t * 7. + seed.x * 30. ) ) * .035;
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = max( 1.5, uPx * .008 / -v.z ); }`,
      fragmentShader: `varying float vL; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vec3( 3., 1.1, .25 ) * vL * smoothstep( .5, .1, d ), 1. ); }`,
    }));
    embers.frustumCulled = false;
    embers.onBeforeRender = (r) => { (embers.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
    // petites flammes : bougies et lustre
    const list = [...anchors.candles.map((p) => [p[0], p[1] - 0.004, p[2], 0.022, 0.05]), ...anchors.bulbs.map((p) => [p[0], p[1] - 0.062, p[2], 0.024, 0.062])];
    const cg = new THREE.InstancedBufferGeometry();
    cg.index = q.index; cg.attributes.position = q.attributes.position; cg.attributes.uv = q.attributes.uv;
    const cb = new THREE.InstancedInterleavedBuffer(new Float32Array(list.flat()), 5);
    cg.setAttribute('at', new THREE.InterleavedBufferAttribute(cb, 3, 0));
    cg.setAttribute('size', new THREE.InterleavedBufferAttribute(cb, 2, 3));
    cg.instanceCount = list.length;
    const small = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      ...add, uniforms: u, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 at; attribute vec2 size; varying vec2 vUv; varying float vI; uniform float uTime;
        void main() { vUv = uv; vI = at.x * 13. + at.z * 7.; vec3 r = vec3( viewMatrix[0][0], 0., viewMatrix[2][0] ); r = normalize( r );
          float s = 5.; vec3 p = at + vec3( 0., ( position.y * s - ( s - 1. ) * .42 ) * size.y, 0. ) + r * position.x * size.x * s; p += r * sin( uTime * 5. + vI ) * .0015 * uv.y; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }`,
      fragmentShader: `varying vec2 vUv; varying float vI; uniform float uTime, uRoom;
        void main() { float fl = .88 + .12 * sin( uTime * 9. + vI ) * sin( uTime * 5.3 + vI * 2. );
          vec2 p = ( vUv - vec2( .5, .42 ) ) * 5.; p.y += .42;
          float w = .5 * smoothstep( 0., .3, p.y ) * smoothstep( 1.02, .32, p.y );
          float core = smoothstep( w, w * .35, abs( p.x ) ) * step( 0., p.y ) * step( p.y, 1.02 );
          float halo = exp( -length( vec2( vUv.x - .5, vUv.y - .5 ) ) * 11. ) - .006;
          vec3 c = mix( vec3( 1., .5, .14 ), vec3( 1., .82, .5 ), core ) * ( core * 4.5 + max( 0., halo ) * .75 ) * fl * mix( .4, 1., uRoom );
          gl_FragColor = vec4( c, 1. ); }`,
    }));
    small.frustumCulled = false;
    for (const m of [bed, flames, embers, small]) { m.renderOrder = 6; this.group.add(m); }
  }
  stir() { this.boost = 1; }
  update(dt: number, t: number) {
    this.boost = Math.max(0, this.boost - dt / 14);
    const p = 1 + this.boost * 0.9;
    this.power.value += (p - this.power.value) * Math.min(1, dt * 3);
    this.level = this.power.value * (0.86 + 0.1 * Math.sin(t * 7.1) * Math.sin(t * 3.3 + 1) + 0.07 * Math.sin(t * 13.7 + 2) + 0.05 * Math.sin(t * 23));
  }
}
