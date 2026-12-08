# Fiche : ajouter une leçon

Les leçons sont du code (libre de droits par construction) : elles vont dans le repo, testées.

## 1. Exercice technique

| Fichier | Contenu |
|---|---|
| `src/songs/exercise-bank.ts` | Gammes, arpèges, intervalles, rythmes… générés par tonalité (`EXERCISE_BANK`) |
| `src/songs/technique-bank.ts` | Exercices progressifs type Ševčík / spider (`TECHNIQUE_BANK`) |

Étapes :
1. Lire le générateur le plus proche de la demande et le réutiliser (fonctions `bars`, `tok`, tables `TARGET`).
2. Chaque exercice est un `Exercise` : `id` unique, `title`, `category` (existante si possible), `level` 1–5, `tempo`, `targetBpm`, `only` (`violin`/`guitar`, absent = tous), `how` (consigne courte), `notation`.
3. Générer les notes par programme (pas de recopie de recueils protégés), en restant dans la tessiture de l'instrument.
4. `npm test` (notamment `tests/exercise-bank.test.ts` : mesures complètes, ids uniques) puis `npm run build`.

## 2. Étape de cours / parcours

| Fichier | Contenu |
|---|---|
| `src/courses/plans.ts` | Parcours 12 semaines par instrument (`COURSES` → `stages` → `items`) |
| `src/courses/harmony-content.ts` + `docs/cours-harmonie.md` | Cours Harmonie & improvisation (texte en Markdown, grilles `PROGRESSIONS`) |
| `src/courses/chords-content.ts` + `docs/cours-accords.md` | Cours d'accords guitare (`CHORD_CHARTS`, `PROGRESSIONS`) |

Étapes pour un `CourseItem` (plans.ts) :
1. Choisir le palier (`weeks`) et le bloc : `warmup`, `technique`, `piece`, `rhythm`, `review`.
2. Renseigner `title`, `how` (consigne en une phrase), et soit `song` (id exact d'un morceau ou d'un exercice existant) + `mode` (`step`, `live`, `game`) + `bpm`, soit `offline: true` (minuteur).
3. Si le morceau n'existe pas encore : l'ajouter d'abord (fiche morceaux, libre de droits uniquement, car le parcours est public).
4. Rester cohérent avec `docs/pedagogie.md` (progression) ; citer la source pédagogique si nouvelle.
5. `npm test` (`tests/courses.test.ts` vérifie que chaque `song` existe) puis `npm run build`.

## 3. Rendre compte

Lister les ids ajoutés, où ils apparaissent dans l'app (Exercices, Cours › semaine N), résultat des tests.
Proposer le commit ; ne committer que sur demande.
