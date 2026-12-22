import type { Bouton, Mode } from '../joueur/controles';
const t = (d: string, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const FORMES: Record<Bouton, string> = {
  croix: t('<path d="M4 4 20 20M20 4 4 20"/>'),
  carre: t('<rect x="4" y="4" width="16" height="16" rx="1"/>'),
  rond: t('<circle cx="12" cy="12" r="9"/>'),
  triangle: t('<path d="M12 3.5 21.5 20h-19Z"/>'),
};
const TOUCHE: Record<Bouton, string> = { croix: 'Entrée', carre: 'E', rond: 'Échap', triangle: 'I' };
/** Symbole montré à côté d'une action : forme au doigt et à la manette, touche au clavier. */
export const symbole = (b: Bouton, m: Mode): string => (m === 'clavier' ? `<kbd>${TOUCHE[b]}</kbd>` : FORMES[b]);
export const FERMER = t('<path d="M5 5 19 19M19 5 5 19"/>', 2.2);
export const INSTA = t('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><path d="M17.3 6.7h.01"/>', 1.9);
export const REGLAGES = t('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>', 1.9);
export const HORLOGE = t('<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.4 2.2"/>', 1.9);
