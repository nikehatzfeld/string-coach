import { describe, expect, it } from 'vitest';
import { bowingPlan, type BowNote } from '../src/songs/bowing';

const n = (midi: number, beats: number, pos: number, restBefore = 0, string = 2): BowNote => ({ midi, beats, pos, restBefore, string });

describe('coups d’archet proposés', () => {
  it('détaché : tiré / poussé en alternance', () => {
    const p = bowingPlan([n(69, 1, 0), n(71, 1, 1), n(73, 1, 2)], 'detache');
    expect(p.map((b) => b.dir)).toEqual(['down', 'up', 'down']);
    expect(p.some((b) => b.legato)).toBe(false);
  });
  it('liés : deux croches d’un même temps dans un seul coup d’archet', () => {
    const p = bowingPlan([n(69, 1, 0), n(71, 0.5, 1), n(73, 0.5, 1.5), n(74, 1, 2)], 'legato');
    expect(p.map((b) => b.dir)).toEqual(['down', 'up', undefined, 'down']);
    expect(p[2].legato).toBe(true);
    expect(p[1].slurStart).toBe(p[2].slurEnd);
  });
  it('pas de liaison sur deux notes identiques ni sur un grand saut', () => {
    const p = bowingPlan([n(69, 0.5, 0), n(69, 0.5, 0.5), n(64, 0.5, 1), n(76, 0.5, 1.5)], 'legato');
    expect(p.filter((b) => b.legato)).toHaveLength(0);
  });
  it('reprise en tiré après un silence', () => {
    const p = bowingPlan([n(69, 1, 0), n(71, 1, 0, 3)], 'detache');
    expect(p.map((b) => b.dir)).toEqual(['down', 'down']);
  });
});
