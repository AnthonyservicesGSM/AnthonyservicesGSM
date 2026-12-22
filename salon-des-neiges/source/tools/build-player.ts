/**
 * Fabrique media/player.glb : corps et animations CC0 (Mesh2Motion / Quaternius)
 * habillés pour ce projet (pull jacquard, pantalon, bottes, bonnet, écharpe).
 */
import { writeFileSync } from 'node:fs';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

const DIR = `${process.env.SALON_SOURCES ?? '/tmp/salon-sources'}/mesh2motion-app/static/assets/human/`;
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const src = await io.read(`${DIR}variations/base.glb`);
const skin0 = src.getRoot().listSkins()[0];
const names = skin0.listJoints().map((j) => j.getName());
const prim = src.getRoot().listMeshes()[0].listPrimitives()[0];
const get = (s: string) => prim.getAttribute(s)!;
const nV = get('POSITION').getCount();
const P: THREE.Vector3[] = [], N: THREE.Vector3[] = [], J: number[][] = [], W: number[][] = [];
for (let i = 0; i < nV; i++) {
  P.push(new THREE.Vector3().fromArray(get('POSITION').getElement(i, [])));
  N.push(new THREE.Vector3().fromArray(get('NORMAL').getElement(i, [])));
  J.push(get('JOINTS_0').getElement(i, []));
  W.push(get('WEIGHTS_0').getElement(i, []));
}
let idx = Uint32Array.from(prim.getIndices()!.getArray()!);
{
  const flat = new Float32Array(P.flatMap((p) => [p.x, p.y, p.z]));
  const [r] = MeshoptSimplifier.simplify(idx, flat, 3, Math.floor(idx.length / 3 / 1.7) * 3, 0.01);
  idx = r as Uint32Array<ArrayBuffer>;
}
const main = (i: number) => { let b = 0; for (let k = 1; k < 4; k++) if (W[i][k] > W[i][b]) b = k; return names[J[i][b]]; };

/* ------------------------------------------------ morceaux de vêtements */
type Buf = { p: number[]; n: number[]; uv: number[]; c: number[]; j: number[]; w: number[]; i: number[] };
const mk = (): Buf => ({ p: [], n: [], uv: [], c: [], j: [], w: [], i: [] });
const plain = mk(), knit = mk();
const col = (h: number) => new THREE.Color(h);
const SKIN = col(0x8b5a3c), HAIR = col(0x17100c), DENIM = col(0x27344a), BOOT = col(0x5a3520), SOLE = col(0x1d1512), RED = col(0x8f2027), CREAM = col(0xe6dac2), GREEN = col(0x2f5542);

const isArm = (n: string) => /upperarm|lowerarm/.test(n);
const isHand = (n: string) => /hand|index|middle|ring|pinky|thumb/.test(n);
const inTorso = (n: string) => /spine|clavicle|upperarm|lowerarm|pelvis|neck|thigh/.test(n);
type Region = { test: (c: THREE.Vector3, n: string, tri: THREE.Vector3[]) => boolean; grow: (p: THREE.Vector3, n: string) => number; out: Buf; color: (p: THREE.Vector3, n: string) => THREE.Color };
// le bas du pull et les poignets sont coupés net
const HEM = 0.915, WRIST = 0.69;
const regions: Region[] = [
  // tête, cou, mains
  { out: plain, grow: () => 0, test: (c, n) => /head|neck/.test(n) || (/spine_03|clavicle/.test(n) && c.y > 1.5 && Math.abs(c.x) < 0.12) || isHand(n) || (/lowerarm/.test(n) && Math.abs(c.x) > 0.66),
    color: (p, n) => (/head|neck/.test(n) && p.y > 1.575 && p.z < 0.035 - (p.y - 1.68) * 0.25 ? HAIR : SKIN) },
  // pantalon
  { out: plain, test: (c, n) => /thigh|calf/.test(n) && c.y > 0.17 || (/pelvis|spine_01/.test(n) && c.y < 1.04),
    grow: (p) => 0.012 + (p.y < 0.5 ? (0.5 - p.y) * 0.035 : 0), color: () => DENIM },
  // bottes
  { out: plain, test: (c, n) => /foot|ball/.test(n) || (/calf/.test(n) && c.y < 0.27), grow: (p) => (p.y > 0.2 ? 0.03 : 0.014), color: (p) => (p.y < 0.028 ? SOLE : BOOT) },
  // pull
  { out: knit, test: (c, n, tri) => inTorso(n) && ((isArm(n) && Math.min(...tri.map((p) => Math.abs(p.x))) < WRIST) || (!isArm(n) && Math.max(...tri.map((p) => p.y)) > HEM && c.y < 1.545)),
    grow: (p, n) => (isArm(n) ? 0.017 : 0.02 + Math.max(0, 1.05 - p.y) * 0.06), color: () => new THREE.Color(1, 1, 1) },
];
for (const r of regions) {
  const map = new Map<string, number>();
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], tri = v.map((i) => P[i]);
    const c = tri[0].clone().add(tri[1]).add(tri[2]).divideScalar(3);
    if (!r.test(c, main(v[0]), tri)) continue;
    // le motif est déroulé triangle par triangle : pas d'étirement à la couture
    const sleeve = Math.abs(c.x) > 0.215;
    const turn = (p: THREE.Vector3) => (sleeve ? Math.atan2(p.y - 1.43, p.z) : Math.atan2(p.x, p.z)) / (Math.PI * 2);
    const mid = turn(c);
    for (const i of v) {
      let u = turn(P[i]);
      u -= Math.round(u - mid);
      const id = `${i}|${sleeve}|${u.toFixed(4)}`;
      let k = map.get(id);
      if (k === undefined) {
        k = r.out.p.length / 3;
        map.set(id, k);
        const n = main(i), at = P[i].clone();
        if (r.out === knit) { if (sleeve) at.x = Math.sign(at.x) * Math.min(WRIST, Math.abs(at.x)); else at.y = Math.max(HEM, at.y); }
        const q = at.clone().addScaledVector(N[i], r.grow(at, n));
        if (r.out === knit && !sleeve) q.y = Math.max(HEM - 0.01, q.y);
        r.out.p.push(q.x, q.y, q.z);
        r.out.n.push(N[i].x, N[i].y, N[i].z);
        const cc = r.color(P[i], n);
        r.out.c.push(cc.r, cc.g, cc.b);
        r.out.uv.push(sleeve ? u + 0.5 : u * 2 + 0.5, sleeve ? (Math.abs(at.x) - 0.2) / 0.55 + 0.1 : (1.5 - at.y) / 0.62);
        r.out.j.push(...J[i]); r.out.w.push(...W[i]);
      }
      r.out.i.push(k);
    }
  }
}
/* ------------------------------------------------ visage et accessoires */
const HEAD = names.indexOf('head'), NECK = names.indexOf('neck_01'), CHEST = names.indexOf('spine_03');
const add = (g: THREE.BufferGeometry, color: THREE.Color, joint: number, out = plain) => {
  const base = out.p.length / 3, p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    out.p.push(p.getX(i), p.getY(i), p.getZ(i)); out.n.push(n.getX(i), n.getY(i), n.getZ(i));
    out.c.push(color.r, color.g, color.b); out.uv.push(0, 0); out.j.push(joint, 0, 0, 0); out.w.push(1, 0, 0, 0);
  }
  for (let i = 0; i < g.index!.count; i++) out.i.push(base + g.index!.getX(i));
};
const body = new THREE.BufferGeometry();
body.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3));
body.setIndex([...prim.getIndices()!.getArray()!]);
const mesh = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
const rc = new THREE.Raycaster();
const face = (x: number, y: number) => { rc.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)); return rc.intersectObject(mesh)[0]?.point.z ?? 0; };
const headVerts = P.filter((_, i) => /^head/.test(main(i)));
const hb = new THREE.Box3().setFromPoints(headVerts), hc = hb.getCenter(new THREE.Vector3()), hs = hb.getSize(new THREE.Vector3());
console.log('Tête', hb.min.toArray().map((v) => v.toFixed(2)), hb.max.toArray().map((v) => v.toFixed(2)));
const ey = hb.min.y + hs.y * 0.52;
for (const s of [-1, 1]) {
  const ex = s * 0.031, ez = face(ex, ey);
  add(new THREE.SphereGeometry(0.0125, 12, 10).scale(1.15, 0.8, 0.5).translate(ex, ey, ez), col(0xf4efe6), HEAD);
  add(new THREE.SphereGeometry(0.0068, 10, 8).scale(1, 1, 0.6).translate(ex, ey, ez + 0.0045), col(0x1c0f08), HEAD);
  add(new THREE.CapsuleGeometry(0.0032, 0.024, 3, 8).rotateZ(Math.PI / 2 + s * 0.12).translate(ex, ey + 0.021, face(ex, ey + 0.021) + 0.001), HAIR, HEAD);
  add(new THREE.SphereGeometry(0.016, 10, 8).scale(0.45, 1, 0.75).translate(s * (hs.x / 2 - 0.003), ey - 0.008, hc.z - 0.004), SKIN, HEAD);
}
const ny = ey - 0.034;
add(new THREE.SphereGeometry(0.0125, 12, 10).scale(0.95, 1.5, 0.95).translate(0, ny + 0.004, face(0, ny)), SKIN, HEAD);
add(new THREE.CapsuleGeometry(0.0034, 0.027, 3, 8).rotateZ(Math.PI / 2).translate(0, ny - 0.034, face(0, ny - 0.034) + 0.0005), col(0x6b352b), HEAD);
// bonnet : calotte, revers, pompon
{
  const top = hb.max.y, by = ey + 0.042;
  const rx = hs.x / 2 + 0.014, rz = hs.z / 2 + 0.014;
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 9; i++) { const a = (i / 9) * Math.PI * 0.5; prof.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) ** 0.8), Math.sin(a))); }
  const cap = new THREE.LatheGeometry(prof, 28).scale(rx, top - by + 0.03, rz).translate(hc.x, by, hc.z);
  cap.computeVertexNormals();
  add(cap, RED, HEAD);
  const brim = new THREE.CylinderGeometry(1, 1.02, 0.042, 28, 2, true).scale(rx + 0.008, 1, rz + 0.008).translate(hc.x, by + 0.006, hc.z);
  add(brim, CREAM, HEAD);
  add(new THREE.TorusGeometry(1, 0.075, 6, 28).rotateX(Math.PI / 2).scale(rx + 0.002, 0.09, rz + 0.002).translate(hc.x, by + 0.028, hc.z), CREAM, HEAD);
  {
    const ball = new THREE.IcosahedronGeometry(0.036, 2).translate(hc.x, top + 0.052, hc.z - 0.008);
    add(ball.setIndex([...Array(ball.attributes.position.count).keys()]), CREAM, HEAD);
  }
}
// écharpe
{
  const y = hb.min.y - 0.022;
  for (const [k, r] of [[0, 0.079], [1, 0.086]] as const) {
    const g = new THREE.TorusGeometry(r, 0.024, 8, 26).rotateX(Math.PI / 2 - 0.16 + k * 0.1).scale(1.02, 0.95, 1.05).translate(0, y - k * 0.03, hc.z - 0.032);
    add(g, GREEN, k ? CHEST : NECK);
  }
  const tail = new THREE.BoxGeometry(0.06, 0.27, 0.014, 1, 4, 1).rotateX(-0.09).translate(0.05, y - 0.17, face(0.05, y - 0.17) + 0.033);
  add(tail, GREEN, CHEST);
  add(new THREE.BoxGeometry(0.061, 0.03, 0.016).rotateX(-0.09).translate(0.05, y - 0.27, face(0.05, y - 0.27) + 0.037), CREAM, CHEST);
}

/* ------------------------------------------------ document final */
const doc = new Document();
const buf = doc.createBuffer();
const nodes = new Map<string, GNode>();
const copyNode = (n: GNode): GNode => {
  const c = doc.createNode(n.getName()).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
  nodes.set(n.getName(), c);
  n.listChildren().forEach((k) => { if (names.includes(k.getName())) c.addChild(copyNode(k)); });
  return c;
};
const rootJoint = skin0.listJoints().find((j) => j.getName() === 'root')!;
const top = copyNode(rootJoint);
const acc = (a: Float32Array | Uint8Array | Uint16Array, t: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4') => doc.createAccessor().setArray(a as never).setType(t).setBuffer(buf);
const skin = doc.createSkin('player').setSkeleton(top).setInverseBindMatrices(acc(Float32Array.from(skin0.getInverseBindMatrices()!.getArray()!), 'MAT4'));
names.forEach((n) => skin.addJoint(nodes.get(n)!));
const holder = doc.createNode('player');
const parent = rootJoint.getParentNode();
if (parent) holder.setTranslation(parent.getTranslation()).setRotation(parent.getRotation()).setScale(parent.getScale());
holder.addChild(top);
for (const [name, b] of [['plain', plain], ['knit', knit]] as const) {
  const pr = doc.createPrimitive().setIndices(acc(Uint16Array.from(b.i), 'SCALAR'))
    .setAttribute('POSITION', acc(Float32Array.from(b.p), 'VEC3')).setAttribute('NORMAL', acc(Float32Array.from(b.n), 'VEC3'))
    .setAttribute('TEXCOORD_0', acc(Float32Array.from(b.uv), 'VEC2')).setAttribute('COLOR_0', acc(Float32Array.from(b.c), 'VEC3'))
    .setAttribute('JOINTS_0', acc(Uint8Array.from(b.j), 'VEC4')).setAttribute('WEIGHTS_0', acc(Float32Array.from(b.w), 'VEC4'))
    .setMaterial(doc.createMaterial(name));
  holder.addChild(doc.createNode(`body_${name}`).setMesh(doc.createMesh(name).addPrimitive(pr)).setSkin(skin));
  console.log(name, b.i.length / 3, 'triangles');
}
doc.createScene('player').addChild(holder);
const clips: Record<string, string> = { idle: 'idle-subtle', walk: 'walk', run: 'jog', sit: 'sitting-idle', sitdown: 'sitting-enter', carry: 'walk-carry', pick: 'pickup-table' };
for (const [name, file] of Object.entries(clips)) {
  const d = await io.read(`${DIR}animations/${file}.glb`);
  const a = d.getRoot().listAnimations()[0];
  const out = doc.createAnimation(name);
  for (const ch of a.listChannels()) {
    const target = ch.getTargetNode()?.getName() ?? '';
    const path = ch.getTargetPath()!;
    if (!nodes.has(target) || path === 'scale' || (path === 'translation' && target !== 'pelvis') || /leaf/.test(target)) continue;
    const s = ch.getSampler()!;
    const ns = doc.createAnimationSampler().setInput(acc(Float32Array.from(s.getInput()!.getArray()!), 'SCALAR'))
      .setOutput(acc(Float32Array.from({ length: s.getOutput()!.getCount() * s.getOutput()!.getElementSize() }, (_, i) => s.getOutput()!.getElement(Math.floor(i / s.getOutput()!.getElementSize()), [])[i % s.getOutput()!.getElementSize()]), path === 'rotation' ? 'VEC4' : 'VEC3')).setInterpolation('LINEAR');
    out.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(target)!).setTargetPath(path).setSampler(ns));
  }
}
await doc.transform(resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const glb = await io.writeBinary(doc);
writeFileSync(new URL('../../media/player.glb', import.meta.url), glb);
console.log(`player.glb : ${(glb.length / 1024).toFixed(0)} Ko`);
