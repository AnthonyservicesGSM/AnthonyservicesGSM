/** Dehors : ciel clair du jour ou de la nuit, collines de neige, sapins poudrés, flocons, et la vitre. */
import * as THREE from 'three';
import type { Profile } from '../core/quality.ts';
import { firGeometry } from '../tree/foliage.ts';
import { BAY, SALON } from './layout.ts';
import { shared } from './shading.ts';

const NOISE = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1. ), f.x ), f.y ); }
vec3 horizon( float day ) { return mix( vec3( .3, .36, .78 ), vec3( .86, .94, 1. ), day ); }`;

export class Outside {
  group = new THREE.Group();
  /** éclat des feux d'artifice sur la neige et le ciel */
  flash = { value: new THREE.Color(0, 0, 0) };
  heavy = { value: 0.55 };
  private cube = { value: null as THREE.Texture | null };
  readonly glass: THREE.Mesh;

  constructor(q: Profile) {
    const u = { uFlash: this.flash, uDay: shared.uDay, uRoom: shared.uRoom, uTime: shared.uTime };
    // ciel, astre, nuages en aplats, montagnes et forêt lointaine
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(60, 48, 24, Math.PI * 0.95, Math.PI * 1.1, 0, Math.PI * 0.56),
      new THREE.ShaderMaterial({
        uniforms: u, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
        fragmentShader: `uniform vec3 uFlash; uniform float uDay, uTime; varying vec3 vP; ${NOISE}
          float ridge( float a, float f, float s ) { return vn( vec2( a * f + s, s ) ) * .6 + vn( vec2( a * f * 2.7 + s, 3.1 ) ) * .28 + vn( vec2( a * f * 6. + s, 7. ) ) * .12; }
          float over( float edge, float y ) { float w = fwidth( y ) * 1.2 + 1e-4; return smoothstep( edge + w, edge - w, y ); }
          void main() { vec3 d = normalize( vP ); float a = atan( d.x, -d.z ), y = d.y;
            vec3 hor = horizon( uDay ), top = mix( vec3( .055, .085, .36 ), vec3( .24, .56, .98 ), uDay );
            vec3 c = mix( hor, top, smoothstep( .0, .62, y ) );
            // étoiles et lune, ou soleil pâle
            vec2 g = vec2( a, y ) * 46., i = floor( g ), f = fract( g ) - .5; float r = h21( i ); vec2 o = ( vec2( h21( i + 3. ), h21( i + 8. ) ) - .5 ) * .6;
            c += step( .8, r ) * smoothstep( .09 * r, .0, length( f - o ) ) * ( .7 + .3 * sin( uTime * 1.3 + r * 60. ) ) * 1.6 * ( 1. - uDay ) * smoothstep( .1, .3, y );
            vec2 m = vec2( a + .33, y - .46 ); float ml = length( m );
            c = mix( c, mix( vec3( 1.5, 1.45, 1.25 ), vec3( 1.35, 1.3, 1.15 ), uDay ), smoothstep( .062, .058, ml ) ); c += mix( vec3( .3, .3, .42 ), vec3( .3, .28, .2 ), uDay ) * exp( -ml * 7. );
            float n = vn( vec2( a * 2.6 + uTime * .004, y * 9. ) ) * .6 + vn( vec2( a * 7. + uTime * .006, y * 20. ) ) * .4, cl = smoothstep( .56, .6, n ) * smoothstep( .12, .22, y ) * smoothstep( .62, .4, y );
            c = mix( c, mix( vec3( .42, .46, .86 ), vec3( 1. ), uDay ), cl * .75 );
            // trois plans de relief, de plus en plus proches
            float r1 = ridge( a, 2.2, 1. ) * .3 + .03, r2 = ridge( a, 3.6, 5. ) * .16 + .012, t = abs( fract( a * 26. + vn( vec2( a * 9., 2. ) ) ) - .5 ) * 2., r3 = .02 + vn( vec2( a * 5., 9. ) ) * .035 + ( 1. - t ) * .035 * ( .6 + .4 * h21( vec2( floor( a * 26. + vn( vec2( a * 9., 2. ) ) ), 4. ) ) );
            float lit = smoothstep( -.02, .02, vn( vec2( a * 9. + ( r1 - y ) * 14., 1. ) ) - .5 ) * smoothstep( .0, .05, r1 - y );
            c = mix( c, mix( mix( vec3( .34, .41, .82 ), vec3( .27, .33, .72 ), lit ), mix( vec3( .97, .985, 1. ), vec3( .72, .83, .98 ), lit ), uDay ), over( r1, y ) );
            c = mix( c, mix( vec3( .4, .47, .86 ), vec3( .9, .95, 1. ), uDay ), over( r2, y ) );
            c = mix( c, mix( vec3( .2, .3, .56 ), vec3( .5, .7, .78 ), uDay ), over( r3, y ) );
            gl_FragColor = vec4( c * ( 1. + uFlash * 1.2 ) + uFlash * .06 * smoothstep( .1, .6, y ), 1. ); }`,
      }),
    );
    dome.position.set(0, 1.4, -4);
    dome.renderOrder = -10;
    this.group.add(dome);
    // neige : dunes en deux tons, lueur de la maison près de la vitre, petits éclats
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 54, 60, 36).rotateX(-Math.PI / 2).translate(0, 0, -27),
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying vec3 vP; ${NOISE} void main() { vec3 p = position; float far = smoothstep( 0., 5., -p.z );
          p.y += ( vn( p.xz * .35 ) * .5 + vn( p.xz * .9 ) * .12 - .2 ) * far; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }`,
        fragmentShader: `uniform vec3 uFlash; uniform float uRoom, uDay, uTime; varying vec3 vP; ${NOISE}
          void main() { float d = -vP.z, side = max( 0., abs( vP.x ) - 4. ), far = smoothstep( 1.5, 6., d );
            float e = .25, s = vn( ( vP.xz + vec2( e, 0. ) ) * .35 ) - vn( ( vP.xz - vec2( e, 0. ) ) * .35 ) + .35 * ( vn( vP.xz * .9 + .2 ) - vn( vP.xz * .9 - .2 ) );
            float shade = smoothstep( -.015, .015, s ) * far;
            vec3 light = mix( vec3( .5, .57, .95 ), vec3( .97, .985, 1. ), uDay ), dark = mix( vec3( .37, .43, .84 ), vec3( .78, .87, 1. ), uDay );
            vec3 c = mix( light, dark, shade * .8 );
            c += vec3( 1., .86, .7 ) * .55 * exp( -d * .5 - side * .8 ) * uRoom * ( 1. - uDay * .8 );
            vec2 g = vP.xz * 9., i = floor( g ); float r = h21( i ); c += step( .93, r ) * smoothstep( .16, .0, length( fract( g ) - .5 ) ) * ( .5 + .5 * sin( uTime * 2. + r * 300. ) ) * .8 * smoothstep( 16., 3., d );
            c += uFlash * .3;
            gl_FragColor = vec4( mix( c, mix( vec3( .4, .47, .86 ), vec3( .9, .95, 1. ), uDay ), smoothstep( 14., 44., length( vP.xz ) ) ), 1. ); }`,
      }),
    );
    ground.position.set(0, -0.14, SALON.z0 - 0.26);
    this.group.add(ground);
    // sapins poudrés de neige
    const spots: [number, number, number][] = [[-6.2, -12.5, 5.2], [-3.1, -17, 6.4], [2.6, -20, 7.2], [5.6, -13.2, 5.6], [8.6, -17.5, 7], [-9.5, -18, 7.4], [0.2, -26, 7], [-13, -14, 6], [12.5, -14.5, 6.4]];
    const trees = new THREE.InstancedMesh(firGeometry(0.42, 12), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, vertexColors: true,
      vertexShader: `varying vec3 vN; varying float vD; varying vec3 vC; varying float vS;
        void main() { vec4 w = modelMatrix * instanceMatrix * vec4( position, 1. ); vN = normalize( mat3( instanceMatrix ) * normal ); vC = color; vS = length( position.xz ); vD = -w.z - 5.; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uFlash; uniform float uRoom, uDay; varying vec3 vN; varying float vD; varying vec3 vC; varying float vS;
        void main() { float snow = smoothstep( .3, .36, vC.g + vN.y * .12 ), lit = smoothstep( -.05, .05, vN.x * .6 + vN.y * .5 + vN.z * .3 - .1 );
          vec3 green = mix( vec3( .1, .3, .42 ), vec3( .2, .56, .46 ), uDay ), white = mix( mix( vec3( .42, .49, .9 ), vec3( .66, .73, 1.05 ), lit ), mix( vec3( .76, .87, 1. ), vec3( 1. ), lit ), uDay );
          vec3 c = mix( green * ( .75 + .25 * lit ), white, snow ) + uFlash * .3 + vec3( 1., .8, .6 ) * .16 * exp( -vD * .16 ) * uRoom * ( 1. - uDay );
          gl_FragColor = vec4( mix( c, horizon( uDay ), smoothstep( 9., 40., vD ) * .7 ), 1. ); }`.replace('void main', `${NOISE}\n        void main`),
    }), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, z, h], i) => trees.setMatrixAt(i, m.compose(new THREE.Vector3(x, -0.75, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(h / 4.2, h / 4.2, h / 4.2))));
    trees.frustumCulled = false;
    this.group.add(trees);
    // flocons
    const n = q.snow, seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random() ** 1.6, Math.random()], i * 4);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    fg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const flakes = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: { ...u, uPx: { value: 1 }, uHeavy: this.heavy }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime, uPx, uHeavy; varying float vA;
        void main() { float z = -5.7 - seed.z * 15., w = 7. + seed.z * 12.; float sp = .55 + seed.w * .5;
          vec3 p = vec3( ( seed.x * 2. - 1. ) * w, mod( seed.y * 9. - uTime * sp, 9. ) - .2, z );
          p.x += sin( uTime * .6 + seed.w * 40. ) * .35 + sin( uTime * .23 + seed.x * 9. ) * .5;
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; vA = step( seed.w, uHeavy );
          gl_PointSize = min( uPx * ( .03 + seed.w * .03 ) / -v.z, 26. ); }`,
      fragmentShader: `uniform vec3 uFlash; uniform float uDay; varying float vA; void main() { float d = length( gl_PointCoord - .5 ), a = smoothstep( .5, .34, d ) * vA * .92; if ( a < .01 ) discard;
          gl_FragColor = vec4( mix( vec3( .85, .9, 1.1 ), vec3( 1.02 ), uDay ) + uFlash * .3, a ); }`,
    }));
    flakes.frustumCulled = false;
    flakes.onBeforeRender = (r, _s, c) => { (flakes.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y * (c as THREE.PerspectiveCamera).projectionMatrix.elements[5] * 0.5; };
    this.group.add(flakes);
    // vitre : reflet léger de la pièce, un peu de givre dans les angles, deux traits obliques
    this.glass = new THREE.Mesh(
      new THREE.PlaneGeometry(BAY.x1 - BAY.x0, BAY.h).translate(0, BAY.h / 2, SALON.z0 - 0.1),
      new THREE.ShaderMaterial({
        uniforms: { uCube: this.cube, ...u }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); }`,
        fragmentShader: `uniform samplerCube uCube; uniform float uRoom; varying vec3 vP; ${NOISE}
          void main() {
            vec3 v = normalize( vP - cameraPosition );
            vec3 r = reflect( v, vec3( 0., 0., 1. ) );
            vec3 lo = vec3( ${SALON.x0}., 0., ${SALON.z0}. ), hi = vec3( ${SALON.x1}., ${SALON.h}, ${SALON.z1}. );
            vec3 t = max( ( lo - vP ) / r, ( hi - vP ) / r ); float k = min( min( t.x, t.y ), t.z );
            vec3 c = textureCube( uCube, vP + r * k - vec3( 0., 2.1, 0. ) ).rgb;
            float f = .03 + .6 * pow( 1. - abs( v.z ), 5. ), pane = min( min( vP.x + 4., 4. - vP.x ), vP.y );
            float frost = smoothstep( .72, 1.1, vn( vP.xy * 9. ) * .45 + vn( vP.xy * 31. ) * .35 + exp( -pane * 5. ) * .7 );
            float s = fract( ( vP.x + vP.y * .45 ) / 2.2 ), streak = ( step( .2, s ) * step( s, .3 ) + step( .34, s ) * step( s, .365 ) ) * .045 * uRoom;
            gl_FragColor = vec4( c * f + frost * vec3( .34, .36, .42 ) * ( .35 + .65 * uRoom ) + streak, f * .8 + frost * .4 + streak * .5 ); }`,
      }),
    );
    this.glass.renderOrder = 5;
    this.group.add(this.glass);
  }
  setReflection(t: THREE.CubeTexture) { this.cube.value = t; }
}
