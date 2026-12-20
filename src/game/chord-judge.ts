import type { Judgment } from './scoring';

/** Un accord à jouer : de `tick` à `end` (ticks du lecteur). */
export interface ChordEvent {
  tick: number;
  end: number;
  name: string;
  /** Images d'écoute pendant l'accord, et celles où il a été reconnu. */
  frames: number;
  ok: number;
  judged?: Judgment;
}

/** Note d'un accord selon la part du temps où il a été reconnu. */
export function judgeRatio(r: number): Judgment {
  return r >= 0.3 ? 'perfect' : r >= 0.08 ? 'good' : 'miss';
}

/** Arbitre des accords : écoute pendant toute la durée de chaque accord, note à la fin. */
export class ChordJudge {
  constructor(readonly chords: ChordEvent[]) {}

  current(tick: number): ChordEvent | undefined {
    return this.chords.find((c) => tick >= c.tick && tick < c.end);
  }

  next(tick: number): ChordEvent | undefined {
    return this.chords.find((c) => c.tick > tick);
  }

  reset(): void {
    for (const c of this.chords) {
      c.frames = 0;
      c.ok = 0;
      c.judged = undefined;
    }
  }

  /** @param ok accord reconnu (true), autre chose ou silence (false / null). */
  update(tick: number, ok: boolean | null): { chord: ChordEvent; judgment: Judgment }[] {
    const c = this.current(tick);
    if (c && !c.judged) {
      c.frames++;
      if (ok) c.ok++;
    }
    const out: { chord: ChordEvent; judgment: Judgment }[] = [];
    for (const x of this.chords) {
      if (x.judged || x.end > tick) continue;
      x.judged = judgeRatio(x.ok / Math.max(1, x.frames));
      out.push({ chord: x, judgment: x.judged });
    }
    return out;
  }
}
