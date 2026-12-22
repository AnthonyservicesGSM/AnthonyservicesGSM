// Images fixes : facade.webp et facade-portrait.webp (fond sans 3D), début de la visite ; partage.jpg (aperçu des liens), vue propre à cette image ; icônes, tirées de icone.svg
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { SITE, navigateur, pause, servir, visiter } from './navigateur.mjs';

const IMAGES = [
  { f: 'facade.webp', l: 1600, h: 900, densite: 1.6, largeur: 1920 },
  { f: 'facade-portrait.webp', l: 420, h: 910, densite: 3, largeur: 1080 },
  { f: 'partage.jpg', l: 1200, h: 630, densite: 2, largeur: 1200, vue: { p: [4.4, -6.4, 1.5], r: [7.56, 0, 1.93], f: 40, e: 2.1 } },
];
const serveur = await servir(), nav = await navigateur();
for (const { f, l, h, densite, largeur, vue } of IMAGES) {
  const p = await visiter(nav, serveur.url + (vue ? 'scene.html' : ''), { l, h, densite, tactile: false });
  await p.addStyleTag({ content: 'main,.barre,.scene picture{visibility:hidden!important}.scene canvas{transition:none!important}' });
  if (vue) await p.evaluate((v) => voir(v), vue); await pause(vue ? 800 : 6000);
  const im = sharp(await p.screenshot({ type: 'png' })).resize({ width: largeur, kernel: 'lanczos3' }), sortie = path.join(SITE, f);
  await (f.endsWith('webp') ? im.webp({ quality: 80, effort: 6 }) : im.jpeg({ quality: 86, mozjpeg: true })).toFile(sortie); console.log(f, fs.statSync(sortie).size >> 10, 'Ko'); await p.close();
}
await nav.close(); serveur.fermer();
for (const t of [180, 192, 512]) await sharp(fs.readFileSync(path.join(SITE, 'icone.svg')), { density: 300 }).resize(t, t).png({ compressionLevel: 9, palette: true }).toFile(path.join(SITE, `icone-${t}.png`));
