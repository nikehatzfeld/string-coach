/**
 * LRC (paroles synchronisées ligne à ligne) -> syllabes datées, au format timedLyrics de l'appli.
 * Usage : npx tsx tools/transcribe/lrc_timed.ts paroles.lrc <décalage en s> sortie.json
 * Le décalage s'ajoute aux temps du LRC (ex. clip dont l'intro est plus longue que l'album).
 * Les temps produits sont des temps audio (pas encore retranchés de l'offset de la partition).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { lrcToTimedSyllables } from '../../src/practice/song-builder';

const [lrcPath, shift, out] = process.argv.slice(2);
const res = lrcToTimedSyllables(readFileSync(lrcPath, 'utf8'), -Number(shift || 0));
writeFileSync(out, JSON.stringify(res));
console.log(`${res.length} syllabes -> ${out}`);
