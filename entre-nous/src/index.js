// Point d'entrée Cloudflare Worker — « Entre nous » (Naïma + Yann, installation sans terminal)
// Sert la page web privée, gère l'authentification CODE_ACCES, l'API D1 et le Cron de 10 minutes.

import {
  calculerEmpreinteIp,
  construireEnteteCookieEfface,
  construireEnteteCookieSession,
  creerJetonSession,
  enregistrerEchecConnexion,
  estAuthentifie,
  estCodeAccesConfigure,
  reinitialiserEchecsConnexion,
  verifierCodeAcces,
  verifierTentativesConnexion,
} from './auth.js';
import { assurerSchema, definirPause } from './db.js';
import { genererUnMessage, lireEtatComplet } from './generateur.js';
import { obtenirPersonnage } from './personnages.js';
import { rendrePageConnexion, rendrePageDiscussion } from './ui/index.js';

function entetesSecuriteSupplementaires() {
  return {
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store, private',
  };
}

function reponseJson(data, status = 200, entetesSupp = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...entetesSecuriteSupplementaires(),
      ...entetesSupp,
    },
  });
}

function reponseHtml(html, status = 200, entetesSupp = {}) {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...entetesSecuriteSupplementaires(),
      ...entetesSupp,
    },
  });
}

async function lireCorpsJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export async function traiterRequete(request, env) {
  const url = new URL(request.url);
  const chemin = url.pathname;
  const methode = request.method.toUpperCase();
  const codeConfigure = estCodeAccesConfigure(env);
  const modeDemoLocal = Boolean(env && env.MODE_DEMO_LOCAL === '1');

  if (chemin === '/sante' && methode === 'GET') {
    return reponseJson({ ok: true });
  }

  if ((chemin === '/' || chemin === '/index.html') && methode === 'GET') {
    if (!codeConfigure) {
      return reponseHtml(rendrePageConnexion({ codeConfigure: false, modeDemoLocal }));
    }
    const connecte = await estAuthentifie(request, env);
    if (!connecte) {
      return reponseHtml(rendrePageConnexion({ codeConfigure: true, modeDemoLocal }));
    }
    return reponseHtml(rendrePageDiscussion());
  }

  if (chemin === '/api/connexion' && methode === 'POST') {
    if (!codeConfigure) {
      return reponseJson(
        {
          ok: false,
          message: "Le code d'accès (secret CODE_ACCES) n'est pas encore configuré sur ce Worker.",
        },
        503,
      );
    }

    const corps = await lireCorpsJson(request);
    const codeFourni = typeof corps.code === 'string' ? corps.code : '';

    const db = env.DB;
    if (db) {
      await assurerSchema(db);
    }
    const empreinteIp = await calculerEmpreinteIp(request);
    const etatBlocage = await verifierTentativesConnexion(db, empreinteIp);
    if (etatBlocage.bloque) {
      return reponseJson(
        {
          ok: false,
          message: `Trop d'essais. Patiente ${etatBlocage.minutesRestantes} min avant de réessayer.`,
        },
        429,
      );
    }

    const valide = await verifierCodeAcces(codeFourni, env.CODE_ACCES);
    if (!valide) {
      await enregistrerEchecConnexion(db, empreinteIp);
      return reponseJson({ ok: false, message: "Code d'accès incorrect." }, 401);
    }

    await reinitialiserEchecsConnexion(db, empreinteIp);
    const jeton = await creerJetonSession(env.CODE_ACCES);
    return reponseJson({ ok: true }, 200, { 'Set-Cookie': construireEnteteCookieSession(jeton, request) });
  }

  if (chemin.startsWith('/api/')) {
    if (!codeConfigure) {
      return reponseJson(
        {
          ok: false,
          message: "Le code d'accès (secret CODE_ACCES) n'est pas encore configuré sur ce Worker.",
        },
        503,
      );
    }

    const connecte = await estAuthentifie(request, env);
    if (!connecte) {
      return reponseJson({ ok: false, message: 'Accès non autorisé.' }, 401);
    }

    if (!env.DB) {
      return reponseJson(
        { ok: false, message: 'La base de données D1 (liaison DB) n’est pas encore reliée au Worker.' },
        503,
      );
    }

    try {
      if (chemin === '/api/deconnexion' && methode === 'POST') {
        return reponseJson({ ok: true }, 200, { 'Set-Cookie': construireEnteteCookieEfface(request) });
      }

      if (chemin === '/api/etat' && methode === 'GET') {
        const etat = await lireEtatComplet(env);
        return reponseJson(etat);
      }

      if (chemin === '/api/pause' && methode === 'POST') {
        const corps = await lireCorpsJson(request);
        let prochainEtat;
        if (typeof corps.enPause === 'boolean') {
          prochainEtat = corps.enPause;
        } else {
          const actuel = await lireEtatComplet(env);
          prochainEtat = !actuel.enPause;
        }
        const enPause = await definirPause(env.DB, prochainEtat);
        return reponseJson({ ok: true, enPause });
      }

      if (chemin === '/api/generer' && methode === 'POST') {
        const corps = await lireCorpsJson(request);
        const cible = corps && (corps.cible === 'naima' || corps.cible === 'yann') ? corps.cible : 'auto';
        const res = await genererUnMessage(env, { cible, declencheur: 'test' });

        if (res.ok) {
          return reponseJson({
            ok: true,
            statut: 'ok',
            message: res.message,
            relais: Boolean(res.relais),
            secoursDemoLocal: Boolean(res.secoursDemoLocal),
          });
        }

        const perso = obtenirPersonnage(res.personnage || cible);
        const prenom = perso ? perso.prenom : 'Cet ami';

        if (res.statut === 'en_pause') {
          return reponseJson({ ok: false, statut: 'en_pause', message: 'La discussion est en pause.' });
        }
        if (res.raison === 'cle_gemini_manquante') {
          return reponseJson({
            ok: false,
            statut: 'occupe',
            message: "La clé Gemini (secret CLE_GEMINI) n'est pas encore configurée sur le Worker.",
          });
        }
        if (res.raison === 'cle_openrouter_manquante') {
          return reponseJson({
            ok: false,
            statut: 'occupe',
            message: "La clé OpenRouter (secret CLE_OPENROUTER) n'est pas encore configurée sur le Worker.",
          });
        }
        if (res.raison === 'patienter') {
          return reponseJson({
            ok: false,
            statut: 'occupe',
            message: `${prenom} vient tout juste d’écrire. Laisse quelques secondes.`,
          });
        }
        if (cible === 'auto') {
          return reponseJson({
            ok: false,
            statut: 'occupe',
            message: 'Naïma et Yann sont occupés pour le moment.',
          });
        }
        return reponseJson({
          ok: false,
          statut: 'occupe',
          message: `${prenom} est occupé${prenom === 'Naïma' ? 'e' : ''} pour le moment.`,
        });
      }

      return reponseJson({ ok: false, message: 'Route introuvable.' }, 404);
    } catch {
      return reponseJson({ ok: false, message: 'Service momentanément indisponible.' }, 503);
    }
  }

  return new Response('Introuvable', {
    status: 404,
    headers: entetesSecuriteSupplementaires(),
  });
}

export async function traiterDeclenchementProgramme(controller, env) {
  try {
    const dateDeclenchement =
      controller && Number.isFinite(controller.scheduledTime) ? new Date(controller.scheduledTime) : new Date();
    await genererUnMessage(env, {
      cible: 'auto',
      declencheur: 'cron',
      maintenant: dateDeclenchement,
    });
  } catch {
    if (controller && typeof controller.noRetry === 'function') {
      controller.noRetry();
    }
  }
}

export default {
  fetch(request, env, ctx) {
    return traiterRequete(request, env, ctx);
  },
  scheduled(controller, env, ctx) {
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(traiterDeclenchementProgramme(controller, env));
      return Promise.resolve();
    }
    return traiterDeclenchementProgramme(controller, env);
  },
};
