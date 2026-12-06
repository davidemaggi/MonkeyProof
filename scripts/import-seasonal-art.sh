#!/usr/bin/env bash
# Import raw seasonal artwork from raw/seasonal/ (gitignored). Files use Italian
# names (English ids from src/seasons.ts work too):
#   primavera=spring  estate=summer  autunno=autumn  natale=xmas  inverno=winter  compleanno=birthday
#
#   logo-<name>.<ext>         -> src/assets/logo/seasons/<id>.png  (dark bg removed, trimmed)
#   logo-<name>-scritta.<ext> -> raw/seasonal/social/<id>.png      (same, for social profiles; not in the repo)
#   og-<name>.<ext>           -> public/og/<id>.png                (1200x630, center crop)
#
# Background removal flood-fills the dark backdrop from the edges: always eyeball
# the result. Pass --keep-bg for logos that already have transparency.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=raw/seasonal
KEEP_BG=false
[[ "${1:-}" == "--keep-bg" ]] && KEEP_BG=true
mkdir -p src/assets/logo/seasons public/og "$RAW/social"

# First file matching raw/seasonal/<prefix>-<it|en name>.<ext>
find_raw() {
  local prefix=$1 it=$2 en=$3 f
  for f in "$RAW/$prefix-$it".* "$RAW/$prefix-$en".*; do
    if [[ -f "$f" ]]; then
      echo "$f"
      return 0
    fi
  done
  return 0
}

cutout() {
  local src=$1 out=$2
  if $KEEP_BG; then
    magick "$src" -trim +repage -resize "960x>" -strip PNG32:"$out"
    return
  fi
  local tmp w h geo bw bh bx by r cx cy
  tmp=$(mktemp -d)
  w=$(magick identify -format %w "$src")
  h=$(magick identify -format %h "$src")
  magick "$src" -background "#010515" -flatten "$tmp/flat.png"
  # 1. Flood-fill the backdrop from the edges: white = keep, black = backdrop.
  magick "$tmp/flat.png" -fuzz 20% -fill "#ff00ff" \
    -draw "color 0,0 floodfill" -draw "color $((w - 1)),0 floodfill" \
    -draw "color 0,$((h - 1)) floodfill" -draw "color $((w - 1)),$((h - 1)) floodfill" \
    -draw "color $((w / 2)),0 floodfill" -draw "color $((w / 2)),$((h - 1)) floodfill" \
    -draw "color 0,$((h / 2)) floodfill" -draw "color $((w - 1)),$((h / 2)) floodfill" \
    -fuzz 0 -fill white +opaque "#ff00ff" -fill black -opaque "#ff00ff" \
    -morphology Open Disk:2 "$tmp/fill.png"
  # 2. The badges are round and their inside can match the backdrop (night
  #    skies), so also keep a circle fitted to the badge: as wide as the
  #    shape, resting on its bottom edge (hats may stick out at the top).
  geo=$(magick "$tmp/fill.png" -format "%@" info:)
  bw=${geo%%x*}; geo=${geo#*x}; bh=${geo%%+*}; geo=${geo#*+}; bx=${geo%%+*}; by=${geo#*+}
  r=$((bw / 2 - 2)); cx=$((bx + bw / 2)); cy=$((by + bh - bw / 2))
  magick -size "${w}x${h}" xc:black -fill white -draw "circle $cx,$cy $cx,$((cy - r))" "$tmp/circle.png"
  magick "$tmp/fill.png" "$tmp/circle.png" -compose Lighten -composite -blur 0x0.8 "$tmp/mask.png"
  magick "$tmp/flat.png" "$tmp/mask.png" -alpha off -compose CopyOpacity -composite \
    -trim +repage -resize "960x>" -strip PNG32:"$out"
  rm -rf "$tmp"
}

for pair in primavera:spring estate:summer autunno:autumn natale:xmas inverno:winter compleanno:birthday; do
  it=${pair%%:*}
  id=${pair##*:}

  logo=$(find_raw logo "$it" "$id")
  if [[ -n "$logo" ]]; then
    cutout "$logo" "src/assets/logo/seasons/$id.png"
    echo "logo     $id <- $logo"
  fi

  text=$(find_raw logo "$it-scritta" "$it-scritte")
  [[ -z "$text" ]] && text=$(find_raw logo "$id-text" "$id-text")
  if [[ -n "$text" ]]; then
    cutout "$text" "$RAW/social/$id.png"
    echo "scritte  $id <- $text"
  fi

  og=$(find_raw og "$it" "$id")
  if [[ -n "$og" ]]; then
    magick "$og" -resize 1200x630^ -gravity center -extent 1200x630 -strip "public/og/$id.png"
    echo "og       $id <- $og"
  fi
done
