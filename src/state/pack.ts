import type { Song } from '../songs/alphatex';

/**
 * Pack prêt à jouer : morceaux déjà transcrits (mélodie, paroles calées, accords)
 * et nom du fichier d'instru qui les accompagne. Importé en une fois, sans nouvelle analyse.
 */
export interface PackEntry {
  song: Song;
  /** Nom du fichier audio (instru) livré avec le pack. */
  instru?: string;
}

export const PACK_FORMAT = 'string-coach-pack';

/** Lit et vérifie un pack ; lève une erreur lisible s'il n'est pas au bon format. */
export function readPack(data: unknown): PackEntry[] {
  const d = data as { format?: string; songs?: unknown };
  if (!d || d.format !== PACK_FORMAT || !Array.isArray(d.songs)) throw new Error('ce fichier n’est pas un pack String Coach');
  const out: PackEntry[] = [];
  for (const e of d.songs as PackEntry[]) {
    const s = e?.song;
    if (!s || typeof s.id !== 'string' || typeof s.title !== 'string' || typeof s.notation !== 'string' || !s.tempo || !Array.isArray(s.timeSignature)) continue;
    out.push({ song: s, instru: typeof e.instru === 'string' ? e.instru : undefined });
  }
  if (!out.length) throw new Error('aucun morceau valide dans le pack');
  return out;
}
