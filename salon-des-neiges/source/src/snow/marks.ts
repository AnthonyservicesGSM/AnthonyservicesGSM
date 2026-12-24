/** Traces qui s'effacent en 6 s, et les deux carrés à dessin (sable et neige). */
import * as THREE from 'three';
import { vault } from '../core/vault.ts';
import { groundAt, SAND, SLATE } from '../world/layout.ts';
import { shared, SUN } from '../world/shading.ts';

export const LIFE = 6, SIZE = 768;
const MAX = 220;
export const PADS = { sable: SAND, neige: SLATE } as const;
export type Pad = keyof typeof PADS;
export type Print = 'shoe' | 'paw' | 'trail';
/** intensité d'une trace selon son âge : nette 4 s, puis elle s'efface ; rien après 6 s */
export const wear = (age: number) => (age < 0 || age >= LIFE ? 0 : age < 4 ? 1 : 1 - (age - 4) / (LIFE - 4));
/** point du jardin → pixel du dessin */
export const toPixel = (pad: Pad, x: number, z: number) => { const r = PADS[pad]; return { x: ((x - r.x0) / (r.x1 - r.x0)) * SIZE, y: ((z - r.z0) / (r.z1 - r.z0)) * SIZE }; };

// couleur × 2 × fond : 0,5 ne change rien, moins creuse, plus éclaire ; juste de jour comme de nuit
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const TINT = 'vec3 tint( float sand ) { return mix( vec3( .74, .82, .99 ), vec3( .8, .73, .66 ), sand ); }';

export class Marks {
  readonly group = new THREE.Group();
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private box = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private more = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private n = 0;
  private now = { value: 0 };
  private last = new Map<string, { x: number; z: number }>();
  readonly boards: Record<Pad, Board>;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.instanceCount = MAX;
    for (let i = 0; i < MAX; i++) this.more.setX(i, -99);
    for (const [k, a] of [['at', this.at], ['box', this.box], ['more', this.more]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...BLEND, uniforms: { uNow: this.now },
      vertexShader: `attribute vec4 at, box, more; uniform float uNow; varying vec2 v; varying float vA, vKind, vSand;
        void main() { float age = uNow - more.x; vA = age < 0. ? 0. : 1. - smoothstep( 4., ${LIFE}., age ); vKind = box.z; vSand = box.w; v = position.xz * 2.;
          vec2 q = position.xz * box.xy; float c = cos( at.w ), s = sin( at.w ); vec2 r = vec2( q.x * c + q.y * s, -q.x * s + q.y * c );
          vec3 p = at.xyz + vec3( r.x, .022 + r.x * more.y + r.y * more.z, r.y );
          gl_Position = vA > 0. ? projectionMatrix * viewMatrix * vec4( p, 1. ) : vec4( 2., 2., 2., 1. ); }`,
      fragmentShader: `varying vec2 v; varying float vA, vKind, vSand; ${TINT}
        float el( vec2 p, vec2 c, vec2 r ) { return length( ( p - c ) / r ) - 1.; }
        void main() { float d; vec2 p = v;
          if ( vKind < .5 ) { d = min( el( p, vec2( 0., .36 ), vec2( .72, .56 ) ), el( p, vec2( 0., -.6 ), vec2( .54, .34 ) ) ); d = min( d, max( abs( p.x ) / .4 - 1., abs( p.y + .2 ) / .42 - 1. ) ); }
          else if ( vKind < 1.5 ) { d = el( p, vec2( 0., -.3 ), vec2( .5, .42 ) ); for ( int i = 0; i < 4; i ++ ) { float a = float( i ) - 1.5; d = min( d, el( p, vec2( a * .42, .5 - a * a * .12 ), vec2( .19, .26 ) ) ); } }
          else d = abs( p.x ) / .92 - 1.;
          float w = fwidth( d ) + .06, k = ( 1. - smoothstep( -w, w, d ) ) * vA;
          float tread = vKind < .5 ? .86 + .14 * step( .5, fract( p.y * 4.5 ) ) : 1.;
          gl_FragColor = vec4( .5 * mix( vec3( 1. ), tint( vSand ) * tread, k * ( vKind > 1.5 ? .55 : .9 ) ), 1. ); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 2;
    this.boards = { sable: new Board('sable'), neige: new Board('neige') };
    this.group.add(m, this.boards.sable.mesh, this.boards.neige.mesh);
  }
  update(dt: number) { this.now.value += dt; for (const b of Object.values(this.boards)) b.update(); }
  /** nombre de traces encore visibles */
  get visible() { let c = 0; for (let i = 0; i < MAX; i++) if (wear(this.now.value - this.more.getX(i)) > 0) c++; return c; }
  add(kind: Print, x: number, z: number, turn: number, w: number, l: number, sand: boolean) {
    const i = this.n; this.n = (i + 1) % MAX; const e = 0.12;
    this.at.setXYZW(i, x, groundAt(x, z), z, turn); this.box.setXYZW(i, w, l, kind === 'shoe' ? 0 : kind === 'paw' ? 1 : 2, sand ? 1 : 0);
    this.more.setXYZW(i, this.now.value, (groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e), (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e), 0);
    this.at.needsUpdate = this.box.needsUpdate = this.more.needsUpdate = true;
  }
  /** appelle `f` tous les `gap` mètres parcourus */
  every(id: string, x: number, z: number, gap: number, f: (turn: number) => void) {
    const o = this.last.get(id), d = o ? Math.hypot(x - o.x, z - o.z) : 9;
    if (d < gap) return; this.last.set(id, { x, z }); if (o && d < gap * 4) f(Math.atan2(x - o.x, z - o.z));
  }
}

/** un carré à dessin : le doigt creuse, la gomme rebouche */
export class Board {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly pad: Pad;
  dirty = false;
  private canvas = document.createElement('canvas');
  private pen: CanvasRenderingContext2D;
  private map: THREE.CanvasTexture;
  constructor(pad: Pad) {
    this.pad = pad; const r = PADS[pad], c = this.canvas; c.width = c.height = SIZE;
    this.pen = c.getContext('2d')!; this.pen.fillStyle = '#000'; this.pen.fillRect(0, 0, SIZE, SIZE); this.pen.lineCap = this.pen.lineJoin = 'round';
    this.map = new THREE.CanvasTexture(c); this.map.generateMipmaps = false; this.map.minFilter = THREE.LinearFilter;
    const s = new THREE.Vector2(SUN.x, -SUN.z).normalize();
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      ...BLEND, uniforms: { uMap: { value: this.map }, uCover: shared.uCover },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uCover; varying vec2 v; ${TINT}
        void main() { vec2 e = vec2( ${s.x.toFixed(3)}, ${s.y.toFixed(3)} ) * ${(3.5 / SIZE).toFixed(5)};
          float h = texture2D( uMap, v ).r, k = ${pad === 'neige' ? 'smoothstep( .2, .55, uCover )' : '1.'}, rel = texture2D( uMap, v - e ).r - texture2D( uMap, v + e ).r;
          // fond creusé, bord éclairé d'un côté et ombré de l'autre
          vec3 c = mix( vec3( 1. ), tint( ${pad === 'sable' ? '1.' : '0.'} ), h * .95 ) * ( 1. + rel * ( rel > 0. ? .12 : .3 ) );
          gl_FragColor = vec4( .5 * mix( vec3( 1. ), c, k ), 1. ); }`,
    }));
    this.mesh.position.set((r.x0 + r.x1) / 2, 0.014, (r.z0 + r.z1) / 2); this.mesh.renderOrder = 1; this.mesh.visible = false;
  }
  private empty = true;
  update() { this.mesh.visible = !this.empty && (this.pad === 'sable' || shared.uCover.value > 0.2); }
  /** trait d'un point à l'autre, en mètres dans le jardin ; épaisseur en mètres */
  line(a: { x: number; z: number }, b: { x: number; z: number }, thick: number, rub: boolean) {
    const p = this.pen, u = toPixel(this.pad, a.x, a.z), v = toPixel(this.pad, b.x, b.z), k = SIZE / 4, t = (w: number, c: string) => { p.lineWidth = w * k; p.strokeStyle = c; p.beginPath(); p.moveTo(u.x, u.y); p.lineTo(v.x + 0.01, v.y); p.stroke(); };
    if (rub) { p.globalCompositeOperation = 'source-over'; t(thick, '#000'); } else { p.globalCompositeOperation = 'lighten'; t(thick * 1.35, '#4a4a4a'); t(thick * 1.12, '#9a9a9a'); t(thick * 0.86, '#fff'); this.empty = false; }
    this.map.needsUpdate = true; this.dirty = true;
  }
  clear() { const p = this.pen; p.globalCompositeOperation = 'source-over'; p.fillStyle = '#000'; p.fillRect(0, 0, SIZE, SIZE); this.empty = true; this.map.needsUpdate = true; this.dirty = true; }
  get blank() { return this.empty; }
  async save() {
    this.dirty = false;
    if (this.empty) { await vault.drop('objets', `dessin-${this.pad}`); return; }
    const b = await new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, 'image/png')); if (!b) throw new Error('dessin vide');
    await vault.put('objets', `dessin-${this.pad}`, await b.arrayBuffer());
  }
  async load() {
    const d = await vault.get<ArrayBuffer>('objets', `dessin-${this.pad}`); if (!d || !this.empty) return;
    const url = URL.createObjectURL(new Blob([d], { type: 'image/png' })), i = new Image(); i.src = url;
    try { await i.decode(); if (!this.empty) return; this.pen.globalCompositeOperation = 'source-over'; this.pen.drawImage(i, 0, 0, SIZE, SIZE); this.empty = false; this.map.needsUpdate = true; } finally { URL.revokeObjectURL(url); }
  }
}
