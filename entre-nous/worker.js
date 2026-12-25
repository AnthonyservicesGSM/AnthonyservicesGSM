// ============================================================================
// « ENTRE NOUS » — Cloudflare Worker autonome (Naïma avec Gemini + Yann avec OpenRouter)
// Installation 100 % depuis dash.cloudflare.com (sans Terminal).
// Ne jamais écrire de clé API ni de code secret ici : utilisez les Secrets Cloudflare.
// ============================================================================

const NOM_COOKIE = 'entre_nous_session';
const DUREE_COOKIE_S = 60 * 60 * 24 * 30; // 30 jours
const MAX_ECHECS = 10;
const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
const INTERVALLE_MIN_MS = 15000;

const PERSONNAGES = {
  naima: {
    id: 'naima',
    prenom: 'Naïma',
    fournisseur: 'gemini',
    perso:
      'Tu es Naïma, 24 ans. Tu habites à Cotonou (Bénin). Tu es sensible, nostalgique, attentive aux petits détails du quotidien. Tu écris parfois de très belles phrases toutes simples, tu pleures facilement (devant une chanson, un souvenir, une fatigue) mais tu ris aussi très fort, d’un rire franc. Avec Yann (25 ans, calme et observateur), votre ami du lycée, vous vous parlez depuis des années comme un frère et une sœur dans votre discussion privée « Entre nous ».',
  },
  yann: {
    id: 'yann',
    prenom: 'Yann',
    fournisseur: 'openrouter',
    perso:
      'Tu es Yann, 25 ans. Tu habites à Cotonou (Bénin). Tu es calme, posé, observateur. Tu parles peu — parfois un seul mot ou une seule phrase courte — mais quand tu écris, tes mots touchent toujours juste. Tu écoutes vraiment Naïma (24 ans, sensible, nostalgique, ton amie du lycée, que tu connais comme une sœur) dans votre discussion privée « Entre nous ».',
  },
};

// --- Utilitaires & Temps (Bénin UTC+1, Quotas Pacifique / UTC) ---

const encoder = new TextEncoder();
const versHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(txt) {
  return versHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(txt))));
}

function egalConstant(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifierCode(fourni, attendu) {
  if (!fourni || !attendu) return false;
  const [h1, h2] = await Promise.all([sha256(fourni.trim()), sha256(attendu.trim())]);
  return egalConstant(h1, h2);
}

async function cleHmac(codeAcces) {
  const mat = await crypto.subtle.digest('SHA-256', encoder.encode('entre-nous-v1:' + codeAcces.trim()));
  return crypto.subtle.importKey('raw', mat, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function signer(payload, codeAcces) {
  const key = await cleHmac(codeAcces);
  return versHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload))));
}

async function creerJeton(codeAcces) {
  const exp = Math.floor(Date.now() / 1000) + DUREE_COOKIE_S;
  const nonce = versHex(crypto.getRandomValues(new Uint8Array(8)));
  const payload = `v1.${exp}.${nonce}`;
  return `${payload}.${await signer(payload, codeAcces)}`;
}

async function verifierJeton(jeton, codeAcces) {
  if (!jeton || !codeAcces) return false;
  const parts = jeton.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  return egalConstant(parts[3], await signer(`${parts[0]}.${parts[1]}.${parts[2]}`, codeAcces));
}

function lireCookie(request, nom) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx !== -1 && part.slice(0, idx).trim() === nom) {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); } catch { return part.slice(idx + 1).trim(); }
    }
  }
  return null;
}

function cookieSession(jeton, request, effacer = false) {
  const url = new URL(request.url);
  const https = url.protocol === 'https:' || (request.headers.get('x-forwarded-proto') || '').toLowerCase() === 'https';
  const attrs = [
    `${NOM_COOKIE}=${effacer ? '' : encodeURIComponent(jeton)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${effacer ? 0 : DUREE_COOKIE_S}`,
  ];
  if (https) attrs.push('Secure');
  return attrs.join('; ');
}

async function estConnecte(request, env) {
  if (!env.CODE_ACCES || !env.CODE_ACCES.trim()) return false;
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ') && (await verifierCode(auth.slice(7), env.CODE_ACCES))) return true;
  const val = lireCookie(request, NOM_COOKIE);
  return val ? verifierJeton(val, env.CODE_ACCES) : false;
}

async function empreinteIp(request) {
  const ip = request.headers.get('cf-connecting-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  return (await sha256('ip:' + ip)).slice(0, 32);
}

function echapper(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function infosBenin(date = new Date()) {
  const tz = 'Africa/Porto-Novo';
  const jourBenin = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const horodatageBenin = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
  const dateComplete = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(date);
  const heureNum = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(date));
  let momentJour = 'début de nuit';
  if (heureNum < 5) momentJour = 'milieu de la nuit';
  else if (heureNum < 8) momentJour = 'tout début de matinée';
  else if (heureNum < 12) momentJour = 'matinée';
  else if (heureNum < 15) momentJour = 'début d’après-midi';
  else if (heureNum < 18) momentJour = 'fin d’après-midi';
  else if (heureNum < 21) momentJour = 'soirée';
  return { isoUtc: date.toISOString(), jourBenin, horodatageBenin, dateComplete, heureNum, momentJour };
}

const jourPacifique = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

const jourUtc = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// --- Filtre de sécurité & nettoyage ---

const MOTIFS_INTERDITS = [
  /\bsuicid(?:e|es|er|aire)\b/i, /\bme\s+tuer\b/i, /\ben\s+finir\s+avec\s+la\s+vie\b/i,
  /\bautomutil(?:ation|er)\b/i, /\bme\s+couper\s+les\s+veines\b/i, /\bscarification\b/i,
  /\bme\s+faire\s+du\s+mal\b/i, /\bviol(?:er|s|ente?)\s+(?:elle|lui|moi|quelqu)/i,
  /\bsang\s+(?:qui\s+)?(?:gicle|coulait\s+partout|éclabouss)/i, /\bmutil(?:er|ation)\b/i,
  /\bsexe\b/i, /\bsexuel(?:le|les)?\b/i, /\bpornograph/i, /\bmasturb/i, /\bnudité\b/i,
  /\bmontre[- ]moi\s+(?:ton|tes)\b/i, /\bmourir\s+ce\s+soir\b/i,
];

function estAutorise(txt) {
  if (!txt || typeof txt !== 'string') return false;
  return !MOTIFS_INTERDITS.some((r) => r.test(txt.normalize('NFC')));
}

function nettoyer(brut, prenom) {
  if (!brut || typeof brut !== 'string') return '';
  let t = brut.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const ech = prenom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rePrenom = new RegExp(`^(?:\\*\\*|__)?${ech}(?:\\*\\*|__)?\\s*:\\s*`, 'i');
  const assistant = [
    /^bien sûr[!,.\\s]+/i, /^voici\s+/i, /^en tant qu['’](?:intelligence artificielle|ia)[^.!?]*[.!?]\s*/i,
    /^n['’]hésite(?:z)?\s+pas\s+à[^.!?]*[.!?]\s*/i, /^je suis là pour (?:t['’]aider|vous aider)[^.!?]*[.!?]\s*/i,
  ];
  for (let i = 0; i < 3; i++) {
    const av = t;
    t = t.replace(/\*[^*\n]{1,60}\*/g, '').replace(/_[^_\n]{1,40}_/g, '').replace(/\[[^\]\n]{1,40}\]/g, '').replace(/[ \t]{2,}/g, ' ').trim();
    t = t.replace(/^\((?:elle|il|elle\s+soupire|elle\s+sourit|silence|rires?)[^)]*\)\s*/i, '').trim();
    for (const r of assistant) t = t.replace(r, '').trim();
    t = t.replace(rePrenom, '').replace(/^\[(?:naïma|naima|sèna|sena|yann)\]\s*:\s*/i, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^[-*•]\s+/gm, '').trim();
    if ((t.startsWith('«') && t.endsWith('»')) || (t.startsWith('"') && t.endsWith('"')) || (t.startsWith('“') && t.endsWith('”'))) {
      t = t.replace(/^«\s*|\s*»$/g, '').replace(/^["“]|["”]$/g, '').trim();
    }
    if (t === av) break;
  }
  t = t.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > 420) t = t.slice(0, 417).trim() + '…';
  return t;
}

// --- Base de données D1 ---

const schemasFaits = new WeakSet();
async function assurerSchema(db) {
  if (!db || schemasFaits.has(db)) return;
  const requetes = [
    `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, auteur TEXT NOT NULL, texte TEXT NOT NULL, fournisseur TEXT NOT NULL, modele TEXT NOT NULL, declencheur TEXT NOT NULL DEFAULT 'cron', cree_le TEXT NOT NULL, horodatage_benin TEXT NOT NULL, jour_benin TEXT NOT NULL, favori INTEGER NOT NULL DEFAULT 0, source_titre TEXT, source_url TEXT, image_data TEXT, image_description TEXT)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_id ON messages (id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_jour ON messages (jour_benin, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_auteur ON messages (auteur, id DESC)`,
    `CREATE TABLE IF NOT EXISTS souvenirs (id INTEGER PRIMARY KEY AUTOINCREMENT, auteurs TEXT NOT NULL, resume TEXT NOT NULL, details TEXT, type TEXT NOT NULL DEFAULT 'quotidien', cree_le TEXT NOT NULL, dernier_usage TEXT)`,
    `CREATE TABLE IF NOT EXISTS humeurs (personnage TEXT PRIMARY KEY, humeur TEXT NOT NULL, note TEXT, mis_a_jour_le TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS sujets (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, texte TEXT NOT NULL, actif INTEGER NOT NULL DEFAULT 1, cree_le TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS compteurs_quota (jour_quota TEXT NOT NULL, fournisseur TEXT NOT NULL, requetes INTEGER NOT NULL DEFAULT 0, limite_jour INTEGER NOT NULL, dernier_appel TEXT, PRIMARY KEY (jour_quota, fournisseur))`,
    `CREATE TABLE IF NOT EXISTS parametres (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL, mis_a_jour_le TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS tentatives_connexion (empreinte_ip TEXT PRIMARY KEY, echecs INTEGER NOT NULL DEFAULT 0, bloque_jusqua TEXT)`,
  ];
  for (const sql of requetes) await db.prepare(sql).run();
  await db.prepare(`INSERT OR IGNORE INTO parametres (cle, valeur, mis_a_jour_le) VALUES ('en_pause', '0', ?)`).bind(new Date().toISOString()).run();
  schemasFaits.add(db);
}

async function listerMessages(db, limite = 100) {
  await assurerSchema(db);
  const res = await db.prepare(`SELECT id, auteur, texte, fournisseur, modele, declencheur, cree_le, horodatage_benin, jour_benin FROM messages ORDER BY id DESC LIMIT ?`).bind(limite).all();
  return (res.results || []).reverse();
}

async function lirePause(db) {
  await assurerSchema(db);
  const row = await db.prepare(`SELECT valeur FROM parametres WHERE cle = 'en_pause'`).first();
  return Boolean(row && row.valeur === '1');
}

async function ecrirePause(db, enPause) {
  await assurerSchema(db);
  await db.prepare(`INSERT INTO parametres (cle, valeur, mis_a_jour_le) VALUES ('en_pause', ?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur, mis_a_jour_le = excluded.mis_a_jour_le`).bind(enPause ? '1' : '0', new Date().toISOString()).run();
  return Boolean(enPause);
}

async function lireQuota(db, jourQuota, fournisseur, limiteJour) {
  await assurerSchema(db);
  const row = await db.prepare(`SELECT requetes, dernier_appel FROM compteurs_quota WHERE jour_quota = ? AND fournisseur = ?`).bind(jourQuota, fournisseur).first();
  const requetes = row ? Number(row.requetes) || 0 : 0;
  return { jourQuota, fournisseur, requetes, limiteJour, dernierAppel: row ? row.dernier_appel : null, atteint: requetes >= limiteJour };
}

async function ajouterQuota(db, jourQuota, fournisseur, limiteJour, iso) {
  await assurerSchema(db);
  await db.prepare(`INSERT INTO compteurs_quota (jour_quota, fournisseur, requetes, limite_jour, dernier_appel) VALUES (?, ?, 1, ?, ?) ON CONFLICT(jour_quota, fournisseur) DO UPDATE SET requetes = requetes + 1, limite_jour = excluded.limite_jour, dernier_appel = excluded.dernier_appel`).bind(jourQuota, fournisseur, limiteJour, iso).run();
  return lireQuota(db, jourQuota, fournisseur, limiteJour);
}

// --- Fournisseurs IA gratuits (Gemini & OpenRouter) ---

async function appelTimeout(url, options, ms = 13000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...options, signal: c.signal }); } finally { clearTimeout(t); }
}

function extraireGeminiInteractions(d) {
  if (!d || typeof d !== 'object') return '';
  if (typeof d.output_text === 'string' && d.output_text.trim()) return d.output_text.trim();
  const out = [];
  for (const s of d.steps || []) {
    if (s && s.type === 'model_output') for (const b of s.content || []) if (b && b.type === 'text') out.push(b.text);
  }
  return out.join('\n').trim();
}

async function appelerGemini(env, system, user) {
  const cle = (env.CLE_GEMINI || '').trim();
  const modele = (env.MODELE_GEMINI || 'gemini-3.5-flash-lite').trim();
  if (!cle) return { ok: false, raison: 'cle_gemini_manquante', fournisseur: 'gemini' };

  try {
    const rep = await appelTimeout('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle },
      body: JSON.stringify({
        model: modele,
        store: false,
        system_instruction: system,
        input: user,
        generation_config: { thinking_level: 'minimal', max_output_tokens: 200 },
        safety_settings: [
          { type: 'dangerous_content', threshold: 'block_medium_and_above' },
          { type: 'harassment', threshold: 'block_medium_and_above' },
          { type: 'sexually_explicit', threshold: 'block_low_and_above' },
        ],
      }),
    });
    if (rep.ok) {
      const d = await rep.json();
      const txt = extraireGeminiInteractions(d);
      return txt ? { ok: true, texte: txt, modele, fournisseur: 'gemini' } : { ok: false, raison: 'securite', fournisseur: 'gemini' };
    }
    const err = await rep.text().catch(() => '');
    if (rep.status === 429 || /resource_exhausted|quota|rate_limit/i.test(err)) return { ok: false, raison: 'limite_atteinte', fournisseur: 'gemini' };
    if (![400, 404, 405, 501].includes(rep.status)) return { ok: false, raison: 'occupe', fournisseur: 'gemini' };
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'gemini' };
  }

  // Repli officiel documenté : generateContent v1beta
  try {
    const rep = await appelTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: 200, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
        safetySettings: [
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
        ],
      }),
    });
    if (!rep.ok) {
      const err = await rep.text().catch(() => '');
      return { ok: false, raison: rep.status === 429 || /quota/i.test(err) ? 'limite_atteinte' : 'occupe', fournisseur: 'gemini' };
    }
    const d = await rep.json();
    const txt = (d?.candidates?.[0]?.content?.parts || []).filter((p) => p && !p.thought && p.text).map((p) => p.text).join('\n').trim();
    return txt ? { ok: true, texte: txt, modele, fournisseur: 'gemini' } : { ok: false, raison: 'securite', fournisseur: 'gemini' };
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'gemini' };
  }
}

async function appelerOpenRouter(env, system, user) {
  const cle = (env.CLE_OPENROUTER || '').trim();
  const modele = (env.MODELE_OPENROUTER || 'google/gemma-4-31b-it:free').trim();
  if (!cle) return { ok: false, raison: 'cle_openrouter_manquante', fournisseur: 'openrouter' };

  const url = 'https://openrouter.ai/api/v1/chat/completions';
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  const tenter = async (body) => {
    const rep = await appelTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` },
      body: JSON.stringify(body),
    }, 14000);
    if (rep.ok) {
      const d = await rep.json();
      const c = d?.choices?.[0]?.message?.content;
      const txt = typeof c === 'string' ? c.trim() : Array.isArray(c) ? c.map((p) => p?.text || '').join('\n').trim() : '';
      return txt ? { ok: true, texte: txt, modele: d.model || body.model, fournisseur: 'openrouter' } : { ok: false, raison: 'vide', fournisseur: 'openrouter' };
    }
    const err = await rep.text().catch(() => '');
    if (rep.status === 429 || rep.status === 402 || /rate.?limit|quota|insufficient credits/i.test(err)) {
      return { ok: false, raison: 'limite_atteinte', fournisseur: 'openrouter' };
    }
    return { ok: false, raison: 'occupe', fournisseur: 'openrouter' };
  };

  try {
    // 1. Modèle gratuit vérifié + replis 100 % gratuits (:free uniquement, jamais payant)
    let res = await tenter({
      model: modele,
      models: Array.from(new Set([modele, 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-lightning:free'])),
      route: 'fallback',
      messages,
      max_tokens: 200,
      temperature: 0.85,
      stream: false,
    });
    if (res.ok || res.raison === 'limite_atteinte') return res;
    // 2. Repli officiel gratuit : Free Models Router (openrouter/free)
    return await tenter({ model: 'openrouter/free', messages, max_tokens: 200, temperature: 0.85, stream: false });
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'openrouter' };
  }
}

// --- Génération d'UN seul message autonome ---

function estSommeilBenin(heureNum) {
  return Number.isFinite(heureNum) && heureNum >= 1 && heureNum < 6;
}

function construirePrompt(personnageId, infos, derniers) {
  const p = PERSONNAGES[personnageId];
  const autre = personnageId === 'naima' ? 'Yann' : 'Naïma';
  const system = `${p.perso}

RÈGLES ABSOLUES :
- Écris UNIQUEMENT en français naturel et familier, comme une vraie discussion privée entre amis sur téléphone.
- Longueur variée : tantôt quelques mots, tantôt une phrase courte, tantôt deux ou trois lignes vivantes. Jamais de long paragraphe.
- Tu peux glisser de temps en temps une petite expression du Bénin ("ça va doucement", "on est ensemble", "cotonou", "doucement"), avec parcimonie et naturel, jamais de caricature.
- INTERDIT : aucune didascalie, aucun décor, aucune action entre astérisques (pas de "*soupire*"), pas de scénario, pas de formule d'assistant ("Bien sûr", "Voici"), pas de liste, pas de leçon de morale.
- INTERDIT STRICT : jamais de suicide, d'automutilation, de violence détaillée ni de contenu sexuel (la solitude, la nostalgie, la fatigue et les émotions restent permises).
- Réponds uniquement par le texte brut d'UN seul message (sans écrire "${p.prenom}:" devant) et n'écris jamais à la place de ${autre}.`;

  const lignes = [`Nous sommes le ${infos.dateComplete}, il est ${infos.horodatageBenin} au Bénin (${infos.momentJour}).`];
  if (derniers.length === 0) {
    lignes.push(`La discussion « Entre nous » vient de commencer et est vide. Écris un premier message naturel et simple à ${autre}.`);
  } else {
    lignes.push('Voici les derniers messages de la discussion (du plus ancien au plus récent) :');
    for (const m of derniers) {
      const nom = PERSONNAGES[m.auteur] ? PERSONNAGES[m.auteur].prenom : m.auteur;
      lignes.push(`- ${nom} (${m.horodatage_benin}) : ${m.texte}`);
    }
    const dernier = derniers[derniers.length - 1];
    lignes.push(
      dernier && dernier.auteur === personnageId
        ? `Tu viens d'écrire. Ajoute une autre petite pensée différente à ${autre}, sans te répéter.`
        : `Réponds naturellement à ${autre} dans la discussion, avec ta personnalité, sans te répéter.`,
    );
  }
  return { system, user: lignes.join('\n') };
}

async function genererUnMessage(env, { cible = 'auto', declencheur = 'cron', maintenant = new Date() } = {}) {
  const db = env.DB;
  if (!db) return { ok: false, statut: 'occupe', raison: 'db_manquante' };
  await assurerSchema(db);
  if (await lirePause(db)) return { ok: false, statut: 'en_pause' };

  const infos = infosBenin(maintenant);
  if (declencheur === 'cron' && estSommeilBenin(infos.heureNum)) return { ok: false, statut: 'sommeil' };

  const derniers = await listerMessages(db, 12);
  const persoId = (cible === 'naima' || cible === 'yann') ? cible : (derniers.length && derniers[derniers.length - 1].auteur === 'naima' ? 'yann' : 'naima');
  const perso = PERSONNAGES[persoId];
  const { system, user } = construirePrompt(persoId, infos, derniers);

  const limGem = Math.min(450, Math.max(5, Number(env.LIMITE_GEMINI_JOUR) || 130));
  const limOr = Math.min(49, Math.max(5, Number(env.LIMITE_OPENROUTER_JOUR) || 45));

  const principal = perso.fournisseur;
  const relais = principal === 'gemini' ? 'openrouter' : 'gemini';
  const ordre = (cible === 'naima' || cible === 'yann') ? [principal] : [principal, relais];

  let derniereRaison = 'occupe';
  for (let i = 0; i < ordre.length; i++) {
    const four = ordre[i];
    const estRelais = i > 0;
    const cleOk = four === 'gemini' ? Boolean((env.CLE_GEMINI || '').trim()) : Boolean((env.CLE_OPENROUTER || '').trim());
    if (!cleOk) {
      derniereRaison = four === 'gemini' ? 'cle_gemini_manquante' : 'cle_openrouter_manquante';
      continue;
    }

    const jourQ = four === 'gemini' ? jourPacifique(maintenant) : jourUtc(maintenant);
    const limite = four === 'gemini' ? limGem : limOr;
    const qAvant = await lireQuota(db, jourQ, four, limite);
    if (qAvant.atteint) { derniereRaison = 'limite_atteinte'; continue; }
    if (qAvant.dernierAppel) {
      const dt = maintenant.getTime() - Date.parse(qAvant.dernierAppel);
      if (Number.isFinite(dt) && dt >= 0 && dt < INTERVALLE_MIN_MS) { derniereRaison = 'patienter'; continue; }
    }

    const res = four === 'gemini' ? await appelerGemini(env, system, user) : await appelerOpenRouter(env, system, user);
    if (res.raison !== 'cle_gemini_manquante' && res.raison !== 'cle_openrouter_manquante') {
      await ajouterQuota(db, jourQ, four, limite, maintenant.toISOString());
    }
    if (!res.ok) { derniereRaison = res.raison || 'occupe'; continue; }

    const texte = nettoyer(res.texte, perso.prenom);
    if (!texte || !estAutorise(texte)) { derniereRaison = 'contenu_filtre'; continue; }

    const fournisseur = estRelais ? `${res.fournisseur} (relais)` : res.fournisseur;
    const modele = res.modele || (four === 'gemini' ? 'gemini-3.5-flash-lite' : 'google/gemma-4-31b-it:free');
    const ins = await db
      .prepare(`INSERT INTO messages (auteur, texte, fournisseur, modele, declencheur, cree_le, horodatage_benin, jour_benin, favori) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`)
      .bind(perso.id, texte, fournisseur, modele, declencheur, infos.isoUtc, infos.horodatageBenin, infos.jourBenin)
      .run();

    return {
      ok: true,
      statut: 'ok',
      relais: estRelais,
      message: { id: ins?.meta?.last_row_id ?? null, auteur: perso.id, texte, fournisseur, modele, declencheur, cree_le: infos.isoUtc, horodatage_benin: infos.horodatageBenin, jour_benin: infos.jourBenin },
    };
  }
  return { ok: false, statut: 'occupe', personnage: persoId, raison: derniereRaison };
}

// --- Interface web mobile-first (HTML / CSS / JS intégrés) ---

const CSS = `
:root{color-scheme:dark;--bg:#0f1116;--card:#171b24;--hdr:#141720;--bd:#262c3b;--tx:#eef1f7;--mut:#98a3b8;--acc:#e8a8be;--pri:#e8a8be;--pritx:#1a1015;--nb:#33212c;--nbd:#4e3140;--nn:#f1a8bf;--nt:#f7ecf0;--yb:#1c2c25;--ybd:#2d483c;--yn:#95d6b4;--yt:#ecf7f1;--ok:#8ecfa8}
html[data-theme=light]{color-scheme:light;--bg:#f6f3ef;--card:#fff;--hdr:#fbf9f6;--bd:#e2dbd2;--tx:#1e1d1c;--mut:#5f5a54;--acc:#9e355a;--pri:#9e355a;--pritx:#fff;--nb:#fce7ef;--nbd:#efc8d7;--nn:#9b2c54;--nt:#25131a;--yb:#e5f4ec;--ybd:#c2e1cf;--yn:#1e6643;--yt:#11241a;--ok:#246b47}
*{box-sizing:border-box}html,body{margin:0;min-height:100dvh;background:var(--bg);color:var(--tx);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}button{cursor:pointer}
.wrap{min-height:100dvh;max-width:680px;margin:0 auto;display:flex;flex-direction:column}
.login{min-height:100dvh;display:grid;place-items:center;padding:20px}
.card{width:100%;max-width:370px;background:var(--card);border:1px solid var(--bd);border-radius:20px;padding:26px 20px}
h1{margin:0;font-size:1.45rem;letter-spacing:-.02em}.sub{margin:6px 0 20px;color:var(--mut);font-size:.93rem}
.inp{width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);outline:none}.inp:focus{border-color:var(--acc)}
.pri{width:100%;margin-top:12px;padding:12px;border:0;border-radius:12px;background:var(--pri);color:var(--pritx);font-weight:600}
.hdr{position:sticky;top:0;z-index:5;background:var(--hdr);border-bottom:1px solid var(--bd);padding:calc(10px + env(safe-area-inset-top)) 12px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.st{margin:2px 0 0;font-size:.78rem;color:var(--mut);display:flex;align-items:center;gap:6px}
.dot{width:7px;height:7px;border-radius:50%;background:var(--ok);display:inline-block}.dot.p{background:var(--mut)}
.acts{display:flex;gap:5px;flex-shrink:0}.btn{border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:10px;padding:6px 9px;font-size:.82rem;font-weight:500}.btn.on{border-color:var(--acc);color:var(--acc)}.btn.pri2{background:var(--pri);color:var(--pritx);border-color:transparent}
.bar{padding:8px 12px;text-align:center;font-size:.84rem;background:var(--card);border-bottom:1px solid var(--bd);color:var(--mut)}.bar[hidden]{display:none}
.feed{flex:1;padding:14px 12px 20px;display:flex;flex-direction:column;gap:10px}
.sep{align-self:center;margin:8px 0 2px;padding:3px 11px;border-radius:999px;font-size:.75rem;color:var(--mut);background:var(--card);border:1px solid var(--bd)}
.row{display:flex;max-width:88%}.bub{width:100%;border-radius:18px;border-top-left-radius:6px;padding:9px 13px 7px;border:1px solid transparent}
.bub[data-a=naima]{background:var(--nb);border-color:var(--nbd);color:var(--nt)}.bub[data-a=yann]{background:var(--yb);border-color:var(--ybd);color:var(--yt)}
.nm{font-size:.78rem;font-weight:650;margin-bottom:2px}.bub[data-a=naima] .nm{color:var(--nn)}.bub[data-a=yann] .nm{color:var(--yn)}
.tx{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.97rem}
.ft{margin-top:5px;display:flex;justify-content:flex-end;align-items:center;gap:10px}.hr{font-size:.74rem;opacity:.72}.cp{border:0;background:transparent;padding:2px 6px;border-radius:6px;font-size:.75rem;color:inherit;opacity:.8}.cp:hover{opacity:1;background:rgba(128,128,128,.18)}
.empty{margin:auto;text-align:center;padding:32px 16px;color:var(--mut)}.empty b{display:block;color:var(--tx);margin-bottom:6px}
.btm{position:sticky;bottom:0;background:var(--hdr);border-top:1px solid var(--bd);padding:9px 12px calc(9px + env(safe-area-inset-bottom))}
.brow{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.bgrp{display:flex;gap:6px}.cnt{font-size:.76rem;color:var(--mut);text-align:right}.meta{margin-top:5px;font-size:.73rem;color:var(--mut)}
`;

const HEAD = `<!doctype html><html lang="fr" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><script>try{var t=localStorage.getItem('en_t');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script><style>${CSS}</style>`;

function pageConnexion(codeOk) {
  const msg = codeOk ? '' : 'Le secret CODE_ACCES n’est pas encore configuré dans Cloudflare (Settings > Variables and Secrets).';
  return `${HEAD}<title>Entre nous — Accès privé</title></head><body><main class="login"><section class="card"><h1>Entre nous</h1><p class="sub">Discussion privée de Naïma et Yann. Entre ton code d’accès.</p><form id="f" autocomplete="off"><input id="c" class="inp" type="password" placeholder="Ton code privé" required ${codeOk ? '' : 'disabled'} autofocus><button class="pri" type="submit" ${codeOk ? '' : 'disabled'}>Ouvrir la discussion</button></form><div id="m" class="bar" style="margin-top:14px;border:0;border-radius:10px;color:var(--acc)" ${msg ? '' : 'hidden'}>${echapper(msg)}</div></section></main><script>document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();var b=e.target.querySelector('button'),m=document.getElementById('m'),c=document.getElementById('c');b.disabled=true;m.hidden=true;try{var r=await fetch('/api/connexion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:c.value.trim()})}),d=await r.json();if(r.ok&&d.ok){location.reload();return}m.textContent=d.message||'Code incorrect.';m.hidden=false;c.select()}catch(_){m.textContent='Connexion impossible.';m.hidden=false}finally{b.disabled=false}})</script></body></html>`;
}

function pageChat() {
  return `${HEAD}<title>Entre nous</title></head><body><div class="wrap">
<header class="hdr"><div><h1 style="font-size:1.06rem">Entre nous</h1><p class="st"><span id="d" class="dot"></span><span id="st">Naïma &amp; Yann…</span></p></div><div class="acts"><button id="bp" class="btn" type="button">Pause</button><button id="bt" class="btn" type="button">Clair</button><button id="bq" class="btn" type="button">Quitter</button></div></header>
<div id="bar" class="bar" hidden></div>
<main id="feed" class="feed" aria-live="polite"></main>
<footer class="btm"><div class="brow"><div class="bgrp"><button id="bn" class="btn pri2" type="button">Naïma (test)</button><button id="by" class="btn" type="button">Yann (test)</button></div><div id="cnt" class="cnt">…</div></div><div id="mt" class="meta">Naïma (Gemini) · Yann (OpenRouter)</div></footer>
</div><script>(function(){
var bp=document.getElementById('bp'),bt=document.getElementById('bt'),bq=document.getElementById('bq'),bn=document.getElementById('bn'),by=document.getElementById('by'),feed=document.getElementById('feed'),bar=document.getElementById('bar'),dot=document.getElementById('d'),st=document.getElementById('st'),cnt=document.getElementById('cnt'),mt=document.getElementById('mt');
var cur=null,tm=null,lastId=null,lastLen=-1,PN={naima:'Naïma',yann:'Yann',sena:'Sèna'},MO=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function th(){bt.textContent=document.documentElement.getAttribute('data-theme')==='light'?'Sombre':'Clair'}
bt.onclick=function(){var n=document.documentElement.getAttribute('data-theme')==='light'?'dark':'light';document.documentElement.setAttribute('data-theme',n);try{localStorage.setItem('en_t',n)}catch(e){}th()};th();
function jFr(j,auj){if(!j)return'';if(j===auj)return'Aujourd’hui';if(auj){var d=new Date(auj+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);if(j===d.toISOString().slice(0,10))return'Hier'}var p=j.split('-').map(Number);if(!p[0])return j;return p[2]+' '+(MO[p[1]-1]||'')+(p[0]===Number((auj||'').slice(0,4))?'':' '+p[0])}
function msg(t,ms){if(tm){clearTimeout(tm);tm=null}if(!t){bar.hidden=true;bar.textContent='';return}bar.textContent=t;bar.hidden=false;if(ms)tm=setTimeout(function(){if(cur&&cur.enPause)msg('Discussion en pause.',0);else msg('',0)},ms)}
async function cp(txt,b){var ok=false;try{await navigator.clipboard.writeText(txt);ok=true}catch(e){var z=document.createElement('textarea');z.value=txt;z.style.position='fixed';z.style.opacity='0';document.body.appendChild(z);z.select();try{ok=document.execCommand('copy')}catch(_){}document.body.removeChild(z)}var o=b.textContent;b.textContent=ok?'Copié ✓':'Erreur';setTimeout(function(){b.textContent=o},1600)}
function draw(e,sc){var list=e.messages||[],auj=e.infosBenin?e.infosBenin.jourBenin:'',lid=list.length?list[list.length-1].id:null;if(!sc&&lid===lastId&&list.length===lastLen)return;lastId=lid;lastLen=list.length;feed.textContent='';if(!list.length){var v=document.createElement('div');v.className='empty';v.innerHTML='<b>La discussion est encore calme.</b>Naïma et Yann parleront entre eux tout seuls toutes les 10 minutes, ou teste-les avec les boutons en bas.';feed.appendChild(v);return}var jp=null;for(var i=0;i<list.length;i++){var m=list[i];if(m.jour_benin&&m.jour_benin!==jp){var sp=document.createElement('div');sp.className='sep';sp.textContent=jFr(m.jour_benin,auj);feed.appendChild(sp);jp=m.jour_benin}var r=document.createElement('article');r.className='row';var b=document.createElement('div');b.className='bub';b.setAttribute('data-a',m.auteur||'naima');var nm=document.createElement('div');nm.className='nm';nm.textContent=PN[m.auteur]||m.auteur;var tx=document.createElement('p');tx.className='tx';tx.textContent=m.texte||'';var ft=document.createElement('div');ft.className='ft';var hr=document.createElement('span');hr.className='hr';hr.textContent=m.horodatage_benin||'';var cb=document.createElement('button');cb.type='button';cb.className='cp';cb.textContent='Copier';(function(t,el){el.onclick=function(){cp(t,el)}})(m.texte||'',cb);ft.appendChild(hr);ft.appendChild(cb);b.appendChild(nm);b.appendChild(tx);b.appendChild(ft);r.appendChild(b);feed.appendChild(r)}if(sc)window.scrollTo({top:document.body.scrollHeight,behavior:'smooth'})}
function apply(e,sc){cur=e;var h=e.infosBenin?e.infosBenin.horodatageBenin:'';if(e.enPause){dot.className='dot p';st.textContent='En pause'+(h?' · Cotonou '+h:'');bp.textContent='Reprendre';bp.classList.add('on');msg('Discussion en pause.',0)}else if(e.sommeilBenin){dot.className='dot p';st.textContent='Naïma & Yann dorment'+(h?' · Cotonou '+h:'');bp.textContent='Pause';bp.classList.remove('on');if(bar.textContent==='Discussion en pause.')msg('',0)}else{dot.className='dot';st.textContent='Naïma & Yann · autonome'+(h?' · Cotonou '+h:'');bp.textContent='Pause';bp.classList.remove('on');if(bar.textContent==='Discussion en pause.')msg('',0)}var g=e.quotaGemini||{requetes:0,limiteJour:130},o=e.quotaOpenRouter||{requetes:0,limiteJour:45},n=e.nbAujourdhui||0;cnt.textContent=n+' msg'+(n>1?'s':'')+' · G '+g.requetes+'/'+g.limiteJour+' · OR '+o.requetes+'/'+o.limiteJour;if(!e.cleGeminiConfiguree&&!e.cleOpenRouterConfiguree)msg('Ajoute les secrets CLE_GEMINI et CLE_OPENROUTER dans Cloudflare.',0);else if(!e.cleGeminiConfiguree)msg('Secret CLE_GEMINI manquant dans Cloudflare.',0);else if(!e.cleOpenRouterConfiguree)msg('Secret CLE_OPENROUTER manquant dans Cloudflare.',0);else mt.textContent='Naïma ('+e.modeleGemini+') · Yann ('+e.modeleOpenRouter+')';draw(e,sc)}
async function load(sc){try{var r=await fetch('/api/etat',{cache:'no-store'});if(r.status===401){location.reload();return}if(r.ok)apply(await r.json(),!!sc)}catch(_){}}
bp.onclick=async function(){if(!cur)return;bp.disabled=true;try{var r=await fetch('/api/pause',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enPause:!cur.enPause})});if(r.status===401){location.reload();return}var d=await r.json();if(d.ok){cur.enPause=d.enPause;apply(cur,false)}}finally{bp.disabled=false}};
async function go(c,b,l,a){bn.disabled=true;by.disabled=true;b.textContent=a;try{var r=await fetch('/api/generer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cible:c})});if(r.status===401){location.reload();return}var d=await r.json();if(d.ok)msg('',0);else msg(d.message||'Occupé pour le moment.',4000);await load(true)}catch(_){msg('Occupé pour le moment.',4000)}finally{bn.disabled=false;by.disabled=false;b.textContent=l}}
bn.onclick=function(){go('naima',bn,'Naïma (test)','Naïma écrit…')};by.onclick=function(){go('yann',by,'Yann (test)','Yann écrit…')};
bq.onclick=async function(){bq.disabled=true;try{await fetch('/api/deconnexion',{method:'POST'})}finally{location.reload()}};
load(true);setInterval(function(){load(false)},25000);
})()</script></body></html>`;
}

// --- Point d'entrée Cloudflare Worker ---

const SECU = { 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store, private' };
const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECU, ...h } });
const html = (c, s = 200) => new Response(c, { status: s, headers: { 'Content-Type': 'text/html; charset=utf-8', ...SECU } });

async function lireJson(req) { try { return await req.json(); } catch { return {}; } }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const m = request.method.toUpperCase();
    const codeOk = Boolean(env && typeof env.CODE_ACCES === 'string' && env.CODE_ACCES.trim());

    if (p === '/sante' && m === 'GET') return json({ ok: true });

    if ((p === '/' || p === '/index.html') && m === 'GET') {
      if (!codeOk) return html(pageConnexion(false));
      return html((await estConnecte(request, env)) ? pageChat() : pageConnexion(true));
    }

    if (p === '/api/connexion' && m === 'POST') {
      if (!codeOk) return json({ ok: false, message: "Le secret CODE_ACCES n'est pas encore configuré dans Cloudflare." }, 503);
      const corps = await lireJson(request);
      if (env.DB) await assurerSchema(env.DB);
      const ip = await empreinteIp(request);
      if (env.DB) {
        const t = await env.DB.prepare('SELECT echecs, bloque_jusqua FROM tentatives_connexion WHERE empreinte_ip = ?').bind(ip).first();
        if (t && t.bloque_jusqua && Date.parse(t.bloque_jusqua) > Date.now()) {
          const min = Math.max(1, Math.ceil((Date.parse(t.bloque_jusqua) - Date.now()) / 60000));
          return json({ ok: false, message: `Trop d’essais. Patiente ${min} min.` }, 429);
        }
      }
      if (!(await verifierCode(typeof corps.code === 'string' ? corps.code : '', env.CODE_ACCES))) {
        if (env.DB) {
          const t = await env.DB.prepare('SELECT echecs FROM tentatives_connexion WHERE empreinte_ip = ?').bind(ip).first();
          const n = (t ? Number(t.echecs) : 0) + 1;
          const bloc = n >= MAX_ECHECS ? new Date(Date.now() + DUREE_BLOCAGE_MS).toISOString() : null;
          await env.DB.prepare('INSERT INTO tentatives_connexion (empreinte_ip, echecs, bloque_jusqua) VALUES (?, ?, ?) ON CONFLICT(empreinte_ip) DO UPDATE SET echecs = excluded.echecs, bloque_jusqua = excluded.bloque_jusqua').bind(ip, n, bloc).run();
        }
        return json({ ok: false, message: 'Code d’accès incorrect.' }, 401);
      }
      if (env.DB) await env.DB.prepare('DELETE FROM tentatives_connexion WHERE empreinte_ip = ?').bind(ip).run();
      return json({ ok: true }, 200, { 'Set-Cookie': cookieSession(await creerJeton(env.CODE_ACCES), request, false) });
    }

    if (p.startsWith('/api/')) {
      if (!codeOk) return json({ ok: false, message: "Le secret CODE_ACCES n'est pas encore configuré dans Cloudflare." }, 503);
      if (!(await estConnecte(request, env))) return json({ ok: false, message: 'Accès non autorisé.' }, 401);
      if (!env.DB) return json({ ok: false, message: 'La liaison D1 (DB) n’est pas encore reliée au Worker.' }, 503);
      try {
        if (p === '/api/deconnexion' && m === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': cookieSession('', request, true) });
        if (p === '/api/etat' && m === 'GET') {
          await assurerSchema(env.DB);
          const now = new Date();
          const infos = infosBenin(now);
          const limGem = Math.min(450, Math.max(5, Number(env.LIMITE_GEMINI_JOUR) || 130));
          const limOr = Math.min(49, Math.max(5, Number(env.LIMITE_OPENROUTER_JOUR) || 45));
          const [messages, enPause, nbRow, quotaGemini, quotaOpenRouter] = await Promise.all([
            listerMessages(env.DB, 120),
            lirePause(env.DB),
            env.DB.prepare('SELECT COUNT(*) AS total FROM messages WHERE jour_benin = ?').bind(infos.jourBenin).first(),
            lireQuota(env.DB, jourPacifique(now), 'gemini', limGem),
            lireQuota(env.DB, jourUtc(now), 'openrouter', limOr),
          ]);
          return json({
            messages,
            enPause,
            nbAujourdhui: nbRow ? Number(nbRow.total) || 0 : 0,
            infosBenin: infos,
            sommeilBenin: estSommeilBenin(infos.heureNum),
            quotaGemini,
            quotaOpenRouter,
            modeleGemini: 'gemini-3.5-flash-lite',
            modeleOpenRouter: 'google/gemma-4-31b-it:free',
            cleGeminiConfiguree: Boolean((env.CLE_GEMINI || '').trim()),
            cleOpenRouterConfiguree: Boolean((env.CLE_OPENROUTER || '').trim()),
          });
        }
        if (p === '/api/pause' && m === 'POST') {
          const corps = await lireJson(request);
          const next = typeof corps.enPause === 'boolean' ? corps.enPause : !(await lirePause(env.DB));
          return json({ ok: true, enPause: await ecrirePause(env.DB, next) });
        }
        if (p === '/api/generer' && m === 'POST') {
          const corps = await lireJson(request);
          const cible = corps && (corps.cible === 'naima' || corps.cible === 'yann') ? corps.cible : 'auto';
          const res = await genererUnMessage(env, { cible, declencheur: 'test' });
          if (res.ok) return json({ ok: true, statut: 'ok', message: res.message, relais: Boolean(res.relais) });
          const pr = PERSONNAGES[res.personnage || cible]?.prenom || 'Cet ami';
          if (res.statut === 'en_pause') return json({ ok: false, statut: 'en_pause', message: 'La discussion est en pause.' });
          if (res.raison === 'cle_gemini_manquante') return json({ ok: false, statut: 'occupe', message: "Le secret CLE_GEMINI n'est pas encore configuré dans Cloudflare." });
          if (res.raison === 'cle_openrouter_manquante') return json({ ok: false, statut: 'occupe', message: "Le secret CLE_OPENROUTER n'est pas encore configuré dans Cloudflare." });
          if (res.raison === 'patienter') return json({ ok: false, statut: 'occupe', message: `${pr} vient tout juste d’écrire. Patiente quelques secondes.` });
          return json({ ok: false, statut: 'occupe', message: cible === 'auto' ? 'Naïma et Yann sont occupés pour le moment.' : `${pr} est occupé${pr === 'Naïma' ? 'e' : ''} pour le moment.` });
        }
        return json({ ok: false, message: 'Route introuvable.' }, 404);
      } catch {
        return json({ ok: false, message: 'Service momentanément indisponible.' }, 503);
      }
    }

    return new Response('Introuvable', { status: 404, headers: SECU });
  },

  async scheduled(controller, env, ctx) {
    const exec = async () => {
      try {
        const dt = controller && Number.isFinite(controller.scheduledTime) ? new Date(controller.scheduledTime) : new Date();
        await genererUnMessage(env, { cible: 'auto', declencheur: 'cron', maintenant: dt });
      } catch {
        if (controller?.noRetry) controller.noRetry();
      }
    };
    if (ctx?.waitUntil) { ctx.waitUntil(exec()); return; }
    await exec();
  },
};
