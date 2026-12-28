/**
 * Accordage guidé de la guitare : une corde après l'autre, de la 6e (Mi grave, la plus grosse)
 * à la 1re (Mi aigu, la plus fine), avec un conseil concret (tendre / détendre la corde).
 */
export interface GuitarString {
  /** Numéro de corde (6 = Mi grave … 1 = Mi aigu). */
  n: number;
  midi: number;
  name: string;
  note: string;
  where: string;
}

export const GUITAR_STRINGS: GuitarString[] = [
  { n: 6, midi: 40, name: 'Mi grave', note: 'E2', where: 'la plus grosse corde, en haut (la plus proche de ton visage)' },
  { n: 5, midi: 45, name: 'La', note: 'A2', where: '2e en partant du haut' },
  { n: 4, midi: 50, name: 'Ré', note: 'D3', where: '3e en partant du haut' },
  { n: 3, midi: 55, name: 'Sol', note: 'G3', where: '3e en partant du bas' },
  { n: 2, midi: 59, name: 'Si', note: 'B3', where: '2e en partant du bas' },
  { n: 1, midi: 64, name: 'Mi aigu', note: 'E4', where: 'la plus fine, en bas (vers le sol)' },
];

/** Violon : on accorde d'abord le La (référence), puis Ré, Sol et Mi. `n` = numéro de corde (1 = Mi, la plus fine). */
export const VIOLIN_STRINGS: GuitarString[] = [
  { n: 2, midi: 69, name: 'La', note: 'A4', where: '2e en partant de la droite (la corde de référence)' },
  { n: 3, midi: 62, name: 'Ré', note: 'D4', where: '2e en partant de la gauche' },
  { n: 4, midi: 55, name: 'Sol', note: 'G3', where: 'la plus grosse, tout à gauche' },
  { n: 1, midi: 76, name: 'Mi', note: 'E5', where: 'la plus fine, tout à droite' },
];

export type Verdict = 'ok' | 'low' | 'high' | 'far-low' | 'far-high';

/** Écart (en cents) entre la note entendue et la corde visée, octave près (le micro entend souvent l'harmonique). */
export function centsFrom(midiFloat: number, target: number): number {
  let d = midiFloat - target;
  while (d > 6) d -= 12;
  while (d < -6) d += 12;
  return Math.round(d * 100);
}

export function verdictOf(cents: number, tolerance = 5): Verdict {
  if (Math.abs(cents) <= tolerance) return 'ok';
  if (cents < -100) return 'far-low';
  if (cents > 100) return 'far-high';
  return cents < 0 ? 'low' : 'high';
}

export function advice(v: Verdict, s: GuitarString, cents: number, violin = false): string {
  if (violin) {
    switch (v) {
      case 'ok': return `✔ ${s.name} juste !`;
      case 'low': return `↑ Un peu bas (${cents}) : visse le tendeur fin (petite vis du cordier).`;
      case 'high': return `↓ Un peu haut (+${cents}) : dévisse le tendeur fin.`;
      case 'far-low': return `⇈ Trop bas : tourne la cheville vers toi, doucement, puis finis au tendeur fin.`;
      case 'far-high': return `⇊ Trop haut : détends à la cheville, puis remonte doucement.`;
    }
  }
  const semis = Math.round(Math.abs(cents) / 100);
  switch (v) {
    case 'ok':
      return `✔ Corde ${s.n} (${s.name}) juste !`;
    case 'low':
      return `Un peu trop bas (${cents} cents) : TENDS la corde, tout petit quart de tour à la fois. Le son monte.`;
    case 'high':
      return `Un peu trop haut (+${cents} cents) : DÉTENDS légèrement la corde, puis remonte doucement jusqu’à la note.`;
    case 'far-low':
      return `Beaucoup trop bas (≈ ${semis} demi-ton${semis > 1 ? 's' : ''}) : tends la corde franchement, en écoutant le son monter. Vérifie que tu joues bien la corde ${s.n}.`;
    case 'far-high':
      return `Beaucoup trop haut (≈ ${semis} demi-ton${semis > 1 ? 's' : ''}) : détends la corde, sinon elle risque de casser. Vérifie que tu joues bien la corde ${s.n}.`;
  }
}
