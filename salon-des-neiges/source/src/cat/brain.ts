/** Journée du chat : envies, déplacements, attention au joueur. Sans 3D, donc vérifiable. */
import { byId } from '../world/layout.ts';
import { doorIsOpen, free, nearest, path, type Point } from './nav.ts';
import type { CatPose } from './model.ts';

export type Doing = 'rest' | 'groom' | 'sleep' | 'eat' | 'drink' | 'litter' | 'stretch' | 'beg' | 'wait' | 'play' | 'watch' | 'warm' | 'follow' | 'meow';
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
  { x: -0.75, z: 1.5, face: 0.6 }, { x: -4.75, z: 0.6, face: -Math.PI / 2 }, { x: -4.7, z: 1.5, face: -Math.PI / 2 }, { x: -1.35, z: -0.5, face: 2.4 }, 
  { x: 2.3, z: -1.7, face: 1.2 }, { x: 1.4, z: 3.9, face: Math.PI }, { x: 3.4, z: 1.4, face: -1.4 }, { x: 7.1, z: 3.6, face: -1.6 }, { x: -2.2, z: 3.4, face: 2.6 },
];
/** devant la baie, pour regarder dehors */
const WINDOWS: Spot[] = [{ x: -0.7, z: -4.45, face: Math.PI }, { x: 0.8, z: -4.45, face: Math.PI }, { x: 2.0, z: -4.45, face: Math.PI }];
/** au chaud, devant le feu */
const HEARTHS: Spot[] = [{ x: -4.75, z: 0.55, face: 0.5 }, { x: -4.7, z: 1.5, face: 2.5 }];
/** où attend la boule avec laquelle il joue */
const BALL = { x: 1.9, z: 0.4 };
/** dehors, quand la porte est ouverte : il regarde la neige, puis revient au chaud */
const YARD: Spot[] = [{ x: 3.2, z: -6.4, face: Math.PI }, { x: -1.4, z: -7.2, face: Math.PI }, { x: 0.6, z: -9.6, face: 2.6 }, { x: 4.6, z: -9.2, face: 1.2 }, { x: -3.6, z: -10.4, face: -2.4 }];
const KNOCK: Spot = { x: 3.35, z: -5.7, face: 0 };
/** où il conduit le joueur */
export const GUIDE = { sapin: { x: -1.75, z: -0.45, face: -2.4 }, train: { x: -1.6, z: -0.9, face: -2 }, cheminee: { x: -4.7, z: 0.4, face: -1.57 }, canape: { x: -3.0, z: 2.75, face: 2.4 }, table: { x: -3.6, z: 2.4, face: Math.PI }, baie: { x: 0.8, z: -4.3, face: Math.PI }, cuisine: { x: 6.9, z: 0.2, face: 1.4 }, porte: { x: 0.9, z: 4.3, face: 0 }, gamelle: { x: 6.7, z: -0.1, face: 2.4 } } as const;
export type Place = keyof typeof GUIDE;
/** Où est sorti le chat à l'arrivée du joueur : à côté du canapé, tourné vers la porte. */
export const HOME: Spot = { x: -0.8, z: 1.75, face: 0.42 };
const WALK = 0.72, TROT = 1.45;
const POSE: Record<Doing, CatPose> = { rest: 'sit', groom: 'groom', sleep: 'sleep', eat: 'eat', drink: 'eat', litter: 'litter', stretch: 'stretch', beg: 'sit', wait: 'sit', play: 'play', watch: 'sit', warm: 'lie', follow: 'sit', meow: 'sit' };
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
  /** la boule tombée du sapin : elle roule quand il la pousse */
  readonly ball = { ...BALL, vx: 0, vz: 0 };
  private hits = 0; private chase = 0;
  /** ce qu'il vient de faire : jamais deux fois de suite */
  private before: Doing | null = null;
  private trek = 0;
  /** le feu brûle : bonne raison de s'allonger devant */
  fire = true;
  onHit: () => void = () => {};
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; }

  /** se lève et va faire quelque chose ; faux s'il n'y a pas de chemin */
  private go(t: Task) {
    const r = path(this, t.spot, this.disc);
    if (!r) return false;
    this.task = t; this.arrived = false; this.stuck = this.tries = 0; this.trek = 0;
    // les tout derniers pas (panier, litière, gamelle) sortent de la grille
    this.route = [...r.slice(1), { x: t.spot.x, z: t.spot.z }];
    return true;
  }
  private get disc() { return { ...this.player, r: 0.72 }; }
  /** au bord de la boule, prêt à la pousser */
  private pounce(): Spot | null {
    const b = this.ball, a0 = Math.atan2(this.x - b.x, this.z - b.z);
    for (const o of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) { const a = a0 + o, x = b.x + Math.sin(a) * 0.4, z = b.z + Math.cos(a) * 0.4; if (free(x, z) && Math.hypot(x - this.player.x, z - this.player.z) > 0.8) return { x, z, face: Math.atan2(b.x - x, b.z - z) }; }
    return null;
  }
  /** près du joueur, sans le gêner */
  private beside(far = 1.1): Spot | null {
    const p = this.player, a = Math.atan2(this.x - p.x, this.z - p.z), t = nearest({ x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far }, { ...p, r: 0.75 });
    return t && { ...t, face: Math.atan2(p.x - t.x, p.z - t.z) };
  }
  private rollBall(dt: number) {
    const b = this.ball, v = Math.hypot(b.vx, b.vz), p = this.player, d = Math.hypot(b.x - p.x, b.z - p.z);
    // le joueur la pousse du pied
    if (d < 0.34 && d > 0.01) { b.vx = ((b.x - p.x) / d) * Math.max(v, 1.1); b.vz = ((b.z - p.z) / d) * Math.max(v, 1.1); }
    if (v < 0.02) { b.vx = b.vz = 0; return; }
    const ok = (x: number, z: number) => free(x, z, 0.12) && x < 5.7 && z > -4.75, nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    if (ok(nx, b.z)) b.x = nx; else b.vx *= -0.55;
    if (ok(b.x, nz)) b.z = nz; else b.vz *= -0.55;
    const k = Math.exp(-dt * 1.15); b.vx *= k; b.vz *= k;
  }
  /** une envie, plus ou moins forte selon ses besoins et ce qui l'entoure */
  private wish(): boolean {
    const n = this.need, p = this.player, near = Math.hypot(p.x - this.x, p.z - this.z), same = this.outside === p.z < -5.12, r = this.rnd;
    const here = { x: this.x, z: this.z, face: this.heading }, any = (l: Spot[]) => l[Math.floor(r() * l.length)], long = (a: number, b: number) => a + r() * b;
    const list: [Doing, number, () => Task | null][] = [
      ['sleep', n.sleep > 0.3 ? n.sleep * 2 : 0.05, () => ({ doing: 'sleep', spot: SPOTS.sleep, time: 45 })],
      ['groom', 1, () => ({ doing: 'groom', spot: any(PLACES), time: long(8, 8) })],
      ['rest', 0.6, () => ({ doing: 'rest', spot: any(PLACES), time: long(8, 10) })],
      ['stretch', 0.5, () => ({ doing: 'stretch', spot: here, time: 2.4 })],
      ['play', 1.2 * (1 - n.sleep), () => { const s = this.pounce(); this.hits = 3 + Math.floor(r() * 4); return s && { doing: 'play', spot: s, time: 1.5, trot: true }; }],
      ['watch', 0.9, () => ({ doing: 'watch', spot: any(WINDOWS), time: long(10, 10) })],
      ['warm', this.fire ? 1 : 0.1, () => ({ doing: 'warm', spot: any(HEARTHS), time: long(16, 14) })],
      ['follow', same && near < 8 && near > 1.5 ? 0.9 : 0, () => { const s = this.beside(); return s && { doing: 'follow', spot: s, time: 14 }; }],
      ['meow', same && near < 6 ? 0.35 : 0, () => { const s = this.beside(1.3); return s && { doing: 'meow', spot: s, time: 3 }; }],
    ];
    for (let left = list.filter((l) => l[0] !== this.before && l[1] > 0); left.length;) {
      let k = r() * left.reduce((s, l) => s + l[1], 0), i = 0; while (i < left.length - 1 && (k -= left[i][1]) > 0) i++;
      const t = left[i][2]();
      if (t && (t.doing === 'stretch' || Math.hypot(t.spot.x - p.x, t.spot.z - p.z) > 0.6)) {
        if (t.doing === 'stretch') { this.task = t; this.arrived = true; return true; }
        if (this.go(t)) return true;
      }
      left = left.filter((_, j) => j !== i);
    }
    return false;
  }
  private choose() {
    this.before = this.task.doing;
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
    const garden = open ? (out ? this.rnd() < 0.45 : this.rnd() < 0.2) : out, list = YARD, shift = 100;
    if (!garden && this.wish()) return;
    for (let i = 0; garden && i < 6; i++) {
      const n = Math.floor(this.rnd() * list.length), at = n + shift;
      if (at === this.last || Math.hypot(list[n].x - this.player.x, list[n].z - this.player.z) < 0.7) continue;
      if (this.go({ doing: this.before === 'rest' ? 'groom' : this.before === 'groom' ? 'rest' : this.rnd() < 0.4 ? 'groom' : 'rest', spot: list[n], time: 9 + this.rnd() * 12 })) { this.last = at; return; }
    }
    this.task = { doing: this.before === 'rest' ? 'groom' : 'rest', spot: { x: this.x, z: this.z, face: this.heading }, time: 5 }; this.arrived = true;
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
    this.rollBall(dt);
    // la porte du jardin vient de se fermer : le chemin prévu passe peut-être par là
    if (doorIsOpen() !== this.gate) { this.gate = doorIsOpen(); if (!this.gate && !this.arrived && !this.go(t)) this.choose(); }
    if (!this.arrived) {
      // un trajet anormalement long : il s'arrête là et change d'idée
      if ((this.trek += dt) > 60) { this.arrived = true; this.route = []; this.choose(); return; }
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
    const calm = t.doing === 'rest' || t.doing === 'groom' || t.doing === 'beg' || t.doing === 'wait' || t.doing === 'watch' || t.doing === 'follow' || t.doing === 'meow';
    this.pose = this.attention && calm ? 'sit' : POSE[t.doing];
    this.doing = this.attention && calm ? 'rest' : t.doing;
    if (this.attention && calm) { this.turn(to, dt); return; }
    if (t.doing === 'follow' && t.time > 1 && d > 1.7) { const s = this.beside(); if (s && this.go({ ...t, spot: s, trot: d > 2.6 })) return; }
    // un coup de patte, la boule file, il lui court après
    if (t.doing === 'play') {
      const b = this.ball;
      if (this.chase > 0) { this.pose = 'stand'; this.turn(Math.atan2(b.x - this.x, b.z - this.z), dt, 8); if ((this.chase -= dt) <= 0) { const s = this.pounce(); if (!s || !this.go({ doing: 'play', spot: s, time: 1.1, trot: true })) this.choose(); } return; }
      this.turn(Math.atan2(b.x - this.x, b.z - this.z), dt, 8);
      if ((t.time -= dt) > 0) return;
      if (Math.hypot(b.x - this.x, b.z - this.z) < 0.6) { const a = this.heading + (this.rnd() - 0.5) * 1.1, v = 1.1 + this.rnd() * 0.9; b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; this.onHit(); }
      if (--this.hits > 0) this.chase = 0.7; else this.choose();
      return;
    }
    if ((t.doing === 'beg' || t.doing === 'follow' || t.doing === 'meow') && d < 4) this.turn(to, dt, 3); else this.turn(t.spot.face, dt, 4);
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
