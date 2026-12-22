import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

/**
 * Regroupe les géométries statiques par matériau ET par cellule spatiale (~20 m).
 * - Géométries INDEXÉES conservées (2 à 3 fois moins de sommets envoyés au GPU qu'en non-indexé).
 * - Découpage spatial : le frustum culling de Three.js élimine toutes les cellules
 *   derrière la caméra ou hors champ, au lieu de dessiner les 90 m du restaurant à chaque frame.
 */
export class Batcher {
  constructor({ chunkSize = 20 } = {}) {
    this.buckets = new Map();
    this.stack = [new THREE.Matrix4()];
    this.chunkSize = chunkSize;
    this._tmpMat = new THREE.Matrix4();
    this._tmpFull = new THREE.Matrix4();
    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpScale = new THREE.Vector3();
    this._tmpEuler = new THREE.Euler();
    this._tmpCenter = new THREE.Vector3();
    this.pieceCount = 0;
  }

  get top() {
    return this.stack[this.stack.length - 1];
  }

  /** Ouvre un repère local (position + rotation en radians + échelle) pour regrouper une pièce. */
  scope(x, y, z, { ry = 0, rx = 0, rz = 0, scale = 1 } = {}, fn) {
    const m = new THREE.Matrix4();
    this._tmpPos.set(x, y, z);
    this._tmpQuat.setFromEuler(this._tmpEuler.set(rx, ry, rz, 'YXZ'));
    if (typeof scale === 'number') this._tmpScale.set(scale, scale, scale);
    else this._tmpScale.set(scale[0], scale[1], scale[2]);
    m.compose(this._tmpPos, this._tmpQuat, this._tmpScale);
    this.stack.push(new THREE.Matrix4().multiplyMatrices(this.top, m));
    try {
      fn();
    } finally {
      this.stack.pop();
    }
  }

  /** Ajoute une géométrie brute à l'échelle de position/rotation fournie. */
  add(geometry, material, x = 0, y = 0, z = 0, opts = {}) {
    const { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = opts;
    const m = this._tmpMat;
    this._tmpPos.set(x, y, z);
    this._tmpQuat.setFromEuler(this._tmpEuler.set(rx, ry, rz, 'YXZ'));
    this._tmpScale.set(sx, sy, sz);
    m.compose(this._tmpPos, this._tmpQuat, this._tmpScale);

    const full = this._tmpFull.multiplyMatrices(this.top, m);
    const g = geometry.clone();
    for (const key of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    g.applyMatrix4(full);
    if (!g.index) {
      const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) arr[i] = i;
      g.setIndex(new THREE.BufferAttribute(arr, 1));
    }

    // Clé spatiale à partir du centre local de la pièce transformée
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) {
      geometry.boundingBox.getCenter(this._tmpCenter).applyMatrix4(full);
    } else {
      this._tmpCenter.set(x, y, z).applyMatrix4(this.top);
    }
    let key;
    if (material.userData?.batchGlobal === true) {
      // Petites pièces de table (assiettes, garnitures, verres...) : 1 seul lot global
      // par matière (~1 à 6k triangles au total) au lieu d'être éclaté en 4 bandes.
      key = `${material.uuid}:g`;
    } else {
      // Découpage en bandes de profondeur le long de Z (le hall est long et étroit) :
      // le frustum de la caméra n'intersecte que 2 bandes au lieu de 12 cases 2D.
      const cs = this.chunkSize;
      const cz = Math.floor(this._tmpCenter.z / cs);
      key = `${material.uuid}:${cz}`;
    }

    let entry = this.buckets.get(key);
    if (!entry) {
      entry = { material, geometries: [] };
      this.buckets.set(key, entry);
    }
    entry.geometries.push(g);
    this.pieceCount++;
    return this;
  }

  box(material, w, h, d, x = 0, y = 0, z = 0, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    this.add(g, material, x, y, z, opts);
    g.dispose();
    return this;
  }

  cylinder(material, rt, rb, h, x = 0, y = 0, z = 0, opts = {}, segments = 12) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segments);
    if (material?.userData?.bambooVScale && !opts.openEnded) {
      const uv = g.attributes.uv;
      const s = h * material.userData.bambooVScale;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * s);
    }
    this.add(g, material, x, y, z, opts);
    g.dispose();
    return this;
  }

  /** Ajoute une poutre / tige cylindrique joignant exactement deux points (repère courant). */
  pole(material, x1, y1, z1, x2, y2, z2, radius = 0.06, segments = 8, rTop = null) {
    const p1 = new THREE.Vector3(x1, y1, z1);
    const p2 = new THREE.Vector3(x2, y2, z2);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.001) return this;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const g = new THREE.CylinderGeometry(rTop !== null ? rTop : radius, radius, len, segments, 1);
    if (material?.userData?.bambooVScale) {
      const uv = g.attributes.uv;
      const s = len * material.userData.bambooVScale;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * s);
    }
    g.applyQuaternion(q);
    this.add(g, material, mid.x, mid.y, mid.z);
    g.dispose();
    return this;
  }

  /** Fusionne et ajoute les meshes au groupe parent. */
  finalize(parent, { castShadow = true, receiveShadow = true, namePrefix = 'batch' } = {}) {
    const meshes = [];
    let index = 0;
    for (const { material, geometries } of this.buckets.values()) {
      if (!geometries.length) continue;
      const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
      geometries.forEach((g) => {
        if (g !== merged) g.dispose();
      });
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${namePrefix}-${index++}`;
      mesh.castShadow = castShadow && material.userData?.noCastShadow !== true;
      mesh.receiveShadow = receiveShadow && material.userData?.noReceiveShadow !== true;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.buckets.clear();
    return meshes;
  }
}


