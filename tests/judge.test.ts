import { describe, expect, it } from 'vitest';
import { GameJudge, type GameNote } from '../src/game/judge';

// 120 bpm : 960 ticks par noire = 500 ms → 1,92 tick/ms
const TPM = 1.92;
const notes = (): GameNote[] => [
  { tick: 960, duration: 960, midi: 69, lane: 2, label: '0' },
  { tick: 1920, duration: 960, midi: 69, lane: 2, label: '0' },
  { tick: 2880, duration: 960, midi: 71, lane: 2, label: '2' },
];
const at = (ms: number) => ms * TPM;

describe('arbitre du mode jeu', () => {
  it('parfait à l’heure, compensation de latence', () => {
    const j = new GameJudge(notes(), { latencyMs: 0 });
    expect(j.update(69, at(500), TPM)).toEqual([]); // 1re et 2e images : stabilisation
    expect(j.update(69, at(516), TPM)).toEqual([]);
    const ev = j.update(69, at(532), TPM);
    expect(ev[0].judgment).toBe('perfect');
  });

  it('rejouer la même note exige un relâchement', () => {
    const j = new GameJudge(notes(), { latencyMs: 0 });
    j.update(69, at(500), TPM);
    j.update(69, at(516), TPM);
    j.update(69, at(532), TPM);
    // Note tenue jusqu'à la 2e : pas validée sans relâcher.
    expect(j.update(69, at(1000), TPM)).toEqual([]);
    expect(j.update(69, at(1016), TPM)).toEqual([]);
    j.update(null, at(1030), TPM);
    j.update(69, at(1040), TPM);
    j.update(69, at(1056), TPM);
    expect(j.update(69, at(1072), TPM)[0].judgment).toBe('perfect');
  });

  it('bien en retard, ratée si absente, fausse note ignorée', () => {
    const j = new GameJudge(notes(), { latencyMs: 0 });
    j.update(70, at(500), TPM); // fausse note (La#)
    j.update(70, at(516), TPM);
    j.update(69, at(620), TPM);
    j.update(69, at(636), TPM);
    expect(j.update(69, at(652), TPM)[0]).toMatchObject({ judgment: 'good' });
    // La 2e note n'est jamais jouée : ratée après la fenêtre.
    const ev = j.update(null, at(1000 + 300), TPM);
    expect(ev.map((e) => e.judgment)).toEqual(['miss']);
    j.update(null, at(5000), TPM);
    expect(j.done).toBe(true);
  });

  it('plus précis : trop tôt, trop tard ou faux de 45 cents ne compte pas', () => {
    const j = new GameJudge(notes(), { latencyMs: 0 });
    for (const ms of [300, 316, 332]) expect(j.update(69, at(ms), TPM)).toEqual([]); // 200 ms trop tôt
    for (const ms of [500, 516, 532]) expect(j.update(69.45, at(ms), TPM)).toEqual([]); // 45 cents trop haut
    const late = new GameJudge(notes(), { latencyMs: 0 });
    const ev = [720, 736, 752].flatMap((ms) => late.update(69, at(ms), TPM)); // 220 ms en retard
    expect(ev.map((e) => e.judgment)).toEqual(['miss']);
  });

  it('attaque exigée : un son qui traîne ou une autre octave lointaine ne valide rien', () => {
    // Son continu au même niveau (fond musical, note qui résonne) : pas d'attaque, pas de validation.
    const j = new GameJudge(notes(), { latencyMs: 0 });
    const flat = [400, 450, 500, 516, 532, 548].flatMap((ms) => j.update(69, at(ms), TPM, 0.05));
    expect(flat).toEqual([]);
    // Coup de médiator juste avant la note : validé.
    const k = new GameJudge(notes(), { latencyMs: 0 });
    k.update(null, at(450), TPM, 0.005);
    const hit = [490, 506, 522].flatMap((ms) => k.update(69, at(ms), TPM, 0.08));
    expect(hit.map((e) => e.judgment)).toEqual(['perfect']);
    // Deux octaves trop bas : refusé.
    const l = new GameJudge(notes(), { latencyMs: 0 });
    l.update(null, at(450), TPM, 0.005);
    expect([490, 506, 522].flatMap((ms) => l.update(45, at(ms), TPM, 0.08))).toEqual([]);
  });
  it('note liée (même coup d’archet) : validée sans nouvelle attaque', () => {
    const ns = notes().map((n) => ({ ...n, legato: true }));
    const j = new GameJudge(ns, { latencyMs: 0 });
    const ev = [400, 450, 500, 516, 532, 548].flatMap((ms) => j.update(69, at(ms), TPM, 0.05));
    expect(ev).toHaveLength(1);
    expect(ev[0].judgment).not.toBe('miss');
  });
});
