// Gestion des dates et heures au Bénin (Africa/Porto-Novo, UTC+1) et quota Gemini (heure du Pacifique).

export const FUSEAU_BENIN = 'Africa/Porto-Novo';

const MOIS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export function obtenirInfosBenin(date = new Date(), fuseau = FUSEAU_BENIN) {
  const fmtJour = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuseau,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const fmtHeure = new Intl.DateTimeFormat('fr-FR', {
    timeZone: fuseau,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const fmtComplet = new Intl.DateTimeFormat('fr-FR', {
    timeZone: fuseau,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const jourBenin = fmtJour.format(date); // YYYY-MM-DD
  const horodatageBenin = fmtHeure.format(date); // HH:MM
  const dateComplete = fmtComplet.format(date);
  const heureNum = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: fuseau,
      hour: '2-digit',
      hour12: false,
    }).format(date),
  );

  return {
    isoUtc: date.toISOString(),
    jourBenin,
    horodatageBenin,
    dateComplete,
    heureNum,
    momentJour: decrireMomentJour(heureNum),
  };
}

export function decrireMomentJour(heure) {
  if (heure >= 0 && heure < 5) return 'milieu de la nuit';
  if (heure >= 5 && heure < 8) return 'tout début de matinée';
  if (heure >= 8 && heure < 12) return 'matinée';
  if (heure >= 12 && heure < 15) return 'début d’après-midi';
  if (heure >= 15 && heure < 18) return 'fin d’après-midi';
  if (heure >= 18 && heure < 21) return 'soirée';
  return 'début de nuit';
}

// Les quotas quotidiens (RPD) de l'API Gemini se réinitialisent à minuit heure du Pacifique.
export function obtenirJourQuotaPacifique(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

// Les quotas quotidiens gratuits d'OpenRouter se réinitialisent à minuit UTC (01:00 à Cotonou).
export function obtenirJourQuotaUtc(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formateurJourFr(jourIso, jourAujourdhui) {
  if (!jourIso) return '';
  if (jourIso === jourAujourdhui) return 'Aujourd’hui';

  const hierDate = new Date(`${jourAujourdhui}T12:00:00Z`);
  hierDate.setUTCDate(hierDate.getUTCDate() - 1);
  const hierIso = hierDate.toISOString().slice(0, 10);
  if (jourIso === hierIso) return 'Hier';

  const [annee, mois, jour] = jourIso.split('-').map(Number);
  if (!annee || !mois || !jour) return jourIso;
  const nomMois = MOIS_FR[mois - 1] || '';
  const anneeCourante = Number((jourAujourdhui || '').slice(0, 4));
  if (annee === anneeCourante) {
    return `${jour} ${nomMois}`;
  }
  return `${jour} ${nomMois} ${annee}`;
}
