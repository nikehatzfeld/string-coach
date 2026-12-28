import { describe, expect, it } from 'vitest';
import { songToAlphaTex, type Song } from '../src/songs/alphatex';
import { INSTRUMENTS } from '../src/songs/instruments';
import { placeMelody } from '../src/songs/positions';

const song = (notation: string, key?: string): Song =>
  ({ id: 't', title: 'T', composer: '', style: 'Classique', level: 1, tempo: 90, timeSignature: [4, 4], notation, key }) as Song;

describe('violon : altérations près de la note', () => {
  it('♯ sur chaque Fa♯ de la mesure, ♮ de rappel dans la mesure suivante', () => {
    const tex = songToAlphaTex(song('F#4:4 G4 F#4 E4 | F4:4 G4 A4 B4 | F4:1'), INSTRUMENTS.violin, { backing: false });
    expect(tex.match(/acc #/g)?.length).toBe(2);
    expect(tex.match(/acc n/g)?.length).toBe(1);
  });
  it('une note liée garde son orthographe (Mi♭ lié reste Mi♭)', () => {
    const tex = songToAlphaTex(song('C5:4 Eb5:4 -:4 Eb5:4 | -:4 D5:4 r:2'), INSTRUMENTS.violin, { backing: false });
    expect(tex).not.toContain('acc #');
    expect(tex).toMatch(/-\.\d\{acc b\}/);
  });
  it('avec l’armure de Sol, le Fa naturel a son ♮', () => {
    const tex = songToAlphaTex(song('F4:4 G4 A4 B4', 'G'), INSTRUMENTS.violin, { backing: false, keySignature: true });
    expect(tex).toContain('acc n');
  });
});

describe('violon : pas de changement de corde inutile', () => {
  it('une note isolée sur la corde voisine se joue au 4e doigt', () => {
    // Sol La Sol (Sol4 La4 Sol4) : La au 4e doigt sur la corde de Ré plutôt que La à vide.
    const p = placeMelody([67, 69, 67], INSTRUMENTS.violin);
    expect(p.map((x) => x.string)).toEqual([3, 3, 3]);
    expect(p[1].finger).toBe(4);
  });
  it('une gamme monte en utilisant les cordes à vide', () => {
    const p = placeMelody([62, 64, 66, 67, 69, 71, 73, 74], INSTRUMENTS.violin);
    expect(p[4].finger).toBe(0);
  });
});
