// Recale les animations CC0 de Quaternius (Universal Animation Library 1 et 2) sur le squelette des avatars.
import * as THREE from 'three';

const DOIGTS = { Thumb: 'thumb', Index: 'index', Middle: 'middle', Ring: 'ring', Pinky: 'pinky' };
/** nom de nos os → os de la bibliothèque */
export const OS = { Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head' };
for (const [c, s] of [['Left', 'l'], ['Right', 'r']]) {
  Object.assign(OS, { [c + 'Shoulder']: 'clavicle_' + s, [c + 'Arm']: 'upperarm_' + s, [c + 'ForeArm']: 'lowerarm_' + s, [c + 'Hand']: 'hand_' + s, [c + 'UpLeg']: 'thigh_' + s, [c + 'Leg']: 'calf_' + s, [c + 'Foot']: 'foot_' + s, [c + 'ToeBase']: 'ball_' + s });
  for (const [d, n] of Object.entries(DOIGTS)) for (let i = 1; i <= 3; i++) OS[`${c}Hand${d}${i}`] = `${n}_0${i}_${s}`;
}
/** Direction de l'os dans la pose de repos : [os, os suivant]. Les autres gardent leur orientation. */
const VISE = {};
for (const c of ['Left', 'Right']) {
  Object.assign(VISE, { [c + 'Arm']: c + 'ForeArm', [c + 'ForeArm']: c + 'Hand', [c + 'UpLeg']: c + 'Leg', [c + 'Leg']: c + 'Foot' });
  for (const d of Object.keys(DOIGTS)) for (const i of [1, 2]) VISE[`${c}Hand${d}${i}`] = `${c}Hand${d}${i + 1}`;
}

/** Lit un GLB d'animations : squelette au repos + fonction qui pose le squelette à l'instant t. */
export function bibliotheque(doc) {
  const noeuds = new Map(), racine = new THREE.Object3D();
  const suivre = (n, p) => {
    const o = new THREE.Object3D();
    o.name = n.getName();
    o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale());
    p.add(o); noeuds.set(n, o);
    n.listChildren().forEach((c) => suivre(c, o));
  };
  doc.getRoot().listScenes()[0].listChildren().forEach((n) => suivre(n, racine));
  const par = new Map([...noeuds.values()].map((o) => [o.name, o]));
  // pose de repos du maillage : matrices de liaison
  const peau = doc.getRoot().listSkins()[0], inv = peau.getInverseBindMatrices(), repos = new Map(), m = [];
  peau.listJoints().forEach((j, i) => repos.set(j.getName(), new THREE.Matrix4().fromArray(inv.getElement(i, m)).invert()));
  const clips = new Map();
  for (const a of doc.getRoot().listAnimations()) {
    const pistes = a.listChannels().map((c) => ({ o: noeuds.get(c.getTargetNode()), p: c.getTargetPath(), t: c.getSampler().getInput().getArray(), v: c.getSampler().getOutput(), pas: c.getSampler().getInterpolation() === 'STEP' })).filter((q) => q.o);
    clips.set(a.getName(), { duree: Math.max(...pistes.map((q) => q.t[q.t.length - 1])), pistes });
  }
  const A = [], B = [], qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const poser = (nom, t) => {
    const c = clips.get(nom);
    if (!c) throw new Error('Animation absente : ' + nom);
    for (const q of c.pistes) {
      let i = 0;
      while (i < q.t.length - 1 && q.t[i + 1] <= t) i++;
      const j = Math.min(q.t.length - 1, i + 1), k = j === i || q.pas ? 0 : Math.min(1, Math.max(0, (t - q.t[i]) / (q.t[j] - q.t[i])));
      q.v.getElement(i, A); q.v.getElement(j, B);
      if (q.p === 'rotation') q.o.quaternion.copy(qa.fromArray(A).slerp(qb.fromArray(B), k)).normalize();
      else q.o[q.p === 'translation' ? 'position' : 'scale'].set(...A.map((x, n) => x + (B[n] - x) * k));
    }
    racine.updateMatrixWorld(true);
  };
  return { clips, poser, par, repos };
}

/**
 * squelette : [{ nom, parent, tete:[x,y,z] }] en pose de repos, orientations neutres.
 * recette : { nom, source: 'UAL1'|'UAL2', clip, de, a, inverse, serre: [jambes, bras] en radians, mains: relevé des mains assis, souple: ouverture des doigts 0-1 }
 */
export function recaler(squelette, libs, recette, ips = 30) {
  const lib = libs[recette.source], tete = new Map(squelette.map((b) => [b.nom, new THREE.Vector3(...b.tete)]));
  const reposS = (n) => lib.repos.get(OS[n]);
  const posS = (n) => new THREE.Vector3().setFromMatrixPosition(reposS(n));
  const aligne = new Map();
  for (const b of squelette) {
    const q = new THREE.Quaternion(), s = VISE[b.nom];
    if (s) q.setFromUnitVectors(tete.get(s).clone().sub(tete.get(b.nom)).normalize(), posS(s).sub(posS(b.nom)).normalize());
    aligne.set(b.nom, q);
  }
  // main : base complète (direction des doigts + travers de la paume) ; dernières phalanges comme les précédentes
  for (const c of ['Left', 'Right']) {
    const base = (p) => {
      const x = p(c + 'HandMiddle1').sub(p(c + 'Hand')).normalize(), t = p(c + 'HandIndex1').sub(p(c + 'HandPinky1')), z = x.clone().cross(t).normalize();
      return new THREE.Matrix4().makeBasis(x, z.clone().cross(x).normalize(), z);
    };
    const q = new THREE.Quaternion().setFromRotationMatrix(base(posS).multiply(base((n) => tete.get(n).clone()).transpose()));
    aligne.set(c + 'Hand', q);
    for (const d of Object.keys(DOIGTS)) aligne.set(`${c}Hand${d}3`, aligne.get(`${c}Hand${d}2`).clone());
  }
  const inv = new Map(squelette.map((b) => [b.nom, new THREE.Quaternion().setFromRotationMatrix(reposS(b.nom)).invert()]));
  const k = tete.get('LeftUpLeg').y / posS('LeftUpLeg').y, hanche0 = posS('Hips');
  const { duree } = lib.clips.get(recette.clip), de = recette.de ?? 0, a = Math.min(recette.a ?? duree, duree), n = Math.max(1, Math.round((a - de) * ips));
  const temps = [], rot = squelette.map(() => []), hanches = [];
  for (let i = 0; i <= n; i++) {
    lib.poser(recette.clip, recette.inverse ? a - (i / n) * (a - de) : de + (i / n) * (a - de));
    temps.push(i / ips);
    const monde = new Map();
    // posture plus naturelle que l'attitude « jeu vidéo » : jambes et bras rapprochés quand on est debout
    const debout = recette.serre ? THREE.MathUtils.smoothstep(lib.par.get('pelvis').getWorldPosition(new THREE.Vector3()).y, 0.6, 0.87) : 0;
    squelette.forEach((b, j) => {
      const q = lib.par.get(OS[b.nom]).getWorldQuaternion(new THREE.Quaternion()).multiply(inv.get(b.nom)).multiply(aligne.get(b.nom));
      const cote = b.nom.startsWith('Left') ? 1 : -1, angle = /(UpLeg|Leg)$/.test(b.nom) ? recette.serre?.[0] : /(Left|Right)(Arm|ForeArm|Hand)/.test(b.nom) ? recette.serre?.[1] : 0;
      if (angle && debout) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -cote * angle * debout));
      // assis : les mains reposent sur les cuisses au lieu de s'y enfoncer
      if (recette.mains && /(Left|Right)(Arm|ForeArm|Hand)/.test(b.nom)) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -recette.mains * (1 - debout)));
      monde.set(b.nom, q);
      const l = b.parent < 0 ? q.clone() : monde.get(squelette[b.parent].nom).clone().invert().multiply(q);
      // mains détendues : les doigts se referment moins
      if (recette.souple && /Hand(Thumb|Index|Middle|Ring|Pinky)/.test(b.nom)) l.slerp(new THREE.Quaternion(), recette.souple);
      const p = rot[j].at(-1);
      if (p && p.dot(l) < 0) l.set(-l.x, -l.y, -l.z, -l.w);
      rot[j].push(l);
    });
    const h = lib.par.get('pelvis').getWorldPosition(new THREE.Vector3()).sub(hanche0).multiplyScalar(k).add(new THREE.Vector3(...squelette[0].tete));
    hanches.push(h);
  }
  return { nom: recette.nom, temps, rot, hanches };
}
/** Positions des os (mondes) pour une image : sert à recaler les pieds au sol. */
export function osMonde(squelette, clip, i) {
  const q = [], p = [];
  squelette.forEach((b, j) => {
    if (b.parent < 0) { q[j] = clip.rot[j][i].clone(); p[j] = clip.hanches[i].clone(); return; }
    q[j] = q[b.parent].clone().multiply(clip.rot[j][i]);
    p[j] = new THREE.Vector3(...b.tete).sub(new THREE.Vector3(...squelette[b.parent].tete)).applyQuaternion(q[b.parent]).add(p[b.parent]);
  });
  return { q, p };
}
