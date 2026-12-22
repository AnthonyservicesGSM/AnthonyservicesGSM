/** Horloge : toujours l'heure réelle de l'appareil (plus un décalage en mode test). */
export const CIBLE_DEFAUT = new Date(2027, 0, 1, 0, 0, 0).getTime(); // 1er janvier 2027, heure locale

export interface Reste {
  total: number;
  jours: number;
  heures: number;
  minutes: number;
  secondes: number;
  /** 0 → 1 depuis le 1er décembre qui précède la cible */
  progression: number;
  termine: boolean;
}

/** Début de l'anneau : 1er décembre, 00:00, précédant la cible. */
export function debutAnneau(cible: number): number {
  const d = new Date(cible - 1);
  const annee = d.getMonth() === 11 ? d.getFullYear() : d.getFullYear() - 1;
  return new Date(annee, 11, 1, 0, 0, 0).getTime();
}

/** Calcul pur : cible moins maintenant. Jamais de compteur qui retire 1. */
export function calculerReste(cible: number, maintenant: number): Reste {
  const total = Math.max(0, cible - maintenant);
  const s = Math.ceil(total / 1000); // la dernière seconde affichée est 1, puis 0 exactement à la cible
  const debut = debutAnneau(cible);
  return {
    total,
    jours: Math.floor(s / 86400),
    heures: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    secondes: s % 60,
    progression: Math.min(1, Math.max(0, (maintenant - debut) / (cible - debut))),
    termine: total <= 0,
  };
}

/** Nombre de « jours avant » entamés : 1 = dernier jour, 0 = c'est l'heure. */
export const joursAvant = (cible: number, maintenant: number): number => Math.ceil(Math.max(0, cible - maintenant) / 86400000);

/** L'année fêtée est celle du moment cible. */
export const anneeFetee = (cible: number): number => new Date(cible).getFullYear();

export class Horloge {
  decalage = 0;
  cible = CIBLE_DEFAUT;
  readonly test: boolean;
  constructor(test = false) {
    this.test = test;
  }
  maintenant(): number {
    return Date.now() + this.decalage;
  }
  reste(): Reste {
    return calculerReste(this.cible, this.maintenant());
  }
  /** Mode test uniquement : fait croire au site qu'il est cette heure-là. */
  simuler(instant: number): void {
    if (this.test) this.decalage = instant - Date.now();
  }
  heureReelle(): void {
    this.decalage = 0;
  }
}

export const texteReste = (r: Reste): string => (r.termine ? '0 s' : `${r.jours ? `${r.jours} jour${r.jours > 1 ? 's' : ''}, ` : ''}${r.heures} h ${String(r.minutes).padStart(2, '0')} min ${String(r.secondes).padStart(2, '0')} s`);
