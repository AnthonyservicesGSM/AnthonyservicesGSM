/** Fabrique le chat : media/chat.bin (peau, yeux, bouche, oreilles). `npm run assets:cat` */
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { at, BONES, I, type P3 } from '../src/cat/bones.ts';
import { decal, field, sculpt, type Blob } from './sculpt.ts';
import { pack } from './pack.ts';

const HEAD: P3 = [0, 0.312, 0.175];

const WHITE = 0xffffff, TIP = 0xc9c4f2;
function blobs(): Blob[] {
  const b: Blob[] = [
    { bone: 0, a: [0, 0.182, -0.13], b: [0, 0.188, -0.06], ra: 0.066, rb: 0.062, k: 0.05 },
    { bone: 1, a: [0, 0.188, -0.05], b: [0, 0.186, 0.03], ra: 0.062, rb: 0.063, k: 0.05 },
    { bone: 2, a: [0, 0.19, 0.05], b: [0, 0.2, 0.1], ra: 0.063, rb: 0.062, k: 0.05 },
    // plastron touffu, qui monte vers le cou
    { bone: 2, a: [0, 0.196, 0.12], b: [0, 0.25, 0.135], ra: 0.052, rb: 0.05, k: 0.04 },
    { bone: 3, a: HEAD, ra: 0.1, scale: [1.06, 0.88, 0.92], k: 0.03 },
    // joues et museau
    { bone: 3, a: [0.05, 0.288, 0.198], ra: 0.05, k: 0.05 }, { bone: 3, a: [-0.05, 0.288, 0.198], ra: 0.05, k: 0.05 },
    { bone: 3, a: [0, 0.281, 0.252], ra: 0.022, scale: [1.35, 0.85, 1], k: 0.035 },
  ];
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    b.push(
      { bone: I[`ear${L}`], a: [s * 0.058, 0.366, 0.165], b: [s * 0.078, 0.445, 0.16], ra: 0.036, rb: 0.007, scale: [1, 1, 0.5], k: 0.018 },
      { bone: I[`arm${L}`], a: at(`arm${L}`), b: at(`fore${L}`), ra: 0.034, rb: 0.026, k: 0.03 },
      { bone: I[`fore${L}`], a: at(`fore${L}`), b: [s * 0.046, 0.03, 0.1], ra: 0.026, rb: 0.024, k: 0.018 },
      { bone: I[`fore${L}`], a: [s * 0.046, 0.023, 0.112], ra: 0.029, scale: [0.95, 0.78, 1.15], k: 0.018 },
      { bone: I[`leg${L}`], a: [s * 0.05, 0.155, -0.12], b: at(`shin${L}`), ra: 0.05, rb: 0.03, k: 0.035 },
      { bone: I[`shin${L}`], a: at(`shin${L}`), b: [s * 0.052, 0.03, -0.138], ra: 0.029, rb: 0.024, k: 0.02 },
      { bone: I[`shin${L}`], a: [s * 0.052, 0.023, -0.122], ra: 0.029, scale: [0.95, 0.78, 1.25], k: 0.018 },
    );
  }
  for (let i = 0; i < 5; i++) {
    const e: P3 = i < 4 ? at(`t${i + 1}`) : [0, 0.288, -0.475];
    b.push({ bone: I[`t${i}`], a: at(`t${i}`), b: e, ra: 0.021 + i * 0.0022, rb: i === 4 ? 0.021 : 0.023 + i * 0.0022, k: 0.007, color: i === 4 ? TIP : WHITE });
  }
  return b;
}


const list = blobs(), f = field(list);
const skin = sculpt(list, { cell: 0.0085, bend: 0.034, paint: (p, _n, c) => {
  for (const s of [1, -1]) if (Math.hypot(p.x - s * 0.078, p.y - 0.283, p.z - 0.222) < 0.02) c.lerp(new THREE.Color(0xffc3d6), 0.55);
} });
const on = (g: THREE.BufferGeometry, bone: string) => { const o = at(bone); return g.translate(-o[0], -o[1], -o[2]); };
const out: Record<string, THREE.BufferGeometry> = { skin, mouth: on(decal(f, [0, 0.274, 0.2], 0, -0.02, 0.088, 0.088, 0.0012), 'head') };
for (const s of [1, -1]) {
  const L = s > 0 ? 'L' : 'R';
  out[`eye${L}`] = on(decal(f, [s * 0.045, 0.312, 0.18], s * 0.32, 0.02, 0.066, 0.146, 0.0012), 'head');
  out[`ear${L}`] = on(decal(f, [s * 0.0675, 0.41, 0.17], s * 0.12, 0, 0.044, 0.062, 0.001, 6, (v) => [(1 - v) * 0.9 + 0.04, s * v * 0.007]), `ear${L}`);
}
const bin = pack(out);
writeFileSync(new URL('../../media/chat.bin', import.meta.url), bin);
console.log(`chat.bin : ${(bin.length / 1024).toFixed(0)} Ko, ${skin.index!.count / 3} triangles, ${BONES.length} os`);
