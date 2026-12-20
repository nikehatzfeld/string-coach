import { describe, expect, it } from 'vitest';
import { ChordJudge, judgeRatio } from '../src/game/chord-judge';
import { chordChanges, guitarSound } from '../src/songs/guitar-tex';
import { GUITAR_ROCK } from '../src/songs/guitar-rock';

describe('jeu des accords', () => {
  it('note chaque accord à sa fin selon la part du temps reconnue', () => {
    const j = new ChordJudge([
      { tick: 0, end: 960, name: 'G', frames: 0, ok: 0 },
      { tick: 960, end: 1920, name: 'D', frames: 0, ok: 0 },
    ]);
    for (let t = 0; t < 960; t += 60) expect(j.update(t, true)).toEqual([]);
    const ev = j.update(1000, false);
    expect(ev).toHaveLength(1);
    expect(ev[0].judgment).toBe('perfect');
    for (let t = 1000; t < 1920; t += 60) j.update(t, false);
    expect(j.update(2000, null)[0].judgment).toBe('miss');
    expect(judgeRatio(0.15)).toBe('good');
  });
  it('trouve les changements d’accord des morceaux rock', () => {
    for (const s of GUITAR_ROCK) {
      const ch = chordChanges(s);
      expect(ch.length, s.id).toBeGreaterThan(0);
      expect(ch[0].bar).toBe(0);
    }
  });
  it('son de guitare selon le style', () => {
    expect(guitarSound({ style: 'Rock & riffs' })).toBe('overdrivenguitar');
    expect(guitarSound({ style: 'Blues' })).toBe('electricguitarclean');
    expect(guitarSound({ style: 'Noël' })).toBe('acousticguitarsteel');
  });
});
