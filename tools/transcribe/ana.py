"""Transcription calée sur la grille : temps, mesures, notes au 1/16, riff consolidé par répétition."""
import sys, json, numpy as np, librosa
from collections import Counter
SR = 22050
NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
def nm(m): return f"{NAMES[m%12]}{m//12-1}"

def load(p): return librosa.load(p, sr=SR, mono=True)[0]

def grid(mix, bpm):
    oenv = librosa.onset.onset_strength(y=mix, sr=SR, hop_length=512)
    tempo, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=SR, hop_length=512, start_bpm=bpm, tightness=300, units='time')
    beats = np.asarray(beats)
    # Tempo constant : régression robuste sur les temps détectés.
    idx = np.round((beats - beats[0]) / (60 / bpm)).astype(int)
    for _ in range(3):
        A = np.vstack([idx, np.ones_like(idx)]).T
        (per, t0), *_ = np.linalg.lstsq(A, beats, rcond=None)
        idx = np.round((beats - t0) / per).astype(int)
    # Affinage fin : la grille qui tombe le mieux sur les attaques du morceau entier (une erreur de 0,1 %
    # décale déjà la fin du morceau de plusieurs dixièmes de seconde).
    hop = 128
    env = librosa.onset.onset_strength(y=librosa.effects.percussive(mix), sr=SR, hop_length=hop)
    env = env / (env.max() + 1e-9)
    dur = len(mix) / SR
    best = (-1, per, t0)
    for f in np.arange(0.994, 1.006, 0.0002):
        p = per * f
        nb = int((dur - 1) / p)
        for off in np.arange(-p / 2, p / 2, 0.004):
            tt = t0 + off + p * np.arange(-int((t0 + off) / p), nb)
            tt = tt[(tt > 0) & (tt < dur - 0.1)]
            fr = np.round(tt * SR / hop).astype(int)
            sc = env[fr].sum() + 0.5 * env[np.clip(fr - 1, 0, None)].sum() + 0.5 * env[np.clip(fr + 1, 0, len(env) - 1)].sum()
            sc /= len(fr)
            if sc > best[0]: best = (sc, p, t0 + off)
    _, per, t0 = best
    t0 = t0 - per * int(t0 / per)
    idx = np.round((beats - t0) / per).astype(int)
    res = beats - (t0 + per * idx)
    return per, t0, float(np.median(np.abs(res))), oenv

def notes_from(stem, fmin=38, fmax=900):
    f0, vflag, vprob = librosa.pyin(stem, fmin=fmin, fmax=fmax, sr=SR, frame_length=2048, hop_length=256)
    times = librosa.times_like(f0, sr=SR, hop_length=256)
    ons = librosa.onset.onset_detect(y=stem, sr=SR, hop_length=256, backtrack=True, units='time', delta=0.07)
    rms = librosa.feature.rms(y=stem, frame_length=2048, hop_length=256)[0]
    return f0, vprob, times, ons, rms

def slots(per, t0, f0, vprob, times, ons, rms, nbars, phase, sub=4):
    """Pour chaque 1/16 : ('n', midi) début de note, ('s',) tenue, ('r',) silence."""
    step = per / sub
    start = t0 + phase * per
    out = []
    rthr = np.percentile(rms, 60) * 0.25
    for k in range(nbars * 4 * sub):
        a = start + k * step; b = a + step
        on = np.any((ons >= a - step * 0.45) & (ons < a + step * 0.55))
        sel = (times >= a) & (times < b + step)
        fr = f0[sel]; vp = vprob[sel]
        good = fr[(vp > 0.35) & ~np.isnan(fr)]
        loud = rms[sel].mean() if sel.any() else 0
        if len(good) >= 2 and loud > rthr:
            m = int(round(np.median(librosa.hz_to_midi(good))))
            if on or not out or out[-1][0] == 'r' or (out[-1][0] in 'ns' and cur != m):
                out.append(('n', m)); cur = m
            else:
                out.append(('s',))
        else:
            out.append(('r',))
    return out

def bars_of(sl, per_bar=16): return [sl[i:i+per_bar] for i in range(0, len(sl), per_bar)]

def pc_sig(bar):
    return tuple((x[1] % 12) if x[0] == 'n' else (-1 if x[0] == 's' else -2) for x in bar)

def dist(a, b):
    return sum(1 for x, y in zip(a, b) if x != y) / len(a)

def show(bar):
    return ' '.join(nm(x[1]) if x[0]=='n' else ('.' if x[0]=='s' else '_') for x in bar)

if __name__ == '__main__':
    stem, mix, bpm = sys.argv[1], sys.argv[2], float(sys.argv[3])
    y = load(stem); m = load(mix)
    per, t0, res, _ = grid(m, bpm)
    print(f"bpm={60/per:.2f} t0={t0:.3f} resid={res*1000:.0f}ms")
    f0, vp, times, ons, rms = notes_from(y)
    n = int((len(m)/SR - t0) / (per*4))
    # phase de la mesure : là où les débuts de notes tombent le plus sur le 1er temps
    best = None
    for ph in range(4):
        sl = slots(per, t0, f0, vp, times, ons, rms, min(n-1, 40), ph)
        sc = sum(1 for b in bars_of(sl) if b[0][0]=='n')
        if best is None or sc > best[0]: best = (sc, ph, sl)
    print('phase', best[1])
    for i, b in enumerate(bars_of(best[2])[:int(sys.argv[4]) if len(sys.argv)>4 else 24]):
        print(f"{i+1:3d} {t0+(best[1]+i*4)*per:7.2f}s  {show(b)}")
