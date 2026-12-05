#!/usr/bin/env bash
# Optimize site videos: encode every master in src/assets/media/masters/
# into the two formats Hero.astro serves:
#   <name>.mp4   H.264 CRF 24, slow preset  — universal fallback
#   <name>.webm  VP9 CRF 28                 — ~40% smaller, modern browsers
# Quality-first: CRFs chosen so the hero stays visually clean over its dark
# scrims; sizes are soft targets (vertical webm ≲ 4.5 MB, landscape ≲ 4 MB) —
# miss them rather than trade visible quality. Sanity-check each output
# against its master (aim SSIM ≥ ~0.96):
#   ffmpeg -i out -i master -lavfi ssim -f null -
# Portrait masters (taller than wide) are capped at 1080 px wide so phones
# never fetch more pixels than they can show; landscape masters pass through
# unscaled. Audio is stripped (hero loops are muted). Faststart moves the moov
# atom to the front so playback starts while the file streams.
#
# Usage: pnpm videos   (then commit the outputs; imports stay unchanged)
set -euo pipefail

SRC_DIR="src/assets/media/masters"
OUT_DIR="src/assets/media"

command -v ffmpeg >/dev/null || { echo "ffmpeg not found"; exit 1; }
command -v ffprobe >/dev/null || { echo "ffprobe not found"; exit 1; }
ls "$SRC_DIR"/*.mp4 >/dev/null 2>&1 || { echo "no masters in $SRC_DIR"; exit 0; }

for master in "$SRC_DIR"/*.mp4; do
  name=$(basename "$master" .mp4)

  # Portrait source: cap width at 1080 (height scales to a matching even
  # value). Already-1080-wide or narrower portraits are left as-is.
  dims=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height \
    -of csv=p=0 "$master")
  w=${dims%,*}
  h=${dims#*,}
  vf=""
  if [ "$h" -gt "$w" ] && [ "$w" -gt 1080 ]; then
    vf="-vf scale=1080:-2"
  fi

  ffmpeg -y -v error -i "$master" -c:v libx264 -crf 24 -preset slow \
    -pix_fmt yuv420p -movflags +faststart -an $vf "$OUT_DIR/$name.mp4" &
  ffmpeg -y -v error -i "$master" -c:v libvpx-vp9 -crf 28 -b:v 0 \
    -row-mt 1 -cpu-used 3 -an $vf "$OUT_DIR/$name.webm" &
  wait

  printf '✓ %-28s mp4 %s · webm %s\n' "$name" \
    "$(du -h "$OUT_DIR/$name.mp4" | cut -f1)" \
    "$(du -h "$OUT_DIR/$name.webm" | cut -f1)"
done
