// Composition de la garde-robe : quelles pièces CC0 (MakeHuman) donnent quels choix dans le jeu.
// Les libellés affichés dans le jeu sont dans src/joueur/garde-robe.ts (mêmes identifiants).
export const CORPS = {
  femme: { gender: 0, age: 0.09, muscle: 0.52, weight: 0.45, height: 0.34, proportions: 0.8, cupSize: 0.44, firmness: 0.62, african: 0.55, asian: 0.15, caucasian: 0.3, eyes: 'brown', eyebrows: 'eyebrow009', eyelashes: 'eyelashes02', taille: 1.68 },
  homme: { gender: 1, age: 0.1, muscle: 0.6, weight: 0.47, height: 0.42, proportions: 0.8, cupSize: 0.5, firmness: 0.5, african: 0.55, asian: 0.12, caucasian: 0.33, eyes: 'brown', eyebrows: 'eyebrow007', eyelashes: 'eyelashes01', taille: 1.78 },
};
/** haut / bas : tenue d'origine et couleur ; motif 'noel' = pull jacquard peint pour ce projet. */
export const TENUES = {
  femme: [
    { haut: { de: 'male_casualsuit02', motif: 'noel', teinte: ['#8c1524', '#f1e6cf', '#12402c'], tris: 2408 }, bas: { de: 'female_casualsuit01', tris: 1712 } },
    { haut: { de: 'female_elegantsuit01', rentre: true, tris: 3000 }, bas: { de: 'female_elegantsuit01', tris: 728 } },
    { haut: { de: 'toigo_female_suit_2', couleur: '#1f5b45', gris: 1.25, tris: 6500 }, bas: { de: 'toigo_female_suit_2', couleur: '#1f5b45', gris: 1.25, tris: 2600 } },
  ],
  homme: [
    { haut: { de: 'male_casualsuit02', motif: 'noel', teinte: ['#16294f', '#efe6d2', '#a3182a'], tris: 2408 }, bas: { de: 'male_casualsuit02', tris: 1712 } },
    { haut: { de: 'male_casualsuit05', tris: 4200 }, bas: { de: 'male_casualsuit06', couleur: '#4a4f5c', gris: 1.1, tris: 1712 } },
    { haut: { de: 'toigo_male_suit_3', tris: 6500 }, bas: { de: 'toigo_male_suit_3', tris: 2600 } },
  ],
};
/** Shorts : coupés dans un pantalon. longueur = part de la cuisse couverte ; ample = évasement. */
export const SHORTS = {
  femme: [
    { de: 'female_casualsuit02', tel: true, tris: 1700 },
    { de: 'female_casualsuit01', tissu: 'fabric-crepe', repete: 7, couleur: '#7d2036', longueur: 0.62, ample: 0.16 },
    { de: 'female_casualsuit01', tissu: 'fabric-jersey', repete: 9, couleur: '#23262e', longueur: 0.95, ample: 0.03 },
  ],
  homme: [
    { de: 'male_casualsuit02', longueur: 0.9, ample: 0.08, couleur: '#ffffff' },
    { de: 'male_casualsuit02', tissu: 'fabric-cotton', repete: 8, couleur: '#b59a6d', longueur: 0.86, ample: 0.12 },
    { de: 'male_casualsuit02', tissu: 'fabric-jersey', repete: 9, couleur: '#2a4a3a', longueur: 0.7, ample: 0.2 },
  ],
};
export const CHAUSSURES = {
  femme: [{ de: 'shoes05', tris: 1700 }, { de: 'shoes03', tris: 1900 }, { de: 'shoes01', couleur: '#9a3b3b', tris: 1900 }],
  homme: [{ de: 'shoes06', tris: 1700 }, { de: 'shoes01', tris: 1900 }, { de: 'shoes04', tris: 1900 }],
};
export const CHEVEUX = {
  femme: [{ de: 'culturalibre_hair_01', couleur: '#2a1a12', tris: 4200 }, { de: 'rehmanpolanski_hair_bun_brown', couleur: '#2b1a11', tris: 3200 }, { de: 'afro01', couleur: '#2a1b13', seuil: 0.2, tris: 2400 }],
  homme: [{ de: 'culturalibre_hair_02', couleur: '#1d130d', tris: 3200 }, { de: 'afro01', couleur: '#1d140f', seuil: 0.2, tris: 2400 }, { de: 'short04', couleur: '#2a1b12', tris: 2000 }],
};
export const COMBI = { femme: ['#b3202c', '#f2ead9', '#22283a'], homme: ['#1d4f8c', '#e9a83a', '#22283a'] };
export const PEAUX = [
  { id: 'ebene', source: 'young_african', gain: 1 },
  { id: 'brun', source: 'young_african', gain: 1.32 },
  { id: 'dore', source: 'young_asian', gain: 0.88 },
  { id: 'clair', source: 'young_caucasian', gain: 1 },
];
const SERRE = [0.155, 0.07];
/** Gestes : source, extrait et sens. */
export const GESTES = [
  { nom: 'repos', source: 'UAL1', clip: 'Idle_Loop', boucle: true, serre: SERRE },
  { nom: 'marche', source: 'UAL1', clip: 'Walk_Loop', souple: 0.72, boucle: true },
  { nom: 'course', source: 'UAL1', clip: 'Jog_Fwd_Loop', souple: 0.25, boucle: true },
  { nom: 's-asseoir', source: 'UAL1', clip: 'Sitting_Enter', serre: SERRE, mains: 0.125 },
  { nom: 'assis', source: 'UAL1', clip: 'Sitting_Idle_Loop', mains: 0.125, boucle: true },
  { nom: 'se-lever', source: 'UAL1', clip: 'Sitting_Exit', serre: SERRE, mains: 0.125 },
  { nom: 'saisir', source: 'UAL1', clip: 'PickUp_Table' },
  { nom: 'cueillir', source: 'UAL2', clip: 'Farm_PickingTree' },
  { nom: 'ramasser', source: 'UAL2', clip: 'Farm_Harvest' },
  { nom: 'porter', source: 'UAL2', clip: 'Walk_Carry_Loop', boucle: true },
  { nom: 'boire', source: 'UAL1', clip: 'Drink' },
  { nom: 'caresser', source: 'UAL1', clip: 'Fixing_Kneeling', serre: SERRE },
];
