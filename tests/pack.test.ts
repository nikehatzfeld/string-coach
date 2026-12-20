import { describe, expect, it } from 'vitest';
import { readPack } from '../src/state/pack';

const song = { id: 'user-x', title: 'X', composer: '', style: 'Mes morceaux', level: 2, tempo: 100, timeSignature: [4, 4], notation: 'C4:4 D4 E4 F4', audio: { id: 'a1', offset: 0 } };

describe('pack prêt à jouer', () => {
  it('lit les morceaux et leur instru', () => {
    const e = readPack({ format: 'string-coach-pack', version: 1, songs: [{ song, instru: 'X.instru.mp3' }, { song: { title: 'cassé' } }] });
    expect(e).toHaveLength(1);
    expect(e[0].instru).toBe('X.instru.mp3');
  });
  it('refuse un fichier qui n’est pas un pack', () => {
    expect(() => readPack({ format: 'autre' })).toThrow();
    expect(() => readPack({ format: 'string-coach-pack', songs: [] })).toThrow();
  });
});
