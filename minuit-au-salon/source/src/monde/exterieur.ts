import * as THREE from 'three';
import { BAIE, SALON } from '../noyau/plan';
import { hasard } from '../noyau/outils';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const temps = { value: 0 };
/** Éclat des feux d'artifice, partagé par la neige et le ciel. */
export const eclat = { value: new THREE.Color(0, 0, 0) };
/** luminosité du paysage : baisse pendant les feux d'artifice pour qu'ils ressortent */
export const nuit = { value: 1 };
const FINN = '\ngl_FragColor.rgb *= nuit;' + FIN;

/** Décor derrière la baie : ciel étoilé, lune, montagnes, forêt enneigée, neige qui tombe. */
export function creerExterieur(foret: THREE.Texture, normaleNeige: THREE.Texture, flocons: number): { groupe: THREE.Group; flocons: THREE.Points } {
  const g = new THREE.Group();
  const r = hasard(12);

  const ciel = new THREE.Mesh(
    new THREE.SphereGeometry(140, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { t: temps, eclat, nuit },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 d; uniform float t; uniform vec3 eclat; uniform float nuit;
      float h2( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*(3.0-2.0*f); return mix( mix( h2(i), h2(i+vec2(1,0)), f.x ), mix( h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x ), f.y ); }
      void main(){
        vec3 v = normalize( d ); float y = max( v.y, 0.0 );
        vec3 c = mix( vec3( 0.055, 0.085, 0.2 ), vec3( 0.006, 0.012, 0.045 ), pow( y, 0.55 ) );
        c += vec3( 0.11, 0.075, 0.1 ) * exp( -y * 11.0 );
        // étoiles
        vec2 p = vec2( atan( v.x, -v.z ) * 60.0, asin( v.y ) * 60.0 ); vec2 i = floor( p ), f = fract( p ) - 0.5;
        float s = h2( i ); vec2 o = ( vec2( h2( i + 3.0 ), h2( i + 7.0 ) ) - 0.5 ) * 0.6;
        c += smoothstep( 0.93, 1.0, s ) * smoothstep( 0.11, 0.0, length( f - o ) ) * ( 0.65 + 0.35 * sin( t * 2.0 + s * 90.0 ) ) * smoothstep( 0.03, 0.2, y ) * vec3( 0.9, 0.95, 1.1 );
        // voile d'aurore, très discret
        float a = n2( vec2( p.x * 0.05 + t * 0.012, t * 0.03 ) );
        float bande = exp( -pow( ( v.y - 0.25 - a * 0.12 ) * 9.0, 2.0 ) );
        c += vec3( 0.02, 0.13, 0.1 ) * bande * n2( vec2( p.x * 0.4 + t * 0.06, p.y * 0.05 ) );
        // lune
        vec3 L = normalize( vec3( 0.21, 0.27, -1.0 ) ); float q = acos( clamp( dot( v, L ), -1.0, 1.0 ) );
        float mer = n2( ( v.xy - L.xy ) * 60.0 ) * 0.3 + n2( ( v.xy - L.xy ) * 130.0 ) * 0.12;
        c += vec3( 1.5, 1.42, 1.25 ) * ( 1.0 - mer ) * smoothstep( 0.036, 0.0335, q ) + vec3( 0.2, 0.24, 0.36 ) * exp( -q * 9.0 );
        c += eclat * exp( -y * 2.0 ) * 0.22;
        gl_FragColor = vec4( c, 1.0 ); ${FINN} }`,
    }),
  );
  ciel.renderOrder = -10;
  g.add(ciel);

  // Montagnes : une bande de relief lointaine
  const mont = new THREE.PlaneGeometry(220, 30, 160, 1);
  const p = mont.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i <= 160; i++) {
    const x = p.getX(i);
    p.setY(i, 7 + Math.abs(Math.sin(x * 0.05)) * 8 + Math.sin(x * 0.17 + 1) * 2.4 + Math.sin(x * 0.53) * 1 + r() * 0.7);
    p.setY(i + 161, -3);
  }
  const montagnes = new THREE.Mesh(mont, new THREE.ShaderMaterial({
    uniforms: { eclat, nuit },
    vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 q; uniform vec3 eclat; uniform float nuit; void main(){ vec3 c = mix( vec3( 0.05, 0.075, 0.16 ), vec3( 0.13, 0.17, 0.3 ), smoothstep( 1.0, 14.0, q.y + sin( q.x * 0.9 ) * 1.4 + sin( q.x * 2.3 ) * 0.7 ) ); gl_FragColor = vec4( c + eclat * 0.06, 1.0 ); ${FINN} }`,
  }));
  montagnes.position.set(0, 0, -95);
  montagnes.renderOrder = -9;
  g.add(montagnes);

  // Sol enneigé, éclairé par la lune et par la lumière qui sort du salon
  const sol = new THREE.PlaneGeometry(150, 90, 100, 60).rotateX(-Math.PI / 2);
  const ps = sol.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ps.count; i++) {
    const x = ps.getX(i), z = ps.getZ(i) - 50.2;
    const loin = Math.min(1, Math.max(0, (-z - 7) / 14));
    ps.setY(i, -0.1 + loin * (0.7 + Math.sin(x * 0.18) * 0.5 + Math.sin(z * 0.23 + x * 0.07) * 0.5));
  }
  sol.computeVertexNormals();
  const neige = new THREE.Mesh(sol, new THREE.ShaderMaterial({
    uniforms: { nrm: { value: normaleNeige }, eclat, nuit },
    vertexShader: 'varying vec3 w; varying vec3 n; void main(){ vec4 q = modelMatrix * vec4( position, 1.0 ); w = q.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `varying vec3 w; varying vec3 n; uniform sampler2D nrm; uniform vec3 eclat; uniform float nuit;
    void main(){
      vec3 t = texture2D( nrm, w.xz * 0.22 ).xyz * 2.0 - 1.0; vec3 N = normalize( n + vec3( t.x, 0.0, -t.y ) * 0.9 );
      float lune = max( dot( N, normalize( vec3( 0.21, 0.4, -1.0 ) ) ), 0.0 );
      vec3 c = vec3( 0.035, 0.06, 0.15 ) + vec3( 0.13, 0.18, 0.32 ) * lune;
      // rectangle chaud projeté par la baie
      float dz = -5.2 - w.z; float bord = 0.5 + dz * 0.35;
      float lx = smoothstep( 4.0 + bord, 4.0 - bord * 0.6, abs( w.x ) );
      c += vec3( 0.75, 0.4, 0.17 ) * lx * exp( -dz * 0.3 ) * ( 0.55 + 0.45 * max( dot( N, normalize( vec3( 0.0, 0.6, 1.0 ) ) ), 0.0 ) );
      float pail = fract( sin( dot( floor( w.xz * 70.0 ), vec2( 12.98, 78.2 ) ) ) * 43758.5 ); c += step( 0.9975, pail ) * vec3( 0.4, 0.45, 0.6 ) * exp( -dz * 0.12 );
      c += eclat * 0.13 * ( 0.4 + 0.6 * N.y );
      float brume = smoothstep( 14.0, 85.0, -w.z ); c = mix( c, vec3( 0.075, 0.1, 0.2 ), brume );
      gl_FragColor = vec4( c, 1.0 ); ${FINN} }`,
  }));
  neige.position.set(0, 0, -50.2);
  g.add(neige);

  // Forêt : panneaux instanciés, dessinés en une seule fois (version simplifiée des arbres lointains)
  const places: [number, number, number, number][] = [];
  const rang = (n: number, z0: number, z1: number, larg: number, h0: number, h1: number, vide: number) => {
    for (let i = 0; i < n; i++) {
      const z = z0 + (z1 - z0) * r();
      let x = (r() - 0.5) * larg;
      if (Math.abs(x - 1) < vide) x += Math.sign(x - 1 || 1) * vide;
      places.push([x, z, h0 + (h1 - h0) * r(), Math.floor(r() * 3)]);
    }
  };
  rang(90, -70, -48, 120, 7, 13, 0);
  rang(46, -46, -28, 70, 6, 10, 2.5);
  rang(20, -26, -15, 34, 4.5, 7.5, 3.6);
  places.push([-6.4, -11.5, 6.2, 0], [7.6, -10.5, 5.2, 1], [-3.2, -13.5, 4.2, 2], [4.9, -14, 5, 0]);
  places.sort((a, b) => a[1] - b[1]);
  const quad = new THREE.PlaneGeometry(0.5, 1).translate(0, 0.5, 0);
  const arbres = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
    uniforms: { map: { value: foret }, eclat, nuit },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 u; varying float z; varying float h; void main(){ vec4 q = modelMatrix * instanceMatrix * vec4( position, 1.0 );
      u = vec2( ( uv.x + instanceColor.r ) / 3.0, uv.y ); z = -q.z; h = uv.y; gl_Position = projectionMatrix * viewMatrix * q; }`.replace('varying float h;', 'varying float h;'),
    fragmentShader: `varying vec2 u; varying float z; varying float h; uniform sampler2D map; uniform vec3 eclat; uniform float nuit;
      void main(){ vec4 q = texture2D( map, u ); if ( q.a < 0.42 ) discard;
      vec3 c = q.rgb * vec3( 0.34, 0.44, 0.78 ) * 0.85;
      c += q.rgb * vec3( 0.7, 0.34, 0.12 ) * exp( -( z - 7.0 ) * 0.28 ) * ( 1.0 - h * 0.5 );
      c += q.rgb * eclat * 0.3 * h;
      c = mix( c, vec3( 0.07, 0.095, 0.19 ), smoothstep( 12.0, 78.0, z ) * 0.92 );
      gl_FragColor = vec4( c, 1.0 ); ${FINN} }`,
  }), places.length);
  const m = new THREE.Matrix4();
  places.forEach(([x, z, h, v], i) => {
    m.makeScale(h * (r() > 0.5 ? 1 : -1), h, 1).setPosition(x, -0.25 + Math.min(1, Math.max(0, (-z - 8) / 14)) * 0.5, z);
    arbres.setMatrixAt(i, m);
    arbres.setColorAt(i, new THREE.Color(v, 0, 0));
  });
  arbres.frustumCulled = false;
  g.add(arbres);

  // Neige qui tombe : entièrement calculée par la carte graphique
  const n = flocons, pos = new Float32Array(n * 3), al = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    pos.set([(r() - 0.5) * 26, r() * 11, -5.6 - Math.pow(r(), 1.5) * 24], i * 3);
    al.set([r(), 0.5 + r()], i * 2);
  }
  const gf = new THREE.BufferGeometry();
  gf.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gf.setAttribute('al', new THREE.BufferAttribute(al, 2));
  const pts = new THREE.Points(gf, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: temps, eclat, nuit, dpr: { value: 1 } },
    vertexShader: `attribute vec2 al; uniform float t, dpr; varying float a; void main(){
      vec3 p = position; p.y = mod( p.y - t * ( 0.55 + al.y * 0.5 ), 11.0 ) - 0.1;
      p.x += sin( t * 0.6 * al.y + al.x * 40.0 ) * 0.35; p.z = min( p.z + cos( t * 0.5 + al.x * 30.0 ) * 0.2, -5.45 );
      vec4 q = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * q;
      gl_PointSize = dpr * ( 14.0 + 20.0 * al.x ) * al.y / -q.z * 1.6; a = 0.85 * smoothstep( 32.0, 6.0, -q.z ); }`,
    fragmentShader: `varying float a; uniform vec3 eclat; uniform float nuit; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 0.72, 0.78, 0.95 ) + eclat * 0.3, a * smoothstep( 0.5, 0.1, d ) ); ${FINN} }`,
  }));
  pts.frustumCulled = false;
  g.add(pts);
  return { groupe: g, flocons: pts };
}

/** Menuiseries noires fines + vitrage : transparence réelle, reflet du salon, givre dans les angles. */
export function creerBaie(noir: THREE.Material): { groupe: THREE.Group; verre: THREE.ShaderMaterial } {
  const g = new THREE.Group();
  const z = SALON.z0 - 0.12;
  const barres: [number, number, number, number, number, number][] = [];
  const e = 0.05;
  const mx = [BAIE.x0 + e / 2, -2.35, -0.7, 0.95, BAIE.porteX0, BAIE.x1 - e / 2];
  for (const x of mx) barres.push([x, BAIE.h / 2, z, e, BAIE.h, 0.09]);
  for (const y of [e / 2, 3.0, BAIE.h - e / 2]) barres.push([0, y, z, BAIE.x1 - BAIE.x0, e, 0.09]);
  // porte coulissante : cadre avancé, rail et poignée
  const px = (BAIE.porteX0 + BAIE.porteX1) / 2;
  barres.push([BAIE.porteX0 + 0.07, 1.5, z + 0.07, 0.05, 2.95, 0.04], [BAIE.porteX1 - 0.08, 1.5, z + 0.07, 0.05, 2.95, 0.04]);
  barres.push([px, 0.07, z + 0.07, 1.3, 0.06, 0.04], [px, 2.94, z + 0.07, 1.3, 0.06, 0.04], [px - 0.5, 1.05, z + 0.115, 0.022, 0.42, 0.03]);
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), noir, barres.length);
  const m = new THREE.Matrix4();
  barres.forEach((b, i) => im.setMatrixAt(i, m.makeScale(b[3], b[4], b[5]).setPosition(b[0], b[1], b[2])));
  im.computeBoundingSphere();
  g.add(im);

  const verre = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { env: { value: null }, force: { value: 1 }, centre: { value: new THREE.Vector3(-0.5, 1.7, 0.3) } },
    vertexShader: 'varying vec3 w; varying vec2 u; void main(){ vec4 q = modelMatrix * vec4( position, 1.0 ); w = q.xyz; u = uv; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `varying vec3 w; varying vec2 u; uniform samplerCube env; uniform vec3 centre; uniform float force;
      float h2( vec2 p ){ return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float n2( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f*f*(3.0-2.0*f); return mix( mix( h2(i), h2(i+vec2(1,0)), f.x ), mix( h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x ), f.y ); }
      void main(){
        vec3 v = normalize( w - cameraPosition ); vec3 r = vec3( v.x, v.y, abs( v.z ) );
        vec3 a = vec3( -6.0, 0.0, -5.0 ), b = vec3( 6.0, 5.5, 5.0 ); vec3 p = clamp( w, a + 0.01, b - 0.01 );
        vec3 t = max( ( a - p ) / r, ( b - p ) / r ); vec3 d = p + r * min( min( t.x, t.y ), t.z ) - centre;
        float f = 0.05 + 0.95 * pow( 1.0 - abs( v.z ), 5.0 );
        vec3 c = textureCube( env, d ).rgb * f * 1.5 * force;
        // givre dans les angles de chaque vitre
        vec2 k = abs( u - 0.5 ) * 2.0; float bas = 1.0 - u.y;
        float g = pow( k.x, 5.0 ) * bas + pow( bas, 7.0 ) * 0.8; g *= 0.45 + 0.9 * n2( w.xy * 9.0 ) * n2( w.xy * 31.0 + 4.0 ) * 2.0;
        g = clamp( g, 0.0, 0.62 );
        gl_FragColor = vec4( c + vec3( 0.3, 0.35, 0.46 ) * g, clamp( g + f * 0.4, 0.0, 0.9 ) );
        ${FIN} }`,
  });
  const vitres: [number, number, number, number, number][] = [];
  const xs = [BAIE.x0, -2.35, -0.7, 0.95, BAIE.porteX0, BAIE.x1];
  for (let i = 0; i < 5; i++) {
    const l = xs[i + 1] - xs[i];
    vitres.push([(xs[i] + xs[i + 1]) / 2, 1.5, l, 3, i === 4 ? z + 0.07 : z], [(xs[i] + xs[i + 1]) / 2, 3.65, l, 1.3, z]);
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  vitres.forEach(([x, y, l, h, zz], i) => {
    pos.push(x - l / 2, y - h / 2, zz, x + l / 2, y - h / 2, zz, x + l / 2, y + h / 2, zz, x - l / 2, y + h / 2, zz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const gv = new THREE.BufferGeometry();
  gv.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  gv.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  gv.setIndex(idx);
  const mv = new THREE.Mesh(gv, verre);
  mv.renderOrder = 5;
  mv.name = 'verre';
  g.add(mv);
  return { groupe: g, verre };
}
