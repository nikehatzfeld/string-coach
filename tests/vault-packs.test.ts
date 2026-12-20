import { describe, expect, it, vi } from 'vitest';
import { isPackFile } from '../src/vault/vault-packs';

const e = (fileName: string) => ({ id: 'x', name: fileName, fileName, size: 1, addedAt: 0 });

describe('coffre : packs de morceaux', () => {
  it('reconnaît les packs et leurs instrus, pas les partitions', () => {
    expect(isPackFile(e('mes-morceaux.pack.json'))).toBe(true);
    expect(isPackFile(e('Seven_Nation_Army.instru.mp3'))).toBe(true);
    expect(isPackFile(e('recettes-transcription.tar.gz'))).toBe(true);
    expect(isPackFile(e('chanson.gp5'))).toBe(false);
    expect(isPackFile(e('chanson.musicxml'))).toBe(false);
  });
});

describe('coffre : mise à jour des morceaux', () => {
  it('remplace une copie plus ancienne (packRev) et garde une copie à jour', async () => {
    vi.resetModules();
    const store = new Map<string, unknown>();
    const songs: Record<string, unknown>[] = [
      { id: 'a', title: 'A', notation: 'old', tempo: 100, timeSignature: [4, 4], audio: { id: 'au-old', offset: 0 } },
      { id: 'b', title: 'B', notation: 'keep', tempo: 100, timeSignature: [4, 4], packRev: 2 },
    ];
    store.set('au-old', 1);
    vi.doMock('../src/state/audio-store', () => ({
      loadAudio: async (id: string) => store.get(id),
      saveAudio: async (id: string, b: unknown) => void store.set(id, b),
      deleteAudio: async (id: string) => void store.delete(id),
    }));
    vi.doMock('../src/state/user-songs', () => ({
      userSongs: () => songs,
      deletedUserSongs: () => [],
      saveUserSong: (s: Record<string, unknown>) => songs.splice(songs.findIndex((x) => x.id === s.id), 1, s),
    }));
    const { syncVaultPacks } = await import('../src/vault/vault-packs');
    const pack = {
      format: 'string-coach-pack',
      songs: [
        { song: { id: 'a', title: 'A', notation: 'new', tempo: 100, timeSignature: [4, 4], packRev: 2, audio: { id: 'au-new', offset: 0 } }, instru: 'a.mp3' },
        { song: { id: 'b', title: 'B', notation: 'new', tempo: 100, timeSignature: [4, 4], packRev: 2 } },
      ],
    };
    const entries = [e('p.pack.json'), e('a.mp3')];
    const n = await syncVaultPacks(entries, async (x) =>
      x.fileName === 'p.pack.json' ? new TextEncoder().encode(JSON.stringify(pack)) : new Uint8Array(1),
    );
    expect(n).toBe(1);
    expect(songs[0].notation).toBe('new');
    expect(songs[1].notation).toBe('keep');
    expect(store.has('au-old')).toBe(false);
    expect(store.has('au-new')).toBe(true);
  });
});
