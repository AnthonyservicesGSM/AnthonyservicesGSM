import * as THREE from 'three';
import { Final } from './final';
import { Interactions } from './interactions/interactions';
import { declarerObjets } from './interactions/objets';
import { GardeRobe } from './interface/garde-robe';
import { Interface } from './interface/interface';
import { Atelier, AvatarHumain } from './joueur/avatar';
import { Cabine } from './joueur/cabine';
import { CameraSuivi } from './joueur/camera';
import { Controles, type Bouton } from './joueur/controles';
import { LOOKS_DEFAUT, type Look } from './joueur/garde-robe';
import { Joueur } from './joueur/joueur';
import { Physique } from './joueur/physique';
import { Monde } from './monde/monde';
import { emettre, sur } from './noyau/bus';
import { creerChargeurs } from './noyau/chargeurs';
import { Horloge, joursAvant } from './noyau/horloge';
import { ecrireReglages, exporter, importer, lireReglages, REGLAGES_DEFAUT, toutEffacer, type Reglages, type Voeu } from './noyau/memoire';
import { SALON } from './noyau/plan';
import { niveauAppareil, NIVEAUX, Rendu } from './noyau/rendu';
import { Sons } from './noyau/sons';

const TEST = new URLSearchParams(location.search).get('test') === '1';
const NOMS = { leger: 'léger', moyen: 'moyen', ultra: 'ultra' } as const;

const horloge = new Horloge(TEST);
const reglages: Reglages = lireReglages();
horloge.cible = reglages.cible;
const ui = new Interface();
const sons = new Sons();
sons.regler(reglages.volume, reglages.muet);
let entree = false; // le visiteur est dans le salon
let demande = false; // il a cliqué sur « Entrer »
let ouvrirSalon: (() => void) | null = null;
const garde = new GardeRobe();
let progres = 0;
const avancement = (k: number) => {
  progres = k;
  ui.progres(k);
  if (demande) garde.attente(k);
};
/** Ouvre la cabine d'essayage à l'entrée ; prête dès que l'écran 3D existe. */
let choisirAvatar: (() => void) | null = null;
let choixDemande = false;

async function demarrer(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WEBGL');
  const rendu = new Rendu(canvas);
  const chargeurs = creerChargeurs(rendu.renderer);
  const avatar = new AvatarHumain(new Atelier(chargeurs.gltf, chargeurs.ktx2, Math.min(8, rendu.renderer.capabilities.getMaxAnisotropy())));
  const cabine = new Cabine(rendu, avatar, garde.surface, garde.libre);
  let salon: THREE.Scene | null = null;
  const premier = avatar.habiller(reglages.look ?? LOOKS_DEFAUT.femme);
  const actionsCabine = { cadrer: (b: boolean) => cabine.cadrer(b), geste: (e: Parameters<Cabine['essayer']>[0]) => cabine.essayer(e), essayer: (l: Look) => avatar.habiller(l), erreur: () => ui.toast('Ce vêtement n’a pas pu se charger. Vérifie ta connexion.') };
  const quitterCabine = () => {
    cabine.fermer(salon);
    garde.fermer();
  };
  choisirAvatar = () => {
    ui.cacherEntree();
    garde.ouvrir({ look: reglages.look ?? LOOKS_DEFAUT.femme, titre: `Ton avatar, ${reglages.prenom}`, valider: 'Entrer dans le salon', test: TEST }, {
      ...actionsCabine,
      valider: (l) => {
        reglages.look = l;
        ecrireReglages(reglages);
        demande = true;
        if (ouvrirSalon) ouvrirSalon();
        else garde.attente(progres);
      },
      annuler: () => {},
    });
    cabine.ouvrir();
  };
  if (choixDemande) choisirAvatar();
  const [physique, monde] = await Promise.all([Physique.creer(), Monde.charger(rendu.renderer, chargeurs, premier, horloge, (k) => avancement(k * 0.94))]);
  const joueur = new Joueur(avatar, physique);
  const camera = new CameraSuivi(physique, joueur);
  const voeux = monde.voeux;
  salon = monde.scene;
  if (!cabine.ouverte) salon.add(avatar.objet);
  monde.brancherPhysique(physique);
  rendu.lier(monde.scene, camera.camera);
  await voeux.charger().catch(() => {});
  joueur.avatar.main.add(voeux.cartePortee);

  const controles = new Controles(ui.zone, ui.joystick, ui.pouce, ui.losange);
  controles.sensibilite = reglages.sensibilite;
  controles.surMode = (m) => ui.changerMode(m);
  ui.changerMode(controles.mode);
  const interactions = new Interactions();
  const final = new Final(monde.sapin, monde.feux, sons, camera, (oui) => ui.annonce(oui, horloge.cible, reglages.prenom));

  // ---------- Qualité
  const texturesFines = () => entree && NIVEAUX[rendu.niveau].textures === '2k' && void monde.mats.textures_('2k').catch(() => {});
  rendu.surNiveau = (n) => {
    monde.regler(NIVEAUX[n].ombre, NIVEAUX[n].flocons);
    texturesFines();
    emettre('qualite', n);
  };
  rendu.surTaille = (d) => monde.taille(d);
  const auto = niveauAppareil(rendu.renderer);
  const choisirQualite = () => {
    rendu.auto = reglages.qualite === 'auto';
    rendu.choisir(reglages.qualite === 'auto' ? auto : reglages.qualite);
  };
  addEventListener('resize', () => {
    camera.cadrer(innerWidth, innerHeight);
    rendu.dimensionner();
  });
  camera.cadrer(innerWidth, innerHeight);
  choisirQualite();

  // ---------- Réglages
  const changer = (p: Partial<Reglages>) => {
    Object.assign(reglages, p);
    ecrireReglages(reglages);
    if ('volume' in p || 'muet' in p) sons.regler(reglages.volume, reglages.muet);
    if ('sensibilite' in p) controles.sensibilite = reglages.sensibilite;
    if ('miniCompte' in p) ui.reglerMini(reglages.miniCompte);
    if ('qualite' in p) choisirQualite();
    if ('cible' in p) {
      horloge.cible = reglages.cible;
      changementDate();
    }
    emettre('reglages');
  };
  ui.reglerMini(reglages.miniCompte);
  ui.surMini = (v) => changer({ miniCompte: v });

  // ---------- Date, décorations du jour, minuit
  let jours = -1;
  let fini = horloge.reste().termine;
  const appliquerJours = () => {
    jours = joursAvant(horloge.cible, horloge.maintenant());
    monde.sapin.appliquerJours(jours);
    interactions.rafraichir();
  };
  /** La date a changé à la main : on se cale sans jouer le final. */
  function changementDate(): void {
    final.annuler();
    fini = horloge.reste().termine;
    appliquerJours();
    emettre('date');
  }
  const jouerFinal = () => {
    fermerGardeRobe();
    ui.fermerFeuille();
    vue = false;
    interactions.fermer(false);
    if (joueur.assis) joueur.placer(-0.9, 2.9, Math.PI);
    monde.sapin.appliquerJours(0);
    jours = 0;
    final.lancer();
  };

  // ---------- Garde-robe (Réglages) : le salon se met en pause derrière la cabine
  const fermerGardeRobe = (garder?: Look) => {
    if (!cabine.ouverte) return;
    const ancien = reglages.look!;
    quitterCabine();
    if (garder) {
      reglages.look = garder;
      ecrireReglages(reglages);
    }
    avatar.habiller(garder ?? ancien).catch(() => {});
    etats();
  };
  const ouvrirGardeRobe = () => {
    if (cabine.ouverte || final.enCours) return;
    if (joueur.assis) seLever();
    if (vue) finVue();
    interactions.fermer(false);
    garde.ouvrir({ look: reglages.look ?? LOOKS_DEFAUT.femme, titre: 'Garde-robe', valider: 'Garder ce look', annuler: 'Annuler', test: TEST }, {
      ...actionsCabine,
      valider: (l) => {
        fermerGardeRobe(l);
        ui.toast('Nouveau look enregistré.');
      },
      annuler: () => fermerGardeRobe(),
    });
    cabine.ouvrir();
    etats();
  };

  // ---------- États : assis, vue de la baie, carte en main, final
  let vue = false;
  const finVue = () => {
    vue = false;
    camera.viser(null);
    etats();
  };
  const seLever = () => {
    joueur.seLever();
    camera.transition();
    etats();
  };
  function etats(): void {
    const cine = final.enCours && camera.cinema;
    ui.final(cine);
    interactions.suspendu = !entree || cine || vue || joueur.assis || cabine.ouverte || ui.feuilleOuverte;
    controles.bloque = !entree || cine || cabine.ouverte || ui.feuilleOuverte;
    joueur.avatar.porter(!!voeux.enMain && !joueur.assis && !cabine.ouverte);
    if (joueur.assis) ui.indice('Bien installé.', 'rond', 'Se lever', seLever);
    else if (vue) ui.indice('La forêt, la nuit.', 'rond', 'Revenir', finVue);
    else if (voeux.enMain && !interactions.ouvert) ui.indice('Accroche ta carte sur un anneau doré du sapin.');
    else ui.indice(null);
  }
  sur('voeux', etats);
  sur('finalDebut', etats);
  sur('finalFin', etats);
  ui.surFeuille = () => {
    controles.relacher();
    etats();
  };
  interactions.surChangement = (o) => {
    ui.panneau(o ? o.panneau() : null, presser);
    etats();
  };
  appliquerJours();

  // ---------- Vœux
  const panneMemoire = () => ui.toast('Ce navigateur refuse d’enregistrer. Exporte tes vœux depuis les réglages.');
  const modifier = (v: Voeu) => ui.ecrire(v, (t, c) => {
    voeux.modifier(v, t, c).catch(panneMemoire);
    sons.papier();
    ui.toast('Vœu modifié.');
  }, () => supprimer(v));
  const supprimer = (v: Voeu) => {
    voeux.supprimer(v).catch(panneMemoire);
    ui.toast('Vœu supprimé.');
  };
  const inventaire = () => ui.inventaire(voeux.liste, voeux.enMain, {
    prendre: (v) => {
      voeux.prendre(v);
      sons.papier();
    },
    ranger: () => voeux.prendre(null),
    modifier,
    supprimer: (v) => {
      supprimer(v);
      inventaire();
    },
  });
  // l'avatar s'approche, se tourne vers l'objet, puis tend la main ; l'effet a lieu au contact
  const gesteEnCours = () => avatar.occupe || joueur.enTransition;
  const tendre = (nom: 'saisir' | 'poser', cible: THREE.Vector3, effet?: () => void) => joueur.approcher(cible, () => avatar.geste(nom, cible, effet));
  declarerObjets(interactions, {
    monde, joueur, horloge, sons,
    toucher: (cible, effet) => {
      if (gesteEnCours()) return;
      if (voeux.enMain) effet();
      else tendre('saisir', cible, effet);
    },
    sAsseoir: (place, cap) => {
      joueur.sAsseoir(place, cap);
      camera.transition();
      sons.clic();
      interactions.fermer(false);
      etats();
    },
    ecrireVoeu: () => ui.ecrire(null, (t, c) => {
      tendre('saisir', new THREE.Vector3(-3.4, 0.5, 1.2));
      voeux.ecrire(t, c, reglages.prenom).catch(panneMemoire);
      sons.papier();
    }),
    modifierVoeu: (i) => {
      const v = voeux.sur(i);
      if (v) modifier(v);
    },
    decrocherVoeu: (i) => {
      const v = voeux.sur(i);
      if (!v || gesteEnCours()) return;
      interactions.fermer(false);
      tendre('saisir', monde.sapin.emplacements[i].pos, () => {
        if (voeux.sur(i) !== v) return;
        voeux.decrocher(v).catch(panneMemoire);
        sons.papier();
      });
    },
    accrocher: (i) => {
      const v = voeux.enMain;
      if (!v || gesteEnCours()) return;
      interactions.fermer(false);
      // la carte quitte la main au moment où elle touche la branche
      tendre('poser', monde.sapin.emplacements[i].pos, () => {
        if (voeux.enMain !== v) return;
        voeux.accrocher(v, i).catch(panneMemoire);
        sons.papier();
        sons.scintillement(0.7);
        ui.toast('Ton vœu est accroché.');
      });
    },
    revoirFinal: jouerFinal,
    regarderDehors: () => {
      vue = true;
      interactions.fermer(false);
      const x = THREE.MathUtils.clamp(joueur.pos.x, -1.6, 3);
      camera.viser({ pos: new THREE.Vector3(x, 1.66, SALON.z0 + 0.32), vise: new THREE.Vector3(x * 0.6 + 0.6, 2.6, -14) }, 1);
      etats();
    },
  });

  // ---------- Boutons : Croix, Carré, Rond, Triangle
  function presser(b: Bouton): void {
    if (cabine.ouverte) {
      if (b === 'croix' || b === 'rond') garde.presser(b);
      return;
    }
    if (!entree) return;
    if (ui.feuilleOuverte) return ui.presser(b);
    if (final.enCours && camera.cinema) {
      if (b === 'croix' || b === 'rond') final.passer();
      return;
    }
    if (vue) return b === 'carre' ? undefined : finVue();
    if (b === 'triangle') return inventaire();
    if (joueur.assis) return seLever();
    if (interactions.presser(b)) return;
    if (b === 'rond') {
      if (interactions.ouvert) interactions.fermer();
      else if (voeux.enMain) {
        voeux.prendre(null);
        ui.toast('Carte rangée dans ta poche.');
      }
    } else if (b === 'croix' && !voeux.enMain) {
      // Croix sans panneau : attrape la carte rangée dans la poche
      const v = voeux.liste.find((q) => q.emplacement === null);
      if (v) {
        voeux.prendre(v);
        sons.papier();
      }
    }
  }
  controles.surBouton = presser;
  // pendant le final, toucher l'écran rend la main dès que l'étoile brille
  ui.zone.addEventListener('pointerdown', () => final.enCours && camera.cinema && final.passer());

  const telecharger = () => {
    const l = document.createElement('a');
    l.href = URL.createObjectURL(new Blob([exporter(reglages, voeux.liste)], { type: 'application/json' }));
    l.download = 'minuit-au-salon-sauvegarde.json';
    l.click();
    setTimeout(() => URL.revokeObjectURL(l.href), 5000);
    ui.toast('Sauvegarde téléchargée.');
  };
  ui.surReglages = () => ui.reglages(reglages, {
    changer,
    gardeRobe: ouvrirGardeRobe,
    niveauActuel: () => NOMS[rendu.niveau],
    exporter: telecharger,
    importer: async (texte) => {
      try {
        const d = importer(texte);
        await voeux.remplacer(d.voeux);
        // une sauvegarde de la partie 1 ne contient pas d'avatar : on garde l'actuel
        changer({ ...d.reglages, look: d.reglages.look ?? reglages.look });
        if (reglages.look) avatar.habiller(reglages.look).catch(() => {});
        ui.toast(`Sauvegarde importée : ${d.voeux.length} vœu${d.voeux.length > 1 ? 'x' : ''}.`);
        return null;
      } catch (e) {
        return e instanceof SyntaxError ? 'Ce fichier est illisible. Choisis le fichier .json exporté depuis ce site.' : (e as Error).message;
      }
    },
    effacer: async () => {
      await toutEffacer();
      Object.assign(reglages, REGLAGES_DEFAUT);
      location.reload();
    },
    test: !TEST ? null : {
      jours: (j) => {
        horloge.simuler(j ? horloge.cible - j * 864e5 + 60e3 : horloge.cible + 60e3);
        changementDate();
      },
      avant: (s) => {
        horloge.simuler(horloge.cible - s * 1000);
        changementDate();
      },
      reel: () => {
        horloge.heureReelle();
        changementDate();
      },
    },
  });
  joueur.surPas = (course) => sons.pas(course, Math.abs(joueur.pos.x + 2.75) < 1.15 && Math.abs(joueur.pos.z - 1.2) < 1.95);

  // ---------- Boucle
  let avant = 0, t = 0, demiSeconde = 0, active = false;
  const image = (maintenant: number) => {
    if (!active) return;
    requestAnimationFrame(image);
    const reel = (maintenant - avant) / 1000;
    avant = maintenant;
    if (cabine.ouverte) {
      // l'écran 3D appartient à la cabine ; à minuit, on revient au salon pour le final
      if (!entree || fini || !horloge.reste().termine) return;
      fermerGardeRobe();
    }
    simuler(Math.min(0.05, Math.max(0, reel)));
    rendu.rendre(reel);
    rendu.mesurer(reel, entree);
  };
  function simuler(dt: number): void {
    t += dt;
    controles.maj(dt);
    const [dx, dy] = controles.lireRotation();
    camera.tourner(dx, dy);
    if (vue) controles.axe.x = controles.axe.y = 0;
    joueur.maj(dt, controles.axe, controles.course, camera.lacet);
    if (entree) interactions.maj({ x: joueur.pos.x, z: joueur.pos.z, cap: joueur.cap });
    final.maj(t, dt);
    monde.maj(t, dt, joueur.pos, final.maison, horloge.maintenant(), physique);
    physique.pas(dt);
    camera.maj(dt);
    joueur.avatar.objet.visible = camera.proximite < 0.6 && !vue;
    const loco = monde.train.voitures[0].mesh.position;
    sons.maj(t, Math.hypot(joueur.pos.x + 5.6, joueur.pos.z - 1), monde.train.vitesse, Math.hypot(joueur.pos.x - loco.x, joueur.pos.z - loco.z));
    // toujours « date cible moins maintenant » : exact après une veille ou un rechargement
    const r = horloge.reste();
    ui.maj(r);
    if (r.termine && !fini) {
      fini = true;
      emettre('minuit');
      if (entree) jouerFinal();
      else appliquerJours();
    } else if (!final.enCours && joursAvant(horloge.cible, horloge.maintenant()) !== jours) appliquerJours();
    demiSeconde += dt;
    if (demiSeconde > 0.5) {
      demiSeconde = 0;
      if (interactions.ouvert?.id === 'cheminee') ui.textePanneau(interactions.ouvert.panneau().texte ?? '');
    }
  }
  const animer = (oui: boolean) => {
    if (oui === active) return;
    active = oui;
    avant = performance.now();
    if (oui) requestAnimationFrame(image);
  };
  document.addEventListener('visibilitychange', () => {
    animer(!document.hidden);
    sons.pause(document.hidden);
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    animer(false);
    ui.toast('L’affichage 3D s’est arrêté. Recharge la page.');
  });

  await rendu.renderer.compileAsync(monde.scene, camera.camera);
  simuler(0.001);
  rendu.rendre(0.016);
  avancement(1);
  if (cabine.ouverte) cabine.dessiner();
  ui.etat('Le salon est prêt.');
  animer(!document.hidden);

  ouvrirSalon = () => {
    if (entree) return;
    entree = true;
    garde.attente(null);
    quitterCabine();
    rendu.dimensionner();
    camera.transition(1.6);
    etats();
    ui.ouvrir();
    texturesFines();
    ui.toast(horloge.reste().termine ? `Bonne année, ${reglages.prenom} !` : `Bienvenue, ${reglages.prenom}.`);
    if (controles.mode !== 'tactile') setTimeout(() => !voeux.enMain && !interactions.ouvert && ui.toast('ZQSD pour marcher, souris pour regarder, E pour utiliser.'), 3600);
  };
  if (demande) ouvrirSalon();
  // Accès réservé aux tests automatiques, uniquement avec ?test=1
  if (TEST) Object.assign(window, { __salon: { monde, joueur, camera, interactions, horloge, final, rendu, voeux, avatar, cabine, garde, reglages, controles, simuler, presser, etats, animer, changementDate } });
}

ui.entree(reglages, {
  valider: (prenom) => {
    reglages.prenom = prenom;
    ecrireReglages(reglages);
    sons.demarrer(); // le premier geste autorise le son
    choixDemande = true;
    choisirAvatar?.();
  },
  continuer: () => {
    sons.demarrer();
    demande = true;
    if (ouvrirSalon) ouvrirSalon();
    else ui.attente();
  },
});
// le compte à rebours vit déjà sur l'écran d'entrée
const tic = setInterval(() => (entree ? clearInterval(tic) : ui.maj(horloge.reste())), 250);
ui.maj(horloge.reste());
demarrer().catch((e: Error) => {
  console.error(e);
  garde.fermer();
  document.querySelector('#entree')!.classList.remove('parti');
  ui.etat(e.message === 'WEBGL' ? 'Ce navigateur n’affiche pas la 3D. Essaie avec Chrome ou Safari à jour.' : 'Le salon n’a pas pu se charger. Vérifie ta connexion puis recharge la page.', true);
});
