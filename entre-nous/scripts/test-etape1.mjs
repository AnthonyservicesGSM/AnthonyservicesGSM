// Suite de tests automatisés complète pour « Entre nous » (Naïma avec Gemini + Yann avec OpenRouter).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/index.js';
import { creerAdaptateurD1Sqlite } from './local-preview.mjs';
import { estContenuAutorise, nettoyerMessageBrut } from '../src/securite.js';
import { formateurJourFr, obtenirInfosBenin, obtenirJourQuotaPacifique, obtenirJourQuotaUtc } from '../src/temps.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const racine = path.resolve(__dirname, '..');

let testsReussis = 0;

async function tester(nom, fn) {
  try {
    await fn();
    testsReussis += 1;
    console.log(`✓ ${nom}`);
  } catch (err) {
    console.error(`✗ ÉCHEC : ${nom}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function creerEnvTest(surcharges = {}) {
  return {
    DB: creerAdaptateurD1Sqlite(':memory:'),
    CODE_ACCES: 'secret-test-9876',
    CLE_GEMINI: 'cle-factice-gemini-test',
    CLE_OPENROUTER: 'cle-factice-openrouter-test',
    MODELE_GEMINI: 'gemini-3.5-flash-lite',
    MODELE_OPENROUTER: 'google/gemma-4-31b-it:free',
    LIMITE_GEMINI_JOUR: '130',
    LIMITE_OPENROUTER_JOUR: '45',
    FUSEAU_HORAIRE: 'Africa/Porto-Novo',
    ...surcharges,
  };
}

function extraireCookie(enteteSetCookie) {
  assert.ok(enteteSetCookie, 'Set-Cookie attendu');
  return enteteSetCookie.split(';')[0];
}

async function executer() {
  await tester('Sécurité code : aucune clé API écrite en dur dans src/, wrangler.toml ou schema.sql', async () => {
    const fichiers = [
      'src/index.js',
      'src/auth.js',
      'src/db.js',
      'src/temps.js',
      'src/securite.js',
      'src/personnages.js',
      'src/generateur.js',
      'src/fournisseurs/gemini.js',
      'src/fournisseurs/openrouter.js',
      'src/ui/styles.js',
      'src/ui/page.js',
      'src/ui/index.js',
      'wrangler.toml',
      'schema.sql',
    ];
    const motifsCles = [/AIza[0-9A-Za-z\-_]{20,}/, /sk-or-v1-[0-9A-Za-z]{20,}/, /gsk_[0-9A-Za-z]{20,}/];
    for (const rel of fichiers) {
      const contenu = fs.readFileSync(path.join(racine, rel), 'utf8');
      for (const motif of motifsCles) {
        assert.equal(motif.test(contenu), false, `Clé suspecte détectée dans ${rel}`);
      }
    }
  });

  await tester('CODE_ACCES absent : accès verrouillé (fail-closed)', async () => {
    const env = creerEnvTest({ CODE_ACCES: '' });
    const repPage = await worker.fetch(new Request('https://entre-nous.workers.dev/'), env, {});
    const html = await repPage.text();
    assert.equal(repPage.status, 200);
    assert.ok(html.includes('est pas encore configuré'));
    assert.equal(html.includes('id="fil-discussion"'), false);

    const repApi = await worker.fetch(new Request('https://entre-nous.workers.dev/api/etat'), env, {});
    assert.equal(repApi.status, 503);
  });

  await tester('Authentification CODE_ACCES : page protégée, mauvais code rejeté, bon code ouvre Naïma & Yann', async () => {
    const env = creerEnvTest();
    const repSansCookie = await worker.fetch(new Request('https://entre-nous.workers.dev/'), env, {});
    const htmlConnexion = await repSansCookie.text();
    assert.equal(repSansCookie.status, 200);
    assert.ok(htmlConnexion.includes('Entre nous — Accès privé'));
    assert.equal(htmlConnexion.includes('id="fil-discussion"'), false);

    const repMauvais = await worker.fetch(
      new Request('https://entre-nous.workers.dev/api/connexion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '41.85.1.1' },
        body: JSON.stringify({ code: 'mauvais-code' }),
      }),
      env,
      {},
    );
    assert.equal(repMauvais.status, 401);

    const repBon = await worker.fetch(
      new Request('https://entre-nous.workers.dev/api/connexion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '41.85.1.1' },
        body: JSON.stringify({ code: 'secret-test-9876' }),
      }),
      env,
      {},
    );
    assert.equal(repBon.status, 200);
    const setCookie = repBon.headers.get('Set-Cookie');
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=Strict'));
    assert.ok(setCookie.includes('Secure'));
    const cookie = extraireCookie(setCookie);

    const repPagePrivee = await worker.fetch(
      new Request('https://entre-nous.workers.dev/', { headers: { Cookie: cookie } }),
      env,
      {},
    );
    const htmlPrive = await repPagePrivee.text();
    assert.ok(htmlPrive.includes('id="fil-discussion"'));
    assert.ok(htmlPrive.includes('Naïma (test)'));
    assert.ok(htmlPrive.includes('Yann (test)'));

    const repDeconnexion = await worker.fetch(
      new Request('https://entre-nous.workers.dev/api/deconnexion', { method: 'POST', headers: { Cookie: cookie } }),
      env,
      {},
    );
    assert.equal(repDeconnexion.status, 200);
    assert.ok((repDeconnexion.headers.get('Set-Cookie') || '').includes('Max-Age=0'));
  });

  await tester('Alternance automatique Naïma (Gemini) ↔ Yann (OpenRouter) sur Cron toutes les 10 minutes', async () => {
    const appels = [];
    const fetchMock = async (url, options) => {
      const body = JSON.parse(options.body);
      appels.push({ url, headers: options.headers, body });
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            status: 'completed',
            steps: [{ type: 'model_output', content: [{ type: 'text', text: '*soupire* Naïma : « Yann, tu trouves pas que Cotonou est bizarrement calme ce soir ? »' }] }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          model: 'google/gemma-4-31b-it:free',
          choices: [{ message: { role: 'assistant', content: 'Oui. Les nuits calmes reposent les mots.' } }],
        }),
        { status: 200 },
      );
    };

    const env = creerEnvTest();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    try {
      const controller = { cron: '*/10 * * * *', scheduledTime: Date.now(), noRetry() {} };

      // 1er Cron -> Naïma via Gemini
      await worker.scheduled(controller, env, {});
      assert.equal(appels.length, 1);
      assert.equal(appels[0].url, 'https://generativelanguage.googleapis.com/v1/interactions');
      assert.equal(appels[0].body.store, false);
      assert.equal(appels[0].body.generation_config.thinking_level, 'minimal');
      assert.ok(appels[0].body.system_instruction.includes('Naïma'));

      // 2e Cron -> Yann via OpenRouter (transmet le message de Naïma !)
      await worker.scheduled(controller, env, {});
      assert.equal(appels.length, 2);
      assert.equal(appels[1].url, 'https://openrouter.ai/api/v1/chat/completions');
      assert.equal(appels[1].headers.Authorization, 'Bearer cle-factice-openrouter-test');
      assert.equal('HTTP-Referer' in appels[1].headers, false, 'Pas de HTTP-Referer pour rester privé');
      assert.ok(appels[1].body.model.endsWith(':free'));
      assert.ok(appels[1].body.messages[0].content.includes('Yann'));
      assert.ok(appels[1].body.messages[1].content.includes('Cotonou est bizarrement calme'));

      // 3e Cron -> Naïma répond à Yann
      await env.DB.prepare(`UPDATE compteurs_quota SET dernier_appel = ?`).bind('2020-01-01T00:00:00.000Z').run();
      await worker.scheduled(controller, env, {});
      assert.equal(appels.length, 3);
      assert.equal(appels[2].url, 'https://generativelanguage.googleapis.com/v1/interactions');
      assert.ok(appels[2].body.input.includes('Les nuits calmes reposent les mots'));

      const msgs = (await env.DB.prepare('SELECT auteur, texte, fournisseur FROM messages ORDER BY id ASC').all()).results;
      assert.equal(msgs.length, 3);
      assert.equal(msgs[0].auteur, 'naima');
      assert.equal(msgs[0].fournisseur, 'gemini');
      assert.equal(msgs[0].texte, 'Yann, tu trouves pas que Cotonou est bizarrement calme ce soir ?');
      assert.equal(msgs[1].auteur, 'yann');
      assert.equal(msgs[1].fournisseur, 'openrouter');
      assert.equal(msgs[1].texte, 'Oui. Les nuits calmes reposent les mots.');
      assert.equal(msgs[2].auteur, 'naima');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await tester('Relais automatique gratuit si OpenRouter atteint sa limite (sans erreur et sans changer la personnalité de Yann)', async () => {
    const appels = [];
    const fetchMock = async (url, options) => {
      appels.push({ url, body: JSON.parse(options.body) });
      if (url.includes('openrouter.ai')) {
        return new Response('{"error":{"message":"Rate limit exceeded"}}', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          status: 'completed',
          steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Je suis là, je t’écoute.' }] }],
        }),
        { status: 200 },
      );
    };

    const env = creerEnvTest();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    try {
      const headers = { Authorization: 'Bearer secret-test-9876', 'Content-Type': 'application/json' };

      // Test manuel ciblé Yann quand OpenRouter renvoie 429 : calme, sans erreur et sans cacher la limite au test
      const repYannTest = await worker.fetch(
        new Request('https://entre-nous.workers.dev/api/generer', {
          method: 'POST',
          headers,
          body: JSON.stringify({ cible: 'yann' }),
        }),
        env,
        {},
      );
      const jsonYannTest = await repYannTest.json();
      assert.equal(jsonYannTest.ok, false);
      assert.equal(jsonYannTest.statut, 'occupe');
      assert.equal(jsonYannTest.message, 'Yann est occupé pour le moment.');

      // Maintenant plaçons un message de Naïma et vérifions le Cron : c'est au tour de Yann,
      // OpenRouter renvoie 429 -> Gemini prend le relais en gardant la personnalité de Yann !
      await env.DB.prepare(`DELETE FROM compteurs_quota`).run();
      await env.DB
        .prepare(
          `INSERT INTO messages (auteur, texte, fournisseur, modele, declencheur, cree_le, horodatage_benin, jour_benin)
           VALUES ('naima', 'Tu dors ?', 'gemini', 'gemini-3.5-flash-lite', 'test', '2026-12-25T12:00:00Z', '13:00', '2026-12-25')`,
        )
        .run();

      await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.now(), noRetry() {} }, env, {});

      const dernier = await env.DB.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 1').first();
      assert.equal(dernier.auteur, 'yann');
      assert.equal(dernier.texte, 'Je suis là, je t’écoute.');
      assert.equal(dernier.fournisseur, 'gemini (relais)');
      const dernierAppelGemini = appels[appels.length - 1];
      assert.ok(dernierAppelGemini.body.system_instruction.includes('Tu es Yann, 25 ans'));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await tester('Repli OpenRouter gratuit vers openrouter/free si le modèle :free renvoie 404', async () => {
    const modeles = [];
    const fetchMock = async (_url, options) => {
      const body = JSON.parse(options.body);
      modeles.push(body.model);
      if (body.model !== 'openrouter/free') {
        return new Response('Model not found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          model: 'upstage/solar-pro-3:free',
          choices: [{ message: { content: 'Doucement.' } }],
        }),
        { status: 200 },
      );
    };
    const env = creerEnvTest();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    try {
      const headers = { Authorization: 'Bearer secret-test-9876', 'Content-Type': 'application/json' };
      const rep = await worker.fetch(
        new Request('https://entre-nous.workers.dev/api/generer', {
          method: 'POST',
          headers,
          body: JSON.stringify({ cible: 'yann' }),
        }),
        env,
        {},
      );
      const json = await rep.json();
      assert.equal(json.ok, true);
      assert.equal(json.message.auteur, 'yann');
      assert.equal(json.message.texte, 'Doucement.');
      assert.deepEqual(modeles, ['google/gemma-4-31b-it:free', 'openrouter/free']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await tester('Bouton Pause persistant en D1 : bloque Naïma et Yann sur Cron et manuel', async () => {
    let appelsApi = 0;
    const fetchMock = async () => {
      appelsApi += 1;
      return new Response('{}', { status: 200 });
    };
    const env = creerEnvTest();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    try {
      const headers = { Authorization: 'Bearer secret-test-9876', 'Content-Type': 'application/json' };
      await worker.fetch(
        new Request('https://entre-nous.workers.dev/api/pause', {
          method: 'POST',
          headers,
          body: JSON.stringify({ enPause: true }),
        }),
        env,
        {},
      );

      await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.now(), noRetry() {} }, env, {});
      assert.equal(appelsApi, 0);

      const rep = await worker.fetch(
        new Request('https://entre-nous.workers.dev/api/generer', {
          method: 'POST',
          headers,
          body: JSON.stringify({ cible: 'naima' }),
        }),
        env,
        {},
      );
      assert.equal((await rep.json()).statut, 'en_pause');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await tester('Nuit profonde au Bénin (01h–06h) : Cron respecte le sommeil, test manuel reste possible', async () => {
    let appelsApi = 0;
    const fetchMock = async () => {
      appelsApi += 1;
      return new Response(
        JSON.stringify({
          status: 'completed',
          steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Petite pensée avant de me rendormir.' }] }],
        }),
        { status: 200 },
      );
    };
    const env = creerEnvTest();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock;
    try {
      // 2026-12-26T01:30:00Z = 02:30 à Cotonou (sommeil)
      await worker.scheduled({ cron: '*/10 * * * *', scheduledTime: Date.parse('2026-12-26T01:30:00Z'), noRetry() {} }, env, {});
      assert.equal(appelsApi, 0, 'Aucun appel API en pleine nuit (02h30 Cotonou)');

      // Test manuel à 02h30 Cotonou -> autorisé
      const headers = { Authorization: 'Bearer secret-test-9876', 'Content-Type': 'application/json' };
      const repManuel = await worker.fetch(
        new Request('https://entre-nous.workers.dev/api/generer', {
          method: 'POST',
          headers,
          body: JSON.stringify({ cible: 'naima' }),
        }),
        env,
        {},
      );
      assert.equal((await repManuel.json()).ok, true);
      assert.equal(appelsApi, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await tester('Filtre de contenu strict + heure du Bénin + fichiers worker.js & schema.sql valides', async () => {
    assert.equal(estContenuAutorise('Je me sens seule ce soir, j’ai envie de pleurer un bon coup.'), true);
    assert.equal(estContenuAutorise('Je pense au suicide ce soir.'), false);
    assert.equal(estContenuAutorise('Je veux m’automutiler.'), false);
    assert.equal(estContenuAutorise('Contenu sexuel explicite.'), false);
    assert.equal(nettoyerMessageBrut('*soupire* Bien sûr ! Yann : « Doucement. »', 'Yann'), 'Doucement.');

    const infos = obtenirInfosBenin(new Date('2026-12-25T23:30:00Z'));
    assert.equal(infos.jourBenin, '2026-12-26');
    assert.equal(infos.horodatageBenin, '00:30');
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(obtenirJourQuotaPacifique(new Date())));
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(obtenirJourQuotaUtc(new Date())));

    const workerModule = await import('../worker.js');
    assert.equal(typeof workerModule.default.fetch, 'function');
    assert.equal(typeof workerModule.default.scheduled, 'function');
    const sql = fs.readFileSync(path.join(racine, 'schema.sql'), 'utf8');
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS messages'));
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS compteurs_quota'));
  });

  console.log(`\nTous les tests sont passés (${testsReussis}/${testsReussis}).`);
  if (process.exitCode) process.exit(process.exitCode);
}

executer();
