import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CompteARebours } from '../compte/compte';
import { emblemeCanvas } from '../interface/logo';
import type { Horloge } from '../noyau/horloge';
import type { Physique } from '../joueur/physique';
import { Sapin } from '../sapin/sapin';
import { Voeux } from '../voeux/voeux';
import { construireRects, geometries } from './architecture';
import { Cheminee } from './cheminee';
import { Decor } from './decor';
import { creerBaie, creerExterieur, temps } from './exterieur';
import { Feux } from './feux';
import { canaux, chargerAtlas, majUniformes } from './lumiere';
import { Materiaux } from './materiaux';
import { Train } from './train';

const BASE = import.meta.env.BASE_URL + 'assets/';
const FLOCONS_MAX = 2600;

/** Assemble toute la maison. Les parties 2 et 3 ajoutent leurs objets dans « scene » puis dans maj(). */
export class Monde {
  readonly scene = new THREE.Scene();
  readonly train = new Train();
  readonly feux = new Feux();
  cheminee!: Cheminee;
  sapin!: Sapin;
  decor!: Decor;
  compte!: CompteARebours;
  voeux!: Voeux;
  mats!: Materiaux;
  personnage!: GLTF;
  private flocons!: THREE.Points;
  private verre!: THREE.ShaderMaterial;
  private soleil = new THREE.DirectionalLight('#ffd3a0', 1);
  private lustre = new THREE.PointLight('#ffc185', 1, 13, 1.6);
  private wagons: number[] = [];

  static async charger(renderer: THREE.WebGLRenderer, horloge: Horloge, progres: (k: number) => void): Promise<Monde> {
    const m = new Monde();
    const ktx2 = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer);
    const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    const images = new THREE.TextureLoader();
    m.mats = new Materiaux(ktx2, BASE, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    // progression : pondérée par le poids réel de chaque fichier
    const parts: Record<string, [number, number]> = { decor: [5.4, 0], tex: [2.1, 0], hdr: [0.55, 0], perso: [0.25, 0], reste: [0.6, 0] };
    const total = Object.values(parts).reduce((s, p) => s + p[0], 0);
    const avancer = (n: string, k: number) => {
      parts[n][1] = Math.max(parts[n][1], Math.min(1, k));
      progres(Object.values(parts).reduce((s, p) => s + p[0] * p[1], 0) / total);
    };
    const suivi = (n: string, poids: number) => (e: ProgressEvent) => avancer(n, e.loaded / (poids * 1e6));
    const image = async (n: string) => {
      const t = await images.loadAsync(BASE + 'textures/' + n);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    await Promise.all([document.fonts.load('40px Chiffres', '0123456789'), document.fonts.load('40px Marcellus', 'Minuit'), document.fonts.load('30px "Figtree Variable"', 'Minuit é')]).catch(() => []);
    const [gDecor, gPerso, hdr, rameaux, foret, normaleNeige, logo] = await Promise.all([
      gltf.loadAsync(BASE + 'decor.glb', suivi('decor', 5.41)),
      gltf.loadAsync(BASE + 'personnage.glb', suivi('perso', 0.223)),
      new HDRLoader().loadAsync(BASE + 'salon.hdr', suivi('hdr', 0.516)),
      image('rameaux.webp'),
      image('foret.webp'),
      m.mats.neige(),
      emblemeCanvas('#33230c'),
      m.mats.textures_('1k', (k) => avancer('tex', k)),
      chargerAtlas(BASE).then(() => avancer('reste', 1)),
    ]);
    m.personnage = gPerso;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    m.construire(renderer, horloge, gDecor, hdr, rameaux, foret, normaleNeige, logo);
    return m;
  }

  private construire(renderer: THREE.WebGLRenderer, horloge: Horloge, gDecor: GLTF, hdr: THREE.Texture, rameaux: THREE.Texture, foret: THREE.Texture, normaleNeige: THREE.Texture, logo: HTMLCanvasElement): void {
    const s = this.scene;
    s.background = new THREE.Color('#04060f');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envHdri = pmrem.fromEquirectangular(hdr).texture;
    s.environment = envHdri;
    s.environmentIntensity = 0.45;

    geometries(construireRects()).forEach((g, nom) => {
      const mesh = new THREE.Mesh(g, this.mats.archi[nom]);
      mesh.name = nom;
      mesh.receiveShadow = nom !== 'brique';
      mesh.matrixAutoUpdate = false;
      s.add(mesh);
    });
    const ext = creerExterieur(foret, normaleNeige, FLOCONS_MAX);
    this.flocons = ext.flocons;
    const baie = creerBaie(this.mats.noir);
    this.verre = baie.verre;
    this.cheminee = new Cheminee(this.mats.noir);
    this.decor = new Decor(gDecor, this.mats, rameaux, logo);
    this.sapin = new Sapin(rameaux, envHdri);
    this.compte = new CompteARebours(horloge);
    this.voeux = new Voeux(this.sapin.emplacements);
    s.add(ext.groupe, baie.groupe, this.cheminee.groupe, this.decor.groupe, this.sapin.groupe, this.train.groupe, this.compte.groupe, this.voeux.groupe, this.feux.points);

    // Lumière directe des meubles et du personnage (la maison a sa lumière pré-calculée)
    const o = this.soleil.shadow;
    this.soleil.castShadow = true;
    Object.assign(o.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 7 });
    o.bias = -0.0008;
    o.normalBias = 0.02;
    o.radius = 5;
    s.add(this.soleil, this.soleil.target);
    this.lustre.position.set(0, 4.35, 0.6);
    s.add(this.lustre);

    // Capture de la vraie pièce : reflets de la baie vitrée, des métaux et du parquet
    this.maj(0, 0.016, { x: 40, z: 40 }, 1, horloge.maintenant());
    s.updateMatrixWorld(true);
    const cible = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cube = new THREE.CubeCamera(0.1, 200, cible);
    cube.position.set(-0.5, 1.7, 0.3);
    const verre = s.getObjectByName('verre')!;
    verre.visible = false;
    cube.update(renderer, s);
    verre.visible = true;
    this.verre.uniforms.env.value = cible.texture;
    s.environment = pmrem.fromCubemap(cible.texture).texture;
    s.environmentIntensity = 1;
    pmrem.dispose();
  }

  brancherPhysique(p: Physique): void {
    this.wagons = this.train.voitures.map((v) => p.ajouterMobile(0.13, 0.26, v.long));
  }
  regler(ombre: number, flocons: number): void {
    const s = this.soleil.shadow;
    if (s.mapSize.x !== ombre) {
      s.mapSize.set(ombre, ombre);
      s.map?.dispose();
      s.map = null;
    }
    this.flocons.geometry.setDrawRange(0, flocons);
  }
  taille(dpr: number): void {
    const k = dpr * Math.min(1.35, Math.max(0.6, innerHeight / 850));
    (this.flocons.material as THREE.ShaderMaterial).uniforms.dpr.value = k;
    this.sapin.regler(k);
    this.feux.regler(k);
  }
  /** joueur : position ; maison : variateur général (final) */
  maj(t: number, dt: number, joueur: { x: number; z: number }, maison: number, instant: number, physique?: Physique): void {
    temps.value = t;
    this.cheminee.maj(t, dt);
    this.train.maj(t, dt, joueur.x, joueur.z);
    this.sapin.maj(t);
    this.feux.maj(t);
    this.voeux.maj(t);
    this.decor.maj(instant, maison);
    this.compte.maj(t, dt, maison);
    canaux.maison.force = maison;
    this.lustre.intensity = 9 * maison;
    this.soleil.intensity = 0.75 * maison;
    this.scene.environmentIntensity = 0.3 + 0.7 * maison;
    this.verre.uniforms.force.value = 0.35 + 0.65 * maison;
    this.soleil.target.position.set(joueur.x, 0.8, joueur.z);
    this.soleil.position.set(joueur.x + 0.75, 5, joueur.z + 0.5);
    majUniformes();
    if (physique) this.train.voitures.forEach((v, i) => physique.placerMobile(this.wagons[i], v.mesh));
  }
}
