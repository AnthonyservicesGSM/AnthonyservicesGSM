// CUISSON DE LA LUMIÈRE : calcule une fois pour toutes les ombres douces et les rebonds de lumière.
// Usage : npm run assets:lumiere   (environ 10 minutes) — résultat : public/assets/lumiere/*.webp
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { mkdir } from 'node:fs/promises';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const A = 1024;
const RAPIDE = process.argv.includes('--rapide');
const NG = RAPIDE ? 24 : 110; // rayons de rebond par point
const S = RAPIDE ? 0.4 : 1;
const ALBEDO = { parquet: 0.3, mur: 0.62, bois: 0.22, brique: 0.24, carrelage: 0.6, cuisine: 0.1, pierre: 0.6 };
const rayonA = (y) => 1.16 * Math.pow(Math.min(1, Math.max(0, (4.2 - y) / (4.2 - 0.62))), 0.88);

if (isMainThread) await principal();
else ouvrier(workerData);

async function principal() {
  const { createServer } = await import('vite');
  const sharp = (await import('sharp')).default;
  const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  const { construireRects } = await v.ssrLoadModule('/src/monde/architecture.ts');
  const { POSES } = await v.ssrLoadModule('/src/monde/poses.ts');
  const R = construireRects().map((r) => ({ o: r.o.toArray(), u: r.u.toArray(), v: r.v.toArray(), m: r.m, px: r.px, py: r.py, pw: r.pw, ph: r.ph }));
  await v.close();
  const tris = [];
  for (const r of R) {
    const [o, u, w] = [r.o, r.u, r.v];
    const P = (a, b) => o.map((q, i) => q + u[i] * a + w[i] * b);
    tris.push(...P(0, 0), ...P(1, 0), ...P(1, 1), ...P(0, 0), ...P(1, 1), ...P(0, 1));
  }
  await meubles(POSES, tris);
  const pos = new Float32Array(new SharedArrayBuffer(tris.length * 4));
  pos.set(tris);
  console.log(`${R.length} surfaces, ${tris.length / 9} triangles, ${R.reduce((s, r) => s + r.pw * r.ph, 0)} points à éclairer`);
  const nouveau = () => new Float32Array(new SharedArrayBuffer(A * A * 4 * 4));
  const direct = nouveau(), rebond = nouveau(), total = nouveau();
  const W = Array.from({ length: Math.max(1, cpus().length) }, (_, i) => new Worker(new URL(import.meta.url), { workerData: { R, pos, direct, rebond, total, i, n: cpus().length }, argv: process.argv.slice(2) }));
  const phase = (nom) => {
    const t = Date.now();
    return Promise.all(W.map((w) => new Promise((ok, ko) => {
      w.once('message', ok);
      w.once('error', ko);
      w.postMessage(nom);
    }))).then(() => console.log(`${nom} : ${((Date.now() - t) / 1000).toFixed(0)} s`));
  };
  await phase('direct');
  filtrer(R, direct, 1);
  total.set(direct);
  for (const tour of [1, 2]) {
    await phase('rebond');
    filtrer(R, rebond, 3);
    for (let i = 0; i < total.length; i++) total[i] = direct[i] + rebond[i];
    void tour;
  }
  await Promise.all(W.map((w) => w.terminate()));
  // écriture : racine carrée pour garder de la finesse dans les ombres
  const ECH = [6, 6, 2, 3];
  await mkdir('public/assets/lumiere', { recursive: true });
  for (const [k, nom] of ['maison', 'feu', 'ciel', 'sapin'].entries()) {
    const b = Buffer.alloc(A * A);
    let somme = 0, nb = 0, sature = 0;
    for (const r of R) for (let y = -1; y <= r.ph; y++) for (let x = -1; x <= r.pw; x++) {
      const X = Math.min(r.pw - 1, Math.max(0, x)), Y = Math.min(r.ph - 1, Math.max(0, y));
      const e = total[((r.py + Y) * A + r.px + X) * 4 + k];
      somme += e;
      nb++;
      if (e > ECH[k]) sature++;
      b[(r.py + y) * A + r.px + x] = Math.round(255 * Math.sqrt(Math.min(1, e / ECH[k])));
    }
    console.log(`${nom} : moyenne ${(somme / nb).toFixed(3)}, saturé ${((100 * sature) / nb).toFixed(2)} %`);
    await sharp(b, { raw: { width: A, height: A, channels: 1 } }).webp({ quality: 92, smartSubsample: false, effort: 6 }).toFile(`public/assets/lumiere/${nom}.webp`);
  }
}

/** Les meubles projettent de vraies ombres et bloquent les rebonds. */
async function meubles(POSES, tris) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { MeshoptDecoder } = await import('meshoptimizer');
  await MeshoptDecoder.ready;
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/assets/decor.glb');
  const modeles = new Map(doc.getRoot().getDefaultScene().listChildren().map((n) => [n.getName().replace(/^modele:?/, ''), n]));
  const ajouter = (g, m) => {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(m ?? new THREE.Matrix4()).attributes.position.array;
    for (const x of q) tris.push(x);
  };
  for (const p of POSES) {
    if (/Chandelier|ceiling_lamp/.test(p.m)) continue; // sources de lumière
    const pts = [];
    const v = new THREE.Vector3(), m = new THREE.Matrix4();
    modeles.get(p.m).traverse((n) => {
      const me = n.getMesh();
      if (!me) return;
      m.fromArray(n.getWorldMatrix());
      for (const pr of me.listPrimitives()) {
        const a = pr.getAttribute('POSITION'), ix = pr.getIndices(), e = [];
        const nb = ix ? ix.getCount() : a.getCount();
        for (let i = 0; i < nb; i++) {
          a.getElement(ix ? ix.getScalar(i) : i, e);
          v.fromArray(e).applyMatrix4(m);
          pts.push(v.x, v.y, v.z);
        }
      }
    });
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.computeBoundingBox();
    const b = g.boundingBox, t = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    g.translate(-c.x, -b.min.y, p.mural ? -b.min.z : -c.z);
    const e = p.t ? new THREE.Vector3(p.t[0] / t.x, p.t[1] / t.y, p.t[2] / t.z) : new THREE.Vector3().setScalar(p.e ?? 1);
    ajouter(g, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y ?? 0, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ((p.r ?? 0) * Math.PI) / 180), e));
  }
  // cœur du sapin, pot, rideaux, médaillon du compte à rebours
  const prof = [];
  for (let i = 0; i <= 12; i++) {
    const y = 0.68 + (3.3 * i) / 12;
    prof.push(new THREE.Vector2(rayonA(y) * 0.6, y));
  }
  ajouter(new THREE.LatheGeometry([new THREE.Vector2(0, 0.68), ...prof], 24), new THREE.Matrix4().makeTranslation(-3.5, 0, -2.5));
  for (const s of [-1, 1]) ajouter(new THREE.BoxGeometry(0.85, 4.4, 0.08), new THREE.Matrix4().makeTranslation(s * 4.62, 2.25, -4.83));
  ajouter(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 40).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(-5.665, 2.7, 1));
}

/** Lissage à l'intérieur de chaque surface, sans mélanger les voisines. */
function filtrer(R, T, rayon) {
  const tmp = new Float32Array(A * A * 4);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (const r of R) for (let y = 0; y < r.ph; y++) for (let x = 0; x < r.pw; x++) {
      let s = [0, 0, 0, 0], p = 0;
      for (let k = -rayon; k <= rayon; k++) {
        const X = x + dx * k, Y = y + dy * k;
        if (X < 0 || Y < 0 || X >= r.pw || Y >= r.ph) continue;
        const w = Math.exp(-(k * k) / (rayon * rayon * 0.6)), i = ((r.py + Y) * A + r.px + X) * 4;
        for (let c = 0; c < 4; c++) s[c] += T[i + c] * w;
        p += w;
      }
      for (let c = 0; c < 4; c++) tmp[((r.py + y) * A + r.px + x) * 4 + c] = s[c] / p;
    }
    for (const r of R) for (let y = 0; y < r.ph; y++) T.set(tmp.subarray(((r.py + y) * A + r.px) * 4, ((r.py + y) * A + r.px + r.pw) * 4), ((r.py + y) * A + r.px) * 4);
  }
}

function ouvrier({ R, pos, direct, rebond, total, i: moi, n: nb }) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  const bvh = new MeshBVH(g, { indirect: true, maxLeafSize: 6 });
  let a = 1234 + moi * 777;
  const alea = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const F = R.map((r) => {
    const u = new THREE.Vector3(...r.u), v = new THREE.Vector3(...r.v);
    return { ...r, o: new THREE.Vector3(...r.o), u, v, u2: u.lengthSq(), v2: v.lengthSq(), n: new THREE.Vector3().crossVectors(u, v).normalize(), al: ALBEDO[r.m] };
  });
  const ray = new THREE.Ray(), p = new THREE.Vector3(), l = new THREE.Vector3(), d = new THREE.Vector3();
  /** part de lumière qui traverse le feuillage */
  const feuillage = (de, vers) => {
    let k = 1;
    for (let i = 1; i < 14; i++) {
      const t = i / 14, y = de.y + (vers.y - de.y) * t;
      if (y < 0.6 || y > 4.2) continue;
      const x = de.x + (vers.x - de.x) * t + 3.5, z = de.z + (vers.z - de.z) * t + 2.5;
      if (x * x + z * z < rayonA(y) ** 2) k *= 0.72;
    }
    return k;
  };
  const vu = (cible, ep = 0.004) => {
    d.subVectors(cible, p);
    const dist = d.length();
    ray.origin.copy(p);
    ray.direction.copy(d.divideScalar(dist));
    return !bvh.raycastFirst(ray, THREE.DoubleSide, 0, dist - ep);
  };
  /** Sources : [canal, nombre de tirs, tirage d'un point, puissance, normale éventuelle, à travers le sapin] */
  const sources = [
    [0, 14, (k, n) => { const q = ((k + alea()) / n) * Math.PI * 2; return l.set(Math.cos(q) * 0.44, 4.5 + alea() * 0.2, 0.6 + Math.sin(q) * 0.44); }, 24, null, true, (o) => o.x < 6.2 || o.z > -1],
    [0, 4, () => l.set(7.95 + (alea() - 0.5) * 0.24, 1.86 + alea() * 0.1, 2.4 + (alea() - 0.5) * 0.24), 5.5, null, false, (o) => o.x > 5],
    [1, 14, (k, n) => l.set(-5.62 + alea() * 0.14, 0.2 + alea() * 0.32, 0.62 + 0.76 * ((k + alea()) / n)), 7.5, null, true, () => true],
    [2, 18, (k) => l.set(-4 + 8 * (((k % 6) + alea()) / 6), 4.3 * ((Math.floor(k / 6) + alea()) / 3), -5.13), 26, new THREE.Vector3(0, 0, 1), true, () => true],
    [3, 16, (k, n) => { const y = 0.75 + 3.2 * (1 - Math.sqrt(1 - ((k + alea()) / n) * 0.97)), q = alea() * Math.PI * 2, r = rayonA(y) * 0.98; return l.set(-3.5 + Math.cos(q) * r, y, -2.5 + Math.sin(q) * r); }, 11, null, false, () => true],
  ];
  const chaque = (faire) => {
    for (const f of F) for (let y = 0; y < f.ph; y++) {
      if ((y + f.py) % nb !== moi) continue;
      for (let x = 0; x < f.pw; x++) faire(f, x, y, ((f.py + y) * A + f.px + x) * 4);
    }
  };
  const point = (f, x, y, jit) => {
    const m = 0.45;
    const s = Math.min(1 - m / f.pw, Math.max(m / f.pw, (x + (jit ? alea() - 0.5 : 0)) / Math.max(1, f.pw - 1)));
    const t = Math.min(1 - m / f.ph, Math.max(m / f.ph, (y + (jit ? alea() - 0.5 : 0)) / Math.max(1, f.ph - 1)));
    p.copy(f.o).addScaledVector(f.u, s).addScaledVector(f.v, t).addScaledVector(f.n, 0.004);
  };
  const phases = {
    direct() {
      chaque((f, x, y, i) => {
        for (const [c, n0, tirer, force, nl, sap, utile] of sources) {
          point(f, x, y, false);
          if (!utile(p)) continue;
          const n = Math.max(2, Math.round(n0 * S));
          let e = 0;
          for (let k = 0; k < n; k++) {
            point(f, x, y, true);
            tirer(k, n);
            const dx = l.x - p.x, dy = l.y - p.y, dz = l.z - p.z, d2 = dx * dx + dy * dy + dz * dz, dd = Math.sqrt(d2);
            const cos = (dx * f.n.x + dy * f.n.y + dz * f.n.z) / dd;
            if (cos <= 0) continue;
            let w = (cos * force) / Math.max(d2, 0.02);
            if (nl) {
              const cl = -(dx * nl.x + dy * nl.y + dz * nl.z) / dd;
              if (cl <= 0) continue;
              w *= cl / Math.PI;
            }
            if (!vu(l)) continue;
            if (sap) w *= feuillage(p, l);
            e += w;
          }
          direct[i + c] += e / n;
        }
      });
    },
    rebond() {
      const ng = NG, t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), h = new THREE.Vector3(), nParquet = F[0];
      const cote = Math.ceil(Math.sqrt(ng)), nTot = cote * cote;
      chaque((f, x, y, i) => {
        const s = [0, 0, 0, 0];
        t1.copy(f.u).normalize();
        t2.crossVectors(f.n, t1);
        const rot = alea();
        for (let k = 0; k < nTot; k++) {
          point(f, x, y, true);
          const r2 = ((k % cote) + alea()) / cote, q = ((Math.floor(k / cote) + alea()) / cote + rot) * Math.PI * 2, r = Math.sqrt(r2);
          d.copy(f.n).multiplyScalar(Math.sqrt(1 - r2)).addScaledVector(t1, r * Math.cos(q)).addScaledVector(t2, r * Math.sin(q));
          ray.origin.copy(p);
          ray.direction.copy(d);
          const t = bvh.raycastFirst(ray, THREE.DoubleSide);
          if (!t) continue;
          let F2 = F[t.faceIndex >> 1], al = F2?.al;
          h.copy(t.point);
          if (!F2) {
            // meuble : reçoit à peu près la lumière du sol voisin
            F2 = nParquet;
            al = 0.2;
            h.y = 0;
          } else if (F2.n.dot(d) >= 0) continue;
          h.sub(F2.o);
          const X = Math.round(Math.min(1, Math.max(0, h.dot(F2.u) / F2.u2)) * (F2.pw - 1)), Y = Math.round(Math.min(1, Math.max(0, h.dot(F2.v) / F2.v2)) * (F2.ph - 1));
          const j = ((F2.py + Y) * A + F2.px + X) * 4;
          for (let c = 0; c < 4; c++) s[c] += total[j + c] * al;
        }
        for (let c = 0; c < 4; c++) rebond[i + c] = s[c] / nTot;
      });
    },
  };
  parentPort.on('message', (nom) => {
    phases[nom]();
    parentPort.postMessage('fait');
  });
}
