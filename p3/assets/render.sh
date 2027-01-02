#!/usr/bin/env bash
# Renders icon.svg into every size the builds use. Needs rsvg-convert and ImageMagick.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
for size in 16 32 180 192 512 1024; do
  rsvg-convert -w "$size" -h "$size" icon.svg -o "icon-$size.png"
done
magick icon-16.png icon-32.png \( icon-192.png -resize 48x48 \) favicon.ico
