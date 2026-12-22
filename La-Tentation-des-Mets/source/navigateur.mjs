// Serveur local et navigateur Chromium, partagés par images.mjs, captures.mjs et essais.mjs.
// Variable CHROMIUM : chemin d'un navigateur installé, sinon celui de @sparticuz/chromium.
import fs from 'fs';
import http from 'http';
import path from 'path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

export const SITE = path.join(import.meta.dirname, '..');
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', glb: 'model/gltf-binary' };
const GRAPHIQUE = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

// Page réduite à la scène 3D : `m` est le Monde ; `voir({ p, r, f, e, d, t })` place la caméra, avec les lettres et le repère de parcours.js
const SCENE = `<!doctype html><meta charset="utf-8"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script type="module">
  import { Monde } from './monde.js'; const m = window.m = new Monde(document.querySelector('canvas'), { photos: JSON.parse(decodeURIComponent(location.hash.slice(1)) || '[]') }), g = ([x, y, z]) => [x, z, -y];
  window.voir = ({ p, r, f, e = 1, d = [0, 0], t = 0 }) => { m.portesA(t); m.poser({ p: g(p), r: g(r), f, e }, { x: 0, y: 0 }, { x: d[0], y: d[1] }); m.scene.updateMatrixWorld(true); m.rendre(); };
  await m.charger(''); await m.preparer(); m.taille(); document.documentElement.className = 'pret';</script>`;

/** Sert le site, et la scène seule à l'adresse scene.html. `modifier(fichier, contenu)` peut remplacer un fichier. */
export async function servir(modifier = (f, d) => d) {
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(q.url.split('?')[0]).slice(1); if (!f || f.endsWith('/')) f += 'index.html';
    fs.readFile(path.join(SITE, f), (e, d) => {
      const c = f === 'scene.html' ? SCENE : modifier(f, e ? null : d); if (c === null) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(c);
    });
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${s.address().port}/`, fermer: () => s.close() };
}

export async function navigateur(options = GRAPHIQUE) {
  chromium.setGraphicsMode = !options.includes('--disable-gpu');
  const base = chromium.args.filter((a) => !/gl=|angle|swiftshader/.test(a));
  return puppeteer.launch({ args: [...base, ...options, '--hide-scrollbars'], executablePath: process.env.CHROMIUM || await chromium.executablePath(), headless: 'shell', protocolTimeout: 900000 });
}

/**
 * Ouvre le site et attend la visite 3D. `sans3d` : WebGL refusé ; `date` : jour simulé (AAAA-MM-JJ) ;
 * `leger` : appareil à 2 Go de mémoire ; `calme` : animations réduites ; `avant` : code exécuté avant la page.
 * Les erreurs et les fichiers manquants sont réunis dans `p.erreurs`.
 */
export async function visiter(nav, url, { l, h, densite = 1, tactile = l < 1200, sans3d = false, date, leger, calme, avant } = {}) {
  const p = await nav.newPage(); p.erreurs = []; await p.setViewport({ width: l, height: h, deviceScaleFactor: densite, isMobile: tactile, hasTouch: tactile });
  p.on('pageerror', (e) => p.erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.erreurs.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) p.erreurs.push(`${r.status()} ${r.url()}`); });
  if (calme) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.evaluateOnNewDocument((sans3d, date, leger) => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, o) {
      if (sans3d && /webgl/.test(type)) return null;
      if (o) { o = { ...o }; delete o.failIfMajorPerformanceCaveat; }     // accepte aussi une machine d'essai sans carte graphique
      return g.call(this, type, o);
    };
    if (leger) Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 });
    if (date) { const D = Date, ecart = new D(`${date}T11:00:00Z`) - new D(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + ecart); } }; }
  }, sans3d, date, leger);
  if (avant) await p.evaluateOnNewDocument(avant);
  await p.goto(url); await p.evaluate(() => document.fonts.ready); await p.mouse.move(l / 2, h / 2);   // la caméra suit la souris : au centre, la vue est droite, comme sur un téléphone
  if (!sans3d) await p.waitForSelector('html.pret', { timeout: 600000 });
  return p;
}

/** Place la page, sans attendre le trajet de la caméra, à une section (« salle », « salle+.5 » : un demi-écran plus bas) ou à une étape du parcours (« 6.2 »). */
export async function placer(p, repere) {
  await p.evaluate((repere) => {
    const H = innerHeight, P = [...document.querySelectorAll('.etape')].filter((e) => e.offsetHeight).map((e) => {
      const y = e.getBoundingClientRect().top + scrollY, [a, b] = e.dataset.t.split(' ').map(Number); return { id: e.id, a, b, y, y1: Math.max(y, y + e.offsetHeight - H) };
    });
    const [id, plus = 0] = repere.split('+'), s = P.find((q) => q.id === id), t = Number(repere); let y = P.at(-1).y;
    if (s) y = s.y + plus * H;
    else for (const [i, q] of P.entries()) {
      const n = P[i + 1];
      if (t <= q.b) { y = q.y + (q.b > q.a ? Math.max(0, t - q.a) / (q.b - q.a) * (q.y1 - q.y) : 0); break; }
      if (n && t < n.a) { y = q.y1 + (t - q.b) / (n.a - q.b) * (n.y - q.y1); break; }
    }
    scrollTo(0, y); dispatchEvent(new PopStateEvent('popstate'));
  }, repere);
  await p.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 4 ? r() : requestAnimationFrame(f)); f(); }));
}
