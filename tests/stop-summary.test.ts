import { describe, expect, it } from 'vitest';
import { stopSummary } from '../src/academy/stop-summary';
import type { NoteLog } from '../src/academy/metrics';

const notes = (k: number, f: (i: number) => Partial<NoteLog>): NoteLog[] => Array.from({ length: k }, (_, i) => ({ midi: 60, cents: 0, bar: Math.floor(i / 4) + 1, ...f(i) }));

describe('bilan au stop', () => {
  it('rien sur un passage trop court', () => expect(stopSummary(notes(5, () => ({})))).toEqual([]));
  it('félicite un passage propre', () => {
    const s = stopSummary(notes(30, (i) => ({ cents: (i % 5) - 2, deltaMs: (i % 7) - 3 })), { maxCombo: 30 });
    expect(s[0]).toMatch(/Très propre/);
    expect(s.length).toBeLessThanOrEqual(3);
  });
  it('signale une tendance nette (trop haut), pas une dispersion', () => {
    expect(stopSummary(notes(20, () => ({ cents: 20 })), { instrument: 'violin' }).join(' ')).toMatch(/trop haut/);
    expect(stopSummary(notes(20, (i) => ({ cents: i % 2 ? 25 : -25 }))).join(' ')).not.toMatch(/trop/);
  });
  it('ne critique pas quand on ne suivait pas la partition', () => {
    const s = stopSummary(notes(20, (i) => ({ miss: i % 5 !== 0, cents: 30 })));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatch(/Peu de notes reconnues/);
  });
  it('repère un passage raté au milieu d’un jeu correct', () => {
    const s = stopSummary(notes(40, (i) => ({ miss: i >= 16 && i < 22 })));
    expect(s.join(' ')).toMatch(/mesures 5-6/);
  });
});
