import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { JOUEUR, MURS, VOLUMES } from '../noyau/plan';

/** Monde physique : murs et meubles fixes, wagons mobiles, capsule du joueur (rayon 0,3 ; hauteur 1,7). */
export class Physique {
  readonly monde: RAPIER.World;
  readonly capsule: RAPIER.Collider;
  private ctrl: RAPIER.KinematicCharacterController;
  private mobiles: RAPIER.RigidBody[] = [];
  private balle = new RAPIER.Ball(0.17);

  static async creer(): Promise<Physique> {
    await RAPIER.init();
    return new Physique();
  }
  private constructor() {
    this.monde = new RAPIER.World({ x: 0, y: 0, z: 0 });
    for (const [x0, x1, z0, z1, y0, y1] of MURS)
      this.monde.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    for (const v of VOLUMES) {
      if (v.type !== 'solide') continue;
      const y0 = v.y0 ?? 0;
      const d = v.id === 'sapin'
        ? // le bas du sapin occupe tout le rayon, puis l'arbre s'affine
          RAPIER.ColliderDesc.cone(v.h / 2, v.lx).setTranslation(v.x, v.h / 2 + 0.55, v.z)
        : v.forme === 'cylindre'
          ? RAPIER.ColliderDesc.cylinder(v.h / 2, v.lx).setTranslation(v.x, y0 + v.h / 2, v.z)
          : RAPIER.ColliderDesc.cuboid(v.lx / 2, v.h / 2, v.lz / 2).setTranslation(v.x, y0 + v.h / 2, v.z);
      this.monde.createCollider(d);
      if (v.id === 'sapin') this.monde.createCollider(RAPIER.ColliderDesc.cylinder(0.9, v.lx).setTranslation(v.x, 0.9, v.z));
    }
    const corps = this.monde.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.capsule = this.monde.createCollider(RAPIER.ColliderDesc.capsule(JOUEUR.hauteur / 2 - JOUEUR.rayon, JOUEUR.rayon), corps);
    this.ctrl = this.monde.createCharacterController(0.015);
    this.ctrl.setSlideEnabled(true);
    this.monde.step();
  }
  ajouterMobile(lx: number, ly: number, lz: number): number {
    const b = this.monde.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.monde.createCollider(RAPIER.ColliderDesc.cuboid(lx / 2, ly / 2, lz / 2).setTranslation(0, ly / 2, 0), b);
    return this.mobiles.push(b) - 1;
  }
  placerMobile(i: number, o: THREE.Object3D): void {
    this.mobiles[i].setTranslation(o.position, false);
    this.mobiles[i].setRotation(o.quaternion, false);
  }
  pas(dt: number): void {
    this.monde.timestep = Math.max(1e-4, dt);
    this.monde.step();
  }
  teleporter(x: number, z: number): void {
    this.capsule.parent()!.setTranslation({ x, y: JOUEUR.hauteur / 2 + 0.02, z }, true);
  }
  /** Déplace la capsule en glissant le long des obstacles ; renvoie la position obtenue. */
  deplacer(x: number, z: number, dx: number, dz: number): { x: number; z: number } {
    this.ctrl.computeColliderMovement(this.capsule, { x: dx, y: 0, z: dz });
    const m = this.ctrl.computedMovement();
    const r = { x: x + m.x, z: z + m.z };
    this.teleporter(r.x, r.z);
    return r;
  }
  /** Distance libre depuis « de » dans la direction « dir » (la caméra ne traverse jamais un mur). */
  libre(de: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const t = this.monde.castShape(de, { x: 0, y: 0, z: 0, w: 1 }, dir, this.balle, 0, max, true, undefined, undefined, this.capsule, this.capsule.parent()!, (c) => !this.mobiles.some((b) => c.parent()?.handle === b.handle));
    return t ? Math.max(0, t.time_of_impact) : max;
  }
}
