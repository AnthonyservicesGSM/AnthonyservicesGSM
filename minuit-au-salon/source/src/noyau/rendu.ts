import * as THREE from 'three';
import { BloomEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, BlendFunction } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { Qualite } from './memoire';

export type Niveau = Exclude<Qualite, 'auto'>;
interface Reglage {
  dpr: number;
  ombre: number;
  textures: '1k' | '2k';
  flocons: number;
}
export const NIVEAUX: Record<Niveau, Reglage> = {
  leger: { dpr: 1, ombre: 512, textures: '1k', flocons: 700 },
  moyen: { dpr: 1.5, ombre: 1024, textures: '2k', flocons: 1400 },
  ultra: { dpr: 2, ombre: 2048, textures: '2k', flocons: 2600 },
};

/** Choix de départ selon l'appareil ; ensuite les FPS mesurés décident. */
export function niveauAppareil(gl: THREE.WebGLRenderer): Niveau {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const memoire = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? (mobile ? 4 : 8);
  const coeurs = navigator.hardwareConcurrency ?? 4;
  const ext = gl.getContext().getExtension('WEBGL_debug_renderer_info');
  const carte = ext ? String(gl.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|basic render/i.test(carte)) return 'leger';
  if (mobile) {
    if (memoire <= 3 || coeurs <= 4 || /Mali-(4|T|G3|G5[12])|Adreno \(TM\) ([345]|6[01])|PowerVR/i.test(carte)) return 'leger';
    return 'moyen';
  }
  if (memoire <= 4 || /Intel.*(HD|UHD)/i.test(carte)) return 'moyen';
  return 'ultra';
}

/** Rendu : trois niveaux, résolution dynamique, bloom modéré, AO, tons ACES. */
export class Rendu {
  readonly renderer: THREE.WebGLRenderer;
  niveau: Niveau = 'moyen';
  auto = true;
  private composer: EffectComposer | null = null;
  private echelle = 1;
  private images = 0;
  private duree = 0;
  private stable = 0;
  private bas = 0;
  fps = 60;
  /** ordres de dessin de la dernière image */
  appels = 0;
  triangles = 0;
  surNiveau: (n: Niveau) => void = () => {};
  surTaille: (dpr: number) => void = () => {};

  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
  }
  /** Branche la vraie scène une fois chargée. */
  lier(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
  }
  get dpr(): number {
    return Math.min(devicePixelRatio || 1, NIVEAUX[this.niveau].dpr) * this.echelle;
  }
  choisir(n: Niveau): void {
    this.niveau = n;
    this.echelle = 1;
    this.bas = this.stable = 0;
    this.composer?.dispose();
    this.composer = null;
    if (n !== 'leger') {
      const c = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: n === 'ultra' ? 4 : 2 });
      c.addPass(new RenderPass(this.scene, this.camera));
      if (n === 'ultra') {
        const ao = new N8AOPostPass(this.scene, this.camera, 1, 1);
        // sinon les points lumineux laissent des carrés sans ombre
        ao.autoDetectTransparency = false;
        ao.configuration.transparencyAware = false;
        Object.assign(ao.configuration, { aoRadius: 0.55, distanceFalloff: 0.6, intensity: 2.2, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false });
        ao.setQualityMode('Medium');
        c.addPass(ao);
      }
      const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.95, luminanceSmoothing: 0.25, intensity: n === 'ultra' ? 0.85 : 0.75, radius: 0.72, levels: n === 'ultra' ? 7 : 6 });
      const tons = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
      const vignette = new VignetteEffect({ darkness: 0.42, offset: 0.28 });
      const grain = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: true });
      grain.blendMode.opacity.value = 0.16;
      c.addPass(new EffectPass(this.camera, ...(n === 'ultra' ? [new SMAAEffect()] : []), bloom, tons, vignette, grain));
      this.composer = c;
    }
    this.surNiveau(n);
    this.dimensionner();
  }
  dimensionner(): void {
    const l = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(l, h, false);
    this.composer?.setSize(l, h, false);
    this.surTaille(this.dpr);
  }
  rendre(dt: number): void {
    this.renderer.info.reset();
    if (this.composer) {
      // le compositeur applique lui-même les tons : pas de double correction
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.composer.render(dt);
    } else {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.render(this.scene, this.camera);
    }
    this.appels = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }
  /** Résolution dynamique : baisse vite si les FPS chutent, remonte prudemment. */
  mesurer(dtReel: number, permis: boolean): void {
    if (dtReel <= 0 || dtReel > 0.5) return;
    this.images++;
    this.duree += dtReel;
    if (this.duree < 1.2) return;
    this.fps = this.images / this.duree;
    this.images = this.duree = 0;
    if (!permis) return;
    if (this.fps < 45 && this.echelle > 0.62) {
      this.echelle = Math.max(0.6, this.echelle * (this.fps < 30 ? 0.8 : 0.9));
      this.stable = 0;
      this.dimensionner();
    } else if (this.fps < 32) {
      this.stable = 0;
      if (this.auto && ++this.bas >= 3 && this.niveau !== 'leger') this.choisir(this.niveau === 'ultra' ? 'moyen' : 'leger');
    } else if (this.fps > 56 && this.echelle < 1) {
      if (++this.stable >= 6) {
        this.stable = 0;
        this.echelle = Math.min(1, this.echelle * 1.1);
        this.dimensionner();
      }
    } else this.bas = 0;
  }
}
