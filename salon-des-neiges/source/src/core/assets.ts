/** Chargement des fichiers 3D, avec avancement en octets. */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = new URL('media/', document.baseURI).href;
/** Deux nouveaux essais si le réseau flanche. */
const again = <T>(job: () => Promise<T>, n = 2): Promise<T> => job().catch((e) => (n > 0 ? new Promise<void>((r) => setTimeout(r, 900)).then(() => again(job, n - 1)) : Promise.reject(e)));
export class Assets {
  private ktx: KTX2Loader;
  private gltf: GLTFLoader;
  private total = 0;
  private done = 0;
  private cache = new Map<string, Promise<THREE.Texture>>();
  onProgress: (part: number) => void = () => {};

  constructor(renderer: THREE.WebGLRenderer) {
    this.ktx = new KTX2Loader().setTranscoderPath(`${BASE}basis/`).setWorkerLimit(Math.min(4, navigator.hardwareConcurrency || 2)).detectSupport(renderer);
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }
  /** Compte une tâche dans la barre d'avancement ; un nouvel essai si le réseau flanche. */
  track<T>(weight: number, job: () => Promise<T>): Promise<T> {
    this.total += weight;
    return again(job).then((r) => { this.done += weight; this.onProgress(this.done / this.total); return r; });
  }
  model = (file: string, weight: number): Promise<GLTF> => this.track(weight, () => this.glb(file));
  /** hors barre d'avancement : avatars et vêtements, chargés à la demande */
  glb = (file: string): Promise<GLTF> => again(() => this.gltf.loadAsync(BASE + file));
  cloth(name: string): Promise<THREE.Texture> {
    const key = `avatar/${name}`;
    let p = this.cache.get(key);
    if (!p) {
      p = again(async () => {
        const t: THREE.Texture = await this.ktx.loadAsync(`${BASE}${key}.ktx2`);
        t.colorSpace = name.endsWith('-nor') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
      });
      p.catch(() => this.cache.delete(key));
      this.cache.set(key, p);
    }
    return p;
  }
  hdr = (file: string): Promise<THREE.DataTexture> => this.track(1, () => new HDRLoader().loadAsync(BASE + file));
  image = (file: string, srgb = true): Promise<THREE.Texture> => this.track(1, async () => {
    const t = await new THREE.TextureLoader().loadAsync(BASE + file);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  });
  json = <T>(file: string): Promise<T> => this.track(1, async () => {
    const r = await fetch(BASE + file);
    if (!r.ok) throw new Error(`${file} : ${r.status}`);
    return r.json() as Promise<T>;
  });
  tex(name: string, size: '1k' | '2k' = '1k'): Promise<THREE.Texture> {
    const key = `${size}/${name}`;
    let p = this.cache.get(key);
    if (!p) {
      const load = async () => {
        const t = await this.ktx.loadAsync(`${BASE}tex/${key}.ktx2`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = name.endsWith('_diff') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 4;
        return t as THREE.Texture;
      };
      p = size === '1k' ? this.track(2, load) : load();
      this.cache.set(key, p);
    }
    return p;
  }
}
