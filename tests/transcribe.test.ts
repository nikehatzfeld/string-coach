import { describe, expect, it } from 'vitest';
import { estimateTempo, notesToNotation, smoothMelody, type TNote } from '../src/practice/transcribe';
import { barBeats, parseNotation } from '../src/songs/notation';

// Au clair de la lune à 90 BPM (noires), avec un accompagnement plus grave.
const melody = [60, 60, 60, 62, 64, 62, 60, 64, 62, 62, 60];
const beat = 60 / 90;
const notes: TNote[] = [
  ...melody.map((m, i) => ({ start: 0.5 + i * beat + (i % 3) * 0.01, dur: beat * 0.9, midi: m + 12, amp: 0.8 })),
  ...[0, 4].map((b) => ({ start: 0.5 + b * beat, dur: beat * 4, midi: 48, amp: 0.5 })),
];

describe('transcription', () => {
  it('tempo estimé', () => {
    const t = estimateTempo(notes);
    expect([45, 90, 180].some((x) => Math.abs(t - x) <= 3)).toBe(true);
  });
  it('notation valide, mesures complètes, mélodie retrouvée', () => {
    const n = notesToNotation(notes, 90);
    const bars = parseNotation(n);
    for (const b of bars) expect(barBeats(b)).toBeCloseTo(4);
    const midis = bars.flat().filter((e) => e.kind === 'note').map((e) => e.midi);
    expect(midis.slice(0, 5)).toEqual([72, 72, 72, 74, 76]);
  });
  it('mode simplifié : grille à la croche, vibrato fondu, mesures complètes', () => {
    // Noire Do5, puis un « tremblement » d'un demi-ton en doubles croches, puis Mi5.
    const b = 60 / 90;
    const wobble: TNote[] = [
      { start: 0, dur: b, midi: 72, amp: 0.8 },
      { start: b, dur: b / 4, midi: 73, amp: 0.8 },
      { start: b * 1.25, dur: b / 4, midi: 72, amp: 0.8 },
      { start: b * 1.5, dur: b / 2, midi: 72, amp: 0.8 },
      { start: b * 2, dur: b * 2, midi: 76, amp: 0.8 },
    ];
    const bars = parseNotation(notesToNotation(wobble, 90, [4, 4], false, { simple: true }));
    for (const x of bars) expect(barBeats(x)).toBeCloseTo(4);
    const midis = bars.flat().filter((e) => e.kind === 'note').map((e) => e.midi);
    expect(midis).toEqual([72, 76]);
  });
  it('smoothMelody comble les micro-silences et garde les vrais intervalles', () => {
    const out = smoothMelody([{ s: 0, e: 4, midi: 60 }, { s: 6, e: 10, midi: 64 }, { s: 10, e: 12, midi: 65 }], 2);
    expect(out).toEqual([{ s: 0, e: 6, midi: 60 }, { s: 6, e: 12, midi: 64 }]);
  });
});

import { timedUnderNotes } from '../src/songs/alphatex';
describe('paroles calées sous les notes (voix)', () => {
  it('une étiquette par note, liaisons et notes vides alignées', () => {
    const tl = [
      { t: 0, s: 'Je' },
      { t: 1, s: 'vil-' },
      { t: 1.2, s: 'le' },
      { t: 1.4, s: 'ce' },
      { t: 3, s: 'soir' },
    ];
    expect(timedUnderNotes(tl, ['Do', 'Ré', '_', 'Mi', 'Fa'], [0, 1, 1.5, 2, 3])).toEqual(['Je', 'ville+ce', '_', '+', 'soir']);
  });
});
