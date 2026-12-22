import '@fontsource/marcellus/latin-400.css';
import '@fontsource/marcellus/latin-ext-400.css';
import '@fontsource-variable/figtree/wght.css';
import './style.css';
import type { Action, Panneau } from '../interactions/interactions';
import type { Bouton, Mode } from '../joueur/controles';
import { anneeFetee, texteReste, type Reste } from '../noyau/horloge';
import { COULEURS, LONGUEUR_VOEU, nettoyerPrenom, type Qualite, type Reglages, type Voeu } from '../noyau/memoire';
import { claire } from '../voeux/voeux';
import { embleme } from './logo';
import { FERMER, HORLOGE, FORMES, INSTA, REGLAGES, symbole } from './icones';

const $ = <T extends HTMLElement = HTMLElement>(s: string, d: ParentNode = document): T => d.querySelector<T>(s)!;
const ech = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const deux = (n: number) => String(n).padStart(2, '0');
const encre = (c: string) => (claire(c) ? '#2a1a10' : '#fdf3dd');
const NOMS = ['Rouge', 'Vert sapin', 'Bleu nuit', 'Or', 'Crème', 'Prune'];

export interface ActionsReglages {
  changer(p: Partial<Reglages>): void;
  exporter(): void;
  importer(texte: string): Promise<string | null>;
  effacer(): Promise<void>;
  gardeRobe(): void;
  niveauActuel(): string;
  test: { jours(j: number): void; avant(s: number): void; reel(): void } | null;
}
export interface ActionsInventaire {
  prendre(v: Voeu): void;
  ranger(v: Voeu): void;
  modifier(v: Voeu): void;
  supprimer(v: Voeu): void;
}

/** Toute l'interface HTML. Aucune logique de jeu ici : elle prévient par des fonctions de rappel. */
export class Interface {
  readonly joystick = $('#joystick');
  readonly pouce = $('#joystick i');
  readonly losange = $('#losange');
  readonly zone = $('#zone');
  private hud = $('#hud');
  private pan = $('#panneau');
  private ind = $('#indice');
  private mini = $('#mini');
  private feuille = $<HTMLDialogElement>('#feuille');
  private mode: Mode = 'tactile';
  private dernierPanneau: (() => void) | null = null;
  private dernierIndice: (() => void) | null = null;
  private miniVisible = true;
  private miniTexte = '';
  private tToast = 0;
  /** touche Croix dans une feuille */
  private valider: (() => void) | null = null;
  surFeuille: () => void = () => {};
  surMini: (visible: boolean) => void = () => {};
  surReglages: () => void = () => {};

  constructor() {
    $('.marque').innerHTML = embleme();
    $('#insta').innerHTML = INSTA;
    $('#b-reglages').innerHTML = REGLAGES;
    this.losange.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.innerHTML = FORMES[b.dataset.b as Bouton]));
    this.mini.addEventListener('click', () => this.surMini(!this.miniVisible));
    $('#b-reglages').addEventListener('click', () => this.surReglages());
    this.feuille.addEventListener('close', () => {
      this.valider = null;
      this.feuille.innerHTML = '';
      this.surFeuille();
    });
    this.feuille.addEventListener('click', (e) => e.target === this.feuille && this.fermerFeuille());
    // iPhone : pas de zoom par pincement ni double appui
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  // ---------- Entrée
  /** Première visite : le prénom puis l'avatar. Au retour : « Continuer ». */
  entree(r: Reglages, a: { valider(prenom: string): void; continuer(): void }): void {
    const f = $<HTMLFormElement>('#f-entree'), c = $<HTMLInputElement>('#prenom'), souris = matchMedia('(pointer: fine)').matches;
    c.value = r.prenom;
    c.addEventListener('input', () => c.setCustomValidity(''));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const p = nettoyerPrenom(c.value);
      if (!p) {
        c.setCustomValidity('Écris ton prénom pour entrer.');
        c.reportValidity();
        return;
      }
      c.blur();
      a.valider(p);
    });
    const retour = (oui: boolean) => {
      f.classList.toggle('connu', oui);
      $('.retour', f).hidden = !oui;
      c.disabled = oui;
      if (souris) (oui ? $('[data-e=continuer]', f) : c).focus();
    };
    $('.retour p', f).textContent = `Content de te revoir, ${r.prenom}.`;
    $('[data-e=continuer]', f).addEventListener('click', () => a.continuer());
    $('[data-e=modifier]', f).addEventListener('click', () => retour(false));
    retour(!!(r.prenom && r.look));
  }
  progres(k: number): void {
    $('.barre i').style.transform = `scaleX(${k})`;
    $('.barre').setAttribute('aria-valuenow', String(Math.round(k * 100)));
  }
  etat(t: string, erreur = false): void {
    const e = $('.etat');
    e.textContent = t;
    e.classList.toggle('erreur', erreur);
  }
  attente(): void {
    const b = $<HTMLButtonElement>('[data-e=continuer]');
    b.disabled = true;
    b.textContent = 'Un instant…';
  }
  /** L'écran d'entrée s'efface derrière la cabine d'essayage. */
  cacherEntree(): void {
    $('#entree').classList.add('parti');
  }
  ouvrir(): void {
    $('#entree').classList.add('parti');
    this.hud.hidden = false;
    requestAnimationFrame(() => this.hud.classList.add('la'));
  }

  // ---------- Jeu
  changerMode(m: Mode): void {
    this.mode = m;
    document.body.classList.toggle('tactile', m === 'tactile');
    this.dernierPanneau?.();
    this.dernierIndice?.();
  }
  maj(r: Reste): void {
    const t = !this.miniVisible ? '' : r.termine ? '<b>Bonne année !</b>' : `${r.jours ? `<b>${r.jours} j</b>` : ''}<span>${deux(r.heures)}:${deux(r.minutes)}:${deux(r.secondes)}</span>`;
    if (t !== this.miniTexte) {
      this.miniTexte = t;
      this.mini.innerHTML = HORLOGE + t;
    }
    if (!$('#entree').classList.contains('parti')) {
      const e = $('#entree .reste'), s = r.termine ? 'Bonne année !' : `Minuit dans ${texteReste(r)}`;
      if (e.textContent !== s) e.textContent = s;
    }
  }
  reglerMini(visible: boolean): void {
    this.miniVisible = visible;
    this.miniTexte = '-';
    this.mini.setAttribute('aria-label', visible ? 'Masquer le compte à rebours' : 'Afficher le compte à rebours');
  }
  panneau(p: Panneau | null, agir: (b: Bouton) => void): void {
    this.dernierPanneau = p ? () => this.panneau(p, agir) : null;
    this.pan.hidden = !p;
    this.utiles(p?.actions ?? []);
    if (!p) return;
    const actions = p.actions.map((a, i) => {
      const c = i ? '' : 'class="premier"', dans = `${symbole(a.bouton, this.mode)}<span>${ech(a.libelle)}</span>`;
      return a.lien ? `<a ${c} href="${a.lien}" target="_blank" rel="noopener noreferrer">${dans}</a>` : `<button type="button" ${c} data-b="${a.bouton}">${dans}</button>`;
    });
    this.pan.innerHTML = `<h2>${ech(p.titre)}</h2>${p.texte ? `<p>${ech(p.texte)}</p>` : ''}${p.citation ? `<blockquote style="background:${p.couleur};color:${encre(p.couleur ?? '#000')}">${ech(p.citation)}</blockquote>` : ''}
      <button type="button" class="fermer" data-b="croix" aria-label="Fermer">${FERMER}</button>
      ${actions.length ? `<div class="actions">${actions.join('')}</div>` : ''}`;
    this.pan.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => b.addEventListener('click', () => {
      b.blur();
      agir(b.dataset.b as Bouton);
    }));
  }
  /** Change seulement le texte (temps qui s'écoule) sans redessiner les boutons. */
  textePanneau(t: string): void {
    const p = $('p', this.pan);
    if (p) p.textContent = t;
  }
  private utiles(a: Action[]): void {
    this.losange.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('utile', a.some((q) => q.bouton === b.dataset.b)));
  }
  indice(texte: string | null, bouton?: Bouton, libelle?: string, faire?: () => void): void {
    this.dernierIndice = texte ? () => this.indice(texte, bouton, libelle, faire) : null;
    this.ind.hidden = !texte;
    if (!texte) return;
    this.ind.innerHTML = `<span>${ech(texte)}</span>${bouton ? `<button type="button">${symbole(bouton, this.mode)}${ech(libelle ?? '')}</button>` : ''}`;
    this.ind.querySelector('button')?.addEventListener('click', () => faire?.());
  }
  toast(t: string): void {
    const e = $('#toast');
    e.textContent = t;
    e.classList.add('la');
    clearTimeout(this.tToast);
    this.tToast = window.setTimeout(() => e.classList.remove('la'), 3200);
  }
  annonce(oui: boolean, cible: number, prenom: string): void {
    const a = $('#annonce');
    if (oui) {
      $('strong', a).textContent = String(anneeFetee(cible));
      $('span', a).textContent = `Que tes vœux se réalisent${prenom ? `, ${prenom}` : ''}.`;
    }
    a.hidden = !oui;
  }
  final(oui: boolean): void {
    document.body.classList.toggle('final', oui);
  }

  // ---------- Feuilles
  get feuilleOuverte(): boolean {
    return this.feuille.open;
  }
  fermerFeuille(): void {
    if (this.feuille.open) this.feuille.close();
  }
  /** Boutons du losange, de la manette ou du clavier pendant qu'une feuille est ouverte. */
  presser(b: Bouton): void {
    if (b === 'croix') (this.valider ?? (() => this.fermerFeuille()))();
    else if (b === 'rond' || b === 'triangle') this.fermerFeuille();
  }
  private ouvrirFeuille(html: string): HTMLDialogElement {
    const f = this.feuille;
    f.innerHTML = `<button type="button" class="fermer" aria-label="Fermer">${FERMER}</button>` + html;
    this.valider = null;
    $('.fermer', f).addEventListener('click', () => this.fermerFeuille());
    if (!f.open) f.showModal();
    this.surFeuille();
    f.scrollTop = 0;
    return f;
  }

  ecrire(v: Voeu | null, enregistrer: (texte: string, couleur: string) => void, supprimer?: () => void): void {
    const c0 = v?.couleur ?? COULEURS[0];
    const f = this.ouvrirFeuille(`<h2>${v ? 'Modifier ce vœu' : 'Écrire un vœu'}</h2>
      <div class="carte"><textarea aria-label="Ton vœu" placeholder="En 2027, je souhaite…" enterkeyhint="done"></textarea><div class="compteur"><span role="alert"></span><output></output></div></div>
      <div class="teintes" role="radiogroup" aria-label="Couleur de la carte">${COULEURS.map((c, i) => `<label title="${NOMS[i]}"><input type="radio" name="teinte" value="${c}" aria-label="${NOMS[i]}" ${c === c0 ? 'checked' : ''}/><i style="background:${c}"></i></label>`).join('')}</div>
      <div class="actions"><button type="button" class="premier ok">${v ? 'Enregistrer' : 'Prendre la carte'}</button>${supprimer ? '<button type="button" class="danger non">Supprimer</button>' : ''}</div>`);
    const t = $<HTMLTextAreaElement>('textarea', f), carte = $('.carte', f), aide = $('.compteur span', f);
    t.value = v?.texte ?? '';
    const couleur = () => $<HTMLInputElement>('input:checked', f).value;
    const maj = () => {
      // compté par vrai caractère : un emoji compte pour un, pas pour deux
      const l = [...t.value];
      if (l.length > LONGUEUR_VOEU) t.value = l.slice(0, LONGUEUR_VOEU).join('');
      $('output', f).textContent = `${Math.min(l.length, LONGUEUR_VOEU)} / ${LONGUEUR_VOEU}`;
      carte.style.background = couleur();
      carte.style.color = encre(couleur());
      if (l.length) aide.textContent = '';
    };
    t.addEventListener('input', maj);
    f.querySelectorAll('input').forEach((i) => i.addEventListener('change', maj));
    const ok = () => {
      const s = t.value.replace(/\s+/g, ' ').trim();
      if (!s) {
        aide.textContent = 'Écris au moins un mot.';
        t.focus();
        return;
      }
      const c = couleur();
      this.fermerFeuille();
      enregistrer(s, c);
    };
    this.valider = ok;
    $('.ok', f).addEventListener('click', ok);
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        ok();
      }
    });
    f.querySelector('.non')?.addEventListener('click', () => {
      this.fermerFeuille();
      supprimer!();
    });
    maj();
    t.focus();
  }

  inventaire(l: Voeu[], enMain: Voeu | null, faire: ActionsInventaire): void {
    const ligne = (v: Voeu, i: number) => {
      const b = (a: string, n: string, c = '') => `<button type="button" class="${c}" data-a="${a}" data-i="${i}">${n}</button>`;
      const ou = v === enMain ? 'Dans tes mains' : v.emplacement !== null ? `Accroché au sapin, place ${v.emplacement + 1}` : 'Dans ta poche';
      return `<li><i style="background:${v.couleur}"></i><div><p>${ech(v.texte)}</p><small>${ou}</small><div class="actions">${v.emplacement === null ? (v === enMain ? b('ranger', 'Ranger') : b('prendre', 'Prendre')) : ''}${b('modifier', 'Modifier')}${b('supprimer', 'Supprimer', 'danger')}</div></div></li>`;
    };
    const f = this.ouvrirFeuille(`<h2>Mes vœux</h2>${l.length ? `<ul class="liste">${l.map(ligne).join('')}</ul>` : '<p class="vide">Aucun vœu pour l’instant. Une carte et un stylo t’attendent sur la table basse, devant la cheminée.</p>'}`);
    f.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
      const v = l[Number(b.dataset.i)], a = b.dataset.a as keyof ActionsInventaire;
      if (a === 'supprimer' && b.textContent !== 'Confirmer') {
        b.textContent = 'Confirmer';
        return;
      }
      if (a === 'prendre' || a === 'ranger') this.fermerFeuille();
      faire[a](v);
    }));
  }

  reglages(r: Reglages, a: ActionsReglages): void {
    const local = (t: number) => {
      const d = new Date(t);
      return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
    };
    const opt = (v: Qualite, n: string) => `<option value="${v}" ${r.qualite === v ? 'selected' : ''}>${n}</option>`;
    const curseur = (id: string, nom: string, v: number, min: number, max: number) => `<label class="ligne"><span>${nom}</span><output>${Math.round(v * 100)} %</output><input id="${id}" type="range" min="${min}" max="${max}" step="0.05" value="${v}"/></label>`;
    const f = this.ouvrirFeuille(`<h2>Réglages</h2>
      ${a.test ? `<p class="note">Mode test : ces boutons changent l’heure du site, pas celle de ton appareil.</p><div class="actions"><button type="button" class="premier" data-s="10">10 s avant minuit</button>${[12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((j) => `<button type="button" data-j="${j}">J-${j}</button>`).join('')}<button type="button" data-j="0">Après minuit</button><button type="button" data-r="1">Heure réelle</button></div><h3>Image et son</h3>` : ''}
      <div class="ligne"><span>Garde-robe</span><button type="button" class="contour" data-m="garde-robe">Changer mon avatar</button></div>
      <label class="ligne"><span>Qualité</span><select id="r-q">${opt('auto', `Automatique (${a.niveauActuel()})`)}${opt('leger', 'Léger')}${opt('moyen', 'Moyen')}${opt('ultra', 'Ultra')}</select></label>
      <label class="ligne"><span>Son</span><input id="r-son" type="checkbox" ${r.muet ? '' : 'checked'}/></label>
      ${curseur('r-vol', 'Volume', r.volume, 0, 1)}
      ${curseur('r-sens', 'Vitesse de la caméra', r.sensibilite, 0.3, 2.5)}
      <h3>Compte à rebours</h3>
      <label class="ligne"><span>Date visée</span><input id="r-date" type="datetime-local" value="${local(r.cible)}"/></label>
      <label class="ligne"><span>Afficher en haut de l’écran</span><input id="r-mini" type="checkbox" ${r.miniCompte ? 'checked' : ''}/></label>
      <h3>Mémoire</h3>
      <p class="note">Tes vœux et tes réglages restent sur cet appareil. Exporte-les pour les garder ou les ouvrir ailleurs.</p>
      <div class="actions"><button type="button" data-m="exporter">Exporter</button><button type="button" data-m="importer">Importer</button><button type="button" class="danger" data-m="effacer">Tout effacer</button></div>
      <input id="r-fichier" type="file" accept="application/json,.json" hidden/>
      <p class="note erreur" role="alert"></p>
      <p class="note"><a href="./CREDITS.txt" target="_blank" rel="noopener">Crédits et licences</a></p>`);
    const e = <T extends HTMLElement>(s: string) => $<T>(s, f);
    const quand = (id: string, ev: string, faire: (i: HTMLInputElement) => void) => e<HTMLInputElement>(id).addEventListener(ev, (q) => faire(q.target as HTMLInputElement));
    quand('#r-q', 'change', (i) => a.changer({ qualite: i.value as Qualite }));
    quand('#r-son', 'change', (i) => a.changer({ muet: !i.checked }));
    quand('#r-mini', 'change', (i) => a.changer({ miniCompte: i.checked }));
    for (const [id, cle] of [['#r-vol', 'volume'], ['#r-sens', 'sensibilite']] as const) quand(id, 'input', (i) => {
      i.parentElement!.querySelector('output')!.textContent = `${Math.round(Number(i.value) * 100)} %`;
      a.changer({ [cle]: Number(i.value) });
    });
    quand('#r-date', 'change', (i) => {
      const t = new Date(i.value).getTime();
      if (Number.isFinite(t)) a.changer({ cible: t });
    });
    f.querySelectorAll<HTMLElement>('[data-j],[data-s],[data-r]').forEach((b) => b.addEventListener('click', () => {
      this.fermerFeuille();
      if (b.dataset.j) a.test!.jours(Number(b.dataset.j));
      else if (b.dataset.s) a.test!.avant(Number(b.dataset.s));
      else a.test!.reel();
    }));
    e('[data-m="garde-robe"]').addEventListener('click', () => {
      this.fermerFeuille();
      a.gardeRobe();
    });
    e('[data-m="exporter"]').addEventListener('click', () => a.exporter());
    const fichier = e<HTMLInputElement>('#r-fichier'), erreur = e('.erreur');
    e('[data-m="importer"]').addEventListener('click', () => fichier.click());
    fichier.addEventListener('change', async () => {
      const q = fichier.files?.[0];
      if (!q) return;
      const pb = await a.importer(await q.text());
      fichier.value = '';
      if (pb) erreur.textContent = pb;
      else this.fermerFeuille();
    });
    const eff = e('[data-m="effacer"]');
    eff.addEventListener('click', () => {
      if (eff.textContent === 'Oui, tout effacer') return void a.effacer();
      eff.textContent = 'Oui, tout effacer';
      erreur.textContent = 'Tous tes vœux et tes réglages seront supprimés de cet appareil.';
    });
  }
}
