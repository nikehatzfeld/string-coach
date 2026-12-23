import { describe, expect, it } from 'vitest';
import { Hype } from '../src/game/crowd';
import { GameJudge } from '../src/game/judge';

describe('ferveur du public', () => {
  it('feux d’artifice seulement après une longue série très juste', () => {
    const h = new Hype();
    for (let i = 0; i < Hype.FIRE_STREAK - 1; i++) h.hit('perfect', 5);
    expect(h.fireworks).toBe(false);
    h.hit('perfect', 5);
    expect(h.value).toBeGreaterThan(0.8);
    expect(h.fireworks).toBe(true);
    // Une note moins juste casse la série très juste.
    h.hit('perfect', 30);
    expect(h.fireworks).toBe(false);
  });

  it('les erreurs et les arrêts font redescendre la jauge', () => {
    const h = new Hype();
    for (let i = 0; i < 20; i++) h.hit('perfect', 0);
    const top = h.value;
    h.wrong();
    expect(h.value).toBeLessThan(top);
    const afterWrong = h.value;
    h.tick(1);
    const calm = afterWrong - h.value;
    for (let i = 0; i < 9; i++) h.tick(1); // 10 s sans jouer
    expect(afterWrong - h.value).toBeGreaterThan(calm * 9);
    expect(h.value).toBeGreaterThan(0.8); // mais tout doucement
    for (let i = 0; i < 6; i++) h.tick(1); // > 15 s : la série s'éteint
    expect(h.combo).toBe(0);
  });
});

describe('arbitre : justesse du « Parfait »', () => {
  it('à l’heure mais 25 cents trop haut : seulement « Bien »', () => {
    const TPM = 1.92;
    const j = new GameJudge([{ tick: 960, duration: 960, midi: 69, lane: 0, label: '0' }], { latencyMs: 0 });
    j.update(69.25, 500 * TPM, TPM);
    j.update(69.25, 516 * TPM, TPM);
    const ev = j.update(69.25, 532 * TPM, TPM);
    expect(ev[0]).toMatchObject({ judgment: 'good' });
    expect(Math.round(ev[0].cents!)).toBe(25);
  });
});
