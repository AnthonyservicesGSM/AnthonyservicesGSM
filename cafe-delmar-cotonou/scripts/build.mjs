#!/usr/bin/env node
/**
 * Construction de production de « Café Delmar Cotonou ».
 * Produit un index.html autonome (HTML complet pré-généré pour le SEO et le sans-JS,
 * polices WOFF2 embarquées en data URI, CSS inline, JS 3D et interactions inline en IIFE)
 * tout en gardant les sources lisibles dans js/ et css/.
 *
 * Usage : node scripts/build.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  featuredDishesHtml,
  menuTabsHtml,
  menuGroupsHtml,
  galleryGridHtml,
} from '../js/ui/menuHtml.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Permet de trouver esbuild soit dans node_modules du projet, soit dans le dossier de build temporaire
const requireCandidates = [
  createRequire(import.meta.url),
  createRequire(path.join(process.env.DELMAR_ESBUILD_DIR || '/tmp/esbuild-env', 'package.json')),
];
let esbuild = null;
for (const req of requireCandidates) {
  try { esbuild = req('esbuild'); break; } catch (_) { /* suivant */ }
}
if (!esbuild) {
  console.error('esbuild introuvable. Installez-le via npm install --prefix /tmp/esbuild-env esbuild');
  process.exit(1);
}

const relSrc = (rel) => `./${rel.replace(/^\.\//, '')}`;

const fontDefs = [
  { family: 'Fraunces', weight: 400, style: 'normal', file: 'fraunces-400.woff2' },
  { family: 'Fraunces', weight: 400, style: 'italic', file: 'fraunces-400-italic.woff2' },
  { family: 'Fraunces', weight: 600, style: 'normal', file: 'fraunces-600.woff2' },
  { family: 'Fraunces', weight: 700, style: 'normal', file: 'fraunces-700.woff2' },
  { family: 'Plus Jakarta Sans', weight: 400, style: 'normal', file: 'plus-jakarta-sans-400.woff2' },
  { family: 'Plus Jakarta Sans', weight: 500, style: 'normal', file: 'plus-jakarta-sans-500.woff2' },
  { family: 'Plus Jakarta Sans', weight: 600, style: 'normal', file: 'plus-jakarta-sans-600.woff2' },
  { family: 'Plus Jakarta Sans', weight: 700, style: 'normal', file: 'plus-jakarta-sans-700.woff2' },
  { family: 'Plus Jakarta Sans', weight: 800, style: 'normal', file: 'plus-jakarta-sans-800.woff2' },
];

const fontsCss = fontDefs.map((f) => {
  const b64 = fs.readFileSync(path.join(ROOT, 'assets/fonts', f.file)).toString('base64');
  return `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:${f.weight};font-display:block;src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
}).join('');

// Compiler l'application (Three.js inclus localement -> zéro CDN)
const result = esbuild.buildSync({
  entryPoints: [path.join(ROOT, 'js/main.js')],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  target: ['es2020'],
  legalComments: 'none',
  charset: 'utf8',
});
const jsCode = result.outputFiles[0].text;
// Sécurité HTML pour l'intégration inline
const safeJsCode = jsCode.replace(/<\/script/gi, '<\\/script');

const cssRaw = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function replaceBetween(src, startMark, endMark, inner) {
  const a = src.indexOf(startMark);
  const b = src.indexOf(endMark, a + startMark.length);
  if (a < 0 || b < 0) throw new Error(`Marqueur introuvable : ${startMark} ou ${endMark}`);
  return src.slice(0, a + startMark.length) + '\n' + inner + '\n' + src.slice(b);
}

html = html.replace(/<style id="delmar-inline-fonts">[\s\S]*?<\/style>/, () => `<style id="delmar-inline-fonts">\n${fontsCss}\n</style>`);
html = html.replace(/<style id="delmar-inline-css">[\s\S]*?<\/style>/, () => `<style id="delmar-inline-css">\n${cssRaw}\n</style>`);
html = replaceBetween(html, '<!-- SSG:FEATURED:START -->', '<!-- SSG:FEATURED:END -->', featuredDishesHtml(relSrc));
html = replaceBetween(html, '<!-- SSG:MENUTABS:START -->', '<!-- SSG:MENUTABS:END -->', menuTabsHtml('all'));
html = replaceBetween(html, '<!-- SSG:MENU:START -->', '<!-- SSG:MENU:END -->', menuGroupsHtml('all'));
html = replaceBetween(html, '<!-- SSG:GALLERY:START -->', '<!-- SSG:GALLERY:END -->', galleryGridHtml(relSrc));

const inlineScript = `<script>\n/* Café Delmar Cotonou — bundle autonome (Three.js local, données officielles et 12 vraies photos intégrées) */\n${safeJsCode}\n</script>`;
html = replaceBetween(html, '<!-- INLINE-BUNDLE:START -->', '<!-- INLINE-BUNDLE:END -->', inlineScript);
// Retirer l'ancien script externe doublon s'il existe juste après


// Garantir un index.html 100 % autonome : aucune feuille de style externe ni iframe tierce en attente
html = html.replace(/<link[^>]*rel="stylesheet"[^>]*href="\.\/css\/style\.css"[^>]*>\s*/g, '');
if (html.includes('rel="icon"') && html.includes('./favicon.svg')) {
  const favData = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+CiAgPGNpcmNsZSBjeD0iMzIiIGN5PSIzMiIgcj0iMzAiIGZpbGw9IiMxRTVDNjIiLz4KICA8Y2lyY2xlIGN4PSIzMiIgY3k9IjMyIiByPSIyNSIgZmlsbD0iI0Y0RUJEOCIvPgogIDxwYXRoIGQ9Ik0gMjAgNDQgQyAxNyAzNCwgMjAgMjAsIDI4IDE5IEMgMzggMTcsIDQxIDI4LCAzNyAzNyBDIDMzIDQ2LCAyMyA0OSwgMTggNDQiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzFFNUM2MiIgc3Ryb2tlLXdpZHRoPSI0LjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDxwYXRoIGQ9Ik0gMTcgNDggQyAyNyA1MywgNDAgNTAsIDQ5IDQyIiBmaWxsPSJub25lIiBzdHJva2U9IiM4RTJDNTIiIHN0cm9rZS13aWR0aD0iMy40IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KPC9zdmc+Cg==';
  html = html.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/svg+xml" href="${favData}">`);
}
html = html.replace(/<div class="map-iframe-wrap" id="map-iframe-wrap"[^>]*>[\s\S]*?<\/div>\s*/, '');
fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
if (!fs.existsSync(path.join(ROOT, '.nojekyll'))) {
  fs.writeFileSync(path.join(ROOT, '.nojekyll'), '');
}

console.log(`✔ index.html généré (${(html.length / 1024).toFixed(0)} Ko) — menu complet, 12 photos réelles, polices locales et bundle 3D inline.`);
