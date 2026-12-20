#!/usr/bin/env bash
# Sépare les pistes (demucs) puis recale le morceau à tempo constant.
# Usage : tools/transcribe/demix_warp.sh <clé> "<titre>" <bpm approximatif>   (in/<titre>.mp3 doit exister)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${TRANSCRIBE_WORK:-$HERE/../../vault-src/transcribe}"
PY="${TRANSCRIBE_PY:-$WORK/venv/bin/python}"
key="$1"; title="$2"; bpm="$3"
cd "$WORK"
[ -d "out/htdemucs/$title" ] || "$PY" -m demucs -n htdemucs -o out "in/$title.mp3"
ffmpeg -nostdin -loglevel error -y -i "in/$title.mp3" "in/${key}_mix.wav"
D="out/htdemucs/$title"
"$PY" "$HERE/warp.py" "in/${key}_mix.wav" "warp/$key" "$bpm" "$D/bass.wav" "$D/other.wav" "$D/vocals.wav" "$D/drums.wav" </dev/null
echo "== $key : warp/$key/{mix,bass,other,vocals,drums}.wav + grid.json + map.txt"
