import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIFE, PADS, SIZE, toPixel, wear } from '../src/snow/marks.ts';
import { groundAt } from '../src/world/layout.ts';

test('traces : nettes quatre secondes, effacées à six', () => { assert.equal(LIFE, 6); assert.equal(wear(0), 1); assert.equal(wear(3.9), 1); assert.ok(wear(5) > 0 && wear(5) < 1); assert.equal(wear(6), 0); assert.equal(wear(-1), 0); });
test('dessin : le doigt tombe au bon endroit, sur un sol plat', () => {
  for (const pad of ['sable', 'neige'] as const) { const r = PADS[pad]; assert.deepEqual(toPixel(pad, r.x0, r.z0), { x: 0, y: 0 }); assert.deepEqual(toPixel(pad, r.x1, r.z1), { x: SIZE, y: SIZE }); for (let x = r.x0; x <= r.x1; x += 0.5) for (let z = r.z0; z <= r.z1; z += 0.5) assert.ok(Math.abs(groundAt(x, z)) < 0.014 || Math.abs(groundAt(x, z) + 0.12) < 0.02, `${pad} ${x} ${z} ${groundAt(x, z)}`); }
});
