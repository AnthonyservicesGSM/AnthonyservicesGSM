/** Conversation sans IA : comprend les demandes simples et répond avec des phrases prêtes. */
import type { Place } from './brain.ts';
import { CAT_NAME_MAX, MEMORY_MAX, tidy } from './memory.ts';

export type CatAction = 'aucune' | 'cheminee_allumer' | 'cheminee_eteindre' | 'train_marche' | 'train_arret' | 'me_guider' | 'temps_restant' | 'venir' | 'dormir' | 'musique_lire' | 'musique_pause' | 'meteo_neige' | 'meteo_soleil' | 'meteo_pluie' | 'meteo_fonte';
export type Context = { player: string; cat: string; memories: string[]; left: string; over: boolean; food: number; fire: boolean; train: boolean };
export type Reply = { text: string; action: CatAction; place?: Place; /** à retenir */ memory?: string; /** nom proposé, à valider dans le champ du nom */ rename?: string; forget?: boolean };

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
const PLACES: [RegExp, Place][] = [
  [/gamelle|croquette/, 'gamelle'], [/cuisine|chocolat|frigo|manger|boire/, 'cuisine'], [/train/, 'train'], [/chemine|feu\b|foyer|horloge|compte a rebours/, 'cheminee'], [/canape|sofa|asseoir/, 'canape'], [/table|carte|ecrire/, 'table'],
  [/baie|vitre|fenetre|neige|foret|dehors/, 'baie'], [/porte|plaque|teddy|instagram|contact/, 'porte'], [/sapin|voeu|arbre/, 'sapin'],
];
export const placeNamed = (s: string): Place | null => PLACES.find(([r]) => r.test(plain(s)))?.[1] ?? null;
export const placeIn = (s: string): Place => placeNamed(s) ?? 'sapin';
const PLACE_NAMES: Record<Place, string> = { sapin: 'le sapin', train: 'le train', cheminee: 'la cheminée', canape: 'le canapé', table: 'la table des vœux', baie: 'la grande baie', cuisine: 'la cuisine', porte: 'la plaque de Teddy, près de la porte', gamelle: 'ma gamelle' };

/** Ce qu'une phrase apprend au chat, dit de son point de vue. */
export function learn(message: string): Pick<Reply, 'memory' | 'rename' | 'forget'> {
  const m = tidy(message, 300), p = plain(m), cut = (r: RegExp) => { const k = r.exec(m); return k ? tidy(k[1].replace(/[.!?…]+$/, ''), MEMORY_MAX) : ''; };
  if (/\boublie (tout|ce que)/.test(p)) return { forget: true };
  const name = cut(/(?:tu t['’]appell\w*|je t['’]appell\w*|ton (?:nouveau )?nom (?:est|sera|c['’]est)|je te nomme)\s+(.+)/i);
  if (name && !/\?$/.test(m) && !/^(comment|pas|quoi)/i.test(name)) return { rename: tidy(name.split(/[,;.!]/)[0], CAT_NAME_MAX) };
  const asked = cut(/(?:souviens-toi|rappelle-toi|retiens|n['’]oublie pas)\s*(?:bien)?\s*(?:que|qu['’]|:|de)?\s*(.+)/i);
  if (asked) return { memory: asked };
  if (!/\?/.test(m)) {
    const like = cut(/\b(j['’](?:aime|adore|habite)\b.+)/i) || cut(/\b(je (?:n['’]aime pas|déteste|préfère|suis|travaille|vis|rêve)\b.+)/i) || cut(/\b(m(?:on|a|es) .+ (?:est|sont|s['’]appelle\w*) .+)/i);
    if (like && like.length > 9) return { memory: like };
  }
  return {};
}
let turn = 0;
const pick = (list: string[]) => list[turn++ % list.length];

export function answer(message: string, c: Context): Reply {
  const p = plain(message), has = (r: RegExp) => r.test(p), say = (list: string[], action: CatAction = 'aucune', more: Partial<Reply> = {}): Reply => ({ text: pick(list), action, ...more });
  const known = learn(message);
  if (known.forget) return say(['D’accord, j’efface tout. Ma tête est légère comme un flocon.'], 'aucune', known);
  if (known.rename) return say([`${known.rename} ? Ça me plaît. Valide dans le champ « Son nom » et je le garde.`], 'aucune', known);
  if (has(/tu (te )?(souviens|rappelles)|que sais-tu de moi|qu'est-ce que tu sais/) && has(/\?|moi|souviens/)) return c.memories.length ? say([`Je me souviens de ça : « ${c.memories.at(-1)} ».`]) : say(['Pas encore de souvenir. Dis-moi « souviens-toi que… » et je garderai la phrase.']);
  if (has(/quel(le)? heure|combien de temps|temps (qu'il )?reste|minuit|compte a rebours|nouvel an|encore longtemps/) && !has(/montre|emmene|guide/)) return say([c.over ? 'Minuit est passé. Bonne année !' : 'Je regarde l’horloge au-dessus du feu.'], 'temps_restant');
  if (has(/(eteins|eteindre|coupe|arrete).*(chemine|feu)/)) return say([c.fire ? 'Pffft. Voilà, plus de flammes. Garde-moi une place sous la couverture.' : 'Il est déjà éteint.'], 'cheminee_eteindre');
  if (has(/(allume|rallume|allumer|mets|ravive|attise).*(chemine|feu)/)) return say([c.fire ? 'Il brûle déjà, viens te réchauffer.' : 'Et voilà les flammes. Mon endroit préféré.'], 'cheminee_allumer');
  if (has(/(arrete|stop|coupe|eteins).*train/)) return say([c.train ? 'Tchou… terminus. Le train se repose.' : 'Il est déjà à l’arrêt.'], 'train_arret');
  if (has(/(demarre|lance|allume|mets|fais).*train/)) return say([c.train ? 'Il roule déjà. J’essaie de ne pas lui courir après.' : 'En voiture ! Je le surveille, promis.'], 'train_marche');
  if (has(/(pause|arrete|stop|coupe|eteins|tais).*(musique|chanson|morceau|son)\b/)) return say(['Chut… On n’entend plus que le feu.'], 'musique_pause');
  if (has(/(mets|lance|joue|lis|allume|remets).*(musique|chanson|morceau)/)) return say(['Bonne idée, un peu de musique.', 'Je bouge déjà la queue en rythme.'], 'musique_lire');
  if (has(/(mets|fais|je veux|change|envie).*(soleil|beau temps)|\bbeau temps\b/)) return say(['Voilà le soleil. Je vais m’étaler devant la baie.'], 'meteo_soleil');
  if (has(/(mets|fais|je veux|change|envie).*(pluie|pleuvoir)/)) return say(['De la pluie ? Je reste au sec, moi.'], 'meteo_pluie');
  if (has(/(fais|fait).*fondre|\bfonte\b/)) return say(['La neige va fondre. Attention aux flaques.'], 'meteo_fonte');
  if (has(/(mets|fais|je veux|change|envie).*(neiger|neige)\b/)) return say(['Que la neige tombe. J’adore suivre les flocons.'], 'meteo_neige');
  if (has(/guide|emmene|montre|conduis|ou est|ou sont|ou se trouve|chemin/)) { const place = placeIn(p); return say([`Suis-moi, je t’emmène voir ${PLACE_NAMES[place]}.`], 'me_guider', { place }); }
  if (has(/\b(viens|approche|suis-moi|ici)\b/)) return say(['J’arrive !', 'Me voilà.'], 'venir');
  if (has(/\b(dors|dormir|dodo|couche|bonne nuit|repose)\b/)) return say(['Bonne idée. Mon panier m’appelle.', 'Bonne nuit. Réveille-moi avant minuit.'], 'dormir');
  if (has(/\b(faim|mange|croquettes?|gamelle)\b/)) return say(c.food > 0.05 ? ['Il en reste dans ma gamelle, j’irai tout à l’heure.'] : ['Ma gamelle est vide. Elle est dans la cuisine, si tu veux bien la remplir.']);
  if (has(/comment (tu t'appelles|t'appelles-tu)|ton nom|qui es-tu|t'es qui/)) return say([`Je m’appelle ${c.cat}, et c’est toi qui as choisi.`]);
  if (has(/(mon nom|je m'appelle|comment je m'appelle)/)) return say([`Toi, c’est ${c.player}. Je n’oublie pas.`]);
  if (known.memory) return say(['C’est noté dans ma tête de chat.', 'Je m’en souviendrai.', 'Je garde ça avec mes meilleurs souvenirs.'], 'aucune', known);
  if (has(/ca va|comment vas|tu vas bien|la forme/)) return say(['Très bien. Le feu est chaud et tu es là.', 'Je ronronne, c’est bon signe. Et toi ?']);
  if (has(/\b(bonjour|bonsoir|salut|coucou|hello|hey|miaou)\b/)) return say([`Miaou, ${c.player} !`, `Coucou ${c.player}. Tu viens t’asseoir un moment ?`]);
  if (has(/merci/)) return say(['Avec plaisir. Une caresse, et nous sommes quittes.']);
  if (has(/je t'aime|t'es (beau|mignon)|tu es (beau|belle|mignon|adorable|joli)/)) return say(['Prrr… Je le savais, mais dis-le encore.', 'Moi aussi je t’aime bien, même sans croquettes.']);
  if (has(/blague|rire|drole/)) return say(['Que fait un chat devant le sapin ? Il attend les boules… de poils.', 'Pourquoi le chat aime Noël ? Pour le papier cadeau, pas pour le cadeau.']);
  if (has(/triste|seul|pleure|fatigue|mal\b/)) return say(['Viens t’asseoir près du feu, je reste avec toi. Et si ça dure, parles-en à quelqu’un de proche.']);
  if (has(/voeu|carte|sapin/)) return say(['Écris ton vœu sur une carte, à la table basse, puis accroche-la au sapin.']);
  if (has(/teddy|instagram|createur|qui a fait/)) return say(['C’est le salon de Teddy. Pour lui écrire, il y a une plaque près de la porte.']);
  if (has(/avatar|vetement|tenue|habit/)) return say(['Pour changer de tenue, ouvre les réglages, puis Tenue.']);
  if (has(/chocolat|boisson|cuisine/)) return say(['La cuisine est à droite en entrant. Demande-moi de t’y emmener.']);
  if (has(/au revoir|a bientot|bye|a plus/)) return say(['À bientôt. Je garde le salon.']);
  if (has(/aide|que (peux|sais)-tu|tu fais quoi|quoi faire/)) return say(['Je peux te guider dans le salon, allumer le feu, lancer le train, ou te dire combien de temps il reste.']);
  return say(['Mrrr ? Je ne suis pas sûr de comprendre. Demande-moi de te guider, par exemple.', 'Je penche la tête, mais je ne sais pas répondre à ça.', 'Hmm. Parlons plutôt du feu, du train ou du sapin ?']);
}
/** premières phrases, quand le joueur s'approche */
export function greet(c: Context, asleep: boolean): string {
  if (!c.cat) return 'Miaou ! Je vis ici, mais je n’ai pas encore de nom. Comment veux-tu m’appeler ?';
  if (asleep) return 'Zzz… mrrr… zzz…';
  if (c.food <= 0.02) return pick(['Ma gamelle est vide… Elle est dans la cuisine.', `${c.player}, j’ai un petit creux. Tu viens dans la cuisine ?`]);
  return pick([`Miaou, ${c.player}. Tu veux discuter ?`, 'Prrr… Tu tombes bien.', 'Je regardais la neige. Quoi de neuf ?', c.memories.length ? `J’ai repensé à ça : « ${c.memories.at(-1)} ».` : 'Le feu est bon, ce soir.']);
}
