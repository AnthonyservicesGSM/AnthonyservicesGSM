// La Tentation des Mets : la page défile, la caméra avance dans le restaurant.
import { creerParcours, lisse } from './parcours.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const racine = document.documentElement, calme = matchMedia('(prefers-reduced-motion: reduce)');
const PHOTOS = $$('#grille li').map((li) => {
  const a = $('a', li), img = $('img', li); return { id: li.dataset.id, grand: a.getAttribute('href'), l: +a.dataset.l, h: +a.dataset.h, cadre: img.getAttribute('src'), legende: img.alt };
});

/* ---------- Réservation : appel, ou WhatsApp si un numéro est renseigné dans index.html ---------- */
const wa = (racine.dataset.whatsapp || '').replace(/\D/g, '');
if (wa) for (const a of $$('[data-reserver]')) {
  const tel = a.href, petit = $('small', a); a.href = `https://wa.me/${wa}?text=${encodeURIComponent('Bonjour, je souhaite réserver ou commander à La Tentation des Mets.')}`; a.target = '_blank'; a.rel = 'noopener';
  $('svg path', a).setAttribute('d', 'M12 3.4a8.6 8.6 0 0 0-7.4 12.9l-1.2 4.3 4.4-1.1A8.6 8.6 0 1 0 12 3.4ZM8.3 10.6h7.4M8.3 13.8h4.6');
  if (petit) { petit.textContent = 'sur WhatsApp'; a.insertAdjacentHTML('afterend', `<p class="plus">ou par téléphone&nbsp;: <a href="${tel}">02 98 85 22 72</a></p>`); }
}

/* ---------- Dates (heure de Brest) : jour en cours, contenus de fêtes retirés une fois passés ---------- */
const jour = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
$(`[data-jour="${jour}"]`)?.classList.add('jour-meme');
for (const e of $$('[data-fin]')) if (jour > e.dataset.fin) { const m = e.getAttribute('aria-controls'); if (m) document.getElementById(m).remove(); e.remove(); }
if (!$('#semaine')) { const [a, b] = $$('.horaires'); $('h3', b).remove(); a.append(...b.children); b.remove(); $('.pratique').classList.add('simple'); }

/* ---------- La carte ---------- */
const onglets = $$('[role=tab]');
function choisir(o, focus) {
  for (const x of onglets) { const on = x === o; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; }
  if (focus) o.focus();
}
onglets.forEach((o, i) => {
  o.addEventListener('click', () => {
    choisir(o); const p = $('.papier'), y = p.getBoundingClientRect().top; if (y < 0) scrollTo(0, scrollY + y - 24);
  });
  o.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); choisir(onglets[(i + d + onglets.length) % onglets.length], true); } });
});
choisir(onglets.find((o) => o.isConnected));

/* ---------- Visionneuse ---------- */
const vis = $('#visionneuse'), vImg = $('img', vis); let rang = 0, x0 = null;
function montrer(i) {
  rang = (i + PHOTOS.length) % PHOTOS.length; const p = PHOTOS[rang];
  vImg.src = p.grand; vImg.width = p.l; vImg.height = p.h; vImg.alt = p.legende; $('.legende', vis).textContent = p.legende; $('.rang', vis).textContent = `${rang + 1} sur ${PHOTOS.length}`;
  for (const d of [1, -1]) new Image().src = PHOTOS[(rang + d + PHOTOS.length) % PHOTOS.length].grand;
}
function ouvrir(i) { if (!vis.showModal) { location.href = PHOTOS[i].grand; return; } montrer(i); vis.showModal(); racine.style.overflow = 'hidden'; }
vis.addEventListener('close', () => { racine.style.overflow = ''; });
$('.avant', vis).addEventListener('click', () => montrer(rang - 1)); $('.apres', vis).addEventListener('click', () => montrer(rang + 1)); $('.fermer', vis).addEventListener('click', () => vis.close());
vis.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') montrer(rang + 1); if (e.key === 'ArrowLeft') montrer(rang - 1); });
vis.addEventListener('pointerdown', (e) => { x0 = e.isPrimary && !e.target.closest('button') ? e.clientX : null; });
vis.addEventListener('pointerup', (e) => {
  if (x0 === null) return; const d = e.clientX - x0; x0 = null;
  if (Math.abs(d) > 45) montrer(rang + (d < 0 ? 1 : -1)); else if (Math.abs(d) < 6 && e.target.tagName === 'FIGURE') vis.close();
});
vis.addEventListener('dragstart', (e) => e.preventDefault());
$('#ouvrir-photos').addEventListener('click', () => ouvrir(0));
$$('#grille a').forEach((a, i) => a.addEventListener('click', (e) => { e.preventDefault(); ouvrir(i); }));

/* ---------- Défilement -> étape de la visite ---------- */
const etapes = $$('.etape').map((s) => { const [a, b] = s.dataset.t.split(' ').map(Number); return { s, a, b, volet: $('.volet', s), feuille: $('.papier, .pratique', s) }; });
const liens = $$('.barre nav a[href^="#"]'), etat = creerParcours();
let plan = [], monde = null, tCible = 0, tCam = 0, vh = innerHeight, large = innerWidth, place = null, reprise = 0;
const regard = { x: 0, y: 0 }, vise = { x: 0, y: 0 }; let glisse = null;

function mesurer() {
  const ici = innerWidth !== large && place; vh = innerHeight; large = innerWidth;
  plan = etapes.filter((e) => e.s.offsetHeight).map((e) => {
    const r = e.s.getBoundingClientRect(), y = r.top + scrollY, f = e.feuille?.getBoundingClientRect();
    return { ...e, y, y1: Math.max(y, y + r.height - vh), f0: f ? f.top + scrollY : 0, f1: f ? f.bottom + scrollY : 0 };
  });
  if (ici) { const y = () => scrollTo(0, retrouver(ici)); y(); clearTimeout(reprise); reprise = setTimeout(y, 350); }   // deux fois : certains navigateurs déplacent la page après la rotation
  suivre();
}
/** Place dans la visite, indépendante de la taille de l'écran : le visiteur la garde quand il tourne son téléphone. */
function reperer(S) {
  let i = plan.length - 1; while (i && S < plan[i].y) i--; const p = plan[i], q = plan[i + 1];
  return { s: p.s, k: S <= p.y1 || !q ? Math.min(1, (S - p.y) / Math.max(1, p.y1 - p.y)) : 1 + (S - p.y1) / Math.max(1, q.y - p.y1) };
}
function retrouver({ s, k }) {
  const i = plan.findIndex((p) => p.s === s), p = plan[i], q = plan[i + 1]; if (!p) return scrollY;
  return k <= 1 || !q ? p.y + k * (p.y1 - p.y) : p.y1 + (k - 1) * (q.y - p.y1);
}
function etapeA(S) {
  const P = plan; if (S <= P[0].y) return P[0].a;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[i + 1];
    if (S <= p.y1) return p.a + (p.b - p.a) * ((S - p.y) / Math.max(1, p.y1 - p.y));
    if (!q) return p.b;
    if (S < q.y) return p.b + (q.a - p.b) * ((S - p.y1) / (q.y - p.y1));
  }
  return P[P.length - 1].b;
}
let actif = '';
function suivre() {
  const S = Math.max(0, scrollY), en3d = racine.classList.contains('en3d'); if (innerWidth === large) place = reperer(S); racine.classList.toggle('haut', S < vh * .35);
  racine.classList.toggle('sur-feuille', plan.some((p) => p.feuille && S + 72 > p.f0 && S + 8 < p.f1));
  if (en3d) for (const p of plan) if (p.volet) {
    const v = Math.min(lisse(p.y - vh * .6, p.y - vh * .1, S), 1 - lisse(p.y1 + vh * .1, p.y1 + vh * .55, S)), t = v.toFixed(3); if (p.v !== t) { p.v = t; p.volet.style.setProperty('--v', t); p.volet.classList.toggle('loin', v < .3); }
  }
  const ici = [...plan].reverse().find((p) => S >= p.y - vh * .5)?.s.id || ''; if (ici !== actif) { actif = ici; for (const l of liens) l.toggleAttribute('aria-current', l.hash === '#' + ici || (ici === 'ambiance' && l.hash === '#photos')); }
  if (!en3d) return;
  if (calme.matches) { const p = [...plan].reverse().find((q) => S >= q.y - vh * .55) || plan[0]; if (p.a !== tCible) { tCible = tCam = p.a; if (monde) { reveiller(); $('#vue').animate?.([{ opacity: 0 }, { opacity: 1 }], 280); } } return; }
  tCible = etapeA(S); reveiller();
}
addEventListener('scroll', suivre, { passive: true }); for (const g of ['touchstart', 'pointerdown', 'wheel', 'keydown']) addEventListener(g, () => clearTimeout(reprise), { passive: true });

/* ---------- Image par image, uniquement quand quelque chose bouge ---------- */
let demande = 0, avant = 0, lents = 0, vus = 0, duree = 0, depuis = 0;
function reveiller() { if (!demande && monde?.ouvert) { avant = 0; demande = requestAnimationFrame(boucle); } }
function boucle(n) {
  const brut = avant ? n - avant : 16, dt = Math.min(.12, brut / 1000); avant = n; demande = 0;
  const k = 1 - Math.exp(-dt * 6.5), r = 1 - Math.exp(-dt * (glisse ? 16 : 5));
  tCam += (tCible - tCam) * k; regard.x += (vise.x - regard.x) * r; regard.y += (vise.y - regard.y) * r;
  const bouge = Math.abs(tCible - tCam) > 4e-4 || Math.abs(vise.x - regard.x) + Math.abs(vise.y - regard.y) > 3e-4; if (!bouge) { tCam = tCible; }
  const e = etat(tCam, monde.l / monde.h); monde.portesA(tCam); monde.poser(e, regard, e.d); monde.aRendre = false; monde.rendre();
  // Machine trop lente : on réduit la définition, puis le reflet de la rue
  if (brut !== 16 && n - depuis > 1500) { vus++; duree += brut; if (brut > 38) lents++; if (vus >= 45 || (duree > 2500 && vus >= 6)) { if (lents > vus * .6) monde.alleger(); vus = lents = duree = 0; } }
  if (bouge || monde.aRendre) demande = requestAnimationFrame(boucle);
}

/* ---------- Regarder autour de soi ---------- */
const vue = $('#vue');
addEventListener('pointermove', (e) => {
  if (glisse) { vise.x = Math.max(-.75, Math.min(.75, glisse.rx + (e.clientX - glisse.x) * glisse.k)); if (e.pointerType === 'mouse') vise.y = Math.max(-.3, Math.min(.3, glisse.ry + (e.clientY - glisse.y) * glisse.k)); if (Math.abs(e.clientX - glisse.x) > 5) glisse.a = true; reveiller(); return; }
  if (e.pointerType !== 'mouse' || calme.matches) return;
  vise.x = -(e.clientX / innerWidth - .5) * .13; vise.y = -(e.clientY / vh - .5) * .07; reveiller();
  if (monde?.ouvert && e.target === vue) vue.style.cursor = tCam > 8.3 && tCam < 11.4 && monde.viser(e.clientX, e.clientY) >= 0 ? 'zoom-in' : '';
}, { passive: true });
vue.addEventListener('pointerdown', (e) => { if (e.button || !e.isPrimary) return; glisse = { x: e.clientX, y: e.clientY, rx: regard.x, ry: regard.y, k: 1.5 / Math.max(520, innerWidth), a: false }; vise.x = regard.x; vise.y = regard.y; });
const lacher = () => { if (!glisse) return; vue.dataset.a = glisse.a ? '1' : ''; glisse = null; vise.x = vise.y = 0; reveiller(); };
addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
vue.addEventListener('click', (e) => { if (vue.dataset.a || !monde?.ouvert || tCam < 8.3 || tCam > 11.4) return; const i = monde.viser(e.clientX, e.clientY); if (i >= 0) ouvrir(i); });

/* ---------- Accès direct depuis le menu : fondu, puis arrivée sur place ---------- */
const rideau = $('.rideau'), pause = (ms) => new Promise((r) => setTimeout(r, ms));
const poserIci = () => { clearTimeout(reprise); mesurer(); tCam = tCible; reveiller(); };
async function aller(id) {
  const p = plan.find((q) => q.s.id === id); if (!p) return;
  rideau.classList.add('ferme'); await pause(calme.matches ? 0 : 250);
  scrollTo(0, id === 'accueil' ? 0 : p.y + 1); poserIci(); p.s.tabIndex = -1; p.s.focus({ preventScroll: true });
  await pause(60); rideau.classList.remove('ferme');
}
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); history.pushState(null, '', a.hash); aller(a.hash.slice(1)); });
addEventListener('popstate', () => requestAnimationFrame(poserIci));

/* ---------- Démarrage ---------- */
let largeur = innerWidth;
addEventListener('resize', () => { if (monde?.ouvert && (innerWidth !== largeur || monde.h !== vue.clientHeight)) { largeur = innerWidth; monde.taille(); } mesurer(); });
new ResizeObserver(mesurer).observe($('main')); mesurer();

async function visite() {
  const invite = $('#invite'), pret = invite.textContent; let m;
  try {
    const { Monde } = await import('./monde.js'); invite.textContent = 'La visite se prépare';
    m = new Monde(vue, { leger: navigator.deviceMemory <= 2 || !!navigator.connection?.saveData, photos: PHOTOS });
    await m.charger('', (p) => { invite.textContent = `La visite se prépare, ${Math.round(p * 100)} %`; }); await m.preparer();
  } catch (e) { console.error(e); racine.classList.remove('en3d'); for (const p of plan) if (p.volet) { p.volet.removeAttribute('style'); p.volet.classList.remove('loin'); } invite.textContent = 'Défilez pour découvrir'; mesurer(); return; }
  monde = m; monde.ouvert = true; depuis = performance.now(); tCam = tCible; mesurer(); reveiller(); racine.classList.add('pret'); invite.textContent = pret;
  vue.addEventListener('webglcontextlost', (e) => { e.preventDefault(); monde.ouvert = false; racine.classList.remove('pret'); });
  vue.addEventListener('webglcontextrestored', async () => { await monde.preparer(); monde.ouvert = true; racine.classList.add('pret'); reveiller(); });
  await monde.chargerPhotos(); reveiller();
}
if (racine.classList.contains('en3d')) visite(); else $('#invite').textContent = 'Défilez pour découvrir';
