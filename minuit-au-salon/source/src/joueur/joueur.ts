import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DEPART } from '../noyau/plan';
import { amortir, doux, ecartAngle } from '../noyau/outils';
import type { Physique } from './physique';

/**
 * AVATAR — interface que la partie 2 pourra remplacer par un autre personnage.
 * Il suffit de fournir le même contrat : un objet 3D, une pose par état, un objet porté.
 */
export type Etat = 'repos' | 'marche' | 'course' | 'assis';
export interface Avatar {
  readonly objet: THREE.Object3D;
  readonly main: THREE.Object3D;
  etat(e: Etat, vitesse: number): void;
  porter(oui: boolean): void;
  maj(dt: number): void;
}

export class AvatarSimple implements Avatar {
  readonly objet = new THREE.Group();
  readonly main = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private courant: Etat = 'repos';
  private porte = 0;
  private porteBut = 0;
  private os = new Map<string, THREE.Object3D>();
  constructor(gltf: GLTF) {
    const m = gltf.scene;
    m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m, true);
    const e = 1.74 / (b.max.y - b.min.y);
    m.scale.multiplyScalar(e);
    m.position.y = -b.min.y * e;
    this.objet.add(m);
    const couleurs: Record<string, [string, number]> = { Shirt: ['#7f1420', 0.95], Pants: ['#1d2740', 0.9], Eyes: ['#0b0706', 0.2], Skin: ['#6b4028', 0.55], Hair: ['#120d0b', 0.9] };
    m.traverse((o) => {
      this.os.set(o.name.replace(/[._]/g, ''), o);
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.frustumCulled = false;
      const mats = (Array.isArray(o.material) ? o.material : [o.material]) as THREE.MeshStandardMaterial[];
      for (const q of mats) {
        const c = couleurs[q.name];
        if (!c) continue;
        q.color.set(c[0]);
        q.roughness = c[1];
        q.metalness = 0;
        if (q.name === 'Shirt') this.pull(q, o);
      }
    });
    this.mixer = new THREE.AnimationMixer(m);
    for (const c of gltf.animations) {
      const a = this.mixer.clipAction(c);
      a.play();
      a.setEffectiveWeight(c.name === 'repos' ? 1 : 0);
      this.actions.set(c.name, a);
    }
    this.objet.add(this.main);
    this.main.position.set(0, 1.12, 0.36);
    this.main.rotation.x = -0.5;
    this.main.visible = false;
  }
  /** Pull de Noël : motif jacquard calculé dans la pose de repos du modèle. */
  private pull(m: THREE.MeshStandardMaterial, o: THREE.Mesh): void {
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox!, d = b.getSize(new THREE.Vector3());
    m.onBeforeCompile = (s) => {
      s.uniforms.b0 = { value: b.min };
      s.uniforms.b1 = { value: d };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform vec3 b0, b1;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = vec3( position.x, position.y, position.z - b0.z );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace(
        '#include <color_fragment>',
        `// dans la pose de repos : bras étendus selon x, corps debout selon z
         float bras = step( 0.235, abs( vB.x ) );
         vec2 q = ( bras > 0.5 ? vec2( vB.y, abs( vB.x ) - 0.235 ) : vec2( vB.x, vB.z ) ) * 88.0;
         vec2 c = floor( q ); float x = abs( mod( c.x, 12.0 ) - 6.0 ), r = bras > 0.5 ? c.y - 7.0 : c.y - 31.0;
         float bande = step( 0.0, r ) * step( r, 13.0 );
         float blanc = bande * ( step( r, 0.5 ) + step( 12.5, r ) + step( abs( r - 6.5 ), 3.6 ) * step( x, 3.8 - abs( r - 6.5 ) ) * step( 0.5, abs( x - 1.0 ) ) );
         blanc += ( step( abs( r + 3.0 ), 0.5 ) + step( abs( r - 16.0 ), 0.5 ) ) * step( mod( c.x, 3.0 ), 0.5 );
         float maille = 0.88 + 0.12 * sin( q.x * 6.283 ) * sin( q.y * 6.283 + sin( q.x * 6.283 ) );
         vec3 fond = mix( diffuseColor.rgb, vec3( 0.05, 0.075, 0.06 ), bande * 0.8 );
         diffuseColor.rgb = mix( fond, vec3( 0.8, 0.7, 0.54 ), clamp( blanc, 0.0, 1.0 ) ) * maille;`,
      );
    };
  }
  etat(e: Etat, vitesse: number): void {
    this.courant = e;
    this.actions.get('marche')?.setEffectiveTimeScale(Math.max(0.5, vitesse / 1.35));
    this.actions.get('course')?.setEffectiveTimeScale(Math.max(0.6, vitesse / 3.4));
  }
  porter(oui: boolean): void {
    this.porteBut = oui ? 1 : 0;
    this.main.visible = oui;
  }
  maj(dt: number): void {
    this.actions.forEach((a, n) => a.setEffectiveWeight(amortir(a.getEffectiveWeight(), n === this.courant ? 1 : 0, 9, dt)));
    this.poserPieds(-1);
    this.mixer.update(dt);
    this.poserPieds(1);
    this.porte = amortir(this.porte, this.porteBut, 9, dt);
    if (this.porte > 0.01) this.leverBras();
  }
  private pieds: { os: THREE.Object3D; d: THREE.Vector3 }[] = [];
  /** Assis en hauteur : les pieds redescendent au sol et les tibias suivent (sens -1 = annule avant l'animation suivante). */
  private poserPieds(sens: 1 | -1): void {
    if (sens < 0) {
      for (const p of this.pieds) p.os.position.sub(p.d);
      this.pieds = [];
      return;
    }
    const h = this.objet.position.y;
    for (const s of ['L', 'R']) {
      const tibia = this.os.get('LowerLeg' + s), pied = this.os.get('Foot' + s);
      if (!tibia || !pied?.parent) continue;
      tibia.scale.y = 1 + h / 0.47;
      if (h < 0.001) continue;
      pied.parent.updateWorldMatrix(true, false);
      const o = pied.parent.worldToLocal(new THREE.Vector3());
      const d = pied.parent.worldToLocal(new THREE.Vector3(Math.sin(this.objet.rotation.y) * h * 0.5, -h, Math.cos(this.objet.rotation.y) * h * 0.5)).sub(o);
      pied.position.add(d);
      this.pieds.push({ os: pied, d });
    }
  }
  /** « Porter » : les deux bras se tendent vers la carte, par-dessus l'animation en cours. */
  private leverBras(): void {
    this.objet.updateMatrixWorld(true);
    const qm = this.objet.getWorldQuaternion(new THREE.Quaternion());
    for (const s of ['L', 'R']) {
      const c = s === 'L' ? 1 : -1;
      this.viser('UpperArm' + s, 'LowerArm' + s, new THREE.Vector3(c * 0.12, -0.75, 0.62).applyQuaternion(qm));
      this.viser('LowerArm' + s, 'Palm' + s, new THREE.Vector3(-c * 0.42, 0.24, 0.85).applyQuaternion(qm));
    }
  }
  private viser(nom: string, bout: string, dir: THREE.Vector3): void {
    const o = this.os.get(nom), f = this.os.get(bout);
    if (!o || !f || !o.parent) return;
    const a = o.getWorldPosition(new THREE.Vector3()), b = f.getWorldPosition(new THREE.Vector3());
    const q = new THREE.Quaternion().setFromUnitVectors(b.sub(a).normalize(), dir.normalize());
    const monde = q.multiply(o.getWorldQuaternion(new THREE.Quaternion()));
    const local = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(monde);
    o.quaternion.slerp(local, this.porte);
    o.updateMatrixWorld(true);
  }
}

const MARCHE = 1.75, COURSE = 3.7;
export class Joueur {
  readonly pos = new THREE.Vector3(DEPART.x, 0, DEPART.z);
  /** cap : 0 = vers +Z ; π = vers le nord */
  cap = Math.PI;
  vitesse = 0;
  assis = false;
  private transition: { t: number; de: THREE.Vector3; a: THREE.Vector3; cap0: number; cap1: number } | null = null;
  private retour = new THREE.Vector3();
  private dernierPas = 0;
  surPas: (course: boolean) => void = () => {};
  constructor(readonly avatar: Avatar, private physique: Physique) {
    physique.teleporter(this.pos.x, this.pos.z);
  }
  get enTransition(): boolean {
    return !!this.transition;
  }
  private aller(a: THREE.Vector3, cap: number): void {
    this.transition = { t: 0, de: this.pos.clone(), a: a.clone(), cap0: this.cap, cap1: this.cap + ecartAngle(this.cap, cap) };
  }
  sAsseoir(place: THREE.Vector3, cap: number): void {
    if (this.assis || this.transition) return;
    this.retour.copy(this.pos);
    this.assis = true;
    this.aller(place, cap);
  }
  seLever(): void {
    if (!this.assis || this.transition) return;
    this.assis = false;
    this.aller(this.retour, this.cap);
  }
  /** Remet le joueur au départ (utilisé par les tests et « Tout effacer »). */
  placer(x: number, z: number, cap = this.cap): void {
    this.pos.set(x, 0, z);
    this.cap = cap;
    this.assis = false;
    this.transition = null;
    this.vitesse = 0;
    this.physique.teleporter(x, z);
  }
  maj(dt: number, axe: { x: number; y: number }, course: boolean, lacet: number): void {
    if (this.transition) {
      const q = this.transition;
      q.t = Math.min(1, q.t + dt / 0.6);
      this.pos.lerpVectors(q.de, q.a, doux(q.t));
      this.cap = q.cap0 + (q.cap1 - q.cap0) * doux(q.t);
      this.vitesse = 0;
      if (q.t >= 1) {
        this.transition = null;
        if (!this.assis) this.physique.teleporter(this.pos.x, this.pos.z);
      }
    } else if (!this.assis) {
      const f = Math.hypot(axe.x, axe.y);
      const but = f * (course ? COURSE : MARCHE);
      this.vitesse = amortir(this.vitesse, but, but > this.vitesse ? 7 : 11, dt);
      if (f > 0.05) {
        // axe relatif à la caméra
        const a = Math.atan2(axe.x, axe.y);
        this.cap += ecartAngle(this.cap, lacet - a + Math.PI) * (1 - Math.exp(-11 * dt));
      }
      if (this.vitesse > 0.02) {
        const pas = this.vitesse * dt;
        const r = this.physique.deplacer(this.pos.x, this.pos.z, Math.sin(this.cap) * pas, Math.cos(this.cap) * pas);
        const reel = Math.hypot(r.x - this.pos.x, r.z - this.pos.z);
        this.pos.x = r.x;
        this.pos.z = r.z;
        // bloqué par un mur : l'animation ralentit au lieu de patiner
        if (dt > 0) this.vitesse = Math.min(this.vitesse, Math.max(reel / dt + 0.6, 0.25));
        this.dernierPas += reel;
        const foulee = this.vitesse > 2.4 ? 1.15 : 0.72;
        if (this.dernierPas > foulee) {
          this.dernierPas = 0;
          this.surPas(this.vitesse > 2.4);
        }
      }
    }
    this.avatar.etat(this.assis ? 'assis' : this.vitesse > 2.4 ? 'course' : this.vitesse > 0.15 ? 'marche' : 'repos', this.vitesse);
    this.avatar.objet.position.copy(this.pos);
    this.avatar.objet.rotation.y = this.cap;
    this.avatar.maj(dt);
  }
}
