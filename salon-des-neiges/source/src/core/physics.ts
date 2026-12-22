/** Collisions (Rapier) : murs, meubles et wagons, à partir du plan. */
import RAPIER from '@dimforge/rapier3d-compat';
import { FOOTPRINTS, PANES, SALON, KITCHEN, TREE, WALLS } from '../world/layout.ts';

export const RADIUS = 0.3, HEIGHT = 1.7;
const BODY = 0x00010002, SOLID = 0x0002ffff, SIGHT = 0x0004ffff; // appartenance | filtre
export class Physics {
  private world: RAPIER.World;
  private capsule: RAPIER.Collider;
  private ctrl: RAPIER.KinematicCharacterController;
  private cars: RAPIER.Collider[];
  private ball = new RAPIER.Ball(0.2);
  /** position du joueur, au sol */
  pos = { x: 0, y: 0, z: 0 };

  static async create(spawn: { x: number; z: number }) {
    // la version « compat » contient déjà le moteur : rien à télécharger
    const warn = console.warn;
    console.warn = (...a: unknown[]) => { if (!String(a[0]).includes('deprecated parameters')) warn(...a); };
    await RAPIER.init();
    console.warn = warn;
    return new Physics(spawn);
  }
  private constructor(spawn: { x: number; z: number }) {
    const w = this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, groups: number) =>
      w.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(groups));
    const both = 0x0006ffff;
    for (const b of [...WALLS, ...PANES]) box(...b, both);
    box(SALON.x0 - 1, KITCHEN.x1 + 1, -1, 0, SALON.z0 - 1, SALON.z1 + 1, SIGHT);
    box(SALON.x0 - 1, SALON.x1 + 0.2, SALON.h, SALON.h + 1, SALON.z0 - 1, SALON.z1 + 1, SIGHT);
    box(SALON.x1 + 0.2, KITCHEN.x1 + 1, KITCHEN.h, KITCHEN.h + 1, KITCHEN.z0 - 1, KITCHEN.z1 + 1, SIGHT);
    for (const f of FOOTPRINTS) {
      if (!f.solid) continue;
      // un obstacle bas reste infranchissable : hauteur minimale d'un mètre
      const h = Math.max(1, f.h), groups = f.camera && f.id !== 'tree' ? both : SOLID;
      const d = f.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(h / 2, f.w / 2) : RAPIER.ColliderDesc.cuboid(f.w / 2, h / 2, f.d / 2);
      w.createCollider(d.setTranslation(f.x, h / 2, f.z).setCollisionGroups(groups));
    }
    // sapin vu par la caméra : cône, pour ne pas la bloquer dans le vide
    w.createCollider(RAPIER.ColliderDesc.cone(TREE.h / 2, TREE.r * 0.95).setTranslation(TREE.x, TREE.h / 2 + 0.4, TREE.z).setCollisionGroups(SIGHT));
    this.cars = [0, 1, 2, 3].map(() => w.createCollider(RAPIER.ColliderDesc.cylinder(0.5, 0.12).setTranslation(0, -5, 0).setCollisionGroups(SOLID)));
    this.capsule = w.createCollider(RAPIER.ColliderDesc.capsule(HEIGHT / 2 - RADIUS, RADIUS).setTranslation(spawn.x, HEIGHT / 2 + 0.02, spawn.z).setCollisionGroups(BODY));
    this.ctrl = w.createCharacterController(0.01);
    this.ctrl.setSlideEnabled(true);
    this.pos = { x: spawn.x, y: 0, z: spawn.z };
    w.step();
  }
  /** Déplace le joueur en glissant le long des obstacles ; renvoie la distance parcourue. */
  move(dx: number, dz: number) {
    this.ctrl.computeColliderMovement(this.capsule, { x: dx, y: 0, z: dz }, undefined, BODY);
    const m = this.ctrl.computedMovement();
    this.pos.x += m.x; this.pos.z += m.z;
    this.capsule.setTranslation({ x: this.pos.x, y: HEIGHT / 2 + 0.02, z: this.pos.z });
    return Math.hypot(m.x, m.z);
  }
  teleport(x: number, z: number) {
    this.pos.x = x; this.pos.z = z;
    this.capsule.setTranslation({ x, y: HEIGHT / 2 + 0.02, z });
  }
  setCars(list: { x: number; z: number }[]) { list.forEach((p, i) => this.cars[i].setTranslation({ x: p.x, y: 0.5, z: p.z })); }
  step() { this.world.step(); }
  /** Distance libre depuis un point dans une direction (caméra). */
  sight(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max: number) {
    const h = this.world.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, this.ball, 0, max, true, undefined, 0x00010004);
    return h ? h.time_of_impact : max;
  }
}
