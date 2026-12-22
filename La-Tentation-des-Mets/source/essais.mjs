// Essais du site dans un vrai navigateur : node essais.mjs [partie...] ; sans argument, toutes les parties.
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { SITE, navigateur, pause, placer, servir, visiter } from './navigateur.mjs';

// Téléphones, pliables, tablettes et ordinateurs, debout et couchés ; la seconde ligne tient compte des barres du navigateur, qui réduisent la hauteur
const FORMATS = `280x653 320x568 344x882 360x640 360x740 360x800 375x667 375x812 390x844 393x852 412x915 430x932 540x720 568x320 640x360 667x375 740x360 812x375 844x390 915x412 932x430
  280x520 320x460 344x740 360x512 360x620 360x660 375x553 375x635 390x664 393x659 412x732 430x740 568x232 640x280 667x331 740x280 812x325 844x340 915x330 932x370
  744x1133 768x1024 810x1080 820x1180 834x1194 884x1104 1024x1366 1024x600 1024x768 1080x810 1133x744 1180x820 1194x834 1366x1024
  1280x600 1280x720 1366x625 1366x768 1440x900 1536x730 1920x950 1920x1080 2560x1440 3440x1440`.split(/\s+/).map((t) => t.split('x').map(Number));
// À la place de la scène 3D, un module qui ne dessine rien : la page se comporte de la même façon, sans le temps de calcul
const SCENE_VIDE = `export class Monde { constructor(v) { this.v = v; this.taille(); } taille() { this.l = this.v.clientWidth; this.h = this.v.clientHeight; }
  async charger() {} async preparer() {} async chargerPhotos() {} portesA() {} poser() {} rendre() {} alleger() {} viser() { return -1; } }`;
const sansDessin = (f, d) => (f === 'monde.js' ? SCENE_VIDE : d);

let echecs = 0;
function dire(ok, texte, detail = '') { if (!ok) echecs++; console.log(ok ? '  ok   ' : '  ÉCHEC', texte, ok ? '' : detail); }

/** Dans la page : défauts de mise en page à ce format. */
async function mesurer(sans3d) {
  const fautes = new Set(), R = document.documentElement, H = innerHeight, boite = (e) => e.getBoundingClientRect();
  const image = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const visible = (e) => getComputedStyle(e).visibility !== 'hidden' && boite(e).width > 0;
  const nom = (e) => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30);
  const lignes = (e) => {
    const g = document.createRange(), bas = []; if (e.querySelector('small')) g.selectNode(e.firstChild); else g.selectNodeContents(e);
    for (const c of g.getClientRects()) if (c.width > 1 && !bas.some((y) => Math.abs(y - c.bottom) < 6)) bas.push(c.bottom);
    return bas.length;
  };
  const controler = () => {
    if (R.scrollWidth > R.clientWidth) fautes.add('la page déborde sur le côté');
    for (const e of document.querySelectorAll('main *, .barre *')) if (!e.closest('svg, .sapin, .grille') && visible(e) && (boite(e).right > innerWidth + 1 || boite(e).left < -1)) fautes.add(`hors de l'écran : ${nom(e)}`);
    for (const e of document.querySelectorAll('.bouton.grand span, .barre nav a, .onglets button, .prix dd, .prix-seul, .marque span, .jours dt, .jours dd')) if (visible(e) && lignes(e) > (e.querySelector('br') ? 2 : 1)) fautes.add(`passe à la ligne : ${nom(e)}`);
  };
  scrollTo(0, 0); await image(); const b = boite(document.querySelector('#accueil [data-reserver]'));
  if (b.top < 0 || b.bottom > H) fautes.add('« Réserver / Commander » n’est pas sur le premier écran');
  for (const o of document.querySelectorAll('[role=tab]')) { o.click(); await image(); controler(); }
  // Textes fixes pendant que la caméra avance : entiers entre les deux barres ; sur un écran très bas, lisibles en défilant
  if (!sans3d) for (const s of document.querySelectorAll('.etape:not(.longue)')) {
    const texte = s.querySelector('.texte'), nav = document.querySelector('.barre nav'), y = boite(s).top + scrollY, y1 = y + s.offsetHeight - H;
    const vue = async (S) => { scrollTo(0, S); await image(); return { haut: boite(texte).top >= boite(document.querySelector('.marque')).bottom - 1, bas: boite(texte).bottom <= (visible(nav) && boite(nav).top > H / 2 ? boite(nav).top : H) + 1 }; };
    const debut = await vue(y + 1), milieu = await vue((y + y1) / 2), fin = await vue(y1);
    if (!debut.haut || !fin.bas) fautes.add(`texte impossible à lire en entier : ${s.id}`); else if (H >= 280 && !(milieu.haut && milieu.bas)) fautes.add(`texte caché par une barre : ${s.id}`);
  }
  return [...fautes];
}

/** Dans la page : le titre d'une section, après un clic dans le menu, est-il entier entre les barres ? */
function titreVisible(id) {
  const t = document.querySelector(`#${id} h2`).getBoundingClientRect(), n = document.querySelector('.barre nav').getBoundingClientRect();
  return t.top >= document.querySelector('.marque').getBoundingClientRect().bottom - 2 && t.bottom <= (n.top > innerHeight / 2 ? n.top : innerHeight);
}

/** Dans la page : section et étape du parcours, indépendantes de la taille de l'écran. */
function lieu() {
  const P = [...document.querySelectorAll('.etape')].filter((e) => e.offsetHeight).map((e) => { const y = e.getBoundingClientRect().top + scrollY, [a, b] = e.dataset.t.split(' ').map(Number); return { id: e.id, a, b, y, y1: Math.max(y, y + e.offsetHeight - innerHeight) }; });
  const S = scrollY; let i = P.length - 1; while (i && S < P[i].y - 2) i--; const p = P[i], q = P[i + 1];   // 2 px : arrondis du navigateur
  return { id: p.id, t: S <= p.y1 ? p.a + (p.b - p.a) * (S - p.y) / Math.max(1, p.y1 - p.y) : q ? p.b + (q.a - p.b) * (S - p.y1) / (q.y - p.y1) : p.b };
}
/** Laisse la page se replacer : quelques images, puis le second placement prévu après une rotation. */
const repos = async (p) => { await p.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 6 ? r() : requestAnimationFrame(f)); f(); })); await pause(450); };

const PARTIES = {
  /** Mise en page et liens du menu, à tous les formats, avec et sans 3D. */
  async page(nav) {
    const s = await servir(sansDessin);
    for (const sans3d of [false, true]) {
      let justes = 0;
      for (const [l, h] of FORMATS) {
        const p = await visiter(nav, s.url, { l, h, sans3d }); await p.addStyleTag({ content: '*{transition:none!important;animation:none!important}' }); const F = await p.evaluate(mesurer, sans3d);
        for (const id of ['carte', 'photos', 'infos']) { await p.evaluate((id) => { scrollTo(0, innerHeight * 2); document.querySelector(`.barre nav a[href="#${id}"]`).click(); }, id); await p.waitForFunction(() => !document.querySelector('.rideau.ferme')); if (!await p.evaluate(titreVisible, id)) F.push(`titre caché après le lien « ${id} »`); }
        F.push(...p.erreurs); await p.close(); if (F.length) dire(false, `${l}x${h}${sans3d ? ' sans 3D' : ''}`, F.join(' | ')); else justes++;
      }
      dire(justes === FORMATS.length, `${sans3d ? 'sans 3D' : 'avec la 3D'} : ${justes} formats justes sur ${FORMATS.length}`);
    }
    s.fermer();
  },

  /** Un clic dans le menu pendant le chargement de la 3D mène au bon endroit ; le bouton Retour ramène là où l'on était. */
  async liens(nav) {
    const s = await servir((f, d) => (f === 'monde.js' ? SCENE_VIDE.replace('charger() {}', 'charger() { await new Promise((r) => setTimeout(r, 2500)); }') : d));
    for (const [l, h] of [[390, 844], [844, 390], [1280, 720]]) {
      const lien = (id) => p.evaluate((id) => document.querySelector(`.barre nav a[href="#${id}"]`).click(), id), arrivee = async () => { await p.waitForFunction(() => !document.querySelector('.rideau.ferme')); await pause(500); return p.evaluate(() => scrollY); };
      const p = await visiter(nav, s.url, { l, h, avant: () => addEventListener('load', () => setTimeout(() => { window.tot = !document.documentElement.classList.contains('pret'); document.querySelector('.barre nav a[href="#carte"]').click(); }, 600)) }); await arrivee();
      dire(await p.evaluate(() => window.tot) && await p.evaluate(titreVisible, 'carte'), `${l}x${h} : clic pendant le chargement`);
      const ecarts = []; for (const r of ['salle+.4', 'carte+.6', 'photos+1.2']) { await placer(p, r); await pause(300); const avant = await p.evaluate(() => scrollY); await lien('infos'); const infos = await arrivee(); await p.goBack(); const apres = await arrivee(); if (infos === avant || Math.abs(apres - avant) > 2) ecarts.push(`${r} : ${avant} -> ${infos} -> ${apres}`); }
      dire(!ecarts.length, `${l}x${h} : le bouton Retour rend l’endroit exact`, ecarts.join(' | ')); await p.close();
    }
    s.fermer();
  },

  /** Les contenus de fêtes disparaissent une fois passés. */
  async dates(nav) {
    const s = await servir(sansDessin);
    for (const [date, attendu] of [['2026-12-22', 'semaine, menu du 31, 31 décembre, jour 2026-12-22'], ['2026-12-28', 'menu du 31, 31 décembre'], ['2027-01-01', 'Soir']]) {
      const p = await visiter(nav, s.url, { l: 1280, h: 720, date });
      const vu = await p.evaluate(() => { const $ = (q) => document.querySelector(q), j = $('.jour-meme'); return [$('#semaine') && 'semaine', $('#m-fete') && 'menu du 31', $('[role=tab][aria-selected=true]').textContent.trim().replace(/\s/g, ' '), j && `jour ${j.dataset.jour}`, $('.habituels').offsetHeight ? '' : 'horaires habituels absents'].filter(Boolean).join(', '); });
      dire(vu === attendu, `le ${date} : ${attendu}`, vu); await p.close();
    }
    s.fermer();
  },

  /** Les quatre menus, au doigt ou à la souris, puis au clavier. */
  async carte(nav) {
    const s = await servir(sansDessin);
    for (const [l, h] of [[390, 844], [1280, 720]]) {
      const p = await visiter(nav, s.url, { l, h, date: '2026-12-22' }), vus = []; await placer(p, 'carte');
      const noter = async () => vus.push(await p.evaluate(() => `${document.querySelector('[role=tab][aria-selected=true]').id.slice(2)}=${[...document.querySelectorAll('[role=tabpanel]')].filter((e) => !e.hidden).map((e) => e.id.slice(2))}`));
      for (const o of ['soir', 'midi', 'tentation', 'fete']) { await p.click(`#o-${o}`); await noter(); }
      for (const t of ['ArrowRight', 'ArrowLeft', 'ArrowLeft']) { await p.keyboard.press(t); await noter(); }
      const attendu = ['soir', 'midi', 'tentation', 'fete', 'soir', 'fete', 'tentation'].map((m) => `${m}=${m}`).join(' '); dire(vus.join(' ') === attendu, `${l}x${h} : un seul menu affiché, le bon, à chaque clic et à chaque flèche`, vus.join(' ')); await p.close();
    }
    s.fermer();
  },

  /** Les trois boutons appellent, ou ouvrent WhatsApp si un numéro est inscrit. */
  async reservation(nav) {
    for (const numero of ['', '33612345678']) {
      const s = await servir((f, d) => (f === 'index.html' ? d.toString().replace(/data-whatsapp="\d*"/, `data-whatsapp="${numero}"`) : sansDessin(f, d))), p = await visiter(nav, s.url, { l: 390, h: 844 });
      const liens = await p.$$eval('[data-reserver]', (l) => l.map((a) => a.href)), debut = numero ? `https://wa.me/${numero}?text=Bonjour` : 'tel:+33298852272';
      dire(liens.length === 3 && liens.every((u) => u.startsWith(debut)), `${numero ? 'avec' : 'sans'} numéro WhatsApp : ${debut}`, liens.join(' ')); await p.close(); s.fermer();
    }
  },

  /** Visionneuse : ouverture, flèches, glissement du doigt, fermeture et retour sur la photo. */
  async photos(nav) {
    const s = await servir();
    for (const [l, h] of [[390, 844], [844, 390], [1280, 720]]) {
      const p = await visiter(nav, s.url, { l, h, sans3d: true }), vus = [], a = await p.$('#grille a'), tactile = l < 1200;
      const noter = async () => { await pause(600); vus.push(await p.evaluate(() => { const v = document.querySelector('#visionneuse'), i = v.querySelector('img'); return v.open ? `${v.querySelector('.rang').textContent}${i.complete && i.naturalWidth ? '' : ' (vide)'}` : `fermée${document.activeElement === document.querySelector('#grille a') ? '' : ', mauvais retour'}`; })); };
      await a.scrollIntoView(); await (tactile ? a.tap() : a.click()); await noter();
      if (tactile) { const y = h / 2; await p.touchscreen.touchStart(l * .8, y); for (const k of [.6, .4, .2]) await p.touchscreen.touchMove(l * k, y); await p.touchscreen.touchEnd(); } else await p.keyboard.press('ArrowRight');
      await noter(); for (const t of ['ArrowLeft', 'ArrowLeft', 'Escape']) { await p.keyboard.press(t); await noter(); }
      dire(vus.join(', ') === '1 sur 14, 2 sur 14, 1 sur 14, 14 sur 14, fermée', `${l}x${h} : ${vus.join(', ')}`); await p.close();
    }
    s.fermer();
  },

  /** Au mur de la salle 3D, un clic sur un cadre ouvre la photo de ce cadre. */
  async cadres(nav) {
    const ids = [...fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').matchAll(/data-id="(p\d+)"/g)].map((m) => ({ id: m[1] }));
    const s = await servir(), p = await visiter(nav, `${s.url}scene.html#${encodeURIComponent(JSON.stringify(ids))}`, { l: 960, h: 540, tactile: false });
    for (const [nom, pos, vers, d] of [['mur, début', [1.55, 8.35, 1.54], [4.9, 8.55, 1.5], .27], ['mur, fin', [1.55, 10.35, 1.54], [4.9, 10.2, 1.5], .27], ['photos de la salle', [2.1, 9.75, 1.58], [2.45, 12.4, 1.6], .2]]) {
      const r = await p.evaluate((pos, vers, d) => {
        voir({ p: pos, r: vers, f: 58, d: [0, d] }); let justes = 0, faux = 0;
        for (const c of m.cadres) { c.geometry.computeBoundingBox(); const v = c.geometry.boundingBox.getCenter(c.position.clone()).applyMatrix4(c.matrixWorld).project(m.camera); if (Math.abs(v.x) > .98 || Math.abs(v.y) > .98 || v.z > 1) continue; if (m.viser((v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2) === c.userData.photo) justes++; else faux++; }
        return { justes, faux };
      }, pos, vers, d); dire(r.justes > 1 && !r.faux, `${nom} : ${r.justes} cadres justes`, `${r.faux} faux`);
    }
    await p.close(); const q = await visiter(nav, s.url, { l: 960, h: 540, tactile: false }); await placer(q, 'photos+.8'); await pause(4000);
    let x = 300; for (; x < 700; x += 25) { await q.mouse.move(x, 150); await pause(120); if (await q.$eval('#vue', (v) => v.style.cursor === 'zoom-in')) break; }   // le curseur signale un cadre
    await q.mouse.click(x, 150); await pause(800); dire(x < 700 && await q.$eval('#visionneuse', (v) => v.open), 'dans la visite, un clic sur une photo l’ouvre en grand'); dire(!q.erreurs.length, 'aucune erreur', q.erreurs.join(' | ')); await q.close(); s.fermer();
  },

  /** En tournant l'appareil, le visiteur reste au même endroit de la visite. */
  async rotation(nav) {
    for (const [nom, modifier, sans3d, l, h] of [['visite 3D', undefined, false, 390, 844], ['tablette', sansDessin, false, 820, 1180], ['sans 3D', undefined, true, 390, 844]]) {
      const s = await servir(modifier), p = await visiter(nav, s.url, { l, h, sans3d }), faux = []; let n = 0;
      for (const r of ['facade+.2', 'bar+.3', 'bar+1', 'salle+.4', 'carte+.5', 'photos+.5', 'photos+1.4', 'avis+.4', 'infos+.1']) {
        const lieux = []; await placer(p, r); await repos(p); lieux.push(await p.evaluate(lieu));
        for (const [w, k] of [[h, l], [l, h]]) { await p.setViewport({ width: w, height: k, isMobile: true, hasTouch: true }); await repos(p); lieux.push(await p.evaluate(lieu)); }
        n++; if (lieux.some((x) => x.id !== lieux[0].id || Math.abs(x.t - lieux[0].t) > .02)) faux.push(`${r} ${JSON.stringify(lieux)}`);
      }
      dire(!faux.length, `${nom} : place gardée ${n - faux.length} fois sur ${n}`, faux.join(' | ')); await p.close(); s.fermer();
    }
  },

  /** Zoom à deux doigts : sur iPhone, innerWidth suit le zoom. La page ne doit pas repartir en arrière. */
  async zoom(nav) {
    const s = await servir(), p = await visiter(nav, s.url, { l: 390, h: 844, sans3d: true, avant: () => { for (const [n, c] of [['innerWidth', 'width'], ['innerHeight', 'height']]) Object.defineProperty(window, n, { get: () => Math.round(visualViewport[c]) }); } });
    await placer(p, 'facade'); const c = await p.createCDPSession(); await c.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.6 }); await pause(400);
    await p.evaluate(() => scrollTo(0, document.querySelector('#carte').getBoundingClientRect().top + scrollY + 60)); await pause(400); const avant = await p.evaluate(() => scrollY);
    await p.evaluate(() => document.querySelector('#o-midi').click()); await pause(900); const apres = await p.evaluate(() => scrollY); dire(Math.abs(apres - avant) < 140, 'changer de menu après un zoom laisse le visiteur sur la carte', `${avant} -> ${apres}`); await p.close(); s.fermer();
  },

  /** Sur un appareil lent, la définition de l'image baisse toute seule. La cadence est simulée : l'essai ne dépend pas de la vitesse de la machine. */
  async lent(nav) {
    const s = await servir((f, d) => (f === 'monde.js' ? SCENE_VIDE.replace('alleger() {}', "alleger() { this.v.dataset.allege = 'oui'; }") : d));
    for (const [nom, delais, attendu] of [['cadence normale', [0], false], ['un seul à-coup', [...Array(150).fill(0), 700, ...Array(600).fill(0)], false], ['une image toutes les 70 ms', [55], true], ['trois images rapides, puis un blocage', [0, 0, 0, 500], true]]) {
      const p = await visiter(nav, s.url, { l: 800, h: 450, tactile: false, avant: `{ const image = requestAnimationFrame, delais = ${JSON.stringify(delais)}; let n = 0; window.requestAnimationFrame = (f) => (delais[n++ % delais.length] ? setTimeout(() => image(f), delais[(n - 1) % delais.length]) : image(f)); }` });
      await pause(1600); for (let i = 0; i < 24; i++) { await p.evaluate((i) => scrollTo(0, innerHeight * (.4 + i * .35)), i); await pause(400); }
      dire(await p.$eval('#vue', (v) => v.dataset.allege === 'oui') === attendu, `${nom} : définition ${attendu ? 'réduite' : 'gardée'}`); await p.close();
    }
    s.fermer(); const t = await servir(), p = await visiter(nav, `${t.url}scene.html`, { l: 800, h: 450, densite: 2, tactile: false }), [a, b] = await p.evaluate(() => { const v = document.querySelector('canvas'), a = v.width; m.alleger(); return [a, v.width]; });
    dire(a === 1600 && b < a, `image de ${a} px de large réduite à ${b}`); await p.close(); t.fermer();
  },

  /** Le téléphone reprend la carte graphique, puis la rend : l'image revient, identique. */
  async panne(nav) {
    const s = await servir(), p = await visiter(nav, s.url, { l: 640, h: 400, tactile: false }), pixels = async () => sharp(await p.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer();
    await placer(p, 'salle'); await pause(5000); const a = await pixels();
    await p.evaluate(() => { window.perte = document.querySelector('#vue').getContext('webgl2').getExtension('WEBGL_lose_context'); window.perte.loseContext(); }); await pause(1200); const repli = await p.evaluate(() => !document.documentElement.classList.contains('pret'));
    await p.evaluate(() => window.perte.restoreContext()); await p.waitForSelector('html.pret', { timeout: 200000 }); await pause(6000); const b = await pixels(); let e = 0; for (let i = 0; i < a.length; i++) e += Math.abs(a[i] - b[i]);
    dire(repli && e / a.length < .5, 'image de la façade pendant la coupure, puis visite identique', `écart ${(e / a.length).toFixed(2)}`); await p.close(); s.fermer();
  },

  /** Sans carte graphique, la page reste sans 3D, avec les photos en grille. */
  async logiciel() {
    const s = await servir();
    for (const [nom, options] of [['rendu par le processeur', ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']], ['WebGL absent', ['--disable-gpu']]]) {
      const n = await navigateur(options), p = await n.newPage(); await p.goto(s.url); await pause(1500);
      const v = await p.evaluate(() => ({ en3d: document.documentElement.classList.contains('en3d'), grille: document.querySelector('#grille').offsetHeight > 0 })); dire(!v.en3d && v.grille, `${nom} : version sans 3D`, JSON.stringify(v)); await n.close();
    }
    s.fermer();
  },
};

const choix = process.argv.slice(2), inconnu = choix.find((c) => !PARTIES[c]); if (inconnu) { console.log(`Partie inconnue : ${inconnu}. Parties : ${Object.keys(PARTIES).join(', ')}`); process.exit(1); }
const nav = await navigateur();
for (const [nom, essai] of Object.entries(PARTIES)) if (!choix.length || choix.includes(nom)) { console.log(nom); await essai(nav); }
await nav.close(); console.log(echecs ? `${echecs} échec(s)` : 'Tout est juste'); process.exitCode = echecs ? 1 : 0;
