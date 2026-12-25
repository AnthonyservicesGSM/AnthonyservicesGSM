// Chargeur local optionnel de .dev.vars (uniquement utilisé en local / aperçu local, jamais dans le Worker Cloudflare).

import fs from 'node:fs';
import path from 'node:path';

export function chargerDevVars(cheminFichier) {
  try {
    if (!cheminFichier || !fs.existsSync(cheminFichier)) return {};
    const contenu = fs.readFileSync(cheminFichier, 'utf8');
    const vars = {};
    for (const brute of contenu.split(/\r?\n/)) {
      const ligne = brute.trim();
      if (!ligne || ligne.startsWith('#')) continue;
      const idx = ligne.indexOf('=');
      if (idx <= 0) continue;
      const cle = ligne.slice(0, idx).trim();
      let val = ligne.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (cle) vars[cle] = val;
    }
    return vars;
  } catch {
    return {};
  }
}

export function cheminDevVarsParDefaut(racineProjet) {
  return path.join(racineProjet, '.dev.vars');
}
