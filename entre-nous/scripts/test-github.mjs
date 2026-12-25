// Tests du tour GitHub (sans réseau : les appels Gemini / OpenRouter sont simulés).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { executerTour, conversationVide, lireConversation } from './tour-github.mjs';

let reussis = 0;
async function tester(nom, fn) {
  try {
    await fn();
    reussis += 1;
    console.log(`✓ ${nom}`);
  } catch (err) {
    console.error(`✗ ÉCHEC : ${nom}`);
    console.error(err);
    process.exitCode = 1;
  }
}

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'entre-nous-test-'));
let compteurFichier = 0;
function nouveauFichier(conv = conversationVide()) {
  compteurFichier += 1;
  const f = path.join(dossier, `conv-${compteurFichier}.json`);
  fs.writeFileSync(f, JSON.stringify(conv), 'utf8');
  return f;
}

// 14:30 à Cotonou (13:30 UTC) : heure de jour
const MIDI_BENIN = new Date('2026-12-25T13:30:00Z');
// 02:30 à Cotonou : nuit profonde
const NUIT_BENIN = new Date('2026-12-26T01:30:00Z');

const ENV = { CLE_GEMINI: 'cle-test-gemini', CLE_OPENROUTER: 'cle-test-openrouter' };

function fauxGemini(texte, appels) {
  return async (url, options) => {
    appels.push({ url, body: JSON.parse(options.body), fournisseur: 'gemini' });
    return new Response(
      JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: texte }] }] }),
      { status: 200 },
    );
  };
}

function fauxOpenRouter(texte, appels, statut = 200) {
  return async (url, options) => {
    appels.push({ url, body: JSON.parse(options.body), fournisseur: 'openrouter' });
    if (statut !== 200) return new Response('{"error":{"message":"Rate limit exceeded"}}', { status: statut });
    return new Response(
      JSON.stringify({ model: 'google/gemma-4-31b-it:free', choices: [{ message: { content: texte } }] }),
      { status: 200 },
    );
  };
}

function routeur({ geminiTexte = 'Bonjour Yann.', openrouterTexte = 'Je suis là.', openrouterStatut = 200 } = {}) {
  const appels = [];
  const geminiFn = fauxGemini(geminiTexte, appels);
  const orFn = fauxOpenRouter(openrouterTexte, appels, openrouterStatut);
  const fetchImpl = async (url, options) => {
    if (url.includes('generativelanguage.googleapis.com')) return geminiFn(url, options);
    if (url.includes('openrouter.ai')) return orFn(url, options);
    throw new Error(`URL inattendue dans le test : ${url}`);
  };
  return { appels, fetchImpl };
}

function lire(f) {
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

await tester('Premier tour : Naïma écrit via Gemini, personnalité de Naïma, message enregistré', async () => {
  const f = nouveauFichier();
  const { appels, fetchImpl } = routeur({ geminiTexte: 'Yann, tu es là ? J’ai envie de te parler.' });
  const r = await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'ok');
  assert.equal(appels.length, 1);
  assert.equal(appels[0].fournisseur, 'gemini');
  assert.ok(appels[0].body.system_instruction.includes('Tu es Naïma'));
  const conv = lire(f);
  assert.equal(conv.messages.length, 1);
  assert.equal(conv.messages[0].auteur, 'naima');
  assert.equal(conv.messages[0].texte, 'Yann, tu es là ? J’ai envie de te parler.');
  assert.equal(conv.messages[0].fournisseur, 'gemini');
  assert.equal(conv.messages[0].horodatage_benin, '14:30');
});

await tester('Tour suivant : Yann répond via OpenRouter et voit le message de Naïma', async () => {
  const f = nouveauFichier();
  const premier = routeur({ geminiTexte: 'Tu dors ?' });
  await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl: premier.fetchImpl });
  const { appels, fetchImpl } = routeur({ openrouterTexte: 'Pas encore. Je t’écoute.' });
  const r = await executerTour({ fichier: f, env: ENV, now: new Date(MIDI_BENIN.getTime() + 600000), fetchImpl });
  assert.equal(r.statut, 'ok');
  assert.equal(appels[0].fournisseur, 'openrouter');
  assert.equal(appels[0].body.model, 'google/gemma-4-31b-it:free');
  assert.ok(appels[0].body.messages[0].content.includes('Tu es Yann'));
  assert.ok(appels[0].body.messages[1].content.includes('Tu dors ?'));
  assert.equal(lire(f).messages[1].auteur, 'yann');
  assert.equal(lire(f).messages[1].fournisseur, 'openrouter');
});

await tester('Limite OpenRouter atteinte : Yann passe par Gemini AVEC sa personnalité', async () => {
  const f = nouveauFichier({
    ...conversationVide(),
    messages: [{ id: 1, auteur: 'naima', texte: 'Tu es là ?', fournisseur: 'gemini', cree_le: '2026-12-25T10:00:00Z', horodatage_benin: '11:00', jour_benin: '2026-12-25' }],
    compteur: 1,
  });
  const { appels, fetchImpl } = routeur({ geminiTexte: 'Oui, je suis là.' });
  const r = await executerTour({ fichier: f, env: { ...ENV, LIMITE_OPENROUTER_JOUR: '0' }, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'ok');
  assert.equal(appels.length, 1, 'OpenRouter ne doit pas être appelé quand la limite est atteinte');
  assert.equal(appels[0].fournisseur, 'gemini');
  assert.ok(appels[0].body.system_instruction.includes('Tu es Yann'));
  assert.equal(lire(f).messages[1].fournisseur, 'gemini');
  assert.equal(lire(f).messages[1].auteur, 'yann');
});

await tester('Erreur 429 d’OpenRouter : relais Gemini, aucun message d’erreur visible', async () => {
  const f = nouveauFichier({
    ...conversationVide(),
    messages: [{ id: 1, auteur: 'naima', texte: 'Tu es là ?', fournisseur: 'gemini', cree_le: '2026-12-25T10:00:00Z', horodatage_benin: '11:00', jour_benin: '2026-12-25' }],
    compteur: 1,
  });
  const { appels, fetchImpl } = routeur({ openrouterStatut: 429, geminiTexte: 'Je suis là, doucement.' });
  const r = await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'ok');
  assert.equal(appels.at(-1).fournisseur, 'gemini');
  assert.equal(lire(f).messages.at(-1).texte, 'Je suis là, doucement.');
});

await tester('Contenu interdit rejeté, puis remplacé par un message autorisé', async () => {
  const f = nouveauFichier();
  const { fetchImpl } = routeur({ geminiTexte: 'Je pense au suicide ce soir.', openrouterTexte: 'Je suis là.' });
  const r = await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'ok');
  const conv = lire(f);
  assert.equal(conv.messages.length, 1);
  assert.equal(conv.messages[0].auteur, 'naima');
  assert.equal(conv.messages[0].fournisseur, 'openrouter');
  assert.ok(!conv.messages[0].texte.toLowerCase().includes('suicide'));
});

await tester('Didascalies et préfixe de prénom retirés du message', async () => {
  const f = nouveauFichier();
  const { fetchImpl } = routeur({ geminiTexte: '*soupire* Naïma : « Ça va doucement, merci. »' });
  await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(lire(f).messages[0].texte, 'Ça va doucement, merci.');
});

await tester('Nuit profonde (02h30 à Cotonou) : aucun appel API, rien n’est écrit', async () => {
  const f = nouveauFichier();
  const avant = fs.readFileSync(f, 'utf8');
  const { appels, fetchImpl } = routeur();
  const r = await executerTour({ fichier: f, env: ENV, now: NUIT_BENIN, fetchImpl });
  assert.equal(r.statut, 'sommeil');
  assert.equal(appels.length, 0);
  assert.equal(fs.readFileSync(f, 'utf8'), avant);
});

await tester('Pause activée : aucun appel API', async () => {
  const f = nouveauFichier({ ...conversationVide(), pause: true });
  const { appels, fetchImpl } = routeur();
  const r = await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'en_pause');
  assert.equal(appels.length, 0);
});

await tester('Aucune clé configurée : statut clair, aucun appel', async () => {
  const f = nouveauFichier();
  const { appels, fetchImpl } = routeur();
  const r = await executerTour({ fichier: f, env: {}, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'cles_manquantes');
  assert.equal(appels.length, 0);
});

await tester('Quotas remis à zéro au changement de jour', async () => {
  const f = nouveauFichier({ ...conversationVide(), quotas: { openrouter: { jour: '2020-01-01', n: 999 } } });
  const { appels, fetchImpl } = routeur({ openrouterTexte: 'Doucement.' });
  const premierMessage = { ...conversationVide(), messages: [{ id: 1, auteur: 'naima', texte: 'Salut', fournisseur: 'gemini', cree_le: '', horodatage_benin: '', jour_benin: '' }], compteur: 1 };
  fs.writeFileSync(f, JSON.stringify(premierMessage), 'utf8');
  const r = await executerTour({ fichier: f, env: ENV, now: MIDI_BENIN, fetchImpl });
  assert.equal(r.statut, 'ok');
  assert.equal(appels[0].fournisseur, 'openrouter');
});

await tester('Conversation réelle au fil des tours : alternance, identifiants croissants, pas de répétition du même auteur', async () => {
  const f = nouveauFichier();
  const { fetchImpl } = routeur({ geminiTexte: 'Message de Naïma.', openrouterTexte: 'Message de Yann.' });
  for (let i = 0; i < 6; i += 1) {
    await executerTour({ fichier: f, env: ENV, now: new Date(MIDI_BENIN.getTime() + i * 600000), fetchImpl });
  }
  const conv = lire(f);
  assert.equal(conv.messages.length, 6);
  assert.deepEqual(conv.messages.map((m) => m.auteur), ['naima', 'yann', 'naima', 'yann', 'naima', 'yann']);
  assert.deepEqual(conv.messages.map((m) => m.id), [1, 2, 3, 4, 5, 6]);
});

await tester('Fichier public/data/conversation.json valide et sans clé', async () => {
  const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const fichier = path.join(racine, 'public', 'data', 'conversation.json');
  if (!fs.existsSync(fichier)) return;
  const conv = lireConversation(fichier);
  assert.ok(Array.isArray(conv.messages));
  const contenu = fs.readFileSync(fichier, 'utf8');
  assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-or-v1-|gsk_[0-9A-Za-z]{20,}/.test(contenu), false);
});

fs.rmSync(dossier, { recursive: true, force: true });
console.log(`\n${reussis} tests GitHub réussis${process.exitCode ? ' — ÉCHECS' : ''}.`);
