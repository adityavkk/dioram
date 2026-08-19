#!/usr/bin/env bash
# Record README animations.
#
# The scene engine is deterministic, so a frame is just seekProgress(i/n).
# That makes this a loop over indices rather than a screen recording: rerun it
# and you get byte-identical frames.
#
# Usage: scripts/record.sh [scene] [frames]
# Requires: a dev server on :5178, agent-browser, ffmpeg.

set -euo pipefail

cd "$(dirname "$0")/.."

SESSION="dioram-record"
OUT_DIR="docs/media"
FPS=15
FRAMES="${2:-60}"
BASE="http://localhost:5178/capture.html"

mkdir -p "$OUT_DIR"

record() {
  local name="$1" query="$2" frames="$3"
  local tmp
  tmp="$(mktemp -d)"

  echo "recording $name ($frames frames)"
  agent-browser --session "$SESSION" open "${BASE}?${query}" >/dev/null
  agent-browser --session "$SESSION" wait --fn "window.cap && window.cap.ready" >/dev/null
  # Webfont must be resident before the first frame or frame 1 renders in a
  # fallback face and the GIF flickers on loop.
  agent-browser --session "$SESSION" wait 1200 >/dev/null

  for ((i = 0; i < frames; i++)); do
    local p
    p="$(awk -v i="$i" -v n="$frames" 'BEGIN { printf "%.5f", i / n }')"
    agent-browser --session "$SESSION" eval "window.cap.seek($p); 'ok'" >/dev/null
    agent-browser --session "$SESSION" screenshot ".dio-figure" \
      "$tmp/$(printf '%04d' "$i").png" >/dev/null
  done

  ffmpeg -y -loglevel error -framerate "$FPS" -i "$tmp/%04d.png" \
    -vf "scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" \
    -loop 0 "$OUT_DIR/$name.gif"

  rm -rf "$tmp"
  echo "  -> $OUT_DIR/$name.gif ($(du -h "$OUT_DIR/$name.gif" | cut -f1))"
}

case "${1:-all}" in
  object-walk) record object-walk "scene=object-walk" "$FRAMES" ;;
  quorum-write) record quorum-write "scene=quorum-write&p.failures=3" "$FRAMES" ;;
  group-commit) record group-commit "scene=group-commit" "$FRAMES" ;;
  all)
    record object-walk "scene=object-walk" "$FRAMES"
    record quorum-write "scene=quorum-write&p.failures=3" "$FRAMES"
    record group-commit "scene=group-commit" "$FRAMES"
    ;;
  *) echo "unknown scene: $1" >&2; exit 1 ;;
esac

agent-browser --session "$SESSION" close >/dev/null 2>&1 || true
echo "done"
