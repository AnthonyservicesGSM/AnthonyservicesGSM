import type * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Lecteurs de fichiers 3D, communs à la maison et aux avatars. */
export interface Chargeurs {
  gltf: GLTFLoader;
  ktx2: KTX2Loader;
}
export function creerChargeurs(renderer: THREE.WebGLRenderer): Chargeurs {
  const ktx2 = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer);
  return { ktx2, gltf: new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder) };
}
