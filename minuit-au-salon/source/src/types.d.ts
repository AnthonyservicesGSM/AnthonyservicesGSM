/// <reference types="vite/client" />
declare module 'n8ao' {
  import type { Camera, Scene } from 'three';
  import { Pass } from 'postprocessing';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, largeur: number, hauteur: number);
    configuration: Record<string, unknown>;
    autoDetectTransparency: boolean;
    setQualityMode(m: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
  }
}
