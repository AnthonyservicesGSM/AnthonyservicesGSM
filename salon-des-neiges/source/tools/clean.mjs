/** Avant une nouvelle construction : enlève l'ancien code publié et recopie le décodeur de textures. */
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
const out = new URL('../../', import.meta.url);
rmSync(new URL('app', out), { recursive: true, force: true });
mkdirSync(new URL('media/basis', out), { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) copyFileSync(new URL(`../node_modules/three/examples/jsm/libs/basis/${f}`, import.meta.url), new URL(`media/basis/${f}`, out));
