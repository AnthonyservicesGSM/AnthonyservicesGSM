import assert from 'node:assert/strict';
import { test } from 'node:test';
import { badBase, MAX, MIN, PARTS, sanitizeMan, SnowState } from '../src/snow/state.ts';

/** pousse la boule tout droit sur d mètres */
const roll = (s: SnowState, d: number, x = 0, z = -13) => { for (let k = 0; k <= d; k += 0.05) { const u = x + Math.sin(k) * 1.2; s.push({ x: u, z: z - Math.cos(k) * 1.2 }, { x: u, z: z + 2 }, true); } };
const build = () => {
  const s = new SnowState(); s.start(0, -14); assert.ok(s.trouble()); roll(s, 12); assert.equal(s.trouble(), null); assert.ok(s.place({ x: 0, z: -11 }));
  for (let i = 1; i < 3; i++) { s.start(0, -12); roll(s, 12); const m = s.man!; s.roll!.x = m.x; s.roll!.z = m.z + m.balls[0] + s.roll!.r; assert.equal(s.trouble(), null, `boule ${i}`); assert.ok(s.place({ x: m.x, z: m.z + 2 })); }
  return s;
};
test('bonhomme : trois boules de plus en plus petites, jamais une quatrième', () => {
  const s = build(), b = s.man!.balls; assert.equal(b.length, 3); assert.ok(b[0] > b[1] && b[1] > b[2]);
  b.forEach((r, i) => assert.ok(r >= MIN[i] - 0.001 && r <= MAX[i])); assert.equal(s.start(0, 0), false);
});
test('bonhomme : aperçu rouge quand la place est mauvaise', () => {
  assert.ok(badBase(0, -8.6, 0.45)); assert.ok(badBase(8, -10, 0.45)); assert.ok(badBase(-6.4, -15.6, 0.45)); assert.ok(badBase(19.6, -20, 0.45)); assert.equal(badBase(0, -14, 0.45), null);
  const s = new SnowState(); s.start(0, -14); roll(s, 12); s.place({ x: 0, z: -11 }); s.start(5, -13); s.roll!.r = 0.35; s.roll!.x = 6; assert.ok(s.trouble());
});
test('bonhomme : décorations bien placées, une seule fois, et gardées', () => {
  const s = build(), m = s.man!, at = (a: number) => ({ x: m.x + Math.sin(m.face + a) * 1.3, z: m.z + Math.cos(m.face + a) * 1.3 });
  assert.ok(s.aim('carrot', at(3))!.bad); assert.equal(s.aim('carrot', at(0))!.bad, null); assert.ok(s.aim('branch', at(0))!.bad);
  assert.equal(s.aim('branch', at(1.5))!.part, 'armL'); assert.equal(s.aim('branch', at(-1.5))!.part, 'armR');
  for (const p of PARTS) assert.ok(s.add(p)); assert.equal(s.add('hat'), false); assert.ok(s.done);
  assert.deepEqual(sanitizeMan(JSON.parse(JSON.stringify(m)))!.parts.length, 6); assert.equal(sanitizeMan({ x: 'a' }), null); assert.equal(sanitizeMan({ x: 0, z: -14, balls: [9] }), null); assert.equal(sanitizeMan(null), null);
});
test('bonhomme : la boule ne traverse ni arbre ni clôture, et repousse le joueur', () => {
  const s = new SnowState(); s.start(-5, -13); for (let i = 0; i < 80; i++) s.push({ x: -5.2 - i * 0.03, z: -13 - i * 0.05 }, { x: -5, z: -12.5 }, true);
  const b = s.roll!; assert.ok(Math.hypot(b.x + 6.4, b.z + 15.6) >= 1.08 + b.r - 0.02);
  const back = s.push({ x: 0, z: -7.5 }, { x: 0, z: -8.2 }, false); assert.ok(b.z < -8.1 && back && back.z > 0);
});
