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
  /** Rap / parlé : seul le rythme est jugé au micro. */
  flow?: boolean;
}

/** Résultat d'analyse → morceau prêt à enregistrer (paroles calées, passages chantés, lien vers l'instru). */
export function buildSong(res: TranscribeResult, o: BuildOptions): Song {
  const song = notesToSong(res.notes, o.title || 'Ma transcription', o.bpm || estimateTempo(res.notes), o.ts ?? [4, 4], o.chords ?? true, o.audioId, true, res.harmony);
  song.id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (o.flow) song.flow = true;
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

export interface BulkItem<F> {
  title: string;
  /** Morceau complet, ou pistes séparées (voix / instru, par exemple produites par scripts/pc/prepare_songs.py). */
  mix?: F;
  voice?: F;
  instru?: F;
  lyrics?: F;
}

/**
 * Fichiers choisis en lot → un morceau par titre : « Titre.mp3 » (complet) ou « Titre.voix.mp3 » +
 * « Titre.instru.mp3 » (pistes séparées), avec les paroles « Titre.txt » / « Titre.lrc ».
 * Un morceau sans voix ni morceau complet (instru seule) est ignoré.
 */
export function pairFiles<F extends { name: string }>(files: F[]): BulkItem<F>[] {
  const items = new Map<string, BulkItem<F>>();
  const get = (key: string, title: string) => items.get(key) ?? items.set(key, { title }).get(key)!;
  for (const f of files) {
    const stem = f.name.replace(/\.[^.]+$/, '').trim();
    if (LYR.test(f.name)) {
      get(stem.toLowerCase(), stem).lyrics = f;
      continue;
    }
    if (!AUDIO.test(f.name)) continue;
    const m = /^(.*)\.(voix|vocals|instru|no_vocals)$/i.exec(stem);
    const title = m ? m[1].trim() : stem;
    const it = get(title.toLowerCase(), title);
    if (!m) it.mix = f;
    else if (/^(voix|vocals)$/i.test(m[2])) it.voice = f;
    else it.instru = f;
  }
  return [...items.values()].filter((x) => x.mix || x.voice);
}
