import { describe, expect, it } from 'vitest';
import { analyseHarmony, chromaBetween, detectKey, pickChord } from '../src/practice/harmony-audio';
import { tidyMelody } from '../src/practice/transcribe';

const RATE = 11025;
function tone(midis: number[], sec: number): Float32Array {
  const out = new Float32Array(Math.round(sec * RATE));
  for (const m of midis) {
    const f = 440 * 2 ** ((m - 69) / 12);
    for (let i = 0; i < out.length; i++) out[i] += 0.2 * Math.sin((2 * Math.PI * f * i) / RATE) + 0.05 * Math.sin((4 * Math.PI * f * i) / RATE);
  }
  return out;
}

describe('harmonie lue dans l’audio', () => {
  it('reconnaît les accords d’une grille G – C – D – Em', () => {
    const parts = [tone([43, 55, 59, 62], 2), tone([48, 55, 60, 64], 2), tone([50, 57, 62, 66], 2), tone([40, 55, 59, 64], 2)];
    const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      all.set(p, o);
      o += p.length;
    }
    const h = analyseHarmony(all, RATE);
    const got = [0, 2, 4, 6].map((t) => pickChord(chromaBetween(h, t + 0.5, t + 1.5), h.key).chord);
    expect(got).toEqual(['G', 'C', 'D', 'Em']);
    expect(h.key.tonic === 7 || (h.key.tonic === 4 && h.key.minor)).toBe(true);
  });
  it('détecte la tonalité d’une mélodie', () => {
    const w = new Array(12).fill(0);
    for (const pc of [0, 2, 4, 5, 7, 9, 11, 0, 4, 7, 0]) w[pc] += 1;
    expect(detectKey(w)).toEqual({ tonic: 0, minor: false });
  });
  it('corrige les erreurs d’octave et les petites notes hors gamme', () => {
    const ev = [
      { s: 0, e: 4, midi: 60 },
      { s: 4, e: 8, midi: 76 },
      { s: 8, e: 12, midi: 62 },
      { s: 12, e: 14, midi: 66 },
      { s: 14, e: 18, midi: 67 },
    ];
    const t = tidyMelody(ev, 2, { tonic: 0, minor: false });
    expect(t.map((x) => x.midi)).toEqual([60, 64, 62, 67]);
    expect(t.every((x) => [0, 2, 4, 5, 7, 9, 11].includes(x.midi % 12))).toBe(true);
    expect(Math.max(...t.map((x) => x.midi))).toBeLessThan(70);
  });
});
