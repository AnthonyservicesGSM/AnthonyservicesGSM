/** Chargement des fichiers 3D, avec avancement en octets. */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { unpack, type Pieces } from './pack.ts';

const BASE = new URL('media/', document.baseURI).href;
const at = (f: string) => `${BASE}${f}${__MEDIA__[f] ? `?v=${__MEDIA__[f]}` : ''}`;
/** Deux nouveaux essais si le réseau flanche. */
const again = <T>(job: () => Promise<T>, n = 2): Promise<T> => job().catch((e) => (n > 0 ? new Promise<void>((r) => setTimeout(r, 900)).then(() => again(job, n - 1)) : Promise.reject(e)));
export class Assets {
  private gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private total = 0;
  private done = 0;
  private cache = new Map<string, Promise<THREE.Texture>>();
  onProgress: (part: number) => void = () => {};

  /** Compte une tâche dans la barre d'avancement ; un nouvel essai si le réseau flanche. */
  track<T>(weight: number, job: () => Promise<T>): Promise<T> {
    this.total += weight;
    return again(job).then((r) => { this.done += weight; this.onProgress(this.done / this.total); return r; });
  }
  model = (file: string, weight: number): Promise<GLTF> => this.track(weight, () => this.glb(file));
  /** hors barre d'avancement : avatars et vêtements, chargés à la demande */
  glb = (file: string): Promise<GLTF> => again(() => this.gltf.loadAsync(at(file)));
  face(name: string): Promise<THREE.Texture> {
    let p = this.cache.get(name);
    if (!p) {
      p = again(async () => { const t = await new THREE.TextureLoader().loadAsync(at(`avatar/${name}.webp`)); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t; });
      p.catch(() => this.cache.delete(name));
      this.cache.set(name, p);
    }
    return p;
  }
  /** volumes compacts : chat et personnages */
  pieces = (file: string, weight: number): Promise<Pieces> => this.track(weight, async () => { const r = await fetch(at(file)); if (!r.ok) throw new Error(`${file} : ${r.status}`); return unpack(await r.arrayBuffer()); });
  image = (file: string, srgb = true): Promise<THREE.Texture> => this.track(1, async () => {
    const t = await new THREE.TextureLoader().loadAsync(at(file));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  });
}
