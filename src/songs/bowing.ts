/**
 * Coups d'archet proposés au violon (quand la partition d'origine n'en donne pas).
 * - « detache » : un coup d'archet par note, tiré (⊓) et poussé (∨) en alternance.
 * - « legato » : en plus, les croches / doubles croches d'un même temps, proches (≤ une quinte, même corde
 *   ou corde voisine), sont liées dans un seul coup d'archet (2 à 4 notes), comme dans les méthodes.
 * Après un silence d'au moins un temps, on reprend l'archet en tiré sur le temps fort (« reprise »).
 */
export type BowingMode = 'none' | 'detache' | 'legato';

export interface BowNote {
  midi: number;
  /** Durée en temps (noire = 1). */
  beats: number;
  /** Début dans la mesure, en temps. */
  pos: number;
  /** Silence juste avant cette note, en temps. */
  restBefore: number;
  string?: number;
}

export interface Bow {
  /** Sens du coup d'archet qui commence sur cette note (absent pour une note liée à la précédente). */
  dir?: 'down' | 'up';
  /** Note jouée dans le même coup d'archet que la précédente (liaison). */
  legato: boolean;
  /** Début / fin d'une liaison (identifiant commun). */
  slurStart?: string;
  slurEnd?: string;
}

export function bowingPlan(notes: BowNote[], mode: BowingMode): Bow[] {
  const out: Bow[] = notes.map(() => ({ legato: false }));
  if (mode === 'none' || !notes.length) return out;
  // Groupes liés.
  const groupOf: number[] = notes.map((_, i) => i);
  if (mode === 'legato') {
    let i = 0;
    while (i < notes.length) {
      const a = notes[i];
      let j = i;
      while (
        j + 1 < notes.length &&
        j + 1 - i < 4 &&
        notes[j + 1].restBefore === 0 &&
        notes[j].beats <= 0.5 &&
        notes[j + 1].beats <= 0.5 &&
        Math.floor(notes[j + 1].pos + 1e-6) === Math.floor(a.pos + 1e-6) &&
        notes[j + 1].midi !== notes[j].midi &&
        Math.abs(notes[j + 1].midi - notes[j].midi) <= 7 &&
        (notes[j].string === undefined || notes[j + 1].string === undefined || Math.abs(notes[j].string! - notes[j + 1].string!) <= 1)
      )
        j++;
      for (let k = i; k <= j; k++) groupOf[k] = i;
      i = j + 1;
    }
  }
  let dir: 'down' | 'up' = 'up';
  let slur = 0;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (groupOf[i] !== i) {
      out[i].legato = true;
      continue;
    }
    // Reprise d'archet : après un vrai silence, on repart en tiré sur un temps fort.
    if (i === 0 || (n.restBefore >= 1 && Math.abs(n.pos - Math.round(n.pos)) < 1e-6)) dir = 'down';
    else dir = dir === 'down' ? 'up' : 'down';
    out[i].dir = dir;
    let last = i;
    while (last + 1 < notes.length && groupOf[last + 1] === i) last++;
    if (last > i) {
      const id = `b${++slur}`;
      out[i].slurStart = id;
      out[last].slurEnd = id;
    }
  }
  return out;
}
