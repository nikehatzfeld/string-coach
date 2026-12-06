# Préparer des chansons sur ton PC (lot, meilleure qualité)

Le script `scripts/pc/prepare_songs.py` fait les calculs lourds sur ton ordinateur, gratuitement, sans rien envoyer sur internet :

- **Demucs** sépare la voix et l'instru (IA, bien plus propre que le navigateur) ;
- **Whisper** reconnaît les paroles avec leur minutage (fichier `.lrc`).

L'app n'a plus qu'à trouver les notes sur la voix propre, ce qui est rapide.

## Installation (une seule fois, Windows)

1. Installe **Python** et **ffmpeg** : ouvre « Invite de commandes » et tape :
   ```bat
   winget install Python.Python.3.13
   winget install Gyan.FFmpeg
   ```
   Ferme puis rouvre la fenêtre.
2. Télécharge le projet : https://github.com/nikehatzfeld/string-coach/archive/refs/heads/main.zip , dézippe-le, ouvre le dossier `scripts\pc`.
3. Double-clique sur **`installer.bat`** (télécharge environ 1 à 2 Go, plusieurs minutes).

Mac : `brew install python ffmpeg`, puis dans `scripts/pc` : `python3 -m venv venv && venv/bin/pip install demucs faster-whisper soundfile`.

## Utilisation

1. Mets tes fichiers audio dans un dossier (mp3, m4a, wav, flac, mp4…).
   Paroles optionnelles : `Titre.txt` ou `Titre.lrc` à côté de `Titre.mp3`. Sans elles, Whisper les reconnaît.
2. **Glisse ce dossier sur `lancer.bat`**. Chaque morceau est traité l'un après l'autre.
3. Le résultat arrive dans le sous-dossier **`string-coach`** : `Titre.voix.mp3`, `Titre.instru.mp3`, `Titre.lrc`.
4. Dans l'app : ☰ → 🎧 Transcrire → 📦 **Plusieurs morceaux d'un coup** → sélectionne **tous** les fichiers du dossier `string-coach` → **Tout analyser**.

Relancer `lancer.bat` sur le même dossier reprend là où il s'était arrêté.

## Options

En ligne de commande, depuis `scripts\pc` :

```bat
venv\Scripts\python prepare_songs.py "C:\Musique\A charger" --langue en --modele medium
```

| Option | Effet |
| --- | --- |
| `--langue fr` / `en` / `auto` | Langue des paroles (français par défaut) |
| `--modele base` / `small` / `medium` / `large-v3` | Précision de Whisper : `small` par défaut ; `medium` et `large-v3` plus justes, plus lents |
| `--sans-paroles` | Séparation seulement |
| `--sortie DOSSIER` | Autre dossier de résultat |

## Durée

Sur processeur, compter environ 1 à 3 minutes par chanson (selon le PC). Avec une carte graphique NVIDIA, c'est beaucoup plus rapide : installe la version GPU de PyTorch (instructions sur pytorch.org), le script la détecte tout seul.

## Testé

Testé sous Linux (Python 3.13, PyTorch 2.15 CPU, Demucs 4.1, faster-whisper 1.2) sur un morceau de test : séparation, paroles exactes, import en lot dans l'app. Les fichiers `.bat` n'ont pas pu être essayés sous Windows ici.
