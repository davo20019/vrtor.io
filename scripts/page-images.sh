#!/bin/bash
# Turns screenshots into a subject page's pictures (apps/home/public/assets/pages/<code>/):
#   scripts/page-images.sh giza hero=shot1.jpg king=shot2.jpg gallery=shot3.jpg
# hero gives hero.webp (1920x1200), hero-960.webp and og.jpg (1200x630, for link previews);
# any other name gives <name>.webp (1200x750). Screenshots should be 1920x1200 or larger, without page controls.
# Take the hero at 2400x1200 with the subject in the middle: its right end is cut off, which moves the
# subject to the right, clear of the panel of words.
set -euo pipefail
code=$1; shift
out="$(dirname "$0")/../apps/home/public/assets/pages/$code"
mkdir -p "$out"
fit() { ffmpeg -v error -y -i "$1" -vf "scale=$2:$3:force_original_aspect_ratio=increase:flags=lanczos,crop=$2:$3${5:+:$5}" -frames:v 1 -update 1 -q:v 3 "$4"; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
webp() { fit "$1" "$2" "$3" "$tmp/x.png" "${5:-}"; cwebp -quiet -q 80 "$tmp/x.png" -o "$4"; }
for pair in "$@"; do
  name=${pair%%=*}; src=${pair#*=}
  if [ "$name" = hero ]; then
    webp "$src" 1920 1200 "$out/hero.webp" 0:0
    webp "$src" 960 600 "$out/hero-960.webp" 0:0
    fit "$src" 1200 630 "$out/og.jpg"
  else
    webp "$src" 1200 750 "$out/$name.webp"
  fi
done
ls -la "$out" | awk 'NR>1 {print $5, $9}'
