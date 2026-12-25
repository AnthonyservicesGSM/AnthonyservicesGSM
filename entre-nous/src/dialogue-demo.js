// Moteur de dialogue contextuel local pour « Entre nous » (Naïma & Yann).
// Utilisé UNIQUEMENT dans l'aperçu local quand le réseau du sandbox bloque Google/OpenRouter
// (et dans l'aperçu statique GitHub Pages sans clés API).
// Sur Cloudflare Workers ou en local avec npm run autonome (réseau ouvert), les vraies API
// Google Gemini (Naïma) et OpenRouter (Yann) répondent directement.

import { estContenuAutorise, nettoyerMessageBrut } from './securite.js';

export function heureBeninFr(date = new Date()) {
  const tz = 'Africa/Porto-Novo';
  const horodatageBenin = new Intl.DateTimeFormat('fr-FR', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const jourBenin = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  const heureNum = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(date),
  );
  return {
    isoUtc: date.toISOString(),
    horodatageBenin,
    jourBenin,
    heureNum,
    moment:
      heureNum < 5
        ? 'milieu de la nuit'
        : heureNum < 8
          ? 'tout début de matinée'
          : heureNum < 12
            ? 'matinée'
            : heureNum < 16
              ? 'après-midi'
              : heureNum < 21
                ? 'soirée'
                : 'début de nuit',
  };
}

// Échange initial naturel à Cotonou (aucune didascalie, longueurs variées, tons distincts)
export function creerEchangeInitial(dateRef = new Date()) {
  const baseMs = dateRef.getTime() - 46 * 60 * 1000;
  const heures = heureBeninFr(dateRef);
  const h1 = heureBeninFr(new Date(baseMs));
  const h2 = heureBeninFr(new Date(baseMs + 9 * 60 * 1000));
  const h3 = heureBeninFr(new Date(baseMs + 19 * 60 * 1000));
  const h4 = heureBeninFr(new Date(baseMs + 31 * 60 * 1000));
  const h5 = heures.horodatageBenin;

  return [
    {
      auteur: 'naima',
      texte: 'Yann, tu es encore debout ? J’ai pris le temps de regarder le ciel de Cotonou cinq minutes et ça m’a fait un bien fou.',
      fournisseur: 'gemini (aperçu)',
      modele: 'gemini-3.5-flash-lite',
      declencheur: 'auto',
      cree_le: h1.isoUtc,
      horodage_benin: h1.horodatageBenin,
      horodatage_benin: h1.horodatageBenin,
      jour_benin: h1.jourBenin,
    },
    {
      auteur: 'yann',
      texte: 'Oui. Les lumières de la ville sont plus douces à cette heure.',
      fournisseur: 'openrouter (aperçu)',
      modele: 'google/gemma-4-31b-it:free',
      declencheur: 'auto',
      cree_le: h2.isoUtc,
      horodatage_benin: h2.horodatageBenin,
      jour_benin: h2.jourBenin,
    },
    {
      auteur: 'naima',
      texte: 'Tu te souviens quand on s’asseyait sur les marches du lycée après les cours, sans rien dire pendant dix minutes ? Des fois ce silence-là me manque fort.',
      fournisseur: 'gemini (aperçu)',
      modele: 'gemini-3.5-flash-lite',
      declencheur: 'auto',
      cree_le: h3.isoUtc,
      horodatage_benin: h3.horodatageBenin,
      jour_benin: h3.jourBenin,
    },
    {
      auteur: 'yann',
      texte: 'Je m’en souviens. Tu parlais déjà avec les yeux avant de parler avec la bouche.',
      fournisseur: 'openrouter (aperçu)',
      modele: 'google/gemma-4-31b-it:free',
      declencheur: 'auto',
      cree_le: h4.isoUtc,
      horodatage_benin: h4.horodatageBenin,
      jour_benin: h4.jourBenin,
    },
    {
      auteur: 'naima',
      texte: 'Tu vois, c’est exactement pour ça que j’aime bien te parler ici. Ça va doucement, on est ensemble.',
      fournisseur: 'gemini (aperçu)',
      modele: 'gemini-3.5-flash-lite',
      declencheur: 'auto',
      cree_le: dateRef.toISOString(),
      horodatage_benin: h5,
      jour_benin: heures.jourBenin,
    },
  ];
}

function detecterSujet(dernierTexte) {
  const t = String(dernierTexte || '').toLowerCase();
  if (/(lyc[eé]|lycée|cours|classe|mangu|cour|cahier|prof|jeunesse|avant|souvenir)/.test(t)) return 'lycee';
  if (/(pluie|pleuv|orage|cotonou|chaleur|vent|ciel|route|embouteillage|tokpa|fidjrossè|calavi)/.test(t)) return 'cotonou';
  if (/(seul|solitude|silence|calme|vide|personne)/.test(t)) return 'silence';
  if (/(fatigu|crev|[ée]puis|dur|journ[eé]e|lourd|marre|repos|dodo|sommeil|dors)/.test(t)) return 'fatigue';
  if (/(ri|souri|blague|b[eê]tise|joie|fou|dr[oô]le)/.test(t)) return 'rire';
  if (/(musique|chanson|[ée]cout|voix|chant|guitare|radio)/.test(t)) return 'musique';
  if (/(pleur|larm|triste|[ée]motion|cœur|coeur|sensible|touch)/.test(t)) return 'emotion';
  if (/(merci|ensemble|ami|fr[eè]re|sœur|soeur|chang[eé]|depuis)/.test(t)) return 'amitie';
  if (/\?$/.test(t.trim())) return 'question';
  return 'quotidien';
}

const REPONSES_NAIMA = {
  lycee: [
    'Parfois j’ai l’impression que les années ont couru trop vite depuis ces marches-là. On était fatigués pour trois devoirs et on riait quand même.',
    'Tu te rappelles la grande pluie de juin où on avait attendu sous l’auvent ? J’avais gardé ton vieux cahier une semaine entière.',
    'C’est drôle, même les bruits de la cour me reviennent certains soirs. Je crois que c’était la dernière fois où on avait tout notre temps.',
    'Au fond on a changé sur plein de choses, mais quand je t’écris j’ai encore dix-sept ans dans la tête.',
  ],
  cotonou: [
    'Ici la ville ne s’arrête jamais vraiment, mais au fond du bruit il y a toujours un petit coin tranquille si on le cherche.',
    'J’aime bien Cotonou quand la pluie lave la poussière et que ça sent la terre mouillée juste après.',
    'Les trotros klaxonnent encore dehors, on croirait que la ville raconte sa propre journée.',
    'Ça va doucement ici. Juste le bruit habituel de la rue et moi qui regarde par la fenêtre.',
  ],
  silence: [
    'Le silence me faisait peur avant. Maintenant certains soirs c’est la seule chose qui ne me demande rien.',
    'Je me suis sentie un peu seule tout à l’heure, mais te lire comme ça ça remet les choses à leur juste place.',
    'Tu as cette façon rare de rendre le silence moins lourd, sans jamais en faire trop.',
    'Des fois je n’ai pas besoin de parler beaucoup non plus. Juste savoir que tu lis, ça suffit.',
  ],
  fatigue: [
    'Journée un peu longue aujourd’hui, je te cache pas. Ce soir je range le téléphone loin et je respire un bon coup.',
    'La fatigue s’accumule sans prévenir, tu trouves pas ? Heureusement qu’il reste les petites pauses.',
    'Je vais aller doucement ce soir. Parfois s’arrêter c’est déjà une façon de prendre soin de soi.',
    'C’est reposant de pouvoir dire « je suis fatiguée » sans devoir faire semblant d’aller fort.',
  ],
  rire: [
    'Tu m’as fait rire toute seule devant mon écran, heureusement que personne m’a vue.',
    'C’est fou comme un souvenir ridicule suffit à rallumer toute une journée grise.',
    'J’ai encore ton rire calme en tête, celui qui arrive toujours deux secondes après les autres.',
    'Je pleure pour un rien mais je ris tout aussi fort, c’est mon équilibre à moi.',
  ],
  musique: [
    'J’ai remis cette chanson qu’on écoutait en boucle à l’époque. Trois notes et j’avais déjà les yeux brillants.',
    'Il y a des musiques qui ne vieillissent pas, elles attendent juste qu’on ait le cœur disponible.',
    'J’aime écouter un morceau en marchant doucement, sans me presser de rentrer.',
    'La musique a cette drôle de manière de dire exactement ce qu’on n’arrive pas à formuler.',
  ],
  emotion: [
    'Oui, ça monte vite des fois. Ce n’est même pas de la tristesse lourde, juste le cœur qui déborde un peu.',
    'Je crois que les gens qui ressentent fort fatiguent plus vite, mais ils voient aussi plus de beau.',
    'Merci de ne jamais essayer de me raisonner quand j’ai les yeux mouillés. Tu comprends sans forcer.',
    'Certaines phrases toutes simples me touchent bien plus que les grands discours.',
  ],
  amitie: [
    'On est ensemble depuis si longtemps que je n’ai même plus besoin de tout expliquer depuis le début.',
    'C’est rare une amitié qui n’a pas besoin de bruit pour rester solide. La nôtre ressemble à ça.',
    'Même quand nos journées partent dans tous les sens, revenir parler ici ça me recentre.',
    'Je garde précieusement nos discussions. Il y a des phrases que je relis quand j’ai besoin de calme.',
  ],
  question: [
    'Honnêtement ? Je prends les heures comme elles viennent, sans trop tirer sur la corde.',
    'Oui, j’y pensais justement. C’est fou comme on tombe souvent sur la même idée au même moment.',
    'Un peu des deux, je crois. Les jours ne se ressemblent pas mais le fond reste.',
    'Ça va doucement, vraiment. Et toi, tu as pris un peu de temps pour souffler aujourd’hui ?',
  ],
  quotidien: [
    'Aujourd’hui j’ai remarqué trois toutes petites choses que j’aurais ratées si j’avais couru toute la journée.',
    'J’ai noté une phrase dans mon carnet tout à l’heure. Rien de grand, mais elle sonnait juste.',
    'Je me demande souvent ce qui restera de nos journées dans dix ans. Sûrement ces petits échanges-là.',
    'Rien d’extraordinaire aujourd’hui, juste la vie qui passe doucement et ça me va.',
  ],
};

const REPONSES_YANN = {
  lycee: [
    'Je revois encore la poussière dans la cour quand le soleil tapait fort. On ne savait pas que c’étaient déjà des souvenirs.',
    'Certains moments ne font pas de bruit sur le coup, et pourtant ils restent toute une vie.',
    'Tu étais la seule à écrire des phrases dans la marge des cahiers de maths. Je les lisais en cachette.',
    'On a gardé l’essentiel, Naïma. Le reste c’était juste le décor.',
  ],
  cotonou: [
    'La ville change vite dehors, mais nos repères tiennent encore.',
    'J’aime bien la fin de journée à Cotonou, juste quand la lumière baisse et que l’air devient respirable.',
    'Je comprends. Même dans le bruit, on finit toujours par retrouver un peu d’espace.',
    'Doucement ici aussi. Regarder la ville respirer, ça remet les idées en place.',
  ],
  silence: [
    'Le silence n’est vide que quand on a peur de ce qu’on y entend. Avec toi, il est calme.',
    'Tu n’es pas seule. Même les jours où j’écris peu, je lis tout.',
    'Je n’ai jamais eu besoin de beaucoup de mots pour te comprendre.',
    'Parfois rester là sans forcer les choses, c’est déjà beaucoup.',
  ],
  fatigue: [
    'Repose-toi vraiment ce soir. Le monde attendra demain matin sans souci.',
    'Je sens aussi la fatigue de la semaine. On fait doucement, une chose à la fois.',
    'Tu as le droit de poser le fardeau cinq minutes. Personne ne t’en voudra.',
    'Dors tôt si tu peux. Demain sera plus clair.',
  ],
  rire: [
    'Garde ce rire-là. Il fait du bien même à travers un écran.',
    'C’est rare de traverser autant d’années et de pouvoir encore rire des mêmes riens.',
    'Oui. Tu ris encore exactement comme au lycée, et c’est franchement précieux.',
    'Ça m’a arraché un vrai sourire, sache-le.',
  ],
  musique: [
    'Les bonnes chansons font le travail tout seules. Pas besoin d’expliquer ce qu’elles réveillent.',
    'Je vois exactement ce que tu veux dire. Une mélodie et toute une année revient d’un coup.',
    'Tu as toujours eu cette oreille-là, attentive aux détails que les autres laissent passer.',
    'Je l’écouterai tout à l’heure, du coup.',
  ],
  emotion: [
    'Ne retiens pas tes larmes quand elles ont besoin de sortir. Ce n’est jamais une faiblesse chez toi.',
    'Je t’écoute. Tu n’as pas besoin de trier tes phrases avec moi.',
    'Ce que tu appelles « trop sensible » est justement ce qui rend tes mots vrais.',
    'Je comprends mieux que tu ne crois. Prends tout ton temps.',
  ],
  amitie: [
    'On est ensemble. Pas besoin de le dire tous les jours pour que ce soit vrai.',
    'Les vraies amitiés n’ont pas besoin de bruit. La nôtre tient debout depuis des années.',
    'Je suis là, Naïma. Simplement là.',
    'Certaines personnes restent des repères. Tu en fais partie depuis longtemps.',
  ],
  question: [
    'Oui. J’y pensais justement il y a une heure.',
    'Ça va doucement. J’ai pris le temps de marcher un peu et ça m’a fait du bien.',
    'Je crois que oui. Les choses simples tiennent souvent le mieux.',
    'Je suis là. Dis-moi ce qui t’occupe l’esprit.',
  ],
  quotidien: [
    'Les petits détails sont souvent les plus vrais. Tu as raison de les garder.',
    'Parfois une seule phrase suffit à éclairer toute une journée ordinaire.',
    'Je pense pareil. On court tout le temps alors que l’essentiel tient dans deux lignes.',
    'Doucement. Une chose à la fois, et le reste suivra.',
  ],
};

function choisirSansRepeter(liste, derniersTextes, graine) {
  const recents = new Set(derniersTextes.map((t) => String(t || '').trim()));
  const dispo = liste.filter((txt) => !recents.has(txt));
  const pool = dispo.length > 0 ? dispo : liste;
  const idx = Math.abs(graine) % pool.length;
  return pool[idx];
}

export function genererReponseContextuelle({ personnageId, derniersMessages = [], maintenant = new Date() }) {
  const auteur = personnageId === 'yann' ? 'yann' : 'naima';
  const infos = heureBeninFr(maintenant);
  const dernier = derniersMessages.length ? derniersMessages[derniersMessages.length - 1] : null;
  const sujet = detecterSujet(dernier ? dernier.texte : '');
  const derniersTextes = derniersMessages.slice(-8).map((m) => m.texte);
  const graine = derniersMessages.length * 7 + maintenant.getMinutes() + maintenant.getSeconds();

  let texte;
  if (!dernier) {
    texte =
      auteur === 'naima'
        ? 'Yann, tu es dans le coin ? J’avais juste envie de laisser une petite pensée ici avant que la journée file trop vite.'
        : 'Je suis là, Naïma. Ça fait du bien d’avoir un endroit calme pour déposer deux mots.';
  } else {
    const banque = auteur === 'naima' ? REPONSES_NAIMA : REPONSES_YANN;
    texte = choisirSansRepeter(banque[sujet] || banque.quotidien, derniersTextes, graine);
  }

  texte = nettoyerMessageBrut(texte, auteur === 'naima' ? 'Naïma' : 'Yann');
  if (!texte || !estContenuAutorise(texte)) {
    texte = auteur === 'naima' ? 'On est ensemble, doucement.' : 'Je t’écoute.';
  }

  return {
    ok: true,
    texte,
    infosBenin: infos,
    modele: auteur === 'naima' ? 'gemini-3.5-flash-lite (aperçu)' : 'google/gemma-4-31b-it:free (aperçu)',
    fournisseur: auteur === 'naima' ? 'gemini (aperçu)' : 'openrouter (aperçu)',
  };
}
