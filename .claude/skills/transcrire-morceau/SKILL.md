---
name: transcrire-morceau
description: Transcrire (ou retranscrire) un morceau de l'utilisateur pour String Coach à partir d'un mp3 — partie guitare calée sur l'audio, instru sans voix à tempo constant, livrée chiffrée dans le coffre. À utiliser dès qu'il envoie un mp3 à préparer, trouve une partition « au hasard » / décalée, ou demande de refaire « Mes morceaux ».
---

# Transcrire un morceau (String Coach)

Procédure complète et détails : `tools/transcribe/README.md`. Suis-la dans l'ordre ; résumé :

1. **Jamais en clair** : travail dans `vault-src/transcribe/` (ignoré par git) ; seuls `public/vault/*` (chiffrés) sont committés. Mot de passe du coffre : le demander à l'utilisateur ou `VAULT_PASSWORD` ; ne jamais l'écrire dans le dépôt.
2. **Reprendre l'existant** : `tools/transcribe/setup.sh`, puis `npm run vault -- get recettes-transcription.tar.gz vault-src/transcribe` et le décompresser (recettes des morceaux déjà faits : riffs, grilles, `pack.json`).
3. **Référence d'abord** : chercher en ligne la tab / grille d'accords / tempo / tonalité / accordage (recouper 2 sources). Ne pas transcrire « à vide ».
4. `demix_warp.sh` (demucs + tempo constant) → contrôler tonalité (transposer si accordage abaissé) et justesse (`estimate_tuning`).
5. `run.py` sur la basse (souvent le plus fiable) pour la structure ; caler la barre de mesure sur le début du riff (`t0`/`ph`) ; vérifier le riff note à note sur un passage clair ; imposer le riff canonique s'il colle (même nombre d'attaques, mêmes silences).
6. Finaliseur par morceau : riff canonique là où il est, sinon grille en arpèges jouables (`arrange.py`) ; musicalement cohérent > fidèle au disque.
7. `build_pack.py recettes/pack.json` → `verify.py` (max à décalage 0 pour chaque morceau) → test Playwright (déverrouillage, tab affichée).
8. Livrer : `rev` +1 (même `id`), remplacer les entrées du coffre + l'archive des recettes, tests, PR, merge, vérifier Vercel. Dire à l'utilisateur ce qui est approximatif.
