/**
 * Cabine d'essayage de l'accueil : l'avatar tourne devant un disque coloré, sur fond clair.
 * Elle partage la carte graphique avec le salon, qui se charge pendant ce temps.
 */
import * as THREE from 'three';
import type { Body, Dressing } from './avatar.ts';
import type { Look } from './wardrobe.ts';

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private dressing: Dressing;
  private place: HTMLElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.5, 20);
  private spin = new THREE.Group();
  private rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private body: Body | null = null;
  private running = false;
  private last = 0;
  private turn = 0.35;
  private hand = 0;
  private wish = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(renderer: THREE.WebGLRenderer, dressing: Dressing, place: HTMLElement) {
    this.renderer = renderer; this.dressing = dressing; this.place = place;
    const key = new THREE.DirectionalLight(0xffffff, 1.5), rim = new THREE.DirectionalLight(0xffd3e6, 0.9);
    key.position.set(1.6, 2.6, 3.4); rim.position.set(-2.4, 2.2, -2.6);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.75, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
      fragmentShader: 'varying vec2 v; void main() { float r = length( v ); float shade = smoothstep( .42, .0, r ); gl_FragColor = vec4( vec3( .10, .09, .30 ), .5 * smoothstep( .75, .1, r ) + .0 * shade ); }',
    }));
    this.scene.add(key, rim, this.spin, spot);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { map: { value: this.rt.texture }, rect: { value: new THREE.Vector4() }, size: { value: new THREE.Vector2() }, on: { value: 0 } },
      vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }',
      fragmentShader: `uniform sampler2D map; uniform vec4 rect; uniform vec2 size; uniform float on;
        vec3 film( vec3 x ) { return x / max( 1., max( x.r, max( x.g, x.b ) ) ); }
        void main() {
          vec2 q = ( gl_FragCoord.xy - rect.xy ) / rect.zw, h = ( gl_FragCoord.xy - rect.xy - rect.zw * vec2( .5, .56 ) ) / rect.w;
          float d = length( h ), w = fwidth( d );
          vec3 back = mix( vec3( 246., 245., 253. ), mix( vec3( 255., 201., 74. ), vec3( 255., 95., 162. ), smoothstep( .3, -.3, h.y - h.x * .3 ) ), smoothstep( .36 + w, .36 - w, d ) ) / 255.;
          back = mix( back, vec3( 1. ), smoothstep( .006 + w, .006, abs( d - .4 ) ) );
          vec4 c = q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. ? vec4( 0. ) : texture2D( map, q ) * on;
          gl_FragColor = vec4( back * ( 1. - c.a ) + pow( film( c.rgb ), vec3( 1. / 2.2 ) ), 1. );
        }`,
    }));
    this.quad.frustumCulled = false;
    let id = -1, x = 0;
    place.addEventListener('pointerdown', (e) => { id = e.pointerId; x = e.clientX; place.setPointerCapture(id); this.hand = 1.6; });
    place.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; this.turn += (e.clientX - x) * 0.011; x = e.clientX; this.hand = 1.6; });
    for (const n of ['pointerup', 'pointercancel']) place.addEventListener(n, () => { id = -1; });
    place.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { this.turn += d * 0.35; this.hand = 1.6; e.preventDefault(); } });
  }
  /** Habille l'avatar présenté ; seul le dernier choix compte. */
  async show(look: Look) {
    const n = ++this.wish, body = await this.dressing.dress(look);
    if (n !== this.wish || !this.running) return;
    if (body !== this.body) {
      this.body?.root.removeFromParent();
      this.body = body;
      body.root.position.set(0, 0, 0); body.root.rotation.set(0, 0, 0);
      body.setPose('idle', 0);
      body.probe.up.value.setRGB(2.5, 2.45, 2.5); body.probe.down.value.setRGB(1.7, 1.6, 1.95);
      this.spin.add(body.root);
    }
  }
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.setSize(innerWidth, innerHeight, false);
    requestAnimationFrame(this.frame);
  }
  stop() {
    this.running = false; this.wish++;
    this.body?.root.removeFromParent();
    this.body = null;
    this.rt.dispose();
  }
  private frame = (now: number) => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (document.hidden) return;
    this.hand = Math.max(0, this.hand - dt);
    if (!this.hand && !this.calm) this.turn += dt * 0.55;
    this.spin.rotation.y = this.turn;
    this.spin.updateMatrixWorld();
    this.body?.update(dt);
    const r = this.renderer, size = r.getDrawingBufferSize(new THREE.Vector2()), u = this.quad.material.uniforms;
    if (Math.abs(size.x / size.y - innerWidth / innerHeight) > 0.01) { r.setSize(innerWidth, innerHeight, false); r.getDrawingBufferSize(size); }
    const k = size.y / innerHeight, b = this.place.getBoundingClientRect(), w = Math.max(4, Math.round(b.width * k)), h = Math.max(4, Math.round(b.height * k));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const tall = 1.95, d = tall / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.max(1, (0.55 * h) / w);
    this.camera.aspect = w / h;
    this.camera.position.set(0, 1.15, d); this.camera.lookAt(0, 0.89, 0);
    this.camera.updateProjectionMatrix();
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0); r.clear();
    if (this.body) r.render(this.scene, this.camera);
    r.setRenderTarget(null);
    u.on.value = this.body ? 1 : 0;
    u.rect.value.set(b.left * k, size.y - b.bottom * k, w, h);
    r.render(this.quad, this.flat);
  };
}
