import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TRAIN, volume } from '../noyau/plan';
import { amortir, matierePeinte, place, teinter } from '../noyau/outils';

/** Petit train de Noël : 1 locomotive, 1 tender, 2 wagons ; s'arrête devant le joueur. */
export class Train {
  readonly groupe = new THREE.Group();
  readonly voitures: { mesh: THREE.Mesh; retard: number; long: number }[] = [];
  marche = false;
  vitesse = 0;
  angle = 0.4;
  /** distance parcourue, utilisée par le son */
  parcouru = 0;
  private roues: THREE.InstancedMesh;
  private fumee: THREE.Points;
  private levier: THREE.Mesh;
  private voyant: THREE.MeshStandardMaterial;
  constructor() {
    const mat = matierePeinte();
    const R = TRAIN.r, Y = 0.03;
    // voie : deux rails + traverses instanciées
    const rail = (r: number) => teinter(new THREE.TorusGeometry(r, 0.008, 6, 120).rotateX(Math.PI / 2).translate(0, Y, 0), '#b9bcc2', 1, 0.3);
    const voie = new THREE.Mesh(mergeGeometries([rail(R - 0.055), rail(R + 0.055)])!, mat);
    voie.position.set(TRAIN.x, 0, TRAIN.z);
    this.groupe.add(voie);
    const nT = 84;
    const trav = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.014, 0.045), new THREE.MeshStandardMaterial({ color: '#4a2d1b', roughness: 0.8 }), nT);
    const o = new THREE.Object3D();
    for (let i = 0; i < nT; i++) {
      const a = (i / nT) * Math.PI * 2;
      o.position.set(TRAIN.x + Math.cos(a) * R, 0.012, TRAIN.z + Math.sin(a) * R);
      o.rotation.y = -a;
      o.updateMatrix();
      trav.setMatrixAt(i, o.matrix);
    }
    this.groupe.add(trav);

    // pièces (axe de marche = +Z local)
    const rouge = '#9c1c22', vert = '#1d5138', or = '#d6a243', sombre = '#17181c', creme = '#efe0c0';
    const c = (g: THREE.BufferGeometry, col: string, m = 0.1, r = 0.35) => teinter(g, col, m, r);
    const bx = (x: number, y: number, z: number, px: number, py: number, pz: number, col: string, m?: number, r?: number) => c(place(new THREE.BoxGeometry(x, y, z), px, py, pz), col, m, r);
    const cy = (r0: number, r1: number, h: number, px: number, py: number, pz: number, col: string, couche = false, m?: number, r?: number) =>
      c(place(new THREE.CylinderGeometry(r0, r1, h, 16), px, py, pz, couche ? Math.PI / 2 : 0), col, m, r);
    const loco = mergeGeometries([
      bx(0.12, 0.02, 0.36, 0, 0.07, 0, sombre), cy(0.052, 0.052, 0.21, 0, 0.133, 0.055, rouge, true), cy(0.054, 0.054, 0.014, 0, 0.133, 0.155, or, true, 1, 0.25),
      cy(0.054, 0.054, 0.012, 0, 0.133, 0.0, or, true, 1, 0.25), cy(0.044, 0.05, 0.03, 0, 0.133, 0.175, sombre, true), cy(0.024, 0.015, 0.07, 0, 0.215, 0.125, sombre), cy(0.03, 0.024, 0.015, 0, 0.255, 0.125, or, false, 1, 0.25),
      c(place(new THREE.SphereGeometry(0.02, 12, 8), 0, 0.188, 0.05), or, 1, 0.25),
      bx(0.115, 0.1, 0.1, 0, 0.13, -0.1, rouge), bx(0.135, 0.012, 0.13, 0, 0.225, -0.1, sombre), bx(0.1, 0.04, 0.004, 0, 0.196, -0.05, sombre),
      ...[-0.05, 0.05].flatMap((x) => [bx(0.01, 0.045, 0.01, x, 0.2, -0.055, rouge), bx(0.01, 0.045, 0.01, x, 0.2, -0.145, rouge), bx(0.006, 0.012, 0.17, x * 1.36, 0.045, 0.02, or, 1, 0.3)]),
      cy(0.014, 0.014, 0.02, 0, 0.165, 0.195, '#fff2c0', true), bx(0.13, 0.025, 0.02, 0, 0.055, 0.19, rouge),
    ])!;
    const tender = mergeGeometries([bx(0.115, 0.07, 0.17, 0, 0.11, 0, vert), bx(0.12, 0.012, 0.175, 0, 0.147, 0, or, 1, 0.3), bx(0.095, 0.03, 0.15, 0, 0.16, 0, '#0c0c0e', 0, 0.95), bx(0.11, 0.02, 0.18, 0, 0.065, 0, sombre)])!;
    const wagon = (col: string, toit: string) => mergeGeometries([
      bx(0.115, 0.02, 0.27, 0, 0.065, 0, sombre), bx(0.115, 0.05, 0.27, 0, 0.1, 0, col), bx(0.105, 0.045, 0.26, 0, 0.147, 0, creme, 0, 0.5), bx(0.118, 0.012, 0.275, 0, 0.127, 0, or, 1, 0.3),
      ...[-0.1, -0.034, 0.034, 0.1].flatMap((z) => [bx(0.108, 0.03, 0.04, 0, 0.149, z, '#ffd98a', 0, 0.3)]),
      c(place(new THREE.CylinderGeometry(0.062, 0.062, 0.285, 14, 1, false, 0, Math.PI).scale(1, 1, 0.55), 0, 0.168, 0, Math.PI / 2, Math.PI / 2, Math.PI / 2, ), toit, 0.1, 0.4),
    ])!;
    const listes: [THREE.BufferGeometry, number, number][] = [[loco, 0, 0.4], [tender, 0.31, 0.2], [wagon(rouge, vert), 0.58, 0.3], [wagon(vert, rouge), 0.9, 0.3]];
    for (const [g, retard, long] of listes) {
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      this.voitures.push({ mesh, retard, long });
      this.groupe.add(mesh);
    }
    const roue = mergeGeometries([c(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 14).rotateZ(Math.PI / 2), sombre, 0.4, 0.4), c(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 6).rotateZ(Math.PI / 2), or, 1, 0.3)])!;
    this.roues = new THREE.InstancedMesh(roue, mat, 4 * 4);
    this.roues.frustumCulled = false;
    this.groupe.add(this.roues);

    // fumée
    const n = 14, al = new Float32Array(n), pf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) al[i] = i / n;
    const gf = new THREE.BufferGeometry();
    gf.setAttribute('position', new THREE.BufferAttribute(pf, 3));
    gf.setAttribute('a', new THREE.BufferAttribute(al, 1));
    this.fumee = new THREE.Points(gf, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, v: { value: 0 }, src: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3() } },
      vertexShader: `attribute float a; uniform float t, v; uniform vec3 src, dir; varying float o; void main(){ float k = fract( t * 0.7 + a ); vec3 p = src - dir * k * 0.45 * v; p.y += k * 0.3; p.x += sin( a * 40.0 + k * 4.0 ) * 0.03 * k;
        o = ( 1.0 - k ) * smoothstep( 0.0, 0.1, k ) * v * 0.3; vec4 q = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * q; gl_PointSize = ( 25.0 + 130.0 * k ) / -q.z; }`,
      fragmentShader: 'varying float o; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 0.5, 0.45, 0.42 ), o * smoothstep( 0.5, 0.0, d ) ); }',
    }));
    this.fumee.frustumCulled = false;
    this.groupe.add(this.fumee);

    // poste de commande : petite borne avec levier et voyant
    const v = volume('commande-train');
    const borne = new THREE.Mesh(mergeGeometries([
      bx(0.24, 0.04, 0.24, 0, 0.02, 0, sombre), cy(0.035, 0.05, 0.78, 0, 0.42, 0, vert), cy(0.05, 0.05, 0.02, 0, 0.8, 0, or, false, 1, 0.3),
      place(bx(0.2, 0.05, 0.16, 0, 0, 0, rouge), 0, 0.85, 0, 0.3), place(bx(0.21, 0.012, 0.17, 0, 0.025, 0, or, 1, 0.3), 0, 0.85, 0, 0.3),
    ])!, mat);
    borne.position.set(v.x, 0, v.z);
    borne.rotation.y = 0.75;
    this.levier = new THREE.Mesh(mergeGeometries([cy(0.007, 0.007, 0.11, 0, 0.055, 0, '#c9ccd2', false, 1, 0.25), c(place(new THREE.SphereGeometry(0.02, 12, 10), 0, 0.12, 0), '#111', 0.1, 0.2)])!, mat);
    this.levier.position.set(-0.03, 0.87, 0);
    this.voyant = new THREE.MeshStandardMaterial({ color: '#200', emissive: '#ff2a12', emissiveIntensity: 1.4 });
    const vo = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), this.voyant);
    vo.position.set(0.055, 0.89, 0.02);
    borne.add(this.levier, vo);
    this.groupe.add(borne);
    this.maj(0, 0, 99, 99);
  }
  basculer(): void {
    this.marche = !this.marche;
    this.voyant.emissive.set(this.marche ? '#23ff5a' : '#ff2a12');
  }
  private pose(a: number, cible: THREE.Object3D) {
    cible.position.set(TRAIN.x + Math.cos(a) * TRAIN.r, 0.01, TRAIN.z + Math.sin(a) * TRAIN.r);
    cible.rotation.set(0, -a, 0);
  }
  /** jx, jz : position du joueur, pour freiner devant lui. */
  maj(t: number, dt: number, jx: number, jz: number): void {
    const dj = Math.hypot(jx - TRAIN.x, jz - TRAIN.z);
    let libre = true;
    if (Math.abs(dj - TRAIN.r) < 0.45) {
      const devant = THREE.MathUtils.euclideanModulo(Math.atan2(jz - TRAIN.z, jx - TRAIN.x) - this.angle, Math.PI * 2) * TRAIN.r;
      if (devant < 1.15) libre = false;
    }
    this.vitesse = amortir(this.vitesse, this.marche && libre ? 0.62 : 0, libre ? 1.3 : 9, dt);
    if (this.vitesse < 0.004) this.vitesse = 0;
    this.angle += (this.vitesse * dt) / TRAIN.r;
    this.parcouru += this.vitesse * dt;
    const o = new THREE.Object3D(), m = new THREE.Matrix4();
    this.voitures.forEach((v, i) => {
      this.pose(this.angle - v.retard / TRAIN.r, v.mesh);
      v.mesh.updateMatrix();
      const e = [0.11, 0.055, 0.085, 0.085][i];
      [[-0.05, e], [0.05, e], [-0.05, -e], [0.05, -e]].forEach(([x, z], k) => {
        o.position.set(x, 0.05, z);
        o.rotation.set(this.parcouru / 0.03, 0, 0);
        o.updateMatrix();
        this.roues.setMatrixAt(i * 4 + k, m.multiplyMatrices(v.mesh.matrix, o.matrix));
      });
    });
    this.roues.instanceMatrix.needsUpdate = true;
    const l = this.voitures[0].mesh;
    const u = (this.fumee.material as THREE.ShaderMaterial).uniforms;
    u.t.value = t;
    u.v.value = this.vitesse / 0.62;
    u.src.value.set(0, 0.27, 0.125).applyMatrix4(l.matrix);
    u.dir.value.set(0, 0, 1).applyQuaternion(l.quaternion);
    this.levier.rotation.x = amortir(this.levier.rotation.x, this.marche ? 0.55 : -0.4, 8, dt || 1);
  }
}
