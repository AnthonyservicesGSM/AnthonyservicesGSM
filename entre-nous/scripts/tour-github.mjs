// Un tour de « Entre nous » : Naïma (Gemini) ou Yann (OpenRouter) écrit UN message.
// Lancé toutes les 10 minutes par GitHub Actions (.github/workflows/entre-nous.yml).
// Les clés viennent des secrets GitHub CLE_GEMINI et CLE_OPENROUTER (jamais écrites dans le code).
// La conversation est enregistrée dans public/data/conversation.json, lu par la page publique.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { genererTexteGemini, MODELE_GEMINI_PAR_DEFAUT } from '../src/fournisseurs/gemini.js';
import { genererTexteOpenRouter, MODELE_OPENROUTER_PAR_DEFAUT } from '../src/fournisseurs/openrouter.js';
import { construireConsigneSysteme, construireContexteMessage, obtenirPersonnage } from '../src/personnages.js';
import { estContenuAutorise, nettoyerMessageBrut } from '../src/securite.js';
import { obtenirInfosBenin, obtenirJourQuotaPacifique, obtenirJourQuotaUtc } from '../src/temps.js';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FICHIER_CONVERSATION = path.join(racine, 'public', 'data', 'conversation.json');

const MAX_MESSAGES_GARDES = 300;
const MAX_CARACTERES = 600;

export function conversationVide() {
  return {
    version: 1,
    titre: 'Entre nous',
    pause: false,
    compteur: 0,
    messages: [],
    quotas: {},
    derniere_mise_a_jour: null,
  };
}

export function lireConversation(fichier) {
  if (!fs.existsSync(fichier)) return conversationVide();
  const data = JSON.parse(fs.readFileSync(fichier, 'utf8'));
  return {
    ...conversationVide(),
    ...data,
    messages: Array.isArray(data.messages) ? data.messages : [],
    quotas: data.quotas && typeof data.quotas === 'object' ? data.quotas : {},
  };
}

// Compteur quotidien par fournisseur : remis à zéro au changement de jour de son quota.
function nombreAujourdhui(conv, cle, jour) {
  const q = conv.quotas[cle];
  return q && q.jour === jour ? q.n : 0;
}

function ajouterAujourdhui(conv, cle, jour) {
  const q = conv.quotas[cle];
  if (q && q.jour === jour) q.n += 1;
  else conv.quotas[cle] = { jour, n: 1 };
}

// Une limite vide ou invalide retombe sur la valeur par défaut ; un 0 reste un 0 (fournisseur désactivé).
function lireLimite(valeur, parDefaut) {
  if (valeur === undefined || String(valeur).trim() === "") return parDefaut;
  const n = Number(valeur);
  return Number.isFinite(n) && n >= 0 ? n : parDefaut;
}

// Alternance Naïma -> Yann -> Naïma ... (le premier message est celui de Naïma).
export function choisirAuteur(conv) {
  const dernier = conv.messages[conv.messages.length - 1];
  if (!dernier) return 'naima';
  return dernier.auteur === 'naima' ? 'yann' : 'naima';
}

export async function executerTour({
  fichier = FICHIER_CONVERSATION,
  env = process.env,
  now = new Date(),
  fetchImpl = fetch,
} = {}) {
  const conv = lireConversation(fichier);
  const infos = obtenirInfosBenin(now);

  if (conv.pause) return { statut: 'en_pause' };
  if (infos.heureNum >= 1 && infos.heureNum < 6) {
    return { statut: 'sommeil', heure: infos.horodatageBenin };
  }

  const cles = {
    gemini: (env.CLE_GEMINI || '').trim(),
    openrouter: (env.CLE_OPENROUTER || '').trim(),
  };
  if (!cles.gemini && !cles.openrouter) return { statut: 'cles_manquantes' };

  const limites = {
    gemini: lireLimite(env.LIMITE_GEMINI_JOUR, 130),
    openrouter: lireLimite(env.LIMITE_OPENROUTER_JOUR, 45),
  };
  const jours = {
    gemini: obtenirJourQuotaPacifique(now),
    openrouter: obtenirJourQuotaUtc(now),
  };

  const auteur = choisirAuteur(conv);
  const perso = obtenirPersonnage(auteur);
  const consigne = construireConsigneSysteme(auteur);
  const contexte = construireContexteMessage({
    personnageId: auteur,
    infosBenin: infos,
    derniersMessages: conv.messages.slice(-12),
  });

  // Fournisseur principal du personnage d'abord ; si indisponible (limite, panne),
  // l'autre prend le relais AVEC la même personnalité. Aucune erreur n'est affichée.
  const ordre = perso.fournisseurPrincipal === 'gemini' ? ['gemini', 'openrouter'] : ['openrouter', 'gemini'];
  const journal = [];
  let message = null;

  for (const fournisseur of ordre) {
    if (!cles[fournisseur]) {
      journal.push(`${fournisseur}: clé absente`);
      continue;
    }
    if (nombreAujourdhui(conv, fournisseur, jours[fournisseur]) >= limites[fournisseur]) {
      journal.push(`${fournisseur}: quota du jour atteint`);
      continue;
    }

    ajouterAujourdhui(conv, fournisseur, jours[fournisseur]);
    const resultat =
      fournisseur === 'gemini'
        ? await genererTexteGemini({
            cleApi: cles.gemini,
            modele: env.MODELE_GEMINI || MODELE_GEMINI_PAR_DEFAUT,
            consigneSysteme: consigne,
            promptUtilisateur: contexte,
            maxOutputTokens: 200,
            fetchImpl,
          })
        : await genererTexteOpenRouter({
            cleApi: cles.openrouter,
            modele: env.MODELE_OPENROUTER || MODELE_OPENROUTER_PAR_DEFAUT,
            consigneSysteme: consigne,
            promptUtilisateur: contexte,
            maxTokens: 200,
            fetchImpl,
          });

    if (!resultat.ok) {
      journal.push(`${fournisseur}: ${resultat.raison}`);
      continue;
    }

    const texte = nettoyerMessageBrut(resultat.texte, perso.prenom);
    if (!texte || texte.length > MAX_CARACTERES || !estContenuAutorise(texte)) {
      journal.push(`${fournisseur}: message filtré`);
      continue;
    }

    conv.compteur += 1;
    message = {
      id: conv.compteur,
      auteur,
      texte,
      fournisseur,
      modele: resultat.modele,
      cree_le: now.toISOString(),
      horodatage_benin: infos.horodatageBenin,
      jour_benin: infos.jourBenin,
    };
    break;
  }

  if (message) {
    conv.messages.push(message);
    conv.messages = conv.messages.slice(-MAX_MESSAGES_GARDES);
    conv.derniere_mise_a_jour = now.toISOString();
  }

  // On enregistre aussi les compteurs, même sans message (les tentatives comptent pour le quota).
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  fs.writeFileSync(fichier, `${JSON.stringify(conv, null, 2)}\n`, 'utf8');

  if (!message) return { statut: 'occupe', journal };
  return { statut: 'ok', message: { id: message.id, auteur: message.auteur, fournisseur: message.fournisseur }, journal };
}

const estLancementDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (estLancementDirect) {
  executerTour({ env: process.env })
    .then((resultat) => {
      console.log(JSON.stringify(resultat));
      if (resultat.statut === 'cles_manquantes') {
        console.log(
          '::warning title=Clés absentes::Ajoutez les secrets CLE_GEMINI et CLE_OPENROUTER dans Settings > Secrets and variables > Actions.',
        );
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
