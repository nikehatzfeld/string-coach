import { readPack } from '../state/pack';
import { loadAudio, saveAudio } from '../state/audio-store';
import { deletedUserSongs, saveUserSong, userSongs } from '../state/user-songs';
import type { VaultEntry } from './crypto';

/** Fichiers du coffre qui ne s'ouvrent pas seuls : packs de morceaux et leurs instrus. */
export const isPackFile = (e: VaultEntry) => /\.pack\.json$/i.test(e.fileName) || /\.(mp3|ogg|m4a|wav)$/i.test(e.fileName);

/**
 * Ajoute à « Mes morceaux » les morceaux des packs du coffre (partition + instru),
 * s'ils n'y sont pas déjà. Renvoie le nombre de morceaux ajoutés ou complétés.
 */
export async function syncVaultPacks(entries: VaultEntry[], fetchEntry: (e: VaultEntry) => Promise<Uint8Array<ArrayBuffer>>): Promise<number> {
  const have = new Set(userSongs().map((s) => s.id));
  const deleted = new Set(deletedUserSongs());
  let added = 0;
  for (const p of entries.filter((e) => /\.pack\.json$/i.test(e.fileName))) {
    const pack = readPack(JSON.parse(new TextDecoder().decode(await fetchEntry(p))));
    for (const { song, instru } of pack) {
      if (deleted.has(song.id)) continue;
      const needAudio = !!(song.audio && instru && !(await loadAudio(song.audio.id)));
      if (have.has(song.id) && !needAudio) continue;
      const file = instru ? entries.find((e) => e.fileName === instru) : undefined;
      if (needAudio && file) await saveAudio(song.audio!.id, new Blob([await fetchEntry(file)], { type: 'audio/mpeg' }));
      saveUserSong(file || !song.audio ? song : { ...song, audio: undefined });
      added++;
    }
  }
  return added;
}
