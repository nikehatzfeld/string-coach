# Transcrire un morceau pour String Coach

Cette chaîne part d'un mp3 et produit une partie guitare calée sur l'audio. Le résultat est une instru (tempo constant, accordage juste, sans la voix) et une partition, livrées dans le coffre chiffré.

**Règle d'or** : les chansons protégées ne passent jamais en clair dans le dépôt. Le travail se fait dans `vault-src/transcribe/`, qui est ignoré par git. Seuls les fichiers chiffrés de `public/vault/` sont publiés.

**Règle musicale** : le but est d'apprendre l'instrument, pas de copier le disque à 100 %. On part du riff de référence (tabs en ligne, recoupées entre elles), on le vérifie sur l'audio, puis on complète par la logique de l'instrument (grille d'accords, arpèges jouables en 1re position).

## 0. Installation (une fois par machine)

```bash
tools/transcribe/setup.sh
```

Ce script crée `vault-src/transcribe/{in,out,warp,recettes,final}` et un venv Python. Il installe librosa, demucs et torch, plus rubberband et ffmpeg via apt.

Pour reprendre le travail déjà fait, récupère les recettes chiffrées :

```bash
npm run vault -- get recettes-transcription.tar.gz vault-src/transcribe
```

```bash
tar xzf vault-src/transcribe/recettes-transcription.tar.gz -C vault-src/transcribe
```

## 1. Séparer les pistes et recaler le tempo

Dépose le mp3 dans `vault-src/transcribe/in/<Titre>.mp3`, puis lance :

```bash
tools/transcribe/demix_warp.sh <clé> "<Titre>" <bpm approximatif>
```

- **demucs** sépare la basse, la batterie, les autres instruments (« other ») et la voix.
- **warp.py** suit les temps, puis recale tout le morceau sur un tempo parfaitement régulier, sans changer la hauteur. Il écrit `warp/<clé>/grid.json` et `map.txt` (temps d'origine vers temps recalé). Indispensable pour les groupes qui jouent sans métronome : les White Stripes dérivent d'environ 650 ms.
- **Contrôles** : `tempo_drift.py <mix> <bpm>` montre la dérive par tranche de 30 s, et `tempo_scan.py` fait un balayage fin du tempo.

## 2. Vérifier la tonalité et l'accordage

- Lis la tonalité dans le chroma du stem `other`. Si le morceau est joué un demi-ton ou un ton plus bas, transpose l'audio recalé pour jouer en accordage standard : `rubberband -3 -p 1` (ou `-p 2`). Exemples : Sunday Bloody Sunday +1, Come As You Are +2.
- Mesure l'écart d'accordage avec `librosa.estimate_tuning`. `build_pack.py` corrige tout écart d'au moins 0,1 demi-ton (champ `tuning`).

## 3. Transcrire

```bash
python tools/transcribe/run.py recettes/<clé>.json recettes/<clé>.out.json
```

Champs de la config (chemins relatifs au dossier de travail) :

| Champ | Rôle |
|---|---|
| `mix`, `grid`, `stems` | audio recalé, grille, stem(s) analysé(s) (la basse est souvent le plus fiable) |
| `unit` | longueur d'une unité de riff, en mesures |
| `lo` / `hi` | tessiture permise (midi) |
| `legato` | durée de chaque note jusqu'à l'attaque suivante |
| `t0`, `ph` | forcent le départ de la grille, pour poser la barre de mesure sur le début du riff |
| `riffs` | riff de référence `[[double croche, midi, durée], …]`, que le programme cale tout seul à la double croche près ; `riff_thr` règle le seuil |
| `arp` | riff en arpèges : la fondamentale vient de l'audio, la forme vient de la tab |

`diag.py` montre, unité par unité, où tombe le riff : cela révèle un temps perdu. `refine.py` corrige ensuite la grille en prenant les débuts de riff comme ancres.

Pièges déjà rencontrés :

- **La basse anticipe les accords** (Castle On The Hill) : décale la grille de 2 temps (`ph`).
- **Le riff commence hors du temps 1** (Come As You Are, Where Is My Mind) : utilise `t0` et `ph`.
- **pyin rate les guitares saturées ou avec effet chorus** : vérifie les attaques et les silences note à note sur un passage clair (une intro). Si le rythme correspond à la tab de référence, impose le riff canonique.
- **Pas de basse** (orchestre) : compare le chroma à chaque mesure du thème, avec une programmation dynamique qui fait avancer le thème mesure par mesure (voir `imp_final.py` dans les recettes).

## 4. Arranger (finaliseur par morceau)

Chaque morceau a son petit script `recettes/<clé>_final.py`, qui écrit `<clé>.final.json`. Il repère les sections avec `roots.py` (fondamentale par demi-mesure), puis :

- met le riff canonique partout où l'audio montre le riff ;
- dans les autres sections, joue la grille en arpèges de croches avec `arrange.arpeggio_bars` (formes ouvertes `SHAPES`) ;
- quand la basse se tait, prend les accords dans le chroma (`chroma_ch.bar_chords`).

## 4 bis. Paroles et version voix

- **Paroles synchronisées** : prends un LRC (lrclib.net). Trouve le décalage entre l'album et ton mp3 en corrélant les débuts de ligne avec l'activité du stem voix recalé. Génère ensuite les syllabes datées :
  ```bash
  npx tsx tools/transcribe/lrc_timed.ts recettes/x.lrc <décalage s> recettes/x.timed.json
  ```
  Dans `pack.json`, ajoute `"timed": "recettes/x.timed.json"`. Les temps sont donnés en temps audio recalé ; `build_pack.py` les convertit en temps de partition (audio − offset), qui est le format attendu par l'appli.
- **Version voix** : une seconde entrée dans `pack.json`, avec la même instru et le même `audio_id`, `instruments: ["voice"]`, et `flow: true` si le chant est parlé. La mélodie se relève avec `run.py` sur le stem `vocals`, puis se nettoie dans la gamme (voir `ujefv_final.py` dans les recettes).

## 5. Assembler, vérifier, livrer

```bash
python tools/transcribe/build_pack.py recettes/pack.json
```

Ce script refait les instrus de `final/` : mélange sans la voix, tempo arrondi à l'entier, accordage corrigé, mp3 160 kbit/s. Il écrit aussi le pack, avec les paroles recalées par `map.txt`. Ajoute `none` en fin de commande pour ne pas refaire les instrus.

```bash
python tools/transcribe/verify.py final/mes-morceaux.pack.json
```

`verify.py` mesure la part des notes qui tombent sur une attaque de l'instru. Le score doit être maximal sans décalage : une égalité à ±2 doubles croches est normale pour des croches continues.

Pour livrer, garde l'`id` du morceau et augmente `rev` dans `pack.json`. Ensuite, retire les anciennes entrées du coffre et ajoute les nouvelles :

```bash
npm run vault -- list
```

```bash
npm run vault -- remove <id>
```

```bash
npm run vault -- add vault-src/transcribe/final/*.instru.mp3 vault-src/transcribe/final/mes-morceaux.pack.json
```

Remets aussi à jour l'archive des recettes :

```bash
tar czf recettes-transcription.tar.gz -C vault-src/transcribe recettes warp/*/grid.json warp/*/map.txt
```

Puis retire l'ancienne archive du coffre et ajoute la nouvelle avec `remove` et `add`. Enfin, committe `public/vault/`. Au déverrouillage, l'appli remplace les copies d'une révision plus ancienne.

## Mélodie chantée → partie guitare note à note

Pour que « 🎼 Mélodie » soit la mélodie chantée (et non une basse ou des arpèges) :

1. `python tools/transcribe/crepe_voice.py <clé>` : hauteur de la voix isolée (`warp/<clé>/vocals.wav`) → `warp/<clé>/f0.npz`.
2. `python tools/transcribe/mel.py '<config json>'` : notes en croches calées sur la grille, gamme imposée (`"key": [tonique, "maj"|"min"]`, d'après les accords), lignes de paroles identiques unifiées (`"timed"`), fragments isolés retirés, `"start_bar"` pour ignorer une intro instrumentale. Affiche la justesse (part du chant couverte par la bonne note) : viser ≥ 69 %.
3. Vérifier contre une tablature de la ligne vocale si elle existe (`ugref.py tab.txt <transposition>` donne les hauteurs ; option `"refs"` pour corriger les hauteurs, à n'utiliser que si la justesse ne baisse pas).
4. Voix parlée ou rappée (justesse < 65 %) : ne pas livrer de mélodie, garder le riff.

Les paroles horodatées ne sont fiables qu'au début de chaque ligne (les syllabes sont réparties) : ne pas s'en servir comme attaques.

## Fichiers

| Fichier | Rôle |
|---|---|
| `paths.py` | dossier de travail (`TRANSCRIBE_WORK`), chemins relatifs |
| `ana.py`, `build.py` | analyse (pyin, attaques), grille au 1/16, gabarits, accords, écriture de la notation |
| `run.py` | transcription pilotée par une config |
| `warp.py`, `refine.py`, `diag.py` | tempo constant, ancrage sur les riffs, diagnostic |
| `tokfix.py`, `roots.py`, `chroma_ch.py`, `arrange.py` | lecture de la notation, fondamentales, accords par chroma, arpèges |
| `build_pack.py`, `verify.py` | pack final et contrôle du calage |
