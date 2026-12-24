/** Assemble le monde, le joueur et les règles du salon. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import type { UI } from './ui/ui.ts';
import type { Settings, Store } from './core/store.ts';
import { CARD_COLORS, SLOTS, makeBackup, readBackup, type Wish, type WishBook } from './core/wishes.ts';
import { FINALE, finaleAt, parseTarget, seasonDay, seasonProgress, split, sunlight, type Clock, type FinaleState } from './core/clock.ts';
import { Assets } from './core/assets.ts';
import { detect, Governor, PROFILES, type Level } from './core/quality.ts';
import { Input } from './core/input.ts';
import { Physics } from './core/physics.ts';
import { Proximity, type Key, type PanelView } from './core/proximity.ts';
import { Sound, type Floor } from './core/audio.ts';
import { BAY, byId, distanceTo, FIREPLACE, isOut, PIANO, PLAQUE, SALON, SAND, SOFA, START, STATION, TABLE, TERRACE, TREE } from './world/layout.ts';
import { KINDS, Weather, WEATHER_NAMES, type Kind } from './core/weather.ts';
import { SlidingDoor } from './world/door.ts';
import { setDoor } from './cat/nav.ts';
import { LIGHTS } from './world/lighting-data.ts';
import { setTaps, shared, SKY_DAY, SKY_NIGHT } from './world/shading.ts';
import { AnimeEffect } from './world/anime.ts';
import { loadHouse } from './world/house.ts';
import { Outside } from './world/outside.ts';
import { Fire } from './world/fire.ts';
import { Countdown } from './world/countdown.ts';
import { decor, glowTexture, INSTAGRAM } from './world/decor.ts';
import { shownOn, slots, Tree } from './tree/tree.ts';
import { Train } from './tree/train.ts';
import { Fireworks } from './tree/fireworks.ts';
import { Player } from './player/player.ts';
import { Dressing, type Gesture } from './player/avatar.ts';
import { Kitchen } from './kitchen/kitchen.ts';
import { GRIP } from './kitchen/items.ts';
import { Cat } from './cat/cat.ts';
import { CatMind } from './cat/ai.ts';
import { answer, greet, learn, placeNamed, type Context, type Reply } from './cat/talk.ts';
import { catName, remember, type CatData } from './cat/memory.ts';
import { Bubble, type Box } from './ui/bubble.ts';
import { DEFAULT_LOOK, type Look } from './player/wardrobe.ts';
import { FollowCamera, type Shot } from './player/camera.ts';
import { Piano } from './music/piano.ts';
import { PianoVoice } from './music/voice.ts';
import { ears, Jukebox, speaker } from './music/jukebox.ts';
import { Marks, type Pad, PADS } from './snow/marks.ts';
import { Snowman } from './snow/snowman.ts';
import { Drawing } from './ui/draw.ts';
import { PhotoMode } from './ui/photo.ts';
import { drone, FLIGHT, REVEAL, RevealEffect } from './world/reveal.ts';
import { LookEffect } from './world/look.ts';
import { PianoKeys } from './ui/keys.ts';
import { musicPanel } from './ui/music-panel.ts';

const NOTE = 'IA Google : rien de privé', NOTE_OFF = 'Sans IA : phrases prêtes';
const WALK = 1.5, RUN = 3.3;
/** où l'on s'assoit : debout devant, passage étroit éventuel, assis, cap */
type Seat = { id: 'sofa' | 'bench'; stand: { x: number; z: number }; mid?: { x: number; z: number }; sit: { x: number; z: number }; face: number };
const SOFA_SEAT: Seat = { id: 'sofa', stand: { x: -2.64, z: 1.12 }, sit: { x: -2.38, z: 1.12 }, face: -Math.PI / 2 };
const bench = (east: boolean): Seat => ({ id: 'bench', stand: { x: east ? -2.6 : -4.4, z: 3.85 }, mid: { x: PIANO.x, z: 4.16 }, sit: { x: PIANO.x, z: 4.06 }, face: 0 });
const LEVELS: Record<Level, string> = { leger: 'Léger', moyen: 'Moyen', ultra: 'Ultra' };
const SHOTS = {
  intro: { pos: [4.6, 2.0, 3.9], look: [-2.9, 1.55, -1.2], drift: [-0.12, 0, -0.03] },
  table: { pos: [-2.2, 1.55, 2.5], look: [-3.4, 0.4, 1.15] },
  clock: { pos: [-2.4, 2.3, 1.0], look: [-5.5, 2.55, 1.0] },
  tree: { pos: [0.9, 1.75, 1.5], look: [-3.3, 2.25, -2.6], drift: [-0.05, 0.02, -0.05] },
  piano: { pos: [-2.5, 1.7, 2.75], look: [-3.62, 0.86, 4.5] },
  bay: { pos: [0.6, 1.7, 2.9], look: [-0.5, 2.95, -5], drift: [0, 0.008, -0.05] },
} satisfies Record<string, Shot>;
type Mode = 'free' | 'to-seat' | 'sitting' | 'seated' | 'standing' | 'leaving';

export class Salon {
  onProgress: (p: number) => void = () => {};
  fps = 0;
  level: Level;
  readonly camera = new FollowCamera();
  mode: Mode = 'free';
  private scene = new THREE.Scene();
  private renderer: THREE.WebGLRenderer;
  private ui: UI; private store: Store; private wishes: WishBook; private clock: Clock;
  private assets: Assets;
  readonly dressing: Dressing;
  private composer!: EffectComposer;
  private gov = new Governor();
  private sound = new Sound();
  private input!: Input;
  private near = new Proximity();
  readonly weather = new Weather();
  private door!: SlidingDoor;
  private seat: Seat = SOFA_SEAT; private slip = false;
  readonly piano = new Piano();
  readonly marks = new Marks();
  private drawing!: Drawing;
  photo!: PhotoMode;
  private look = new LookEffect();
  private reveal = new RevealEffect();
  private veil!: EffectPass;
  /** secondes depuis l'arrivée ; null : la maison est là */
  arrival: number | null = null;
  private flight: Shot = { pos: [1.2, 1, 1.6], look: [-3.3, 1.5, -2.4] };
  readonly keys = new PianoKeys();
  readonly jukebox = new Jukebox(() => this.sound.engine);
  private voice: PianoVoice | null = null;
  private outside!: Outside;
  snowman!: Snowman; private fire!: Fire; private count!: Countdown;
  cat!: Cat;
  kitchen!: Kitchen;
  private bubble = new Bubble();
  private tree!: Tree; private train!: Train; private works!: Fireworks;
  physics!: Physics; player!: Player;
  private key!: THREE.SpotLight; private hearth!: THREE.PointLight;
  private target = 0;
  private replay: number | null = null;
  private lastT = -Infinity;
  private timer = 0; private walked = 0; private last = 0; private running = false;
  private cinema: 'off' | 'on' | 'skipped' = 'off';
  private close = false;
  private slot: number | null = null;
  private reading: Wish | null = null;

  constructor(renderer: THREE.WebGLRenderer, ui: UI, store: Store, wishes: WishBook, clock: Clock) {
    this.renderer = renderer; this.ui = ui; this.store = store; this.wishes = wishes; this.clock = clock;
    const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.auto = detect({ gpu, cores: navigator.hardwareConcurrency || 4, memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 6, touch: matchMedia('(pointer: coarse)').matches, short: Math.min(screen.width, screen.height) });
    this.level = store.data.quality === 'auto' ? this.auto : store.data.quality;
    this.target = parseTarget(store.data.target);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.info.autoReset = false;
    this.assets = new Assets();
    this.dressing = new Dressing(this.assets);
    this.assets.onProgress = (p) => this.onProgress(p * 0.97);
  }
  private auto: Level;
  unlockSound() { this.sound.unlock(); }

  /* ---------------------------------------------------------- chargement */
  async load() {
    const q = PROFILES[this.level], a = this.assets;
    setTaps(q.taps);
    const fonts = Promise.all([document.fonts.load('800 64px Figtree', '0123456789é'), document.fonts.load('500 16px Figtree')]).catch(() => []);
    const [house, pieces, physics] = await Promise.all([loadHouse(a), a.pieces('chat.bin', 2), a.track(6, () => Physics.create(START)), fonts]);
    this.physics = physics;
    this.outside = new Outside(q);
    this.door = new SlidingDoor(this.outside.pane);
    const glow = glowTexture(), scene = this.scene;
    scene.background = new THREE.Color(0x9db4f0);
    const pm = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.tree = new Tree(q, glow);
    this.train = new Train();
    this.fire = new Fire();
    this.count = new Countdown();
    this.works = new Fireworks(q.sparks, this.outside.flash);
    this.works.onBurst = (pan) => this.sound.boom(pan);
    this.player = new Player();
    this.player.onStep = () => { const p = this.physics.pos; this.sound.step(this.speed > 2.4, this.floor(p.x, p.z)); this.print(); };
    const cat = this.cat = new Cat(pieces);
    cat.brain.food = this.store.data.cat.food; cat.brain.water = this.store.data.cat.water; cat.things.fill(cat.brain.food, cat.brain.water);
    cat.brain.onEat = () => this.keep({ food: cat.brain.food, water: cat.brain.water });
    const heard = (far: number) => Math.hypot(cat.brain.x - this.physics.pos.x, cat.brain.z - this.physics.pos.z) < far;
    cat.brain.onHit = () => { if (heard(5)) this.sound.bauble(); };
    cat.brain.onEvent = (e) => { if ((e === 'meow' || e === 'beg') && heard(6) && !this.bubble.open) { cat.model.talking = 0.7; this.sound.meow(true); } };
    cat.onPurr = () => this.sound.purr();
    cat.onLap = (eat) => { if (Math.hypot(cat.brain.x - this.physics.pos.x, cat.brain.z - this.physics.pos.z) < 3.5) { if (eat) this.sound.crunch(); else this.sound.lick(); } };
    this.kitchen = new Kitchen({
      sound: this.sound, gesture: (g) => this.player.gesture(g), toast: (t) => this.ui.toast(t, 'cup'), card: () => this.wishes.carried !== null,
      stand: (x, z, face) => { this.goal = { x, z, face, t: 1.6 }; },
    });
    const extra = decor();
    this.snowman = new Snowman({
      sound: this.sound, gesture: () => this.gesture('put'), toast: (t, i) => this.ui.toast(t, i), hand: () => (this.wishes.carried ? 'choco' : this.kitchen.state.hand), spend: () => { this.kitchen.state.tidy(); },
      confirm: (yes) => this.ui.confirm('Défaire le bonhomme ?', 'Il redeviendra de la neige.', 'Défaire', yes), you: () => ({ x: this.physics.pos.x, z: this.physics.pos.z, heading: this.player.heading }),
    }, this.outside);
    for (const b of Object.values(this.marks.boards)) b.load().catch(() => {});
    scene.add(this.marks.group, this.snowman.group, this.door.group, this.piano.group, house.group, extra.group, this.tree.group, this.train.group, this.fire.group, this.count.group, this.outside.group, this.works.points, this.player.root, cat.group, this.kitchen.group);
    this.lights(q.shadow);
    const statics = [...house.statics, ...this.tree.statics, ...extra.statics, ...cat.things.statics, ...this.count.group.children as THREE.Mesh[]];
    this.door.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = false; });
    this.capture(statics, q.cube, pm);
    this.compose();
    this.wishes.onChange(() => this.refreshWishes());
    this.refreshWishes();
    this.store.onChange((s) => this.apply(s));
    this.interactions();
    this.controls();
    this.apply(this.store.data);
    addEventListener('resize', () => this.resize());
    this.resize();
    // une première image cachée prépare tous les programmes de la carte graphique
    this.tree.update(20, finaleAt(-1), 0);
    this.camera.update(0.016, this.physics.pos, this.physics);
    this.works.points.visible = true;
    await this.renderer.compileAsync(scene, this.camera.camera).catch(() => {});
    this.composer.render(0.016);
    this.works.points.visible = false;
    this.onProgress(1);
  }
  /** Le visiteur a choisi son avatar : on l'habille, et on prépare son affichage. */
  async enter(look: Look) {
    await this.wear(look);
    this.player.root.position.copy(this.physics.pos);
    this.player.update(0.016);
    await this.renderer.compileAsync(this.scene, this.camera.camera).catch(() => {});
    // la première image de l'apparition est prête avant que l'accueil s'efface
    this.arrival = 0; this.camera.setShot(this.flight); this.camera.update(1, this.physics.pos, this.physics); this.reveal.at(0, this.camera.camera); this.veil.enabled = true;
    this.composer.render(0.016);
  }
  /** la maison se dessine en 3 s pendant le vol, puis la caméra rejoint le personnage */
  private arrive(dt: number) {
    if (this.arrival === null) return;
    const t = (this.arrival += dt); Object.assign(this.flight, drone(t));
    this.veil.enabled = t < REVEAL + 0.05;
    if (t >= FLIGHT) this.skip();
  }
  /** « Passer » */
  private skip() {
    if (this.arrival === null) return;
    this.arrival = null; this.veil.enabled = false; this.intro = 0; document.body.classList.remove('arriving'); document.querySelector<HTMLElement>('#skip')!.hidden = true;
    this.cat.brain.welcome();
    this.ui.toast(`Bienvenue, ${this.store.data.name}`, 'tree', true);
  }
  private wanted = '';
  private async wear(look: Look) {
    const key = JSON.stringify(look);
    if (key === this.wanted) return;
    this.wanted = key;
    try {
      const body = await this.dressing.dress(look);
      if (this.wanted === key) this.player.use(body);
    } catch (e) { if (this.wanted === key) this.wanted = ''; throw e; }
  }
  /** Un geste de l'avatar : prendre, poser, boire, caresser. */
  gesture(g: Gesture) { if (this.mode === 'free' || g === 'drink') this.player.gesture(g); }
  private lights(size: number) {
    const [k, f] = [LIGHTS.find((l) => l.name === 'key')!, LIGHTS.find((l) => l.name === 'fire')!];
    const key = this.key = new THREE.SpotLight(new THREE.Color(...k.color), k.power, 0, k.spot!.angle, k.spot!.penumbra, 2);
    key.position.set(...k.pos); key.target.position.set(...k.spot!.target);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(size);
    key.shadow.camera.near = 0.6; key.shadow.camera.far = 13;
    key.shadow.bias = -0.0012; key.shadow.normalBias = 0.02; key.shadow.radius = size / 260;
    this.hearth = new THREE.PointLight(new THREE.Color(...f.color), f.power, 9, 2);
    this.hearth.position.set(...f.pos);
    this.scene.add(key, key.target, this.hearth);
  }
  /**
   * Une seule fois : ombres du décor fixe, puis photo à 360° de la pièce
   * pour les reflets des objets et de la vitre.
   */
  private capture(statics: THREE.Object3D[], size: number, pm: THREE.PMREMGenerator) {
    this.player.root.visible = this.train.group.visible = this.cat.model.root.visible = this.kitchen.group.visible = false;
    const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.CubeCamera(0.1, 80, rt);
    cam.position.set(0, 2.1, 0);
    this.scene.add(cam);
    this.outside.glass.visible = this.door.group.visible = false;
    shared.uStaticOn.value = 0;
    shared.uDay.value = sunlight(new Date(this.clock.now()));
    shared.uSky.value.copy(SKY_NIGHT).lerp(SKY_DAY, shared.uDay.value);
    cam.update(this.renderer, this.scene);
    const map = this.key.shadow.map!;
    shared.uStatic.value = map.texture;
    shared.uStaticOn.value = 1;
    this.key.shadow.map = null;
    for (const s of statics) s.castShadow = false;
    const before = this.scene.environment;
    this.scene.environment = pm.fromCubemap(rt.texture).texture;
    before?.dispose();
    this.outside.setReflection(rt.texture);
    this.outside.glass.visible = this.door.group.visible = this.player.root.visible = this.train.group.visible = this.cat.model.root.visible = this.kitchen.group.visible = true;
    this.scene.remove(cam);
  }
  private compose() {
    const q = PROFILES[this.level];
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: q.msaa });
    const cam = this.camera.camera;
    this.composer.addPass(new RenderPass(this.scene, cam));
    this.composer.addPass((this.veil = new EffectPass(cam, this.reveal))); this.veil.enabled = false;
    this.composer.addPass(new EffectPass(cam, this.ink,
      new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.12, luminanceSmoothing: 0.25, intensity: 0.55, radius: 0.7, levels: q.bloomLevels }),
      new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), this.look));
  }
  private ink = new AnimeEffect();
  private resize() {
    const q = PROFILES[this.level], w = innerWidth, h = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, q.dpr) * this.gov.scale;
    this.renderer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.wide = this.store.data.wide;
    this.camera.resize(w, h);
    this.ink.lens(this.store.data.wide ? 0.13 : 0);
    this.ink.size(this.camera.camera.fov, h * ratio, ratio);
    if (this.photo?.open) this.photo.draw();
  }

  /* ----------------------------------------------------------- réglages */
  private apply(s: Settings) {
    this.target = parseTarget(s.target);
    this.input.sensitivity = s.sensitivity;
    this.ui.setQuiet(s.hideTips);
    this.sound.setVolume(s.muted ? 0 : s.volume);
    this.sound.setMix(s.mix);
    this.weather.choose(s.weather);
    this.ui.sound(!s.muted && s.volume > 0);
    this.train.running = s.train;
    if (s.wide !== this.camera.wide) this.resize();
    if (this.started && s.look) this.wear(s.look).catch(() => this.ui.toast('Tenue non chargée : pas de réseau', 'warn'));
    const want = s.quality === 'auto' ? this.auto : s.quality;
    if (want !== this.level) this.setLevel(want);
  }
  private setLevel(l: Level) {
    this.level = l;
    const q = PROFILES[l];
    this.gov.reset();
    this.composer.multisampling = q.msaa;
    setTaps(q.taps);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) if ((k as THREE.MeshStandardMaterial).isMeshStandardMaterial) k.needsUpdate = true; });
    this.resize();
  }
  private menu = {
    settings: () => this.store.data,
    change: (p: Partial<Settings>) => this.store.set(p),
    level: () => LEVELS[this.level],
    persistent: () => this.wishes.persistent,
    forget: () => this.keep({ memories: [] }),
    fitting: (on: boolean) => this.fit(on),
    exportData: () => {
      const b = new Blob([JSON.stringify(makeBackup(this.store.data, this.wishes.list, Date.now()), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `salon-des-neiges-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    },
    importData: async (f: File) => {
      const d = readBackup(await f.text());
      await this.wishes.replaceAll(d.wishes);
      this.store.set({ ...d.settings, name: d.settings.name || this.store.data.name, look: d.settings.look ?? this.store.data.look });
      this.closeMenu();
    },
    clearAll: async () => { await this.wishes.replaceAll([]); this.store.clear(); location.reload(); },
  };
  private refreshWishes() {
    if (!this.tree) return;
    this.tree.setCards(this.wishes.hung);
    const c = this.wishes.carried;
    this.player.carry(c ? new THREE.Color(CARD_COLORS[c.color]) : null);
  }

  /* ----------------------------------------------------------- commandes */
  private controls() {
    const i = this.input = new Input(this.renderer.domElement, { stick: this.ui.stick, knob: this.ui.knob, pads: this.ui.pads });
    const u = this.bubble;
    u.onSend = (t) => void this.hear(t); u.onName = (t) => this.baptize(t); u.onPet = () => this.pet(); u.onClose = () => this.leaveCat(); u.onFocus = () => this.talkView();
    u.onRename = () => {
      this.naming = !this.naming; this.showCat();
      if (this.naming) { this.say('Tu veux changer mon nom ? Écris le nouveau, puis valide.'); this.bubble.focus(); } else if (this.store.data.cat.name) this.say('D’accord, je garde mon nom.');
      else { this.say('Pas de nom pour l’instant ? Écris-moi quand même.'); this.bubble.focus(); }
    };
    i.onMode = (t) => this.ui.setTouch(t);
    this.ui.setTouch(i.touch);
    i.onLook = (x, y) => { if (this.chat && !this.bubble.typing) { this.chat = null; this.own = true; } this.camera.rotate(x, y); };
    i.onKey = (k) => this.press(k);
    i.onNav = (d) => this.ui.navigate(d);
    i.onStart = () => this.openSettings();
    i.onGesture = () => this.sound.unlock();
    this.ui.onClose = () => { this.near.dismiss(); this.closeMenu(); };
    document.querySelector('#btn-music')!.addEventListener('click', () => this.music());
    this.jukebox.onTrouble = (t) => this.ui.toast(t, 'warn');
    const k = this.keys;
    k.onDown = (n) => { this.piano.down(n); this.strike()?.down(n); };
    k.onUp = (n) => { this.piano.up(n); this.voice?.up(n); };
    k.onPedal = (on) => this.voice?.setPedal(on);
    k.onMove = (a, b) => setTimeout(() => this.strike()?.warm(a, b), 30);
    k.onLeave = () => this.stand(); k.onMusic = () => this.music();
    const d = (this.drawing = new Drawing(this.camera.camera));
    const ph = (this.photo = new PhotoMode(this.camera)); ph.onChange = () => this.lens(); ph.onLeave = () => this.offPhoto(); ph.onTrouble = (t) => this.ui.toast(t, 'warn'); ph.shoot = (w, h) => this.develop(w, h);
    ph.roomy = () => this.level !== 'leger' && this.renderer.capabilities.maxTextureSize >= 4096 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) >= 4;
    document.querySelector('#skip')!.addEventListener('click', () => this.skip());
    document.querySelector('#btn-photo')!.addEventListener('click', () => this.snapshot());
    d.onLeave = () => this.undraw(); d.onRub = (snow) => this.sound.rub(snow);
    d.onErase = (yes) => this.ui.confirm('Effacer le dessin ?', 'Le carré redeviendra tout lisse.', 'Effacer', yes);
    d.onSaved = (ok) => this.ui.toast(ok ? 'Dessin gardé sur cet appareil' : 'Mémoire pleine : gardé cette visite', ok ? 'check' : 'warn');
    document.querySelector('#btn-settings')!.addEventListener('click', () => this.openSettings());
    document.querySelector('#btn-sound')!.addEventListener('click', () => this.store.set(this.store.data.volume === 0 ? { volume: 0.7, muted: false } : { muted: !this.store.data.muted }));
    document.querySelector('#mini')!.addEventListener('click', () => this.store.set({ mini: !this.store.data.mini }));
    document.addEventListener('visibilitychange', () => {
      this.jukebox.hidden(document.hidden);
      this.sound.pause(document.hidden);
      if (document.hidden) this.stop(); else if (this.started) this.resume();
    });
    const cv = this.renderer.domElement;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.stop(); this.ui.fail('L’affichage 3D s’est interrompu. Rechargez pour revenir au salon.'); });
  }
  /** « Mes musiques », depuis le bouton ou le piano */
  private music() {
    this.sound.unlock();
    if (this.ui.shown === '!music') { this.ui.dismiss(); return; }
    this.closeMenu();
    musicPanel(this.ui, this.jukebox, () => this.store.data.mix.music, (v) => this.store.set({ mix: { ...this.store.data.mix, music: v } }), () => this.closeMenu());
  }
  /** la voix du piano, placée là où il est */
  private strike() {
    const e = this.sound.engine;
    if (!this.voice && e) { const p = speaker(e.ctx, { x: PIANO.x, y: 1, z: PIANO.z }); p.connect(e.music); this.voice = new PianoVoice(e.ctx, p); }
    return this.voice;
  }
  private openSettings() { if (this.ui.shown === '!settings') this.ui.dismiss(); else { this.closeMenu(); this.ui.settings(this.menu); } }
  private closeMenu() { this.ui.hide(); this.close = false; this.fit(false); }
  private mirror: Shot | null = null;
  /** Essayage : la caméra se place devant l'avatar, dans la partie libre de l'écran. */
  private fit(on: boolean) {
    document.body.classList.toggle('fitting', on);
    if (!on) { this.mirror = null; this.camera.pan(null); return; }
    requestAnimationFrame(() => {
      if (!document.body.classList.contains('fitting')) return;
      const r = document.querySelector('#panel')!.getBoundingClientRect(), wide = r.width < innerWidth * 0.6;
      // la moitié haute, ou la partie à gauche du panneau
      const free = wide ? { x: r.left / 2, y: innerHeight / 2, h: innerHeight * 0.94, w: r.left } : { x: innerWidth / 2, y: (60 + r.top) / 2, h: r.top - 66, w: innerWidth };
      this.camera.pan({ x: free.x - innerWidth / 2, y: free.y - innerHeight / 2 });
      if (this.mirror) return;
      const p = this.physics.pos, seated = this.mode !== 'free', half = Math.tan((this.camera.camera.fov * Math.PI) / 360);
      const need = Math.max((2.15 * innerHeight) / (2 * half * free.h), (1.0 * innerHeight) / (2 * half * free.w)), eye = new THREE.Vector3(p.x, 1, p.z);
      // on part du côté où se trouve déjà la caméra, sinon du plus dégagé
      const best = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI].map((o) => { const a = seated ? this.seat.face : this.camera.yaw + o; return { a, d: Math.min(need, this.physics.sight(eye, new THREE.Vector3(Math.sin(a), 0.08, Math.cos(a)), need) - 0.08) - Math.abs(o) * 0.12, }; }).sort((a, b) => b.d - a.d)[0];
      const d = Math.max(1.1, seated ? Math.min(need, 1.9) : best.d);
      this.mirror = { pos: [p.x + Math.sin(best.a) * d, 1.08, p.z + Math.cos(best.a) * d], look: [p.x, 0.88, p.z] };
    });
  }
  private press(k: Key) {
    if (this.arrival !== null) { this.skip(); return; }
    if (this.cinema === 'on' && this.camera.fixed && (k === 'circle' || k === 'cross')) { this.cinema = 'skipped'; return; }
    if (this.mode === 'seated' && k === 'circle' && !this.ui.busy) { this.stand(); return; }
    if (this.photo.open) { if (k === 'circle') this.photo.back(); return; }
    if (this.drawing.board && !this.ui.busy) { if (k === 'circle') this.undraw(); return; }
    if (this.kitchen.view && k === 'circle' && !this.ui.busy) { this.kitchen.view = null; this.kitchen.close(); return; }
    if (this.ui.press(k)) return;
    if (this.bubble.open) {
      if (k === 'square') { this.bubble.focus(); return; }
      if (k === 'triangle') { this.pet(); return; }
      if (k === 'circle' || k === 'cross') { this.leaveCat(); return; }
    }
    this.intro = 0;
    if (k === 'square' && this.kitchen.drink()) return;
    if (this.close && k === 'circle') { this.close = false; return; }
    if (k === 'triangle') this.ui.inventory(this.store.data.name, this.wishes.carried, this.wishes.hung);
  }

  /* -------------------------------------------------------- interactions */
  private write(w: Wish | null) {
    this.writing = true;
    this.ui.editor(w, (text, color) => {
      this.writing = false;
      if (w) void this.wishes.edit(w.id, text, color).then(() => this.ui.toast('Vœu enregistré'));
      else {
        this.player.gesture('pick');
        void this.wishes.create(text, color, this.clock.now());
        this.sound.paper();
        this.ui.toast('Carte prête : direction le sapin', 'card', true);
        this.near.dismiss();
      }
    }, () => { this.writing = false; });
  }
  private writing = false;
  private interactions() {
    const foot = (id: string) => (x: number, z: number) => distanceTo(byId(id), x, z);
    const at = (x: number, z: number) => () => ({ x, z });
    const n = this.near;
    n.add({ id: 'table', name: 'Table basse', distance: foot('table'), target: at(TABLE.x, TABLE.z), panel: () => {
      const c = this.wishes.carried;
      if (c) return { key: `table-${c.id}-${c.text}-${c.color}`, icon: 'card', color: CARD_COLORS[c.color], tip: 'Carte prête : direction le sapin', actions: [{ key: 'square', label: 'Modifier la carte', short: 'Modifier', run: () => this.write(c) }] };
      if (this.kitchen.state.hand) return { key: 'table-hands', icon: 'card', tip: 'Rangez d’abord ce que vous tenez', actions: [] };
      if (!this.wishes.freeSlots().length) return { key: 'table-full', icon: 'card', tip: `Sapin plein : ${SLOTS} cartes déjà là`, actions: [] };
      return { key: 'table', icon: 'card', tip: 'Écrivez un vœu pour le sapin', actions: [{ key: 'square', label: 'Écrire un vœu', short: 'Écrire', run: () => this.write(null) }] };
    } });
    n.add({ id: 'tree', name: 'Sapin', distance: foot('tree'), target: at(TREE.x, TREE.z), panel: () => this.treePanel() });
    n.add({ id: 'station', name: 'Train', distance: foot('station'), target: at(STATION.x, STATION.z), panel: () => {
      const on = this.store.data.train;
      return { key: `train-${on}-${this.train.blocked}`, icon: 'train', tip: on && this.train.blocked ? 'Le train attend : voie occupée' : on ? 'Le train fait le tour du sapin' : 'Le train est à l’arrêt', actions: [{ key: 'square', label: on ? 'Arrêter le train' : 'Démarrer le train', short: on ? 'Arrêter' : 'Démarrer', run: () => { this.store.set({ train: !on }); if (on) this.sound.click(); else this.sound.whistle(); } }] };
    } });
    n.add({ id: 'sofa', name: 'Canapé', distance: foot('sofa'), target: at(SOFA.x, SOFA.z), panel: () => {
      if (this.mode === 'seated') return { key: 'sofa-on', icon: 'sofa', tip: 'Au coin du feu', actions: [{ key: 'square', label: 'Se lever', short: 'Se lever', run: () => this.stand() }] };
      const front = this.physics.pos.x < -2.3;
      return { key: `sofa-${front}`, icon: 'sofa', tip: front ? 'La meilleure place, face au feu' : 'Pour s’asseoir : côté cheminée', actions: front ? [{ key: 'square', label: 'S’asseoir', short: 'S’asseoir', run: () => this.sit() }] : [] };
    } });
    n.add({ id: 'fire', name: 'Cheminée', distance: foot('fireplace'), target: at(SALON.x0, 1), panel: () => ({
      key: `fire-${this.close}-${this.over}-${this.fire.on}`, icon: 'fire', tip: this.over ? 'Bonne année !' : `Rendez-vous le ${new Date(this.target).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')}`,
      actions: [{ key: 'square', label: this.fire.on ? 'Attiser le feu' : 'Rallumer le feu', short: this.fire.on ? 'Attiser' : 'Allumer', run: () => { this.fire.stir(); this.sound.paper(); } }, { key: 'triangle', label: this.close ? 'Reculer' : 'Voir de près', short: this.close ? 'Reculer' : 'Zoom', run: () => { this.close = !this.close; } }],
    }) });
    n.add({ id: 'piano', name: 'Piano', distance: (x, z) => Math.min(foot('piano')(x, z), foot('bench')(x, z) + 0.25), target: at(PIANO.x, PIANO.z), panel: () => ({ key: 'piano', icon: 'note', tip: 'Le piano vous attend : 88 touches', actions: [{ key: 'square', label: 'Jouer du piano', short: 'Jouer', run: () => { if (this.kitchen.state.hand || this.wishes.carried) { this.ui.toast('Posez d’abord ce que vous tenez', 'warn'); return; } this.sit(bench(this.physics.pos.x > PIANO.x)); } }, { key: 'triangle', label: 'Mes musiques', short: 'Musiques', run: () => this.music() }] }) });
    n.add({ id: 'plaque', name: 'Plaque', distance: (x, z) => Math.hypot(x - PLAQUE.x, Math.max(0, PLAQUE.z - z - 0.05)), target: at(PLAQUE.x, PLAQUE.z), panel: () => ({ key: 'plaque', icon: 'insta', tip: 'Teddy sur Instagram : @_teddy_flex', actions: [{ key: 'square', label: 'Ouvrir Instagram', short: 'Ouvrir', run: () => { window.open(INSTAGRAM, '_blank', 'noopener,noreferrer'); } }] }) });
    for (const pad of ['sable', 'neige'] as const) {
      const q = PADS[pad], mid = { x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2 };
      n.add({ id: `dessin-${pad}`, name: 'Dessin', bonus: 0.2, distance: (x, z) => Math.hypot(Math.max(0, q.x0 - x, x - q.x1), Math.max(0, q.z0 - z, z - q.z1)), target: (x, z) => (Math.hypot(x - mid.x, z - mid.z) < 2.4 ? { x, z } : mid), panel: () => {
        const bare = pad === 'neige' && shared.uCover.value < 0.45;
        return { key: `dessin-${pad}-${bare}`, icon: bare ? 'snow' : 'pen', tip: bare ? 'Pas assez de neige aujourd’hui' : pad === 'sable' ? 'Dessinez dans le sable' : 'Dessinez dans la neige', actions: bare ? [] : [{ key: 'square', label: 'Dessiner avec le doigt', short: 'Dessin', run: () => this.draw(pad) }] };
      } });
    }
    for (const i of [...this.kitchen.interactables(), ...this.snowman.interactables()]) n.add(i);
    n.add({ id: 'cat', name: 'Chat', open: 1.5, close: 2, bonus: 0.7, distance: (x, z) => Math.hypot(this.cat.brain.x - x, this.cat.brain.z - z), target: () => this.cat.brain, panel: () => ({ key: 'cat', icon: 'info', tip: '', actions: [] }) });
    n.add({ id: 'bowls', name: 'Gamelles', distance: foot('bowls'), target: at(byId('bowls').x, byId('bowls').z), panel: () => {
      const b = this.cat.brain, name = this.store.data.cat.name || 'le chat', food = b.food > 0.7, water = b.water > 0.7, bag = this.kitchen.state.hand === 'catfood';
      const pour = (what: 'food' | 'water') => () => { this.player.gesture('put'); this.sound.pour(what === 'water'); this.cat.pour(what); this.keep({ food: b.food, water: b.water }); if (what === 'food' && b.need.eat > 0.3) setTimeout(() => { if (b.eat()) this.sound.meow(true); }, 900); };
      return { key: `bowls-${b.food <= 0.01}-${b.food < 0.35}-${food}-${water}-${name}-${bag}`, icon: 'bowl', tip: food ? 'La gamelle est bien remplie' : bag ? 'Versez les croquettes' : b.food < 0.35 ? `${b.food <= 0.01 ? 'Gamelle vide' : 'Presque vide'} : voir placard du bas` : 'Il reste assez de croquettes', actions: [...(food || !bag ? [] : [{ key: 'square' as Key, label: 'Verser des croquettes', short: 'Verser', run: pour('food') }]), ...(water ? [] : [{ key: 'triangle' as Key, label: 'Mettre de l’eau', short: 'Eau', run: pour('water') }])] };
    } });
    n.add({ id: 'bay', name: 'Baie vitrée', distance: (x, z) => (isOut(z) ? 9 : Math.hypot(Math.max(0, x - 2.4, -4 - x), z - SALON.z0)), target: (x) => ({ x, z: SALON.z0 }), panel: () => {
      const { kind, auto } = this.weather;
      return { key: `bay-${kind}-${auto}`, icon: 'snow', tip: `Dehors : ${WEATHER_NAMES[kind].toLowerCase()}${auto ? '' : ', choisi par vous'}`, actions: [{ key: 'square', label: 'Changer le temps', short: 'Météo', run: () => { this.store.set({ weather: KINDS[(KINDS.indexOf(kind) + 1) % KINDS.length] }); } }, ...(auto ? [] : [{ key: 'triangle' as Key, label: 'Météo automatique', short: 'Auto', run: () => this.store.set({ weather: 'auto' }) }])] };
    } });
    const dx = (BAY.doorX0 + BAY.doorX1) / 2;
    n.add({ id: 'door', name: 'Porte du jardin', open: 1.35, bonus: 0.4, distance: (x, z) => Math.hypot(Math.max(0, Math.abs(x - dx) - 0.55), z - SALON.z0 + 0.1), target: at(dx, SALON.z0 - 0.1), panel: () => {
      const open = this.door.want, out = isOut(this.physics.pos.z), suit = !!this.store.data.look?.suit, warm = out ? false : !suit;
      return { key: `door-${open}-${out}-${suit}`, icon: open ? 'snow' : 'box', tip: !open ? (out ? 'Au chaud, c’est par ici' : 'La porte du jardin') : warm ? 'Il fait froid : tenue chaude ?' : out ? 'Le salon est ouvert' : 'Le jardin est ouvert', actions: [
        { key: 'square', label: open ? 'Fermer la porte' : 'Ouvrir la porte', short: open ? 'Fermer' : 'Ouvrir', run: () => this.slide(!open) },
        ...(out ? [] : [{ key: 'triangle' as Key, label: suit ? 'Remettre la tenue de salon' : 'Mettre la tenue chaude', short: suit ? 'Salon' : 'Chaud', run: () => { const l = this.store.data.look ?? DEFAULT_LOOK; this.store.set({ look: { ...l, suit: !suit } }); this.sound.paper(); this.ui.toast(suit ? 'Tenue de salon remise' : 'Bien au chaud !'); } }])] };
    } });
  }
  /** ouvre ou ferme la porte du jardin, sauf si quelqu'un est dans le passage */
  private slide(open: boolean) {
    const inWay = (q: { x: number; z: number }, r: number) => q.x > BAY.doorX0 - r && q.x < BAY.doorX1 + r && Math.abs(q.z - SALON.z0 + 0.1) < 0.1 + r;
    if (!open && (inWay(this.physics.pos, 0.3) || inWay(this.cat.brain, 0.25))) { this.ui.toast(inWay(this.physics.pos, 0.3) ? 'Avancez un peu pour la fermer' : 'Le chat est dans le passage', 'warn'); return; }
    this.outside.details();
    this.door.want = open;
    this.sound.slide(open);
    // fermée : le chat ne passe plus dès maintenant ; ouverte : il attend qu'elle ait fini
    if (!open) setDoor(false);
  }
  private floor(x: number, z: number): Floor {
    if (!isOut(z)) return x < SALON.x1 ? 'tapis' : 'carrelage';
    if (x > TERRACE.x0 && x < TERRACE.x1 && z > TERRACE.z0) return shared.uCover.value > 0.75 ? 'neige' : 'bois';
    if (x > SAND.x0 && x < SAND.x1 && z > SAND.z0 && z < SAND.z1) return 'sable';
    return shared.uCover.value > 0.45 ? 'neige' : 'herbe';
  }
  /** empreinte sous le pied qui vient de se poser */
  private print() {
    const b = this.player.body; if (!b) return;
    const l = b.spot('foot_l'), r = b.spot('foot_r'), f = l.y < r.y ? l : r, h = this.player.heading, x = f.x + Math.sin(h) * 0.05, z = f.z + Math.cos(h) * 0.05, on = this.floor(x, z);
    if (on === 'neige' || on === 'sable') this.marks.add('shoe', x, z, h, 0.13, 0.29, on === 'sable');
  }
  /** pattes du chat et sillon de la boule */
  private tracks(dt: number) {
    const m = this.marks, c = this.cat.brain, b = this.snowman.state.roll; m.update(dt);
    if (c.outside) m.every('chat', c.x, c.z, 0.15, (a) => { const on = this.floor(c.x, c.z); if (on !== 'neige' && on !== 'sable') return; this.paw = -this.paw; m.add('paw', c.x + Math.cos(a) * 0.04 * this.paw, c.z - Math.sin(a) * 0.04 * this.paw, a, 0.05, 0.055, on === 'sable'); });
    if (b) m.every('boule', b.x, b.z, 0.12, (a) => { if (this.floor(b.x, b.z) === 'neige') m.add('trail', b.x - Math.sin(a) * 0.06, b.z - Math.cos(a) * 0.06, a, b.r * 1.15, 0.125, false); });
  }
  private paw = 1;
  private draw(pad: Pad) { this.near.dismiss(); this.ui.hide(); this.hideCat(); this.drawing.show(this.marks.boards[pad]); }
  /* --------------------------------------------------------------- photo */
  private snapshot() {
    if (this.mode !== 'free' && this.mode !== 'seated' || this.cinema === 'on' && this.camera.fixed || this.ui.busy) return;
    this.sound.unlock(); this.near.dismiss(); this.ui.hide(); this.hideCat(); this.goal = null; this.reachCat = 0; this.kitchen.view = null; this.close = false;
    // de face : la caméra se place devant le personnage
    this.photo.start(this.player.heading);
  }
  private offPhoto() { this.photo.stop(); if (this.player.body) this.player.body.stance = 'libre'; }
  /** cadre, optique et filtre de l'aperçu */
  private lens() {
    const p = this.photo, f = p.frame, c = this.camera.camera;
    if (!p.open) { this.camera.pan(null); this.look.use('aucun'); this.resize(); return; }
    c.fov = innerWidth > innerHeight ? 46 : 56; c.updateProjectionMatrix();
    const q = PROFILES[this.level], ratio = Math.min(devicePixelRatio || 1, q.dpr) * this.gov.scale;
    this.ink.lens(0); this.ink.size(c.fov, innerHeight * ratio, ratio);
    this.camera.pan({ x: f.x + f.w / 2 - innerWidth / 2, y: f.y + f.h / 2 - innerHeight / 2 });
    this.look.use(p.filter, f.w / f.h, f.x / innerWidth, 1 - (f.y + f.h) / innerHeight, f.w / innerWidth, f.h / innerHeight);
  }
  /** calcule la photo à sa vraie taille, sans interface ; la très grande par morceaux, pour ménager la mémoire */
  private async develop(W: number, H: number) {
    const p = this.photo, f = p.frame, c = this.camera.camera, r = this.renderer, view = c.view ? { ...c.view } : null, out = document.createElement('canvas'), g = (out.width = W, out.height = H, out.getContext('2d')!), k = W / f.w;
    const n = W * H > 3e6 ? 2 : 1, edge = n > 1 ? 224 : 0, tw = W / n, th = H / n, ow = tw + edge * 2, oh = th + edge * 2, ox = view?.offsetX ?? 0, oy = view?.offsetY ?? 0;
    try {
      r.setPixelRatio(1); this.composer.setSize(ow, oh, false); this.ink.size(c.fov, innerHeight * k, Math.max(1, k * 0.8));
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = i * tw - edge, y = j * th - edge;
        c.setViewOffset(innerWidth, innerHeight, f.x + ox + x / k, f.y + oy + y / k, ow / k, oh / k);
        this.look.use(p.filter, W / H, -x / ow, 1 - (H - y) / oh, W / ow, H / oh);
        this.composer.render(0.0001);
        g.drawImage(r.domElement, edge, edge, tw, th, i * tw, j * th, tw, th);
      }
    } finally {
      if (view) c.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height); else c.clearViewOffset();
      this.resize(); this.composer.render(0.0001);
    }
    this.sound.shutter();
    const b = await new Promise<Blob | null>((ok) => out.toBlob(ok, 'image/jpeg', 0.93)); out.width = out.height = 1; if (!b) throw new Error('image vide'); return b;
  }
  private undraw() { this.drawing.hide(); this.near.dismiss(); }
  private outdoors(dt: number, now: number, fin: FinaleState) {
    const w = this.weather, p = this.physics.pos, c = this.cat.brain, out = isOut(p.z);
    w.update(dt);
    // le final se joue par ciel dégagé, avec quelques flocons
    this.clear += ((fin.running ? 1 : 0) - this.clear) * Math.min(1, dt * 1.5);
    const k = 1 - this.clear;
    shared.uCover.value = w.cover; shared.uWet.value = w.wet; shared.uSun.value = w.sun * k; shared.uGrey.value = w.grey * k; shared.uRain.value = w.rain * k;
    this.outside.heavy.value = Math.max(w.flakes * 0.85, this.clear * 0.45);
    if (this.door.update(dt)) { this.physics.setDoor(this.door.open); if (this.door.open === 1) setDoor(true); }
    if (!this.outside.detailed && p.z < -2.6 && p.x > 0) this.outside.details();
    const d = new Date(now), evening = d.getDate() % 2 === 0 || d.getMonth() === 11 && d.getDate() > 23 || d.getMonth() === 0 && d.getDate() < 3 ? 1 : 0;
    this.outside.update(evening);
    this.player.shade = this.outside.shadeAt(p.x, p.z);
    const man = this.snowman.shape, ball = this.snowman.state.roll;
    this.tracks(dt);
    this.outside.figures([{ x: p.x, z: p.z, w: 0.44, h: this.drawing.board ? 0 : 1.65 }, { x: c.x, z: c.z, w: 0.22, h: 0.42 }, ...(man ? [{ x: man.x, z: man.z, w: man.r * 1.8, h: man.h }] : []), ...(ball ? [{ x: ball.x, z: ball.z, w: ball.r * 2, h: ball.r * 2 }] : [])]);
    this.sound.weather(dt, { out: isOut(this.camera.camera.position.z), open: this.door.open, rain: w.rain * k, blow: Math.max(w.flakes, w.grey) });
    return out;
  }
  private clear = 0;
  /* ---------------------------------------------------------------- chat */
  /** note quelque chose dans la mémoire du chat */
  private keep(p: Partial<CatData>) { this.store.set({ cat: { ...this.store.data.cat, ...p } }); }
  private naming = false;
  private said = '';
  /** plan rapproché pendant la conversation */
  private chat: Shot | null = null;
  /** immobile près du chat depuis (s) ; le visiteur a repris la caméra en main */
  private still = 0; private own = false;
  /** s'approche du chat pour le caresser */
  private reachCat = 0;
  private context(): Context {
    const c = this.store.data.cat, s = split(this.clock.now(), this.target);
    return { player: this.store.data.name, cat: c.name, memories: c.memories, left: this.left(s), over: this.over, food: this.cat.brain.food, fire: this.fire.on, train: this.store.data.train };
  }
  private left(s: ReturnType<typeof split>) {
    const n = (v: number, w: string) => (v ? `${v} ${w}${v > 1 && w !== 'min' ? 's' : ''}` : ''), list = (s.days ? [n(s.days, 'jour'), n(s.hours, 'heure')] : s.hours ? [n(s.hours, 'heure'), n(s.minutes, 'minute')] : [n(s.minutes, 'minute'), n(s.seconds, 'seconde')]).filter(Boolean);
    return list.join(' et ') || 'moins d’une seconde';
  }
  private say(t: string) { this.said = t; this.bubble.say(t); this.cat.model.talking = Math.min(3.2, 0.5 + t.length * 0.035); this.sound.meow(t.length < 30); }
  private showCat() {
    const c = this.store.data.cat;
    if (!this.bubble.open) { this.said = ''; this.naming = !c.name; this.ui.closeTip(); }
    this.bubble.show({ name: c.name, naming: this.naming, canPet: !!c.name, note: this.mind.failing ? NOTE_OFF : NOTE });
    this.ui.hint({ square: this.naming ? 'Son nom' : 'Écrire', ...(c.name ? { triangle: 'Caresser' } : {}) });
    if (!this.said) { if (this.cat.brain.asleep) { this.said = greet(this.context(), true); this.bubble.say(this.said); } else this.say(greet(this.context(), false)); }
  }
  private hideCat() { if (!this.bubble.open) return; this.bubble.hide(); this.ui.hint({}); this.chat = null; this.camera.pan(null); this.naming = this.own = false; this.still = this.reachCat = 0; this.cat.brain.attention = false; }
  private leaveCat() { this.near.dismiss(); this.hideCat(); }
  /** la caméra se met de côté pour voir le joueur et le chat */
  private talkView() {
    if (this.chat || this.mode !== 'free') return;
    const p = this.physics.pos, b = this.cat.brain, dx = b.x - p.x, dz = b.z - p.z, l = Math.max(0.3, Math.hypot(dx, dz)), mid = new THREE.Vector3(p.x + dx * 0.62, 0.8, p.z + dz * 0.62);
    const best = [1.15, -1.15, 0.7, -0.7, 1.7, -1.7, 2.3, -2.3].map((a) => { const h = Math.atan2(-dx, -dz) + a, d = new THREE.Vector3(Math.sin(h), 0.22, Math.cos(h)).normalize(); return { d, free: this.physics.sight(mid, d, 2.5), a }; }).sort((q, r) => Math.min(2.5, r.free) - Math.abs(r.a) * 0.12 - (Math.min(2.5, q.free) - Math.abs(q.a) * 0.12))[0];
    const at = mid.clone().addScaledVector(best.d, Math.max(0.9, Math.min(1.35 + l * 0.8, best.free - 0.05)));
    this.chat = { pos: [at.x, at.y, at.z], look: [mid.x, 0.72, mid.z] };
  }
  private pet() {
    const b = this.cat.brain;
    if (this.mode !== 'free' || !this.store.data.cat.name) return;
    this.talkView();
    b.wake();
    this.reachCat = 2.5;
  }
  private stroke() { this.reachCat = 0; this.player.gesture('stroke'); this.cat.petting = 4.2; this.said = 'Prrrr…'; this.bubble.say(this.said); }
  /** le champ du nom, et lui seul, change le nom */
  private baptize(text: string) {
    const name = catName(text);
    if (!name) { this.naming = false; this.showCat(); this.say('On dirait un message, pas un nom. Tu peux me l’envoyer.'); this.bubble.toMessage(text); return; }
    this.keep({ name });
    this.naming = false;
    this.bubble.blur();
    this.showCat();
    this.cat.model.happy = 2.5;
    this.say(`${name}… J’aime beaucoup. Enchanté, ${this.store.data.name} !`);
  }
  private async hear(message: string) {
    this.talkView();
    this.cat.brain.wake();
    const known = learn(message), c = this.store.data.cat, turn = ++this.turn;
    let r: Reply | null = null;
    // nom et oubli : affaire personnelle, réglée ici sans passer par internet
    if (!known.rename && !known.forget && this.mind.awake) {
      this.bubble.think();
      const t = await this.mind.think(message, c.name, c.memories);
      if (turn !== this.turn) return; // une question plus récente est partie
      if (t) r = { ...t, memory: known.memory, place: placeNamed(message) ?? placeNamed(t.text) ?? 'sapin' };
    }
    r ??= answer(message, this.context());
    this.mind.note('joueur', message); this.mind.note('chat', r.text);
    if (this.bubble.open) this.act(r); else this.act({ ...r, action: r.action === 'me_guider' ? 'aucune' : r.action });
  }
  /** la conversation avec l'IA ; le mode test y lit la dernière réponse */
  readonly mind = new CatMind();
  private turn = 0;
  /** le chat répond, et fait ce qu'on lui a demandé */
  private act(r: Reply) {
    const c = this.store.data.cat, b = this.cat.brain;
    if (r.forget) this.keep({ memories: [] });
    if (r.memory) this.keep({ memories: remember(c.memories, r.memory) });
    // un message ne change jamais son nom tout seul : il est proposé dans le champ du nom
    if (r.rename) { this.naming = true; if (this.bubble.open) { this.showCat(); this.bubble.propose(r.rename); } }
    this.say(r.action === 'temps_restant' && !this.over ? `${r.text} Il reste ${this.left(split(this.clock.now(), this.target))}.` : r.text);
    const free = () => { this.chat = null; this.bubble.blur(); };
    if (r.action === 'cheminee_allumer') this.fire.stir();
    else if (r.action === 'cheminee_eteindre') { this.fire.on = false; this.sound.paper(); }
    else if (r.action === 'train_marche' || r.action === 'train_arret') { const on = r.action === 'train_marche'; if (on !== this.store.data.train) { this.store.set({ train: on }); if (on) this.sound.whistle(); } }
    else if (r.action === 'me_guider') { free(); b.guide(r.place ?? 'sapin'); }
    else if (r.action === 'venir') b.come();
    else if (r.action === 'dormir') { free(); b.sleep(); }
    else if (r.action === 'musique_pause') this.jukebox.pause();
    else if (r.action === 'musique_lire') { if (this.jukebox.tracks.length) void this.jukebox.play(); else this.ui.toast('Ajoutez une musique avec la note', 'note'); }
    else if (r.action.startsWith('meteo_')) this.store.set({ weather: r.action.slice(6) as Kind });
  }

  private treePanel(): PanelView {
    const c = this.wishes.carried;
    if (c) return { key: `tree-hang-${c.id}-${this.slot === null}`, icon: 'card', color: CARD_COLORS[c.color], tip: this.slot === null ? 'Plus de place ici, faites le tour' : 'Accrochez votre vœu ici',
      actions: this.slot === null ? [] : [{ key: 'cross' as Key, label: 'Accrocher ici', short: 'Accrocher', run: () => { if (this.slot !== null) void this.wishes.hang(this.slot).then((ok) => { if (ok) { this.player.gesture('put'); this.sound.hang(); this.ui.toast('Votre vœu est sur le sapin'); } }); } }] };
    const w = this.reading;
    if (w) return { key: `tree-${w.id}-${w.text}-${w.color}`, icon: 'card', color: CARD_COLORS[w.color], tip: `« ${w.text.replace(/\s+/g, ' ')} »`, actions: [
      { key: 'square' as Key, label: 'Lire ou modifier', short: 'Lire', run: () => this.write(w) },
      { key: 'triangle' as Key, label: 'Retirer', short: 'Retirer', run: () => this.ui.confirm('Retirer ce vœu ?', 'La carte sera décrochée et effacée.', 'Retirer', () => { void this.wishes.remove(w.id); this.sound.paper(); }) }] };
    const day = seasonDay(this.clock.now(), this.target);
    if (this.over) return { key: 'tree-over', icon: 'tree', tip: 'Le sapin est complet et illuminé', actions: [{ key: 'square' as Key, label: 'Revoir le final', short: 'Revoir', run: () => this.startReplay() }] };
    return { key: `tree-day-${day}`, icon: 'tree', tip: day === 0 ? 'Les décorations arrivent bientôt' : `${shownOn(day)} décorations sur le sapin`, actions: [] };
  }
  private startReplay() { this.replay = this.clock.now(); this.cinema = 'off'; this.lastT = -1; this.near.dismiss(); this.ui.hide(); }
  private get over() { return this.clock.now() >= this.target; }

  private sit(seat: Seat = SOFA_SEAT) {
    this.near.dismiss(); this.ui.hide();
    this.seat = seat; this.slip = false;
    this.mode = 'to-seat'; this.timer = 0;
  }
  private stand() {
    if (this.mode !== 'seated') return;
    this.ui.hide(); this.keys.hide(); this.input.piano = false;
    if (this.player.body) this.player.body.keys = null;
    this.mode = 'standing'; this.timer = this.length = this.player.standUp();
  }

  /* -------------------------------------------------------------- boucle */
  private started = false;
  private intro = 0;
  start() {
    this.started = true;
    this.input.enabled = true;
    // la maison apparaît, puis la caméra vient se placer derrière le joueur
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || this.clock.now() >= this.target) this.skip();
    else { this.intro = FLIGHT + 1; document.body.classList.add('arriving'); document.querySelector<HTMLElement>('#skip')!.hidden = false; this.sound.arrive(); }
    if (!document.hidden) this.resume();
  }
  private resume() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame(this.frame); }
  private stop() { this.running = false; }
  private frame = (now: number) => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const change = this.gov.feed(raw);
    if (change === 'scale') this.resize();
    if (change === 'lower') {
      if (this.store.data.quality === 'auto' && this.level !== 'leger') { this.auto = this.level === 'ultra' ? 'moyen' : 'leger'; this.setLevel(this.auto); } else { if (this.level === 'leger' && this.gov.min > 0.5) { this.gov.min = 0.48; this.composer.multisampling = 0; } this.gov.scale = this.gov.min; this.resize(); }
    }
    this.fps = Math.round(this.gov.fps);
    this.tick(Math.min(raw, 0.1));
    this.renderer.info.reset();
    this.composer.render(raw);
  };
  /** coût d'une image : appels de dessin et triangles */
  get cost() { return { ...this.renderer.info.render }; }
  private speed = 0;
  private coast = { x: 0, z: 0 };

  private tick(dt: number) {
    const now = this.clock.now(), t = (shared.uTime.value = (performance.now() / 1000) % 3600);
    this.input.update(dt);
    this.move(dt);
    const p = this.physics.pos;
    // train
    this.train.update(dt, p);
    this.physics.setCars(this.train.positions());
    this.physics.step();
    this.kitchen.update(dt, p);
    const snow = this.snowman, twig = snow.twig;
    snow.update(dt, shared.uCover.value);
    this.physics.setExtra('bonhomme', snow.shape);
    this.player.hold(this.kitchen.held ?? twig, this.kitchen.state.hand ? GRIP[this.kitchen.state.hand] : 0);
    this.ui.hand(this.kitchen.label() ?? (twig ? { name: 'Branche', drink: false } : null), () => this.kitchen.drink(), () => { if (twig) snow.drop(); else this.kitchen.tidy(); });
    this.cat.brain.attention = this.bubble.open; this.cat.brain.listening = this.bubble.typing;
    this.cat.brain.fire = this.fire.on;
    this.cat.update(dt, p);
    // horloge : seule la date compte, jamais un minuteur
    const s = split(now, this.target), over = now >= this.target;
    if (this.replay !== null && (now - this.replay) / 1000 > FINALE.end) this.replay = null;
    const ft = this.replay !== null ? (now - this.replay) / 1000 : (now - this.target) / 1000;
    const fin = finaleAt(ft), day = seasonDay(now, this.target);
    this.finale(ft, fin);
    this.outdoors(dt, now, fin);
    const year = String(new Date(this.target).getFullYear());
    this.count.update(dt, s, seasonProgress(now, this.target), over, year, 0.35 + 0.65 * fin.room);
    this.ui.mini(s, over, this.store.data.mini);
    this.tree.update(day, fin, t);
    this.works.active = fin.fireworks;
    this.works.update(dt);
    // lumière
    this.fire.update(dt, t);
    shared.uRoom.value = fin.room;
    this.key.intensity = LIGHTS[0].power * fin.room;
    this.hearth.intensity = LIGHTS[1].power * this.fire.level;
    const fl = this.outside.flash.value;
    // dehors, il fait le temps de l'appareil ; le final se joue toujours de nuit
    const sun = fin.running ? 0 : sunlight(new Date(now));
    shared.uDay.value += (sun - shared.uDay.value) * Math.min(1, dt * 1.2);
    shared.uSky.value.copy(SKY_NIGHT).lerp(SKY_DAY, shared.uDay.value).multiplyScalar((0.4 + 0.6 * fin.room) * (1 - shared.uGrey.value * 0.14 + shared.uSun.value * 0.12)).add(new THREE.Color(fl.r * 1.5, fl.g * 1.5, fl.b * 1.5));
    // plans de caméra
    if (this.photo.open) this.photo.update(p, this.physics);
    this.arrive(dt);
    this.intro = Math.hypot(this.input.move.x, this.input.move.y) > 0.05 ? 0 : this.intro - dt;
    if (this.arrival !== null && this.intro <= 0) this.skip();
    const shot: Shot | null = this.cinema === 'on' && fin.running ? (ft < 11.5 ? SHOTS.tree : ft < 34 ? SHOTS.bay : null) : this.mirror ? this.mirror : this.writing && this.near.current?.id === 'table' ? SHOTS.table : this.close ? SHOTS.clock : this.photo.open ? this.photo.shot : this.chat ? this.chat : this.drawing.board ? this.drawing.shot() : this.keys.open ? SHOTS.piano : this.kitchen.view ? this.kitchen.view : this.arrival !== null ? this.flight : this.intro > 0 ? SHOTS.intro : null;
    this.camera.setShot(shot);
    this.showStore(shot !== null && shot === this.kitchen.view);
    document.body.classList.toggle('cinema', this.cinema === 'on' && shot !== null);
    this.camera.update(dt, p, this.physics);
    if (this.veil.enabled && this.arrival !== null) this.reveal.at(this.arrival, this.camera.camera);
    this.player.root.visible = !this.drawing.board && this.camera.camera.position.distanceTo(new THREE.Vector3(p.x, p.y + 1.3, p.z)) > (this.cinema === 'on' && shot ? 2.6 : 0.62);
    this.proximity(dt, t);
    // sons
    const cam = this.camera.camera.position, r = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.camera.quaternion);
    const hear = (x: number, z: number, range: number) => { const d = Math.hypot(x - cam.x, z - cam.z); return { near: Math.max(0, 1 - d / range) ** 1.5, pan: d < 0.1 ? 0 : (((x - cam.x) * r.x + (z - cam.z) * r.z) / d) * 0.7 }; };
    const loco = this.train.positions()[0];
    const e = this.sound.engine;
    if (e) { ears(e.ctx, cam, this.camera.camera.getWorldDirection(new THREE.Vector3())); this.jukebox.update(isOut(cam.z), this.door.open, fin.running); }
    this.sound.ambience(dt, { ...hear(-5.5, 1, 9), level: this.fire.level }, { ...hear(loco.x, loco.z, 8), speed: this.train.speed / 0.62 });
  }

  private finale(ft: number, f: FinaleState) {
    const cross = (at: number) => this.lastT < at && ft >= at && ft - this.lastT < 5;
    if (cross(0)) { this.cinema = 'on'; if (this.mode === 'free') this.close = false; if (this.drawing.board) this.undraw(); if (this.photo.open) this.offPhoto(); if (this.ui.shown && !this.ui.busy) this.ui.hide(); }
    if (cross(FINALE.dim)) this.sound.midnight();
    if (cross(FINALE.dim + FINALE.fly)) this.sound.carillon();
    if (!f.running && this.cinema !== 'off') this.cinema = 'off';
    const d = new Date(this.target), newYear = d.getMonth() === 0 && d.getDate() === 1;
    this.ui.title(f.title ? (newYear ? `Bonne année ${d.getFullYear()}` : 'C’est l’heure !') : null, `${this.store.data.name}, que vos vœux se réalisent.`);
    this.lastT = ft;
  }

  /** ce que l'avatar perçoit : le froid, le feu, le chat, la neige, le sapin */
  private feel(moving: boolean) {
    const b = this.player.body, p = this.physics.pos, h = this.player.heading; if (!b) return;
    const ahead = (x: number, z: number, far: number, wide = 0.55) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d < far && (dx * Math.sin(h) + dz * Math.cos(h)) / Math.max(d, 0.01) > wide; };
    const out = isOut(p.z), c = this.cat.brain, s = b.sense;
    s.calm = this.started && !moving && this.mode === 'free' && !this.ui.busy && !this.writing && !this.bubble.typing && this.reachCat <= 0 && !this.goal;
    s.cold = out && !b.look?.suit; s.snow = out && this.weather.flakes > 0.3;
    s.fire = this.fire.level > 0.2 && ahead(SALON.x0 + 0.4, FIREPLACE.z, 2); s.cat = c.outside === out && ahead(c.x, c.z, 1.5, 0.2); s.tree = ahead(TREE.x, TREE.z, 3.6);
    const n = this.near.current, t = n?.target(p.x, p.z), v = (x: number, y: number, z: number) => (b.gaze ??= new THREE.Vector3()).set(x, y, z);
    if (b.mood === 'admirer') v(TREE.x, 2.5, TREE.z);
    else if (this.chat || s.cat) v(c.x, 0.3, c.z);
    else if (this.keys.open) v(PIANO.x, 0.9, PIANO.z);
    else if (t && n) v(t.x, n.id === 'tree' ? 1.7 : 1.05, t.z);
    else b.gaze = null;
  }
  private move(dt: number) {
    const p = this.physics.pos, pl = this.player;
    this.timer -= dt;
    let pose: 'idle' | 'walk' | 'run' | 'sit' = 'idle', speed = 0;
    const m = this.input.move, l = Math.hypot(m.x, m.y);
    const free = this.mode === 'free' && !this.camera.fixed && !this.ui.busy;
    if (l > 0.05 && this.mode === 'seated' && !this.ui.busy) this.stand();
    if (l > 0.05 && this.close) this.close = false;
    if (l > 0.05) { this.goal = null; if (this.kitchen.view) { this.kitchen.view = null; } }
    if (l > 0.05 && this.chat && !this.bubble.typing) this.chat = null;
    if (this.chat && this.cat.brain.busyWalking && !this.bubble.typing) this.chat = null;
    if (l > 0.05 && this.bubble.typing) this.bubble.blur(); // manette ou joystick : on repart
    if (free && l > 0.05) {
      const want = (this.snowman.state.roll ? 1.15 : this.input.run ? RUN : WALK) * Math.min(1, l);
      this.speed += (want - this.speed) * (1 - Math.exp(-dt * 9));
      const { yaw } = this.camera, dx = m.x * Math.cos(yaw) - m.y * Math.sin(yaw), dz = -m.x * Math.sin(yaw) - m.y * Math.cos(yaw), k = Math.hypot(dx, dz);
      const done = this.physics.move((dx / k) * this.speed * dt, (dz / k) * this.speed * dt);
      speed = done / Math.max(dt, 0.001);
      pl.turn(Math.atan2(dx, dz), dt);
      // au doigt, la caméra suit doucement les virages
      if (this.input.touch) this.camera.yaw -= m.x * dt * 0.75;
      pose = speed < 0.12 ? 'idle' : speed > 2.3 ? 'run' : 'walk';
      this.walked += done;
      if (this.walked > 6) this.ui.hideHelp();
      this.coast.x = Math.sin(pl.heading); this.coast.z = Math.cos(pl.heading);
    } else if (free && this.speed > 0.25 && !this.goal && this.reachCat <= 0 && !this.chat) {
      // on s'arrête en un pas, pas d'un coup
      this.speed *= Math.exp(-dt * 11);
      speed = this.physics.move(this.coast.x * this.speed * dt, this.coast.z * this.speed * dt) / Math.max(dt, 0.001);
      pose = speed > 2.3 ? 'run' : speed > 0.45 ? 'walk' : 'idle';
    } else this.speed = 0;
    this.still = l > 0.05 ? 0 : this.still + dt;
    if (this.goal && this.mode === 'free') {
      const g = this.goal, dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0.03 && (g.t -= dt) > 0) { const st = Math.min(d, 1.1 * dt); this.physics.move((dx / d) * st, (dz / d) * st); }
      pl.turn(g.face, dt, 8);
      if ((d <= 0.03 || g.t <= 0) && Math.abs(Math.sin((pl.heading - g.face) / 2)) < 0.03) this.goal = null;
    }
    if (this.reachCat > 0 && this.mode === 'free') {
      const dx = this.cat.brain.x - p.x, dz = this.cat.brain.z - p.z, d = Math.hypot(dx, dz);
      if (l > 0.05) this.reachCat = 0;
      else if ((this.reachCat -= dt) <= 0 || Math.abs(d - 0.66) < 0.04) this.stroke();
      else { const v = 1.1 * Math.sign(d - 0.66), st = Math.min(Math.abs(d - 0.66), Math.abs(v) * dt) * Math.sign(v); this.physics.move((dx / d) * st, (dz / d) * st); if (v > 0) { pose = 'walk'; speed = 1.1; } }
    }
    if (this.chat && this.mode === 'free') pl.turn(Math.atan2(this.cat.brain.x - p.x, this.cat.brain.z - p.z), dt, 6);
    if (this.mirror && this.mode === 'free') { pl.heading += dt * 0.6; pl.root.rotation.y = pl.heading; }
    const seat = this.seat, facing = () => Math.abs(Math.sin((pl.heading - seat.face) / 2)) < 0.04;
    // passage étroit entre le banc et le piano : quelques pas de côté
    const sidle = (to: { x: number; z: number }) => { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), st = Math.min(d, 0.95 * dt); if (d < 0.02) return true; this.physics.teleport(p.x + (dx / d) * st, p.z + (dz / d) * st); pl.turn(Math.atan2(dx, dz), dt); pose = 'walk'; speed = 0.95; return false; };
    if (this.mode === 'to-seat' && this.slip) {
      if (sidle(seat.mid!)) { pl.turn(seat.face, dt, 9); if (facing()) { this.mode = 'sitting'; this.timer = this.length = pl.sitDown(); } }
    } else if (this.mode === 'to-seat') {
      const dx = seat.stand.x - p.x, dz = seat.stand.z - p.z, d = Math.hypot(dx, dz);
      if (d > 0.05 && this.timer > -3) { const st = Math.min(d, 1.2 * dt); this.physics.move((dx / d) * st, (dz / d) * st); pl.turn(Math.atan2(dx, dz), dt); pose = 'walk'; speed = 1.2; }
      else if (seat.mid) this.slip = true;
      else {
        pl.turn(seat.face, dt, 9);
        if (facing()) { this.mode = 'sitting'; this.timer = this.length = pl.sitDown(); this.camera.face(Math.PI / 2, 0.16); }
      }
    }
    if (this.mode === 'sitting' || this.mode === 'standing') {
      const k = Math.min(1, Math.max(0, 1 - this.timer / this.length)), u = this.mode === 'sitting' ? k : 1 - k;
      const from = seat.mid ?? seat.stand;
      this.physics.teleport(from.x + (seat.sit.x - from.x) * u, from.z + (seat.sit.z - from.z) * u);
      pl.turn(seat.face, dt);
      pose = this.mode === 'sitting' ? 'sit' : 'idle';
      if (this.timer <= 0) { if (this.mode === 'sitting') { this.mode = 'seated'; if (seat.id === 'bench') { this.keys.show(); this.input.piano = true; if (pl.body) pl.body.keys = { l: new THREE.Vector3(), r: new THREE.Vector3() }; } } else if (seat.mid) this.mode = 'leaving'; else { this.mode = 'free'; this.near.dismiss(); } }
    }
    if (this.mode === 'leaving' && sidle(seat.stand)) { this.mode = 'free'; this.near.dismiss(); }
    const hands = pl.body?.keys; if (hands) { this.piano.hand('l', hands.l); this.piano.hand('r', hands.r); }
    if (this.mode === 'seated') pose = 'sit';
    // la boule de neige roule devant lui, et le retient si elle bute
    const back = this.mode === 'free' ? this.snowman.push({ x: p.x, z: p.z, heading: pl.heading }) : null;
    if (back) this.physics.move(back.x, back.z);
    if (pl.body && this.mode === 'free') {
      const b = pl.body, on = this.snowman.state.roll !== null; b.pushing = on; this.camera.over = on || this.near.current?.id === 'snowman';
      if (on) { b.keys ??= { l: new THREE.Vector3(), r: new THREE.Vector3() }; this.snowman.hands(b.keys.l, b.keys.r, pl.heading); } else b.keys = null;
    }
    this.piano.update(dt);
    this.feel(l > 0.05);
    if (this.photo.open && pl.body) {
      const b = pl.body, c = this.camera.camera.position; b.stance = this.photo.stance; (b.gaze ??= new THREE.Vector3()).copy(c);
      if (b.stance !== 'libre' && this.mode === 'free') pl.turn(Math.atan2(c.x - p.x, c.z - p.z), dt, 5);
    }
    pl.setPose(pose, speed);
    pl.root.position.set(p.x, p.y, p.z);
    pl.update(dt);
  }
  private framed = '';
  /** placard ouvert : on le montre dans la partie de l'écran que le panneau laisse libre */
  private showStore(on: boolean) {
    const box = document.querySelector<HTMLElement>('#panel')!, r = on && !box.hidden ? box.getBoundingClientRect() : null, k = r ? `${Math.round(r.top)}-${Math.round(r.width)}-${innerWidth}` : on ? this.framed : '';
    if (k === this.framed) return;
    this.framed = k;
    if (!r) { this.camera.pan(null); return; }
    const wide = r.width < innerWidth * 0.6 && r.left > innerWidth * 0.45; // ordinateur : panneau à droite
    this.camera.pan(wide ? { x: -(innerWidth - r.left) * 0.42, y: 0 } : { x: 0, y: (60 + r.top) / 2 - innerHeight / 2 });
  }
  private length = 1;
  /** petit déplacement automatique : se placer devant un placard */
  private goal: { x: number; z: number; face: number; t: number } | null = null;

  private proximity(dt: number, t: number) {
    const p = this.physics.pos, f = this.camera.forward;
    if ((this.cinema === 'on' || this.intro > 0) && this.camera.fixed) { if (this.ui.shown && !this.ui.busy) this.ui.hide(); this.hideCat(); this.tree.mark(null, t); return; }
    // regard : moitié caméra, moitié personnage
    let fx = f.x + Math.sin(this.player.heading) * 0.8, fz = f.z + Math.cos(this.player.heading) * 0.8;
    const fl = Math.hypot(fx, fz);
    if (fl < 0.1) { fx = f.x; fz = f.z; } else { fx /= fl; fz /= fl; }
    // carte ou emplacement le plus proche, sur le sapin
    const nearest = (list: { slot: number; w: Wish | null }[], max: number) => {
      let best: { slot: number; w: Wish | null } | null = null, bd = max;
      for (const c of list) { const s = slots[c.slot].pos, d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - 1.5) * 0.3; if (d < bd) { bd = d; best = c; } }
      return best;
    };
    const holding = this.wishes.carried !== null;
    this.slot = holding ? nearest(this.wishes.freeSlots().map((slot) => ({ slot, w: null })), 1.35)?.slot ?? null : null;
    this.reading = holding ? null : nearest(this.wishes.hung.map((w) => ({ slot: w.slot, w })), 1.15)?.w ?? null;
    this.tree.mark(this.near.current?.id === 'tree' && !this.ui.busy ? this.slot : null, t);

    if (this.keys.open) { this.camera.pan({ x: 0, y: -this.keys.height * 0.42 }); if (!this.ui.busy) this.ui.hide(); this.hideCat(); return; }
    if (this.mode === 'seated') { if (!this.ui.busy) this.ui.show(this.seatPanel()); this.hideCat(); return; }
    if (this.mode !== 'free') { this.hideCat(); return; }
    // on lui écrit : la bulle reste ouverte, quoi qu'il se passe autour
    if (this.bubble.open && this.bubble.typing && !this.ui.busy) { this.showCat(); this.follow(); return; }
    if (this.photo.open) { if (this.ui.shown) this.ui.hide(); this.hideCat(); this.tree.mark(null, t); return; }
    if (this.drawing.board) { if (this.ui.shown && !this.ui.busy) this.ui.hide(); this.hideCat(); return; }
    if (this.snowman.state.roll && !this.ui.busy) { this.hideCat(); this.ui.show(this.snowman.rollPanel()); return; }
    const c = this.near.update(dt, p.x, p.z, fx, fz, this.ui.busy || this.close || this.chat !== null || this.kitchen.view !== null);
    if (this.ui.busy) { this.hideCat(); return; }
    if (c?.id === 'cat') { this.ui.hide(); this.close = false; this.showCat(); if (this.still > 0.7 && !this.own && !this.cat.brain.busyWalking) this.talkView(); this.follow(); return; }
    this.hideCat();
    if (c) this.ui.show(c.panel()); else { this.ui.hide(); this.close = false; }
  }
  /** la bulle reste au-dessus de la tête du chat */
  private follow() {
    const v = this.cat.model.top(new THREE.Vector3()), cam = this.camera.camera, vv = window.visualViewport, hidden = this.bubble.typing && vv ? Math.max(0, innerHeight - vv.height) : 0;
    this.camera.pan(hidden > 60 ? { x: 0, y: -hidden * 0.34 } : null);
    v.project(cam);
    this.bubble.place((v.x * 0.5 + 0.5) * innerWidth, v.z < 1 ? (0.5 - v.y * 0.5) * innerHeight : innerHeight * 0.6, this.face());
  }
  /** tête du personnage à l'écran, pour ne jamais poser une bulle dessus */
  private face(): Box | null {
    const p = this.player.root.position, v = new THREE.Vector3(p.x, p.y + 1.62, p.z), cam = this.camera.camera, far = cam.position.distanceTo(v);
    if (!this.player.root.visible || far < 0.5) return null;
    v.project(cam);
    if (v.z > 1) return null;
    const r = (0.2 / (far * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * innerHeight / 2, x = (v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v.y * 0.5) * innerHeight;
    return { x0: x - r, x1: x + r, y0: y - r * 1.15, y1: y + r };
  }
  private seatPanel(): PanelView { return { key: 'seat', icon: 'sofa', tip: 'Au coin du feu', actions: [{ key: 'circle', label: 'Se lever', short: 'Se lever', run: () => this.stand() }] }; }
}
