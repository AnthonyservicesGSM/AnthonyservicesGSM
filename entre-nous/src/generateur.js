// Moteur de génération autonome « Entre nous » — Naïma (Gemini) & Yann (OpenRouter).
// Alternance naturelle toutes les 10 minutes, rythme du Bénin, pause persistante,
// quotas quotidiens séparés par fournisseur, relais propre sans erreur ni changement de personnalité.

import {
  assurerSchema,
  compterMessagesDuJour,
  definirPause,
  estEnPause,
  incrementerQuota,
  insererMessage,
  lireEtatQuota,
  listerContexteMessages,
  listerMessages,
} from './db.js';
import { construireConsigneSysteme, construireContexteMessage, obtenirPersonnage } from './personnages.js';
import { MODELE_GEMINI_PAR_DEFAUT, genererTexteGemini } from './fournisseurs/gemini.js';
import { MODELE_OPENROUTER_PAR_DEFAUT, genererTexteOpenRouter } from './fournisseurs/openrouter.js';
import { estContenuAutorise, nettoyerMessageBrut } from './securite.js';
import {
  FUSEAU_BENIN,
  obtenirInfosBenin,
  obtenirJourQuotaPacifique,
  obtenirJourQuotaUtc,
} from './temps.js';

const INTERVALLE_MIN_TEST_MS = 15000;

export function lireConfigGeneration(env) {
  const modeleGemini =
    (env && env.MODELE_GEMINI ? String(env.MODELE_GEMINI).trim() : '') || MODELE_GEMINI_PAR_DEFAUT;
  const modeleOpenRouter =
    (env && env.MODELE_OPENROUTER ? String(env.MODELE_OPENROUTER).trim() : '') ||
    MODELE_OPENROUTER_PAR_DEFAUT;

  const limGemBrute = Number(env && env.LIMITE_GEMINI_JOUR);
  const limiteGeminiJour =
    Number.isFinite(limGemBrute) && limGemBrute >= 5 && limGemBrute <= 450
      ? Math.floor(limGemBrute)
      : 130;

  const limOrBrute = Number(env && env.LIMITE_OPENROUTER_JOUR);
  const limiteOpenRouterJour =
    Number.isFinite(limOrBrute) && limOrBrute >= 5 && limOrBrute <= 49 ? Math.floor(limOrBrute) : 45;

  const fuseau = (env && env.FUSEAU_HORAIRE ? String(env.FUSEAU_HORAIRE).trim() : '') || FUSEAU_BENIN;
  return { modeleGemini, modeleOpenRouter, limiteGeminiJour, limiteOpenRouterJour, fuseau };
}

export function estHeureSommeilBenin(heureNum) {
  return Number.isFinite(heureNum) && heureNum >= 1 && heureNum < 6;
}

export function choisirPersonnageSuivant(derniersMessages = []) {
  if (!Array.isArray(derniersMessages) || derniersMessages.length === 0) {
    return 'naima';
  }
  const dernier = derniersMessages[derniersMessages.length - 1];
  if (dernier && dernier.auteur === 'naima') return 'yann';
  return 'naima';
}

function infosQuotaFournisseur(fournisseur, config, maintenant) {
  if (fournisseur === 'gemini') {
    return {
      jourQuota: obtenirJourQuotaPacifique(maintenant),
      limiteJour: config.limiteGeminiJour,
      fuseauQuota: 'America/Los_Angeles',
    };
  }
  return {
    jourQuota: obtenirJourQuotaUtc(maintenant),
    limiteJour: config.limiteOpenRouterJour,
    fuseauQuota: 'UTC',
  };
}

export function estFournisseurPret(env, fournisseur) {
  if (!env) return false;
  if (typeof env._fournisseurDemoLocal === 'function') return true;
  if (fournisseur === 'gemini') {
    return Boolean(env.CLE_GEMINI && String(env.CLE_GEMINI).trim());
  }
  if (fournisseur === 'openrouter') {
    return Boolean(env.CLE_OPENROUTER && String(env.CLE_OPENROUTER).trim());
  }
  return false;
}

async function appelerFournisseur({
  fournisseur,
  personnage,
  env,
  config,
  consigneSysteme,
  promptUtilisateur,
  infosBenin,
  derniersMessages,
  fetchImpl,
}) {
  if (typeof env._fournisseurDemoLocal === 'function') {
    // En mode local avec vraies clés chargées, on tente d'abord le vrai fournisseur,
    // et on ne bascule sur le simulateur local que si le réseau externe est bloqué.
    const resReel =
      fournisseur === 'gemini'
        ? await genererTexteGemini({
            cleApi: env.CLE_GEMINI,
            modele: config.modeleGemini,
            consigneSysteme,
            promptUtilisateur,
            maxOutputTokens: 200,
            fetchImpl,
          })
        : await genererTexteOpenRouter({
            cleApi: env.CLE_OPENROUTER,
            modele: config.modeleOpenRouter,
            consigneSysteme,
            promptUtilisateur,
            maxTokens: 200,
            fetchImpl,
          });
    if (resReel && resReel.ok) return resReel;
    if (resReel && resReel.raison !== 'erreur_reseau') return resReel;
    const demo = await env._fournisseurDemoLocal({
      fournisseur,
      personnage,
      infosBenin,
      derniersMessages,
      modele: fournisseur === 'gemini' ? config.modeleGemini : config.modeleOpenRouter,
      raisonSecours: 'reseau_sandbox_bloque',
    });
    return { ...demo, secoursDemoLocal: true };
  }

  if (fournisseur === 'gemini') {
    return genererTexteGemini({
      cleApi: env.CLE_GEMINI,
      modele: config.modeleGemini,
      consigneSysteme,
      promptUtilisateur,
      maxOutputTokens: 200,
      fetchImpl,
    });
  }

  return genererTexteOpenRouter({
    cleApi: env.CLE_OPENROUTER,
    modele: config.modeleOpenRouter,
    consigneSysteme,
    promptUtilisateur,
    maxTokens: 200,
    fetchImpl,
  });
}

export async function genererUnMessage(
  env,
  { cible = 'auto', declencheur = 'cron', maintenant = new Date(), fetchImpl = fetch } = {},
) {
  const db = env && env.DB;
  if (!db) {
    return { ok: false, statut: 'occupe', raison: 'db_manquante' };
  }

  await assurerSchema(db);
  const config = lireConfigGeneration(env);

  // 1. Bouton pause (respecté même lorsque la page est fermée pendant le Cron)
  const enPause = await estEnPause(db);
  if (enPause) {
    return { ok: false, statut: 'en_pause' };
  }

  const infosBenin = obtenirInfosBenin(maintenant, config.fuseau);

  // 2. La nuit profonde au Bénin (01h–06h), Naïma et Yann dorment (pause naturelle + économie de quota).
  // En test manuel (declencheur === 'test'), ils répondent à toute heure.
  if (declencheur === 'cron' && estHeureSommeilBenin(infosBenin.heureNum)) {
    return { ok: false, statut: 'sommeil' };
  }

  // 3. Derniers messages & alternance naturelle Naïma ↔ Yann
  const derniersMessages = await listerContexteMessages(db, 12);

  const personnageId =
    cible === 'naima' || cible === 'yann' ? cible : choisirPersonnageSuivant(derniersMessages);
  const perso = obtenirPersonnage(personnageId);
  if (!perso) {
    return { ok: false, statut: 'occupe', raison: 'personnage_inconnu' };
  }

  const consigneSysteme = construireConsigneSysteme(personnageId);
  const promptUtilisateur = construireContexteMessage({
    personnageId,
    infosBenin,
    derniersMessages,
  });

  const fournisseurPrincipal = perso.fournisseurPrincipal; // naima -> gemini, yann -> openrouter
  const fournisseurRelais = fournisseurPrincipal === 'gemini' ? 'openrouter' : 'gemini';

  // En test manuel ciblé ('naima' ou 'yann'), on teste son fournisseur exact.
  // En mode autonome / Cron ('auto'), si le fournisseur principal atteint sa limite,
  // l'autre fournisseur prend le relais sans afficher d'erreur et sans changer sa personnalité.
  const ordreFournisseurs =
    cible === 'naima' || cible === 'yann' ? [fournisseurPrincipal] : [fournisseurPrincipal, fournisseurRelais];

  let derniereRaison = 'occupe';

  for (let i = 0; i < ordreFournisseurs.length; i++) {
    const fournisseur = ordreFournisseurs[i];
    const estRelais = i > 0;
    const { jourQuota, limiteJour } = infosQuotaFournisseur(fournisseur, config, maintenant);

    const clePresente = estFournisseurPret(env, fournisseur);
    if (!clePresente) {
      derniereRaison = fournisseur === 'gemini' ? 'cle_gemini_manquante' : 'cle_openrouter_manquante';
      continue;
    }

    const quotaAvant = await lireEtatQuota(db, { jourQuota, fournisseur, limiteJour });
    if (quotaAvant.atteint) {
      derniereRaison = 'limite_atteinte';
      continue;
    }

    if (quotaAvant.dernierAppel) {
      const depuisDernier = maintenant.getTime() - Date.parse(quotaAvant.dernierAppel);
      if (Number.isFinite(depuisDernier) && depuisDernier >= 0 && depuisDernier < INTERVALLE_MIN_TEST_MS) {
        derniereRaison = 'patienter';
        continue;
      }
    }

    const resultatApi = await appelerFournisseur({
      fournisseur,
      personnage: perso,
      env,
      config,
      consigneSysteme,
      promptUtilisateur,
      infosBenin,
      derniersMessages,
      fetchImpl,
    });

    if (resultatApi && !resultatApi.secoursDemoLocal && resultatApi.raison !== 'cle_manquante') {
      await incrementerQuota(db, {
        jourQuota,
        fournisseur,
        limiteJour,
        maintenantIso: maintenant.toISOString(),
      });
    }

    if (!resultatApi || !resultatApi.ok) {
      derniereRaison = (resultatApi && resultatApi.raison) || 'occupe';
      continue;
    }

    const textePropre = nettoyerMessageBrut(resultatApi.texte, perso.prenom);
    if (!textePropre || !estContenuAutorise(textePropre)) {
      derniereRaison = 'contenu_filtre';
      continue;
    }

    const fournisseurEnregistre = resultatApi.secoursDemoLocal
      ? `${resultatApi.fournisseur || fournisseur} (démo locale)`
      : estRelais
        ? `${resultatApi.fournisseur || fournisseur} (relais)`
        : resultatApi.fournisseur || fournisseur;

    const message = await insererMessage(db, {
      auteur: perso.id,
      texte: textePropre,
      fournisseur: fournisseurEnregistre,
      modele: resultatApi.modele || (fournisseur === 'gemini' ? config.modeleGemini : config.modeleOpenRouter),
      declencheur,
      creeLe: infosBenin.isoUtc,
      horodatageBenin: infosBenin.horodatageBenin,
      jourBenin: infosBenin.jourBenin,
    });

    return {
      ok: true,
      statut: 'ok',
      relais: estRelais,
      secoursDemoLocal: Boolean(resultatApi.secoursDemoLocal),
      message,
    };
  }

  return {
    ok: false,
    statut: 'occupe',
    personnage: perso.id,
    raison: derniereRaison,
  };
}

export async function lireEtatComplet(env, maintenant = new Date()) {
  const db = env && env.DB;
  await assurerSchema(db);
  const config = lireConfigGeneration(env);
  const infosBenin = obtenirInfosBenin(maintenant, config.fuseau);
  const jourQuotaGemini = obtenirJourQuotaPacifique(maintenant);
  const jourQuotaOpenRouter = obtenirJourQuotaUtc(maintenant);

  const [messages, enPause, nbAujourdhui, quotaGemini, quotaOpenRouter] = await Promise.all([
    listerMessages(db, 120),
    estEnPause(db),
    compterMessagesDuJour(db, infosBenin.jourBenin),
    lireEtatQuota(db, { jourQuota: jourQuotaGemini, fournisseur: 'gemini', limiteJour: config.limiteGeminiJour }),
    lireEtatQuota(db, {
      jourQuota: jourQuotaOpenRouter,
      fournisseur: 'openrouter',
      limiteJour: config.limiteOpenRouterJour,
    }),
  ]);

  const cleGeminiConfiguree = estFournisseurPret(env, 'gemini');
  const cleOpenRouterConfiguree = estFournisseurPret(env, 'openrouter');

  return {
    messages,
    enPause,
    nbAujourdhui,
    infosBenin,
    sommeilBenin: estHeureSommeilBenin(infosBenin.heureNum),
    quotaGemini,
    quotaOpenRouter,
    modeleGemini: config.modeleGemini,
    modeleOpenRouter: config.modeleOpenRouter,
    cleGeminiConfiguree,
    cleOpenRouterConfiguree,
    modeDemoLocal: Boolean(env && env.MODE_DEMO_LOCAL === '1'),
    autonomeActif: Boolean(env && env.AUTONOME_LOCAL_ACTIF),
  };
}

export { definirPause };
