/** Les affaires du chat : panier, litière, gamelles. Volumes simples, sans texture. */
import * as THREE from 'three';
import { byId } from '../world/layout.ts';
import { makeProbe, probeAt, probeMat } from '../world/shading.ts';
import { Kit, rng } from '../tree/kit.ts';
import { BOWL } from './brain.ts';

const BLUE = 0x0b3cf5, PINK = 0xff5fa2, LILAC = 0xd9d4f7, WHITE = 0xfafafa, GOLD = 0xffc94a;
const lathe = (p: [number, number][], seg = 40) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const basket = byId('cat'), tray = byId('litter'), bowls = byId('bowls');
/** hauteur du sol sous le chat : il enjambe le bord du panier et de la litière */
export function floorAt(x: number, z: number) {
  const d = Math.hypot(x - basket.x, z - basket.z), s = THREE.MathUtils.smoothstep;
  let y = d < 0.62 ? 0.055 * (1 - s(d, 0.28, 0.5)) + 0.1 * s(d, 0.2, 0.38) * (1 - s(d, 0.4, 0.62)) : 0;
  const e = Math.max(Math.abs(x - tray.x) - tray.w / 2, Math.abs(z - tray.z) - tray.d / 2); // négatif : dedans
  if (e < 0.26) y = Math.max(y, 0.045 * (1 - s(e, -0.12, 0.05)) + 0.1 * s(e, -0.16, 0) * (1 - s(e, 0.02, 0.26)));
  return y;
}
const shade = (w: number, d: number, round = true) => new THREE.Mesh(new THREE.PlaneGeometry(w * 1.35, d * 1.35).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: `varying vec2 v; void main() { float d = ${round ? 'length( v )' : 'pow( pow( abs( v.x ), 5. ) + pow( abs( v.y ), 5. ), .2 )'}; gl_FragColor = vec4( .2, .17, .42, .3 * smoothstep( 1., .6, d ) ); }` }));

export class CatThings {
  readonly group = new THREE.Group();
  readonly statics: THREE.Mesh[] = [];
  private kibble: THREE.Mesh; private water: THREE.Mesh;
  constructor() {
    const put = (x: number, z: number, kit: Kit, sh: THREE.Mesh) => {
      const probe = makeProbe(); probeAt({ x, y: 0.2, z }, probe);
      const m = new THREE.Mesh(kit.done(), probeMat({ vertexColors: true, roughness: 0.8 }, probe));
      m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true;
      sh.position.set(x, 0.008, z);
      this.group.add(m, sh); this.statics.push(m);
      return probe;
    };
    // panier : boudin blanc cousu de lilas, coussin rose, petites oreilles
    const b = new Kit();
    b.add(lathe([[0, 0.03], [0.3, 0.03], [0.38, 0.05], [0.4, 0.1], [0.385, 0.155], [0.34, 0.175], [0.295, 0.15], [0.28, 0.09], [0.27, 0.05], [0, 0.05]]), WHITE);
    b.add(new THREE.CylinderGeometry(0.28, 0.27, 0.035, 36), 0xffc3d9, 0, 0.055, 0);
    b.add(new THREE.TorusGeometry(0.392, 0.008, 6, 48).rotateX(Math.PI / 2), PINK, 0, 0.1, 0);
    for (const a of [2.4, 3.3]) for (const [r, c, o] of [[0.07, WHITE, 0], [0.045, PINK, 0.022]] as const) b.add(new THREE.ConeGeometry(r, r * 1.7, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateY(a), c, Math.sin(a) * (0.345 - o), 0.2 + (o ? -0.004 : 0), Math.cos(a) * (0.345 - o));
    put(basket.x, basket.z, b, shade(0.8, 0.8));
    // litière : bac blanc à liseré bleu, sable lilas, petite pelle
    const l = new Kit(), w = tray.w / 2, d = tray.d / 2, side = (sx: number, sz: number, x: number, z: number, c: number, h: number, y: number) => l.add(new THREE.BoxGeometry(sx, h, sz), c, x, y, z);
    side(tray.w, tray.d, 0, 0, WHITE, 0.02, 0.012);
    for (const s of [-1, 1]) {
      side(0.028, tray.d, s * (w - 0.014), 0, WHITE, s < 0 ? 0.09 : 0.15, s < 0 ? 0.045 : 0.075); side(tray.w, 0.028, 0, s * (d - 0.014), WHITE, 0.15, 0.075);
      side(0.04, tray.d + 0.012, s * (w - 0.014), 0, BLUE, 0.016, s < 0 ? 0.095 : 0.155); side(tray.w + 0.012, 0.04, 0, s * (d - 0.014), BLUE, 0.016, 0.155);
    }
    const sand = new THREE.PlaneGeometry(tray.w - 0.06, tray.d - 0.06, 18, 14).rotateX(-Math.PI / 2), sp = sand.attributes.position as THREE.BufferAttribute, r = rng(8);
    for (let i = 0; i < sp.count; i++) sp.setY(i, r() * 0.014 + Math.sin(sp.getX(i) * 14) * 0.006);
    sand.computeVertexNormals();
    l.add(sand, LILAC, 0, 0.052, 0);
    l.add(new THREE.BoxGeometry(0.07, 0.012, 0.08), PINK, 0.22, 0.07, 0.12, [0.3, 0, 0]).add(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), PINK, 0.22, 0.13, 0.19, [0.9, 0, 0]);
    put(tray.x, tray.z, l, shade(tray.w, tray.d, false));
    // gamelles : tapis lilas, bol bleu pour les croquettes, rose pour l'eau
    const g = new Kit(), pit: [number, number][] = [[0, 0.02], [0.098, 0.02], [0.118, 0.03], [0.112, 0.078], [0.104, 0.084], [0.094, 0.078], [0.086, 0.034], [0, 0.03]];
    g.add(new THREE.BoxGeometry(0.8, 0.012, 0.36), LILAC, 0, 0.007, 0);
    for (const [q, c] of [[BOWL.food, BLUE], [BOWL.water, PINK]] as const) {
      const x = q.x - bowls.x;
      g.add(lathe(pit, 32), c, x, 0, 0);
      // une patte dessinée sur le devant
      for (const [px, py, pr] of [[0, 0.046, 0.013], [-0.016, 0.062, 0.006], [0, 0.067, 0.006], [0.016, 0.062, 0.006]] as const) g.add(new THREE.CylinderGeometry(pr, pr, 0.006, 12).rotateX(Math.PI / 2), WHITE, x + px, py, 0.1155 + (0.06 - py) * 0.1);
    }
    const probe = put(bowls.x, bowls.z, g, shade(0.82, 0.38, false));
    const k = new Kit(), R = rng(3);
    for (let i = 0; i < 70; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * 0.076; k.add(i % 3 ? new THREE.SphereGeometry(0.0095, 6, 5).scale(1.25, 0.8, 1.25) : new THREE.TorusGeometry(0.008, 0.004, 5, 7), i % 5 ? 0xb8763a : GOLD, Math.cos(a) * q, (1 - (q / 0.08) ** 2) * 0.018 + R() * 0.006, Math.sin(a) * q, [R() * 3, R() * 3, 0]); }
    this.kibble = new THREE.Mesh(k.done(), probeMat({ vertexColors: true, roughness: 0.9 }, probe));
    this.water = new THREE.Mesh(new THREE.CircleGeometry(0.0885, 28).rotateX(-Math.PI / 2), probeMat({ color: 0x8fd6ff, roughness: 0.08 }, probe));
    this.kibble.position.set(BOWL.food.x, 0, BOWL.food.z); this.water.position.set(BOWL.water.x, 0, BOWL.water.z);
    this.group.add(this.kibble, this.water);
    this.fill(1, 1);
  }
  fill(food: number, water: number) {
    this.kibble.visible = food > 0.01; this.water.visible = water > 0.01;
    const f = Math.sqrt(Math.max(0, food));
    this.kibble.scale.set(0.45 + 0.55 * f, 0.6 + 0.4 * f, 0.45 + 0.55 * f); this.kibble.position.y = 0.036 + 0.026 * f;
    this.water.position.y = 0.036 + 0.036 * water;
  }
}
