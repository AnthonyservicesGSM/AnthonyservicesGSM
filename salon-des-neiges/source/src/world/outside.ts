/** Dehors : ciel, montagnes, forêt, terrain, terrasse, neige, pluie, et la vitre. Le détail du jardin se construit à l'approche de la porte. */
import * as THREE from 'three';
import type { Profile } from '../core/quality.ts';
import { firGeometry } from '../tree/foliage.ts';
import { Kit, rng } from '../tree/kit.ts';
import { BAY, DOOR, FIRS, groundAt, KITCHEN, ROCKS, SALON, SAND, SLATE, TERRACE, WALL, YARD } from './layout.ts';
import { shared, SUN } from './shading.ts';

export const NOISE = /* glsl */ `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1. ), f.x ), f.y ); }
vec3 horizon( float day ) { return mix( mix( vec3( .3, .36, .78 ), vec3( .86, .94, 1. ), day ), mix( vec3( .25, .29, .52 ), vec3( .8, .85, .92 ), day ), uGrey ); }`;
const SUNV = `vec3( ${SUN.toArray().map((v) => v.toFixed(4)).join(', ')} )`;
/** longueur d'ombre au sol, par mètre de hauteur : raccourcie, pour garder un jardin clair */
const CAST = 1.15, SDIR = new THREE.Vector2(-SUN.x, -SUN.z).normalize();
const MAP = { x: -22, z: -36, s: 44 };
export const FIGURES = 5;
/** lumière du jardin : deux tons francs, ombres bleutées, brume au loin, lueur chaude de la maison */
export const LIGHT = /* glsl */ `
uniform vec3 uFlash; uniform float uDay, uRoom, uTime, uCover, uWet, uSun, uGrey, uRain; uniform sampler2D uShade; uniform vec4 uFig[ ${FIGURES} ];
${NOISE}
float seg( vec2 p, vec2 a, vec2 b ) { vec2 q = b - a; return length( p - a - q * clamp( dot( p - a, q ) / max( dot( q, q ), 1e-5 ), 0., 1. ) ); }
/** 1 au soleil, 0 à l'ombre : décor (dessiné une fois) et silhouettes mobiles */
float sunlit( vec3 p ) {
  vec2 u = ( p.xz - vec2( ${MAP.x}., ${MAP.z}. ) ) / ${MAP.s}.;
  float s = all( greaterThan( u, vec2( 0. ) ) ) && all( lessThan( u, vec2( 1. ) ) ) ? smoothstep( .42, .58, texture2D( uShade, vec2( u.x, 1. - u.y ) ).r ) : 1.;
  for ( int i = 0; i < ${FIGURES}; i ++ ) { vec4 f = uFig[ i ]; if ( f.w <= 0. ) continue; vec2 d = vec2( ${SDIR.x.toFixed(4)}, ${SDIR.y.toFixed(4)} ) * ${CAST.toFixed(2)};
    float w = f.z * .5; s *= smoothstep( -.02, .02, min( seg( p.xz, f.xy, f.xy + d * ( f.w - w * 2.4 ) ) - w, length( p.xz - f.xy - d * ( f.w - w * .9 ) ) - w * .78 ) ); }
  return s; }
vec3 lights( vec3 base, float lit, vec3 p, vec3 n ) {
  float k = mix( lit * .45 + .4, lit, uSun );
  vec3 c = base * mix( mix( vec3( .36, .42, .84 ), vec3( .54, .6, .98 ), k ), mix( vec3( .74, .83, 1. ), vec3( 1. ), k ), uDay );
  c *= mix( vec3( 1. ), mix( vec3( 1.02, 1.02, 1.06 ), vec3( 1.035, 1.01, .975 ), uDay ), uSun * lit ) * ( 1. - uGrey * .14 );
  float d = max( 0., -p.z - 5.2 ), side = max( 0., abs( p.x ) - 4. );
  c += base * vec3( 1., .8, .56 ) * .75 * exp( -d * .42 - side * .8 ) * step( p.z, -5.2 ) * uRoom * ( 1. - uDay * .86 ) * ( .55 + .45 * max( n.z, n.y ) );
  return c + uFlash * .3 * base; }
vec3 haze( vec3 c, vec3 p ) { return mix( c, horizon( uDay ), smoothstep( 20., 62., length( p.xz - cameraPosition.xz ) ) * .92 ); }
float ring( vec2 p ) { vec2 i = floor( p ), f = fract( p ) - .5; float t = fract( uTime * .9 + h21( i ) ), r = length( f - ( vec2( h21( i + 3. ), h21( i + 7. ) ) - .5 ) * .4 ); return smoothstep( .05, .0, abs( r - t * .42 ) ) * ( 1. - t ); }
/** neige puis flaques sur un sol ; s : quantité de neige 0 à 1 */
vec3 soil( vec3 base, vec3 p, float shade, float s, float lit ) {
  float night = 1. - uDay;
  vec3 snow = mix( vec3( 1. ), vec3( .85, .92, 1.02 ), shade * .8 );
  vec3 c = mix( base * ( 1. - uWet * .22 ), snow, s );
  vec3 r = lights( c, lit, p, vec3( 0., 1., 0. ) );
  float a = vn( p.xz * .55 + 9. ) * .7 + vn( p.xz * 1.9 ) * .3, pud = smoothstep( .66, .68, a + uWet * .2 - .04 ) * uWet * ( 1. - s );
  vec3 sky = horizon( uDay ) * ( .82 + .16 * step( .5, vn( p.xz * 1.3 + uTime * .05 ) ) );
  sky += ( ring( p.xz * 3.1 ) + ring( p.xz * 2.3 + 7.7 ) ) * uRain * .35;
  r = mix( r, sky, pud * .85 );
  // petits éclats dans la neige
  vec2 g = p.xz * 9., i = floor( g ); float h = h21( i );
  r += step( .93, h ) * smoothstep( .16, .0, length( fract( g ) - .5 ) ) * ( .5 + .5 * sin( uTime * 2. + h * 300. ) ) * .7 * smoothstep( 14., 3., length( p - cameraPosition ) ) * s;
  return haze( r, p ); }`;

/** assemble les volumes du jardin : petit coffret de couleurs, avec la hauteur du terrain */
const W = 0xf7f7fb, WOOD = 0xc98f5e, WOOD2 = 0xb87e50, STONE = 0xb9bfd2, GOLD = 0xffc94a, PINK = 0xff5fa2, BLUE = 0x0b3cf5;
export type Figure = { x: number; z: number; /** largeur */ w: number; /** hauteur ; 0 : pas d'ombre */ h: number };

export class Outside {
  group = new THREE.Group();
  /** éclat des feux d'artifice sur la neige et le ciel */
  flash = { value: new THREE.Color(0, 0, 0) };
  /** flocons visibles, de 0 à 1 */
  heavy = { value: 0.8 };
  /** porte et vitres */
  readonly glass = new THREE.Group();
  readonly pane: THREE.ShaderMaterial;
  readonly u: Record<string, THREE.IUniform>;
  private cube = { value: null as THREE.Texture | null };
  private figs = Array.from({ length: FIGURES }, () => new THREE.Vector4());
  private aurora = { value: 0 };
  private rain: THREE.LineSegments;
  private flakes: THREE.Points;
  private snowy: THREE.ShaderMaterial;
  constructor(q: Profile) {
    this.u = { uFlash: this.flash, uDay: shared.uDay, uRoom: shared.uRoom, uTime: shared.uTime, uCover: shared.uCover, uWet: shared.uWet, uSun: shared.uSun, uGrey: shared.uGrey, uRain: shared.uRain, uShade: { value: this.shadows() }, uFig: { value: this.figs } };
    this.group.add(this.sky(), this.ground(q), this.deck());
    this.snowy = this.paint();
    // sapins du jardin, puis forêt lointaine plus simple : deux niveaux de détail, une seule géométrie chacun
    const far: [number, number, number][] = [], r = rng(11), w = YARD.walk;
    for (let i = 0; i < 900 && far.length < (q.dpr > 1 ? 120 : 80); i++) {
      const x = -52 + r() * 104, z = -66 + r() * 84, out = Math.max(w.x0 - x, x - w.x1, w.z0 - z);
      if (out < 2.6 || (z > -8 && Math.abs(x) < 24) || r() > 1.15 - out / 40 || far.some(([a, b]) => Math.hypot(a - x, b - z) < 3) || (x > 4 && x < 26 && z < -44)) continue;
      far.push([x, z, 5.6 + r() * 3.4]);
    }
    this.firs(FIRS.map((f) => [f.x, f.z, f.h]), q.dpr > 1 ? 0.36 : 0.24, 12);
    this.firs(far, q.dpr > 1 ? 0.1 : 0.07, 5);
    this.flakes = this.snow(q.snow);
    this.rain = this.drops(Math.round(q.snow * 1.1));
    this.pane = this.glazing();
    const fixed = new THREE.Mesh(new THREE.PlaneGeometry(BAY.doorX0 - BAY.x0, BAY.h).translate((BAY.x0 + BAY.doorX0) / 2, BAY.h / 2, SALON.z0 - 0.1), this.pane);
    fixed.renderOrder = 5;
    this.glass.add(fixed);
    this.group.add(this.glass);
  }
  setReflection(t: THREE.CubeTexture) { this.cube.value = t; }

  /** silhouettes qui portent une ombre au soleil : joueur, chat, bonhomme de neige */
  figures(list: Figure[]) { this.figs.forEach((v, i) => { const f = list[i]; if (f && f.z < SALON.z0) v.set(f.x, f.z, f.w, f.h); else v.w = 0; }); }
  update(evening: number) {
    this.aurora.value = evening * (1 - shared.uDay.value) * (1 - shared.uGrey.value * 0.8);
    this.rain.visible = shared.uRain.value > 0.01;
    this.flakes.visible = this.heavy.value > 0.005;
  }
  /** un point du jardin est-il à l'ombre d'un sapin ? 0 au soleil, 1 à l'ombre */
  shadeAt(x: number, z: number) {
    for (const f of FIRS) { const L = f.h * CAST, dx = x - f.x, dz = z - f.z, t = dx * SDIR.x + dz * SDIR.y, s = Math.abs(dx * SDIR.y - dz * SDIR.x); if (t > 0 && t < L && s < f.h * 0.27 * (1 - t / L)) return 1; }
    return 0;
  }

  /* --------------------------------------------------------------- ombres */
  private shadows() {
    const n = 1024, c = document.createElement('canvas'), g = c.getContext('2d')!, k = n / MAP.s, X = (x: number) => (x - MAP.x) * k, Z = (z: number) => (z - MAP.z) * k;
    c.width = c.height = n; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.fillStyle = '#000'; g.strokeStyle = '#000';
    for (const f of FIRS) {
      const L = f.h * CAST;
      g.beginPath(); g.ellipse(X(f.x), Z(f.z), f.h * 0.24 * k, f.h * 0.24 * k, 0, 0, 7); g.fill();
      // trois étages, comme un sapin de dessin animé
      for (const [a, b, w0] of [[0, 0.5, 0.27], [0.28, 0.75, 0.2], [0.55, 1, 0.13]]) { const p = (t: number, s: number) => [X(f.x + SDIR.x * L * t + SDIR.y * s), Z(f.z + SDIR.y * L * t - SDIR.x * s)] as const; g.beginPath(); g.moveTo(...p(a, f.h * w0)); g.lineTo(...p(b, 0)); g.lineTo(...p(a, -f.h * w0)); g.fill(); }
    }
    for (const r of ROCKS) { g.beginPath(); g.ellipse(X(r.x + SDIR.x * r.r * 0.5), Z(r.z + SDIR.y * r.r * 0.5), r.r * k, r.r * 1.35 * k, 0, 0, 7); g.fill(); }
    const w = YARD.walk; g.lineWidth = 0.13 * k;
    for (let x = w.x0; x <= w.x1; x += 2.5) { g.beginPath(); g.moveTo(X(x), Z(w.z0 - 0.35)); g.lineTo(X(x + SDIR.x * CAST), Z(w.z0 - 0.35 + SDIR.y * CAST)); g.stroke(); }
    g.lineWidth = 0.1 * k;
    for (const h of [0.45, 0.85]) { g.beginPath(); g.moveTo(X(w.x0), Z(w.z0 - 0.35 + h * CAST)); g.lineTo(X(w.x1), Z(w.z0 - 0.35 + h * CAST)); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  /* ----------------------------------------------------------------- ciel */
  private sky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
      uniforms: { ...this.u, uAurora: this.aurora }, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); }`,
      fragmentShader: `uniform vec3 uFlash; uniform float uDay, uTime, uSun, uGrey, uAurora; varying vec3 vP; ${NOISE}
        float ridge( float a, float f, float s ) { return vn( vec2( a * f + s, s ) ) * .6 + vn( vec2( a * f * 2.7 + s, 3.1 ) ) * .28 + vn( vec2( a * f * 6. + s, 7. ) ) * .12; }
        float over( float edge, float y ) { float w = fwidth( y ) * 1.2 + 1e-4; return smoothstep( edge + w, edge - w, y ); }
        /** nuage dessiné : ventre plat, dessus en boules */
        float puff( vec2 p ) { return vn( p ) * .55 + vn( p * vec2( 2.3, 2. ) + 4. ) * .3 + vn( p * vec2( 5., 4.4 ) + 9. ) * .15; }
        vec3 scene( float a, float y ) {
          vec3 hor = horizon( uDay ), top = mix( mix( vec3( .055, .085, .36 ), vec3( .2, .52, .98 ), uDay ), mix( vec3( .1, .12, .28 ), vec3( .56, .66, .8 ), uDay ), uGrey );
          vec3 c = mix( hor, top, smoothstep( .0, .62, y ) );
          vec2 g = vec2( a, y ) * 46., i = floor( g ), f = fract( g ) - .5; float r = h21( i ); vec2 o = ( vec2( h21( i + 3. ), h21( i + 8. ) ) - .5 ) * .6;
          c += step( .8, r ) * smoothstep( .09 * r, .0, length( f - o ) ) * ( .7 + .3 * sin( uTime * 1.3 + r * 60. ) ) * 1.6 * ( 1. - uDay ) * ( 1. - uGrey * .85 ) * smoothstep( .1, .3, y );
          // aurore : rideaux qui ondulent
          if ( uAurora > .01 ) for ( int k = 0; k < 2; k ++ ) { float q = float( k ), e = .3 + q * .16 + ( vn( vec2( a * 1.7 + uTime * .03 + q * 7., q ) ) - .5 ) * .22, h = y - e;
            float ray = .55 + .45 * vn( vec2( a * 22. + uTime * .25, q * 3. ) ); c += mix( vec3( .1, .85, .6 ), vec3( .8, .25, .9 ), smoothstep( .0, .22, h ) ) * smoothstep( -.012, .015, h ) * exp( -max( h, 0. ) * 8. ) * ray * .62 * uAurora * smoothstep( -2.4, -1.2, a ) * smoothstep( 2.4, 1.2, a ); }
          vec2 m = vec2( a + .33, y - .46 ); float ml = length( m ), clear = 1. - uGrey * .9;
          float ang = atan( m.y, m.x ), halo = exp( -ml * 7. ) + uSun * uDay * ( exp( -ml * 2.6 ) * .5 + smoothstep( .012, .0, abs( ml - .21 ) ) * .1 + ( .5 + .5 * cos( ang * 12. + uTime * .1 ) ) * exp( -ml * 9. ) * .5 );
          c = mix( c, mix( vec3( 1.5, 1.45, 1.25 ), mix( vec3( 1.35, 1.3, 1.15 ), vec3( 2.2, 2., 1.5 ), uSun ), uDay ), smoothstep( .062, .058, ml ) * clear );
          c += mix( vec3( .3, .3, .42 ), vec3( .36, .32, .2 ), uDay ) * halo * clear;
          // nuages dessinés, plus nombreux par temps gris
          vec2 q = vec2( a * 1.7 + uTime * .005, y * 5.2 ); float n = puff( q ), up = puff( q + vec2( .1, .3 ) ), th = mix( mix( .6, .7, uSun ), .4, uGrey );
          float cl = smoothstep( th, th + .025, n ) * smoothstep( .1, .2, y ) * smoothstep( .85, .55, y );
          vec3 lit = mix( mix( vec3( .4, .45, .86 ), vec3( .3, .34, .56 ), uGrey ), mix( vec3( 1.02 ), vec3( .9, .93, .98 ), uGrey ), uDay ), low = mix( mix( vec3( .28, .33, .72 ), vec3( .22, .25, .46 ), uGrey ), mix( vec3( .8, .88, 1. ), vec3( .72, .77, .87 ), uGrey ), uDay );
          c = mix( c, mix( low, lit, smoothstep( .0, .025, n - up + .03 ) ), cl * .92 );
          // trois plans de relief, de plus en plus proches
          float w = vn( vec2( a * 9., 2. ) ), id = floor( a * 26. + w ), t = abs( fract( a * 26. + w ) - .5 ) * 2.;
          float r1 = ridge( a, 2.2, 1. ) * .3 + .03, r2 = ridge( a, 3.6, 5. ) * .16 + .012, r3 = .02 + vn( vec2( a * 5., 9. ) ) * .035 + ( 1. - t ) * .035 * ( .6 + .4 * h21( vec2( id, 4. ) ) );
          float sh = smoothstep( -.02, .02, vn( vec2( a * 9. + ( r1 - y ) * 14., 1. ) ) - .5 ) * smoothstep( .0, .05, r1 - y );
          float dim = 1. - uGrey * .13;
          c = mix( c, mix( mix( vec3( .34, .41, .82 ), vec3( .27, .33, .72 ), sh ), mix( vec3( .97, .985, 1. ), vec3( .72, .83, .98 ), sh ), uDay ) * dim, over( r1, y ) );
          c = mix( c, mix( vec3( .4, .47, .86 ), vec3( .9, .95, 1. ), uDay ) * dim, over( r2, y ) );
          c = mix( c, mix( vec3( .2, .3, .56 ), vec3( .5, .7, .78 ), uDay ) * dim, over( r3, y ) );
          return c; }
        void main() { vec3 d = normalize( vP ); float a = atan( d.x, -d.z );
          vec3 c = scene( a, d.y ); if ( a > 2.7 ) c = mix( c, scene( a - 6.28318, d.y ), smoothstep( 2.7, 3.14, a ) );
          gl_FragColor = vec4( c * ( 1. + uFlash * 1.2 ) + uFlash * .06 * smoothstep( .1, .6, d.y ), 1. ); }`,
    }));
    dome.renderOrder = -10; dome.frustumCulled = false;
    return dome;
  }
  /* --------------------------------------------------------------- terrain */
  private ground(q: Profile) {
    const n = q.dpr > 1 ? 120 : 88, p: number[] = [], nn: number[] = [], ix: number[] = [];
    const span = (k: number, a: number, b: number) => a * k + b * k ** 5, home = (x: number, z: number) => x > SALON.x0 - WALL && x < KITCHEN.x1 + WALL && z > SALON.z0 - WALL && z < SALON.z1 + WALL && !(x > SALON.x1 + WALL && z < KITCHEN.z0 - WALL);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = span((i / n) * 2 - 1, 22, 40), z = -19 + span((j / n) * 2 - 1, 19, 36), e = 0.3;
      p.push(x, home(x, z) ? -0.5 : groundAt(x, z), z);
      const v = new THREE.Vector3(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize(); nn.push(v.x, v.y, v.z);
      if (i < n && j < n) { const a = i + j * (n + 1); ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `uniform float uCover; varying vec3 vP, vN; void main() { vec3 p = position; p.y -= ( 1. - uCover ) * .03; vP = p; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); }`,
      fragmentShader: `varying vec3 vP, vN; ${LIGHT}
        float box( vec2 p, vec4 b ) { vec2 q = max( b.xy - p, p - b.zw ); return max( q.x, q.y ); }
        void main() { float a = vn( vP.xz * .5 ), b = vn( vP.xz * 2.1 + 3. );
          float s = smoothstep( -.02, .03, uCover * 1.3 - a * .74 - b * .3 );
          vec3 grass = mix( vec3( .47, .68, .36 ), vec3( .6, .78, .42 ), smoothstep( .48, .52, vn( vP.xz * 1.3 ) ) ) * ( .92 + .08 * step( .5, vn( vP.xz * 14. ) ) );
          float sand = box( vP.xz, vec4( ${SAND.x0}., ${SAND.z0}., ${SAND.x1}., ${SAND.z1}. ) );
          float e = .25, w = vn( ( vP.xz + vec2( e, 0. ) ) * .35 ) - vn( ( vP.xz - vec2( e, 0. ) ) * .35 ) + .35 * ( vn( vP.xz * .9 + .2 ) - vn( vP.xz * .9 - .2 ) );
          float calm = smoothstep( 0., .6, min( sand, box( vP.xz, vec4( ${SLATE.x0}., ${SLATE.z0}., ${SLATE.x1}., ${SLATE.z1}. ) ) ) );
          float shade = max( smoothstep( -.015, .015, w ) * calm, smoothstep( .02, .09, .8 - dot( vN, ${SUNV} ) - .3 ) * .6 );
          vec3 base = mix( grass, vec3( .96, .83, .6 ) * ( .96 + .04 * step( .5, vn( vP.xz * 22. ) ) ), step( sand, 0. ) );
          gl_FragColor = vec4( soil( base, vP, shade, sand < 0. ? 0. : s, sunlit( vP ) ), 1. ); }`,
    }));
    m.frustumCulled = false;
    return m;
  }
  /** terrasse : lames de bois, neige poussée sur les bords */
  private deck() {
    const t = TERRACE, g = new THREE.BoxGeometry(t.x1 - t.x0, 0.24, t.z1 - t.z0).translate((t.x0 + t.x1) / 2, -0.12, (t.z0 + t.z1) / 2);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: `varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1. ); }`,
      fragmentShader: `varying vec3 vP, vN; ${LIGHT}
        void main() { float k = ( vP.z + 8. ) / .1375, i = floor( k ), f = fract( k ), w = fwidth( k ) * .8;
          vec3 c = mix( vec3( .8, .56, .36 ), vec3( .9, .67, .46 ), h21( vec2( i, 3. ) ) ) * ( .96 + .04 * step( .55, vn( vec2( vP.x * 1.5 + i * 7., vP.z * 26. ) ) ) );
          c *= 1. - .5 * ( smoothstep( .05 + w, .05, f ) + smoothstep( .95 - w, .95, f ) ) / ( 1. + w * 6. );
          float edge = min( min( vP.x + 5.2, 5.4 - vP.x ), vP.z + 8. ), path = smoothstep( .75, 1.5, abs( vP.x - 3.3 ) );
          float s = smoothstep( -.02, .03, uCover * 1.25 - vn( vP.xz * .8 ) * .55 - vn( vP.xz * 3. ) * .16 - smoothstep( 0., .9, edge ) * .62 - ( 1. - path ) * .3 );
          if ( vN.y < .5 ) { gl_FragColor = vec4( haze( lights( vec3( .7, .47, .3 ), .3, vP, vN ), vP ), 1. ); return; }
          gl_FragColor = vec4( soil( c, vP, step( .5, vn( vP.xz * 1.1 ) ) * .6, s, sunlit( vP ) ), 1. ); }`,
    }));
  }
  /* ------------------------------------------------- volumes peints du jardin */
  /** matière des objets du jardin : couleur par sommet, deux tons, neige sur le dessus */
  paint(o: { snow?: number; glow?: boolean } = {}) {
    return new THREE.ShaderMaterial({
      uniforms: this.u, vertexColors: true,
      vertexShader: `varying vec3 vP, vN, vC; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); vC = color; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vP, vN, vC; ${LIGHT}
        void main() { vec3 n = normalize( vN ); float lit = smoothstep( .02, .08, dot( n, ${SUNV} ) );
          vec3 c = mix( vC, vec3( 1. ), smoothstep( .5, .62, n.y + vn( vP.xz * 5. ) * .16 ) * smoothstep( .1, .4, uCover ) * ${(o.snow ?? 1).toFixed(2)} );
          ${o.glow ? 'gl_FragColor = vec4( haze( vC * mix( 1.25, .95, uDay ), vP ), 1. );' : 'gl_FragColor = vec4( haze( lights( c, max( lit, smoothstep( .6, .75, n.y ) ), vP, n ), vP ), 1. );'} }`,
    });
  }
  private firs(list: [number, number, number][], density: number, seed: number) {
    const base = firGeometry(density, seed), k = new Kit().add(new THREE.CylinderGeometry(0.09, 0.13, 1.1, 8), 0x6b3f22, 0, 0.35, 0).done(), g = new THREE.BufferGeometry();
    // feuillage et tronc dans la même géométrie
    const count = base.attributes.position.count, join = (n: string, s: number) => { const a = base.attributes[n], b = k.attributes[n], out = new Float32Array((a.count + b.count) * s); for (let i = 0; i < a.count; i++) for (let c = 0; c < s; c++) out[i * s + c] = a.getComponent(i, c); for (let i = 0; i < b.count; i++) for (let c = 0; c < s; c++) out[(a.count + i) * s + c] = b.getComponent(i, c); g.setAttribute(n, new THREE.BufferAttribute(out, s)); };
    join('position', 3); join('normal', 3); join('color', 3);
    const bi = base.index ? [...base.index.array] : [...Array(count).keys()]; g.setIndex([...bi, ...[...k.index!.array].map((i) => i + count)]);
    const trees = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide, vertexColors: true,
      vertexShader: `varying vec3 vN, vP, vC; void main() { vec4 w = modelMatrix * instanceMatrix * vec4( position, 1. ); vP = w.xyz; vN = normalize( mat3( instanceMatrix ) * normal ); vC = color; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN, vP, vC; ${LIGHT}
        void main() { float near = length( vP - cameraPosition ); if ( near < 2.2 && fract( 52.98 * fract( dot( gl_FragCoord.xy, vec2( .0671, .00584 ) ) ) ) > near / 2.2 - .1 ) discard;
          vec3 n = normalize( vN ); float lit = smoothstep( -.05, .05, dot( n, ${SUNV} ) + n.y * .35 - .1 );
          float snow = smoothstep( .3, .36, vC.g + n.y * .12 - ( 1. - uCover ) * .34 );
          vec3 c = vC.r > vC.g ? vec3( .5, .33, .22 ) : mix( vec3( .17, .5, .42 ), vec3( .24, .6, .47 ), lit );
          gl_FragColor = vec4( haze( lights( mix( c, vec3( 1. ), snow ), lit, vP, n ), vP ), 1. ); }`,
    }), list.length);
    const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([x, z, h], i) => trees.setMatrixAt(i, m.compose(new THREE.Vector3(x, groundAt(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(up, i * 1.7), new THREE.Vector3(h / 4.2, h / 4.2, h / 4.2))));
    trees.frustumCulled = false;
    this.group.add(trees);
  }
  /* -------------------------------------------- jardin détaillé, à la demande */
  detailed = false;
  /** clôture, rochers, façades, village : construits la première fois qu'on s'approche de la porte */
  details() {
    if (this.detailed) return;
    this.detailed = true;
    const k = new Kit(), glow = new Kit(), w = YARD.walk, r = rng(4);
    const fence = (x0: number, z0: number, x1: number, z1: number) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.5)), a = Math.atan2(-(z1 - z0), x1 - x0);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, y = groundAt(x, z);
        k.add(new THREE.CylinderGeometry(0.075, 0.09, 1.3, 8), i % 2 ? WOOD : WOOD2, x, y + 0.5, z).add(new THREE.SphereGeometry(0.1, 8, 5, 0, 7, 0, 1.6), W, x, y + 1.13, z);
        if (i === n) break;
        const X = x0 + ((x1 - x0) * (i + 1)) / n, Z = z0 + ((z1 - z0) * (i + 1)) / n, Y = groundAt(X, Z), len = Math.hypot(X - x, Z - z);
        for (const h of [0.45, 0.85]) k.add(new THREE.BoxGeometry(len, 0.11, 0.05).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.atan2(Y - y, len))).rotateY(a), WOOD, (x + X) / 2, (y + Y) / 2 + h, (z + Z) / 2);
      }
    };
    fence(w.x0 - 0.35, w.z0 - 0.35, w.x1 + 0.35, w.z0 - 0.35); fence(w.x0 - 0.35, w.z1 - 0.2, w.x0 - 0.35, w.z0 - 0.35); fence(w.x1 + 0.35, w.z0 - 0.35, w.x1 + 0.35, w.z1 - 0.2);
    fence(w.x0 - 0.35, w.z1 - 0.2, SALON.x0 - 0.5, w.z1 - 0.2); fence(SALON.x1 + 0.5, w.z1 - 0.2, w.x1 + 0.35, w.z1 - 0.2);
    for (const q of ROCKS) for (const [dx, dz, s] of [[0, 0, 1], [q.r * 0.6, q.r * 0.35, 0.55]]) { const g = new THREE.IcosahedronGeometry(q.r * s, 1).scale(1, 0.72, 1); k.add(g.rotateY(q.x), STONE, q.x + dx, groundAt(q.x, q.z) + q.r * 0.16, q.z + dz); }
    // cadre de bois du bac à sable, et petits piquets de couleur autour de la neige lisse
    for (const [x, z, a, b] of [[8, SAND.z0, 4.2, 0.1], [8, SAND.z1, 4.2, 0.1], [SAND.x0, -10, 0.1, 4.2], [SAND.x1, -10, 0.1, 4.2]]) k.add(new THREE.BoxGeometry(a, 0.16, b), WOOD, x, -0.08, z);
    for (const [i, [x, z]] of [[SLATE.x0, SLATE.z0], [SLATE.x1, SLATE.z0], [SLATE.x0, SLATE.z1], [SLATE.x1, SLATE.z1]].entries()) k.add(new THREE.CylinderGeometry(0.035, 0.04, 0.55, 10), [PINK, GOLD, BLUE, 0x1f8a55][i], x, 0.1, z).add(new THREE.SphereGeometry(0.06, 12, 8), W, x, 0.4, z);
    // lanternes de la terrasse
    for (const x of [TERRACE.x0 + 0.3, 1.9, TERRACE.x1 - 0.3]) { const z = TERRACE.z0 + 0.3; k.add(new THREE.CylinderGeometry(0.12, 0.13, 0.04, 16), BLUE, x, 0.02, z).add(new THREE.CylinderGeometry(0.05, 0.13, 0.09, 16), BLUE, x, 0.36, z); for (let i = 0; i < 4; i++) k.add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), BLUE, x + Math.cos(i * 1.571 + 0.785) * 0.1, 0.17, z + Math.sin(i * 1.571 + 0.785) * 0.1); glow.add(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 16), 0xffc76a, x, 0.16, z); }
    this.house(k, glow);
    this.village(k, glow, r);
    const a = new THREE.Mesh(k.done(), this.snowy), b = new THREE.Mesh(glow.done(), this.paint({ glow: true }));
    this.group.add(a, b);
  }
  /** la maison vue du jardin : murs blancs, soubassement bleu, toits enneigés */
  private house(k: Kit, glow: Kit) {
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, kit = k) => kit.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const S = SALON, K = KITCHEN, t = 0.04, X0 = S.x0 - WALL, X1 = S.x1 + WALL, Z0 = S.z0 - WALL, Z1 = S.z1 + WALL, H = S.h + 0.2;
    box(X0 - t, BAY.x0, -0.5, H, Z0 - t, Z0, W); box(BAY.x1, X1 + t, -0.5, H, Z0 - t, Z0, W); box(BAY.x0, BAY.x1, BAY.h, H, Z0 - t, Z0, W);
    box(X0 - t, X0, -0.5, H, Z0, Z1, W); box(X1, X1 + t, K.h + 0.15, H, Z0, Z1, W); box(X1, X1 + t, -0.5, H, Z0, K.z0 - WALL, W);
    box(X0, DOOR.x - 0.55, -0.5, H, Z1, Z1 + t, W); box(DOOR.x + 0.55, X1, -0.5, H, Z1, Z1 + t, W); box(DOOR.x - 0.55, DOOR.x + 0.55, DOOR.h, H, Z1, Z1 + t, W);
    box(X1, K.x1 + WALL + t, -0.5, K.h + 0.15, K.z0 - WALL - t, K.z0 - WALL, W); box(K.x1 + WALL, K.x1 + WALL + t, -0.5, K.h + 0.15, K.z0 - WALL, Z1, W); box(X1, K.x1 + WALL, -0.5, K.h + 0.15, Z1, Z1 + t, W);
    // soubassement, bardage de bois au-dessus de la baie, encadrement
    box(X0 - t - 0.02, BAY.x0 - 0.1, -0.5, 0.25, Z0 - t - 0.02, Z0, BLUE); box(BAY.x1 + 0.1, X1 + t + 0.02, -0.5, 0.25, Z0 - t - 0.02, Z0, BLUE);
    for (let x = BAY.x0 - 0.1; x < BAY.x1 + 0.1; x += 0.205) box(x, x + 0.19, BAY.h + 0.08, H - 0.05, Z0 - t - 0.03, Z0 - t, x * 5 - Math.floor(x * 5) > 0.5 ? WOOD : WOOD2);
    for (const x of [BAY.x0 - 0.1, BAY.x1]) box(x, x + 0.1, 0, BAY.h + 0.08, Z0 - t - 0.05, Z0 - t, PINK);
    box(BAY.x0 - 0.1, BAY.x1 + 0.1, BAY.h, BAY.h + 0.09, Z0 - t - 0.05, Z0 - t, PINK);
    // toits : deux pans pour le salon, une dalle pour la cuisine, et leur coussin de neige
    for (const s of [-1, 1]) {
      const w = (X1 - X0) / 2 + 0.7, a = 0.42, len = w / Math.cos(a), cx = (X0 + X1) / 2 + s * (w / 2), cy = H + (Math.tan(a) * w) / 2 - 0.2;
      k.add(new THREE.BoxGeometry(len, 0.16, Z1 - Z0 + 1.3).rotateZ(-s * a), BLUE, cx, cy, 0).add(new THREE.BoxGeometry(len + 0.05, 0.22, Z1 - Z0 + 1.36).rotateZ(-s * a), W, cx, cy + 0.17, 0);
    }
    const tri = (z: number, out: number) => { const w = (X1 - X0) / 2, h = Math.tan(0.42) * w, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, 0, h, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, out, 0, 0, out, 0, 0, out], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.setIndex(out < 0 ? [0, 2, 1] : [0, 1, 2]); k.add(g, W, 0, H, z); };
    tri(Z0 - t, -1); tri(Z1 + t, 1);
    k.add(new THREE.TorusGeometry(0.62, 0.07, 10, 32), PINK, 0, H + 1.15, Z0 - t); glow.add(new THREE.CircleGeometry(0.6, 32).rotateY(Math.PI), 0xffd58a, 0, H + 1.15, Z0 - t - 0.02);
    box(-0.03, 0.03, H + 0.55, H + 1.75, Z0 - t - 0.06, Z0 - t - 0.02, PINK); box(-0.6, 0.6, H + 1.12, H + 1.18, Z0 - t - 0.06, Z0 - t - 0.02, PINK);
    box(X1, K.x1 + WALL + 0.3, K.h + 0.15, K.h + 0.33, K.z0 - WALL - 0.3, Z1 + 0.3, BLUE); box(X1, K.x1 + WALL + 0.36, K.h + 0.33, K.h + 0.55, K.z0 - WALL - 0.36, Z1 + 0.36, W);
    box(X0 + 0.4, X0 + 1.3, H, H + 3.4, 0.5, 1.5, W); box(X0 + 0.3, X0 + 1.4, H + 3.4, H + 3.6, 0.4, 1.6, BLUE);
    // guirlande du toit
    for (let i = 0; i < 26; i++) { const x = X0 - 0.4 + ((X1 - X0 + 0.8) * i) / 25, y = H + Math.tan(0.42) * ((X1 - X0) / 2 + 0.3 - Math.abs(x)) - 0.22; glow.add(new THREE.SphereGeometry(0.075, 10, 8), [0xff86ba, 0xffd36b, 0x7fa0ff, 0x8fe8bd][i % 4], x, y, Z0 - 0.66); }
  }
  /** village de Noël au loin, fenêtres allumées */
  private village(k: Kit, glow: Kit, r: () => number) {
    const list = [[7, -50], [10.4, -53], [13.6, -49.5], [17, -53.5], [20.4, -50], [12, -57], [16, -58.5], [22.5, -55.5]];
    list.forEach(([x, z], i) => {
      const w = 2 + r() * 0.8, h = 1.7 + r() * 0.9, y = groundAt(x, z) - 0.2, c = [0xff8fb8, 0xffd68a, 0x8fb4ff, 0xffffff, 0x9ee0c0][i % 5];
      k.add(new THREE.BoxGeometry(w, h, 2.2), c, x, y + h / 2, z);
      k.add(new THREE.ConeGeometry(w * 0.86, 1.5, 4, 1).rotateY(Math.PI / 4), W, x, y + h + 0.74, z).add(new THREE.BoxGeometry(0.3, 1, 0.3), 0xc96a5a, x + 0.5, y + h + 1, z);
      for (const s of [-0.5, 0.5]) glow.add(new THREE.BoxGeometry(0.42, 0.5, 0.06), 0xffc55e, x + s, y + h * 0.58, z + 1.11);
      glow.add(new THREE.BoxGeometry(0.4, 0.75, 0.06), 0xff9d4a, x, y + 0.4, z + 1.12);
    });
    // clocher, et le grand sapin de la place
    const x = 14.6, z = -54.5, y = groundAt(x, z);
    k.add(new THREE.BoxGeometry(1.6, 4.4, 1.6), 0xffffff, x, y + 2.2, z).add(new THREE.ConeGeometry(1.35, 2.6, 4).rotateY(Math.PI / 4), 0x7f9fff, x, y + 5.7, z); glow.add(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 20).rotateX(Math.PI / 2), 0xffe6a0, x, y + 3.6, z + 0.82).add(new THREE.OctahedronGeometry(0.22), 0xffe08a, x, y + 7.2, z);
  }

  /* ---------------------------------------------------------- neige et pluie */
  /** nuage de particules qui accompagne la caméra : jamais dans la maison */
  private static AIR = /* glsl */ `
    vec3 air( vec3 s, float fall, float t, vec3 size ) { vec3 c = vec3( cameraPosition.x, 0., min( cameraPosition.z - 3., -6. - size.z * .5 ) );
      vec3 p = vec3( s.x * size.x, mod( s.y * size.y - t * fall, size.y ) - .2, s.z * size.z );
      p.xz = c.xz + mod( p.xz - c.xz, size.xz ) - size.xz * .5; return p; }
    float open( vec3 p ) { return step( p.z, -5.75 ); }`;
  private snow(n: number) {
    const seed = new Float32Array(n * 4), g = new THREE.BufferGeometry();
    for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uPx: { value: 1 }, uHeavy: this.heavy }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime, uPx, uHeavy; varying float vA; ${Outside.AIR}
        void main() { vec3 p = air( seed.xyz, .55 + seed.w * .5, uTime, vec3( 20., 8.5, 17. ) );
          p.x += sin( uTime * .6 + seed.w * 40. ) * .35 + sin( uTime * .23 + seed.x * 9. ) * .5;
          vec4 v = viewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; vA = step( fract( seed.w * 7.31 ), uHeavy ) * open( p ) * smoothstep( .25, .9, -v.z );
          gl_PointSize = vA > 0. ? min( uPx * ( .03 + seed.w * .03 ) / max( -v.z, .1 ), 26. ) : 0.; }`,
      fragmentShader: `uniform vec3 uFlash; uniform float uDay; varying float vA; void main() { float d = length( gl_PointCoord - .5 ), a = smoothstep( .5, .34, d ) * vA * .92; if ( a < .01 ) discard;
          gl_FragColor = vec4( mix( vec3( .85, .9, 1.1 ), vec3( 1.02 ), uDay ) + uFlash * .3, a ); }`,
    });
    const f = new THREE.Points(g, m), size = new THREE.Vector2();
    f.frustumCulled = false;
    f.onBeforeRender = (r, _s, c) => { m.uniforms.uPx.value = r.getDrawingBufferSize(size).y * (c as THREE.PerspectiveCamera).projectionMatrix.elements[5] * 0.5; };
    this.group.add(f);
    return f;
  }
  private drops(n: number) {
    const seed = new Float32Array(n * 8), end = new Float32Array(n * 2), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random(), Math.random()]; seed.set([...s, ...s], i * 8); end[i * 2 + 1] = 1; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    const l = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; attribute float end; uniform float uTime, uRain; varying float vA; ${Outside.AIR}
        void main() { vec3 p = air( seed.xyz, 7.5 + seed.w * 2.5, uTime, vec3( 18., 8.5, 15. ) ); float ok = open( p ) * step( fract( seed.w * 5.7 ), uRain ); p.y += end * .42; p.x += end * .03;
          vA = ok * ( .18 + .4 * end ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1. ); if ( ok < .5 ) gl_Position = vec4( 2., 2., 2., 1. ); }`,
      fragmentShader: `uniform float uDay; varying float vA; void main() { gl_FragColor = vec4( mix( vec3( .55, .65, 1. ), vec3( .93, .97, 1. ), uDay ), vA ); }`,
    }));
    l.frustumCulled = false; l.visible = false;
    this.group.add(l);
    return l;
  }
  /* ----------------------------------------------------------------- vitre */
  /** reflet léger de la pièce, givre dans les angles, traits obliques, et l'eau qui coule quand il pleut */
  private glazing() {
    return new THREE.ShaderMaterial({
      uniforms: { uCube: this.cube, ...this.u }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec3 vP; void main() { vec4 w = modelMatrix * vec4( position, 1. ); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform samplerCube uCube; uniform float uRoom, uDay, uGrey, uRain, uWet, uCover, uTime; varying vec3 vP; ${NOISE}
        float run( vec2 p, float s ) { p *= s; float x = floor( p.x ), h = h21( vec2( x, s ) ), y = p.y * .5 + uTime * ( .12 + h * .22 ) + h * 9.; vec2 f = vec2( fract( p.x ) - .5 - ( h - .5 ) * .5 - sin( p.y * 2.4 + h * 20. ) * .08, fract( y ) - .5 );
          float drop = smoothstep( .11, .07, length( f * vec2( 1., 1.6 ) ) ), tail = smoothstep( .035, .015, abs( f.x ) ) * smoothstep( .0, .1, f.y ) * smoothstep( .5, .1, f.y ) * .5; return ( drop + tail ) * step( .35, h ); }
        void main() {
          vec3 v = normalize( vP - cameraPosition ), r = reflect( v, vec3( 0., 0., 1. ) ), c;
          if ( cameraPosition.z > ${SALON.z0.toFixed(1)} ) {
            vec3 lo = vec3( ${SALON.x0}., 0., ${SALON.z0}. ), hi = vec3( ${SALON.x1}., ${SALON.h}, ${SALON.z1}. );
            vec3 t = max( ( lo - vP ) / r, ( hi - vP ) / r ); float k = min( min( t.x, t.y ), t.z );
            c = textureCube( uCube, vP + r * k - vec3( 0., 2.1, 0. ) ).rgb;
          } else c = mix( horizon( uDay ), mix( vec3( .1, .14, .4 ), vec3( .4, .66, 1. ), uDay ), smoothstep( 0., .6, r.y ) );
          float f = .03 + .6 * pow( 1. - abs( v.z ), 5. ), pane = min( min( vP.x + 4., 4. - vP.x ), vP.y );
          float frost = smoothstep( .72, 1.1, vn( vP.xy * 9. ) * .45 + vn( vP.xy * 31. ) * .35 + exp( -pane * 5. ) * .7 ) * smoothstep( .2, .7, uCover );
          float s = fract( ( vP.x + vP.y * .45 ) / 2.2 ), streak = ( step( .2, s ) * step( s, .3 ) + step( .34, s ) * step( s, .365 ) ) * .045 * uRoom;
          float wet = max( uRain, uWet * .35 ), w = wet > .01 ? ( run( vP.xy, 5. ) + run( vP.xy + 3.3, 9. ) * .7 ) * wet : 0.;
          gl_FragColor = vec4( c * f + frost * vec3( .34, .36, .42 ) * ( .35 + .65 * uRoom ) + streak + w * mix( vec3( .2, .24, .4 ), vec3( .42, .48, .56 ), uDay ), f * .8 + frost * .4 + streak * .5 + w * .3 ); }`,
    });
  }
}
