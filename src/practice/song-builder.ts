import type { Song } from '../songs/alphatex';
import { alignLyrics, syllabifyLyrics, syllabifyWord, type TimedSyllable } from './karaoke';
import { wordsToTimedSyllables, type Word } from './lyrics-asr';
import { estimateTempo, notesToSong, type TranscribeResult } from './transcribe';

/** Fichier .lrc (paroles horodatées « [01:23.45] texte ») : reconnu à ses balises de temps. */
export function isLrc(text: string): boolean {
  return /^\s*\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/m.test(text);
}

/** LRC → syllabes horodatées : chaque ligne commence à son instant, ses syllabes se répartissent jusqu'à la suivante. */
export function lrcToTimedSyllables(lrc: string, offset = 0): TimedSyllable[] {
  const lines: { t: number; text: string }[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!tags.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of tags) {
      const frac = m[3] ? Number(m[3]) / 10 ** m[3].length : 0;
      lines.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text });
    }
  }
  lines.sort((a, b) => a.t - b.t);
  const out: TimedSyllable[] = [];
  lines.forEach((l, i) => {
    if (!l.text) return;
    const syl: string[] = [];
    for (const w of l.text.split(/\s+/)) {
      const parts = syllabifyWord(w);
      parts.forEach((p, k) => syl.push(k < parts.length - 1 ? `${p}-` : p));
    }
    // Durée de la ligne : jusqu'à la suivante, plafonnée (fin de couplet suivie d'un long solo).
    const next = lines[i + 1]?.t ?? l.t + syl.length * 0.35;
    const span = Math.min(next - l.t, syl.length * 0.6) * 0.9;
    syl.forEach((s, k) => {
      const t = Math.round((l.t + (k * span) / syl.length - offset) * 100) / 100;
      out.push({ t, s, ...(k === 0 ? { line: true } : {}) });
    });
  });
  return out;
}

export interface BuildOptions {
  title: string;
  bpm?: number;
  ts?: [number, number];
  chords?: boolean;
  /** Paroles fournies (texte simple ou LRC). */
  lyrics?: string;
  /** Mots reconnus par Whisper, et le texte tel que proposé (s'il n'a pas été modifié, on garde l'horodatage exact). */
  words?: Word[];
  recognized?: string;
  audioId?: string;
}

/** Résultat d'analyse → morceau prêt à enregistrer (paroles calées, passages chantés, lien vers l'instru). */
export function buildSong(res: TranscribeResult, o: BuildOptions): Song {
  const song = notesToSong(res.notes, o.title || 'Ma transcription', o.bpm || estimateTempo(res.notes), o.ts ?? [4, 4], o.chords ?? true, o.audioId);
  song.id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  // Chanson chargée : jouable à la voix, au violon, à la flûte et à la guitare.
  song.instruments = ['voice', 'violin', 'recorder', 'guitar'];
  // Temps de la partition = temps de l'audio − instant de la 1re note.
  const offset = song.audio?.offset ?? (res.notes.length ? Math.min(...res.notes.map((n) => n.start)) : 0);
  song.voiceSegments = res.segments.map(([a, b]) => [Math.max(0, a - offset), b - offset] as [number, number]).filter(([, b]) => b > 0);
  const text = (o.lyrics ?? '').trim();
  if (text && isLrc(text)) song.timedLyrics = lrcToTimedSyllables(text, offset);
  else if (text && o.words?.length && text === (o.recognized ?? '').trim()) song.timedLyrics = wordsToTimedSyllables(o.words, offset);
  else if (text) song.timedLyrics = alignLyrics(syllabifyLyrics(text), song.voiceSegments);
  return song;
}

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|m4v|mov)$/i;
const LYR = /\.(txt|lrc)$/i;
const base = (name: string) => name.replace(/\.[^.]+$/, '').trim().toLowerCase();

/** Fichiers choisis en lot → chaque audio avec son fichier de paroles de même nom (.txt / .lrc). */
export function pairFiles<F extends { name: string }>(files: F[]): { audio: F; lyrics?: F }[] {
  const lyr = new Map(files.filter((f) => LYR.test(f.name)).map((f) => [base(f.name), f]));
  return files.filter((f) => AUDIO.test(f.name)).map((audio) => ({ audio, lyrics: lyr.get(base(audio.name)) }));
}
