/** Porte coulissante de la baie : un cadre blanc, une poignée dorée, une vitre. Elle glisse le long de la partie fixe. */
import * as THREE from 'three';
import { Kit } from '../tree/kit.ts';
import { BAY, DOOR_SLIDE, SALON } from './layout.ts';
import { makeProbe, probeAt, probeMat } from './shading.ts';

export class SlidingDoor {
  readonly group = new THREE.Group();
  /** 0 fermée, 1 ouverte */
  open = 0;
  want = false;
  constructor(pane: THREE.Material) {
    const probe = makeProbe(), k = new Kit(), x0 = BAY.doorX0, x1 = BAY.doorX1, h = BAY.h - 0.05, z = SALON.z0 - 0.045, w = 0xfbfbfd, gold = 0xffc94a;
    probeAt({ x: 3.3, y: 1.4, z: -4.6 }, probe);
    for (const x of [x0 + 0.025, x1 - 0.045]) k.add(new THREE.BoxGeometry(0.05, h, 0.04), w, x, h / 2, z);
    for (const y of [0.03, h - 0.025]) k.add(new THREE.BoxGeometry(x1 - x0 - 0.02, 0.05, 0.04), w, (x0 + x1) / 2 - 0.01, y, z);
    for (const s of [-1, 1]) { k.add(new THREE.CapsuleGeometry(0.012, 0.42, 6, 12), gold, x1 - 0.045, 1.1, z + s * 0.055); for (const y of [0.93, 1.27]) k.add(new THREE.CylinderGeometry(0.007, 0.007, 0.04, 8).rotateX(Math.PI / 2), gold, x1 - 0.045, y, z + s * 0.035); }
    const frame = new THREE.Mesh(k.done(), probeMat({ vertexColors: true, roughness: 0.4 }, probe));
    frame.receiveShadow = true;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.08, h - 0.08).translate((x0 + x1) / 2, h / 2, z), pane);
    glass.renderOrder = 6;
    this.group.add(frame, glass);
  }
  update(dt: number) {
    const to = this.want ? 1 : 0, was = this.open;
    // départ doux, arrivée douce
    this.open += Math.sign(to - this.open) * Math.min(Math.abs(to - this.open), dt / 0.9);
    const e = this.open * this.open * (3 - 2 * this.open);
    this.group.position.x = -e * DOOR_SLIDE;
    return was !== this.open;
  }
}
