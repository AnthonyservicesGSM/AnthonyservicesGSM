import { CHOIX, LOOKS_DEFAUT, PEAUX, type Look, type Sexe } from '../joueur/garde-robe';
import type { Essai } from '../joueur/cabine';

export interface OptionsGardeRobe {
  look: Look;
  titre: string;
  /** texte du bouton principal */
  valider: string;
  /** présent seulement quand on peut revenir en arrière */
  annuler?: string;
  test: boolean;
}
export interface ActionsGardeRobe {
  /** Habille l'avatar ; false si un autre choix l'a remplacé, erreur si le réseau manque. */
  essayer(l: Look): Promise<boolean>;
  cadrer(buste: boolean): void;
  geste(e: Essai): void;
  valider(l: Look): void;
  annuler(): void;
  erreur(): void;
}
type Cle = 'cheveux' | 'tenue' | 'short' | 'chaussures';
const LIGNES: [Cle, string][] = [['cheveux', 'Coiffure'], ['tenue', 'Tenue'], ['short', 'Short'], ['chaussures', 'Chaussures']];
const GESTES: [Essai, string][] = [['repos', 'Repos'], ['marche', 'Marcher'], ['course', 'Courir'], ['s-asseoir', 'S’asseoir'], ['saisir', 'Attraper'], ['porter', 'Porter'], ['poser', 'Poser'], ['boire', 'Boire'], ['caresser', 'Caresser']];

/** Panneau de choix de l'avatar : utilisé à l'entrée et dans Réglages > Garde-robe. */
export class GardeRobe {
  readonly bloc = document.querySelector<HTMLElement>('#cabine')!;
  readonly surface = this.bloc.querySelector<HTMLElement>('.vue')!;
  private choix = this.bloc.querySelector<HTMLElement>('.choix')!;
  private look: Look = LOOKS_DEFAUT.femme;
  /** dernier avatar affiché : on y revient si un fichier ne se charge pas */
  private porte: Look | null = null;
  private memoire: Partial<Record<Sexe, Look>> = {};
  private o!: OptionsGardeRobe;
  private a!: ActionsGardeRobe;
  /** la zone de l'écran laissée à l'avatar */
  libre = (): DOMRect => this.surface.getBoundingClientRect();

  ouvrir(o: OptionsGardeRobe, a: ActionsGardeRobe): void {
    this.o = o;
    this.a = a;
    this.look = { ...o.look };
    this.porte = null;
    this.memoire = {};
    this.bloc.hidden = false;
    this.dessiner();
    this.mettre(this.look);
  }
  fermer(): void {
    this.bloc.hidden = true;
    this.choix.innerHTML = '';
  }
  get ouverte(): boolean {
    return !this.bloc.hidden;
  }
  /** Le salon n'est pas encore chargé : le bouton montre l'avancement. */
  attente(k: number | null): void {
    const b = this.choix.querySelector<HTMLButtonElement>('.valider');
    if (!b) return;
    b.disabled = k !== null;
    b.textContent = k === null ? this.o.valider : `Un instant… ${Math.round(k * 100)} %`;
  }
  presser(b: 'croix' | 'rond'): void {
    if (b === 'croix') this.choix.querySelector<HTMLButtonElement>('.valider')?.click();
    else if (this.o.annuler) this.a.annuler();
  }
  private async mettre(l: Look): Promise<void> {
    this.look = l;
    this.choix.setAttribute('aria-busy', 'true');
    try {
      if (!(await this.a.essayer(l))) return;
      this.porte = l;
    } catch {
      if (this.look !== l || !this.ouverte) return;
      this.a.erreur();
      if (this.porte) {
        this.look = this.porte;
        this.dessiner();
      }
    }
    this.choix.removeAttribute('aria-busy');
  }
  private dessiner(): void {
    const l = this.look, c = CHOIX[l.sexe];
    const radio = (nom: string, valeur: string | number, texte: string, coche: boolean, bloque = false) => `<label><input type="radio" name="g-${nom}" value="${valeur}" ${coche ? 'checked' : ''} ${bloque ? 'disabled' : ''}/><span>${texte}</span></label>`;
    const groupe = (titre: string, contenu: string, classe = '') => `<fieldset class="${classe}"><legend>${titre}</legend><div>${contenu}</div></fieldset>`;
    const lignes = LIGNES.map(([cle, titre]) => {
      const bloque = l.combinaison && cle !== 'cheveux';
      return groupe(titre, c[cle].map((n, i) => { const v = cle === 'short' ? i : i + 1; return radio(cle, v, n, l[cle] === v, bloque); }).join(''), bloque ? 'inactif' : '');
    });
    this.choix.innerHTML = `<div class="defile"><h2>${this.o.titre}</h2>
      <div class="corps">${groupe('Personnage', radio('sexe', 'femme', 'Femme', l.sexe === 'femme') + radio('sexe', 'homme', 'Homme', l.sexe === 'homme'), 'sexe')}${groupe('Peau', PEAUX.map((p) => `<label title="${p.nom}"><input type="radio" name="g-peau" value="${p.id}" aria-label="${p.nom}" ${p.id === l.peau ? 'checked' : ''}/><i style="background:${p.couleur}"></i></label>`).join(''), 'peau')}</div>
      ${lignes.join('')}
      <label class="ligne"><span>Combinaison de froid</span><input name="g-combinaison" type="checkbox" ${l.combinaison ? 'checked' : ''}/></label>
      ${this.o.test ? groupe('Gestes (mode test)', GESTES.map(([v, n]) => `<button type="button" data-geste="${v}">${n}</button>`).join(''), 'gestes') : ''}</div>
      <div class="bas">${this.o.annuler ? `<button type="button" class="annuler">${this.o.annuler}</button>` : ''}<button type="button" class="plein valider">${this.o.valider}</button></div>`;
    this.choix.querySelectorAll<HTMLInputElement>('input').forEach((i) => i.addEventListener('change', () => this.changer(i)));
    this.choix.querySelectorAll<HTMLElement>('[data-geste]').forEach((b) => b.addEventListener('click', () => {
      this.a.cadrer(false);
      this.a.geste(b.dataset.geste as Essai);
    }));
    this.choix.querySelector('.valider')!.addEventListener('click', () => this.a.valider({ ...this.look }));
    this.choix.querySelector('.annuler')?.addEventListener('click', () => this.a.annuler());
  }
  private changer(i: HTMLInputElement): void {
    const cle = i.name.slice(2), l = { ...this.look };
    if (cle === 'sexe') {
      // chaque personnage garde ses propres choix ; la couleur de peau suit
      this.memoire[l.sexe] = l;
      const s = i.value as Sexe;
      this.look = { ...(this.memoire[s] ?? LOOKS_DEFAUT[s]), peau: l.peau, combinaison: l.combinaison };
    } else if (cle === 'peau') this.look = { ...l, peau: i.value as Look['peau'] };
    else if (cle === 'combinaison') this.look = { ...l, combinaison: i.checked };
    else this.look = { ...l, [cle]: Number(i.value) };
    this.a.cadrer(cle === 'cheveux' || cle === 'peau');
    if (cle === 'sexe' || cle === 'combinaison') {
      const defile = () => this.choix.querySelector('.defile')!, haut = defile().scrollTop;
      this.dessiner();
      defile().scrollTop = haut;
      this.choix.querySelector<HTMLElement>(cle === 'sexe' ? `[name=g-sexe][value=${this.look.sexe}]` : '[name=g-combinaison]')?.focus({ preventScroll: true });
    }
    void this.mettre(this.look);
  }
}
