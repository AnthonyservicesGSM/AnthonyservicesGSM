/** Compte à rebours en relief au-dessus de la cheminée. */
import * as THREE from 'three';
import type { Split } from '../core/clock.ts';
import { SEASON_DAYS } from '../core/clock.ts';
import { COUNTDOWN } from './layout.ts';
import { makeProbe, probeAt, probeMat, shared } from './shading.ts';

const DISPLAY = 'Marcellus, Georgia, serif';
const CELL_W = 96, CELL_H = 144;
export class Countdown {
  group = new THREE.Group();
  private fill = { value: 0 };
  private head: THREE.Sprite;
  private glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private from = Array<number>(9).fill(-1);
  private to = Array<number>(9).fill(-1);
  private mixv = Array<number>(9).fill(1);
  private pos: THREE.Vector4[];
  private uMix: { value: number[] };
  private labels: THREE.CanvasTexture;
  private labelKey = '';
  private shown = 0;

  constructor(glowTex: THREE.Texture) {
    const g = this.group;
    g.position.set(COUNTDOWN.x + 0.004, COUNTDOWN.y, COUNTDOWN.z);
    g.rotation.y = Math.PI / 2;
    const probe = makeProbe();
    probeAt({ x: COUNTDOWN.x + 0.4, y: COUNTDOWN.y, z: COUNTDOWN.z }, probe);
    const R = 0.73;
    // cadran émaillé bombé
    const dial = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0.05], [0.3, 0.049], [0.55, 0.045], [0.68, 0.036], [0.705, 0.03], [0.755, 0.03], [0.79, 0.022], [0.8, 0.008], [0.8, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 72).rotateX(Math.PI / 2),
      probeMat({ color: 0x0f1d1a, roughness: 0.24, metalness: 0.1, envMapIntensity: 1.1 }, probe));
    dial.castShadow = true;
    const track = new THREE.Mesh(new THREE.TorusGeometry(R, 0.0125, 10, 110), probeMat({ color: 0x4a3a20, roughness: 0.45, metalness: 0.9 }, probe));
    track.position.z = 0.032;
    // graduations : un repère par jour
    const tick = new THREE.InstancedMesh(new THREE.BoxGeometry(0.004, 0.03, 0.004), probeMat({ color: 0xc09345, roughness: 0.3, metalness: 1 }, probe), SEASON_DAYS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < SEASON_DAYS; i++) {
      const a = (i / SEASON_DAYS) * Math.PI * 2;
      tick.setMatrixAt(i, m.makeRotationZ(-a).setPosition(Math.sin(a) * 0.665, Math.cos(a) * 0.665, 0.038));
    }
    const ringMat = probeMat({ color: 0xe5ab45, roughness: 0.22, metalness: 1, envMapIntensity: 1.5, emissive: 0xffa030, emissiveIntensity: 0.55 }, probe, {
      uniforms: { uFill: this.fill }, head: 'uniform float uFill; varying vec3 vObj;', headVertex: 'varying vec3 vObj;', move: 'vObj = position;',
      tint: 'float turn = fract( atan( vObj.x, vObj.y ) / 6.2831853 + 1. ); if ( turn > uFill ) discard;',
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.024, 16, 160), ringMat);
    ring.position.z = 0.036;
    ring.castShadow = true;
    this.head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb860, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.head.scale.setScalar(0.34);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff9a3c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }));
    this.glow.position.z = 0.002;
    g.add(dial, track, tick, ring, this.head, this.glow);

    // chiffres : un seul maillage, défilement dans l'atlas 0-9
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `120px ${DISPLAY}`;
    for (let i = 0; i < 10; i++) x.fillText(String(i), i * CELL_W + CELL_W / 2 + 4, 114);
    const atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 4;
    this.pos = this.from.map(() => new THREE.Vector4());
    this.uMix = { value: this.mixv };
    const q = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1);
    q.index = pl.index; q.attributes.position = pl.attributes.position; q.attributes.uv = pl.attributes.uv;
    q.setAttribute('slot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 9 }, (_, i) => i), 1));
    q.instanceCount = 9;
    const digits = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uPos: { value: this.pos }, uFrom: { value: this.from }, uTo: { value: this.to }, uMix: this.uMix, uTime: shared.uTime }, transparent: true, depthWrite: false,
      vertexShader: `attribute float slot; uniform vec4 uPos[9]; uniform float uFrom[9], uTo[9], uMix[9]; varying vec2 vUv; varying vec3 vD;
        void main() { int i = int( slot + .5 ); vUv = uv; vD = vec3( uFrom[i], uTo[i], uMix[i] ); vec4 b = uPos[i]; gl_Position = projectionMatrix * modelViewMatrix * vec4( b.xy + position.xy * b.zw, .062, 1. ); }`,
      fragmentShader: `uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vD;
        float glyph( float d, vec2 u ) { float edge = smoothstep( 0., .16, u.y ) * smoothstep( 0., .08, 1. - u.y ); if ( d < -.5 || edge <= 0. ) return 0.; return texture2D( uAtlas, vec2( ( ( d + u.x ) * ${CELL_W}. + 4. ) / 1024., 1. - ( 1. - u.y ) * ${CELL_H}. / 256. ) ).a * edge; }
        void main() { float k = vD.z; k = k * k * ( 3. - 2. * k );
          float side = smoothstep( 0., .14, vUv.y ) * smoothstep( 0., .08, 1. - vUv.y );
          float a = vD.z >= 1. ? glyph( vD.y, vUv ) : glyph( vD.x, vUv - vec2( 0., k ) ) * ( 1. - k ) + glyph( vD.y, vUv + vec2( 0., 1. - k ) ) * k;
          vec3 c = mix( vec3( 1.5, .82, .3 ), vec3( 1.9, 1.5, .95 ), vUv.y );
          a *= vD.z >= 1. ? 1. : side; gl_FragColor = vec4( c * a, a ); }`,
    }));
    digits.frustumCulled = false; digits.renderOrder = 3;
    const lc = document.createElement('canvas'); lc.width = 512; lc.height = 512;
    this.labels = new THREE.CanvasTexture(lc); this.labels.colorSpace = THREE.SRGBColorSpace; this.labels.anisotropy = 4;
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.28), new THREE.MeshBasicMaterial({ map: this.labels, transparent: true, depthWrite: false, color: new THREE.Color(1.15, 1, 0.8) }));
    lab.position.z = 0.058; lab.renderOrder = 3;
    // poussière d'or
    const n = 60, sd = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) sd[i] = Math.random();
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute('seed', new THREE.BufferAttribute(sd, 3));
    const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uFill: this.fill, uPx: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 seed; uniform float uTime, uFill, uPx; varying float vA; void main() { float t = fract( uTime * ( .1 + seed.x * .12 ) + seed.y ); float turn = uFill * ( 1. - seed.z * seed.z * .55 ) + .004; float a = turn * 6.2831853 + ( t - .5 ) * .12;
        float r = .73 + ( seed.x - .5 ) * .05 + t * ( .04 + seed.x * .16 ); vec3 p = vec3( sin( a ) * r, cos( a ) * r + t * .09, .05 + t * .16 ); vA = sin( t * 3.14159 ) * ( .5 + .5 * sin( uTime * 6. + seed.y * 40. ) );
        vec4 v = modelViewMatrix * vec4( p, 1. ); gl_Position = projectionMatrix * v; gl_PointSize = max( 1.2, uPx * .011 * ( .5 + seed.x ) / -v.z ); }`,
      fragmentShader: `varying float vA; void main() { float d = length( gl_PointCoord - .5 ); gl_FragColor = vec4( vec3( 2.4, 1.35, .45 ) * vA * smoothstep( .5, .08, d ), 1. ); }`,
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
    const H = 0.61, W = (H * CELL_W) / CELL_H, h = 0.215, w = (h * CELL_W) / CELL_H;
    for (let i = 0; i < 3; i++) this.pos[i].set((i - (3 - nd) - (nd - 1) / 2) * W * 0.93, 0.16, W, H);
    const cx = [-0.31, 0, 0.31];
    for (let i = 0; i < 6; i++) this.pos[3 + i].set(cx[Math.floor(i / 2)] + (i % 2 ? 0.5 : -0.5) * w * 0.9, -0.285, w, h);
    const x = (this.labels.image as HTMLCanvasElement).getContext('2d')!;
    const px = (u: number) => 256 + (u / 1.28) * 512, py = (v: number) => 256 - (v / 1.28) * 512;
    x.clearRect(0, 0, 512, 512); x.fillStyle = '#f0d9a8'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (over) {
      x.font = `92px ${DISPLAY}`; x.fillText(year, 256, py(0.12));
      x.font = `44px ${DISPLAY}`; x.fillText('Bonne année', 256, py(-0.16));
    } else {
      x.font = `38px ${DISPLAY}`; x.fillText(s.days > 1 ? 'jours' : 'jour', 256, py(-0.11));
      x.font = `21px ${DISPLAY}`; ['heures', 'min', 's'].forEach((t, i) => x.fillText(t, px(cx[i]), py(-0.415)));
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
    const a = this.shown * Math.PI * 2;
    this.head.position.set(Math.sin(a) * 0.73, Math.cos(a) * 0.73, 0.075);
    this.head.material.opacity = 0.75 * light;
    this.glow.material.opacity = (0.2 + (over ? 0.12 : 0)) * light;
  }
}
