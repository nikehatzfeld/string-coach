import { afterEach, describe, expect, it } from 'vitest';
import { chordPitchClasses, easyShapeFor, isSimplified, setEasyChords, shapeFor, standardShapeFor } from '../src/songs/chords';

const TUNING = [40, 45, 50, 55, 59, 64];
const notes = (frets: number[]) => frets.flatMap((f, i) => (f < 0 ? [] : [(TUNING[i] + f) % 12]));
const ALL = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'Ab', 'C#', 'F#'].flatMap((r) => [r, `${r}m`, `${r}7`, `${r}m7`, `${r}maj7`]);

describe('accords faciles', () => {
  afterEach(() => setEasyChords(false));
  it('jamais de barré, au plus 4 doigts, près du sillet, notes de l’accord (7e tolérée)', () => {
    for (const name of ALL) {
      const sh = easyShapeFor(name)!;
      expect(sh, name).toBeTruthy();
      // Au pire un mini-barré sur 3 cordes aiguës au plus.
      if (sh.barre) expect(sh.barre.from - sh.barre.to, name).toBeLessThanOrEqual(2);
      const fretted = sh.frets.filter((f) => f > 0);
      expect(fretted.length, name).toBeLessThanOrEqual(4);
      expect(Math.max(0, ...fretted), name).toBeLessThanOrEqual(5);
      const pcs = chordPitchClasses(name);
      const root = pcs[0];
      const ok = new Set([...pcs, (root + 10) % 12, (root + 11) % 12]);
      for (const n of notes(sh.frets)) expect(ok.has(n), `${name} : note ${n}`).toBe(true);
      expect(notes(sh.frets)).toContain(root);
    }
  });
  it('remplace les barrés courants (Fa, Sib, Sim, Fa#m) et garde les accords ouverts', () => {
    setEasyChords(true);
    for (const c of ['F', 'Bb', 'Bm', 'F#m', 'Gm', 'Cm', 'C#m']) {
      expect(standardShapeFor(c)!.barre, c).toBeTruthy();
      expect(shapeFor(c)!.barre, c).toBeUndefined();
      expect(isSimplified(c)).toBe(true);
    }
    expect(shapeFor('G')).toEqual(standardShapeFor('G'));
    expect(isSimplified('G')).toBe(false);
    setEasyChords(false);
    expect(shapeFor('F')!.barre).toBeTruthy();
  });
});
