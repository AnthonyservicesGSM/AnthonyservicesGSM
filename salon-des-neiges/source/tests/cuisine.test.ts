import test from 'node:test';
import assert from 'node:assert/strict';
import { BREW, IDS, ITEMS, KitchenState, SIPS, SPOTS } from '../src/kitchen/state.ts';

const get = (s: KitchenState, i: (typeof IDS)[number]) => { s.open = ITEMS[i].store; return s.take(i); };
test('un seul objet à la fois, et seulement rangement ouvert', () => {
  const s = new KitchenState();
  assert.equal(s.take('milk'), false);
  assert.equal(get(s, 'milk'), true);
  assert.equal(get(s, 'choco'), false);
  assert.equal(s.hand, 'milk');
  assert.equal(s.putDown('island', 1.6), true);
  assert.equal(get(s, 'choco'), true);
});
test('chocolat chaud : tasse, ingrédients, 8 secondes, puis on boit', () => {
  const s = new KitchenState(); let done = 0; s.onDone = () => done++;
  assert.equal(s.press(), false);
  get(s, 'cup-pink'); assert.ok(s.setCup());
  assert.equal(s.press(), false);
  get(s, 'choco'); assert.ok(s.pour()); assert.equal(s.pour(), false); s.tidy();
  assert.deepEqual(s.missing(), ['milk']);
  get(s, 'milk'); assert.ok(s.pour()); s.tidy();
  assert.ok(s.press());
  assert.equal(s.take('cup-pink'), false, 'pas pendant la préparation');
  for (let t = 0; t < BREW - 0.5; t += 0.1) s.update(0.1);
  assert.equal(done, 0);
  for (let t = 0; t < 1; t += 0.1) s.update(0.1);
  assert.equal(done, 1); assert.equal(s.cups['cup-pink'].level, 1);
  get(s, 'marsh'); assert.ok(s.pour()); s.tidy();
  assert.ok(s.take('cup-pink'));
  for (let i = 0; i < SIPS; i++) assert.ok(s.sip());
  assert.equal(s.sip(), false);
  assert.deepEqual(s.cups['cup-pink'].adds, []);
});
test('chaque objet sort, se pose et se range ; deux objets jamais au même endroit', () => {
  const s = new KitchenState(); let put = 0;
  for (const i of IDS) { assert.ok(get(s, i), i); if (s.putDown('top') || s.putDown('island', 1.6)) put++; else s.tidy(); }
  assert.equal(put, SPOTS.length);
  const used = IDS.map((i) => s.where[i]).flatMap((w) => (w.at === 'spot' ? [w.spot] : []));
  assert.equal(new Set(used).size, used.length);
});
