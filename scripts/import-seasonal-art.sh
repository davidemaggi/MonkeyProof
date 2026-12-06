#!/usr/bin/env bash
# Import raw seasonal artwork from raw/seasonal/ (ids: see src/seasons.ts).
#   logo-<variant>.<ext> -> src/assets/logo/seasons/<variant>.png  (dark bg removed, trimmed)
#   og-<variant>.<ext>   -> public/og/<variant>.png                (1200x630, center crop)
# Background removal flood-fills the dark backdrop from the edges: always eyeball
# the result. Pass --keep-bg to copy logos that already have transparency as-is.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=raw/seasonal
KEEP_BG=false
[[ "${1:-}" == "--keep-bg" ]] && KEEP_BG=true
mkdir -p src/assets/logo/seasons public/og

for variant in spring summer autumn xmas winter birthday; do
  logo=$(ls "$RAW"/logo-"$variant".* 2>/dev/null | head -1 || true)
  if [[ -n "$logo" ]]; then
    out="src/assets/logo/seasons/$variant.png"
    if $KEEP_BG; then
      magick "$logo" -trim +repage -resize '960x>' -strip PNG32:"$out"
    else
      tmp=$(mktemp -d)
      w=$(magick identify -format %w "$logo")
      h=$(magick identify -format %h "$logo")
      magick "$logo" -background "#010515" -flatten "$tmp/flat.png"
      magick "$tmp/flat.png" -fuzz 30% -fill "#ff00ff" \
        -draw "color 0,0 floodfill" -draw "color $((w - 1)),0 floodfill" \
        -draw "color 0,$((h - 1)) floodfill" -draw "color $((w - 1)),$((h - 1)) floodfill" \
        -draw "color $((w / 2)),0 floodfill" -draw "color $((w / 2)),$((h - 1)) floodfill" \
        -draw "color 0,$((h / 2)) floodfill" -draw "color $((w - 1)),$((h / 2)) floodfill" \
        -fuzz 0 -fill black -opaque "#ff00ff" -fill white +opaque black \
        -morphology Erode Disk:1 -blur 0x0.8 "$tmp/mask.png"
      magick "$tmp/flat.png" "$tmp/mask.png" -alpha off -compose CopyOpacity -composite \
        -trim +repage -resize '960x>' -strip PNG32:"$out"
      rm -rf "$tmp"
    fi
    echo "logo  $variant <- $logo"
  fi

  og=$(ls "$RAW"/og-"$variant".* 2>/dev/null | head -1 || true)
  if [[ -n "$og" ]]; then
    magick "$og" -resize 1200x630^ -gravity center -extent 1200x630 -strip \
      "public/og/$variant.png"
    echo "og    $variant <- $og"
  fi
done
