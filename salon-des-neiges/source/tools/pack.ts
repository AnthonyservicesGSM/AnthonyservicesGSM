/** Écrit des volumes dans un seul fichier compact, relu par src/core/pack.ts. */
import type * as THREE from 'three';
import type { Entry, Head } from '../src/core/pack.ts';

export function pack(list: Record<string, THREE.BufferGeometry>): Uint8Array {
  const chunks: Uint8Array[] = [], head: Head = [];
  let at = 0;
  const add = (name: string, itemSize: number, type: Entry['type'], norm: boolean, a: Int16Array | Uint16Array | Int8Array | Uint8Array | Uint32Array): Entry => {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, e: Entry = { name, itemSize, type, norm, at, count: a.length };
    chunks.push(b, new Uint8Array(pad)); at += b.length + pad;
    return e;
  };
  for (const [name, g] of Object.entries(list)) {
    const p = g.attributes.position.array, max = p.reduce((a, b) => Math.max(a, Math.abs(b)), 0), scale = max / 32767, n = g.attributes.position.count, attrs: Entry[] = [];
    attrs.push(add('position', 3, 'i16', false, Int16Array.from(p, (v) => Math.round(v / scale))));
    // quatre octets par normale : l'alignement attendu par les cartes graphiques
    const nor = new Int8Array(n * 4), N = g.attributes.normal;
    for (let i = 0; i < n; i++) nor.set([N.getX(i), N.getY(i), N.getZ(i)].map((v) => Math.round(v * 127)), i * 4);
    attrs.push(add('normal', 4, 'i8', true, nor));
    if (g.attributes.uv) attrs.push(add('uv', 2, 'u16', true, Uint16Array.from(g.attributes.uv.array, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535))));
    if (g.attributes.color) {
      const c = new Uint8Array(n * 4).fill(255), C = g.attributes.color;
      for (let i = 0; i < n; i++) c.set([C.getX(i), C.getY(i), C.getZ(i)].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), i * 4);
      attrs.push(add('color', 4, 'u8', true, c));
    }
    if (g.attributes.skinIndex) {
      attrs.push(add('skinIndex', 4, 'u8', false, Uint8Array.from(g.attributes.skinIndex.array)));
      const w = new Uint8Array(n * 4), W = g.attributes.skinWeight;
      for (let i = 0; i < n; i++) { const q = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)].map((v) => Math.round(v * 255)); q[0] += 255 - q.reduce((a, b) => a + b); w.set(q, i * 4); }
      attrs.push(add('skinWeight', 4, 'u8', true, w));
    }
    const I = g.index!.array;
    attrs.push(n > 65535 ? add('index', 1, 'u32', false, Uint32Array.from(I)) : add('index', 1, 'u16', false, Uint16Array.from(I)));
    head.push({ name, scale, attrs });
  }
  let json = new TextEncoder().encode(JSON.stringify(head));
  if (json.length % 4) { const p = new Uint8Array(json.length + 4 - (json.length % 4)).fill(32); p.set(json); json = p; }
  const out = new Uint8Array(4 + json.length + at);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  let o = 4 + json.length;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
