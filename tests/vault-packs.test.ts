import { describe, expect, it } from 'vitest';
import { isPackFile } from '../src/vault/vault-packs';

const e = (fileName: string) => ({ id: 'x', name: fileName, fileName, size: 1, addedAt: 0 });

describe('coffre : packs de morceaux', () => {
  it('reconnaît les packs et leurs instrus, pas les partitions', () => {
    expect(isPackFile(e('mes-morceaux.pack.json'))).toBe(true);
    expect(isPackFile(e('Seven_Nation_Army.instru.mp3'))).toBe(true);
    expect(isPackFile(e('chanson.gp5'))).toBe(false);
    expect(isPackFile(e('chanson.musicxml'))).toBe(false);
  });
});
