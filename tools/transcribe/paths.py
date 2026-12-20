"""Dossier de travail des transcriptions (hors dépôt : les chansons protégées n'y entrent jamais en clair).
Par défaut vault-src/transcribe/ à la racine du dépôt (ignoré par git) ; sinon variable TRANSCRIBE_WORK.
Arborescence : in/<titre>.mp3, out/htdemucs/<titre>/{bass,drums,other,vocals}.wav, warp/<clé>/, recettes/, final/."""
import os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = os.environ.get('TRANSCRIBE_WORK', os.path.join(ROOT, 'vault-src', 'transcribe'))
def P(p):
    """Chemin absolu : les chemins relatifs des recettes partent du dossier de travail."""
    return p if os.path.isabs(p) else os.path.join(WORK, p)
