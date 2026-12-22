// Télécharge les originaux CC0 dans .cache/raw (hors Git). Nécessite l'outil « gh » connecté.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { MODELES, MODELE_SAPIN, TEXTURES, HDRI, PERSONNAGE, PROPRIETAIRE } from './liste-assets.mjs';
const ex = promisify(execFile);
const RAW = process.env.RAW ?? '.cache/raw';
const url = (p) => encodeURI(p).replace(/\[/g, '%5B').replace(/\]/g, '%5D');
const api = async (chemin, brut) =>
  (await ex('gh', ['api', chemin, ...(brut ? ['-H', 'Accept: application/vnd.github.raw'] : [])], { maxBuffer: 3e8, encoding: brut ? 'buffer' : 'utf8' })).stdout;
const taches = [];
const ajouter = (depot, chemin, sortie) => taches.push({ depot, chemin, sortie: path.join(RAW, sortie) });
const arbre = {};
const lister = async (depot) => (arbre[depot] ??= JSON.parse(await api(`repos/${PROPRIETAIRE}/${depot}/git/trees/main?recursive=1`)).tree.map((t) => t));
for (const [nom, m] of Object.entries({ ...MODELES, [MODELE_SAPIN.nom]: MODELE_SAPIN }))
  for (const f of await lister(m.depot))
    if (f.type === 'blob' && f.path.startsWith(`${nom}/1k/`)) ajouter(`${PROPRIETAIRE}/${m.depot}`, f.path, `models/${nom}/${f.path.slice(nom.length + 4)}`);
for (const t of Object.values(TEXTURES)) {
  const noms = { d: t.diff ?? 'diff', n: 'nor_gl', a: 'arm' };
  for (const c of t.canaux) ajouter(`${PROPRIETAIRE}/${t.depot}`, `${t.source}/2k/${t.source}_${noms[c]}_2k.jpg`, `tex/${t.source}_${noms[c]}_2k.jpg`);
}
ajouter(`${PROPRIETAIRE}/${HDRI.depot}`, `${HDRI.nom}/${HDRI.nom}_1k.hdr`, `hdri/${HDRI.nom}.hdr`);
ajouter(PERSONNAGE.depot, PERSONNAGE.chemin, 'char/Smooth_Male_LongSleeve.fbx');
const total = taches.length;
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let t; (t = taches.pop()); ) {
    if (fs.existsSync(t.sortie)) continue;
    fs.mkdirSync(path.dirname(t.sortie), { recursive: true });
    fs.writeFileSync(t.sortie, await api(`repos/${t.depot}/contents/${url(t.chemin)}`, true));
  }
}));
console.log(`${total} fichiers prêts dans ${RAW}`);
