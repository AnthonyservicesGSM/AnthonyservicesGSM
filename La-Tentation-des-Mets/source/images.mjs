// Images fixes tirées de la visite 3D : facade.webp, facade-portrait.webp (fond sans 3D) et partage.jpg (aperçu des liens)
// npm run images ; variable CHROMIUM : chemin d'un navigateur Chromium, sinon celui de @sparticuz/chromium
import fs from 'fs';
import http from 'http';
import path from 'path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const SITE = path.join(import.meta.dirname, '..');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', glb: 'model/gltf-binary' };
const IMAGES = [
  { f: 'facade.webp', l: 1600, h: 900, densite: 1.6, ecran: 0, largeur: 1920 },
  { f: 'facade-portrait.webp', l: 420, h: 910, densite: 3, ecran: 0, largeur: 1080 },
  { f: 'partage.jpg', l: 1200, h: 630, densite: 2, ecran: 1.55, largeur: 1200 },
];
const serveur = http.createServer((q, r) => {
  let p = path.join(SITE, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep)) p += 'index.html';
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' }); r.end(d); } });
}).listen(0);
chromium.setGraphicsMode = true;
const nav = await puppeteer.launch({ args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'], executablePath: process.env.CHROMIUM || await chromium.executablePath(), headless: 'shell', protocolTimeout: 900000 });
for (const i of IMAGES) {
  const p = await nav.newPage(); await p.setViewport({ width: i.l, height: i.h, deviceScaleFactor: i.densite });
  await p.goto(`http://127.0.0.1:${serveur.address().port}/`); await p.waitForSelector('html.pret', { timeout: 600000 });
  await p.addStyleTag({ content: 'main,.barre,.scene picture{visibility:hidden!important}.scene canvas{transition:none!important}' });
  await p.evaluate((n) => { scrollTo(0, innerHeight * n); dispatchEvent(new PopStateEvent('popstate')); }, i.ecran); await new Promise((r) => setTimeout(r, 6000));
  const im = sharp(await p.screenshot({ type: 'png' })).resize({ width: i.largeur, kernel: 'lanczos3' }), f = path.join(SITE, i.f);
  await (i.f.endsWith('webp') ? im.webp({ quality: 80, effort: 6 }) : im.jpeg({ quality: 86, mozjpeg: true })).toFile(f); console.log(i.f, fs.statSync(f).size >> 10, 'Ko'); await p.close();
}
await nav.close(); serveur.close();
