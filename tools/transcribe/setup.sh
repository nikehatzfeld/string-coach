#!/usr/bin/env bash
# Installe les outils de transcription (une fois par machine).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${TRANSCRIBE_WORK:-$HERE/../../vault-src/transcribe}"
mkdir -p "$WORK"/{in,out,warp,recettes,final}
command -v rubberband >/dev/null || sudo apt-get install -y rubberband-cli ffmpeg
[ -x "$WORK/venv/bin/python" ] || python3 -m venv "$WORK/venv"
"$WORK/venv/bin/pip" install -q -r "$HERE/requirements.txt"
echo "Prêt : $WORK"
