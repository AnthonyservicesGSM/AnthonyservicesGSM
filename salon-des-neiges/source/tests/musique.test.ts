import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST, isBlack, LAST, pitch } from '../src/music/voice.ts';
import { nextIndex, trackName } from '../src/music/jukebox.ts';
import { SPEAKERS } from '../src/world/layout.ts';

test('piano : 88 touches, 52 blanches, 36 noires, la de référence juste', () => {
  const all = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
  assert.equal(all.length, 88); assert.equal(all.filter(isBlack).length, 36);
  assert.ok(Math.abs(pitch(69) - 440) < 0.5); assert.ok(pitch(81) > pitch(69) * 1.99);
});
test('mes musiques : ordre, hasard, répétition, noms', () => {
  const o = { shuffle: false, repeat: 'tout' as const, auto: true };
  assert.equal(nextIndex(0, 3, 1, o), 1); assert.equal(nextIndex(2, 3, 1, o), 0); assert.equal(nextIndex(0, 3, -1, o), 2);
  assert.equal(nextIndex(2, 3, 1, { ...o, repeat: 'non' }), null); assert.equal(nextIndex(1, 3, 1, { ...o, repeat: 'une' }), 1);
  assert.equal(nextIndex(1, 3, 1, { ...o, repeat: 'une', auto: false }), 2); assert.equal(nextIndex(0, 0, 1, o), null);
  for (let i = 0; i < 200; i++) { const n = nextIndex(1, 4, 1, { ...o, shuffle: true })!; assert.ok(n !== 1 && n >= 0 && n < 4); }
  assert.equal(trackName('mon_beau_sapin.MP3'), 'mon beau sapin'); assert.equal(trackName('.mp3'), 'Sans titre'); assert.ok([...trackName('é'.repeat(200))].length <= 60);
});
test('cinq enceintes : quatre au salon, une en cuisine', () => { assert.equal(SPEAKERS.length, 5); assert.equal(SPEAKERS.filter((s) => s.x > 6.1).length, 1); });
