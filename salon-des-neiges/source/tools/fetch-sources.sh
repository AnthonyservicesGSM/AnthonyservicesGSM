#!/usr/bin/env bash
# Récupère les fichiers d'origine (CC0) nécessaires pour REFABRIQUER media/.
# Inutile pour simplement lancer ou publier le site : media/ est déjà prêt.
set -euo pipefail
DEST="${SALON_SOURCES:-/tmp/salon-sources}"
mkdir -p "$DEST"
get() { # dépôt miroir CC0 ; motifs…
  local repo="$1"; shift
  local dir="$DEST/$(basename "$repo")"
  [ -d "$dir" ] || git clone -q --depth 1 --filter=blob:none --sparse "https://github.com/$repo" "$dir"
  (cd "$dir" && git sparse-checkout set --no-cone "$@")
}
Z=zuujis-cc0/polyhaven
get $Z-textures-wood-2 '/oak_veneer_01/'
get $Z-textures-wood-3 '/walnut_veneer/'
get $Z-textures-brick-and-block-3 '/red_brick_03/'
get $Z-textures-concrete '/beige_wall_001/'
get $Z-textures-textiles-and-leather '/fabric_pattern_07/' '/curly_teddy_natural/'
get $Z-textures-textiles-and-leather-2 '/velour_velvet/'
get $Z-textures-ground-and-terrain-5 '/snow_02/'
get $Z-hdris-interiors-2 '/wooden_lounge/'
get $Z-hdris-forest-and-woodland '/snowy_forest_path_01/' '/snowy_forest_path_02/'
get $Z-models-nature '/fir_sapling_medium/*/textures/'
get $Z-models-nature-5 '/potted_plant_02/'
get $Z-models-furniture '/Sofa_01/' '/modern_coffee_table_01/' '/vintage_cabinet_01/' '/bar_chair_round_01/'
get $Z-models-decor-and-art '/fancy_picture_frame_01/' '/hanging_picture_frame_02/'
get $Z-models-lighting '/Chandelier_03/' '/brass_candleholders/' '/modern_ceiling_lamp_01/'
get $Z-models-food-and-kitchen '/tea_set_01/' '/brass_pot_01/' '/wooden_cutting_board/'
get $Z-models-containers-and-storage '/wicker_basket_01/'
get $Z-models-electronics-and-appliances '/electric_stove/'
get Mesh2Motion/mesh2motion-app '/LICENSE*' '/static/assets/human/variations/base.glb' \
  '/static/assets/human/animations/idle-subtle.glb' \
  '/static/assets/human/animations/walk-relaxed.glb' \
  '/static/assets/human/animations/run-female.glb' \
  '/static/assets/human/animations/sitting-idle.glb' \
  '/static/assets/human/animations/sitting-enter.glb' \
  '/static/assets/human/animations/walk-carry.glb' \
  '/static/assets/human/animations/pickup-table.glb' \
  '/static/assets/human/animations/consume.glb' \
  '/static/assets/human/animations/fixing-kneeling.glb'
# corps, vêtements et cheveux CC0 de MakeHuman
get ffunch/vrm-avatar-maker '/LICENSE' '/ASSETS.md' '/web/assets/'
echo "Sources prêtes dans $DEST"
