#!/usr/bin/env bash
# Récupère les animations d'origine (CC0) nécessaires pour REFABRIQUER les avatars (media/avatar/).
# Le décor, lui, est entièrement calculé : npm run assets:house suffit.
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
get Mesh2Motion/mesh2motion-app '/LICENSE*' '/static/assets/human/variations/base.glb' \
  '/static/assets/human/animations/idle-subtle.glb' \
  '/static/assets/human/animations/walk-happy.glb' \
  '/static/assets/human/animations/run-female.glb' \
  '/static/assets/human/animations/sitting-idle.glb' \
  '/static/assets/human/animations/sitting-enter.glb' \
  '/static/assets/human/animations/walk-carry.glb' \
  '/static/assets/human/animations/pickup-table.glb' \
  '/static/assets/human/animations/consume.glb' \
  '/static/assets/human/animations/fixing-kneeling.glb'
echo "Sources prêtes dans $DEST"
