import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { amortir, borner, doux } from '../noyau/outils';
import { masque, pieces, type Look, type Sexe } from './garde-robe';

/** AVATAR — contrat entre le joueur et son personnage. */
export type Etat = 'repos' | 'marche' | 'course' | 'assis';
export type Geste = 's-asseoir' | 'se-lever' | 'saisir' | 'poser' | 'cueillir' | 'boire' | 'caresser';
export interface Avatar {
  readonly objet: THREE.Object3D;
  /** support de l'objet porté */
  readonly main: THREE.Object3D;
  etat(e: Etat, vitesse: number): void;
  porter(oui: boolean): void;
  /** Joue un geste ; la main droite rejoint « cible » (monde) à mi-parcours, puis « contact » est appelé. */
  geste(g: Geste, cible?: THREE.Vector3, contact?: () => void): void;
  /** Interrompt le geste en cours. */
  arreter(): void;
  readonly occupe: boolean;
  /** le geste en cours empêche de marcher */
  readonly immobile: boolean;
  maj(dt: number): void;
}

const BASE = import.meta.env.BASE_URL + 'assets/avatars/';
const HAUT = /^(Spine|Neck|Head|Left(Shoulder|Arm|ForeArm|Hand)|Right(Shoulder|Arm|ForeArm|Hand))/;

interface Piece {
  nom: string;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  tout: Uint16Array | Uint32Array;
  masques: Float32Array | null;
}
/** Les fichiers compressés stockent les positions dans un petit cube : on les remet en mètres, communes à toutes les pièces. */
function decompacter(geo: THREE.BufferGeometry, m: THREE.Matrix4): void {
  const v = new THREE.Vector3(), lin = new THREE.Matrix3().setFromMatrix4(m);
  const convertir = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, delta: boolean) => {
    const r = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a as THREE.BufferAttribute, i);
      if (delta) v.applyMatrix3(lin);
      else v.applyMatrix4(m);
      v.toArray(r, i * 3);
    }
    return new THREE.BufferAttribute(r, 3);
  };
  geo.setAttribute('position', convertir(geo.getAttribute('position'), false));
  if (geo.morphAttributes.position) geo.morphAttributes.position = geo.morphAttributes.position.map((a) => convertir(a, true));
  geo.computeBoundingSphere();
}
/**
 * Priorité des couches, en mètres : à moins de quelques centimètres, la peau perd contre le pantalon,
 * qui perd contre le haut. Aucune partie du corps ne traverse donc un vêtement, quelle que soit la pose.
 */
const COUCHES: [RegExp, number][] = [[/^chaussures/, 0.006], [/^(bas|short)/, 0.016], [/^(haut|combinaison)/, 0.028], [/^visage/, 0.0312], [/^cheveux/, 0.036]];
/** Haut porté « rentré » dans le bas (voir outils/avatars/garde-robe.mjs). */
const RENTRES = ['femme/haut-2'];
function stratifier(geo: THREE.BufferGeometry, mat: THREE.MeshStandardMaterial, fichier: string, nom: string, devant: Set<number>): void {
  const n = geo.getAttribute('position').count, c = new Float32Array(n);
  if (nom === 'corps') {
    // mains et tête passent devant les vêtements, le reste de la peau derrière
    const j = geo.getAttribute('skinIndex'), w = geo.getAttribute('skinWeight');
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < 4; k++) if (devant.has(j.getComponent(i, k))) s += w.getComponent(i, k);
      c[i] = 0.031 * doux(borner(s * 2 - 0.6, 0, 1));
    }
  } else c.fill(RENTRES.includes(fichier) ? 0.01 : (COUCHES.find(([r]) => r.test(nom))?.[1] ?? 0));
  geo.setAttribute('couche', new THREE.BufferAttribute(c, 1));
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float couche;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 couchePos = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, couche / max(0.05, length(mvPosition.xyz)))), 1.0);
      gl_Position.z = couchePos.z / couchePos.w * gl_Position.w;`,
    );
  };
  mat.customProgramCacheKey = () => 'avatar-couche';
}
/** Charge les pièces à la demande et les garde en mémoire. */
export class Atelier {
  private cache = new Map<string, Promise<unknown>>();
  constructor(private gltf: GLTFLoader, private ktx2: KTX2Loader, private anisotropie = 4) {}
  private garder<T>(cle: string, faire: () => Promise<T>): Promise<T> {
    let p = this.cache.get(cle) as Promise<T> | undefined;
    if (!p) {
      p = faire();
      this.cache.set(cle, p);
      // une coupure de réseau ne doit pas condamner la pièce : on réessaiera
      p.catch(() => this.cache.delete(cle));
    }
    return p;
  }
  peau(sexe: Sexe, id: string): Promise<THREE.Texture> {
    return this.garder(`${sexe}/peau-${id}`, async () => {
      const t = await this.ktx2.loadAsync(`${BASE}${sexe}/peau-${id}.ktx2`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.anisotropie;
      return t;
    });
  }
  async lire(fichier: string): Promise<{ pieces: Piece[]; clips: THREE.AnimationClip[]; os: THREE.Object3D | null }> {
    return this.garder(fichier, async () => {
      const g = await this.gltf.loadAsync(`${BASE}${fichier}.glb`);
      const l: Piece[] = [];
      g.scene.updateMatrixWorld(true);
      const devant = new Set<number>();
      g.scene.traverse((o) => { if (/^(Head|(Left|Right)Hand)/.test(o.name) && o.userData.rang !== undefined) devant.add(o.userData.rang as number); });
      g.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const geo = o.geometry as THREE.BufferGeometry, mat = o.material as THREE.MeshStandardMaterial;
        decompacter(geo, o.matrixWorld);
        stratifier(geo, mat, fichier, fichier.endsWith('/corps') ? o.name : fichier.split('/')[1], devant);
        const m = (geo.getAttribute('_cache') as THREE.BufferAttribute | undefined) ?? null;
        for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = this.anisotropie;
        l.push({ nom: o.name, geo, mat, tout: geo.index!.array.slice() as Uint16Array, masques: m ? Float32Array.from({ length: m.count }, (_, i) => m.getX(i)) : null });
      });
      return { pieces: l, clips: g.animations, os: g.scene.getObjectByName('Hips') ?? null };
    });
  }
}

/** Un corps complet : squelette, maillages habillés, deux couches d'animation. */
class Corps {
  readonly groupe = new THREE.Group();
  readonly os = new Map<string, THREE.Bone>();
  readonly squelette: THREE.Skeleton;
  readonly mixer: THREE.AnimationMixer;
  readonly mixerHaut: THREE.AnimationMixer;
  readonly actions = new Map<string, THREE.AnimationAction>();
  readonly actionsHaut = new Map<string, THREE.AnimationAction>();
  /** squelette fantôme : la couche du haut du corps y est calculée puis mélangée */
  readonly fantome = new Map<string, THREE.Object3D>();
  private maillages: THREE.SkinnedMesh[] = [];
  private paupieres: number[][] = [];
  private suivant = 2;
  private cligne = -1;
  /** épaisseur de semelle ajoutée sous le pied */
  semelle = 0;
  constructor(racine: THREE.Object3D, clips: THREE.AnimationClip[]) {
    const rangs = new Map<string, number>();
    const copier = (o: THREE.Object3D, p: THREE.Object3D) => {
      const b = new THREE.Bone();
      b.name = o.name;
      b.position.copy(o.position);
      p.add(b);
      this.os.set(b.name, b);
      rangs.set(b.name, o.userData.rang as number);
      o.children.forEach((c) => copier(c, b));
    };
    copier(racine, this.groupe);
    this.groupe.updateMatrixWorld(true);
    this.squelette = new THREE.Skeleton([...this.os.values()].sort((a, b) => rangs.get(a.name)! - rangs.get(b.name)!));
    const f = new THREE.Group();
    this.os.forEach((_, n) => {
      const o = new THREE.Object3D();
      o.name = n;
      f.add(o);
      this.fantome.set(n, o);
    });
    this.mixer = new THREE.AnimationMixer(this.groupe);
    this.mixerHaut = new THREE.AnimationMixer(f);
    for (const c of clips) {
      const a = this.mixer.clipAction(c);
      a.play();
      a.setEffectiveWeight(c.name === 'repos' ? 1 : 0);
      this.actions.set(c.name, a);
      const h = this.mixerHaut.clipAction(new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => HAUT.test(t.name))));
      h.play();
      h.setEffectiveWeight(0);
      this.actionsHaut.set(c.name, h);
    }
  }
  /** Remplace les maillages. L'ordre des os du fichier est celui du squelette. */
  habiller(l: Piece[], bits: number, peau: THREE.Texture): void {
    for (const m of this.maillages) this.groupe.remove(m);
    this.maillages = [];
    this.paupieres = [];
    for (const p of l) {
      if (p.masques) {
        const idx: number[] = [], t = p.tout, k = p.masques;
        for (let i = 0; i < t.length; i += 3) if (!(k[t[i]] & bits && k[t[i + 1]] & bits && k[t[i + 2]] & bits)) idx.push(t[i], t[i + 1], t[i + 2]);
        p.geo.setIndex(idx);
      }
      const m = new THREE.SkinnedMesh(p.geo, p.mat);
      m.name = p.nom;
      m.bind(this.squelette, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = p.nom !== 'visage';
      m.receiveShadow = false;
      if (p.nom === 'corps') {
        p.mat.map = peau;
        p.mat.needsUpdate = true;
      }
      if (p.nom === 'visage') m.renderOrder = 1;
      if (m.morphTargetInfluences) this.paupieres.push(m.morphTargetInfluences);
      this.groupe.add(m);
      this.maillages.push(m);
    }
  }
  /** Clignement des yeux, toutes les 2 à 6 secondes. */
  cligner(dt: number): void {
    this.suivant -= dt;
    if (this.suivant < 0) {
      this.suivant = 2 + Math.random() * 4;
      this.cligne = 0;
    }
    if (this.cligne < 0) return;
    this.cligne += dt / 0.2;
    const v = this.cligne >= 1 ? 0 : Math.sin(this.cligne * Math.PI);
    if (this.cligne >= 1) this.cligne = -1;
    for (const p of this.paupieres) p[0] = v;
  }
}

interface EnCours {
  nom: Geste;
  /** animation jouée, sur tout le corps ou seulement le haut */
  clip: string;
  entier: boolean;
  t: number;
  duree: number;
  de: number;
  a: number;
  contact: number;
  cible: THREE.Vector3 | null;
  surContact: (() => void) | null;
}
/** clip, corps entier ?, extrait [de, à] en secondes, durée jouée, instant du contact (0-1) */
const GESTES: Record<Geste, { clip: string; entier: boolean; de: number; a: number; duree: number; contact: number }> = {
  's-asseoir': { clip: 's-asseoir', entier: true, de: 0.12, a: 1.3, duree: 1.0, contact: 1 },
  'se-lever': { clip: 'se-lever', entier: true, de: 0, a: 1.03, duree: 0.85, contact: 1 },
  saisir: { clip: 'saisir', entier: false, de: 0, a: 0.3, duree: 0.75, contact: 0.5 },
  poser: { clip: 'saisir', entier: false, de: 0.3, a: 0, duree: 0.75, contact: 0.5 },
  cueillir: { clip: 'cueillir', entier: false, de: 0, a: 2.2, duree: 1.3, contact: 0.45 },
  boire: { clip: 'boire', entier: false, de: 0, a: 3, duree: 3, contact: 0.5 },
  caresser: { clip: 'caresser', entier: true, de: 0, a: 5.2, duree: 4.6, contact: 0.5 },
};

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

export class AvatarHumain implements Avatar {
  readonly objet = new THREE.Group();
  readonly main = new THREE.Group();
  look: Look | null = null;
  private corps: Corps | null = null;
  private corpsPar = new Map<Sexe, Corps>();
  private demande = 0;
  private courant: Etat = 'repos';
  private vitesse = 0;
  private porteBut = 0;
  private porte = 0;
  private fait: EnCours | null = null;
  private poidsGeste = 0;
  /** orientations avant mélange : remises avant chaque calcul pour ne rien accumuler */
  private avant = new Map<string, THREE.Quaternion>();
  constructor(private atelier: Atelier) {
    this.main.position.set(0, 1.14, 0.33);
    this.main.rotation.x = -0.5;
    this.main.visible = false;
    this.objet.add(this.main);
  }
  get pret(): boolean {
    return !!this.corps;
  }
  /** Charge puis enfile tout d'un coup : le personnage n'est jamais à moitié habillé. */
  async habiller(l: Look): Promise<boolean> {
    const n = ++this.demande, noms = pieces(l);
    const [corps, peau, ...reste] = await Promise.all([this.atelier.lire(`${l.sexe}/corps`), this.atelier.peau(l.sexe, l.peau), ...noms.map((p) => this.atelier.lire(`${l.sexe}/${p}`))]);
    if (n !== this.demande) return false; // un autre choix est arrivé entre-temps
    let c = this.corpsPar.get(l.sexe);
    if (!c) this.corpsPar.set(l.sexe, (c = new Corps(corps.os!, corps.clips)));
    c.habiller([...corps.pieces, ...reste.flatMap((r) => r.pieces)], masque(noms), peau);
    c.groupe.position.y = l.combinaison ? 0.018 : 0.012;
    if (this.corps !== c) {
      if (this.corps) this.objet.remove(this.corps.groupe);
      this.corps = c;
      this.objet.add(c.groupe);
      this.avant.clear();
    }
    this.look = l;
    this.maj(0);
    return true;
  }
  etat(e: Etat, vitesse: number): void {
    this.courant = e;
    this.vitesse = vitesse;
  }
  porter(oui: boolean): void {
    this.porteBut = oui ? 1 : 0;
    if (!oui) this.main.visible = false;
  }
  get occupe(): boolean {
    return !!this.fait;
  }
  get immobile(): boolean {
    return !!this.fait && this.fait.nom !== 'boire';
  }
  /** hauteur des yeux, pour cadrer le visage */
  get hauteurTete(): number {
    return this.corps?.os.get('Head')?.getWorldPosition(v1).y ?? 1.5;
  }
  geste(g: Geste, cible?: THREE.Vector3, contact?: () => void): void {
    this.fait?.surContact?.();
    const d = GESTES[g];
    // au-dessus de l'épaule, le corps suit l'animation « cueillir »
    const f = g === 'saisir' || g === 'poser' ? (cible && cible.y > 1.35 ? GESTES.cueillir : d) : d;
    this.fait = { nom: g, clip: f.clip, entier: f.entier, t: 0, duree: f.duree, de: f.de, a: f.a, contact: f.contact, cible: cible?.clone() ?? null, surContact: contact ?? null };
    if (!this.corps) this.fait = null, contact?.();
  }
  /** Arrête net (changement de lieu). */
  arreter(): void {
    this.fait?.surContact?.();
    this.fait = null;
    this.poidsGeste = 0;
  }
  maj(dt: number): void {
    const c = this.corps;
    if (!c) {
      // pas encore de corps (chargement) : les événements du jeu ne doivent pas attendre
      this.arreter();
      return;
    }
    this.avant.forEach((q, n) => c.os.get(n)!.quaternion.copy(q));
    // ----- geste en cours
    const f = this.fait;
    let bras = 0;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.duree);
      const entree = f.nom === 'se-lever' ? 1 : borner((f.t * f.duree) / 0.18, 0, 1), sortie = f.nom === 's-asseoir' ? 1 : borner(((1 - f.t) * f.duree) / 0.25, 0, 1);
      this.poidsGeste = doux(Math.min(entree, sortie));
      if (f.nom === 'boire') {
        // la main monte jusqu'aux lèvres, reste, puis redescend
        c.groupe.updateMatrixWorld(true);
        f.cible = c.os.get('Head')!.getWorldPosition(f.cible ?? new THREE.Vector3()).add(v1.set(-0.11, -0.05, 0.13).applyQuaternion(this.objet.getWorldQuaternion(q1)));
        bras = doux(borner(Math.min(f.t / 0.28, (1 - f.t) / 0.28), 0, 1));
      } else if (f.cible) bras = f.t < f.contact ? doux(f.t / f.contact) : doux((1 - f.t) / (1 - f.contact));
      if (f.t >= f.contact && f.surContact) {
        const s = f.surContact;
        f.surContact = null;
        s();
      }
    } else this.poidsGeste = 0;
    const plein = f?.entier ? this.poidsGeste : 0;
    // ----- couche 1 : déplacement, position assise et gestes du corps entier
    const allure: Record<string, number> = { marche: borner(this.vitesse / 1.5, 0.55, 1.6), course: borner(this.vitesse / 3.35, 0.7, 1.4) };
    c.actions.forEach((a, n) => {
      if (allure[n]) a.setEffectiveTimeScale(allure[n]);
      const boucle = n === 'repos' || n === 'marche' || n === 'course' || n === 'assis';
      if (boucle) {
        a.userDataPoids = dt ? amortir(a.userDataPoids ?? (n === this.courant ? 1 : 0), n === this.courant ? 1 : 0, 9, dt) : n === this.courant ? 1 : 0;
        a.setEffectiveWeight(a.userDataPoids * (1 - plein));
      } else {
        const actif = f?.entier && f.clip === n;
        a.setEffectiveWeight(actif ? plein : 0);
        a.setEffectiveTimeScale(0);
        if (actif) a.time = f.de + (f.a - f.de) * f.t;
      }
    });
    c.mixer.update(dt);
    // ----- couche 2 : haut du corps (porter, saisir, boire)
    this.porte = amortir(this.porte, this.porteBut, 9, dt);
    this.main.visible = this.porteBut > 0 && this.porte > 0.35;
    const haut = f && !f.entier ? this.poidsGeste : 0, total = Math.max(this.porte, haut);
    this.avant.clear();
    if (total > 0.005) {
      c.actionsHaut.forEach((a, n) => {
        const g = f && !f.entier && f.clip === n;
        a.setEffectiveWeight(n === 'porter' ? this.porte * (1 - haut) + 1e-4 : g ? haut : 0);
        a.setEffectiveTimeScale(0);
        if (g) a.time = f.de + (f.a - f.de) * f.t;
      });
      c.mixerHaut.update(0);
      c.fantome.forEach((o, n) => {
        if (!HAUT.test(n)) return;
        const b = c.os.get(n)!;
        this.retenir(n, b);
        // le buste suit à moitié pour garder l'élan de la marche ; la tête reste libre
        const k = /^(Spine|Neck)/.test(n) ? 0.55 : n === 'Head' ? 0.35 : 1;
        b.quaternion.slerp(o.quaternion, total * k);
      });
    }
    // ----- mains et pieds guidés (IK)
    this.objet.updateMatrixWorld(true);
    if (this.objet.position.y > 0.005) this.poserPieds(this.objet.position.y);
    if (this.porte > 0.01) {
      this.objet.getWorldQuaternion(q2);
      for (const s of [1, -1]) {
        const cible = this.main.localToWorld(v4.set(s * 0.125, -0.09, -0.11));
        this.tendre(s > 0 ? 'LeftArm' : 'RightArm', cible, this.porte * (f && !f.entier && s < 0 ? 1 - bras : 1));
      }
    }
    if (f?.cible && bras > 0.01) {
      if (f.nom !== 'boire') this.pencher(f.cible, bras);
      this.tendre('RightArm', f.cible, bras);
    }
    c.cligner(dt);
    if (f && f.t >= 1) {
      this.fait = null;
      if (f.nom === 's-asseoir') this.poids('assis');
      if (f.nom === 'se-lever') this.poids('repos');
    }
  }
  /** Le clip de transition se termine exactement dans cette pose : on y passe sans fondu. */
  private poids(nom: string): void {
    this.corps!.actions.forEach((a, n) => {
      if (a.userDataPoids !== undefined) a.userDataPoids = n === nom ? 1 : 0;
    });
  }
  private retenir(n: string, b: THREE.Object3D): void {
    if (!this.avant.has(n)) this.avant.set(n, b.quaternion.clone());
  }
  /** Le buste s'incline vers une cible basse ou lointaine. */
  private pencher(cible: THREE.Vector3, k: number): void {
    const c = this.corps!, e = c.os.get('RightArm')!.getWorldPosition(v1), d = v2.copy(cible).sub(e);
    const trop = Math.max(0, d.length() - 0.5);
    if (trop < 0.01) return;
    const angle = borner(trop * 1.5, 0, 0.85) * k;
    // axe horizontal perpendiculaire à la direction de la cible
    const axe = v3.set(d.z, 0, -d.x).normalize();
    for (const [n, part] of [['Spine', 0.5], ['Spine1', 0.3], ['Spine2', 0.2]] as const) {
      const b = c.os.get(n)!;
      this.retenir(n, b);
      this.tourner(b, q1.setFromAxisAngle(axe, angle * part));
    }
    this.objet.updateMatrixWorld(true);
  }
  /** Applique une rotation exprimée dans le monde. */
  private tourner(o: THREE.Object3D, r: THREE.Quaternion): void {
    const p = o.parent!.getWorldQuaternion(new THREE.Quaternion());
    o.quaternion.premultiply(p.clone().invert().multiply(r).multiply(p));
    o.updateMatrixWorld(true);
  }
  /** Assis plus haut que l'animation : les pieds redescendent au sol, un peu plus loin devant. */
  private poserPieds(h: number): void {
    const c = this.corps!, devant = v4.set(0, 0, 1).applyQuaternion(this.objet.getWorldQuaternion(q1)).clone();
    for (const s of ['Left', 'Right']) {
      const pied = c.os.get(s + 'Foot')!, q = pied.getWorldQuaternion(new THREE.Quaternion());
      const but = pied.getWorldPosition(new THREE.Vector3()).addScaledVector(devant, h * 0.35);
      but.y -= h;
      this.tendre(s === 'Left' ? 'LeftUpLeg' : 'RightUpLeg', but, 1);
      // la semelle reste à plat
      this.retenir(s + 'Foot', pied);
      pied.quaternion.copy(pied.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
      pied.updateMatrixWorld(true);
    }
  }
  /** IK à deux os : épaule et coude placent le poignet sur la cible (ou hanche, genou, cheville). */
  private tendre(racine: 'LeftArm' | 'RightArm' | 'LeftUpLeg' | 'RightUpLeg', cible: THREE.Vector3, k: number): void {
    const jambe = racine.endsWith('Leg'), cote = racine.startsWith('Left') ? 'Left' : 'Right', milieu = cote + (jambe ? 'Leg' : 'ForeArm');
    const c = this.corps!, bras = c.os.get(racine)!, avant = c.os.get(milieu)!, main = c.os.get(cote + (jambe ? 'Foot' : 'Hand'))!;
    this.retenir(racine, bras);
    this.retenir(milieu, avant);
    const q0 = bras.quaternion.clone(), q3 = avant.quaternion.clone();
    const a = bras.getWorldPosition(new THREE.Vector3()), b = avant.getWorldPosition(new THREE.Vector3()), m = main.getWorldPosition(new THREE.Vector3());
    const l1 = a.distanceTo(b), l2 = b.distanceTo(m), but = cible.clone();
    const d = borner(a.distanceTo(but), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004);
    but.sub(a).setLength(d).add(a);
    const axe = but.clone().sub(a).normalize();
    // le coude reste dans le plan où l'animation le place, vers le bas et l'extérieur
    const coude = b.clone().sub(a);
    coude.addScaledVector(v3.set(0, -1, 0), jambe ? 0 : 0.12).addScaledVector(axe, -coude.dot(axe)).normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const nb = a.clone().addScaledVector(axe, x).addScaledVector(coude, h);
    this.tourner(bras, new THREE.Quaternion().setFromUnitVectors(b.sub(a).normalize(), nb.clone().sub(a).normalize()));
    avant.getWorldPosition(b);
    main.getWorldPosition(m);
    this.tourner(avant, new THREE.Quaternion().setFromUnitVectors(m.sub(b).normalize(), but.sub(b).normalize()));
    if (k < 1) {
      bras.quaternion.slerp(q0, 1 - k);
      avant.quaternion.slerp(q3, 1 - k);
      bras.updateMatrixWorld(true);
    }
  }
}
declare module 'three' {
  interface AnimationAction {
    /** poids lissé des boucles de base */
    userDataPoids?: number;
  }
}
