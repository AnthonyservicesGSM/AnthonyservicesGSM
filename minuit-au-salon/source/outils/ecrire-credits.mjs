// Écrit public/CREDITS.txt à partir de la liste unique des ressources.
import { writeFileSync } from 'node:fs';
import { AVATARS, HDRI, MODELES, MODELE_SAPIN, PROPRIETAIRE, TEXTURES } from './liste-assets.mjs';
const ph = (n) => `  ${n} : https://polyhaven.com/a/${n}`;
const lignes = [
  'MINUIT AU SALON : CRÉDITS ET LICENCES', '',
  'Modèles 3D : Poly Haven, licence CC0 (domaine public)', ...[...Object.keys(MODELES), MODELE_SAPIN.nom].map(ph), '',
  'Textures : Poly Haven, licence CC0', ...Object.values(TEXTURES).map((t) => ph(t.source)), '',
  'Lumière d’environnement (HDRI) : Poly Haven, licence CC0', ph(HDRI.nom), '',
  `Copies utilisées : dépôts GitHub https://github.com/${PROPRIETAIRE} (${[...new Set([...Object.values(MODELES), ...Object.values(TEXTURES), HDRI, MODELE_SAPIN].map((x) => x.depot))].join(', ')})`, '',
  'Avatars : corps, peaux, coiffures, vêtements et chaussures de MakeHuman (MPFB2 et ressources système), licence CC0', '  https://static.makehumancommunity.org/',
  ...AVATARS.auteurs.map(([quoi, qui, ...liens]) => `  ${quoi} : ${qui}, licence CC0, ${liens.join(' et ')}`),
  `  copie utilisée : https://github.com/${AVATARS.corps.depot} (programme d’ajustement : licence MIT)`,
  '  Motif du pull de Noël, shorts coupés et combinaison de froid : créés pour ce projet.', '',
  'Gestes des avatars : Quaternius, « Universal Animation Library » 1 et 2, licence CC0', '  https://quaternius.com/packs/universalanimationlibrary.html', '  https://quaternius.com/packs/universalanimationlibrary2.html', `  copie utilisée : https://github.com/${AVATARS.gestes.depot}`, '',
  'Polices : SIL Open Font License 1.1', '  Marcellus (Astigmatic) : https://fonts.google.com/specimen/Marcellus', '  Cinzel (Natanael Gama) : https://fonts.google.com/specimen/Cinzel', '  Figtree (Erik Kennedy) : https://fonts.google.com/specimen/Figtree', '',
  'Programmes', '  three.js (MIT) : https://threejs.org', '  Rapier (Apache 2.0) : https://rapier.rs', '  postprocessing (Zlib) : https://github.com/pmndrs/postprocessing', '  N8AO (CC0) : https://github.com/N8python/n8ao', '  Basis Universal (Apache 2.0) : https://github.com/BinomialLLC/basis_universal', '',
  'Sapin, train, cheminée, paysage, décorations, sons et logo : créés pour ce projet.', '',
];
writeFileSync(new URL('../public/CREDITS.txt', import.meta.url), lignes.join('\n'));
