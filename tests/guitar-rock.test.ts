import { describe, expect, it } from 'vitest';
import { GUITAR_ROCK } from '../src/songs/guitar-rock';
import { LIBRARY, songFor } from '../src/songs/library';
import { barBeats, parseNotation } from '../src/songs/notation';
import { shapeFor } from '../src/songs/chords';
import { chordsToAlphaTex, chordDefinition } from '../src/songs/guitar-tex';
import { songToAlphaTex } from '../src/songs/alphatex';
import { INSTRUMENTS } from '../src/songs/instruments';

describe('rock & riffs (guitare)', () => {
  it('mesures complètes, notes jouables, accords connus', () => {
    for (const s of GUITAR_ROCK) {
      const bars = parseNotation(s.notation);
      const len = (s.timeSignature[0] * 4) / s.timeSignature[1];
      bars.forEach((b, i) => expect(barBeats(b), `${s.id} mesure ${i + 1}`).toBeCloseTo(len, 5));
      for (const e of bars.flat()) {
        if (e.kind === 'note') expect(e.midi!, s.id).toBeGreaterThanOrEqual(40);
        if (e.chord) expect(shapeFor(e.chord), `${s.id} ${e.chord}`).not.toBeNull();
      }
    }
  });
  it('dans la bibliothèque, pour la guitare seulement', () => {
    for (const s of GUITAR_ROCK) {
      expect(LIBRARY.some((x) => x.id === s.id)).toBe(true);
      expect(songFor(s, 'guitar')).toBe(true);
      expect(songFor(s, 'violin')).toBe(false);
    }
    expect(new Set(GUITAR_ROCK.map((s) => s.id)).size).toBe(GUITAR_ROCK.length);
  });
  it('tablature d’accords : diagrammes, sens ↓ ↑ écrit dessous, accompagnement rock sans 2e guitare', () => {
    const tex = chordsToAlphaTex(GUITAR_ROCK[1])!;
    expect(tex).toContain('\\chord ("E5"');
    expect(tex).toMatch(/\{(d )?ch "E5"\}/);
    expect(tex).toMatch(/\\lyrics "↓ ↓ ↑ ↓/);
    expect(tex).not.toMatch(/\b(sd|su|bd|bu)\b/);
    expect(tex).toContain('\\track "Mélodie"');
    expect(tex).not.toContain('Guitare rythmique');
    expect(tex).toContain('electricbassfinger');
  });
  it('diagramme : cordes de la 1re à la 6e, barré avec case de départ', () => {
    expect(chordDefinition('Am')).toBe('\\chord ("Am" 0 1 2 2 0 x)');
    expect(chordDefinition('Bm')).toMatch(/^\\chord \("Bm" .*\) \{barre 2\}$/);
  });
  it('tablature des notes : diagrammes et pas de numéros de doigts', () => {
    const tex = songToAlphaTex(GUITAR_ROCK[0], INSTRUMENTS.guitar);
    expect(tex).toContain('\\chord ("E5"');
    expect(tex).not.toContain('{lf');
  });
});

import * as alphaTab from '@coderline/alphatab';
alphaTab.Logger.logLevel = alphaTab.LogLevel.None;
describe('tablature d’accords de toute la bibliothèque guitare', () => {
  const list = LIBRARY.filter((s) => songFor(s, 'guitar') && !s.tex).map((s) => ({ s, tex: chordsToAlphaTex(s) })).filter((x) => x.tex);
  it('beaucoup de morceaux ont leurs accords', () => expect(list.length).toBeGreaterThan(60));
  it('chaque tablature se charge, mesures complètes et alignées', () => {
    for (const { s, tex } of list) {
      const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex!);
      const [num, den] = s.timeSignature;
      const barTicks = (num * 4 * 960) / den;
      const n = score.tracks[0].staves[0].bars.length;
      for (const t of score.tracks) {
        expect(t.staves[0].bars.length, `${s.id} ${t.name}`).toBe(n);
        for (const bar of t.staves[0].bars) expect(bar.voices[0].beats.reduce((a, b) => a + b.playbackDuration, 0), `${s.id} ${t.name}`).toBe(barTicks);
      }
      expect(score.tracks[0].staves[0].chords?.size ?? 0, s.id).toBeGreaterThan(0);
    }
  });
});
