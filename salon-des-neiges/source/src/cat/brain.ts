/** Journée du chat : envies, déplacements, attention au joueur. Sans 3D, donc vérifiable. */
import { byId } from '../world/layout.ts';
import { doorIsOpen, nearest, path, type Point } from './nav.ts';
import type { CatPose } from './model.ts';

export type Doing = 'rest' | 'groom' | 'sleep' | 'eat' | 'drink' | 'litter' | 'stretch' | 'beg' | 'wait';
type Spot = Point & { /** cap une fois arrivé */ face: number };
const b = byId('bowls'), basket = byId('cat'), tray = byId('litter');
export const BOWL = { food: { x: b.x - 0.2, z: b.z }, water: { x: b.x + 0.2, z: b.z } } as const;
export const SPOTS: Record<'eat' | 'drink' | 'sleep' | 'litter' | 'beg', Spot> = {
  eat: { x: BOWL.food.x, z: b.z + 0.41, face: Math.PI }, drink: { x: BOWL.water.x, z: b.z + 0.41, face: Math.PI },
  sleep: { x: basket.x - 0.08, z: basket.z + 0.02, face: 0.5 }, litter: { x: tray.x + 0.02, z: tray.z, face: -Math.PI / 2 },
  beg: { x: b.x - 0.45, z: b.z + 0.62, face: 0.9 },
};
/** coins où il aime passer du temps */
const PLACES: Spot[] = [
  { x: -0.75, z: 1.5, face: 0.6 }, { x: -4.75, z: 0.6, face: -Math.PI / 2 }, { x: -4.7, z: 1.5, face: -Math.PI / 2 }, { x: -1.35, z: -0.5, face: 2.4 }, { x: 0.8, z: -4.3, face: Math.PI }, { x: 3.2, z: -4.4, face: Math.PI },
  { x: 2.3, z: -1.7, face: 1.2 }, { x: 1.4, z: 3.9, face: Math.PI }, { x: 3.4, z: 1.4, face: -1.4 }, { x: 7.1, z: 3.6, face: -1.6 }, { x: -2.2, z: 3.4, face: 2.6 },
];
/** dehors, quand la porte est ouverte : il regarde la neige, puis revient au chaud */
const YARD: Spot[] = [{ x: 3.2, z: -6.4, face: Math.PI }, { x: -1.4, z: -7.2, face: Math.PI }, { x: 0.6, z: -9.6, face: 2.6 }, { x: 4.6, z: -9.2, face: 1.2 }, { x: -3.6, z: -10.4, face: -2.4 }];
const KNOCK: Spot = { x: 3.35, z: -5.7, face: 0 };
/** où il conduit le joueur */
export const GUIDE = { sapin: { x: -1.75, z: -0.45, face: -2.4 }, train: { x: -1.6, z: -0.9, face: -2 }, cheminee: { x: -4.7, z: 0.4, face: -1.57 }, canape: { x: -3.0, z: 2.75, face: 2.4 }, table: { x: -3.6, z: 2.4, face: Math.PI }, baie: { x: 0.8, z: -4.3, face: Math.PI }, cuisine: { x: 6.9, z: 0.2, face: 1.4 }, porte: { x: 0.9, z: 4.3, face: 0 }, gamelle: { x: 6.7, z: -0.1, face: 2.4 } } as const;
export type Place = keyof typeof GUIDE;
/** Où est sorti le chat à l'arrivée du joueur : à côté du canapé, tourné vers la porte. */
export const HOME: Spot = { x: -0.8, z: 1.75, face: 0.42 };
const WALK = 0.72, TROT = 1.45;
const POSE: Record<Doing, CatPose> = { rest: 'sit', groom: 'groom', sleep: 'sleep', eat: 'eat', drink: 'eat', litter: 'litter', stretch: 'stretch', beg: 'sit', wait: 'sit' };
type Task = { doing: Doing; spot: Spot; time: number; trot?: boolean; /** vient d'une demande du joueur */ asked?: boolean };

export class Brain {
  x = HOME.x; z = HOME.z; heading = HOME.face;
  pose: CatPose = 'sit'; speed = 0;
  doing: Doing | 'walk' = 'rest';
  /** 0 : besoin satisfait, 1 : urgent */
  need = { eat: 0.35, drink: 0.45, sleep: 0.2, litter: 0.1 };
  food = 0; water = 1;
  /** le joueur est là et s'occupe de lui */
  attention = false;
  /** le joueur est en train de lui écrire : il reste là */
  listening = false;
  onEat: () => void = () => {};
  onEvent: (e: Doing) => void = () => {};
  private task: Task = { doing: 'rest', spot: { ...HOME }, time: 28 };
  private route: Point[] = [];
  private arrived = true;
  private player: Point = { x: 99, z: 99 };
  private last = -1;
  private stuck = 0;
  private tries = 0;
  private rnd: () => number;
  private follow = false;
  private gate = doorIsOpen();
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }

  /** se lève et va faire quelque chose ; faux s'il n'y a pas de chemin */
  private go(t: Task) {
    const r = path(this, t.spot, this.disc);
    if (!r) return false;
    this.task = t; this.arrived = false; this.stuck = this.tries = 0;
    // les tout derniers pas (panier, litière, gamelle) sortent de la grille
    this.route = [...r.slice(1), { x: t.spot.x, z: t.spot.z }];
    return true;
  }
  private get disc() { return { ...this.player, r: 0.72 }; }
  private choose() {
    this.follow = false;
    const n = this.need, want = (Object.entries(n) as [keyof typeof n, number][]).sort((p, q) => q[1] - p[1])[0];
    if (want[1] > 0.6) {
      const k = want[0];
      if (k === 'eat' && this.food <= 0) { n.eat = Math.min(n.eat, 0.75); if (this.last !== -2) { this.last = -2; if (this.go({ doing: 'beg', spot: SPOTS.beg, time: 16 })) return; } }
      else if (k === 'drink' && this.water <= 0) { n.drink = 0.3; }
      else if (this.go({ doing: k, spot: SPOTS[k], time: k === 'sleep' ? 45 : k === 'litter' ? 8 : 9 })) return;
    }
    // dehors et porte fermée : il se met devant la vitre et appelle, sinon il reste dans la neige
    const out = this.outside, open = doorIsOpen();
    if (out && !open && this.rnd() < 0.5 && this.go({ doing: 'beg', spot: KNOCK, time: 8 })) return;
    // porte ouverte : une fois sur quatre, il sort ; dehors, il rentre après une ou deux visites
    const garden = open ? (out ? this.rnd() < 0.45 : this.rnd() < 0.25) : out, list = garden ? YARD : PLACES, shift = garden ? 100 : 0;
    for (let i = 0; i < 6; i++) {
      const n = Math.floor(this.rnd() * list.length), at = n + shift;
      if (at === this.last || Math.hypot(list[n].x - this.player.x, list[n].z - this.player.z) < 0.7) continue;
      const u = this.rnd();
      if (this.go({ doing: u < 0.4 ? 'groom' : 'rest', spot: list[n], time: 9 + this.rnd() * 12 })) { this.last = at; return; }
    }
    this.task = { doing: 'rest', spot: { x: this.x, z: this.z, face: this.heading }, time: 5 }; this.arrived = true;
  }
  /** à l'arrivée du joueur : il quitte le canapé et vient s'asseoir bien en vue */
  welcome() { this.go({ doing: 'rest', spot: { x: 0.75, z: 1, face: -0.2 }, time: 30 }); }
  /* ------------------------------------------------ demandes du joueur */
  come() { this.follow = true; const p = this.player, a = Math.atan2(this.x - p.x, this.z - p.z), t = nearest({ x: p.x + Math.sin(a) * 0.95, z: p.z + Math.cos(a) * 0.95 }, { ...p, r: 0.7 }); return !!t && this.go({ doing: 'wait', spot: { ...t, face: Math.atan2(p.x - t.x, p.z - t.z) }, time: 30, trot: true, asked: true }); }
  sleep() { this.need.sleep = 0.9; return this.go({ doing: 'sleep', spot: SPOTS.sleep, time: 60, asked: true }); }
  guide(to: Place) { return this.go({ doing: 'wait', spot: GUIDE[to], time: 25, trot: true, asked: true }); }
  eat() { return this.food > 0 && this.go({ doing: 'eat', spot: SPOTS.eat, time: 9, trot: true, asked: true }); }
  wake() { if (this.arrived && this.doing === 'sleep') { this.need.sleep = Math.min(this.need.sleep, 0.3); this.task = { doing: 'rest', spot: { x: this.x, z: this.z, face: this.heading }, time: 12 }; } }
  /** dans le jardin ? */
  get outside() { return this.z < -5.12; }
  get asleep() { return this.arrived && this.task.doing === 'sleep'; }
  get busyWalking() { return !this.arrived && !!this.task.asked; }

  update(dt: number, player: Point) {
    this.player = { x: player.x, z: player.z };
    const n = this.need, d = Math.hypot(player.x - this.x, player.z - this.z), to = Math.atan2(player.x - this.x, player.z - this.z), t = this.task;
    n.eat = Math.min(1, n.eat + dt / 260); n.drink = Math.min(1, n.drink + dt / 230); n.litter = Math.min(1, n.litter + dt / 420); n.sleep = Math.min(1, n.sleep + dt / 330);
    this.speed = 0;
    // la porte du jardin vient de se fermer : le chemin prévu passe peut-être par là
    if (doorIsOpen() !== this.gate) { this.gate = doorIsOpen(); if (!this.gate && !this.arrived && !this.go(t)) this.choose(); }
    if (!this.arrived) {
      // on lui parle : il s'arrête, sauf s'il rend service
      if ((this.attention && !t.asked) || (this.listening && !this.follow)) { this.turn(to, dt); this.pose = 'sit'; this.doing = 'rest'; return; }
      // le joueur traîne loin derrière le guide : il l'attend
      if (t.asked && t.doing === 'wait' && !this.follow && d > 3.2) { this.turn(to, dt); this.pose = 'sit'; this.doing = 'wait'; return; }
      this.walk(dt, t.trot ? TROT : WALK);
      return;
    }
    // joueur presque sur lui : il s'écarte
    if (d < 0.42 && !this.listening && t.doing !== 'sleep' && t.doing !== 'litter' && t.doing !== 'eat') {
      const away = nearest({ x: this.x - Math.sin(to) * 0.7, z: this.z - Math.cos(to) * 0.7 }, { ...this.player, r: 0.8 });
      if (away && this.go({ doing: 'rest', spot: { ...away, face: Math.atan2(player.x - away.x, player.z - away.z) }, time: 8, trot: true, asked: true })) return;
    }
    const calm = t.doing === 'rest' || t.doing === 'groom' || t.doing === 'beg' || t.doing === 'wait';
    this.pose = this.attention && calm ? 'sit' : POSE[t.doing];
    this.doing = this.attention && calm ? 'rest' : t.doing;
    if (this.attention && calm) { this.turn(to, dt); return; }
    if (t.doing === 'beg' && d < 4) this.turn(to, dt, 3); else this.turn(t.spot.face, dt, 4);
    if (t.doing === 'eat') { n.eat = Math.max(0, n.eat - dt / 9); this.food = Math.max(0, this.food - dt / 26); if (this.food <= 0 && t.time > 0) t.time = Math.min(t.time, 0.4); }
    if (t.doing === 'drink') { n.drink = Math.max(0, n.drink - dt / 8); this.water = Math.max(0, this.water - dt / 45); }
    if (t.doing === 'litter') n.litter = Math.max(0, n.litter - dt / 6);
    if (t.doing === 'sleep') n.sleep = Math.max(0, n.sleep - dt / 40);
    t.time -= dt;
    if (t.time > 0) return;
    const was = t.doing;
    if (was === 'eat') { n.litter = Math.min(1, n.litter + 0.45); n.drink = Math.min(1, n.drink + 0.3); this.onEat(); }
    if (was === 'drink') this.onEat();
    if (was === 'sleep') { this.task = { doing: 'stretch', spot: { x: this.x, z: this.z, face: this.heading }, time: 1.8 }; return; }
    this.choose();
  }
  private walk(dt: number, speed: number) {
    const to = this.route[0];
    if (!to) { this.arrived = true; this.doing = this.task.doing; this.onEvent(this.task.doing); return; }
    const d = Math.hypot(to.x - this.x, to.z - this.z), head = Math.atan2(to.x - this.x, to.z - this.z);
    this.pose = 'walk'; this.doing = 'walk';
    // quelqu'un barre le passage : on contourne, ou on attend un peu
    const p = this.player, dp = Math.hypot(p.x - this.x, p.z - this.z), facing = Math.cos(Math.atan2(p.x - this.x, p.z - this.z) - head);
    if (dp < 0.6 && facing > 0.5 && dp < d + 0.3) {
      this.stuck += dt;
      if (this.stuck > 0.25) { const t = this.task, n = this.tries + 1; if (n > 3 || Math.hypot(t.spot.x - p.x, t.spot.z - p.z) < 0.6 || !this.go(t)) { this.pose = 'sit'; this.arrived = true; this.task = { doing: 'rest', spot: { x: this.x, z: this.z, face: this.heading }, time: 3 }; } this.tries = n; }
      this.pose = 'stand';
      return;
    }
    const off = Math.abs(this.turn(head, dt, 9)), v = speed * Math.max(0.15, 1 - off * 0.9);
    const step = Math.min(d, v * dt);
    if (d > 1e-6) { this.x += ((to.x - this.x) / d) * step; this.z += ((to.z - this.z) / d) * step; }
    this.speed = v;
    if (d - step < 0.02) this.route.shift();
  }
  private turn(to: number, dt: number, k = 6) {
    const d = Math.atan2(Math.sin(to - this.heading), Math.cos(to - this.heading));
    this.heading += d * (1 - Math.exp(-dt * k));
    return d;
  }
}
