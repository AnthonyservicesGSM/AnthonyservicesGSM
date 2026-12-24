import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameIn, photoName, photoSize } from '../src/ui/frame.ts';
test('photo : tailles exactes et cadre au bon format', () => {
  assert.deepEqual(photoSize(false, false), { w: 1920, h: 1080 }); assert.deepEqual(photoSize(true, false), { w: 1080, h: 1920 }); assert.deepEqual(photoSize(false, true), { w: 3840, h: 2160 }); assert.deepEqual(photoSize(true, true), { w: 2160, h: 3840 });
  for (const tall of [true, false]) for (const [w, h] of [[366, 560], [560, 366], [320, 420], [1400, 800]]) { const f = frameIn({ x: 12, y: 60, w, h }, tall); assert.ok(Math.abs(f.w / f.h - (tall ? 9 / 16 : 16 / 9)) < 1e-9); assert.ok(f.x >= 12 && f.y >= 60 && f.x + f.w <= 12 + w + 1e-6 && f.y + f.h <= 60 + h + 1e-6); }
  assert.equal(photoName(new Date(2026, 11, 31, 23, 59, 5)), 'salon-des-neiges-2026-12-31-235905.jpg');
});
