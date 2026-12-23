#!/usr/bin/env bash
# Optimize site videos. Two classes of source, both under src/assets/media/:
#
# 1. Hero loops — masters in masters/*.mp4 → <name>.mp4 + <name>.webm, served
#    by Hero.astro full-bleed behind dark scrims:
#      <name>.mp4   H.264 CRF 24, slow preset  — universal fallback
#      <name>.webm  VP9 CRF 28                 — ~40% smaller, modern browsers
#    Quality-first: CRFs chosen so the hero stays visually clean over its dark
#    scrims; sizes are soft targets (vertical webm ≲ 4.5 MB, landscape ≲ 4 MB) —
#    miss them rather than trade visible quality. Sanity-check each output
#    against its master (aim SSIM ≥ ~0.96):
#      ffmpeg -i out -i master -lavfi ssim -f null -
#    Portrait masters (taller than wide) are capped at 1080 px wide so phones
#    never fetch more pixels than they can show; landscape masters pass through
#    unscaled.
#
# 2. Treatment clips — masters in masters/treatments/*.mp4 (gitignored: too
#    large to track, kept on disk like content/) → <name>.mp4 plus a
#    <name>-poster.jpg grabbed from the middle of the clip, served by
#    TreatmentVideos.astro as large chapters (up to ~790 css px wide on
#    desktop, full-bleed on phones):
#      <name>.mp4   H.264 CRF 27, scaled to 960 px wide (~1.2× the largest
#      display size — a 1280 px test encode was +60 % bytes for a marginal
#      gain; revisit if the frames ever get bigger).
#    mp4 only: at 540p VP9 came out both larger and lower-SSIM than x264
#    (CRF 34 → 1.9 MB / 0.971 vs CRF 27 → 1.7 MB / 0.982), so the webm
#    branch would be cargo-culting the hero.
#
# Audio is stripped everywhere: the hero loops are muted by design, and the
# treatment clips carry only a very quiet background track (exported from
# reels, possibly platform-licensed music) that is dropped (TICKETS.md T18).
# Faststart moves the moov atom to the front so playback starts while the file
# streams.
#
# Usage: pnpm videos   (then commit the outputs; imports stay unchanged)
set -euo pipefail

SRC_DIR="src/assets/media/masters"
CLIP_DIR="$SRC_DIR/treatments"
OUT_DIR="src/assets/media"

command -v ffmpeg >/dev/null || { echo "ffmpeg not found"; exit 1; }
command -v ffprobe >/dev/null || { echo "ffprobe not found"; exit 1; }

dims() { ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$1"; }
dur()  { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
report() { printf '✓ %-28s mp4 %s · webm %s\n' "$1" "$(du -h "$OUT_DIR/$1.mp4" | cut -f1)" "$(du -h "$OUT_DIR/$1.webm" | cut -f1)"; }

# --- 1. Hero loops ------------------------------------------------------------
ls "$SRC_DIR"/*.mp4 >/dev/null 2>&1 || { echo "no hero masters in $SRC_DIR"; }

for master in "$SRC_DIR"/*.mp4; do
  [ -e "$master" ] || continue
  name=$(basename "$master" .mp4)

  # Portrait source: cap width at 1080 (height scales to a matching even
  # value). Already-1080-wide or narrower portraits are left as-is.
  d=$(dims "$master"); w=${d%,*}; h=${d#*,}
  vf=""
  if [ "$h" -gt "$w" ] && [ "$w" -gt 1080 ]; then
    vf="-vf scale=1080:-2"
  fi

  ffmpeg -y -v error -i "$master" -c:v libx264 -crf 24 -preset slow \
    -pix_fmt yuv420p -movflags +faststart -an $vf "$OUT_DIR/$name.mp4" &
  ffmpeg -y -v error -i "$master" -c:v libvpx-vp9 -crf 28 -b:v 0 \
    -row-mt 1 -cpu-used 3 -an $vf "$OUT_DIR/$name.webm" &
  wait
  report "$name"
done

# --- 2. Treatment clips -------------------------------------------------------
if ! ls "$CLIP_DIR"/*.mp4 >/dev/null 2>&1; then
  echo "no treatment masters in $CLIP_DIR (gitignored; expected on the owner's disk only)"
else
  for master in "$CLIP_DIR"/*.mp4; do
    name=$(basename "$master" .mp4)

    # Clips play at up to ~790 css px: 960 wide covers that at ~1.2×.
    # Narrower sources are left as-is.
    d=$(dims "$master"); w=${d%,*}
    scale=""
    [ "$w" -gt 960 ] && scale="scale=960:-2"

    # Poster from the middle of the clip (the reels fade in from black, so
    # frame 0 is useless). JPEG q3 at the output width; media.ts re-encodes
    # it to WebP at build time.
    mid=$(awk -v d="$(dur "$master")" 'BEGIN{printf "%.2f", d/2}')
    ffmpeg -y -v error -ss "$mid" -i "$master" -frames:v 1 -update 1 -q:v 3 \
      ${scale:+-vf $scale} "$OUT_DIR/$name-poster.jpg"

    ffmpeg -y -v error -i "$master" -c:v libx264 -crf 27 -preset slow \
      -pix_fmt yuv420p -movflags +faststart -an ${scale:+-vf $scale} "$OUT_DIR/$name.mp4"
    printf '✓ %-28s mp4 %s · poster %s\n' "$name" \
      "$(du -h "$OUT_DIR/$name.mp4" | cut -f1)" \
      "$(du -h "$OUT_DIR/$name-poster.jpg" | cut -f1)"
  done
fi
