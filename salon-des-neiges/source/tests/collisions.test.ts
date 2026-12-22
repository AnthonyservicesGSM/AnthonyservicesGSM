/** Le joueur est lancé au hasard dans la maison : il ne doit jamais entrer dans un volume. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Physics, RADIUS } from '../src/core/physics.ts';
import { distanceTo, FOOTPRINTS, PANES, START, WALLS } from '../src/world/layout.ts';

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
    for (const [x0, x1, y0, , z0, z1] of [...WALLS, ...PANES]) {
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
