/**
 * Vérifie un fichier « string-coach-library » avant de le charger dans l'app (📥 Importer).
 *   npm run check-library -- perso/mon-lot.json [autre.json…]
 * Mêmes contrôles que l'app (src/songs/library-import.ts) : mélodie lisible, mesures complètes,
 * accords connus, paroles calées sur les notes. Code de sortie 1 s'il reste une erreur.
 */
import { readFileSync } from 'node:fs';
import { importLibrary } from '../src/songs/library-import';

const files = process.argv.slice(2);
if (!files.length) {
  console.log('Usage : npm run check-library -- <fichier.json…>');
  process.exit(1);
}

let failed = false;
for (const f of files) {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(f, 'utf8'));
  } catch (e) {
    console.log(`✗ ${f} : JSON illisible (${(e as Error).message})`);
    failed = true;
    continue;
  }
  const r = importLibrary(json);
  console.log(`${r.errors.length ? '✗' : '✓'} ${f} : ${r.songs.length} morceau(x) valide(s), ${r.errors.length} erreur(s), ${r.warnings.length} avertissement(s)`);
  for (const s of r.songs) console.log(`   · ${s.title} — ${s.style}, niveau ${s.level}, ${s.tempo} BPM, ${(s.instruments ?? []).join('/')}`);
  for (const e of r.errors) console.log(`   ERREUR ${e}`);
  for (const w of r.warnings) console.log(`   attention ${w}`);
  if (r.errors.length || !r.songs.length) failed = true;
}
process.exit(failed ? 1 : 0);
