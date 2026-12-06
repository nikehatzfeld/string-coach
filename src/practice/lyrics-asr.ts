import { syllabifyWord, type TimedSyllable } from './karaoke';
import { asrInWorker } from './ml-client';

/**
 * Reconnaissance des paroles dans la voix d'un enregistrement personnel (Whisper, dans le navigateur,
 * via transformers.js). Le modèle (~80 Mo) est téléchargé une seule fois puis gardé en cache par le
 * navigateur ; l'audio ne quitte pas l'appareil.
 */
export interface Word {
  text: string;
  start: number;
  end: number;
}

export type AsrLang = 'fr' | 'en' | 'auto';

/** Calcul dans un worker (ml-worker.ts) : la page reste fluide pendant l'écoute. */
export function recognizeWords(audio16k: Float32Array, lang: AsrLang, onProgress: (p: number, msg: string) => void): Promise<Word[]> {
  return asrInWorker(audio16k, lang, onProgress);
}

/** Début de ligne pour chaque mot : après un silence, une ponctuation finale, ou 12 mots. */
function lineStarts(words: Word[]): boolean[] {
  let len = 0;
  return words.map((w, i) => {
    const prev = words[i - 1];
    const nl = !prev || w.start - prev.end > 0.7 || /[.!?]$/.test(prev.text) || len >= 12;
    len = nl ? 1 : len + 1;
    return nl;
  });
}

/** Mots horodatés → syllabes horodatées (temps de la partition = temps de l'audio − offset). */
export function wordsToTimedSyllables(words: Word[], offset = 0): TimedSyllable[] {
  const starts = lineStarts(words);
  const out: TimedSyllable[] = [];
  words.forEach((w, i) => {
    const core = w.text.replace(/^[^\p{L}\p{N}]+/u, '');
    const syl = /^\p{N}+$/u.test(core) || !core ? [w.text] : syllabifyWord(core);
    const dur = Math.max(0.05, w.end - w.start) / syl.length;
    syl.forEach((s, k) => {
      out.push({ t: Math.round((w.start + k * dur - offset) * 100) / 100, s: k < syl.length - 1 ? `${s}-` : s, ...(starts[i] && k === 0 ? { line: true } : {}) });
    });
  });
  return out;
}

/** Texte des paroles reconnues, une ligne par phrase (pour relecture et correction). */
export function wordsToText(words: Word[]): string {
  const starts = lineStarts(words);
  // « aujourd » + « 'hui » : pas d'espace avant une apostrophe ou un trait d'union.
  return words.map((w, i) => `${i === 0 ? '' : starts[i] ? '\n' : /^['’-]/.test(w.text) ? '' : ' '}${w.text}`).join('');
}
