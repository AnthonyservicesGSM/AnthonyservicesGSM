// Serveur local pour « Entre nous » (Naïma & Yann).
// - Charge automatiquement les clés privées depuis .dev.vars (ignoré par Git).
// - Exécute le VRAI Worker (src/index.js) avec une base SQLite locale (compatible D1).
// - Fait parler Naïma et Yann automatiquement à tour de rôle toutes les 10 minutes.

import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { chargerDevVars } from '../src/env-local.js';
import { obtenirInfosBenin } from '../src/temps.js';
import { genererReponseContextuelle } from '../src/dialogue-demo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(__dirname, '..');

export function creerAdaptateurD1Sqlite(cheminFichier = ':memory:') {
  const sqlite = new DatabaseSync(cheminFichier);

  return {
    _sqlite: sqlite,
    prepare(sql) {
      return {
        _params: [],
        bind(...params) {
          this._params = params.map((p) => (p === undefined ? null : p));
          return this;
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const res = stmt.run(...this._params);
          return {
            success: true,
            meta: {
              last_row_id: Number(res.lastInsertRowid),
              changes: Number(res.changes),
            },
          };
        },
        async first() {
          const stmt = sqlite.prepare(sql);
          const row = stmt.get(...this._params);
          return row === undefined ? null : row;
        },
        async all() {
          const stmt = sqlite.prepare(sql);
          const rows = stmt.all(...this._params);
          return { results: rows };
        },
      };
    },
  };
}

const compteurs = { naima: 0, yann: 0 };

function creerFournisseurDemoLocal() {
  return async ({ fournisseur, personnage, infosBenin, derniersMessages }) => {
    const id = personnage.id === 'yann' ? 'yann' : 'naima';
    compteurs[id] += 1;
    const messages = (derniersMessages || []).map((m) => ({ auteur: m.auteur, texte: m.texte }));
    const r = genererReponseContextuelle({ personnageId: id, derniersMessages: messages, maintenant: new Date() });
    return {
      ok: true,
      texte: r.texte,
      modele: r.modele,
      fournisseur: id === 'naima' ? 'gemini' : 'openrouter',
    };
  };
}

export function demarrerServeurLocal({
  port = Number(process.env.PORT) || 8787,
  fichierDb = path.join(racine, 'data', 'apercu-local.sqlite'),
  fichierDevVars = path.join(racine, '.dev.vars'),
  modeDemo = true,
  autonome = true,
  intervalleMs = 10 * 60 * 1000,
} = {}) {
  fs.mkdirSync(path.dirname(fichierDb), { recursive: true });
  const db = creerAdaptateurD1Sqlite(fichierDb);
  const devVars = chargerDevVars(fichierDevVars);

  const codeAcces = process.env.CODE_ACCES || devVars.CODE_ACCES || '1234';

  const env = {
    DB: db,
    CODE_ACCES: codeAcces,
    CLE_GEMINI: process.env.CLE_GEMINI || devVars.CLE_GEMINI || '',
    CLE_OPENROUTER: process.env.CLE_OPENROUTER || devVars.CLE_OPENROUTER || '',
    MODELE_GEMINI: process.env.MODELE_GEMINI || devVars.MODELE_GEMINI || 'gemini-3.5-flash-lite',
    MODELE_OPENROUTER: process.env.MODELE_OPENROUTER || devVars.MODELE_OPENROUTER || 'google/gemma-4-31b-it:free',
    LIMITE_GEMINI_JOUR: process.env.LIMITE_GEMINI_JOUR || devVars.LIMITE_GEMINI_JOUR || '130',
    LIMITE_OPENROUTER_JOUR: process.env.LIMITE_OPENROUTER_JOUR || devVars.LIMITE_OPENROUTER_JOUR || '45',
    FUSEAU_HORAIRE: 'Africa/Porto-Novo',
    MODE_DEMO_LOCAL: modeDemo ? '1' : '0',
    AUTONOME_LOCAL_ACTIF: autonome,
    _fournisseurDemoLocal: modeDemo ? creerFournisseurDemoLocal() : undefined,
  };

  let minuteurCron = null;
  if (autonome) {
    minuteurCron = setInterval(async () => {
      try {
        await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.now(), noRetry() {} }, env, {});
      } catch {
        // Silencieux
      }
    }, intervalleMs);
    if (typeof minuteurCron.unref === 'function') minuteurCron.unref();
  }

  const serveur = http.createServer(async (req, res) => {
    try {
      const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
      const hote = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${port}`;
      const urlComplete = `${proto}://${hote}${req.url || '/'}`;

      if (modeDemo && req.url && req.url.startsWith('/__local/cron')) {
        await db
          .prepare(`UPDATE compteurs_quota SET dernier_appel = ?`)
          .bind(new Date(Date.now() - 30000).toISOString())
          .run()
          .catch(() => {});
        await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.now(), noRetry() {} }, env, {});
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, declenche: 'cron-local-demo' }));
        return;
      }

      if (modeDemo && req.url === '/api/generer' && env._fournisseurDemoLocal) {
        env._fournisseurDemoLocal = creerFournisseurDemoLocal();
        await db
          .prepare(`UPDATE compteurs_quota SET dernier_appel = ?`)
          .bind(new Date(Date.now() - 30000).toISOString())
          .run()
          .catch(() => {});
      }

      const morceaux = [];
      for await (const chunk of req) morceaux.push(chunk);
      const body = morceaux.length > 0 ? Buffer.concat(morceaux) : undefined;

      const request = new Request(urlComplete, {
        method: req.method || 'GET',
        headers: req.headers,
        body: ['GET', 'HEAD'].includes((req.method || 'GET').toUpperCase()) ? undefined : body,
      });

      const response = await worker.fetch(request, env, {});
      const entetes = {};
      response.headers.forEach((val, cle) => {
        entetes[cle] = val;
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) {
        entetes['set-cookie'] = setCookie;
      }

      const buf = Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status, entetes);
      res.end(buf);
    } catch {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, message: 'Erreur serveur local.' }));
    }
  });

  serveur.listen(port, '0.0.0.0', () => {
    const infos = obtenirInfosBenin(new Date());
    const gOk = Boolean(env.CLE_GEMINI);
    const oOk = Boolean(env.CLE_OPENROUTER);
    console.log(
      `Entre nous (${modeDemo ? 'aperçu local démo' : 'mode autonome'}) ouvert sur http://0.0.0.0:${port} — Cotonou : ${infos.horodatageBenin} — clés chargées (.dev.vars) : Gemini=${gOk ? 'oui' : 'non'}, OpenRouter=${oOk ? 'oui' : 'non'} — autonome 10 min : ${autonome ? 'actif' : 'inactif'}`,
    );
  });

  return { serveur, env, db, minuteurCron };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  demarrerServeurLocal();
}
