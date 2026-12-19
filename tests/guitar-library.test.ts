import { describe, expect, it } from 'vitest';
import { LIBRARY, songFor } from '../src/songs/library';
import { GUITAR_STRINGS, advice, centsFrom, verdictOf } from '../src/practice/guitar-tuning';

describe('bibliothèque guitare', () => {
  const g = LIBRARY.filter((s) => songFor(s, 'guitar'));
  it('pas de classique de violon, de cantiques, de films ni d’exercices de violon', () => {
    const banned = new Set(['Classique', 'Chants & cantiques', 'Cinéma & TV', 'Gammes & arpèges', 'Exercices', 'Raps originaux']);
    expect(g.filter((s) => banned.has(s.style)).map((s) => s.id)).toEqual([]);
  });
  it('rock, folk, blues… tous avec des accords ; pièces pour guitare à part', () => {
    for (const s of g) if (s.style !== 'Guitare classique') expect(/@\S/.test(s.notation) || !!s.chords, s.id).toBe(true);
    expect(g.filter((s) => s.style === 'Rock & riffs').length).toBe(15);
    expect(g.filter((s) => s.style === 'Guitare classique').length).toBeGreaterThan(100);
    expect(LIBRARY.filter((s) => s.style === 'Guitare classique').some((s) => songFor(s, 'violin'))).toBe(false);
  });
});

describe('accordage guidé', () => {
  it('de la 6e (Mi grave) à la 1re (Mi aigu)', () => {
    expect(GUITAR_STRINGS.map((s) => s.n)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(GUITAR_STRINGS.map((s) => s.midi)).toEqual([40, 45, 50, 55, 59, 64]);
  });
  it('écart à la corde visée, octave près', () => {
    expect(centsFrom(40.1, 40)).toBe(10);
    expect(centsFrom(52.0, 40)).toBe(0); // harmonique à l'octave
    expect(centsFrom(39.5, 40)).toBe(-50);
  });
  it('verdict et conseil', () => {
    expect(verdictOf(3)).toBe('ok');
    expect(verdictOf(-30)).toBe('low');
    expect(verdictOf(250)).toBe('far-high');
    expect(advice('low', GUITAR_STRINGS[0], -30)).toContain('TENDS');
    expect(advice('high', GUITAR_STRINGS[0], 30)).toContain('DÉTENDS');
  });
});
