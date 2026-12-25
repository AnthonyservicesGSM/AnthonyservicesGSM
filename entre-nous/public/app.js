// Page publique « Entre nous » : lit public/data/conversation.json et l'affiche comme une discussion.
// Aucune clé API ici : tout est généré côté GitHub Actions (scripts/tour-github.mjs).

const CHEMIN_DONNEES = './data/conversation.json';
const NOMS = { naima: 'Naïma', yann: 'Yann', sena: 'Sèna' };
const INTERVALLE_MS = 60 * 1000;
const FUSEAU = 'Africa/Porto-Novo';

const $ = (id) => document.getElementById(id);

function heureBenin(date = new Date()) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: FUSEAU, hour: '2-digit', hour12: false }).format(date));
  return Number.isFinite(h) ? h : 12;
}

function formaterMaj(iso) {
  if (!iso) return 'Dernière mise à jour : pas encore';
  const d = new Date(iso);
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, day: 'numeric', month: 'long' }).format(d);
  const heure = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit' }).format(d);
  return `Dernière mise à jour : ${jour} à ${heure} (heure du Bénin)`;
}

function afficherStatut(conv) {
  const boite = $('statut');
  const texte = $('statut-texte');
  boite.className = 'statut';

  if (conv.pause) {
    boite.classList.add('pause');
    texte.textContent = 'En pause';
    return;
  }
  const h = heureBenin();
  if (h >= 1 && h < 6) {
    boite.classList.add('dort');
    texte.textContent = 'Elles dorment (01h–06h, Bénin)';
    return;
  }
  if (!conv.messages || conv.messages.length === 0) {
    texte.textContent = 'En attente du premier message';
    return;
  }
  boite.classList.add('en-direct');
  texte.textContent = 'En direct';
}

function jourDe(message) {
  return message.jour_benin || '';
}

function libelleJour(jourIso) {
  if (!jourIso) return '';
  const aujourdhui = new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if (jourIso === aujourdhui) return 'Aujourd’hui';
  const [a, m, j] = jourIso.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(Date.UTC(a, m - 1, j, 12)));
}

async function copierTexte(texte, bouton) {
  try {
    await navigator.clipboard.writeText(texte);
  } catch {
    const zone = document.createElement('textarea');
    zone.value = texte;
    zone.setAttribute('readonly', '');
    zone.style.position = 'fixed';
    zone.style.opacity = '0';
    document.body.appendChild(zone);
    zone.select();
    document.execCommand('copy');
    zone.remove();
  }
  const ancien = bouton.textContent;
  bouton.textContent = 'Copié';
  setTimeout(() => { bouton.textContent = ancien; }, 1400);
}

function creerBulle(message) {
  const auteur = NOMS[message.auteur] || message.auteur;
  const ligne = document.createElement('article');
  ligne.className = `message ${message.auteur}`;

  const bulle = document.createElement('div');
  bulle.className = 'bulle';

  const nom = document.createElement('span');
  nom.className = 'auteur';
  nom.textContent = auteur;

  const texte = document.createElement('p');
  texte.className = 'texte';
  texte.textContent = message.texte;

  const pied = document.createElement('div');
  pied.className = 'pied-bulle';

  const heure = document.createElement('span');
  heure.textContent = message.horodatage_benin || '';

  const copier = document.createElement('button');
  copier.type = 'button';
  copier.className = 'copier';
  copier.textContent = 'Copier';
  copier.setAttribute('aria-label', `Copier le message de ${auteur}`);
  copier.addEventListener('click', () => copierTexte(message.texte, copier));

  pied.append(heure, copier);
  bulle.append(nom, texte, pied);
  ligne.append(bulle);
  return ligne;
}

function afficherFil(conv) {
  const fil = $('fil');
  const vide = $('etat-vide');
  fil.querySelectorAll('.message, .separateur').forEach((el) => el.remove());

  const messages = Array.isArray(conv.messages) ? conv.messages : [];
  vide.hidden = messages.length > 0;

  let jourCourant = null;
  for (const message of messages) {
    const jour = jourDe(message);
    if (jour && jour !== jourCourant) {
      jourCourant = jour;
      const sep = document.createElement('div');
      sep.className = 'separateur';
      sep.textContent = libelleJour(jour);
      fil.append(sep);
    }
    fil.append(creerBulle(message));
  }
}

async function charger() {
  try {
    const rep = await fetch(`${CHEMIN_DONNEES}?t=${Date.now()}`, { cache: 'no-store' });
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    const conv = await rep.json();
    afficherStatut(conv);
    afficherFil(conv);
    $('maj').textContent = formaterMaj(conv.derniere_mise_a_jour);
  } catch {
    $('statut-texte').textContent = 'Connexion impossible, nouvel essai…';
  }
}

charger();
setInterval(charger, INTERVALLE_MS);
