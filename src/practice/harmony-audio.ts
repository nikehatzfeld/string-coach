import { chordName, chordPitchClasses } from '../songs/chords';
import { chromaFromSpectrum } from './chord-detector';

/**
 * Harmonie lue dans l'audio (instru) : chroma toutes les ~0,25 s, tonalité du morceau,
 * puis un accord par mesure choisi parmi les accords majeurs / mineurs, en préférant ceux de la tonalité.
 * Le but est une grille cohérente et jouable, pas une analyse exacte.
 */
export interface Harmony {
  /** Écart entre deux trames (s). */
  hop: number;
  /** Chroma normalisé (12 valeurs) par trame, temps = i × hop dans l'audio. */
  frames: number[][];
  /** Tonalité : tonique (0 = Do) et mode. */
  key: Key;
}

export interface Key {
  tonic: number;
  minor: boolean;
}

// Profils de Krumhansl-Kessler.
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, x) => s + x, 0) / 12;
  const mb = b.reduce((s, x) => s + x, 0) / 12;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < 12; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** Tonalité la plus probable pour une répartition des 12 notes (durées ou énergie). */
export function detectKey(weights: number[]): Key {
  let best: Key = { tonic: 0, minor: false };
  let bestR = -2;
  for (let t = 0; t < 12; t++) {
    for (const minor of [false, true]) {
      const prof = minor ? MIN : MAJ;
      const rot = weights.map((_, i) => prof[(i - t + 12) % 12]);
      const r = corr(weights, rot);
      if (r > bestR) {
        bestR = r;
        best = { tonic: t, minor };
      }
    }
  }
  return best;
}

/** Notes de la gamme (mineur : naturel + sensible). */
export function scaleOf(k: Key): Set<number> {
  const steps = k.minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11];
  return new Set(steps.map((s) => (k.tonic + s) % 12));
}

/** Accords naturels de la tonalité (I ii iii IV V vi, et V majeur en mineur). */
export function diatonicChords(k: Key): Set<string> {
  const deg = k.minor
    ? [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [7, ''], [8, ''], [10, '']]
    : [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm']];
  return new Set(deg.map(([d, q]) => chordName(((k.tonic + (d as number)) % 12), q as string)));
}

function cosine(a: number[], b: number[]): number {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < 12; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

const CANDIDATES: string[] = [];
for (let r = 0; r < 12; r++) for (const q of ['', 'm']) CANDIDATES.push(chordName(r, q));
const TEMPLATES = new Map(
  CANDIDATES.map((c) => {
    const t = new Array(12).fill(0);
    chordPitchClasses(c).forEach((pc, i) => (t[pc] = i === 0 ? 1 : 0.85));
    return [c, t];
  }),
);

/** Accord le plus probable pour un chroma, avec un bonus pour les accords de la tonalité. */
export function pickChord(chroma: number[], key: Key | null): { chord: string; score: number } {
  const dia = key ? diatonicChords(key) : null;
  let chord = 'C';
  let score = -1;
  for (const [c, t] of TEMPLATES) {
    const s = cosine(chroma, t) + (dia?.has(c) ? 0.06 : 0);
    if (s > score) {
      score = s;
      chord = c;
    }
  }
  return { chord, score };
}

/** Chroma moyen entre deux instants (s). */
export function chromaBetween(h: Harmony, from: number, to: number): number[] {
  const out = new Array(12).fill(0);
  const a = Math.max(0, Math.floor(from / h.hop));
  const b = Math.min(h.frames.length, Math.ceil(to / h.hop));
  for (let i = a; i < b; i++) for (let p = 0; p < 12; p++) out[p] += h.frames[i][p];
  return out;
}

/** FFT radix-2 en place. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** Analyse harmonique d'un signal mono (ex. instru à 11 025 Hz). */
export function analyseHarmony(samples: Float32Array, rate: number, hop = 0.25): Harmony {
  const N = 8192;
  const step = Math.max(1, Math.round(hop * rate));
  const win = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const mags = new Float32Array(N / 2);
  const frames: number[][] = [];
  const total = new Array(12).fill(0);
  for (let start = -N / 2; start + N / 2 < samples.length; start += step) {
    let energy = 0;
    for (let i = 0; i < N; i++) {
      const x = samples[start + i] ?? 0;
      re[i] = x * win[i];
      im[i] = 0;
      energy += x * x;
    }
    if (energy / N < 1e-7) {
      frames.push(new Array(12).fill(0));
      continue;
    }
    fft(re, im);
    for (let i = 0; i < N / 2; i++) mags[i] = Math.hypot(re[i], im[i]);
    const c = chromaFromSpectrum(mags, rate, N, 70, 1500);
    frames.push(c);
    for (let p = 0; p < 12; p++) total[p] += c[p];
  }
  return { hop: step / rate, frames, key: detectKey(total) };
}
