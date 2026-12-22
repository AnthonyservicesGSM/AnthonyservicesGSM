import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NB_EMPLACEMENTS } from '../noyau/memoire';
import { SAPIN } from '../noyau/plan';
import { borner, doux, hasard, matierePeinte, place, teinter } from '../noyau/outils';
import { canaux } from '../monde/lumiere';
import { matiereRameaux, Rameaux } from './rameaux';
import { famillesVisibles } from './familles';

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const BAS = 0.62, HAUT = 4.02;
/** points lumineux derrière chaque boule du vol final */
const TRAINE = 7;
/** rayon du feuillage à une hauteur donnée */
export const rayonA = (y: number) => 1.16 * Math.pow(borner((SAPIN.h - y) / (SAPIN.h - BAS), 0, 1), 0.88);

export interface Emplacement {
  pos: THREE.Vector3;
  angle: number;
}
interface Fam {
  mesh: THREE.InstancedMesh | THREE.Mesh;
  /** positions finales, pour les vols du final */
  matrices: THREE.Matrix4[];
}

export class Sapin {
  readonly groupe = new THREE.Group();
  readonly lumiere = new THREE.PointLight('#ffb066', 5, 8, 1.7);
  readonly emplacements: Emplacement[] = [];
  readonly etoilePos = new THREE.Vector3(SAPIN.x, SAPIN.h + 0.2, SAPIN.z);
  private lueur = { value: new THREE.Color() };
  private familles = new Map<string, Fam>();
  private visibles = new Set<string>();
  private uG = { t: { value: 0 }, force: { value: 0.6 }, dpr: { value: 1 } };
  private etoile!: THREE.Mesh;
  private halo!: THREE.Mesh;
  private trainee!: THREE.Points;
  /** 0 → 1 : illumination complète (seulement après minuit) */
  plein = 0;
  etoileAllumee = 0;
  /** facteur général, baissé pendant les 2 secondes de pénombre du final */
  variateur = 1;

  constructor(texRameaux: THREE.Texture, private hdri: THREE.Texture) {
    const r = hasard(2027);
    const O = new THREE.Vector3(SAPIN.x, 0, SAPIN.z);
    this.groupe.position.copy(O);

    // ---- ampoules de la guirlande : spirale régulière à la surface
    const ampoules: THREE.Vector3[] = [];
    const fil: THREE.Vector3[] = [];
    const tours = 9.5, n = 250;
    for (let i = 0; i <= 700; i++) {
      const k = i / 700, y = BAS + 0.12 + (HAUT - BAS - 0.2) * (1 - Math.pow(1 - k, 1.45)), a = k * tours * Math.PI * 2;
      const ra = rayonA(y) * 0.94 + Math.sin(a * 5.3) * 0.02;
      fil.push(new THREE.Vector3(Math.cos(a) * ra, y - 0.03 + Math.sin(a * 6) * 0.022, Math.sin(a) * ra));
    }
    const courbe = new THREE.CatmullRomCurve3(fil);
    courbe.arcLengthDivisions = 1400;
    for (let i = 0; i < n; i++) ampoules.push(courbe.getPointAt((i + 0.5) / n).add(new THREE.Vector3((r() - 0.5) * 0.03, 0.012, (r() - 0.5) * 0.03)));

    // ---- feuillage : verticilles de branches garnies de rameaux
    const R = new Rameaux();
    const branche = new THREE.Object3D(), carte = new THREE.Object3D();
    branche.add(carte);
    const dehors = new THREE.Vector3();
    const bois: THREE.BufferGeometry[] = [teinter(new THREE.CylinderGeometry(0.018, 0.075, SAPIN.h - 0.3, 10).translate(0, SAPIN.h / 2 + 0.05, 0), '#4b3626', 0, 0.95)];
    let y = BAS;
    let v = 0;
    while (y < HAUT + 0.02) {
      const L = Math.max(0.1, rayonA(y));
      const nb = Math.round(5 + L * 6.5);
      for (let b = 0; b < nb; b++) {
        const a = (b / nb) * Math.PI * 2 + v * 1.13 + (r() - 0.5) * 0.35;
        const l = L * (0.88 + r() * 0.18);
        // les branches du bas ploient, celles du haut montent
        const pente = THREE.MathUtils.lerp(-0.2, 0.75, Math.pow((y - BAS) / (HAUT - BAS), 1.4)) + (r() - 0.5) * 0.14;
        branche.position.set(0, y + (r() - 0.5) * 0.06, 0);
        branche.rotation.set(0, -a, 0);
        dehors.set(Math.cos(a), 0.25, Math.sin(a)).normalize();
        const pt = (k: number) => new THREE.Vector3(Math.cos(pente) * l * k, Math.sin(pente) * l * k - 0.12 * l * k * k + 0.05 * k, 0);
        if (y < 3.2) {
          const p0 = pt(0), p1 = pt(0.8);
          const g = new THREE.CylinderGeometry(0.004, 0.012, p0.distanceTo(p1), 4, 1, true);
          g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()));
          g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, 0).rotateY(-a).translate(0, branche.position.y, 0);
          bois.push(teinter(g, '#3f2f22', 0, 0.95));
        }
        const pas = Math.max(2, Math.round(l / 0.15));
        for (let i = 0; i <= pas; i++) {
          const k = 0.22 + 0.62 * (i / pas);
          const p = pt(k);
          const bout = i === pas;
          const cotes = bout ? [0] : [-1, 1];
          for (const c of cotes) {
            const taille = bout ? 0.3 + l * 0.16 : (0.24 + l * 0.19) * (1.1 - 0.35 * k) + r() * 0.05;
            carte.position.copy(p);
            // tige locale +Y → vers l'extérieur ; plat vers le haut
            carte.rotation.set(0, 0, 0);
            carte.quaternion.setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2 + pente * 0.8 - 0.12 * k));
            carte.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c * (0.62 + r() * 0.4)));
            // la face +Z du rameau regarde vers le haut
            carte.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 + (r() - 0.5) * 1.1 + c * 0.25));
            branche.updateMatrixWorld(true);
            const ext = borner((p.x + taille * 0.4) / Math.max(L, 0.2), 0, 1);
            R.ajouter(carte.matrixWorld, Math.floor(r() * 4), taille, 0.2 + 0.85 * ext * ext, dehors, 0.12);
          }
        }
      }
      y += 0.105 + 0.045 * (L / 1.2);
      v++;
    }
    // flèche
    for (let i = 0; i < 6; i++) {
      carte.parent?.remove(carte);
      carte.position.set(0, HAUT - 0.12, 0);
      carte.quaternion.setFromEuler(new THREE.Euler(0.12, (i / 6) * Math.PI * 2, 0));
      carte.updateMatrixWorld(true);
      R.ajouter(carte.matrixWorld, i, 0.27, 0.95, new THREE.Vector3(0, 1, 0), 0);
    }
    const feuillage = new THREE.Mesh(R.geometrie(ampoules), matiereRameaux(texRameaux, this.lueur));
    feuillage.name = 'feuillage';
    this.groupe.add(feuillage);
    // cœur sombre : évite de voir à travers l'arbre
    const profil: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const yy = BAS + 0.05 + (HAUT - BAS - 0.3) * (i / 12);
      profil.push(new THREE.Vector2(rayonA(yy) * 0.45, yy));
    }
    const coeur = new THREE.Mesh(new THREE.LatheGeometry(profil, 16), new THREE.MeshStandardMaterial({ color: '#0b140b', roughness: 1 }));
    this.groupe.add(coeur, new THREE.Mesh(mergeGeometries(bois)!, matierePeinte()));

    // ---- emplacements des vœux : 16 places à hauteur de main, sur deux rangs
    for (let i = 0; i < NB_EMPLACEMENTS; i++) {
      const a = (i / NB_EMPLACEMENTS) * Math.PI * 2 + 0.2, yy = i % 2 ? 1.62 : 1.22;
      const ra = rayonA(yy) + 0.13;
      this.emplacements.push({ pos: new THREE.Vector3(SAPIN.x + Math.cos(a) * ra, yy, SAPIN.z + Math.sin(a) * ra), angle: a });
    }
    this.creerGuirlande(ampoules, courbe);
    this.creerFamilles(r);
    this.creerEtoile();
    this.lumiere.position.set(0, 1.9, 0);
    this.groupe.add(this.lumiere);
  }

  private creerGuirlande(points: THREE.Vector3[], courbe: THREE.CatmullRomCurve3): void {
    const g = new THREE.Group();
    const fil = new THREE.Mesh(new THREE.TubeGeometry(courbe, 700, 0.0035, 3), new THREE.MeshStandardMaterial({ color: '#0f2415', roughness: 0.8 }));
    g.add(fil);
    // ampoules + halos : des points, un seul ordre de dessin
    const pos = new Float32Array(points.length * 3), al = new Float32Array(points.length);
    points.forEach((p, i) => {
      pos.set([p.x, p.y, p.z], i * 3);
      al[i] = (i * 0.618) % 1;
    });
    const gp = new THREE.BufferGeometry();
    gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    gp.setAttribute('a', new THREE.BufferAttribute(al, 1));
    const pts = new THREE.Points(gp, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uG,
      vertexShader: `attribute float a; uniform float t, force, dpr; varying vec3 c; varying float s; void main(){
        vec4 q = modelViewMatrix * vec4( position, 1.0 ); float k = 0.72 + 0.28 * sin( t * ( 0.8 + a * 1.4 ) + a * 60.0 );
        c = mix( vec3( 1.0, 0.62, 0.26 ), vec3( 1.0, 0.8, 0.52 ), a ) * force * k * 3.2; s = force;
        q.z += 0.04; gl_Position = projectionMatrix * q; gl_PointSize = dpr * ( 60.0 + 65.0 * force ) / -q.z; }`,
      fragmentShader: `varying vec3 c; varying float s; void main(){ float d = length( gl_PointCoord - 0.5 ) * 2.0; float n = smoothstep( 0.2, 0.09, d ) * 2.6; float h = pow( max( 0.0, 1.0 - d ), 3.0 ) * 0.34; gl_FragColor = vec4( c * ( n + h ), 1.0 ); ${FIN} }`,
    }));
    pts.renderOrder = 4;
    g.add(pts);
    this.groupe.add(g);
    this.familles.set('guirlande', { mesh: g as unknown as THREE.Mesh, matrices: [] });
  }

  private creerFamilles(r: () => number): void {
    const occupes: THREE.Vector3[] = this.emplacements.map((e) => e.pos.clone().sub(new THREE.Vector3(SAPIN.x, 0, SAPIN.z)));
    const essais = (dist: number, y0: number, y1: number, decal: number): THREE.Vector3 => {
      let mieux = new THREE.Vector3(), score = -1;
      for (let i = 0; i < 60; i++) {
        // plus de décorations en bas, là où l'arbre est large
        const y = y0 + (y1 - y0) * (1 - Math.sqrt(1 - r() * 0.97)), a = r() * Math.PI * 2, ra = rayonA(y) * 0.99 + decal;
        const p = new THREE.Vector3(Math.cos(a) * ra, y, Math.sin(a) * ra);
        const d = Math.min(...occupes.map((o) => o.distanceTo(p)));
        if (d > dist) {
          mieux = p;
          break;
        }
        if (d > score) {
          score = d;
          mieux = p;
        }
      }
      occupes.push(mieux);
      return mieux;
    };
    const semer = (id: string, g: THREE.BufferGeometry, m: THREE.Material, nb: number, dist: number, e0: number, e1: number, face = true, y0 = 0.72, y1 = 3.75) => {
      const im = new THREE.InstancedMesh(g, m, nb);
      const o = new THREE.Object3D(), matrices: THREE.Matrix4[] = [];
      for (let i = 0; i < nb; i++) {
        const p = essais(dist, y0, y1, 0.02);
        o.position.copy(p);
        o.rotation.set(0, face ? Math.atan2(p.x, p.z) + (r() - 0.5) * 0.5 : r() * 6, 0);
        o.scale.setScalar((e0 + (e1 - e0) * r()) * (1 - 0.3 * ((p.y - 0.7) / 3.2)));
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
        matrices.push(o.matrix.clone());
      }
      im.computeBoundingSphere();
      im.frustumCulled = false;
      this.groupe.add(im);
      this.familles.set(id, { mesh: im, matrices });
    };
    const boule = (col: string, rug = 0.18, m = 0.75) => mergeGeometries([
      teinter(new THREE.SphereGeometry(0.06, 16, 11).translate(0, -0.075, 0), col, m, rug),
      teinter(new THREE.CylinderGeometry(0.014, 0.016, 0.02, 8).translate(0, -0.009, 0), '#e0b050', 1, 0.3),
      teinter(new THREE.TorusGeometry(0.009, 0.002, 4, 8).translate(0, 0.006, 0), '#e0b050', 1, 0.3),
    ])!;
    const brillant = matierePeinte({ envMap: this.hdri, envMapIntensity: 0.75 });
    const mat = matierePeinte();
    semer('boules-rouges', boule('#b3121d'), brillant, 26, 0.24, 0.9, 1.3, false);
    semer('boules-or', boule('#e2a83c', 0.22, 1), brillant, 24, 0.22, 0.75, 1.15, false);

    // ruban de velours : bande continue en spirale
    const nR = 420, tours = 5.2, pos: number[] = [], nor: number[] = [], col: number[] = [], mr: number[] = [], idx: number[] = [];
    const rouge = new THREE.Color('#8e1220'), or = new THREE.Color('#e0b050');
    for (let i = 0; i <= nR; i++) {
      const k = i / nR, y = 0.86 + 2.95 * (1 - Math.pow(1 - k, 1.4)), a = -k * tours * Math.PI * 2 + 0.6;
      const ra = rayonA(y) * 0.99 + 0.035 + Math.sin(a * 7) * 0.025, w = 0.036;
      const yy = y + Math.sin(a * 3.5) * 0.045;
      for (const [d, c, m, ru] of [[-1, or, 1, 0.35], [-0.78, rouge, 0, 0.75], [0.78, rouge, 0, 0.75], [1, or, 1, 0.35]] as const) {
        pos.push(Math.cos(a) * (ra - d * 0.012), yy + d * w, Math.sin(a) * (ra - d * 0.012));
        nor.push(Math.cos(a), 0.25, Math.sin(a));
        col.push(c.r, c.g, c.b);
        mr.push(m, ru);
      }
      if (i < nR) for (let q = 0; q < 3; q++) {
        const b = i * 4 + q;
        idx.push(b, b + 1, b + 5, b, b + 5, b + 4);
      }
    }
    const gr = new THREE.BufferGeometry();
    gr.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gr.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    gr.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    gr.setAttribute('mr', new THREE.Float32BufferAttribute(mr, 2));
    gr.setIndex(idx);
    const ruban = new THREE.Mesh(gr, matierePeinte({ side: THREE.DoubleSide }));
    this.groupe.add(ruban);
    this.familles.set('rubans', { mesh: ruban, matrices: [] });

    // sucre d'orge : tube courbé, rayures par sommet
    const cc = new THREE.CatmullRomCurve3([[0, -0.17, 0], [0, -0.1, 0], [0, -0.02, 0], [0.012, 0.018, 0], [0.04, 0.03, 0], [0.066, 0.012, 0], [0.07, -0.02, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
    const canne = teinter(new THREE.TubeGeometry(cc, 48, 0.011, 6), '#fff4ea', 0, 0.25);
    {
      const p = canne.attributes.position, c = canne.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i += 3) {
        const m = [0, 1, 2].reduce((s, q) => s + p.getY(i + q) - Math.max(0, p.getX(i + q)) * 0.8 + p.getZ(i + q) * 1.1, 0) / 3;
        if (((m * 28) % 1 + 1) % 1 > 0.5) for (let q = 0; q < 3; q++) c.setXYZ(i + q, 0.55, 0.01, 0.02);
      }
    }
    semer('cannes', canne, mat, 18, 0.2, 1, 1.25);

    // pomme de pin : écailles en spirale
    const ecailles: THREE.BufferGeometry[] = [teinter(new THREE.SphereGeometry(0.026, 10, 8).scale(1, 1.7, 1).translate(0, -0.06, 0), '#3c2415', 0, 0.95)];
    for (let i = 0; i < 54; i++) {
      const k = i / 54, a = i * 2.39996, ry = Math.sin(Math.PI * (0.12 + 0.8 * k)) * 0.034;
      const e = new THREE.ConeGeometry(0.013, 0.02, 4, 1, true).scale(1, 1, 0.4).rotateX(1.15).translate(0, 0, ry).rotateY(a).translate(0, -0.013 - k * 0.095, 0);
      ecailles.push(teinter(e, k < 0.25 ? '#7a4f2f' : '#6a4226', 0, 0.85));
    }
    semer('pommes-de-pin', mergeGeometries(ecailles)!, mat, 18, 0.2, 1, 1.4, false);

    // flocon argenté : six branches
    const br: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const b = (l: number, d: number, inc: number) => {
        const g = new THREE.BoxGeometry(0.007, l, 0.005).translate(0, l / 2, 0).rotateZ(inc).translate(0, d, 0).rotateZ(a).translate(0, -0.08, 0);
        br.push(teinter(g, '#dfe8f2', 0.85, 0.25));
      };
      b(0.07, 0, 0);
      b(0.022, 0.034, 0.9);
      b(0.022, 0.034, -0.9);
      b(0.014, 0.052, 0.9);
      b(0.014, 0.052, -0.9);
    }
    semer('flocons', mergeGeometries(br)!, brillant, 22, 0.19, 1, 1.35);

    // nœud doré
    const nd: THREE.BufferGeometry[] = [teinter(new THREE.SphereGeometry(0.014, 10, 8).scale(1, 1, 0.8), '#d9a441', 0.8, 0.35)];
    for (const s of [-1, 1]) {
      nd.push(teinter(new THREE.TorusGeometry(0.026, 0.009, 6, 16).scale(1.25, 0.72, 1.2).rotateZ(s * 0.35).translate(s * 0.04, 0.012, 0), '#d9a441', 0.8, 0.35));
      nd.push(teinter(new THREE.BoxGeometry(0.018, 0.085, 0.003).translate(0, -0.045, 0).rotateZ(s * 0.32), '#c8923a', 0.8, 0.4));
    }
    semer('noeuds', mergeGeometries(nd)!, brillant, 18, 0.19, 1, 1.3);

    // clochette
    const cl = new THREE.LatheGeometry([[0, 0], [0.012, -0.002], [0.022, -0.014], [0.027, -0.04], [0.034, -0.058], [0.043, -0.068], [0.04, -0.07], [0.0, -0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
    semer('cloches', mergeGeometries([teinter(cl, '#e6b655', 1, 0.2), teinter(new THREE.SphereGeometry(0.01, 8, 8).translate(0, -0.074, 0), '#a87a2a', 1, 0.3), teinter(new THREE.TorusGeometry(0.008, 0.002, 6, 12).translate(0, 0.006, 0), '#e6b655', 1, 0.3)])!, brillant, 18, 0.18, 1, 1.35, false);

    // étoile en pain d'épices et glaçage
    const etoile = (ext: number, int: number, ep: number, b: number) => {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? int : ext;
        if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2 }).translate(0, 0, -ep / 2);
    };
    semer('biscuits', mergeGeometries([teinter(etoile(0.055, 0.03, 0.008, 0.004).translate(0, -0.06, 0), '#8a4c22', 0, 0.9), teinter(etoile(0.04, 0.02, 0.018, 0.001).translate(0, -0.06, 0), '#f7ece0', 0, 0.6), teinter(etoile(0.034, 0.016, 0.021, 0.001).translate(0, -0.06, 0), '#8a4c22', 0, 0.9)])!, mat, 16, 0.18, 1, 1.3);

    // boules de minuit : bleu nuit cerclé d'or, réservées au final
    semer('cristal', mergeGeometries([boule('#16307e', 0.08, 0.85), teinter(new THREE.TorusGeometry(0.0605, 0.0035, 5, 20).rotateX(Math.PI / 2).translate(0, -0.075, 0), '#f0c86a', 1, 0.2)])!, brillant, 30, 0.17, 1, 1.45, false);
  }

  private creerEtoile(): void {
    // étoile à facettes : pyramides sur cinq branches, deux faces
    const pos: number[] = [];
    for (const s of [1, -1])
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2, b = ((i + 1) / 10) * Math.PI * 2 + Math.PI / 2;
        const ra = i % 2 ? 0.085 : 0.21, rb = i % 2 ? 0.21 : 0.085;
        const P = [[0, 0, 0.05 * s], [Math.cos(a) * ra, Math.sin(a) * ra, 0], [Math.cos(b) * rb, Math.sin(b) * rb, 0]];
        if (s < 0) P.reverse();
        P.forEach((q) => pos.push(...q));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#c9973f', metalness: 1, roughness: 0.26, emissive: '#ffb443', emissiveIntensity: 0, envMap: this.hdri, envMapIntensity: 0.55 });
    this.etoile = new THREE.Mesh(g, m);
    this.etoile.position.set(0, SAPIN.h + 0.2, 0);
    this.etoile.rotation.y = 0.7;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: this.uG.t, f: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv - 0.5; vec4 q = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); q.xy += position.xy; q.z += 0.15; gl_Position = projectionMatrix * q; }',
      fragmentShader: `varying vec2 u; uniform float t, f; void main(){ float d = length( u ) * 2.0; float a = atan( u.y, u.x ); float ray = pow( abs( cos( a * 5.0 + 1.5708 ) ), 40.0 ) * 0.5 + pow( abs( cos( a * 4.0 + t * 0.12 ) ), 60.0 ) * 0.3;
        float h = pow( max( 0.0, 1.0 - d ), 3.5 ) * 0.7 + ray * pow( max( 0.0, 1.0 - d ), 2.2 ); gl_FragColor = vec4( vec3( 1.0, 0.72, 0.34 ) * h * f, 1.0 ); ${FIN} }`,
    }));
    this.halo.position.copy(this.etoile.position);
    this.halo.renderOrder = 6;
    this.halo.visible = false;
    this.groupe.add(this.etoile, this.halo);
    this.groupe.add(new THREE.Mesh(place(new THREE.CylinderGeometry(0.02, 0.035, 0.16, 10), 0, SAPIN.h - 0.04, 0), m));
  }

  /** Montre les familles prévues pour ce nombre de jours restants. */
  appliquerJours(jours: number): boolean {
    const v = new Set(famillesVisibles(jours));
    let change = false;
    this.familles.forEach((f, id) => {
      const oui = v.has(id);
      if (f.mesh.visible !== oui) change = true;
      f.mesh.visible = oui;
      if (oui && f.mesh instanceof THREE.InstancedMesh) {
        f.matrices.forEach((m, i) => (f.mesh as THREE.InstancedMesh).setMatrixAt(i, m));
        f.mesh.instanceMatrix.needsUpdate = true;
      }
    });
    this.visibles = v;
    const complet = v.has('etoile');
    this.plein = complet ? 1 : 0;
    this.etoileAllumee = complet ? 1 : 0;
    return change;
  }
  get famillesAffichees(): string[] {
    return [...this.visibles];
  }

  /** Final : les boules de minuit volent depuis la pièce vers les branches (k = 0 → 1 en 8 s). */
  private creerTrainee(nb: number): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nb * TRAINE * 3), 3));
    g.setAttribute('o', new THREE.BufferAttribute(new Float32Array(nb * TRAINE), 1));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uG,
      vertexShader: 'attribute float o; uniform float dpr; varying float v; void main(){ v = o; vec4 q = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * q; gl_PointSize = dpr * ( 60.0 + 90.0 * o ) / -q.z; }',
      fragmentShader: `varying float v; void main(){ float d = max( 0.0, 1.0 - length( gl_PointCoord - 0.5 ) * 2.0 ); gl_FragColor = vec4( vec3( 1.0, 0.62, 0.22 ) * v * ( pow( d, 2.4 ) * 0.9 + smoothstep( 0.72, 0.95, d ) * 1.6 ), 1.0 ); ${FIN} }`,
    }));
    p.frustumCulled = false;
    p.visible = false;
    p.renderOrder = 5;
    this.groupe.add(p);
    return p;
  }
  volFinal(k: number): void {
    const f = this.familles.get('cristal')!;
    const im = f.mesh as THREE.InstancedMesh;
    im.visible = k > 0;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), o = new THREE.Vector3(), m = new THREE.Matrix4();
    this.trainee ??= this.creerTrainee(f.matrices.length);
    const tr = this.trainee.geometry.attributes.position as THREE.BufferAttribute, ec = this.trainee.geometry.attributes.o as THREE.BufferAttribute;
    this.trainee.visible = k > 0 && k < 1;
    /** Vol en spirale, du milieu du salon jusqu'à la branche. */
    const ou = (i: number, l: number) => {
      const e = doux(l), a = i * 2.4, tour = (e - 1) * 0.5;
      const x = THREE.MathUtils.lerp(3.4 + Math.cos(a) * 2.2, p.x, e), z = THREE.MathUtils.lerp(3.4 + Math.sin(a) * 2.2, p.z, e);
      return o.set(x * Math.cos(tour) - z * Math.sin(tour), THREE.MathUtils.lerp(1.2 + (i % 5) * 0.55, p.y, e) + Math.sin(e * Math.PI) * 1.1, x * Math.sin(tour) + z * Math.cos(tour));
    };
    f.matrices.forEach((but, i) => {
      but.decompose(p, q, s);
      const l = borner((k - (i / f.matrices.length) * 0.62) / 0.36, 0, 1);
      for (let n = 0; n < TRAINE; n++) {
        const c = ou(i, Math.max(0, l - n * 0.011));
        tr.setXYZ(i * TRAINE + n, c.x, c.y, c.z);
        ec.setX(i * TRAINE + n, Math.min(1, l * 9) * Math.min(1, (1 - l) * 7) * (1 - n / TRAINE) * (n ? 0.5 : 1.5));
      }
      const taille = l <= 0 ? 0 : s.x * Math.min(1, l * 6);
      m.compose(ou(i, l), q.setFromAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), l * 9), s.setScalar(Math.max(taille, 1e-4)));
      if (l >= 1) m.copy(but);
      im.setMatrixAt(i, m);
    });
    tr.needsUpdate = ec.needsUpdate = true;
    im.instanceMatrix.needsUpdate = true;
  }

  regler(dpr: number): void {
    this.uG.dpr.value = dpr;
  }
  maj(t: number): void {
    const guirlande = this.visibles.has('guirlande') ? 1 : 0;
    const resp = 0.93 + 0.07 * Math.sin(t * 0.9);
    // avant minuit la guirlande reste douce ; l'illumination complète n'existe qu'après
    const f = guirlande * (0.52 + 0.75 * this.plein) * resp * this.variateur;
    this.uG.t.value = t;
    this.uG.force.value = f;
    this.lueur.value.setRGB(2.7, 1.45, 0.55).multiplyScalar(f * 1.15);
    const e = this.etoileAllumee * this.variateur;
    (this.etoile.material as THREE.MeshStandardMaterial).emissiveIntensity = e * 3.2;
    this.halo.visible = e > 0.01;
    (this.halo.material as THREE.ShaderMaterial).uniforms.f.value = e * (0.9 + 0.1 * Math.sin(t * 2));
    canaux.sapin.force = (f + e * 0.75) * 1.0;
    this.lumiere.intensity = 3.6 * f + 5 * e;
  }
}
