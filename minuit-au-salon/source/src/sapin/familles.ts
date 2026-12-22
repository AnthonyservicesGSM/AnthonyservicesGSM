/**
 * DÉCORATIONS PROGRESSIVES : pendant les 10 derniers jours, chaque jour ajoute une famille.
 * « apres » = nombre de jours restants à partir duquel la famille apparaît (10 = dix jours avant).
 */
export interface Famille {
  id: string;
  nom: string;
  apres: number;
}
export const FAMILLES: Famille[] = [
  { id: 'guirlande', nom: 'Guirlande lumineuse', apres: 10 },
  { id: 'boules-rouges', nom: 'Boules rouges', apres: 9 },
  { id: 'boules-or', nom: 'Boules dorées', apres: 8 },
  { id: 'rubans', nom: 'Rubans de velours', apres: 7 },
  { id: 'cannes', nom: 'Sucres d’orge', apres: 6 },
  { id: 'pommes-de-pin', nom: 'Pommes de pin', apres: 5 },
  { id: 'flocons', nom: 'Flocons argentés', apres: 4 },
  { id: 'noeuds', nom: 'Nœuds dorés', apres: 3 },
  { id: 'cloches', nom: 'Clochettes', apres: 2 },
  { id: 'biscuits', nom: 'Étoiles en pain d’épices', apres: 1 },
  // Les deux dernières n'arrivent qu'à minuit, pendant le final.
  { id: 'cristal', nom: 'Boules de minuit', apres: 0 },
  { id: 'etoile', nom: 'Étoile allumée', apres: 0 },
];
/** Familles visibles pour un nombre de jours restants (0 = cible atteinte). */
export const famillesVisibles = (jours: number): string[] => FAMILLES.filter((f) => jours <= f.apres).map((f) => f.id);
/** Prochaine famille à arriver, avec le nombre de jours d'attente. */
export function prochaineFamille(jours: number): { nom: string; dans: number } | null {
  const f = FAMILLES.find((q) => q.apres < jours);
  return f ? { nom: f.nom, dans: jours - f.apres } : null;
}
