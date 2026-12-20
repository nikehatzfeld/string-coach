import { readPack } from '../state/pack';
import { deleteAudio, loadAudio, saveAudio } from '../state/audio-store';
import { deletedUserSongs, saveUserSong, userSongs } from '../state/user-songs';
import type { VaultEntry } from './crypto';

/** Fichiers du coffre qui ne s'ouvrent pas seuls : packs de morceaux, leurs instrus, archives (recettes de transcription). */
export const isPackFile = (e: VaultEntry) =>
  /\.pack\.json$/i.test(e.fileName) || /\.(mp3|ogg|m4a|wav)$/i.test(e.fileName) || /\.(tar\.gz|tgz|zip)$/i.test(e.fileName);

/**
 * Ajoute à « Mes morceaux » les morceaux des packs du coffre (partition + instru),
 * s'ils n'y sont pas déjà, ou remplace ceux d'une révision plus ancienne (`packRev`).
 * Renvoie le nombre de morceaux ajoutés, complétés ou mis à jour.
 */
export async function syncVaultPacks(entries: VaultEntry[], fetchEntry: (e: VaultEntry) => Promise<Uint8Array<ArrayBuffer>>): Promise<number> {
  const have = new Map(userSongs().map((s) => [s.id, s]));
  const deleted = new Set(deletedUserSongs());
  let added = 0;
  for (const p of entries.filter((e) => /\.pack\.json$/i.test(e.fileName))) {
    const pack = readPack(JSON.parse(new TextDecoder().decode(await fetchEntry(p))));
    for (const { song, instru } of pack) {
      if (deleted.has(song.id)) continue;
      const cur = have.get(song.id);
      const outdated = !!cur && (song.packRev ?? 0) > (cur.packRev ?? 0);
      const needAudio = !!(song.audio && instru && !(await loadAudio(song.audio.id)));
      if (cur && !outdated && !needAudio) continue;
      if (outdated && cur?.audio && cur.audio.id !== song.audio?.id) await deleteAudio(cur.audio.id);
      const file = instru ? entries.find((e) => e.fileName === instru) : undefined;
      if (needAudio && file) await saveAudio(song.audio!.id, new Blob([await fetchEntry(file)], { type: 'audio/mpeg' }));
      saveUserSong(file || !song.audio ? song : { ...song, audio: undefined });
      added++;
    }
  }
  return added;
}
