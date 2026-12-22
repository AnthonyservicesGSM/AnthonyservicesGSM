import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PORTE, SALON, SAPIN } from '../noyau/plan';
import { POSES, type Pose } from './poses';
import { hasard, matierePeinte, place, teinter } from '../noyau/outils';
import { matiereRameaux, Rameaux } from '../sapin/rameaux';
import type { Materiaux } from './materiaux';
import { temps } from './exterieur';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export class Decor {
  readonly groupe = new THREE.Group();
  /** objets qui bougent ou s'éclairent */
  private aiguilles: { h?: THREE.Object3D; m?: THREE.Object3D; axe: number } = { axe: 0 };
  readonly canape = new THREE.Group();
  readonly lumiereCuisine = new THREE.PointLight('#ffc98a', 6, 6.5, 1.8);
  readonly statiques: THREE.Mesh[] = [];
  /** matières lumineuses du lustre et de la lampe : suivent le variateur de la maison */
  private lampes: THREE.MeshStandardMaterial[] = [];
  private flammes: { value: number } = { value: 1 };

  constructor(gltf: GLTF, private mats: Materiaux, texRameaux: THREE.Texture, logo: HTMLCanvasElement) {
    const modeles = new Map<string, THREE.Object3D>();
    gltf.scene.children.forEach((c) => modeles.set(c.name.replace(/^modele:?/, ''), c));
    for (const p of POSES) this.poser(p, modeles);
    this.reglerMatieres();
    this.tapis();
    this.rideaux();
    this.plaid();
    this.peints(logo);
    this.verdure(texRameaux);
    this.bougies();
    this.lumiereCuisine.position.set(7.95, 1.85, 2.4);
    this.groupe.add(this.lumiereCuisine);
  }

  private poser(p: Pose, modeles: Map<string, THREE.Object3D>): void {
    const src = modeles.get(p.m);
    if (!src) throw new Error('Modèle absent : ' + p.m);
    const o = src.clone(true);
    const boite = new THREE.Box3().setFromObject(o);
    const t = boite.getSize(new THREE.Vector3()), c = boite.getCenter(new THREE.Vector3());
    const pivot = new THREE.Group();
    // recentré au sol : tout objet repose exactement sur sa hauteur y
    o.position.x -= c.x;
    o.position.y -= boite.min.y;
    o.position.z -= p.mural ? boite.min.z : c.z;
    pivot.add(o);
    if (p.t) pivot.scale.set(p.t[0] / t.x, p.t[1] / t.y, p.t[2] / t.z);
    else pivot.scale.setScalar(p.e ?? 1);
    pivot.position.set(p.x, p.y ?? 0, p.z);
    pivot.rotation.y = THREE.MathUtils.degToRad(p.r ?? 0);
    pivot.name = p.m;
    this.groupe.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.traverse((q) => {
      if (/HourHand/.test(q.name)) this.aiguilles.h = q;
      if (/MinuteHand/.test(q.name)) this.aiguilles.m = q;
      if (q instanceof THREE.Mesh) {
        q.receiveShadow = true;
        this.statiques.push(q);
      }
    });
    if (p.m === 'sofa_03') this.canape.add(pivot), this.groupe.add(this.canape);
  }

  private reglerMatieres(): void {
    const vus = new Set<THREE.Material>();
    for (const m of this.statiques) {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (vus.has(mat)) continue;
      vus.add(mat);
      const n = mat.name.toLowerCase();
      if (/bulb|globe/.test(n)) {
        mat.emissive = new THREE.Color('#ffbd6b');
        mat.emissiveIntensity = 5;
        mat.emissiveMap = null;
        this.lampes.push(mat);
      }
      if (n === 'chandelier_02') {
        // abat-jour traversés par la lumière : les parties claires de la texture s'illuminent
        mat.emissive = new THREE.Color('#ff9d4a');
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = 0.9;
        mat.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep( 0.35, 0.75, min( diffuseColor.r, diffuseColor.b ) ) * 2.2;');
        };
        this.lampes.push(mat);
      }
      if (/glass/.test(n) && mat.transparent) {
        mat.opacity = Math.min(mat.opacity, 0.22);
        mat.depthWrite = false;
        mat.roughness = 0.05;
      }
      if (/flame/.test(n)) mat.visible = false; // remplacées par des flammes animées
      if (/ornate_mirror/.test(n)) mat.envMapIntensity = 1.2;
      if (/leaves|fringe/.test(n)) {
        mat.transparent = false;
        mat.alphaTest = 0.45;
        mat.depthWrite = true;
        mat.side = THREE.DoubleSide;
      }
      if (/tea_set/.test(n)) mat.roughness = 0.35;
      mat.needsUpdate = true;
    }
  }

  private peindre(l: THREE.BufferGeometry[], p?: THREE.MeshStandardMaterialParameters): THREE.Mesh {
    const m = new THREE.Mesh(mergeGeometries(l)!, matierePeinte(p));
    m.receiveShadow = true;
    this.groupe.add(m);
    this.statiques.push(m);
    return m;
  }

  /** Tapis tissé : dessin original, laine en relief. */
  private tapis(): void {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 768;
    const x = c.getContext('2d')!;
    const r = hasard(8);
    const cadre = (m: number, col: string) => {
      x.fillStyle = col;
      x.fillRect(m, m, 1024 - 2 * m, 768 - 2 * m);
    };
    cadre(0, '#e4d3b3');
    cadre(14, '#6d1420');
    cadre(26, '#d8b46a');
    cadre(32, '#6d1420');
    cadre(104, '#d8b46a');
    cadre(110, '#16233f');
    const sapin = (cx: number, cy: number, s: number, col: string) => {
      x.fillStyle = col;
      for (let i = 0; i < 4; i++) for (let k = 0; k <= i; k++) x.fillRect(cx - (k + 0.5) * s, cy + (i * 1.5 + k * 0.6) * s, (2 * k + 1) * s, s * 0.95);
      x.fillRect(cx - s / 2, cy + 7.2 * s, s, s * 1.4);
    };
    const flocon = (cx: number, cy: number, s: number, col: string) => {
      x.fillStyle = col;
      for (const [a, b] of [[0, 0], [1, 1], [2, 2], [3, 3], [0, 1], [0, 2], [0, 3], [0, 4], [1, 3], [1, 0], [2, 0], [3, 0], [4, 0], [3, 1]]) for (const [u, v] of [[a, b], [-a, b], [a, -b], [-a, -b]]) x.fillRect(cx + u * s - s / 2, cy + v * s - s / 2, s * 0.96, s * 0.96);
    };
    for (let i = 0; i < 13; i++) {
      const cx = 72 + i * 73.4;
      (i % 2 ? sapin : (a: number, b: number, s: number, q: string) => flocon(a, b + 24, s, q))(cx, 46, 5, '#ead9b8');
      (i % 2 ? sapin : (a: number, b: number, s: number, q: string) => flocon(a, b + 24, s, q))(cx, 676, 5, '#ead9b8');
    }
    for (let i = 1; i < 8; i++) for (const cx of [68, 956]) flocon(cx, 68 + i * 79, 5, '#ead9b8');
    for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) {
      const cx = 170 + i * 98 + (j % 2) * 49, cy = 172 + j * 106;
      if (cx < 890) flocon(cx, cy, 7, (i + j) % 3 ? '#b98f45' : '#a3303a');
    }
    // fil : fines variations de teinte
    const d = x.getImageData(0, 0, 1024, 768);
    for (let i = 0; i < d.data.length; i += 4) {
      const k = 0.86 + r() * 0.2 + ((i / 4) % 4 < 2 ? 0.03 : -0.03);
      for (let q = 0; q < 3; q++) d.data[i + q] *= k;
    }
    x.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    this.mats.tapis.map = t;
    const g = new THREE.BoxGeometry(3.5, 0.016, 2.65);
    const m = new THREE.Mesh(g, this.mats.tapis);
    m.rotation.y = Math.PI / 2;
    m.scale.set(1.12, 1, 0.86);
    m.position.set(-2.75, 0.008, 1.2);
    m.receiveShadow = true;
    this.groupe.add(m);
    this.statiques.push(m);
  }

  private rideaux(): void {
    const l: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const nx = 90, ny = 24, g = new THREE.PlaneGeometry(1, 1, nx, ny);
      const p = g.attributes.position as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) + 0.5, k = 0.5 - p.getY(i); // k : 0 en haut, 1 en bas
        const pince = 1 - 0.42 * Math.exp(-Math.pow((k - 0.62) / 0.16, 2)); // embrasse
        const larg = 0.92 * pince;
        const pli = Math.sin(a * Math.PI * 2 * 9 + k * 1.5 + s) * (0.045 + 0.02 * k) * pince + Math.sin(a * 23) * 0.01;
        p.setXYZ(i, s * (4.62 - (0.92 - larg) * 0.12 - larg * (0.5 - a) * 1.0 - 0.02), 4.5 - k * 4.47, SALON.z0 + 0.17 + pli);
        u.setXY(i, a * 2, k * 4);
      }
      g.computeVertexNormals();
      l.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(l)!, this.mats.velours);
    this.groupe.add(m);
    this.statiques.push(m);
    const laiton = '#b98a3e';
    const t: THREE.BufferGeometry[] = [teinter(place(new THREE.CylinderGeometry(0.018, 0.018, 10.5, 12), 0, 4.54, SALON.z0 + 0.17, 0, 0, Math.PI / 2), laiton, 1, 0.3)];
    for (const s of [-1, 1]) {
      t.push(teinter(place(new THREE.SphereGeometry(0.045, 16, 12), s * 5.27, 4.54, SALON.z0 + 0.17), laiton, 1, 0.3));
      t.push(teinter(place(new THREE.BoxGeometry(0.02, 0.02, 0.18), s * 5.1, 4.54, SALON.z0 + 0.09), laiton, 1, 0.3));
      t.push(teinter(place(new THREE.BoxGeometry(0.02, 0.02, 0.18), s * 0.001 + (s > 0 ? 3.9 : -3.9), 4.54, SALON.z0 + 0.09), laiton, 1, 0.3));
      t.push(teinter(place(new THREE.TorusGeometry(0.27, 0.014, 8, 28).scale(1, 0.12, 0.36).translate(0, 0, 0), s * 4.61, 1.74, SALON.z0 + 0.18, 0.25), '#c59a4c', 0.8, 0.4));
      for (let i = 0; i < 9; i++) t.push(teinter(place(new THREE.TorusGeometry(0.026, 0.004, 6, 12), s * (4.17 + i * 0.11), 4.525, SALON.z0 + 0.17, 0, Math.PI / 2), laiton, 1, 0.3));
    }
    this.peindre(t);
  }

  /** Plaid posé par lancer de rayons sur le canapé : il épouse vraiment le dossier et l'assise. */
  private plaid(): void {
    this.canape.updateMatrixWorld(true);
    const nx = 34, nz = 22, L = 1.02, l = 0.78, z0 = 1.95;
    const ray = new THREE.Raycaster();
    const h: number[] = [];
    const bas = new THREE.Vector3(0, -1, 0);
    const X = (i: number) => -2.33 + (i / nx) * L;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      ray.set(new THREE.Vector3(X(i), 2, z0 - l / 2 + (j / nz) * l), bas);
      const t = ray.intersectObject(this.canape, true)[0];
      h.push(t ? t.point.y : -1);
    }
    const N = nx + 1;
    const lisse = h.map((v, k) => {
      const i = k % N, j = Math.floor(k / N);
      let m = v;
      for (let b = -2; b <= 2; b++) for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b;
        if (ii >= 0 && ii < N && jj >= 0 && jj <= nz) m = Math.max(m, h[jj * N + ii] - Math.hypot(a, b) * 0.012);
      }
      return m;
    });
    const g = new THREE.PlaneGeometry(1, 1, nx, nz);
    const p = g.attributes.position as THREE.BufferAttribute, u = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < lisse.length; k++) {
      const i = k % N, j = Math.floor(k / N);
      const y = lisse[k] < 0.3 ? 0.36 : lisse[k];
      const pli = Math.sin(j * 1.1 + i * 0.12) * 0.006;
      // devant l'assise, le tissu retombe
      p.setXYZ(k, X(i) + (i < 2 ? -0.02 * (2 - i) : 0), (i < 2 ? Math.max(0.24, lisse[2 + j * N] - 0.1 * (2 - i)) : y) + 0.014 + pli, z0 - l / 2 + (j / nz) * l + Math.sin(i * 0.5) * 0.012);
      u.setXY(k, (i / nx) * 2.6, (j / nz) * 1.9);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mats.plaid);
    m.receiveShadow = true;
    this.groupe.add(m);
    this.statiques.push(m);
  }

  /** Tous les petits objets peints par sommet : cadeaux, chaussettes, stylo, cartes, boutons, assises… */
  private peints(logo: HTMLCanvasElement): void {
    const l: THREE.BufferGeometry[] = [];
    const r = hasard(24);
    const T = (g: THREE.BufferGeometry, c: string, m = 0, q = 0.6) => l.push(teinter(g, c, m, q));
    const bte = (x: number, y: number, z: number, lx: number, ly: number, lz: number, c: string, ry = 0, m = 0, q = 0.6) => T(place(new THREE.BoxGeometry(lx, ly, lz), x, y, z, 0, ry), c, m, q);
    // cadeaux au pied du sapin (dans le rayon 1,2 m)
    const papiers = [['#8d1722', '#e0b355'], ['#1d4b39', '#e9d9b6'], ['#1b2f5c', '#d9a94c'], ['#e7d6b4', '#9a1b26'], ['#b8893b', '#7a1420'], ['#6e1826', '#f0e2c2'], ['#2d5b46', '#d6a647'], ['#ded0b4', '#1f4d3b']];
    [[0.7, 0.62, 0.36, 0.26, 0.3], [0.95, 0.12, 0.28, 0.34, 0.28], [0.2, 0.92, 0.42, 0.2, 0.32], [-0.35, 0.85, 0.26, 0.3, 0.26], [0.86, -0.4, 0.34, 0.18, 0.26], [0.45, 0.3, 0.24, 0.42, 0.22], [-0.05, 0.62, 0.2, 0.16, 0.2], [-0.78, 0.55, 0.32, 0.24, 0.24]].forEach(([dx, dz, lx, ly, lz], i) => {
      const ry = r() * 1.4 - 0.7, x = SAPIN.x + dx * 0.92, z = SAPIN.z + dz * 0.92, [p, q] = papiers[i];
      const g: THREE.BufferGeometry[] = [];
      const add = (b: THREE.BufferGeometry, c: string, m = 0, k = 0.45) => g.push(teinter(b, c, m, k));
      add(new THREE.BoxGeometry(lx, ly, lz).translate(0, ly / 2, 0), p);
      add(new THREE.BoxGeometry(0.035, ly + 0.004, lz + 0.004).translate(0, ly / 2, 0), q, 0.3, 0.35);
      add(new THREE.BoxGeometry(lx + 0.004, ly + 0.004, 0.035).translate(0, ly / 2, 0), q, 0.3, 0.35);
      for (const s of [-1, 1]) for (const v of [0, Math.PI / 2]) add(new THREE.TorusGeometry(0.036, 0.009, 6, 14).scale(1.2, 0.8, 1.6).rotateZ(s * 0.45).translate(s * 0.042, ly + 0.022, 0).rotateY(v + 0.4), q, 0.3, 0.35);
      add(new THREE.SphereGeometry(0.016, 8, 8).translate(0, ly + 0.015, 0), q, 0.3, 0.35);
      const f = mergeGeometries(g)!;
      l.push(place(f, x, 0.001, z, 0, ry));
    });
    // chaussettes de Noël accrochées au manteau
    const ch = new THREE.Shape();
    ch.moveTo(-0.055, 0);
    ch.lineTo(0.055, 0);
    ch.lineTo(0.055, -0.2);
    ch.bezierCurveTo(0.06, -0.245, 0.12, -0.235, 0.15, -0.262);
    ch.bezierCurveTo(0.175, -0.3, 0.14, -0.332, 0.09, -0.33);
    ch.lineTo(-0.01, -0.33);
    ch.bezierCurveTo(-0.06, -0.325, -0.06, -0.27, -0.055, -0.22);
    ch.closePath();
    [[0.28, '#9b1622', '#f1e6d3'], [1.0, '#1d5a41', '#f1e6d3'], [1.72, '#9b1622', '#f1e6d3']].forEach(([z, c, b], i) => {
      if (i === 1) return; // le centre reste libre devant les flammes
      const corps = new THREE.ExtrudeGeometry(ch, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 8 });
      T(place(corps, -5.355, 1.21, z as number, 0, Math.PI / 2 + 0.06), c as string, 0, 0.95);
      const rev = new THREE.CylinderGeometry(0.078, 0.074, 0.075, 18).scale(1, 1, 0.5);
      T(place(rev, -5.34, 1.205, (z as number), 0, Math.PI / 2), b as string, 0, 1);
      T(place(new THREE.TorusGeometry(0.016, 0.003, 6, 12), -5.34, 1.25, (z as number) + 0.05, 0, 0), '#d6a243', 1, 0.3);
    });
    // table basse : paquet de cartes et stylo-plume
    const ty = 0.452;
    ['#b3202c', '#1f5a3d', '#23407a', '#c8963e', '#f3e6cf'].forEach((c, i) => bte(-3.42 + i * 0.006, ty + 0.003 + i * 0.0035, 1.02 + i * 0.004, 0.16, 0.003, 0.115, c, 0.1 + i * 0.09, 0, 0.8));
    bte(-3.33, ty + 0.002, 1.32, 0.2, 0.003, 0.145, '#f6ecd8', -0.18, 0, 0.85);
    T(place(new THREE.CylinderGeometry(0.0055, 0.0045, 0.13, 10), -3.3, ty + 0.0095, 1.36, Math.PI / 2, 0.8, 0), '#10182f', 0.2, 0.2);
    T(place(new THREE.CylinderGeometry(0.0062, 0.0062, 0.012, 10), -3.3, ty + 0.0095, 1.36, Math.PI / 2, 0.8, 0), '#e0b050', 1, 0.25);
    T(place(new THREE.ConeGeometry(0.0045, 0.022, 8), -3.3 + Math.sin(0.8) * 0.076, ty + 0.0095, 1.36 + Math.cos(0.8) * 0.076, Math.PI / 2, 0.8, 0), '#e0b050', 1, 0.25);
    // encrier
    T(place(new THREE.CylinderGeometry(0.028, 0.032, 0.035, 16), -3.56, ty + 0.018, 1.36), '#0f1a3a', 0.1, 0.12);
    T(place(new THREE.CylinderGeometry(0.016, 0.018, 0.014, 14), -3.56, ty + 0.042, 1.36), '#d6a243', 1, 0.28);
    // poignée et judas de la porte
    T(place(new THREE.SphereGeometry(0.034, 18, 12), PORTE.x + 0.42, 1.02, SALON.z1 - 0.015), '#cf9f45', 1, 0.25);
    T(place(new THREE.CylinderGeometry(0.018, 0.028, 0.05, 14), PORTE.x + 0.42, 1.02, SALON.z1 + 0.01, Math.PI / 2), '#cf9f45', 1, 0.3);
    T(place(new THREE.BoxGeometry(1.0, 0.012, 0.62), PORTE.x, 0.006, 4.62), '#5a4632', 0, 1); // paillasson
    T(place(new THREE.BoxGeometry(1.1, 0.014, 0.13), PORTE.x, 0.007, SALON.z1 + 0.035), '#7a5a30', 0.8, 0.45); // seuil
    // tirelire de boutons de cuisine
    const bouton = (x: number, y: number, z: number) => T(place(new THREE.SphereGeometry(0.014, 10, 8), x, y, z), '#cf9f45', 1, 0.3);
    for (let i = 0; i < 3; i++) bouton(9.37, 0.78, -1 + 0.65 * (i + 0.5)), bouton(9.37, 0.62, -1 + 0.65 * (i + 0.85));
    for (let i = 0; i < 6; i++) bouton(9.37, 0.78, 1.55 + 0.575 * (i + 0.5)), bouton(9.37, 0.62, 1.55 + 0.575 * (i + 0.85));
    for (let i = 0; i < 5; i++) bouton(6.25 + 0.63 * (i + 0.5), 0.78, -0.37), bouton(6.25 + 0.63 * (i + 0.85), 0.62, -0.37);
    for (let i = 0; i < 3; i++) for (const x of [7.52, 8.38]) bouton(x, 0.78, 1.6 + 0.533 * (i + 0.5)), bouton(x, 0.62, 1.6 + 0.533 * (i + 0.85));
    // vaisselle sur les étagères de la cuisine
    const cr = ['#efe3cc', '#c9d3c6', '#b8443f', '#e6d3a4', '#7f9aa3'];
    for (let i = 0; i < 9; i++) {
      const z = 2.05 + i * 0.29, h = 0.09 + r() * 0.06;
      T(place(new THREE.CylinderGeometry(0.045, 0.036, h, 14), 9.86, 1.535 + h / 2, z), cr[i % 5], 0, 0.35);
      T(place(new THREE.CylinderGeometry(0.07, 0.045, 0.05, 16), 9.86, 1.96, z), cr[(i + 2) % 5], 0, 0.35);
    }
    for (let i = 0; i < 8; i++) {
      const h = 0.12 + r() * 0.08;
      T(place(new THREE.CylinderGeometry(0.045, 0.045, h, 14), 6.8 + i * 0.28, 1.535 + h / 2, -0.87), cr[(i + 1) % 5], 0, 0.35);
      T(place(new THREE.CylinderGeometry(0.047, 0.047, 0.014, 14), 6.8 + i * 0.28, 1.54 + h, -0.87), '#b98a50', 0, 0.6);
      T(place(new THREE.CylinderGeometry(0.07, 0.045, 0.05, 16), 6.8 + i * 0.28, 1.96, -0.87), cr[i % 5], 0, 0.35);
    }
    T(place(new THREE.CylinderGeometry(0.17, 0.12, 0.012, 24), 7.93, 0.925, 2.05), '#f0e8d8', 0, 0.3);
    // rosace et tige du lustre
    T(place(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), 0, 5.2, 0.6), '#a47a35', 1, 0.35);
    T(place(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 20), 0, 5.19, 0.6), '#a47a35', 1, 0.35);
    // fil de la lampe de cuisine
    T(place(new THREE.CylinderGeometry(0.005, 0.005, 0.4, 6), 7.95, 2.72, 2.4), '#1a1a1a', 0, 0.6);
    this.peindre(l);

    // plaque « Contacter Teddy » près de la porte
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 512, 320);
    gr.addColorStop(0, '#d9ae5c');
    gr.addColorStop(0.5, '#f3d795');
    gr.addColorStop(1, '#b98836');
    x.fillStyle = gr;
    x.fillRect(0, 0, 512, 320);
    x.strokeStyle = '#4a3312';
    x.lineWidth = 5;
    x.strokeRect(18, 18, 476, 284);
    x.drawImage(logo, 206, 34, 100, 100);
    x.fillStyle = '#33230c';
    x.textAlign = 'center';
    x.font = '58px Marcellus, serif';
    x.fillText('Contacter Teddy', 256, 205, 440);
    x.font = '34px Figtree Variable, sans-serif';
    x.fillText('@_teddy_flex', 256, 260);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const pl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2625, 0.014), [0, 1, 2, 3, 4, 5].map((i) => (i === 5 ? new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.38 }) : this.mats.noir)));
    pl.geometry.groups.splice(0, 4);
    pl.position.set(0.98, 1.45, SALON.z1 - 0.008);
    this.groupe.add(pl);
  }

  /** Guirlande de sapin sur le manteau, couronne de la porte. */
  private verdure(tex: THREE.Texture): void {
    const R = new Rameaux(), r = hasard(77), o = new THREE.Object3D(), lampes: THREE.Vector3[] = [];
    const deco: THREE.BufferGeometry[] = [];
    const rouge = (x: number, y: number, z: number, q: number, c = '#a8131f', m = 0.5) => deco.push(teinter(place(new THREE.SphereGeometry(q, 12, 8), x, y, z), c, m, 0.25));
    for (let i = 0; i < 46; i++) {
      const k = i / 45, z = -0.1 + 2.2 * k;
      const y = 1.45 + r() * 0.02;
      o.position.set(-5.43 + (r() - 0.5) * 0.05, y, z);
      const s = i % 2 ? 1 : -1;
      o.rotation.set(s * (Math.PI / 2 - 0.35 - r() * 0.4), 0, 0);
      o.rotateY(s * 1.2 + (r() - 0.5) * 1.4);
      o.rotateZ((r() - 0.65) * 0.7);
      o.updateMatrixWorld(true);
      R.ajouter(o.matrixWorld, Math.floor(r() * 4), 0.2 + r() * 0.08, 0.75 + r() * 0.35, new THREE.Vector3(0.6, 0.7, 0), 0.25);
      if (i % 2 === 0) lampes.push(new THREE.Vector3(-5.4 + r() * 0.07, y + 0.05 + r() * 0.05, z + (r() - 0.5) * 0.05));
      if (i % 5 === 2) rouge(-5.36, y + 0.03, z, 0.022 + r() * 0.012, i % 10 === 2 ? '#d6a03a' : '#a8131f');
    }
    // couronne
    const cx = PORTE.x, cy = 1.55, cz = SALON.z1 - 0.045, ray = 0.23;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      o.position.set(cx + Math.cos(a) * ray, cy + Math.sin(a) * ray, cz);
      o.rotation.set(0, Math.PI, 0);
      o.rotateZ(-a - (i % 2 ? 0.35 : 0.9) + (r() - 0.5) * 0.3);
      o.rotateX(0.12 + r() * 0.2);
      o.updateMatrixWorld(true);
      R.ajouter(o.matrixWorld, Math.floor(r() * 4), 0.15 + r() * 0.05, 0.8 + r() * 0.3, new THREE.Vector3(Math.cos(a) * 0.3, Math.sin(a) * 0.3, -1).normalize(), 0.05);
      if (i % 5 === 0) lampes.push(new THREE.Vector3(cx + Math.cos(a) * ray, cy + Math.sin(a) * ray, cz - 0.05));
      if (i % 5 === 2) rouge(cx + Math.cos(a) * (ray + 0.01), cy + Math.sin(a) * (ray + 0.01), cz - 0.045, 0.02, i % 2 ? '#d6a03a' : '#a8131f');
    }
    for (const s of [-1, 1]) {
      deco.push(teinter(place(new THREE.TorusGeometry(0.045, 0.014, 6, 18).scale(1.3, 0.75, 1), cx + s * 0.062, cy - ray + 0.012, cz - 0.06, 0, 0, s * 0.3), '#a01420', 0, 0.7));
      deco.push(teinter(place(new THREE.BoxGeometry(0.032, 0.17, 0.004), cx + s * 0.035, cy - ray - 0.09, cz - 0.055, 0, 0, s * 0.28), '#8e1220', 0, 0.75));
    }
    deco.push(teinter(place(new THREE.SphereGeometry(0.024, 12, 8), cx, cy - ray + 0.008, cz - 0.068), '#a01420', 0, 0.7));
    const vert = new THREE.Mesh(R.geometrie(lampes, 0.12), matiereRameaux(tex, { value: new THREE.Color(2.2, 1.2, 0.45) }));
    this.groupe.add(vert);
    this.peindre(deco);
    const pos = new Float32Array(lampes.flatMap((p) => [p.x, p.y, p.z]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.halos(g, 58, 2.6);
  }

  private halos(g: THREE.BufferGeometry, taille: number, f: number): void {
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: temps, f: this.flammes },
      vertexShader: `uniform float t; varying float k; void main(){ vec4 q = modelViewMatrix * vec4( position, 1.0 ); k = 0.8 + 0.2 * sin( t * 2.0 + position.x * 37.0 + position.z * 51.0 ); q.z += 0.03; gl_Position = projectionMatrix * q; gl_PointSize = ${taille.toFixed(1)} / -q.z; }`,
      fragmentShader: `varying float k; uniform float f; void main(){ float d = length( gl_PointCoord - 0.5 ) * 2.0; float h = smoothstep( 0.22, 0.1, d ) * 2.6 + pow( max( 0.0, 1.0 - d ), 3.0 ) * 0.4; gl_FragColor = vec4( vec3( 1.0, 0.66, 0.3 ) * h * k * ${f.toFixed(1)} * ( 0.35 + 0.65 * f ), 1.0 ); ${FIN} }`,
    }));
    p.renderOrder = 4;
    p.frustumCulled = false;
    this.groupe.add(p);
  }

  /** Flammes des bougies : retrouvées sur le modèle, animées dans le shader. */
  private bougies(): void {
    const ch = this.groupe.getObjectByName('brass_candleholders');
    if (!ch) return;
    const cires: THREE.Vector3[] = [];
    ch.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !/flame/.test((o.material as THREE.Material).name)) return;
      const p = o.geometry.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const c = cires.find((q) => Math.hypot(q.x - v.x, q.z - v.z) < 0.035);
        if (!c) cires.push(v.clone());
        else c.y = Math.min(c.y, v.y);
      }
    });
    const g = mergeGeometries(cires.map((c, i) => {
      const q = new THREE.PlaneGeometry(0.03, 0.062).translate(0, 0.028, 0);
      q.setAttribute('c', new THREE.Float32BufferAttribute(Array(4).fill([c.x, c.y, c.z]).flat(), 3));
      q.setAttribute('d', new THREE.Float32BufferAttribute(Array(4).fill(i * 1.7), 1));
      return q;
    }));
    if (!g) return;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: temps },
      vertexShader: 'attribute vec3 c; attribute float d; varying vec2 u; varying float D; void main(){ u = uv; D = d; vec4 q = viewMatrix * vec4( c, 1.0 ); q.xy += position.xy * vec2( 1.7, 1.3 ); gl_Position = projectionMatrix * q; }',
      fragmentShader: `varying vec2 u; varying float D; uniform float t; void main(){ float y = u.y; float x = ( u.x - 0.5 ) * 2.0 + sin( t * 6.0 + D + y * 3.0 ) * 0.16 * y; float l = 0.42 * pow( max( 1.0 - y, 0.0 ), 0.65 ) * smoothstep( 0.0, 0.25, y ); float f = smoothstep( l, l * 0.35, abs( x ) ); float h = exp( -length( vec2( x, ( y - 0.4 ) * 1.6 ) ) * 3.2 ) * 0.3 * smoothstep( 1.0, 0.6, abs( x ) ) * smoothstep( 1.0, 0.8, y ) * smoothstep( 0.0, 0.15, y );
        gl_FragColor = vec4( mix( vec3( 1.0, 0.45, 0.1 ), vec3( 1.0, 0.85, 0.55 ), smoothstep( 0.1, 0.5, y ) ) * ( f * 3.2 + h ), 1.0 ); ${FIN} }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 4;
    this.groupe.add(m);
  }

  /** Horloge comtoise à l'heure réelle + variateur des lampes. */
  maj(instant: number, variateur: number): void {
    const d = new Date(instant), mn = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + mn / 60;
    if (this.aiguilles.m) this.aiguilles.m.rotation.z = -(mn / 60) * Math.PI * 2;
    if (this.aiguilles.h) this.aiguilles.h.rotation.z = -(h / 12) * Math.PI * 2;
    this.flammes.value = variateur;
    for (const m of this.lampes) m.emissiveIntensity = (m.emissiveMap ? 0.9 : 5) * variateur;
    this.lumiereCuisine.intensity = 6 * variateur;
  }
}
