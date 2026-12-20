import { describe, expect, it } from 'vitest';
import { Hype } from '../src/game/crowd';

describe('ferveur du public', () => {
  it('monte quand on joue juste, retombe quand on rate', () => {
    const h = new Hype();
    for (let i = 0; i < 10; i++) h.hit('perfect');
    const hot = h.value;
    expect(hot).toBeGreaterThan(0.6);
    h.hit('miss');
    expect(h.value).toBeLessThan(hot);
  });
  it('tient plus longtemps après une longue série', () => {
    const a = new Hype();
    const b = new Hype();
    for (let i = 0; i < 4; i++) a.hit('perfect');
    for (let i = 0; i < 30; i++) b.hit('perfect');
    a.value = b.value = 0.8;
    a.tick(5);
    b.tick(5);
    expect(b.value).toBeGreaterThan(a.value);
  });
});
