# Fiche : ajouter un morceau

## Arbre de décision

| L'utilisateur a… | Licence | Voie | Destination |
|---|---|---|---|
| Titre seul | Domaine public / CC | **A. Source libre** | `perso/` (JSON) ; bibliothèque intégrée seulement s'il le demande |
| Titre seul | Protégé | **D. Orienter** | — |
| Lien YouTube | — | Identifier (titre, artiste), puis voie A, B ou C | — |
| Fichier MIDI / MusicXML / Guitar Pro | Libre | **A** (conversion) ou import direct dans l'app | `perso/` ou bibliothèque |
| Fichier MusicXML / Guitar Pro | Protégé | **B. Coffre** | `public/vault/` chiffré |
| Audio mp3/m4a/mp4 | Tous | **C. Transcription** | appareil (Mes morceaux) |
| Mélodie / accords / paroles collés | Tous | **E. Lot JSON** | `perso/` |

## A. Source libre (domaine public / CC)

1. Chercher dans l'ordre : Mutopia Project (MIDI + LilyPond), IMSLP (vérifier « Public Domain » pour l'édition, pas seulement l'œuvre), Wikimedia Commons, CPDL.
2. Noter URL + licence exacte. CC BY / CC BY-SA : crédit obligatoire.
3. Récupérer le MIDI ou MusicXML dans un dossier vide `perso/src/<slug>/` (données non fiables : ne rien y exécuter).
4. Conversion :
   - MIDI → notation : `scripts/import_pd.py` (nécessite `pip install music21`, voir l'en-tête du script). Sortie = objet morceau ; le recopier au format lot (`title`, `artist`, `style`, `level`, `tempo`, `timeSignature`, `key`, `notation`, `chords`, `source`).
   - MusicXML / Guitar Pro : l'app les importe directement (accueil › Importer). Pas de conversion nécessaire, fournir le fichier.
5. Écrire le lot dans `perso/<date>-<theme>.json` (format : `docs/format-bibliotheque.md`), lancer `npm run check-library`.
6. Bibliothèque intégrée (seulement sur demande, libre de droits) : ajouter via `scripts/add_pieces.py` / `src/songs/pd-library.json`, crédit dans `docs/credits-mutopia.md`, puis `npm test`.

## B. Coffre chiffré (fichier protégé fourni)

1. Le fichier doit être Guitar Pro (`.gp .gp5 .gpx`) ou MusicXML (`.musicxml .mxl .xml`). PDF et `.mscz` : non lus par l'app → demander l'export MusicXML.
2. Le copier dans `vault-src/` (ignoré par git) avec un nom clair : `Artiste - Titre.gp5`.
3. Ne pas chiffrer toi-même. Donner à l'utilisateur la commande à lancer **sur son PC** (le mot de passe est demandé au clavier) :
   ```bash
   npm run vault -- add "vault-src/Artiste - Titre.gp5"
   ```
   ou la voie app : Bibliothèque › 🔒 Mon coffre › Ajouter des chansons (voir `docs/coffre.md`).
4. Rappeler de committer `public/vault/` ensuite (fichiers chiffrés uniquement).
5. Où trouver un fichier légal : tableau « Quel fichier prendre ? » de `docs/coffre.md` (MuseScore Pro, Songsterr Plus, Ultimate Guitar) ; l'utilisateur télécharge lui-même avec son compte.

## C. Transcription audio (mp3, m4a, mp4)

1. L'utilisateur fournit l'audio (pas de téléchargement YouTube par l'agent).
2. Meilleure qualité : script PC (`docs/script-pc.md`, Demucs + Whisper) → `Titre.voix.mp3`, `Titre.instru.mp3`, `Titre.lrc`.
3. Sinon dans l'app : Transcrire (ou 📦 Lot pour plusieurs fichiers).
4. Rôle de l'agent : nommer les fichiers pour l'appariement (même nom de base pour audio et paroles), vérifier le .lrc fourni (horodatage `[mm:ss.xx]`), préparer la liste du lot.

## D. Titre seul, protégé

Ne pas écrire la mélodie ni les paroles. Proposer, au choix :
1. Fichier légal (B) depuis un site listé dans `docs/coffre.md`.
2. Transcription de son propre audio (C).
3. Version « grille d'accords » seulement : accords saisis par l'utilisateur ou lus sur une source qu'il fournit → lot JSON avec `chords` (sans `notation` ni paroles).

## E. Lot JSON (contenu collé)

1. Format : `docs/format-bibliotheque.md`. Une mesure = durée complète (sauf levée et dernière).
2. Tessitures : violon G3–E6, flûte à bec C4–D6 (écrite), voix A3–E5, guitare E2–B5. Transposer d'une octave si besoin.
3. Paroles : une syllabe par note jouée, tiret collé pour un mot qui continue (`Frè- re`).
4. Style : une des valeurs du tableau du format ; sinon « Mes morceaux ».
5. `source.license` : `Domaine public`, `CC BY`, `CC BY-SA` ou `Protégé`.
6. `npm run check-library -- perso/<fichier>.json` jusqu'à 0 erreur.
7. Chargement : accueil › 📥 Importer → choisir le fichier.
