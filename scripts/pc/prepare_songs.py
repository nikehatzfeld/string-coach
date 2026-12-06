#!/usr/bin/env python3
"""
Prépare des chansons pour String Coach sur ton PC (gratuit, rien n'est envoyé sur internet).

Pour chaque fichier audio du dossier :
  1. sépare la voix et l'instru avec Demucs (IA de séparation, bien plus propre que le navigateur) ;
  2. reconnaît les paroles horodatées avec Whisper (faster-whisper), sauf si tu fournis
     « Titre.txt » ou « Titre.lrc » à côté du fichier audio.

Résultat, dans le sous-dossier « string-coach » :
  Titre.voix.mp3   Titre.instru.mp3   Titre.lrc (ou .txt)
Dans l'app : ☰ → 🎧 Transcrire → 📦 Plusieurs morceaux → sélectionne tous ces fichiers.

Utilisation :
  python prepare_songs.py "C:\\Musique\\A charger"
  python prepare_songs.py DOSSIER --langue en --modele medium
Relancer la commande reprend là où elle s'était arrêtée (les morceaux déjà prêts sont sautés).
"""
from __future__ import annotations

import argparse
import shutil
import sys
import tempfile
import time
from pathlib import Path

AUDIO = {'.mp3', '.m4a', '.aac', '.wav', '.ogg', '.opus', '.flac', '.webm', '.mp4', '.m4v', '.mov', '.wma'}


def ts(t: float) -> str:
    """Secondes → balise LRC [mm:ss.xx]."""
    t = max(0.0, t)
    m = int(t // 60)
    return f'[{m:02d}:{t - 60 * m:05.2f}]'


def lrc_lines(segments) -> list[str]:
    """Segments Whisper (avec mots horodatés) → lignes LRC, coupées aux pauses et vers trop longs."""
    lines: list[str] = []
    for seg in segments:
        words = list(seg.words or [])
        if not words:
            text = seg.text.strip()
            if any(c.isalnum() for c in text):
                lines.append(f'{ts(seg.start)} {text}')
            continue
        cur: list = []
        for i, w in enumerate(words):
            if cur and (w.start - words[i - 1].end > 0.7 or len(cur) >= 12):
                lines.append(f'{ts(cur[0].start)} ' + ''.join(x.word for x in cur).strip())
                cur = []
            cur.append(w)
        if cur:
            lines.append(f'{ts(cur[0].start)} ' + ''.join(x.word for x in cur).strip())
    # « ... », « ♪ » : passages sans voix.
    return [l for l in lines if any(c.isalnum() for c in l[10:])]


def separate(src: Path, out_voice: Path, out_instru: Path, device: str) -> None:
    from demucs.separate import main as demucs_main

    with tempfile.TemporaryDirectory() as tmp:
        demucs_main(['--two-stems', 'vocals', '-n', 'htdemucs', '--mp3', '--mp3-bitrate', '192', '-d', device, '-o', tmp, str(src)])
        found = list(Path(tmp).rglob('vocals.mp3'))
        if not found:
            raise RuntimeError('Demucs n’a rien produit')
        d = found[0].parent
        shutil.move(str(d / 'vocals.mp3'), out_voice)
        shutil.move(str(d / 'no_vocals.mp3'), out_instru)


_whisper = None


def load16k(path: Path):
    """Audio → mono 16 kHz (numpy) via ffmpeg : évite PyAV, dont les versions récentes cassent faster-whisper."""
    import subprocess

    import numpy as np

    raw = subprocess.run(
        ['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def recognize(voice: Path, out_lrc: Path, lang: str, model: str, device: str) -> int:
    global _whisper
    from faster_whisper import WhisperModel

    if _whisper is None:
        print(f'   Chargement de Whisper « {model} » (téléchargé une seule fois)…')
        _whisper = WhisperModel(model, device=device, compute_type='float16' if device == 'cuda' else 'int8')
    segments, _ = _whisper.transcribe(
        load16k(voice),
        language=None if lang == 'auto' else lang,
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,
    )
    lines = lrc_lines(segments)
    out_lrc.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return len(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description='Prépare des chansons (voix, instru, paroles) pour String Coach.')
    ap.add_argument('dossier', type=Path, help='dossier contenant tes fichiers audio')
    ap.add_argument('--sortie', type=Path, help='dossier de résultat (par défaut : DOSSIER/string-coach)')
    ap.add_argument('--langue', default='fr', choices=['fr', 'en', 'auto'], help='langue des paroles (fr par défaut)')
    ap.add_argument('--modele', default='small', help='modèle Whisper : base, small (défaut), medium, large-v3 (plus précis, plus lent)')
    ap.add_argument('--sans-paroles', action='store_true', help='ne pas reconnaître les paroles')
    a = ap.parse_args()

    src_dir: Path = a.dossier
    if not src_dir.is_dir():
        print(f'Dossier introuvable : {src_dir}')
        return 1
    out = a.sortie or src_dir / 'string-coach'
    out.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in src_dir.iterdir() if p.is_file() and p.suffix.lower() in AUDIO)
    if not files:
        print('Aucun fichier audio dans ce dossier.')
        return 1

    if not shutil.which('ffmpeg'):
        print('ffmpeg est introuvable. Windows : « winget install Gyan.FFmpeg », Mac : « brew install ffmpeg », puis rouvre la fenêtre de commande.')
        return 1
    import torch

    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    print(f'{len(files)} morceau(x) · calcul sur {"la carte graphique" if device == "cuda" else "le processeur"} · résultat dans {out}\n')
    ok, failed = 0, []
    for i, f in enumerate(files, 1):
        name = f.stem
        voice, instru = out / f'{name}.voix.mp3', out / f'{name}.instru.mp3'
        print(f'[{i}/{len(files)}] {f.name}')
        t0 = time.time()
        try:
            if voice.exists() and instru.exists():
                print('   voix / instru : déjà prêtes')
            else:
                print('   Séparation voix / instru (Demucs)…')
                separate(f, voice, instru, device)
            given = next((src_dir / f'{name}{e}' for e in ('.lrc', '.txt') if (src_dir / f'{name}{e}').exists()), None)
            if given:
                shutil.copy2(given, out / given.name)
                print(f'   paroles fournies : {given.name}')
            elif not a.sans_paroles:
                lrc = out / f'{name}.lrc'
                if lrc.exists():
                    print('   paroles : déjà reconnues')
                else:
                    print('   Reconnaissance des paroles (Whisper)…')
                    n = recognize(voice, lrc, a.langue, a.modele, device)
                    print(f'   {n} lignes de paroles')
            ok += 1
            print(f'   ✅ prêt en {time.time() - t0:.0f} s\n')
        except Exception as e:  # un morceau raté n'arrête pas le lot
            failed.append(f.name)
            print(f'   ❌ {e}\n')
    print(f'Terminé : {ok}/{len(files)} prêt(s) dans {out}')
    if failed:
        print('Ratés : ' + ', '.join(failed))
    print('Dans l’app : ☰ → 🎧 Transcrire → 📦 Plusieurs morceaux → sélectionne tous les fichiers du dossier de résultat.')
    return 0 if not failed else 2


if __name__ == '__main__':
    sys.exit(main())
