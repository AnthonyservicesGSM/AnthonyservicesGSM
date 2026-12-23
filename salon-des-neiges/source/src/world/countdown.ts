/** Compte à rebours : disque bleu nuit, anneau néon, grands chiffres blancs. */
import * as THREE from 'three';
import type { Split } from '../core/clock.ts';
import { SEASON_DAYS } from '../core/clock.ts';
import { COUNTDOWN } from './layout.ts';
import { makeProbe, probeAt, probeMat, shared } from './shading.ts';

const DISPLAY = '800 {}px Figtree, system-ui, sans-serif';
const font = (px: number) => DISPLAY.replace('{}', String(px));
const CELL_W = 100, CELL_H = 144, R = 0.725;
/** dégradé du néon : bleu, violet, rose, or */
const NEON = `vec3 neon( float t ) { vec3 a = vec3( .12, .42, 1.6 ), b = vec3( .95, .28, 1.5 ), c = vec3( 1.7, .3, .75 ), d = vec3( 1.7, 1., .25 );
  return t < .33 ? mix( a, b, t * 3. ) : t < .66 ? mix( b, c, t * 3. - 1. ) : mix( c, d, min( 1., t * 3. - 2. ) ); }`;
export class Countdown {
  group = new THREE.Group();
  private fill = { value: 0 };
  private light = { value: 1 };
  private from = Array<number>(9).fill(-1);
  private to = Array<number>(9).fill(-1);
  private mixv = Array<number>(9).fill(1);
  private pos: THREE.Vector4[];
  private labels: THREE.CanvasTexture;
  private labelKey = '';
  private shown = 0;

  constructor() {
    const g = this.group;
    g.position.set(COUNTDOWN.x + 0.004, COUNTDOWN.y, COUNTDOWN.z);
    g.rotation.y = Math.PI / 2;
    const probe = makeProbe();
    probeAt({ x: COUNTDOWN.x + 0.4, y: COUNTDOWN.y, z: COUNTDOWN.z }, probe);
    // halo coloré sur le mur blanc
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.ShaderMaterial({
      uniforms: { uFill: this.fill, uLight: this.light }, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
      fragmentShader: `uniform float uFill, uLight; varying vec2 vP; ${NEON} void main() { float r = length( vP ), t = fract( atan( vP.x, vP.y ) / 6.2831853 + 1. ), on = smoothstep( uFill + .03, uFill - .03, t ) * smoothstep( -.02, .02, t );
        if ( uFill > 1. ) on = 1.; float a = exp( -max( 0., r - .78 ) * 4.2 ) * smoothstep( 1.6, 1.1, r ) * .42 * uLight * mix( .12, 1., on ); vec3 c = neon( t ); gl_FragColor = vec4( c / max( c.r, max( c.g, c.b ) ), a ); }`,
    }));
    wash.position.z = 0.003; wash.renderOrder = 1;
    const dial = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0.045], [0.77, 0.045], [0.79, 0.04], [0.8, 0.028], [0.8, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 80).rotateX(Math.PI / 2), probeMat({ color: 0x10143c, roughness: 0.55 }, probe));
    dial.castShadow = true;
    // tube éteint, puis tube allumé par-dessus
    const track = new THREE.Mesh(new THREE.TorusGeometry(R, 0.021, 10, 120), probeMat({ color: 0x4b5496, roughness: 0.4 }, probe));
    track.position.z = 0.055;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.027, 12, 180), new THREE.ShaderMaterial({
      uniforms: { uFill: this.fill, uLight: this.light },
      vertexShader: `varying vec3 vObj; varying float vF; void main() { vObj = position; vec4 v = modelViewMatrix * vec4( position, 1. ); vF = abs( dot( normalize( normalMatrix * normal ), normalize( -v.xyz ) ) ); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform float uFill, uLight; varying vec3 vObj; varying float vF; ${NEON} void main() { float t = fract( atan( vObj.x, vObj.y ) / 6.2831853 + 1. ); if ( t > uFill ) discard;
        gl_FragColor = vec4( mix( neon( t ) * 1.5, vec3( 2.1 ), smoothstep( .75, 1., vF ) * .5 ) * ( .75 + .25 * uLight ), 1. ); }`,
    }));
    ring.position.z = 0.056;
    // un point par jour
    const tick = new THREE.InstancedMesh(new THREE.CircleGeometry(0.007, 10), new THREE.MeshBasicMaterial({ color: 0x8d97e0 }), SEASON_DAYS), m = new THREE.Matrix4();
    for (let i = 0; i < SEASON_DAYS; i++) { const a = (i / SEASON_DAYS) * Math.PI * 2; tick.setMatrixAt(i, m.makeTranslation(Math.sin(a) * 0.655, Math.cos(a) * 0.655, 0.0475)); }
    g.add(wash, dial, track, ring, tick);

    // chiffres : un seul maillage, défilement dans l'atlas 0-9
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = font(150);
    for (let i = 0; i < 10; i++) x.fillText(String(i), i * CELL_W + CELL_W / 2 + 4, 125, CELL_W - 6);
    const atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 4;
    this.pos = this.from.map(() => new THREE.Vector4());
    const q = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1);
    q.index = pl.index; q.attributes.position = pl.attributes.position; q.attributes.uv = pl.attributes.uv;
    q.setAttribute('slot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 9 }, (_, i) => i), 1));
    q.instanceCount = 9;
    const digits = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uPos: { value: this.pos }, uFrom: { value: this.from }, uTo: { value: this.to }, uMix: { value: this.mixv }, uLight: this.light }, transparent: true, depthWrite: false,
      vertexShader: `attribute float slot; uniform vec4 uPos[9]; uniform float uFrom[9], uTo[9], uMix[9]; varying vec2 vUv; varying vec3 vD; varying float vBig;
        void main() { int i = int( slot + .5 ); vUv = uv; vBig = step( slot, 2.5 ); vD = vec3( uFrom[i], uTo[i], uMix[i] ); vec4 b = uPos[i]; gl_Position = projectionMatrix * modelViewMatrix * vec4( b.xy + position.xy * b.zw, .05, 1. ); }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform float uLight; varying vec2 vUv; varying vec3 vD; varying float vBig;
        float glyph( float d, vec2 u ) { float edge = step( 0., u.y ) * step( u.y, 1. ); if ( d < -.5 || edge <= 0. ) return 0.; return texture2D( uAtlas, vec2( ( ( d + u.x ) * ${CELL_W}. + 4. ) / 1024., 1. - ( 1. - u.y ) * ${CELL_H}. / 256. ) ).a; }
        void main() { float k = vD.z; k = k * k * ( 3. - 2. * k );
          float side = smoothstep( 0., .14, vUv.y ) * smoothstep( 0., .08, 1. - vUv.y );
          float a = vD.z >= 1. ? glyph( vD.y, vUv ) : ( glyph( vD.x, vUv - vec2( 0., k ) ) * ( 1. - k ) + glyph( vD.y, vUv + vec2( 0., 1. - k ) ) * k ) * side;
          gl_FragColor = vec4( mix( vec3( 1.08, 1.12, 1.25 ), vec3( 1.25 ), vBig ) * ( .7 + .3 * uLight ), a ); }`,
    }));
    digits.frustumCulled = false; digits.renderOrder = 3;
    const lc = document.createElement('canvas'); lc.width = 512; lc.height = 512;
    this.labels = new THREE.CanvasTexture(lc); this.labels.colorSpace = THREE.SRGBColorSpace; this.labels.anisotropy = 4;
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.28), new THREE.MeshBasicMaterial({ map: this.labels, transparent: true, depthWrite: false }));
    lab.position.z = 0.0495; lab.renderOrder = 3;
    // étincelles qui suivent la tête de l'anneau
    const n = 40, sd = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) sd[i] = Math.random();
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute('seed', new THREE.BufferAttribute(sd, 3));
    const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uFill: this.fill, uPx: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 seed; uniform float uTime, uFill, uPx; varying float vA; varying vec3 vC; ${NEON} void main() { float t = fract( uTime * ( .1 + seed.x * .12 ) + seed.y ), turn = min( uFill, 1. ) * ( 1. - seed.z * seed.z * .3 ) + .004, a = turn * 6.2831853 + ( t - .5 ) * .12;
        float r = ${R} + ( seed.x - .5 ) * .05 + t * ( .04 + seed.x * .14 ); vec3 p = vec3( sin( a ) * r, cos( a ) * r + t * .07, .07 + t * .14 ); vA = sin( t * 3.14159 ); vC = neon( turn );
        vec4 v = modelViewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = max( 1.2, uPx * .012 * ( .5 + seed.x ) / -v.z ); }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vC * 1.4, vA * smoothstep( .5, .3, d ) ); }`,
    }));
    dust.frustumCulled = false; dust.renderOrder = 6;
    dust.onBeforeRender = (r) => { (dust.material as THREE.ShaderMaterial).uniforms.uPx.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
    g.add(digits, lab, dust);
  }

  /** Place les chiffres selon le nombre de jours ; redessine les libellés si besoin. */
  private layout(s: Split, over: boolean, year: string) {
    const nd = s.days >= 100 ? 3 : s.days >= 10 ? 2 : 1;
    const key = `${nd}|${s.days > 1}|${over}|${year}`;
    if (key === this.labelKey) return nd;
    this.labelKey = key;
    const H = 0.6, W = (H * CELL_W) / CELL_H, h = 0.262, w = (h * CELL_W) / CELL_H, step = 0.158;
    for (let i = 0; i < 3; i++) this.pos[i].set((i - (3 - nd) - (nd - 1) / 2) * W * 0.9, 0.235, W, H);
    const cx = [-0.375, 0, 0.375];
    for (let i = 0; i < 6; i++) this.pos[3 + i].set(cx[Math.floor(i / 2)] + (i % 2 ? 0.5 : -0.5) * step, -0.235, w, h);
    const x = (this.labels.image as HTMLCanvasElement).getContext('2d')!;
    const px = (u: number) => 256 + (u / 1.28) * 512, py = (v: number) => 256 - (v / 1.28) * 512;
    x.clearRect(0, 0, 512, 512); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (over) {
      x.font = font(150); x.fillText(year, 256, py(0.1), 440);
      x.font = font(50); x.fillStyle = '#ffc94a'; x.fillText('Bonne année', 256, py(-0.24));
    } else {
      x.font = font(46); x.fillStyle = '#ffc94a'; x.fillText(s.days > 1 ? 'jours' : 'jour', 256, py(-0.055));
      x.font = font(26); x.fillStyle = '#b9c2ff'; ['heures', 'min', 's'].forEach((t, i) => x.fillText(t, px(cx[i]), py(-0.405)));
      x.fillStyle = '#ff5fa2';
      for (const u of [-0.1875, 0.1875]) for (const v of [-0.195, -0.275]) { x.beginPath(); x.arc(px(u), py(v), 6.5, 0, 7); x.fill(); }
    }
    this.labels.needsUpdate = true;
    return nd;
  }

  update(dt: number, s: Split, progress: number, over: boolean, year: string, light: number) {
    const nd = this.layout(s, over, year);
    const two = (n: number) => [Math.floor(n / 10), n % 10];
    const d = [Math.floor(s.days / 100) % 10, Math.floor(s.days / 10) % 10, s.days % 10].map((v, i) => (i < 3 - nd ? -1 : v));
    const all = over ? Array<number>(9).fill(-1) : [...d, ...two(s.hours), ...two(s.minutes), ...two(s.seconds)];
    all.forEach((v, i) => {
      if (v !== this.to[i]) { this.from[i] = this.to[i]; this.to[i] = v; this.mixv[i] = 0; }
      this.mixv[i] = Math.min(1, this.mixv[i] + dt / 0.42);
    });
    // l'anneau se remplit doucement à l'arrivée, puis suit le temps réel
    this.shown += (progress - this.shown) * Math.min(1, dt * 1.6);
    if (Math.abs(progress - this.shown) < 0.0004) this.shown = progress;
    this.fill.value = progress >= 1 && this.shown > 0.995 ? 1.01 : this.shown;
    this.light.value = light;
  }
}
