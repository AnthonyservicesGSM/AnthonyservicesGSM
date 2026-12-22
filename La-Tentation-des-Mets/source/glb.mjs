// Modèle 3D : géométrie exportée par scene3d/export.py -> 3d/restaurant.glb, quantifié et compressé (EXT_meshopt_compression)
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const GEO = path.join(process.env.TENTATION_TRAVAIL || path.join(os.tmpdir(), 'tentation-3d'), 'geometrie'), sortie = path.join(import.meta.dirname, '../3d/restaurant.glb');
const man = JSON.parse(fs.readFileSync(path.join(GEO, 'geo.json'))), bin = fs.readFileSync(path.join(GEO, 'geo.bin'));
if (!man.echelleDedans) throw new Error('Lancer scene3d/lightmaps.py avant glb.mjs : les échelles de lumière manquent dans geo.json');
const doc = new Document(), buf = doc.createBuffer(), sc = doc.createScene('restaurant');
const lire = (o, T, n) => new T(bin.buffer.slice(bin.byteOffset + o.off, bin.byteOffset + o.off + n * 4));
for (const m of man.meshes) {
  const p = doc.createPrimitive();
  for (const [k, a] of Object.entries(m.attrs)) p.setAttribute(k, doc.createAccessor().setType(`VEC${a.size}`).setArray(lire(a, Float32Array, a.count * a.size)).setBuffer(buf));
  const ix = lire(m.index, Uint32Array, m.index.count);
  p.setIndices(doc.createAccessor().setType('SCALAR').setArray(m.attrs.POSITION.count < 65535 ? new Uint16Array(ix) : ix).setBuffer(buf));
  sc.addChild(doc.createNode(m.name).setMesh(doc.createMesh(m.name).addPrimitive(p)));
}
const { meshes, ...infos } = man; sc.setExtras(infos);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 16, quantizeColor: 8, quantizationVolume: 'mesh' }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(sortie, doc);
console.log('restaurant.glb', (fs.statSync(sortie).size / 1024).toFixed(0), 'Ko, gzip', (zlib.gzipSync(fs.readFileSync(sortie)).length / 1024).toFixed(0), 'Ko');
