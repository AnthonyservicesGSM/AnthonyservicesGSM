/** Charge la maison (media/house.glb) et ses matériaux, sans aucune photo. */
import * as THREE from 'three';
import type { Assets } from '../core/assets.ts';
import { MATERIALS, PATTERN_HEAD } from './materials-data.ts';
import { patch, shared, type Mode } from './shading.ts';

export type House = { group: THREE.Group; statics: THREE.Mesh[] };
export async function loadHouse(assets: Assets): Promise<House> {
  const [gltf, light] = await Promise.all([assets.model('house.glb', 14), assets.image('light.webp', false)]);
  light.flipY = false;
  light.generateMipmaps = false;
  light.minFilter = light.magFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  shared.uLightTex.value = light;
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const build = (key: string, mode: Mode) => {
    const d = MATERIALS[key];
    const mat = new THREE.MeshStandardMaterial({ name: key, color: d.color ?? 0xffffff, roughness: d.rough ?? 0.8, metalness: d.metal ?? 0, side: d.double ? THREE.DoubleSide : THREE.FrontSide });
    return patch(mat, mode, { vcolor: d.vcolor, glow: d.glow, tint: d.tint, head: d.tint ? PATTERN_HEAD : undefined });
  };
  const statics: THREE.Mesh[] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const key = (m.material as THREE.Material).name, mode: Mode = m.geometry.attributes._light ? 'vertex' : 'map', id = `${key}/${mode}`;
    if (!cache.has(id)) cache.set(id, build(key, mode));
    const glow = !!MATERIALS[key].glow;
    m.receiveShadow = !glow;
    m.castShadow = !glow && !(m.userData.name ?? m.name).endsWith('~');
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.material = cache.get(id)!;
    statics.push(m);
  });
  return { group: gltf.scene, statics };
}
