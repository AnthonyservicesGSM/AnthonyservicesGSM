// Assemble src/index.js en un seul fichier autonome worker.js (format ES Module)
// Prêt à être collé directement dans l'éditeur du tableau de bord Cloudflare si souhaité.

import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(__dirname, '..');

await build({
  entryPoints: [path.join(racine, 'src', 'index.js')],
  outfile: path.join(racine, 'worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: false,
  banner: {
    js: '// « Entre nous » — Cloudflare Worker autonome (généré depuis src/)\n// Ne jamais écrire de clé API ni de code secret dans ce fichier : utiliser les Secrets Cloudflare.',
  },
});

console.log('Fichier worker.js généré avec succès.');
