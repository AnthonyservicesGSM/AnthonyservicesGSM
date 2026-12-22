/** Dehors : forêt de nuit, neige au sol, sapins, flocons, et la vitre qui reflète la pièce. */
import * as THREE from 'three';
import type { Assets } from '../core/assets.ts';
import type { Profile } from '../core/quality.ts';
import { BAY, SALON } from './layout.ts';
import { shared } from './shading.ts';

const NOISE = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1. ), f.x ), f.y ); }`;

export class Outside {
  group = new THREE.Group();
  /** éclat des feux d'artifice sur la neige et le ciel */
  flash = { value: new THREE.Color(0, 0, 0) };
  heavy = { value: 0.55 };
  private cube = { value: null as THREE.Texture | null };
  readonly glass: THREE.Mesh;

  static async load(assets: Assets, q: Profile, twig: THREE.Texture, fir: THREE.BufferGeometry) {
    const [night, snow, snowN] = await Promise.all([assets.image('env/night.webp'), assets.tex('snow_diff'), assets.tex('snow_nor')]);
    return new Outside(q, night, snow, snowN, twig, fir);
  }
  private constructor(q: Profile, night: THREE.Texture, snow: THREE.Texture, snowN: THREE.Texture, twig: THREE.Texture, fir: THREE.BufferGeometry) {
    night.wrapS = THREE.RepeatWrapping;
    night.anisotropy = 4;
    // voûte : photographie de forêt enneigée, étalonnée en nuit
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(60, 48, 24, Math.PI * 0.95, Math.PI * 1.1, 0, Math.PI * 0.56),
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: night }, uFlash: this.flash }, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
        fragmentShader: `uniform sampler2D uMap; uniform vec3 uFlash; varying vec3 vP;
          void main() { vec3 d = normalize( vP );
            float u = atan( d.x, -d.z ) / 6.2831853 + .735, v = acos( clamp( d.y, -1., 1. ) ) / 3.14159265 / .56;
            vec3 c = texture2D( uMap, vec2( u, 1. - v ) ).rgb;
            gl_FragColor = vec4( c * .85 + c * uFlash * 1.4 + uFlash * .025 * smoothstep( .1, .6, d.y ), 1. ); }`,
      }),
    );
    dome.position.set(0, 1.4, -4);
    dome.renderOrder = -10;
    this.group.add(dome);
    // sol enneigé : lueur chaude de la maison près de la vitre
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 54, 60, 36).rotateX(-Math.PI / 2).translate(0, 0, -27),
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: snow }, uNor: { value: snowN }, uFlash: this.flash, uRoom: shared.uRoom },
        vertexShader: `varying vec3 vP; ${NOISE} void main() { vec3 p = position; float far = smoothstep( 0., 5., -p.z );
          p.y += ( vn( p.xz * .35 ) * .5 + vn( p.xz * .9 ) * .12 - .2 ) * far; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }`,
        fragmentShader: `uniform sampler2D uMap, uNor; uniform vec3 uFlash; uniform float uRoom; varying vec3 vP;
          void main() {
            vec3 t = texture2D( uMap, vP.xz * .22 ).rgb, n = texture2D( uNor, vP.xz * .22 ).xyz * 2. - 1.;
            float d = -vP.z, side = max( 0., abs( vP.x ) - 4. );
            float warm = exp( -d * .42 - side * .8 ) * ( .8 + n.y * .5 );
            float relief = .72 + n.x * .35 + n.y * .2;
            vec3 c = t * ( vec3( .055, .095, .2 ) * relief + vec3( 1., .6, .28 ) * .75 * warm * uRoom + uFlash * .3 * relief );
            float fog = smoothstep( 14., 46., length( vP.xz ) );
            gl_FragColor = vec4( mix( c, vec3( .1, .17, .33 ) * .8 + uFlash * .1, fog ), 1. ); }`,
      }),
    );
    ground.position.set(0, -0.14, SALON.z0 - 0.26);
    this.group.add(ground);
    // sapins proches, chargés de neige
    const spots: [number, number, number][] = [[-6.2, -12.5, 5.2], [-3.1, -17, 6.4], [2.2, -20, 7.2], [5.4, -13.2, 5.6], [8.6, -17.5, 7], [-9.5, -18, 7.4], [0.2, -25, 7], [-13, -14, 6]];
    const trees = new THREE.InstancedMesh(fir, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: twig }, uFlash: this.flash, uRoom: shared.uRoom }, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying float vD; varying float vS;
        void main() { vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4( position, 1. ); vN = normalize( mat3( instanceMatrix ) * normal ); vD = -w.z - 5.; vS = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uFlash; uniform float uRoom; varying vec2 vUv; varying vec3 vN; varying float vD; varying float vS;
        void main() { vec4 t = texture2D( uMap, vUv ); if ( t.a < .42 ) discard;
          float snow = smoothstep( .1, .75, vN.y + t.g * .7 );
          vec3 al = mix( t.rgb * .7, vec3( .85 ), snow );
          vec3 c = al * ( vec3( .06, .1, .2 ) * ( .55 + .45 * vN.y ) + vec3( 1., .6, .3 ) * .22 * exp( -vD * .16 ) * max( 0., vN.z + .3 ) * uRoom + uFlash * .32 );
          gl_FragColor = vec4( mix( c, vec3( .1, .17, .33 ) * .55, smoothstep( 8., 34., vD ) ), 1. ); }`,
    }), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, z, h], i) => trees.setMatrixAt(i, m.compose(new THREE.Vector3(x, -0.3, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(h / 4.2, h / 4.2, h / 4.2))));
    trees.frustumCulled = false;
    this.group.add(trees);
    // flocons
    const n = q.snow, seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random() ** 1.6, Math.random()], i * 4);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    fg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const flakes = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uPx: { value: 1 }, uFlash: this.flash, uHeavy: this.heavy }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime, uPx, uHeavy; varying float vA; varying float vW;
        void main() { float z = -5.7 - seed.z * 15., w = 7. + seed.z * 12.; float sp = .55 + seed.w * .5;
          vec3 p = vec3( ( seed.x * 2. - 1. ) * w, mod( seed.y * 9. - uTime * sp, 9. ) - .2, z );
          p.x += sin( uTime * .6 + seed.w * 40. ) * .35 + sin( uTime * .23 + seed.x * 9. ) * .5;
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v;
          vW = exp( -( -p.z - 5. ) * .4 ); vA = step( seed.w, uHeavy ) * .85;
          gl_PointSize = min( uPx * ( .02 + seed.w * .022 ) / -v.z, 24. ); }`,
      fragmentShader: `uniform vec3 uFlash; varying float vA; varying float vW; void main() { float d = length( gl_PointCoord - .5 ); float a = smoothstep( .5, .12, d ) * vA; if ( a < .01 ) discard;
          gl_FragColor = vec4( vec3( .4, .5, .72 ) + vec3( .8, .5, .22 ) * vW + uFlash * .4, a ); }`,
    }));
    flakes.frustumCulled = false;
    flakes.onBeforeRender = (r, _s, c) => { (flakes.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y * (c as THREE.PerspectiveCamera).projectionMatrix.elements[5] * 0.5; };
    this.group.add(flakes);
    // vitre : transparente, reflet de la pièce (cubemap recalé sur les murs), givre dans les angles
    this.glass = new THREE.Mesh(
      new THREE.PlaneGeometry(BAY.x1 - BAY.x0, BAY.h).translate(0, BAY.h / 2, SALON.z0 - 0.1),
      new THREE.ShaderMaterial({
        uniforms: { uCube: this.cube, uRoom: shared.uRoom }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); }`,
        fragmentShader: `uniform samplerCube uCube; uniform float uRoom; varying vec3 vP; ${NOISE}
          void main() {
            vec3 v = normalize( vP - cameraPosition );
            vec3 r = reflect( v, vec3( 0., 0., 1. ) );
            vec3 lo = vec3( ${SALON.x0}., 0., ${SALON.z0}. ), hi = vec3( ${SALON.x1}., ${SALON.h}, ${SALON.z1}. );
            vec3 t = max( ( lo - vP ) / r, ( hi - vP ) / r ); float k = min( min( t.x, t.y ), t.z );
            vec3 dir = vP + r * k - vec3( 0., 2.1, 0. );
            vec3 c = textureCube( uCube, dir ).rgb;
            float f = .055 + .945 * pow( 1. - abs( v.z ), 5. );
            float pane = min( min( fract( ( vP.x + 4. ) / 1.65 ), 1. - fract( ( vP.x + 4. ) / 1.65 ) ) * 1.65, vP.y );
            float frost = smoothstep( .74, 1.15, vn( vP.xy * 9. ) * .4 + vn( vP.xy * 31. ) * .3 + vn( vP.xy * 90. ) * .25 + exp( -pane * 7. ) * .62 );
            gl_FragColor = vec4( c * f * 1.25 + frost * vec3( .1, .1, .12 ) * ( .4 + .6 * uRoom ), f * .8 + frost * .28 ); }`,
      }),
    );
    this.glass.renderOrder = 5;
    this.group.add(this.glass);
  }
  setReflection(t: THREE.CubeTexture) { this.cube.value = t; }
}
