/** Lecture des volumes compacts fabriqués par tools/pack.ts : un en-tête JSON, puis les nombres. */
import * as THREE from 'three';

export type Pieces = Record<string, THREE.BufferGeometry>;
export type Entry = { name: string; itemSize: number; type: 'i16' | 'u16' | 'i8' | 'u8' | 'u32'; norm: boolean; at: number; count: number };
export type Head = { name: string; scale: number; attrs: Entry[] }[];
const TYPES = { i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, u32: Uint32Array };

export function unpack(data: ArrayBuffer): Pieces {
  const n = new DataView(data).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))) as Head, base = 4 + n;
  return Object.fromEntries(head.map((h) => {
    const g = new THREE.BufferGeometry();
    for (const a of h.attrs) {
      const raw = new TYPES[a.type](data, base + a.at, a.count);
      if (a.name === 'index') { g.setIndex(new THREE.BufferAttribute(raw, 1)); continue; }
      // les positions redeviennent des mètres ; le reste passe tel quel à la carte graphique
      if (a.name === 'position') g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(raw, (v) => v * h.scale), 3));
      else g.setAttribute(a.name, new THREE.BufferAttribute(raw, a.itemSize, a.norm));
    }
    return [h.name, g];
  }));
}
