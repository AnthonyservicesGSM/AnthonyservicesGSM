// Liste unique des ressources libres utilisées (sert au téléchargement, à la construction et aux crédits).
// tris = nombre maximal de triangles après simplification ; tex = taille des textures en pixels.
export const MODELES = {
  sofa_03: { depot: 'polyhaven-models-furniture', tris: 6500, tex: 1024 },
  ArmChair_01: { depot: 'polyhaven-models-furniture', tris: 4500, tex: 512 },
  gothic_coffee_table: { depot: 'polyhaven-models-furniture', tris: 6000, tex: 512 },
  ClassicConsole_01: { depot: 'polyhaven-models-furniture', tris: 5000, tex: 512 },
  vintage_cabinet_01: { depot: 'polyhaven-models-furniture', tris: 12000, tex: 512 },
  side_table_tall_01: { depot: 'polyhaven-models-furniture', tris: 2500, tex: 256 },
  fancy_picture_frame_01: { depot: 'polyhaven-models-decor-and-art', tris: 938, tex: 512 },
  fancy_picture_frame_02: { depot: 'polyhaven-models-decor-and-art', tris: 5000, tex: 512 },
  hanging_picture_frame_03: { depot: 'polyhaven-models-decor-and-art', tris: 3000, tex: 256 },
  ornate_mirror_01: { depot: 'polyhaven-models-decor-and-art', tris: 4000, tex: 512 },
  Chandelier_02: { depot: 'polyhaven-models-lighting', tris: 9000, tex: 512 },
  brass_candleholders: { depot: 'polyhaven-models-lighting', tris: 8000, tex: 256 },
  modern_ceiling_lamp_01: { depot: 'polyhaven-models-lighting', tris: 2500, tex: 256 },
  potted_plant_01: { depot: 'polyhaven-models-nature-5', tris: 14000, tex: 512 },
  potted_plant_02: { depot: 'polyhaven-models-nature-5', tris: 9000, tex: 512 },
  wicker_basket_01: { depot: 'polyhaven-models-containers-and-storage', tris: 6000, tex: 512 },
  wooden_bucket_02: { depot: 'polyhaven-models-containers-and-storage', tris: 4000, tex: 512 },
  vintage_grandfather_clock_01: { depot: 'polyhaven-models-electronics-and-appliances', tris: 7000, tex: 512, garderNoeuds: true },
  electric_stove: { depot: 'polyhaven-models-electronics-and-appliances', tris: 6000, tex: 512 },
  vintage_electric_kettle: { depot: 'polyhaven-models-electronics-and-appliances', tris: 3500, tex: 256 },
  tea_set_01: { depot: 'polyhaven-models-food-and-kitchen', tris: 9000, tex: 256 },
  strawberry_chocolate_cake: { depot: 'polyhaven-models-food-and-kitchen', tris: 3500, tex: 512 },
  brass_pot_01: { depot: 'polyhaven-models-food-and-kitchen', tris: 1800, tex: 256 },
  wooden_cutting_board: { depot: 'polyhaven-models-food-and-kitchen', tris: 500, tex: 256 },
  croissant: { depot: 'polyhaven-models-food-and-kitchen', tris: 900, tex: 256 },
  book_encyclopedia_set_01: { depot: 'polyhaven-models-office-and-stationery', tris: 5000, tex: 256, brut: true },
};
// Modèle utilisé seulement pour fabriquer les rameaux du sapin et la forêt extérieure.
export const MODELE_SAPIN = { nom: 'fir_sapling_medium', depot: 'polyhaven-models-nature' };
// canaux : d = couleur, n = normales, a = AO + rugosité + métal.  petit/grand = tailles Léger / Moyen-Ultra.
export const TEXTURES = {
  parquet: { source: 'wood_floor', depot: 'polyhaven-textures-wood-3', canaux: 'dna', petit: 1024, grand: 2048 },
  brique: { source: 'brick_wall_001', depot: 'polyhaven-textures-brick-and-block', canaux: 'dna', petit: 1024, grand: 2048, diff: 'diffuse' },
  bois: { source: 'oak_veneer_01', depot: 'polyhaven-textures-wood-2', canaux: 'dn', petit: 1024, grand: 2048 },
  mur: { source: 'beige_wall_001', depot: 'polyhaven-textures-concrete', canaux: 'n', petit: 512, grand: 1024 },
  velours: { source: 'velour_velvet', depot: 'polyhaven-textures-textiles-and-leather-2', canaux: 'dn', petit: 512, grand: 1024 },
  plaid: { source: 'fabric_pattern_07', depot: 'polyhaven-textures-textiles-and-leather', canaux: 'dn', petit: 512, grand: 1024, diff: 'col_1' },
  laine: { source: 'curly_teddy_natural', depot: 'polyhaven-textures-textiles-and-leather', canaux: 'n', petit: 512, grand: 1024 },
  neige: { source: 'snow_02', depot: 'polyhaven-textures-ground-and-terrain-5', canaux: 'n', petit: 512, grand: 1024 },
  carrelage: { source: 'interior_tiles', depot: 'polyhaven-textures-ceramic', canaux: 'dn', petit: 512, grand: 1024 },
};
export const HDRI = { nom: 'anniversary_lounge', depot: 'polyhaven-hdris-interiors' };
/** Avatars : corps et vêtements MakeHuman, ajustés par humanforge ; gestes de Quaternius. */
export const AVATARS = {
  corps: { depot: 'abdulrehman043/humanforge', version: 'b629cbc9106f0565c909c4fa15cd91e5c98b38cf' },
  gestes: {
    depot: 'tilakpatell/tilakverse-assets',
    UAL1: 'quaternius/universal-animation-library/Unreal-Godot/UAL1.glb',
    UAL2: 'quaternius/universal-animation-library-2/Unreal-Godot/UAL2.glb',
  },
  /** auteurs des pièces utilisées, en dehors des ressources système de MakeHuman */
  auteurs: [
    ['Cheveux longs et cheveux courts (homme)', 'culturalibre', 'http://www.makehumancommunity.org/node/2893', 'http://www.makehumancommunity.org/node/2892'],
    ['Chignon', 'RehmanPolanski', 'http://www.makehumancommunity.org/node/2477'],
    ['Tailleur', 'MargaretToigo', 'http://www.makehumancommunity.org/node/1739'],
    ['Costume', 'MargaretToigo', 'http://www.makehumancommunity.org/node/1733'],
  ],
};
export const PROPRIETAIRE = 'zuujis-cc0'; // miroir GitHub des ressources CC0 de Poly Haven
