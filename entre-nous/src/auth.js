// Authentification privée par secret CODE_ACCES + cookie de session signé HMAC-SHA256.

export const NOM_COOKIE_SESSION = 'entre_nous_session';
const DUREE_SESSION_SECONDES = 60 * 60 * 24 * 30; // 30 jours
const MAX_ECHECS_CONNEXION = 10;
const DUREE_BLOCAGE_MINUTES = 15;

function encoderTexte(str) {
  return new TextEncoder().encode(str);
}

function versHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(texte) {
  const buf = await crypto.subtle.digest('SHA-256', encoderTexte(texte));
  return versHex(new Uint8Array(buf));
}

function comparaisonConstante(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function estCodeAccesConfigure(env) {
  return Boolean(env && typeof env.CODE_ACCES === 'string' && env.CODE_ACCES.trim().length > 0);
}

export async function verifierCodeAcces(fourni, attendu) {
  if (typeof fourni !== 'string' || typeof attendu !== 'string' || !attendu) return false;
  const netFourni = fourni.trim();
  const netAttendu = attendu.trim();
  if (!netFourni || !netAttendu) return false;
  const [h1, h2] = await Promise.all([sha256Hex(netFourni), sha256Hex(netAttendu)]);
  return comparaisonConstante(h1, h2);
}

async function obtenirCleHmac(codeAcces) {
  const materiau = await crypto.subtle.digest(
    'SHA-256',
    encoderTexte(`entre-nous-session-v1:${codeAcces.trim()}`),
  );
  return crypto.subtle.importKey('raw', materiau, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function signerPayload(payload, codeAcces) {
  const cle = await obtenirCleHmac(codeAcces);
  const signature = await crypto.subtle.sign('HMAC', cle, encoderTexte(payload));
  return versHex(new Uint8Array(signature));
}

export async function creerJetonSession(codeAcces, maintenantMs = Date.now()) {
  const exp = Math.floor(maintenantMs / 1000) + DUREE_SESSION_SECONDES;
  const octets = new Uint8Array(8);
  crypto.getRandomValues(octets);
  const nonce = versHex(octets);
  const payload = `v1.${exp}.${nonce}`;
  const sig = await signerPayload(payload, codeAcces);
  return `${payload}.${sig}`;
}

export async function verifierJetonSession(jeton, codeAcces, maintenantMs = Date.now()) {
  if (!jeton || typeof jeton !== 'string' || !codeAcces) return false;
  const parts = jeton.split('.');
  if (parts.length !== 4) return false;
  const [version, expStr, nonce, sigFournie] = parts;
  if (version !== 'v1' || !expStr || !nonce || !sigFournie) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(maintenantMs / 1000)) return false;

  const payload = `${version}.${expStr}.${nonce}`;
  const sigAttendue = await signerPayload(payload, codeAcces);
  return comparaisonConstante(sigFournie, sigAttendue);
}

export function lireCookie(request, nom) {
  const entete = request.headers.get('Cookie');
  if (!entete) return null;
  const morceaux = entete.split(';');
  for (const m of morceaux) {
    const idx = m.indexOf('=');
    if (idx === -1) continue;
    const c = m.slice(0, idx).trim();
    const v = m.slice(idx + 1).trim();
    if (c === nom) {
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return null;
}

export function construireEnteteCookieSession(jeton, request) {
  const url = new URL(request.url);
  const estHttps =
    url.protocol === 'https:' ||
    (request.headers.get('x-forwarded-proto') || '').toLowerCase() === 'https';
  const attributs = [
    `${NOM_COOKIE_SESSION}=${encodeURIComponent(jeton)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${DUREE_SESSION_SECONDES}`,
  ];
  if (estHttps) {
    attributs.push('Secure');
  }
  return attributs.join('; ');
}

export function construireEnteteCookieEfface(request) {
  const url = new URL(request.url);
  const estHttps =
    url.protocol === 'https:' ||
    (request.headers.get('x-forwarded-proto') || '').toLowerCase() === 'https';
  const attributs = [
    `${NOM_COOKIE_SESSION}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (estHttps) {
    attributs.push('Secure');
  }
  return attributs.join('; ');
}

export async function estAuthentifie(request, env) {
  if (!estCodeAccesConfigure(env)) return false;

  // 1. Jeton Bearer (pratique pour les tests locaux ou appels directs)
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const jetonBearer = authHeader.slice(7).trim();
    if (await verifierCodeAcces(jetonBearer, env.CODE_ACCES)) {
      return true;
    }
  }

  // 2. Cookie de session signé HMAC-SHA256
  const cookieVal = lireCookie(request, NOM_COOKIE_SESSION);
  if (cookieVal) {
    return verifierJetonSession(cookieVal, env.CODE_ACCES);
  }

  return false;
}

export async function calculerEmpreinteIp(request) {
  const ipBrute =
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'local';
  const hash = await sha256Hex(`ip:${ipBrute}`);
  return hash.slice(0, 32);
}

export async function verifierTentativesConnexion(db, empreinteIp, maintenant = new Date()) {
  if (!db) return { bloque: false };
  try {
    const ligne = await db
      .prepare('SELECT echecs, bloque_jusqua FROM tentatives_connexion WHERE empreinte_ip = ?')
      .bind(empreinteIp)
      .first();
    if (!ligne || !ligne.bloque_jusqua) return { bloque: false };

    const finBlocage = Date.parse(ligne.bloque_jusqua);
    if (Number.isFinite(finBlocage) && finBlocage > maintenant.getTime()) {
      const minutesRestantes = Math.max(1, Math.ceil((finBlocage - maintenant.getTime()) / 60000));
      return { bloque: true, minutesRestantes };
    }
    return { bloque: false };
  } catch {
    return { bloque: false };
  }
}

export async function enregistrerEchecConnexion(db, empreinteIp, maintenant = new Date()) {
  if (!db) return;
  try {
    const ligne = await db
      .prepare('SELECT echecs FROM tentatives_connexion WHERE empreinte_ip = ?')
      .bind(empreinteIp)
      .first();
    const echecs = (ligne ? Number(ligne.echecs) : 0) + 1;
    let bloqueJusqua = null;
    if (echecs >= MAX_ECHECS_CONNEXION) {
      bloqueJusqua = new Date(maintenant.getTime() + DUREE_BLOCAGE_MINUTES * 60000).toISOString();
    }
    await db
      .prepare(
        `INSERT INTO tentatives_connexion (empreinte_ip, echecs, bloque_jusqua)
         VALUES (?, ?, ?)
         ON CONFLICT(empreinte_ip) DO UPDATE SET echecs = excluded.echecs, bloque_jusqua = excluded.bloque_jusqua`,
      )
      .bind(empreinteIp, echecs, bloqueJusqua)
      .run();
  } catch {
    // Ne bloque jamais l'authentification si la table n'est pas encore prête
  }
}

export async function reinitialiserEchecsConnexion(db, empreinteIp) {
  if (!db) return;
  try {
    await db
      .prepare('DELETE FROM tentatives_connexion WHERE empreinte_ip = ?')
      .bind(empreinteIp)
      .run();
  } catch {
    // Ignorer proprement
  }
}
