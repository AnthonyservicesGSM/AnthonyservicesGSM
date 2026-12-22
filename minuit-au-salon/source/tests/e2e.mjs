// Test complet du site construit, dans un vrai Chromium : npm run build && npm run test:e2e
// Autre adresse : ADRESSE=https://… npm run test:e2e
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { brotliDecompressSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import paquet from '@sparticuz/chromium';
import { chromium } from 'playwright-core';
import { MURS, VOLUMES, distanceVolume } from '../src/noyau/plan.ts';

const racine = fileURLToPath(new URL('../../', import.meta.url));
const CHEMIN = '/AnthonyservicesGSM/minuit-au-salon/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
let octets = 0;
const serveur = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = join(racine, u.slice(CHEMIN.length) || 'index.html');
  if (!u.startsWith(CHEMIN) || !existsSync(f)) return r.writeHead(404).end();
  const e = extname(f);
  let d = readFileSync(f);
  // GitHub Pages compresse le texte et le wasm
  const z = /^\.(html|js|css|svg|wasm|txt)$/.test(e);
  if (z) d = gzipSync(d);
  octets += d.length;
  r.writeHead(200, { 'content-type': TYPES[e] ?? 'application/octet-stream', ...(z ? { 'content-encoding': 'gzip' } : {}) }).end(d);
});
await new Promise((r) => serveur.listen(4199, r));
const ADRESSE = process.env.ADRESSE ?? `http://localhost:4199${CHEMIN}`;

// bibliothèques système livrées avec le paquet Chromium
const libs = join(tmpdir(), 'salon-libs');
if (!existsSync(join(libs, 'lib'))) {
  mkdirSync(libs, { recursive: true });
  const bin = fileURLToPath(new URL('../node_modules/@sparticuz/chromium/bin', import.meta.url));
  for (const f of readdirSync(bin).filter((f) => /^al2023/.test(f))) {
    writeFileSync(join(libs, 'l.tar'), brotliDecompressSync(readFileSync(join(bin, f))));
    execFileSync('tar', ['xf', join(libs, 'l.tar'), '-C', libs]);
  }
}
const nav = await chromium.launch({ executablePath: process.env.CHROME ?? (await paquet.executablePath()), env: { ...process.env, LD_LIBRARY_PATH: join(libs, 'lib') }, args: [...paquet.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let rates = 0, total = 0;
const verifier = (nom, ok, detail = '') => {
  total++;
  if (!ok) rates++;
  console.log(`${ok ? '✓' : '✗'} ${nom}${detail !== '' ? ` (${detail})` : ''}`);
};
const erreurs = [];
async function ouvrir(ctx, param = '?test=1') {
  const p = await ctx.newPage();
  p.setDefaultTimeout(170000);
  p.on('console', (m) => m.type() === 'error' && erreurs.push(m.text().slice(0, 300)));
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('response', (r) => r.status() >= 400 && erreurs.push(`${r.status()} ${r.url()}`));
  await p.goto(ADRESSE + param);
  return p;
}
const pret = (p) => p.waitForFunction(() => /prêt/.test(document.querySelector('.etat')?.textContent ?? ''));
const figer = (p) => p.evaluate(() => window.__salon.animer(false));
const sim = (p, s) => p.evaluate((s) => { for (let i = 0; i < Math.round(s * 30); i++) window.__salon.simuler(1 / 30); }, s);
const aller = (p, x, z, vx, vz) => p.evaluate(([x, z, vx, vz]) => { const s = window.__salon; s.joueur.placer(x, z, Math.atan2(vx - x, vz - z)); s.camera.lacet = s.joueur.cap - Math.PI; }, [x, z, vx, vz]);
const ouvert = (p) => p.evaluate(() => window.__salon.interactions.ouvert?.id ?? null);
const presser = (p, b) => p.evaluate((b) => window.__salon.presser(b), b);

// ---------------------------------------------------------------- téléphone
const tel = await nav.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, locale: 'fr-FR', acceptDownloads: true });
let p = await ouvrir(tel);
await pret(p);
if (!process.env.ADRESSE) verifier('Premier chargement < 15 Mo', octets < 15e6, `${(octets / 1e6).toFixed(1)} Mo`);
await figer(p);
await p.locator('#f-entree [type=submit]').tap();
verifier('Prénom vide refusé', await p.evaluate(() => !document.querySelector('#entree').classList.contains('parti')));
await p.locator('#entree input').fill('Un prénom beaucoup trop long');
verifier('Prénom limité à 16 caractères', (await p.locator('#entree input').inputValue()).length <= 16);
await p.locator('#entree input').fill('Teddy');
await p.locator('#f-entree [type=submit]').tap();
await p.waitForTimeout(600);
verifier('L’avatar suit le prénom', await p.locator('#cabine').isVisible());
const prendre = (nom, v) => p.locator(`.choix [name=g-${nom}]${v === undefined ? '' : `[value="${v}"]`}`).evaluate((i) => i.click());
const porte = () => p.evaluate(() => { const l = []; window.__salon.avatar.objet.traverse((o) => o.isSkinnedMesh && l.push(o.name)); return l.sort().join(' '); });
const attendre = (f) => p.waitForFunction((v) => { const l = []; window.__salon.avatar.objet.traverse((o) => o.isSkinnedMesh && l.push(o.name)); return l.sort().join(' ') === v; }, f, { timeout: 20000 }).then(() => true, () => false);
const essais = [];
for (const s of ['femme', 'homme']) {
  await prendre('sexe', s);
  for (const n of [1, 2, 3]) {
    for (const c of ['cheveux', 'tenue', 'short', 'chaussures']) await prendre(c, n);
    essais.push(await attendre(['corps', 'visage', `cheveux-${n}`, `chaussures-${n}`, `haut-${n}`, `short-${n}`].sort().join(' ')));
    await prendre('short', 0);
    essais.push(await attendre(['corps', 'visage', `cheveux-${n}`, `chaussures-${n}`, `haut-${n}`, `bas-${n}`].sort().join(' ')));
  }
  await prendre('combinaison');
  essais.push(await attendre('cheveux-3 combinaison corps visage'));
  await prendre('combinaison');
}
verifier('Femme et homme : coiffures, tenues, shorts, chaussures et combinaison se portent', essais.length === 14 && essais.every(Boolean), `${essais.filter(Boolean).length} sur ${essais.length}`);
const gestes = await p.evaluate(() => {
  const { cabine, avatar } = window.__salon, r = [];
  const os = (n) => { let q; avatar.objet.traverse((o) => { if (o.isBone && o.name === n) q = o; }); return q.getWorldPosition(avatar.objet.position.clone()); };
  for (const g of ['repos', 'marche', 'course', 's-asseoir', 'saisir', 'porter', 'poser', 'boire', 'caresser']) {
    cabine.essayer('repos');
    for (let i = 0; i < 30; i++) cabine.maj(1 / 30);
    const a = ['RightHand', 'LeftFoot', 'Hips'].map(os);
    cabine.essayer(g);
    let d = 0;
    for (let i = 0; i < 60; i++) { cabine.maj(1 / 30); const b = ['RightHand', 'LeftFoot', 'Hips'].map(os); d = Math.max(d, ...a.map((v, k) => Math.abs(v.y - b[k].y))); }
    if (!(d > (g === 'repos' ? -1 : 0.04)) || !Number.isFinite(d)) r.push(g);
  }
  cabine.essayer('repos');
  return r;
});
verifier('Les 9 gestes de l’avatar jouent', gestes.length === 0, gestes.join(', '));
await prendre('sexe', 'homme');
await prendre('tenue', 2);
await prendre('short', 1);
await prendre('peau', 'dore');
await attendre(['corps', 'visage', 'cheveux-3', 'chaussures-3', 'haut-2', 'short-1'].sort().join(' '));
await p.locator('.valider').tap();
await p.waitForTimeout(300);
await sim(p, 2);
verifier('Entrée dans le salon avec l’avatar choisi', (await porte()) === ['corps', 'visage', 'cheveux-3', 'chaussures-3', 'haut-2', 'short-1'].sort().join(' ') && !(await p.locator('#cabine').isVisible()) && await p.evaluate(() => document.querySelector('#entree').classList.contains('parti')));
const d = await p.evaluate(() => { const j = window.__salon.joueur; return [j.pos.x, j.pos.z]; });
verifier('Départ en (0 ; 3,8)', Math.hypot(d[0], d[1] - 3.8) < 0.05);

const boutons = await p.evaluate(() => [...document.querySelectorAll('button[data-b]')].map((b) => b.getBoundingClientRect()).map((r) => [r.width, r.height, r.right, r.bottom]));
verifier('4 boutons tactiles ≥ 56 px, dans l’écran', boutons.length === 4 && boutons.every(([l, h, r, b]) => l >= 56 && h >= 56 && r <= 390 && b <= 844));

// joystick : un vrai toucher maintenu
const cdp = await tel.newCDPSession(p);
await p.evaluate(() => { window.__salon.joueur.placer(1.5, 2, Math.PI); window.__salon.camera.lacet = 0; });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 84, y: 760, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 84, y: 700, id: 1 }] });
await p.waitForTimeout(200);
await sim(p, 1.5);
const m1 = await p.evaluate(() => window.__salon.joueur.pos.z);
verifier('Joystick : le personnage avance', m1 < 1, `de z = 2 à z = ${m1.toFixed(2)}`);
// deuxième doigt : la caméra tourne en marchant
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 84, y: 700, id: 1 }, { x: 200, y: 300, id: 2 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 84, y: 700, id: 1 }, { x: 290, y: 300, id: 2 }] });
await p.waitForTimeout(200);
await sim(p, 0.1);
verifier('Deuxième doigt : la caméra tourne', Math.abs(await p.evaluate(() => window.__salon.camera.lacet)) > 0.3);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(200);

// marche au hasard : ni meuble, ni mur, ni caméra dans un mur
const marche = await p.evaluate((n) => {
  const s = window.__salon, tr = [];
  let g = 7;
  const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const lire = s.controles.maj.bind(s.controles);
  let ax = 0, ay = 0;
  s.controles.maj = (dt) => { lire(dt); s.controles.axe.x = ax; s.controles.axe.y = ay; s.controles.course = true; };
  const places = [[0, 3], [3, 0], [-1, -0.8], [8.8, 0.6], [-4.3, 1.5], [2, -4], [-5.4, 3.4], [0, -3.5]];
  for (let i = 0; i < n; i++) {
    if (i % 900 === 0) { const q = places[(i / 900) % places.length]; s.joueur.placer(q[0], q[1], 0); }
    if (i % 25 === 0) { const a = r() * 6.283; ax = Math.cos(a); ay = Math.sin(a); s.camera.tourner((r() - 0.5) * 1.5, (r() - 0.5) * 0.7); }
    s.simuler(1 / 30);
    const c = s.camera.camera.position;
    if (i % 900 > 30) tr.push([s.joueur.pos.x, s.joueur.pos.z, c.x, c.y, c.z]);
  }
  s.controles.maj = lire;
  s.controles.axe.x = s.controles.axe.y = 0;
  s.camera.tangage = 0.1;
  return tr;
}, 14400);
const solides = VOLUMES.filter((v) => !/reserve/.test(JSON.stringify(v)));
let penetr = 0, camMur = 0, dehors = 0;
for (const [x, z, cx, cy, cz] of marche) {
  for (const v of solides) penetr = Math.max(penetr, 0.3 - distanceVolume(v, x, z));
  if (MURS.some(([a, b, c, e, y0, y1]) => cx > a && cx < b && cz > c && cz < e && cy > y0 && cy < y1)) camMur++;
  if (x < -6 || x > 10 || z < -5 || z > 5) dehors++;
}
verifier('8 min de marche au hasard : aucun meuble traversé', penetr < 0.03 && !dehors, `pénétration max ${(penetr * 100).toFixed(1)} cm`);
verifier('La caméra n’est jamais dans un mur', camMur === 0, `${marche.length} positions`);
verifier('Le passage vers la cuisine est praticable', marche.some(([x]) => x > 6.6));

// panneaux
await presser(p, 'rond');
await aller(p, -2.0, -2.3, -3.5, -2.5);
await sim(p, 0.5);
verifier('Le panneau du sapin s’ouvre de près', (await ouvert(p)) === 'sapin');
await p.waitForTimeout(400);
const part = await p.evaluate(() => { const r = document.querySelector('#panneau').getBoundingClientRect(); return (r.width * r.height) / (innerWidth * innerHeight); });
verifier('Panneau ≤ 35 % de l’écran', part > 0 && part <= 0.35, `${Math.round(part * 100)} %`);
await presser(p, 'croix');
await sim(p, 1);
verifier('Croix ferme et le panneau ne revient pas', (await ouvert(p)) === null);

// canapé
await aller(p, -2.55, 0.6, -1.8, 0.6);
await sim(p, 0.4);
const c0 = await ouvert(p);
await presser(p, 'carre');
await sim(p, 1.2);
verifier('S’asseoir sur le canapé', await p.evaluate(() => window.__salon.joueur.assis), c0);
await presser(p, 'rond');
await sim(p, 1);
verifier('Se relever', await p.evaluate(() => !window.__salon.joueur.assis));

// une transition de caméra tourne progressivement, sans saut
const saut = await p.evaluate(() => {
  const s = window.__salon, c = s.camera.camera;
  s.camera.transition();
  s.camera.lacet += 1.2;
  let max = 0, q = c.quaternion.clone();
  for (let i = 0; i < 60; i++) { s.simuler(1 / 30); max = Math.max(max, q.angleTo(c.quaternion)); q = c.quaternion.clone(); }
  return max;
});
verifier('Transition de caméra sans saut', saut < 0.25, `${saut.toFixed(2)} rad par image au plus`);

// train
await aller(p, -1.2, -0.9, -1.85, -1.35);
await sim(p, 0.4);
const av = await p.evaluate(() => window.__salon.monde.train.marche);
await presser(p, 'carre');
const ecart = await p.evaluate(() => { const s = window.__salon, t = s.monde.train.marche; for (let i = 0; i < 90 && s.monde.train.marche === t; i++) s.simuler(1 / 30); let m; window.__salon.avatar.objet.traverse((o) => { if (o.isBone && o.name === 'RightHand') m = o; }); const v = m.getWorldPosition(window.__salon.joueur.pos.clone()); return Math.hypot(v.x + 1.88, v.y - 0.97, v.z + 1.35); });
verifier('La main touche le levier du train', ecart < 0.22, `poignet à ${Math.round(ecart * 100)} cm`);
await sim(p, 0.5);
verifier('Le bouton du train marche/arrêt', (await ouvert(p)) === 'train' && (await p.evaluate(() => window.__salon.monde.train.marche)) === !av);
await sim(p, 3);
const v1 = await p.evaluate(() => window.__salon.monde.train.vitesse);
await presser(p, 'carre');
await sim(p, 6);
const v2 = await p.evaluate(() => window.__salon.monde.train.vitesse);
verifier('Le train roule puis s’arrête', Math.max(v1, v2) > 0.1 && Math.min(v1, v2) < 0.01, `${v1.toFixed(2)} puis ${v2.toFixed(2)}`);

// vœux
const ecrire = async (t) => {
  await aller(p, -4.25, 1.2, -3.4, 1.2);
  await presser(p, 'rond');
  await aller(p, 2, 2, 3, 2);
  await sim(p, 0.2);
  await aller(p, -4.25, 1.2, -3.4, 1.2);
  await sim(p, 0.4);
  await presser(p, 'carre');
  await p.locator('dialog textarea').fill(t);
  await p.getByRole('button', { name: 'Prendre la carte' }).tap();
  await p.waitForTimeout(300);
  await sim(p, 0.2);
};
await ecrire('Une année de santé et de paix. '.repeat(8));
verifier('Vœu limité à 140 caractères', await p.evaluate(() => window.__salon.voeux.liste[0]?.texte.length <= 140));
verifier('La carte est dans les mains', await p.evaluate(() => !!window.__salon.voeux.enMain));
await aller(p, -2.0, -2.0, -3.5, -2.5);
await sim(p, 0.5);
verifier('Une place libre du sapin est proposée', /^place-/.test(await ouvert(p)), await ouvert(p));
await presser(p, 'carre');
await sim(p, 1);
await p.waitForTimeout(300);
const place = await p.evaluate(() => window.__salon.voeux.liste[0].emplacement);
verifier('Le vœu est accroché', place !== null, `place ${place + 1}`);
await sim(p, 0.5);
verifier('On relit le vœu de près', (await ouvert(p)) === `voeu-${place}`);
await presser(p, 'carre');
await p.locator('dialog textarea').fill('Vœu modifié');
await p.locator('dialog .ok').tap();
await p.waitForTimeout(300);
await p.reload();
await pret(p);
await figer(p);
let l = await p.evaluate(() => window.__salon.voeux.liste);
verifier('Vœu modifié et place gardés après rechargement', l.length === 1 && l[0].texte === 'Vœu modifié' && l[0].emplacement === place, JSON.stringify(l.map((v) => [v.texte, v.emplacement])));
verifier('Prénom gardé après rechargement', (await p.locator('#entree input').inputValue()) === 'Teddy');
await p.getByRole('button', { name: 'Continuer' }).tap();
await p.waitForTimeout(300);
await sim(p, 1);
verifier('« Continuer » reprend le même avatar', (await porte()) === ['corps', 'visage', 'cheveux-3', 'chaussures-3', 'haut-2', 'short-1'].sort().join(' ') && (await p.evaluate(() => window.__salon.reglages.look.peau)) === 'dore');
// garde-robe : annuler puis garder
await p.locator('[aria-label="Réglages"]').tap();
await p.locator('[data-m=garde-robe]').tap();
await prendre('tenue', 3);
await p.waitForTimeout(1500);
await p.locator('.annuler').tap();
await p.waitForTimeout(500);
const annule = /haut-2/.test(await porte());
await p.locator('[aria-label="Réglages"]').tap();
await p.locator('[data-m=garde-robe]').tap();
await prendre('tenue', 3);
await p.waitForTimeout(1500);
await p.locator('.valider').tap();
await p.waitForTimeout(500);
await sim(p, 0.5);
verifier('Réglages > Garde-robe : annuler, puis garder un nouveau look', annule && /haut-3/.test(await porte()) && (await p.evaluate(() => JSON.parse(localStorage['minuit-au-salon.reglages']).look.tenue === 3 && !window.__salon.controles.bloque)));

// sauvegarde : exporter, effacer, importer
const reglages = async () => { await p.locator('[aria-label="Réglages"]').tap(); await p.waitForTimeout(300); };
await reglages();
const [tl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exporter' }).tap()]);
const fichier = join(tmpdir(), 'salon-sauvegarde.json');
await tl.saveAs(fichier);
verifier('Exporter donne un fichier avec le vœu', readFileSync(fichier, 'utf8').includes('Vœu modifié'));
await p.locator('[data-m=effacer]').tap();
await p.waitForTimeout(200);
await Promise.all([p.waitForNavigation(), p.locator('[data-m=effacer]').tap()]);
await pret(p);
await figer(p);
verifier('Tout effacer (après confirmation)', await p.evaluate(() => window.__salon.voeux.liste.length === 0 && !document.querySelector('#entree input').value));
await p.locator('#entree input').fill('Teddy');
await p.locator('#f-entree [type=submit]').tap();
await p.waitForTimeout(500);
await p.locator('.valider').tap();
await p.waitForTimeout(300);
await reglages();
await p.locator('dialog input[type=file]').setInputFiles(fichier);
await p.waitForTimeout(600);
verifier('Importer restaure le vœu', await p.evaluate(() => window.__salon.voeux.liste[0]?.texte === 'Vœu modifié'));
verifier('Importer restaure aussi l’avatar', await attendre(['corps', 'visage', 'cheveux-3', 'chaussures-3', 'haut-3', 'short-1'].sort().join(' ')));
if (await p.locator('dialog .fermer').count()) await p.locator('dialog .fermer').tap();
await presser(p, 'triangle');
await p.locator('[data-a=supprimer]').tap();
await p.locator('[data-a=supprimer]').tap();
await p.waitForTimeout(200);
verifier('Supprimer un vœu depuis « Mes vœux »', await p.evaluate(() => window.__salon.voeux.liste.length === 0));
await p.locator('dialog .fermer').tap();
await sim(p, 0.2);

// Instagram
const insta = await p.evaluate(() => { const a = document.querySelector('a[href*="instagram"]'); return [a.href, a.target]; });
verifier('Icône Instagram, nouvel onglet', insta[0] === 'https://www.instagram.com/_teddy_flex' && insta[1] === '_blank');
await aller(p, 0.98, 4.1, 0.98, 5);
await sim(p, 0.5);
verifier('Plaque « Contacter Teddy » près de la porte', (await ouvert(p)) === 'teddy');
await tel.route(/instagram\.com/, (r) => r.fulfill({ body: 'ok' }));
const [onglet] = await Promise.all([tel.waitForEvent('page'), p.evaluate(() => window.__salon.presser('carre'))]);
await onglet.waitForURL(/instagram/).catch(() => {});
verifier('La plaque ouvre Instagram', onglet.url().startsWith('https://www.instagram.com/_teddy_flex'), onglet.url());
await onglet.close();

// compte à rebours : veille de 7 h
const veille = await p.evaluate(() => {
  const s = window.__salon, vrai = Date.now, t0 = vrai(), a = s.horloge.cible - s.horloge.maintenant();
  Date.now = () => vrai() + 7 * 3600e3;
  s.simuler(0.05);
  const b = s.horloge.cible - s.horloge.maintenant();
  const r = s.horloge.reste();
  Date.now = vrai;
  return [a - b - (vrai() - t0), r.jours * 864e5 + r.heures * 36e5 + r.minutes * 6e4 + r.secondes * 1e3 - b];
});
verifier('Compte à rebours exact après 7 h de veille', Math.abs(veille[0] - 7 * 3600e3) < 50 && Math.abs(veille[1]) <= 1000);

// final, à la vraie seconde
await p.evaluate(() => { const s = window.__salon; s.horloge.simuler(s.horloge.cible - 400); s.changementDate(); s.simuler(0.01); });
const avant = await p.evaluate(() => [window.__salon.final.enCours, window.__salon.monde.sapin.etoileAllumee]);
await p.waitForTimeout(700);
await p.evaluate(() => window.__salon.simuler(1 / 30));
verifier('Le final part à zéro, pas avant', !avant[0] && avant[1] === 0 && (await p.evaluate(() => window.__salon.final.enCours)));
await sim(p, 2);
const nuit = await p.evaluate(() => window.__salon.final.maison);
verifier('La lumière baisse en 2 s', nuit < 0.15, nuit.toFixed(2));
await sim(p, 7.5);
const e1 = await p.evaluate(() => window.__salon.monde.sapin.etoileAllumee);
await sim(p, 1.5);
const e2 = await p.evaluate(() => window.__salon.monde.sapin.etoileAllumee);
verifier('L’étoile s’allume après les 8 s de vol', e1 === 0 && e2 > 0.9);
await sim(p, 2);
await p.waitForTimeout(200);
const texte = await p.evaluate(() => document.querySelector('#annonce').textContent.replace(/\s+/g, ' '));
verifier('« Bonne année 2027 » s’affiche', /Bonne année/i.test(texte) && /2027/.test(texte), texte.trim());
await sim(p, 26);
verifier('Le jeu reprend après le final', await p.evaluate(() => !window.__salon.final.enCours && !window.__salon.controles.bloque));
await aller(p, -2.0, -2.3, -3.5, -2.5);
await sim(p, 0.5);
if ((await ouvert(p)) !== 'sapin') { await presser(p, 'croix'); await sim(p, 0.3); }
verifier('« Revoir le final » après minuit', await p.evaluate(() => /Revoir le final/.test(document.querySelector('#panneau').textContent)), await ouvert(p));
await presser(p, 'carre');
await sim(p, 0.2);
verifier('Le final se relance', await p.evaluate(() => window.__salon.final.enCours));
await p.evaluate(() => { const s = window.__salon; s.horloge.heureReelle(); s.changementDate(); });

// budget de rendu
for (const q of ['leger', 'moyen', 'ultra']) {
  const b = await p.evaluate((q) => {
    const s = window.__salon, r = [0, 0];
    s.rendu.auto = false;
    s.rendu.choisir(q);
    s.horloge.simuler(s.horloge.cible + 60e3);
    s.changementDate();
    for (const [x, z, l] of [[0, 3.8, 0], [5, -4, 2.5], [5, 4, 0.9], [-1.3, 3, 0.3], [8.5, 0.5, 1.5]]) {
      s.joueur.placer(x, z, l + Math.PI);
      s.camera.lacet = l;
      for (let i = 0; i < 30; i++) s.simuler(1 / 30);
      s.rendu.rendre(0.03);
      r[0] = Math.max(r[0], s.rendu.appels);
      r[1] = Math.max(r[1], s.rendu.triangles);
    }
    return r;
  }, q);
  verifier(`Niveau ${q} : < 150 appels de dessin`, b[0] < 150, `${b[0]} appels, ${Math.round(b[1] / 1000)} k triangles au pire`);
  if (q === 'leger') verifier('Niveau léger : environ 300 k triangles', b[1] < 330e3);
}
await p.close();

// ---------------------------------------------------------------- mode normal et ordinateur
const ordi = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
p = await ouvrir(ordi, '');
await pret(p);
verifier('Sans ?test=1 : aucun outil de test accessible', await p.evaluate(() => !('__salon' in window)));
await p.close();
p = await ouvrir(ordi);
await pret(p);
await figer(p);
await p.locator('#entree input').fill('Teddy');
await p.keyboard.press('Enter');
await p.waitForTimeout(500);
await p.locator('.valider').click();
await p.waitForTimeout(300);
await p.keyboard.down('KeyW');
await sim(p, 1.5);
await p.keyboard.up('KeyW');
verifier('Clavier : le personnage avance', (await p.evaluate(() => window.__salon.joueur.pos.z)) < 3);
await p.setViewportSize({ width: 844, height: 390 });
await p.waitForTimeout(200);
await aller(p, -2.0, -2.3, -3.5, -2.5);
await sim(p, 0.5);
await p.waitForTimeout(400);
const pp = await p.evaluate(() => { const r = document.querySelector('#panneau').getBoundingClientRect(); return [(r.width * r.height) / (innerWidth * innerHeight), r.bottom <= innerHeight && r.top >= 0]; });
verifier('Paysage : panneau visible, ≤ 35 %', pp[1] && pp[0] <= 0.35, `${Math.round(pp[0] * 100)} %`);

verifier('Aucune erreur dans la console', erreurs.length === 0, erreurs.slice(0, 4).join(' | '));
await nav.close();
serveur.close();
console.log(`\n${total - rates} / ${total} vérifications réussies`);
process.exit(rates ? 1 : 0);
