import type { Song } from './alphatex';
import { backingBars } from './alphatex';
import { backingKindFor, backingTracks } from './backing';
import { shapeFor } from './chords';
import { beatsOf, parseNotation, type ParsedBar } from './notation';

/**
 * Guitare : vraies tablatures d'accords.
 * - `chordDefinitions` : diagrammes alphaTab (\chord) des accords d'un morceau, affichés en tête de partition
 *   et au-dessus des temps où l'accord change.
 * - `chordsToAlphaTex` : la grille du morceau en accords grattés (rythme simple selon la mesure), avec le sens
 *   des coups (flèches ↓ ↑, jouées en « brush » comme un vrai grattage), la mélodie en piste d'écoute
 *   et l'accompagnement (basse, batterie).
 */

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** Diagramme alphaTab d'un accord : cases de la 1re corde (Mi aigu) à la 6e. */
/** Son de guitare selon le style : électrique saturée pour le rock, clean pour le blues, nylon pour le classique. */
export function guitarSound(song: Pick<Song, 'style'>): string {
  if (song.style === 'Rock & riffs' || song.style === 'Cordes à vide') return 'overdrivenguitar';
  if (song.style === 'Blues') return 'electricguitarclean';
  if (song.style === 'Guitare classique') return 'acousticguitarnylon';
  return 'acousticguitarsteel';
}

export function chordDefinition(name: string): string | null {
  const sh = shapeFor(name);
  if (!sh) return null;
  const frets = [...sh.frets].reverse(); // shapeFor : 6e → 1re ; alphaTab : 1re → 6e
  const played = frets.filter((f) => f > 0);
  const hi = played.length ? Math.max(...played) : 0;
  const lo = played.length ? Math.min(...played) : 0;
  const props: string[] = [];
  if (hi > 4) props.push(`firstfret ${lo}`);
  if (sh.barre) props.push(`barre ${sh.barre.fret}`);
  return `\\chord ("${esc(name)}" ${frets.map((f) => (f < 0 ? 'x' : String(f))).join(' ')})${props.length ? ` {${props.join(' ')}}` : ''}`;
}

export function chordDefinitions(names: Iterable<string>): string[] {
  return [...new Set(names)].map(chordDefinition).filter((x): x is string => !!x);
}

export function chordsOf(bars: ParsedBar[]): string[] {
  return bars.flat().flatMap((e) => (e.chord ? [e.chord] : []));
}

type Stroke = [start: number, len: number, dir: 'D' | 'U'];

/** Rythme de grattage (en croches) selon la mesure : simple et classique, pour débuter. */
export function strumPattern(ts: [number, number]): Stroke[] {
  const [num, den] = ts;
  if (den === 8 && num % 3 === 0) return Array.from({ length: num }, (_, i): Stroke => [i, 1, i % 3 === 2 ? 'U' : 'D']);
  if (num === 4 && den === 4) return [[0, 2, 'D'], [2, 1, 'D'], [3, 1, 'U'], [4, 2, 'D'], [6, 1, 'D'], [7, 1, 'U']];
  if (num === 3 && den === 4) return [[0, 2, 'D'], [2, 1, 'D'], [3, 1, 'U'], [4, 1, 'D'], [5, 1, 'U']];
  if (num === 2 && den === 4) return [[0, 2, 'D'], [2, 1, 'D'], [3, 1, 'U']];
  const eighthsPerBeat = 8 / den;
  return Array.from({ length: num }, (_, i): Stroke => [i * eighthsPerBeat, eighthsPerBeat, 'D']);
}

const DUR: Record<number, string> = { 1: '8', 2: '4', 3: '4', 4: '2', 6: '2', 8: '1' };

/** Notes d'un coup de grattage : toutes les cordes de l'accord vers le bas, les 4 aiguës vers le haut. */
function strumNotes(name: string, dir: 'D' | 'U'): string | null {
  const sh = shapeFor(name);
  if (!sh) return null;
  const notes = sh.frets
    .map((f, i) => ({ f, string: 6 - i }))
    .filter(({ f, string }) => f >= 0 && (dir === 'D' || string <= 4))
    .map(({ f, string }) => `${f}.${string}`);
  return notes.length ? `(${notes.join(' ')})` : null;
}

/** Tablature d'accords d'un morceau, ou null s'il n'a pas d'accords. */
export function chordsToAlphaTex(song: Song, opts: { backing?: boolean; melody?: boolean } = {}): string | null {
  const bars = parseNotation(song.notation);
  const harm = backingBars(song, bars);
  if (!harm) return null;
  const [num, den] = song.timeSignature;
  const barEighths = Math.round((num * 8) / den);
  // Accord actif à chaque croche de chaque mesure (il se prolonge d'une mesure à l'autre).
  let cur: string | null = null;
  const grid = harm.map((bar) => {
    const at: (string | null)[] = Array(barEighths).fill(null);
    const changes: [number, string][] = [];
    let t = 0;
    for (const ev of bar) {
      if (ev.chord) changes.push([Math.round(t * 2), ev.chord]);
      t += beatsOf(ev);
    }
    for (let i = 0; i < barEighths; i++) {
      for (const [p, c] of changes) if (p === i) cur = c;
      at[i] = cur;
    }
    return at;
  });
  const pattern = strumPattern(song.timeSignature);
  let shown: string | null = null;
  // Sens de chaque coup, écrit en toutes lettres sous la tablature (↓ vers le bas, ↑ vers le haut).
  const arrows: string[] = [];
  const body = grid.map((at) => {
    const toks: string[] = [];
    for (const [start, len, dir] of pattern) {
      // Un changement d'accord au milieu du coup : le coup est coupé au changement.
      let l = len;
      for (let i = start + 1; i < start + len; i++) if (at[i] !== at[start]) { l = i - start; break; }
      const pieces: [number, number][] = [[start, l]];
      if (l < len) pieces.push([start + l, len - l]);
      for (const [s, n] of pieces) {
        const c = at[s];
        const fx: string[] = [];
        if (n === 3 || n === 6) fx.push('d');
        const notes = c ? strumNotes(c, s === start ? dir : 'D') : null;
        if (c && c !== shown) {
          fx.push(`ch "${esc(c)}"`);
          shown = c;
        }
        // Sens du coup écrit en grand sous la tablature (↓ / ↑) plutôt qu'en petits signes.
        if (notes) arrows.push(s === start && dir === 'U' ? '↑' : '↓');
        const f = fx.length ? `{${fx.join(' ')}}` : '';
        toks.push(`${notes ?? 'r'}.${DUR[n] ?? '8'}${f}`);
      }
    }
    return toks.join(' ');
  });

  const header = [
    `\\title "${esc(song.title)}"`,
    `\\artist "${esc(song.composer)}"`,
    `\\tempo ${song.tempo}`,
    `\\ts (${num} ${den})`,
    `\\track "Accords"`,
    `\\staff {tabs}`,
    `\\instrument ${guitarSound(song)}`,
    `\\tuning (E4 B3 G3 D3 A2 E2)`,
    `\\lyrics "${arrows.join(' ')}"`,
    ...chordDefinitions(chordsOf(harm)),
  ].join('\n');
  const out = [`${header}\n${body.join(' |\n')}`];
  if (opts.melody ?? true) out.push(melodyTrack(bars));
  if (opts.backing ?? true) {
    const kind = song.backing || backingKindFor(song.style);
    // Pas de 2e guitare d'accompagnement : on garde basse et batterie (et la nappe pour les styles « cordes »).
    const tracks = backingTracks(harm, song.timeSignature, kind).split(/(?=\\track )/);
    out.push(...tracks.filter((t) => !/^\\track "(Guitare d'accompagnement|Guitare rythmique)"/.test(t)).map((t) => t.trim()));
  }
  return out.join('\n');
}

const NAMES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const TEX_DUR: Record<number, string> = { 1: '1', 2: '2', 4: '4', 8: '8', 16: '16' };

/** Mélodie en piste d'écoute (flûte douce), pour chanter ou se repérer en grattant. */
function melodyTrack(bars: ParsedBar[]): string {
  const body = bars
    .map((bar) =>
      bar
        .map((ev) => {
          const d = TEX_DUR[ev.duration] + (ev.dotted ? '{d}' : '');
          if (ev.kind === 'note') return `${NAMES[(ev.midi as number) % 12]}${Math.floor((ev.midi as number) / 12) - 1}.${d}`;
          return `r.${d}`;
        })
        .join(' '),
    )
    .join(' |\n');
  return `\\track "Mélodie" \\staff {score} \\instrument flute\n${body}`;
}

export interface ChordChange {
  /** Mesure (0 = première). */
  bar: number;
  /** Position dans la mesure, en noires. */
  beat: number;
  name: string;
}

/** Changements d'accord du morceau (accords écrits, ou harmonisation automatique). */
export function chordChanges(song: Song): ChordChange[] {
  const harm = backingBars(song, parseNotation(song.notation));
  if (!harm) return [];
  const out: ChordChange[] = [];
  let last: string | null = null;
  harm.forEach((bar, i) => {
    let t = 0;
    for (const ev of bar) {
      if (ev.chord && ev.chord !== last) {
        out.push({ bar: i, beat: t, name: ev.chord });
        last = ev.chord;
      }
      t += beatsOf(ev);
    }
  });
  return out;
}

/**
 * Notes et accords en même temps : la tablature de la mélodie (piste 0), puis celle des accords,
 * puis l'accompagnement. `melodyTex` est la tablature de la mélodie (songToAlphaTex, sans accompagnement).
 */
export function bothToAlphaTex(song: Song, melodyTex: string): string | null {
  const chords = chordsToAlphaTex(song, { melody: false });
  if (!chords) return null;
  const m = melodyTex.split(/(?=\\track )/);
  const c = chords.split(/(?=\\track )/);
  return [m[0], m[1], ...c.slice(1)].map((x) => x.trim()).join('\n');
}
