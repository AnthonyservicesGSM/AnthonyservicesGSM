// Fabrique le logo : SVG vectoriels (texte converti en tracés) et icônes PNG.   npm run logo
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { emblemeInterieur } = await v.ssrLoadModule('/src/interface/logo.ts');
await v.close();
const D = 'public/logo/';
await mkdir(D, { recursive: true });
const f = await readFile('node_modules/@fontsource/marcellus/files/marcellus-latin-400-normal.woff');
const police = opentype.parse(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength));
const tracer = (t, taille, esp) => {
  let x = 0;
  const p = new opentype.Path();
  for (const c of t) {
    const g = police.charToGlyph(c);
    p.extend(g.getPath(x, 0, taille));
    x += (g.advanceWidth / police.unitsPerEm) * taille + esp;
  }
  return { d: p.toPathData(2), l: x - esp };
};
const horizontal = (coul, fond) => {
  const a = tracer('Minuit au Salon', 190, 3);
  const L = Math.round(470 + a.l + 60);
  const c = coul === 'or' ? 'url(#or)' : coul;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} 512" role="img" aria-label="Minuit au Salon">${fond ? `<rect width="${L}" height="512" fill="${fond}"/>` : ''}<g transform="translate(16 26) scale(.9)">${emblemeInterieur(coul)}</g><path transform="translate(500 322)" d="${a.d}" fill="${coul === 'or' ? '#f4e9d4' : c}"/></svg>`;
};
const icone = (marge, rayon) => {
  const e = (512 - 2 * marge) / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><radialGradient id="nuit" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="#1d2f6b"/><stop offset="1" stop-color="#080d22"/></radialGradient></defs><rect width="512" height="512" rx="${rayon}" fill="url(#nuit)"/><g transform="translate(${marge} ${marge}) scale(${e})">${emblemeInterieur('or')}</g></svg>`;
};
const F = {
  'embleme.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Minuit au Salon">${emblemeInterieur('or')}</svg>`,
  'logo-fond-sombre.svg': horizontal('or'),
  'logo-encre.svg': horizontal('#101a3f'),
  'logo-blanc.svg': horizontal('#ffffff'),
  'icone.svg': icone(26, 112),
};
for (const [n, s] of Object.entries(F)) await writeFile(D + n, s);
const png = (s, t, n) => sharp(Buffer.from(s), { density: 300 }).resize(t, t).png({ compressionLevel: 9, palette: true, quality: 95 }).toFile(D + n);
await png(icone(26, 112), 192, 'icone-192.png');
await png(icone(26, 112), 512, 'icone-512.png');
await png(icone(76, 0), 512, 'icone-masque-512.png');
await png(icone(34, 0), 180, 'apple-touch-icon.png');
await sharp(Buffer.from(horizontal('or', '#080d22')), { density: 200 }).resize({ width: 1600 }).png({ palette: true }).toFile(D + 'logo.png');
await sharp(Buffer.from(horizontal('#101a3f', '#ffffff')), { density: 200 }).resize({ width: 1600 }).png().toFile('/tmp/logo-clair.png');
console.log('Logo prêt dans ' + D);
