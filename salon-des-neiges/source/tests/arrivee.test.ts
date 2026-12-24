import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drone, FLIGHT, REVEAL, waves } from '../src/world/reveal.ts';
import { SALON } from '../src/world/layout.ts';
test('apparition : le nuage précède la matière, tout est là à 3 s', () => {
  let c = -9, s = -9; for (let t = 0; t <= REVEAL; t += 0.02) { const w = waves(t); assert.ok(w.cloud >= c - 1e-9 && w.solid >= s - 1e-9 && w.cloud > w.solid); c = w.cloud; s = w.solid; }
  assert.ok(waves(0).solid < -0.7); assert.ok(waves(REVEAL).solid > 19.6);
});
test('apparition : le drone reste dans le salon', () => { for (let t = 0; t <= FLIGHT; t += 0.05) { const [x, y, z] = drone(t).pos; assert.ok(x > SALON.x0 + 0.3 && x < SALON.x1 - 0.3 && z > SALON.z0 + 0.3 && z < SALON.z1 - 0.3 && y > 0.5 && y < 4.6); } });
