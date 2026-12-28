import type { Judgment } from './scoring';
import { centsToNearestOctave } from '../songs/notation';

export interface GameNote {
  /** Début en ticks MIDI (960 par noire). */
  tick: number;
  duration: number;
  midi: number;
  /** Couloir : 0 = corde la plus grave. */
  lane: number;
  /** Doigt (ou case) affiché dans la note. */
  label: string;
  /** Nom de la note avec ♯ ou ♭. */
  name?: string;
  judged?: Judgment;
  /** Mesure (1 = première). */
  bar?: number;
  /** Note liée à la précédente (même coup d'archet) : pas d'attaque exigée. */
  legato?: boolean;
}

export interface JudgeEvent {
  note: GameNote;
  judgment: Judgment;
  /** Écart en ms (négatif = en avance). */
  deltaMs: number;
  /** Écart de justesse moyen sur les images validées (cents, octave ignorée). */
  cents?: number;
}

export interface JudgeOptions {
  perfectMs: number;
  earlyMs: number;
  lateMs: number;
  toleranceCents: number;
  latencyMs: number;
  /** Nombre d'images consécutives sur la bonne note pour valider. */
  stableFrames: number;
  /** « Parfait » : à l'heure ET juste à ± ce nombre de cents. */
  perfectCents: number;
  /** Écart d'octave maximal accepté (demi-tons) : le micro confond parfois l'octave, pas davantage. */
  maxOctaveSemis: number;
}

export const DEFAULT_JUDGE: JudgeOptions = {
  perfectMs: 50,
  earlyMs: 120,
  lateMs: 170,
  toleranceCents: 35,
  latencyMs: 80,
  stableFrames: 3,
  perfectCents: 15,
  maxOctaveSemis: 12,
};

/**
 * Arbitre du mode jeu : compare la note entendue aux notes attendues autour de la position de lecture.
 * Les ticks sont convertis en ms avec la vitesse courante du lecteur (ticks par ms).
 */
export class GameJudge {
  readonly opts: JudgeOptions;
  private next = 0;
  private candidate: { note: GameNote; frames: number; firstTick: number; cents: number } | null = null;
  private lastHitMidi: number | null = null;
  private needRelease = false;
  private releasePeak = 0;
  /** Détection d'attaque (coup de médiator / d'archet) : plancher du niveau, niveau précédent, tick de la dernière attaque. */
  private floor = 0;
  private prevRms = 0;
  private onsetTick = -Infinity;
  private lastHitTick = -Infinity;

  constructor(
    readonly notes: GameNote[],
    opts: Partial<JudgeOptions> = {},
  ) {
    this.opts = { ...DEFAULT_JUDGE, ...opts };
  }

  get done(): boolean {
    return this.notes.every((n) => n.judged);
  }

  reset(): void {
    for (const n of this.notes) n.judged = undefined;
    this.next = 0;
    this.candidate = null;
    this.lastHitMidi = null;
    this.needRelease = false;
    this.floor = 0;
    this.prevRms = 0;
    this.onsetTick = -Infinity;
    this.lastHitTick = -Infinity;
  }

  /**
   * @param heardMidi hauteur entendue (MIDI flottant) ou null
   * @param tick position de lecture courante
   * @param ticksPerMs vitesse de lecture
   */
  update(heardMidi: number | null, tick: number, ticksPerMs: number, rms?: number): JudgeEvent[] {
    if (this.needRelease && rms !== undefined) {
      this.releasePeak = Math.max(this.releasePeak, rms);
      if (rms < this.releasePeak * 0.55) this.needRelease = false;
    }
    const events: JudgeEvent[] = [];
    const o = this.opts;
    const eff = tick - o.latencyMs * ticksPerMs;
    const late = o.lateMs * ticksPerMs;
    const early = o.earlyMs * ticksPerMs;
    // Attaque : le niveau bondit au-dessus du plancher (une note qui résonne ou un son de fond ne valide rien).
    if (rms !== undefined) {
      this.floor = this.floor === 0 ? rms : rms < this.floor ? rms : this.floor + (rms - this.floor) * 0.01;
      if (rms > Math.max(0.003, this.floor * 2) && rms > this.prevRms * 1.3) this.onsetTick = eff;
      this.prevRms = rms;
    }

    // Notes dépassées : ratées.
    while (this.next < this.notes.length && (this.notes[this.next].judged || this.notes[this.next].tick + late < eff)) {
      const n = this.notes[this.next];
      if (!n.judged) {
        n.judged = 'miss';
        events.push({ note: n, judgment: 'miss', deltaMs: o.lateMs });
      }
      this.next++;
    }

    if (heardMidi === null || (this.lastHitMidi !== null && Math.round(heardMidi) !== this.lastHitMidi)) this.needRelease = false;
    if (heardMidi === null) {
      this.candidate = null;
      return events;
    }

    // Première note non jugée dans la fenêtre et à la bonne hauteur.
    let match: GameNote | null = null;
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.tick - early > eff) break;
      if (n.judged) continue;
      if (Math.abs(heardMidi - n.midi) <= o.maxOctaveSemis + 1 && Math.abs(centsToNearestOctave((heardMidi - n.midi) * 100)) <= o.toleranceCents) {
        // Il faut une attaque récente, postérieure à la note précédente et proche de celle-ci.
        if (rms !== undefined && !n.legato && (this.onsetTick <= this.lastHitTick || this.onsetTick < n.tick - early - 200 * ticksPerMs || eff - this.onsetTick > 300 * ticksPerMs)) continue;
        if (this.needRelease && n.midi === this.lastHitMidi) continue;
        match = n;
        break;
      }
    }
    if (!match) {
      this.candidate = null;
      return events;
    }
    if (!this.candidate || this.candidate.note !== match) this.candidate = { note: match, frames: 0, firstTick: eff, cents: 0 };
    this.candidate.frames++;
    this.candidate.cents += centsToNearestOctave((heardMidi - match.midi) * 100);
    if (this.candidate.frames < o.stableFrames) return events;

    const deltaMs = (this.candidate.firstTick - match.tick) / ticksPerMs;
    const cents = this.candidate.cents / this.candidate.frames;
    const judgment: Judgment = Math.abs(deltaMs) <= o.perfectMs && Math.abs(cents) <= o.perfectCents ? 'perfect' : 'good';
    match.judged = judgment;
    events.push({ note: match, judgment, deltaMs, cents });
    this.lastHitMidi = match.midi;
    this.lastHitTick = eff;
    this.needRelease = true;
    this.releasePeak = 0;
    this.candidate = null;
    return events;
  }
}
