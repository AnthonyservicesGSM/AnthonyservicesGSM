import * as THREE from 'three';
import type { Joueur } from '../joueur/joueur';
import { joursAvant, texteReste, type Horloge } from '../noyau/horloge';
import type { Sons } from '../noyau/sons';
import { NB_EMPLACEMENTS } from '../noyau/memoire';
import { SAPIN, SALON, volume } from '../noyau/plan';
import type { Monde } from '../monde/monde';
import { FAMILLES, prochaineFamille } from '../sapin/familles';
import type { Interactions } from './interactions';

/** hauteur gagnée sur le coussin ; l'avatar garde les pieds au sol */
const ASSISE = 0.13;
const LEVIER = new THREE.Vector3(-1.88, 0.97, -1.35), FOYER = new THREE.Vector3(-5.3, 0.75, 1);
export const INSTAGRAM = 'https://www.instagram.com/_teddy_flex';
export interface Contexte {
  monde: Monde;
  joueur: Joueur;
  horloge: Horloge;
  sons: Sons;
  /** l'avatar tend la main ; l'effet a lieu au contact (tout de suite s'il porte une carte) */
  toucher(cible: THREE.Vector3, effet: () => void): void;
  sAsseoir(place: THREE.Vector3, cap: number): void;
  ecrireVoeu(): void;
  modifierVoeu(i: number): void;
  decrocherVoeu(i: number): void;
  accrocher(i: number): void;
  revoirFinal(): void;
  regarderDehors(): void;
}
/** Déclare les objets du salon. Pour en ajouter un (parties 2 et 3), une seule fiche suffit. */
export function declarerObjets(s: Interactions, c: Contexte): void {
  const { monde: m, joueur: j } = c;
  const P = (x: number, y: number, z: number) => {
    const p = new THREE.Vector3(x, y, z);
    return () => p;
  };
  const mains = () => !!m.voeux.enMain;

  s.ajouter({
    id: 'train', nom: 'Petit train', emprise: volume('commande-train'), position: P(-1.85, 0.9, -1.35), priorite: -0.2,
    panneau: () => ({
      titre: 'Petit train', texte: m.train.marche ? 'Il fait le tour du sapin.' : 'Il attend le signal du départ.',
      actions: [{ bouton: 'carre', libelle: m.train.marche ? 'Arrêter' : 'Démarrer', faire: () => c.toucher(LEVIER, () => {
        m.train.basculer();
        c.sons.clic();
        s.rafraichir();
      }) }],
    }),
  });
  s.ajouter({
    id: 'cheminee', nom: 'Cheminée', emprise: volume('pare-feu'), position: P(-5.3, 1, 1), actif: () => !mains(),
    panneau: () => {
      const r = c.horloge.reste();
      return { titre: 'Au coin du feu', texte: r.termine ? 'La nouvelle année est là.' : `Minuit dans ${texteReste(r)}.`, actions: [{ bouton: 'carre', libelle: 'Attiser le feu', faire: () => c.toucher(FOYER, () => {
        m.cheminee.attiser();
        c.sons.attiser();
      }) }] };
    },
  });
  const canape = new THREE.Vector3(-1.8, 0.6, 1.2);
  s.ajouter({
    id: 'canape', nom: 'Canapé', emprise: volume('canape'), actif: () => !mains(), priorite: 0.25,
    // le point regardé suit le joueur le long du canapé
    position: () => canape.setZ(THREE.MathUtils.clamp(j.pos.z, 0.3, 2.1)),
    // deux places dégagées ; celle du plaid reste libre
    panneau: () => ({ titre: 'Canapé', texte: 'La meilleure place pour regarder le feu.', actions: [{ bouton: 'carre', libelle: 'S’asseoir', faire: () => c.sAsseoir(new THREE.Vector3(-2.38, ASSISE, j.pos.z < 0.95 ? 0.62 : 1.24), -Math.PI / 2) }] }),
  });
  s.ajouter({
    id: 'table', nom: 'Table basse', emprise: volume('table-basse'), position: P(-3.4, 0.45, 1.2), priorite: -0.1, actif: () => !mains(),
    panneau: () => (m.voeux.complet
      ? { titre: 'Cartes de vœux', texte: `Le sapin porte déjà ${NB_EMPLACEMENTS} vœux. Décroche-en un pour en écrire un autre.`, actions: [] }
      : { titre: 'Cartes de vœux', texte: 'Écris un vœu, puis accroche-le au sapin.', actions: [{ bouton: 'carre', libelle: 'Écrire un vœu', faire: c.ecrireVoeu }] }),
  });
  s.ajouter({
    id: 'sapin', nom: 'Sapin', emprise: volume('sapin'), position: P(SAPIN.x, 1.5, SAPIN.z), priorite: 0.15, actif: () => !mains(),
    panneau: () => {
      const jours = joursAvant(c.horloge.cible, c.horloge.maintenant()), p = prochaineFamille(jours), n = m.voeux.accroches.length;
      const voeux = n ? ` ${n} vœu${n > 1 ? 'x' : ''} accroché${n > 1 ? 's' : ''}.` : '';
      if (!jours) return { titre: 'Le sapin de minuit', texte: 'Toutes les décorations sont là et l’étoile brille.' + voeux, actions: [{ bouton: 'carre', libelle: 'Revoir le final', faire: c.revoirFinal }] };
      const deja = FAMILLES.filter((f) => jours <= f.apres).length;
      const suite = !p ? '' : jours - p.dans === 0 ? 'Les dernières arrivent à minuit.' : `Prochaine : ${p.nom.toLowerCase()}, ${p.dans > 1 ? `dans ${p.dans} jours` : 'demain'}.`;
      return { titre: 'Le sapin', texte: `${deja ? `${deja} décoration${deja > 1 ? 's' : ''} sur ${FAMILLES.length}.` : 'Il attend ses décorations.'} ${suite}${voeux}`, actions: [] };
    },
  });
  m.sapin.emplacements.forEach((e, i) => {
    s.ajouter({
      id: `voeu-${i}`, groupe: 'voeux', nom: `Vœu ${i + 1}`, position: () => e.pos, priorite: -0.25, actif: () => !mains() && !!m.voeux.sur(i),
      panneau: () => {
        const v = m.voeux.sur(i);
        if (!v) return { titre: 'Place libre', actions: [] };
        return { titre: v.auteur ? `Le vœu de ${v.auteur}` : 'Un vœu', citation: v.texte, couleur: v.couleur, actions: [{ bouton: 'carre', libelle: 'Modifier', faire: () => c.modifierVoeu(i) }, { bouton: 'rond', libelle: 'Décrocher', faire: () => c.decrocherVoeu(i) }] };
      },
    });
    s.ajouter({
      id: `place-${i}`, groupe: 'places', nom: `Place ${i + 1}`, position: () => e.pos, priorite: -0.4, actif: () => mains() && !m.voeux.sur(i),
      panneau: () => ({ titre: `Place ${i + 1}`, texte: 'Cette branche est libre.', actions: [{ bouton: 'carre', libelle: 'Accrocher mon vœu', faire: () => c.accrocher(i) }] }),
    });
  });
  s.ajouter({
    id: 'teddy', nom: 'Contacter Teddy', position: P(0.98, 1.45, SALON.z1), priorite: -0.1,
    panneau: () => ({ titre: 'Contacter Teddy', texte: 'Écris-lui sur Instagram.', actions: [{ bouton: 'carre', libelle: '@_teddy_flex', lien: INSTAGRAM }] }),
  });
  s.ajouter({
    id: 'horloge', nom: 'Horloge comtoise', emprise: volume('horloge'), position: P(5.7, 1.5, -0.72),
    panneau: () => ({ titre: 'Horloge comtoise', texte: `Il est ${new Date(c.horloge.maintenant()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`, actions: [] }),
  });
  const vitre = new THREE.Vector3(0, 1.6, SALON.z0);
  s.ajouter({
    id: 'baie', nom: 'Baie vitrée', actif: () => !mains(),
    position: () => vitre.setX(THREE.MathUtils.clamp(j.pos.x, -1.2, 3.9)),
    panneau: () => ({ titre: 'La nuit dehors', texte: 'La neige tombe sur la forêt.', actions: [{ bouton: 'carre', libelle: 'Regarder', faire: c.regarderDehors }] }),
  });
}
