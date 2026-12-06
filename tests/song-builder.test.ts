import { describe, expect, it } from 'vitest';
import { isLrc, lrcToTimedSyllables, pairFiles } from '../src/practice/song-builder';

describe('import en lot et paroles LRC', () => {
  it('associe chaque audio à ses paroles de même nom', () => {
    const f = (name: string) => ({ name });
    const out = pairFiles([f('Titre A.mp3'), f('titre a.lrc'), f('B.m4a'), f('C.txt'), f('cover.jpg')]);
    expect(out.map((x) => [x.audio.name, x.lyrics?.name])).toEqual([
      ['Titre A.mp3', 'titre a.lrc'],
      ['B.m4a', undefined],
    ]);
  });
  it('reconnaît un fichier LRC', () => {
    expect(isLrc('[ar: X]\n[00:12.50] Bonjour')).toBe(true);
    expect(isLrc('Bonjour\nle monde')).toBe(false);
  });
  it('cale chaque ligne LRC à son instant', () => {
    const s = lrcToTimedSyllables('[00:10.00] Allons enfants\n[00:14.5] de la patrie\n[00:20.00]', 2);
    expect(s[0]).toMatchObject({ t: 8, s: 'Al-', line: true });
    expect(s.find((x) => x.s === 'de')).toMatchObject({ t: 12.5, line: true });
    expect(s.every((x, i) => i === 0 || x.t >= s[i - 1].t)).toBe(true);
  });
});

describe('chansons chargées', () => {
  it('jouables à tous les instruments, même enregistrées avant pour la voix seule', async () => {
    const { songFor } = await import('../src/songs/library');
    const old = { id: 'user-123', title: 'X', composer: '', style: 'Mes morceaux', level: 3, tempo: 90, timeSignature: [4, 4], notation: 'C4:1', instruments: ['voice'], audio: { id: 'a', offset: 0 } } as never;
    for (const i of ['voice', 'violin', 'recorder', 'guitar'] as const) expect(songFor(old, i)).toBe(true);
  });
});
