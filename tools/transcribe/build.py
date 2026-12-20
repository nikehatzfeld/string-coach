"""Partition guitare calée sur l'enregistrement.
1) grille de tempo constante (régression des temps) 2) notes au 1/16 depuis la piste isolée (pyin + attaques)
3) riffs : on regroupe les mesures qui se répètent et on vote, note par note, la version commune
4) accords par demi-mesure depuis le mix 5) écriture au format String Coach + mesure de la qualité."""
import sys, json, numpy as np, librosa
from ana import load, grid, notes_from, SR, nm
SUB = 4  # doubles croches par temps

def onsets_grid(per, t0, phase, f0, vprob, times, ons, rms, nslots):
    """Liste d'attaques quantifiées (slot, midi, force) + masque de son par slot."""
    step = per / SUB; start = t0 + phase * per
    rthr = np.percentile(rms, 70) * 0.2
    ev = []
    sound = np.zeros(nslots, bool)
    for k in range(nslots):
        a = start + k * step
        sel = (times >= a) & (times < a + step)
        if sel.any() and rms[sel].mean() > rthr and np.nanmean(np.where(vprob[sel] > 0.3, 1, 0)) > 0.3: sound[k] = True
    for o in ons:
        k = int(round((o - start) / step))
        if k < 0 or k >= nslots: continue
        sel = (times >= o + 0.03) & (times < o + min(0.25, step * 3))
        fr = f0[sel][(vprob[sel] > 0.3) & ~np.isnan(f0[sel])]
        if len(fr) < 2: continue
        m = int(round(np.median(librosa.hz_to_midi(fr))))
        ev.append((k, m))
    # une seule attaque par slot
    d = {}
    for k, m in ev: d.setdefault(k, m)
    return sorted(d.items()), sound

def unit_seq(ev, u0, ulen):
    return [(k - u0, m) for k, m in ev if u0 <= k < u0 + ulen]

def seq_dist(a, b, ulen):
    """Distance entre deux unités : attaques appariées à ±1 slot, même classe de hauteur."""
    if not a and not b: return 0.0
    if not a or not b: return 1.0
    used = set(); match = 0
    for k, m in a:
        for j, (k2, m2) in enumerate(b):
            if j in used: continue
            if abs(k - k2) <= 1 and (m - m2) % 12 == 0:
                used.add(j); match += 1; break
    return 1 - 2 * match / (len(a) + len(b))

def template(members, ulen):
    """Vote : pour chaque slot, la classe de hauteur la plus fréquente si assez de mesures la jouent."""
    votes = {}
    for seq in members:
        for k, m in seq:
            for kk, w in ((k, 1.0), (k - 1, 0.35), (k + 1, 0.35)):
                if 0 <= kk < ulen: votes.setdefault(kk, {}).setdefault(m % 12, []).append((w, m))
    out = []
    n = len(members)
    for k in range(ulen):
        if k not in votes: continue
        best = max(votes[k].items(), key=lambda kv: sum(w for w, _ in kv[1]))
        score = sum(w for w, _ in best[1]) / n
        if score >= 0.45:
            ms = [m for w, m in best[1] if w == 1.0] or [m for _, m in best[1]]
            out.append((k, int(np.median(ms)), score))
    # supprime les doublons voisins (même note sur slots adjacents : on garde le plus fort)
    res = []
    for k, m, s in out:
        if res and k - res[-1][0] <= 1 and res[-1][1] % 12 == m % 12:
            if s > res[-1][2]: res[-1] = (k, m, s)
            continue
        res.append((k, m, s))
    return [(k, m) for k, m, _ in res]

def fit_range(notes, lo, hi):
    """Transpose par octaves pour tenir dans [lo, hi] (en gardant les intervalles du riff)."""
    if not notes: return notes
    ms = [m for _, m in notes]
    best = min(range(-3, 4), key=lambda o: sum(max(0, lo - (m + 12 * o)) + max(0, (m + 12 * o) - hi) for m in ms))
    out = []
    for k, m in notes:
        m += 12 * best
        while m < lo: m += 12
        while m > hi: m -= 12
        out.append((k, m))
    return out

TEMPL = {'': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7]}
NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
def key_of(prof):
    best = None
    for r in range(12):
        for mode, P in (('maj', MAJ), ('min', MIN)):
            c = np.corrcoef(prof, np.roll(P, r))[0, 1]
            if best is None or c > best[0]: best = (c, r, mode)
    return best[1], best[2]

def diatonic(r, mode):
    if mode == 'maj': deg = [(0, ''), (2, 'm'), (4, 'm'), (5, ''), (7, ''), (9, 'm')]
    else: deg = [(0, 'm'), (3, ''), (5, 'm'), (7, 'm'), (7, ''), (8, ''), (10, '')]
    return [((r + i) % 12, q) for i, q in deg]

def chords(mix, per, t0, phase, nbars, prefer5=False):
    hop = 512
    C = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(mix), sr=SR, hop_length=hop)
    tt = librosa.times_like(C, sr=SR, hop_length=hop)
    key_prof = C.sum(1)
    kr, km = key_of(key_prof)
    cand = diatonic(kr, km)
    out = []
    prev = None
    for b in range(nbars * 2):
        a = t0 + (phase + b * 2) * per
        sel = (tt >= a) & (tt < a + 2 * per)
        if not sel.any(): out.append(prev); continue
        v = C[:, sel].mean(1)
        if v.max() < 1e-6: out.append(prev); continue
        v = v / (np.linalg.norm(v) + 1e-9)
        best = None
        for r, q0 in cand:
            for q in ([q0, '5'] if prefer5 else [q0]):
                iv = TEMPL[q]
                t = np.zeros(12); t[[(r + i) % 12 for i in iv]] = 1; t /= np.linalg.norm(t)
                s = float(v @ t) + 0.03 * key_prof[r] / key_prof.max()
                if best is None or s > best[0]: best = (s, NAMES[r] + q)
        name = best[1]
        if prev and best[0] < 0.55: name = prev
        out.append(name); prev = name
    return out

DUR = {16: '1', 12: '2.', 8: '2', 6: '4.', 4: '4', 3: '8.', 2: '8', 1: '16'}
def split_len(n):
    parts = []
    for L in (16, 12, 8, 6, 4, 3, 2, 1):
        while n >= L: parts.append(L); n -= L
    return parts

def tok_note(m):
    n = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12]
    return f"{n}{m // 12 - 1}"

def write(bars_notes, bar_chords, bar_len=16):
    """bars_notes : liste par mesure de (slot, midi, durée) ; bar_chords : 2 accords par mesure."""
    out = []
    for bi, notes in enumerate(bars_notes):
        toks = []
        pos = 0
        chs = bar_chords[bi * 2: bi * 2 + 2] if bar_chords else []
        marks = {0: chs[0] if chs else None, bar_len // 2: chs[1] if len(chs) > 1 and chs[1] != chs[0] else None}
        def emit(kind, length, m=None):
            nonlocal pos
            first = True
            for L in split_len(length):
                # coupe au milieu de mesure pour pouvoir y poser l'accord
                ch = marks.get(pos)
                t = (tok_note(m) if first else '-') if kind == 'n' else 'r'
                toks.append(f"{t}:{DUR[L]}" + (f"@{ch}" if ch else ''))
                pos += L; first = False
        evs = sorted(notes)
        for k, m, d in evs:
            if k > pos:
                gap = k - pos
                if pos < bar_len // 2 < k: emit('r', bar_len // 2 - pos); gap = k - pos
                emit('r', gap)
            d = min(d, bar_len - k)
            if k < bar_len // 2 < k + d:
                emit('n', bar_len // 2 - k, m); emit('n', k + d - bar_len // 2, None) if False else None
                # tenue après le milieu : liaison
                rest = k + d - bar_len // 2
                for L in split_len(rest):
                    ch = marks.get(pos)
                    toks.append(f"-:{DUR[L]}" + (f"@{ch}" if ch else '')); pos += L
            else:
                emit('n', d, m)
        if pos < bar_len:
            if pos < bar_len // 2: emit('r', bar_len // 2 - pos)
            emit('r', bar_len - pos)
        out.append(' '.join(toks))
    return ' | '.join(out)
