import * as THREE from 'three';
/** Rameaux de sapin photographiés (Poly Haven, CC0), pliés en volume et réunis dans un seul maillage. */
const ZONES = [
  { x0: 165, y0: 485, x1: 612, y1: 980, bx: 398 },
  { x0: 616, y0: 10, x1: 998, y1: 446, bx: 824 },
  { x0: 594, y0: 552, x1: 1022, y1: 1012, bx: 797 },
  { x0: 8, y0: 18, x1: 332, y1: 372, bx: 166 },
];
export class Rameaux {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  /**
   * m : place le rameau (tige vers +Y local, plat vers +Z), taille en mètres.
   * dehors : direction qui s'éloigne du tronc, pour un éclairage doux ; ao : 0 sombre → 1 clair.
   */
  ajouter(m: THREE.Matrix4, type: number, taille: number, ao: number, dehors: THREE.Vector3, chute = 0.1): void {
    const z = ZONES[type % ZONES.length];
    const e = taille / (z.y1 - z.y0);
    const base = this.pos.length / 3;
    this.nm.getNormalMatrix(m);
    const cols = [z.x0, z.bx, z.x1];
    for (let j = 0; j <= 2; j++)
      for (let i = 0; i < 3; i++) {
        const px = cols[i], py = z.y1 - ((z.y1 - z.y0) * j) / 2;
        const x = (px - z.bx) * e, y = (z.y1 - py) * e, k = y / taille;
        this.v.set(x, y, Math.abs(x) * 0.42 - k * k * taille * chute).applyMatrix4(m);
        this.pos.push(this.v.x, this.v.y, this.v.z);
        this.n.set(i === 0 ? 0.35 : i === 2 ? -0.35 : 0, 0.1, 1).applyMatrix3(this.nm).normalize().multiplyScalar(0.55).addScaledVector(dehors, 0.75);
        this.n.y += 0.25;
        this.n.normalize();
        this.nor.push(this.n.x, this.n.y, this.n.z);
        this.uv.push(px / 1024, 1 - py / 1024);
        const c = ao * (0.72 + 0.4 * k);
        this.col.push(c, c, c);
      }
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const a = base + j * 3 + i;
        this.idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
      }
  }
  /** lampes : points lumineux qui teintent les aiguilles voisines (attribut lueur). */
  geometrie(lampes: THREE.Vector3[] = [], portee = 0.17): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const n = this.pos.length / 3, l = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const p of lampes) {
        const d = (p.x - this.pos[i * 3]) ** 2 + (p.y - this.pos[i * 3 + 1]) ** 2 + (p.z - this.pos[i * 3 + 2]) ** 2;
        if (d < 0.36) s += 1 / (1 + (d / (portee * portee)) * 4);
      }
      l[i] = Math.min(2.2, Math.max(0, s - 0.12));
    }
    g.setAttribute('lueur', new THREE.BufferAttribute(l, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
/** Aiguilles : découpe nette, pas d'inversion de normale au dos, lueur des ampoules en direct. */
export function matiereRameaux(map: THREE.Texture, lueur: { value: THREE.Color }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, color: '#a9c49a' });
  m.onBeforeCompile = (s) => {
    s.uniforms.lueurC = lueur;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lueur; varying float vLueur;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLueur = lueur;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 lueurC; varying float vLueur;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * lueurC * vLueur;');
  };
  m.customProgramCacheKey = () => 'rameaux';
  return m;
}
