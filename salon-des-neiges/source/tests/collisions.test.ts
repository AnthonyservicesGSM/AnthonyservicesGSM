/** Le joueur est lancé au hasard dans la maison : il ne doit jamais entrer dans un volume. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Physics, RADIUS } from '../src/core/physics.ts';
import { distanceTo, FIRS, firRadius, FOOTPRINTS, groundAt, isOut, PANES, ROCKS, SLIDER, START, WALLS, YARD } from '../src/world/layout.ts';

test('40 000 pas au hasard : aucune traversée de mur ni de meuble', async () => {
  const ph = await Physics.create(START);
  let seed = 5;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const solid = FOOTPRINTS.filter((f) => f.solid), visited = new Set<string>();
  let a = 0, worst = 9;
  for (let i = 0; i < 40_000; i++) {
    if (i % 45 === 0) a = rnd() * Math.PI * 2;
    const step = (i % 3 ? 1.65 : 3.3) * (i % 97 ? 1 / 60 : 0.1); // une image très lente de temps en temps
    ph.move(Math.cos(a) * step, Math.sin(a) * step);
    ph.step();
    const { x, z } = ph.pos;
    for (const f of solid) { const d = distanceTo(f, x, z); worst = Math.min(worst, d); assert.ok(d > RADIUS - 0.02, `${f.label} : ${d.toFixed(3)} m`); }
    for (const [x0, x1, y0, , z0, z1] of [...WALLS, ...PANES, SLIDER]) {
      if (y0 > 1.7) continue;
      const d = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));
      assert.ok(d > RADIUS - 0.02, `mur ${x0},${z0} : ${d.toFixed(3)} m`);
    }
    visited.add(x > 6.2 ? 'cuisine' : z < -4 ? 'baie' : x < -4.5 ? 'cheminée' : 'salon');
  }
  assert.ok(visited.has('salon') && visited.has('cuisine'), [...visited].join());
});
test('la caméra reste dans la pièce, quelle que soit la direction', async () => {
  const ph = await Physics.create(START);
  for (const [px, pz] of [[0, 3.8], [5.6, 3.5], [-5.4, -4.5], [3, -4.6], [8.6, -0.5], [6.1, 1.5]]) for (let i = 0; i < 360; i += 6) for (const pitch of [-0.4, 0.1, 0.6, 1.0]) {
    const y = (i * Math.PI) / 180, d = { x: Math.sin(y) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(y) * Math.cos(pitch) };
    const t = ph.sight({ x: px, y: 1.42, z: pz }, d, 3.5), c = { x: px + d.x * t, y: 1.42 + d.y * t, z: pz + d.z * t };
    assert.ok(c.x > -5.95 && c.x < 9.95 && c.z > -4.95 && c.z < 4.95 && c.y > 0.05 && c.y < 5.45, `${px},${pz} ${i}° : ${JSON.stringify(c)}`);
    for (const [x0, x1, y0, y1, z0, z1] of WALLS) assert.ok(!(c.x > x0 && c.x < x1 && c.y > y0 && c.y < y1 && c.z > z0 && c.z < z1), 'dans un mur');
  }
});
test('jardin : la porte ouverte laisse passer, et rien ne laisse sortir du terrain', async () => {
  const ph = await Physics.create(START);
  const go = (x: number, z: number, n = 400) => { for (let i = 0; i < n; i++) { const dx = x - ph.pos.x, dz = z - ph.pos.z, d = Math.hypot(dx, dz); if (d < 0.03) return true; ph.move((dx / d) * Math.min(d, 0.03), (dz / d) * Math.min(d, 0.03)); ph.step(); } return false; };
  ph.teleport(3.3, -4); ph.step();
  assert.ok(!go(3.35, -6), 'fermée, elle arrête le joueur');
  assert.ok(ph.pos.z > -4.75);
  ph.setDoor(1); ph.step();
  assert.ok(go(3.35, -6), 'ouverte, elle le laisse sortir');
  assert.ok(go(3.35, -4), 'et rentrer');
  ph.setDoor(0);
  // les quatre côtés, puis une longue promenade
  const w = YARD.walk;
  for (const [x, z] of [[0, -60], [60, -20], [-60, -20], [-15, 20], [15, 20], [8, 4]]) { ph.teleport(0, -11); ph.step(); go(x, z, 2600); assert.ok(isOut(ph.pos.z) && ph.pos.x > w.x0 && ph.pos.x < w.x1 && ph.pos.z > w.z0, `vers ${x},${z} : ${ph.pos.x.toFixed(1)}, ${ph.pos.z.toFixed(1)}`); }
  let seed = 9, a = 0, y = 0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ph.setDoor(0); ph.teleport(0, -9); ph.step(); y = ph.pos.y;
  for (let i = 0; i < 40_000; i++) {
    if (i % 60 === 0) a = rnd() * Math.PI * 2;
    ph.move(Math.cos(a) * 0.055, Math.sin(a) * 0.055); ph.step();
    const p = ph.pos;
    assert.ok(isOut(p.z) && p.x > w.x0 + 0.25 && p.x < w.x1 - 0.25 && p.z > w.z0 + 0.25, `sorti en ${p.x}, ${p.z}`);
    assert.ok(Math.abs(p.y - y) < 0.06, 'le sol ne saute pas'); y = p.y;
    for (const f of FIRS) assert.ok(Math.hypot(p.x - f.x, p.z - f.z) > firRadius(f.h) + RADIUS - 0.03, 'dans un sapin');
    for (const r of ROCKS) assert.ok(Math.hypot(p.x - r.x, p.z - r.z) > r.r + RADIUS - 0.03, 'dans un rocher');
    // la caméra, derrière, ne passe ni sous la neige ni dans la maison
    if (i % 7 === 0) { const b = rnd() * 6.28, up = rnd() - 0.2, h = Math.sqrt(1 - up * up), t = ph.sight({ x: p.x, y: p.y + 1.42, z: p.z }, { x: Math.sin(b) * h, y: up, z: Math.cos(b) * h }, 3.8), c = { x: p.x + Math.sin(b) * h * t, y: p.y + 1.42 + up * t, z: p.z + Math.cos(b) * h * t }; assert.ok(c.y > groundAt(c.x, c.z) + 0.05 && !(c.z > (c.x > 6.2 ? -1.2 : -5.2) && c.x > -6.2 && c.x < 10.2), `caméra ${JSON.stringify(c)}`); }
  }
});
