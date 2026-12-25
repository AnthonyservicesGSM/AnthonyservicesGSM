// Fournisseur OpenRouter (modèles strictement gratuits : google/gemma-4-31b-it:free + repli openrouter/free).
// Vérifié dans la documentation officielle OpenRouter (décembre 2026) :
// - Endpoint OpenAI compatible : POST https://openrouter.ai/api/v1/chat/completions
// - N'envoie pas HTTP-Referer pour garder la discussion 100 % privée hors des classements publics OpenRouter.
// - N'utilise QUE des identifiants gratuits (:free et openrouter/free) -> aucun frais possible.

export const MODELE_OPENROUTER_PAR_DEFAUT = 'google/gemma-4-31b-it:free';
const MODELES_GRATUITS_REPLI = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
];
const DELAI_MAX_MS = 14000;

function extraireTexteChatCompletion(data) {
  if (!data || typeof data !== 'object') return '';
  const choix = Array.isArray(data.choices) ? data.choices[0] : null;
  if (!choix || !choix.message) return '';
  const contenu = choix.message.content;
  if (typeof contenu === 'string') return contenu.trim();
  if (Array.isArray(contenu)) {
    return contenu
      .filter((p) => p && typeof p.text === 'string')
      .map((p) => p.text)
      .join('\n')
      .trim();
  }
  return '';
}

function estErreurLimite(status, corpsTexte) {
  if (status === 429 || status === 402) return true;
  const bas = (corpsTexte || '').toLowerCase();
  return (
    bas.includes('rate limit') ||
    bas.includes('rate_limit') ||
    bas.includes('too many requests') ||
    bas.includes('quota') ||
    bas.includes('insufficient credits')
  );
}

async function appelerAvecTimeout(url, options, fetchImpl) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
  try {
    return await fetchImpl(url, { ...options, signal: controleur.signal });
  } finally {
    clearTimeout(minuteur);
  }
}

export async function genererTexteOpenRouter({
  cleApi,
  modele = MODELE_OPENROUTER_PAR_DEFAUT,
  consigneSysteme,
  promptUtilisateur,
  maxTokens = 200,
  fetchImpl = fetch,
}) {
  if (!cleApi || typeof cleApi !== 'string' || !cleApi.trim()) {
    return { ok: false, raison: 'cle_manquante', fournisseur: 'openrouter' };
  }

  const modeleChoisi = (modele || MODELE_OPENROUTER_PAR_DEFAUT).trim();
  const url = 'https://openrouter.ai/api/v1/chat/completions';
  const messages = [
    { role: 'system', content: consigneSysteme },
    { role: 'user', content: promptUtilisateur },
  ];

  async function tenterCorps(corps) {
    const rep = await appelerAvecTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleApi.trim()}`,
        },
        body: JSON.stringify(corps),
      },
      fetchImpl,
    );

    if (rep.ok) {
      const data = await rep.json();
      const texte = extraireTexteChatCompletion(data);
      if (!texte) {
        return { ok: false, raison: 'vide', fournisseur: 'openrouter' };
      }
      const modeleUtilise = typeof data.model === 'string' && data.model ? data.model : corps.model;
      return { ok: true, texte, modele: modeleUtilise, fournisseur: 'openrouter' };
    }

    const corpsErr = await rep.text().catch(() => '');
    if (estErreurLimite(rep.status, corpsErr)) {
      return { ok: false, raison: 'limite_atteinte', fournisseur: 'openrouter' };
    }
    return { ok: false, raison: 'occupe', status: rep.status, fournisseur: 'openrouter' };
  }

  try {
    // 1. Appel principal avec un modèle gratuit vérifié + liste de secours 100 % gratuite
    const listeModeles = [modeleChoisi, ...MODELES_GRATUITS_REPLI.filter((m) => m !== modeleChoisi)];
    let res = await tenterCorps({
      model: modeleChoisi,
      models: listeModeles,
      route: 'fallback',
      messages,
      max_tokens: maxTokens,
      temperature: 0.85,
      stream: false,
    });

    if (res.ok || res.raison === 'limite_atteinte') {
      return res;
    }

    // 2. Repli officiel gratuit : Free Models Router (openrouter/free) — route uniquement vers des modèles gratuits
    res = await tenterCorps({
      model: 'openrouter/free',
      messages,
      max_tokens: maxTokens,
      temperature: 0.85,
      stream: false,
    });
    return res;
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'openrouter' };
  }
}
