// Fournisseur Google Gemini API (offre gratuite, sans carte bancaire).
// Basé sur la documentation officielle Google AI Studio (décembre 2026) :
// - Endpoint recommandé : POST https://generativelanguage.googleapis.com/v1/interactions (store: false)
// - Repli supporté : POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
// - Pas de temperature / top_p / top_k (dépréciés sur gemini-3.5-flash-lite et modèles récents).

export const MODELE_GEMINI_PAR_DEFAUT = 'gemini-3.5-flash-lite';
const DELAI_MAX_MS = 12000;

function extraireTexteInteractions(data) {
  if (!data || typeof data !== 'object') return '';
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (!Array.isArray(data.steps)) return '';
  const morceaux = [];
  for (const step of data.steps) {
    if (step && step.type === 'model_output' && Array.isArray(step.content)) {
      for (const bloc of step.content) {
        if (bloc && bloc.type === 'text' && typeof bloc.text === 'string') {
          morceaux.push(bloc.text);
        }
      }
    }
  }
  return morceaux.join('\n').trim();
}

function extraireTexteGenerateContent(data) {
  if (!data || typeof data !== 'object') return '';
  const candidats = Array.isArray(data.candidates) ? data.candidates : [];
  const premier = candidats[0];
  if (!premier || !premier.content || !Array.isArray(premier.content.parts)) return '';
  return premier.content.parts
    .filter((p) => p && typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('\n')
    .trim();
}

function estErreurQuota(status, corpsTexte) {
  if (status === 429) return true;
  const bas = (corpsTexte || '').toLowerCase();
  return (
    bas.includes('resource_exhausted') ||
    bas.includes('quota') ||
    bas.includes('rate_limit') ||
    bas.includes('too many requests')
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

export async function genererTexteGemini({
  cleApi,
  modele = MODELE_GEMINI_PAR_DEFAUT,
  consigneSysteme,
  promptUtilisateur,
  maxOutputTokens = 200,
  fetchImpl = fetch,
}) {
  if (!cleApi || typeof cleApi !== 'string' || !cleApi.trim()) {
    return { ok: false, raison: 'cle_manquante', fournisseur: 'gemini' };
  }

  const modeleChoisi = (modele || MODELE_GEMINI_PAR_DEFAUT).trim();

  // 1. Appel principal : Interactions API v1 (officiellement recommandé en décembre 2026)
  try {
    const rep = await appelerAvecTimeout(
      'https://generativelanguage.googleapis.com/v1/interactions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleApi.trim(),
        },
        body: JSON.stringify({
          model: modeleChoisi,
          store: false,
          system_instruction: consigneSysteme,
          input: promptUtilisateur,
          generation_config: {
            thinking_level: 'minimal',
            max_output_tokens: maxOutputTokens,
          },
          safety_settings: [
            { type: 'dangerous_content', threshold: 'block_medium_and_above' },
            { type: 'harassment', threshold: 'block_medium_and_above' },
            { type: 'sexually_explicit', threshold: 'block_low_and_above' },
          ],
        }),
      },
      fetchImpl,
    );

    if (rep.ok) {
      const data = await rep.json();
      if (data && data.status === 'failed') {
        return { ok: false, raison: 'occupe', fournisseur: 'gemini' };
      }
      const texte = extraireTexteInteractions(data);
      if (!texte) {
        return { ok: false, raison: 'securite', fournisseur: 'gemini' };
      }
      return { ok: true, texte, modele: modeleChoisi, fournisseur: 'gemini' };
    }

    const corpsErr = await rep.text().catch(() => '');
    if (estErreurQuota(rep.status, corpsErr)) {
      return { ok: false, raison: 'limite_atteinte', fournisseur: 'gemini' };
    }

    // Si l'endpoint Interactions refuse avec 404 / 400 / 405 / 501, on tente le repli officiel generateContent
    if (![400, 404, 405, 501].includes(rep.status)) {
      return { ok: false, raison: 'occupe', fournisseur: 'gemini', status: rep.status };
    }
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'gemini' };
  }

  // 2. Repli officiel documenté : generateContent v1beta
  try {
    const urlRepli = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modeleChoisi)}:generateContent`;
    const rep = await appelerAvecTimeout(
      urlRepli,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleApi.trim(),
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: consigneSysteme }] },
          contents: [{ role: 'user', parts: [{ text: promptUtilisateur }] }],
          generationConfig: {
            maxOutputTokens,
            thinkingConfig: { thinkingLevel: 'MINIMAL' },
          },
          safetySettings: [
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
          ],
        }),
      },
      fetchImpl,
    );

    if (!rep.ok) {
      const corpsErr = await rep.text().catch(() => '');
      if (estErreurQuota(rep.status, corpsErr)) {
        return { ok: false, raison: 'limite_atteinte', fournisseur: 'gemini' };
      }
      return { ok: false, raison: 'occupe', fournisseur: 'gemini', status: rep.status };
    }

    const data = await rep.json();
    const texte = extraireTexteGenerateContent(data);
    if (!texte) {
      return { ok: false, raison: 'securite', fournisseur: 'gemini' };
    }
    return { ok: true, texte, modele: modeleChoisi, fournisseur: 'gemini' };
  } catch {
    return { ok: false, raison: 'erreur_reseau', fournisseur: 'gemini' };
  }
}
