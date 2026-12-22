/** Charge la maison (media/house.glb) et ses matériaux. */
import * as THREE from 'three';
import type { Assets } from '../core/assets.ts';
import { HAS_2K, MATERIALS } from './materials-data.ts';
import { patch, shared, type Mode } from './shading.ts';

export type House = { group: THREE.Group; statics: THREE.Mesh[]; sharpen: () => Promise<void> };
export async function loadHouse(assets: Assets): Promise<House> {
  const [gltf, light] = await Promise.all([assets.model('house.glb', 14), assets.image('light.webp', false)]);
  light.flipY = false;
  light.generateMipmaps = false;
  light.minFilter = light.magFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  shared.uLightTex.value = light;

  const cache = new Map<string, Promise<THREE.MeshStandardMaterial>>();
  const upgrade: { mat: THREE.MeshStandardMaterial; slot: 'map' | 'normalMap' | 'arm'; name: string }[] = [];
  const build = async (key: string, mode: Mode) => {
    const d = MATERIALS[key];
    const mat = new THREE.MeshStandardMaterial({ name: key, color: d.color ?? 0xffffff, roughness: d.rough ?? (d.maps?.includes('arm') ? 1 : 0.8), metalness: d.metal ?? (d.maps?.includes('arm') ? 1 : 0) });
    if (d.gain) mat.color.multiplyScalar(d.gain);
    mat.envMapIntensity = d.env ?? 1;
    if (d.double) mat.side = THREE.DoubleSide;
    if (d.mask) { mat.alphaTest = 0.45; }
    if (d.emissive) { mat.emissive.set(d.emissive); mat.emissiveIntensity = d.glow ?? 1; }
    const maps = d.maps ?? [];
    const get = async (kind: 'diff' | 'nor' | 'arm', from = d.tex!) => {
      const t = await assets.tex(`${from}_${kind}`);
      if (HAS_2K.has(from)) upgrade.push({ mat, slot: kind === 'diff' ? 'map' : kind === 'nor' ? 'normalMap' : 'arm', name: `${from}_${kind}` });
      return t;
    };
    const [diff, nor, arm] = await Promise.all([maps.includes('diff') ? get('diff') : null, maps.includes('nor') ? get('nor') : d.norFrom ? get('nor', d.norFrom) : null, maps.includes('arm') ? get('arm') : null]);
    mat.map = diff;
    if (nor) {
      mat.normalMap = nor;
      if (d.norFrom && d.scale) { mat.normalMap = nor.clone(); mat.normalMap.repeat.setScalar(3.5 / d.scale); mat.normalMap.needsUpdate = true; }
      mat.normalScale.setScalar(d.nor ?? 1);
    }
    if (arm) { mat.aoMap = mat.roughnessMap = mat.metalnessMap = arm; }
    return patch(mat, mode, { vcolor: d.vcolor });
  };
  const statics: THREE.Mesh[] = [];
  const jobs: Promise<void>[] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const key = (m.material as THREE.Material).name;
    const mode: Mode = m.geometry.attributes._light ? 'vertex' : 'map';
    const id = `${key}/${mode}`;
    if (!cache.has(id)) cache.set(id, build(key, mode));
    const glow = MATERIALS[key].emissive !== undefined && key !== 'wax';
    m.receiveShadow = !glow;
    m.castShadow = !glow && !(m.userData.name ?? m.name).endsWith('~');
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    statics.push(m);
    jobs.push(cache.get(id)!.then((mat) => { m.material = mat; }));
  });
  await Promise.all(jobs);
  return {
    group: gltf.scene, statics,
    async sharpen() {
      for (const u of upgrade.splice(0)) {
        const t = await assets.tex(u.name, '2k').catch(() => null);
        if (!t) continue;
        if (u.slot === 'arm') u.mat.aoMap = u.mat.roughnessMap = u.mat.metalnessMap = t; else u.mat[u.slot] = t;
      }
    },
  };
}
