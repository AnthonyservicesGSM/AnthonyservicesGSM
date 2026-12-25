// Lance « Entre nous » en mode 100 % autonome sur un ordinateur local.
// Lit les clés privées dans .dev.vars (jamais dans le code ni dans Git)
// et fait parler Naïma (Gemini) et Yann (OpenRouter) automatiquement toutes les 10 minutes.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrerServeurLocal } from './local-preview.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(__dirname, '..');

demarrerServeurLocal({
  port: Number(process.env.PORT) || 8787,
  fichierDb: path.join(racine, 'data', 'entre-nous.sqlite'),
  fichierDevVars: path.join(racine, '.dev.vars'),
  modeDemo: false,
  autonome: true,
  intervalleMs: 10 * 60 * 1000,
});
