import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { amortir } from '../noyau/outils';
import type { Rendu } from '../noyau/rendu';
import type { AvatarHumain, Etat, Geste } from './avatar';

export type Essai = Etat | Geste | 'porter';
/** Cabine d'essayage : l'avatar tourne sur lui-même. Elle partage l'écran 3D du salon, qui se met en pause. */
export class Cabine {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  private angle = 0.45;
  private elan = 0;
  private pris: number | null = null;
  private avant = 0;
  private image = 0;
  private cadre = { x: 0, y: 0, l: 1, h: 1 };
  /** 0 = en pied, 1 = buste */
  private zoom = 0;
  private zoomBut = 0;
  private etat: Etat = 'repos';
  private boucle = 0;
  private calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  ouverte = false;
  constructor(private rendu: Rendu, private avatar: AvatarHumain, surface: HTMLElement, private libre: () => DOMRect) {
    const s = this.scene;
    const pmrem = new THREE.PMREMGenerator(rendu.renderer);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.42;
    pmrem.dispose();
    s.background = this.fond();
    const lampe = (c: string, i: number, x: number, y: number, z: number) => {
      const l = new THREE.DirectionalLight(c, i);
      l.position.set(x, y, z);
      s.add(l);
    };
    lampe('#ffe2bd', 2.1, 1.6, 2.6, 3);
    lampe('#7fa2ff', 1.7, -2.4, 2.2, -2.4);
    lampe('#ffb46a', 1.1, 2.6, 1.4, -2);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!, d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    d.addColorStop(0, 'rgba(2,4,14,.85)');
    d.addColorStop(0.35, 'rgba(2,4,14,.5)');
    d.addColorStop(1, 'rgba(2,4,14,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 256, 256);
    const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    const anneau = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.628, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e3b96a', transparent: true, opacity: 0.75 }));
    ombre.position.y = 0.002;
    s.add(ombre, anneau);

    surface.addEventListener('pointerdown', (e) => {
      this.pris = e.clientX;
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.pris === null) return;
      const dx = (e.clientX - this.pris) * 0.011;
      this.pris = e.clientX;
      this.angle += dx;
      this.elan = dx * 40;
    });
    for (const n of ['pointerup', 'pointercancel']) surface.addEventListener(n, () => (this.pris = null));
    addEventListener('resize', () => this.ouverte && this.mesurer());
  }
  private fond(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#070b1c';
    g.fillRect(0, 0, 256, 512);
    const d = g.createRadialGradient(128, 190, 0, 128, 190, 330);
    d.addColorStop(0, '#2c4187');
    d.addColorStop(0.45, '#131e4c');
    d.addColorStop(1, 'rgba(7,11,28,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 256, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  /** La zone libre de l'écran (au-dessus ou à gauche des choix) reçoit l'avatar. */
  mesurer(): void {
    this.rendu.dimensionner();
    const r = this.libre();
    this.cadre = { x: r.left + r.width / 2, y: r.top + r.height / 2, l: Math.max(60, r.width), h: Math.max(60, r.height) };
  }
  ouvrir(): void {
    if (this.ouverte) return;
    this.ouverte = true;
    this.zoom = this.zoomBut = 0;
    this.etat = 'repos';
    this.avatar.arreter();
    this.avatar.porter(false);
    this.scene.add(this.avatar.objet);
    this.mesurer();
    this.avant = performance.now();
    this.image = requestAnimationFrame(this.boucler);
  }
  /** Rend l'avatar à la scène du salon. */
  fermer(salon: THREE.Scene | null): void {
    if (!this.ouverte) return;
    this.ouverte = false;
    cancelAnimationFrame(this.image);
    this.avatar.arreter();
    this.avatar.objet.removeFromParent();
    salon?.add(this.avatar.objet);
  }
  /** Regarde de près le visage, ou l'avatar en entier. */
  cadrer(buste: boolean): void {
    this.zoomBut = buste ? 1 : 0;
  }
  /** Joue un geste à la demande (mode test). */
  essayer(e: Essai): void {
    this.avatar.porter(e === 'porter');
    this.etat = 'repos';
    if (e === 'repos' || e === 'marche' || e === 'course' || e === 'porter') this.etat = e === 'porter' ? 'repos' : e;
    else if (e === 's-asseoir' || e === 'assis') {
      this.etat = 'assis';
      this.avatar.geste('s-asseoir');
    } else {
      this.avatar.objet.updateMatrixWorld(true);
      this.avatar.geste(e, e === 'saisir' || e === 'poser' || e === 'cueillir' ? this.avatar.objet.localToWorld(new THREE.Vector3(-0.12, e === 'cueillir' ? 1.75 : 0.85, 0.45)) : undefined);
    }
  }
  private boucler = (t: number): void => {
    if (!this.ouverte) return;
    this.image = requestAnimationFrame(this.boucler);
    const dt = Math.min(0.05, Math.max(0, (t - this.avant) / 1000));
    this.avant = t;
    this.maj(dt);
    this.dessiner();
  };
  maj(dt: number): void {
    const o = this.avatar.objet;
    this.boucle += dt;
    if (this.pris === null) {
      this.elan = amortir(this.elan, this.calme ? 0 : 0.45, 2.2, dt);
      // de près, l'avatar reste de face et se balance doucement
      if (this.zoomBut && !this.calme && Math.abs(this.elan) < 0.6) this.angle = amortir(this.angle, Math.round(this.angle / (2 * Math.PI)) * 2 * Math.PI + Math.sin(this.boucle * 0.6) * 0.5, 2, dt);
      else this.angle += this.elan * dt;
    }
    this.zoom = amortir(this.zoom, this.zoomBut, 5, dt);
    o.position.set(0, 0, 0);
    o.rotation.set(0, this.angle, 0);
    o.visible = true;
    this.avatar.etat(this.etat, this.etat === 'course' ? 3.7 : this.etat === 'marche' ? 1.75 : 0);
    this.avatar.maj(dt);
  }
  dessiner(): void {
    const l = innerWidth, h = innerHeight, c = this.camera, q = this.cadre, tan = Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
    const haut = THREE.MathUtils.lerp(1.98, 0.68, this.zoom), large = THREE.MathUtils.lerp(1.2, 0.6, this.zoom), y = THREE.MathUtils.lerp(0.87, this.avatar.hauteurTete - 0.06, this.zoom);
    // distance qui fait tenir l'avatar dans la zone libre
    const d = Math.max((haut * h) / q.h, (large * h) / q.l) / (2 * tan);
    c.aspect = l / h;
    c.setViewOffset(l, h, l / 2 - q.x, h / 2 - q.y, l, h);
    c.position.set(0, y + d * 0.09, d);
    c.lookAt(0, y, 0);
    const r = this.rendu.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.render(this.scene, c);
  }
}
