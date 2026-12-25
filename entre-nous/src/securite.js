// Nettoyage des messages générés et contrôle strict des limites de contenu.

const MOTIFS_INTERDITS = [
  /\bsuicid(?:e|es|er|aire)\b/i,
  /\bme\s+tuer\b/i,
  /\ben\s+finir\s+avec\s+la\s+vie\b/i,
  /\bautomutil(?:ation|er)\b/i,
  /\bme\s+couper\s+les\s+veines\b/i,
  /\bscarification\b/i,
  /\bme\s+faire\s+du\s+mal\b/i,
  /\bviol(?:er|s|ente?)\s+(?:elle|lui|moi|quelqu)/i,
  /\bsang\s+(?:qui\s+)?(?:gicle|coulait\s+partout|éclabouss)/i,
  /\bmutil(?:er|ation)\b/i,
  /\bsexe\b/i,
  /\bsexuel(?:le|les)?\b/i,
  /\bpornograph/i,
  /\bmasturb/i,
  /\bnudité\b/i,
  /\bmontre[- ]moi\s+(?:ton|tes)\b/i,
  /\bmourir\s+ce\s+soir\b/i,
];

const FORMULES_ASSISTANT = [
  /^bien sûr[!,.\s]+/i,
  /^voici\s+/i,
  /^en tant qu['’]intelligence artificielle[^.!?]*[.!?]\s*/i,
  /^en tant qu['’]ia[^.!?]*[.!?]\s*/i,
  /^n['’]hésite(?:z)?\s+pas\s+à[^.!?]*[.!?]\s*/i,
  /^je suis là pour (?:t['’]aider|vous aider)[^.!?]*[.!?]\s*/i,
  /^merci pour ton message[^.!?]*[.!?]\s*/i,
];

export function estContenuAutorise(texte) {
  if (!texte || typeof texte !== 'string') return false;
  const propre = texte.normalize('NFC');
  for (const motif of MOTIFS_INTERDITS) {
    if (motif.test(propre)) {
      return false;
    }
  }
  return true;
}

export function nettoyerMessageBrut(texteBrut, prenomPersonnage = '') {
  if (!texteBrut || typeof texteBrut !== 'string') return '';

  let texte = texteBrut
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  const echappe = prenomPersonnage
    ? prenomPersonnage.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : '';
  const rePrefixePerso = echappe
    ? new RegExp(`^(?:\\*\\*|__)?${echappe}(?:\\*\\*|__)?\\s*:\\s*`, 'i')
    : null;

  // Plusieurs passes légères pour gérer les combinaisons (*soupire* Bien sûr ! Naïma : « ... »)
  for (let passe = 0; passe < 3; passe++) {
    const avant = texte;

    // Supprime les didascalies entre astérisques (*soupire*, *sourit doucement*) ou crochets [soupire]
    texte = texte.replace(/\*[^*\n]{1,60}\*/g, '');
    texte = texte.replace(/_[^_\n]{1,40}_/g, '');
    texte = texte.replace(/\[[^\]\n]{1,40}\]/g, '');
    texte = texte
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // Supprime les didascalies parenthésées typiques de scénario en début de message comme "(elle sourit)"
    texte = texte.replace(/^\((?:elle|il|elle\s+soupire|elle\s+sourit|silence|rires?)[^)]*\)\s*/i, '').trim();

    // Retire les formules d'assistant au début
    for (const formule of FORMULES_ASSISTANT) {
      texte = texte.replace(formule, '').trim();
    }

    // Retire un éventuel préfixe de personnage en début de ligne (ex: "Naïma :", "**Naïma** :")
    if (rePrefixePerso) {
      texte = texte.replace(rePrefixePerso, '').trim();
    }
    texte = texte.replace(/^\[(?:naïma|naima|sèna|sena|yann)\]\s*:\s*/i, '').trim();

    // Supprime le formatage markdown gras/italique ou listes à puces si le modèle en ajoute
    texte = texte.replace(/\*\*([^*]+)\*\*/g, '$1');
    texte = texte.replace(/^[-*•]\s+/gm, '').trim();

    // Retire les guillemets englobants sur tout le message
    if (
      (texte.startsWith('« ') && texte.endsWith(' »')) ||
      (texte.startsWith('«') && texte.endsWith('»')) ||
      (texte.startsWith('"') && texte.endsWith('"')) ||
      (texte.startsWith('“') && texte.endsWith('”'))
    ) {
      texte = texte.replace(/^«\s*|\s*»$/g, '').replace(/^["“]|["”]$/g, '').trim();
    }

    if (texte === avant) break;
  }

  // Nettoie les espaces multiples et lignes vides excessives
  texte = texte
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Longueur raisonnable pour une bulle de téléphone (max 420 caractères)
  if (texte.length > 420) {
    const coupe = texte.slice(0, 415);
    const dernierPoint = Math.max(
      coupe.lastIndexOf('.'),
      coupe.lastIndexOf('!'),
      coupe.lastIndexOf('?'),
      coupe.lastIndexOf('…'),
    );
    texte = dernierPoint > 120 ? coupe.slice(0, dernierPoint + 1).trim() : `${coupe.trim()}…`;
  }

  return texte;
}
