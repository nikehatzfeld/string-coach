# Mélodie chantée → partie guitare note à note (une note par syllabe), calée sur la grille du morceau.
# Entrées : warp/<k>/f0.npz (CREPE sur la voix isolée), warp/<k>/grid.json, notation existante (accords, mesures),
#           paroles horodatées (facultatif : une note par syllabe ; sinon attaques détectées sur la voix).
# Nettoyage musical : gamme du morceau, lignes de paroles identiques = même mélodie (médiane des reprises),
#                     rythme simplifié, octave jouable sur les cordes aiguës.
import json, re, sys, numpy as np, soundfile as sf, librosa

NAMES_S = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
NAMES_F = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
DUR = {1: 16, 2: 8, 4: 4, 8: 2, 16: 1}
TOK = re.compile(r'^([A-Gr][#b]?\d?|-)?:(\d+)(\.?)(?:@(\S+))?$')


def parse_bars(notation):
    """Accords (slot → accord) et longueur des mesures (en doubles croches) de la notation existante."""
    bars = [b.split() for b in notation.split('|')]
    chords, lens, s = {}, [], 0
    for b in bars:
        n = 0
        for t in b:
            m = TOK.match(t)
            if not m:
                raise ValueError(t)
            d = DUR[int(m.group(2))] * (1.5 if m.group(3) else 1)
            if m.group(4):
                chords[s + int(n)] = m.group(4)
            n += d
        lens.append(int(round(n)))
        s += int(round(n))
    return chords, lens


def scale_of(pcs_w):
    best = None
    for tonic in range(12):
        for mode, steps in (('maj', [0, 2, 4, 5, 7, 9, 11]), ('min', [0, 2, 3, 5, 7, 8, 10])):
            sc = {(tonic + x) % 12 for x in steps}
            fit = sum(w for pc, w in pcs_w.items() if pc in sc)
            if best is None or fit > best[0]:
                best = (fit, tonic, mode, sc)
    return best[1:]


def main(cfg):
    k = cfg['warp']
    g = json.load(open(f'warp/{k}/grid.json'))
    bpm, t0 = g['bpm'], g['t0']
    d16 = 60 / bpm / 4
    base = json.load(open(cfg['notation']))['notation']
    chords, lens = parse_bars(base)
    total = sum(lens)
    F = np.load(f'warp/{k}/f0.npz')
    f0, per, rms = F['f0'], F['per'], F['rms']
    midi = 69 + 12 * np.log2(np.maximum(f0, 1) / 440)
    thr_r = np.percentile(rms[rms > 0], 40) * 0.6
    voiced = (per > cfg.get('per', 0.45)) & (rms > thr_r) & (f0 > 70)
    fr = lambda t: int(round(t * 100))  # trames de 10 ms

    # Hauteur par double croche (médiane des trames voisées), attaques (pic d'énergie de la voix)
    y, sr = sf.read(f'warp/{k}/vocals.wav')
    y = y.mean(1) if y.ndim > 1 else y
    y = librosa.resample(y, orig_sr=sr, target_sr=16000)
    env = librosa.onset.onset_strength(y=y, sr=16000, hop_length=160)
    env = env / (np.percentile(env, 99) + 1e-9)
    sp = [None] * total
    onset = [False] * total
    for s in range(total):
        i0, i1 = fr(t0 + s * d16), fr(t0 + (s + 1) * d16)
        if i1 > len(midi):
            break
        v = voiced[i0:i1]
        if v.mean() >= 0.5:
            sp[s] = float(np.median(midi[i0:i1][v]))
        lo = max(0, i0 - 3)
        onset[s] = env[lo:i1 - 2].max() > cfg.get('onset', 0.5) if i1 - 2 > lo else False

    # Gamme du morceau
    w = {}
    for p in sp:
        if p is not None:
            w[int(round(p)) % 12] = w.get(int(round(p)) % 12, 0) + 1
    if cfg.get('key'):
        tonic, mode = cfg['key']
        sc = {(tonic + x) % 12 for x in ([0, 2, 4, 5, 7, 9, 11] if mode == 'maj' else [0, 2, 3, 5, 7, 8, 10])}
    else:
        tonic, mode, sc = scale_of(w)
    def snap(p):
        cands = [m for m in range(int(p) - 2, int(p) + 3) if m % 12 in sc]
        c = min(cands, key=lambda m: abs(m - p))
        return c if cfg.get('strict', True) or abs(c - p) <= 0.75 else int(round(p))
    sm = [None if p is None else snap(p) for p in sp]
    print('gamme', NAMES_S[tonic], mode)

    # Lignes de paroles identiques : même mélodie (vote majoritaire, case par case, à partir du début de ligne)
    if cfg.get('timed') and not cfg.get('no_lines'):
        T = json.load(open(cfg['timed']))
        lines, cur = [], None
        for w_ in T:
            if w_.get('line') or cur is None:
                cur = {'t': w_['t'], 'txt': ''}
                lines.append(cur)
            cur['txt'] += w_['s']
        q8 = 2
        for a, b in zip(lines, lines[1:] + [None]):
            a['s0'] = int(round((a['t'] - t0) / d16 / q8)) * q8
            a['s1'] = min(total, int(round(((b['t'] if b else a['t'] + 8) - t0) / d16)))
            a['key'] = re.sub(r'[^a-zàâéèêëîïôûüç]', '', a['txt'].lower())
        groups = {}
        for a in lines:
            if 0 <= a['s0'] < total and a['key']:
                groups.setdefault(a['key'], []).append(a)
        n_grp = 0
        for grp in groups.values():
            if len(grp) < 2:
                continue
            n_grp += 1
            L = min(a['s1'] - a['s0'] for a in grp)
            for r in range(max(0, L)):
                vals = [sm[a['s0'] + r] for a in grp]
                vv = [x for x in vals if x is not None]
                if len(vv) * 2 >= len(vals) and vv:
                    # même note à l'octave près : on vote sur la classe, puis l'octave la plus fréquente
                    pcs = [x % 12 for x in vv]
                    pc = max(set(pcs), key=pcs.count)
                    octs = [x for x in vv if x % 12 == pc]
                    m = max(set(octs), key=octs.count)
                else:
                    m = None
                on = sum(onset[a['s0'] + r] for a in grp) * 2 >= len(grp)
                for a in grp:
                    sm[a['s0'] + r] = m
                    onset[a['s0'] + r] = on
        print('lignes répétées unifiées :', n_grp)

    # Blocs de N mesures qui se ressemblent (couplets, refrains) : mélodie majoritaire, case par case
    N = cfg.get('phrase', 4)
    if cfg.get('no_blocks'):
        N = 10**6
    starts = [0]
    for L in lens:
        starts.append(starts[-1] + L)
    def sim(A, B):
        both = [(x, y) for x, y in zip(A, B) if x is not None and y is not None]
        either = sum(1 for x, y in zip(A, B) if x is not None or y is not None)
        if either < 8 or len(both) < 0.5 * either:
            return 0
        return sum(1 for x, y in zip(A, B) if x is not None and y is not None and x % 12 == y % 12) / either
    best = None
    for off in (range(N) if N < 100 else []):
        blocks = []
        for b0 in range(off, len(lens) - N + 1, N):
            s0, s1 = starts[b0], starts[b0 + N]
            blocks.append((s0, s1))
        vec = [sm[a0:a1] for a0, a1 in blocks]
        tot_sim = sum(max([sim(vec[i], vec[j]) for j in range(len(vec)) if j != i and len(vec[j]) == len(vec[i])] + [0]) for i in range(len(vec)))
        if best is None or tot_sim > best[0]:
            best = (tot_sim, blocks, vec)
    _, blocks, vec = best if best else (0, [], [])
    used = [False] * len(blocks)
    n_cl = 0
    for i in range(len(blocks)):
        if used[i] or sum(x is not None for x in vec[i]) < 8:
            continue
        cl = [j for j in range(len(blocks)) if not used[j] and len(vec[j]) == len(vec[i]) and (j == i or sim(vec[i], vec[j]) >= cfg.get('sim', 0.45))]
        for j in cl:
            used[j] = True
        if len(cl) < 2:
            continue
        n_cl += 1
        Lb = len(vec[i])
        for r in range(Lb):
            vv = [vec[j][r] for j in cl if vec[j][r] is not None]
            if len(vv) * 2 >= len(cl):
                pcs = [x % 12 for x in vv]
                pc = max(set(pcs), key=pcs.count)
                octs = [x for x in vv if x % 12 == pc]
                m = max(set(octs), key=octs.count)
            else:
                m = None
            on = sum(onset[blocks[j][0] + r] for j in cl) * 2 >= len(cl)
            for j in cl:
                sm[blocks[j][0] + r] = m
                onset[blocks[j][0] + r] = on
    print('blocs semblables unifiés :', n_cl, 'groupes')

    # Notes : nouvelle note à chaque changement de hauteur, reprise de souffle ou nouvelle attaque
    q = cfg.get('q', 2)
    cells = []
    for s in range(0, total, q):
        vals = [x for x in sm[s:s + q] if x is not None]
        cells.append((max(set(vals), key=vals.count) if vals else None, any(onset[s:s + q])))
    notes_ = []
    for ci, (m, on) in enumerate(cells):
        s = ci * q
        if m is None:
            continue
        if notes_ and notes_[-1][1] == s and notes_[-1][2] == m and not on:
            notes_[-1][1] = s + q
        else:
            notes_.append([s, s + q, m])
    # Notes parasites d'une seule case entre deux notes identiques : fusionnées
    i = 1
    while i < len(notes_) - 1:
        a, b, c = notes_[i - 1], notes_[i], notes_[i + 1]
        if b[1] - b[0] == q and a[2] == c[2] and a[1] == b[0] and b[1] == c[0] and abs(b[2] - a[2]) <= 2:
            a[1] = c[1]
            del notes_[i:i + 2]
        else:
            i += 1
    notes = [{'s': s, 'e': e, 'm': m} for s, e, m in notes_]

    # Phrases de référence (tablature de la ligne vocale) : on retrouve chaque phrase dans la mélodie extraite
    # (alignement souple sur la hauteur, à l'octave près) et on corrige les hauteurs ; le rythme reste celui de la voix.
    if cfg.get('refs'):
        seq = [n['m'] for n in notes]
        dist = lambda a, b: min(abs(a - b) % 12, 12 - abs(a - b) % 12)
        taken = [False] * len(seq)
        cands = []
        for ri, ref in enumerate(cfg['refs']):
            R = len(ref)
            for st in range(len(seq)):
                for L in range(int(R * 0.7), int(R * 1.6) + 1):
                    if st + L > len(seq):
                        break
                    seg = seq[st:st + L]
                    # DTW
                    D = np.full((R + 1, L + 1), 1e9)
                    D[0, 0] = 0
                    for i in range(1, R + 1):
                        for j in range(1, L + 1):
                            D[i, j] = dist(ref[i - 1], seg[j - 1]) + min(D[i - 1, j - 1], D[i, j - 1] + 0.3, D[i - 1, j] + 0.6)
                    c = D[R, L] / max(R, L)
                    cands.append((c, st, L, ri, D))
        cands.sort(key=lambda x: x[0])
        n_ok = 0
        for c, st, L, ri, D in cands:
            if c > cfg.get('ref_cost', 1.1):
                break
            if any(taken[st:st + L]):
                continue
            ref = cfg['refs'][ri]
            # chemin : chaque note extraite reçoit la note de référence alignée
            i, j = len(ref), L
            assign = {}
            while i > 0 and j > 0:
                assign.setdefault(j - 1, ref[i - 1])
                opts = [(D[i - 1, j - 1], i - 1, j - 1), (D[i, j - 1], i, j - 1), (D[i - 1, j], i - 1, j)]
                _, i, j = min(opts)
            for jj, m in assign.items():
                notes[st + jj]['m'] = m
                notes[st + jj]['ref'] = True
            for x in range(st, st + L):
                taken[x] = True
            n_ok += 1
        print('phrases de référence retrouvées :', n_ok, '· notes corrigées :', sum(taken), '/', len(seq))

    # Octave jouable (cordes aiguës)
    med = np.median([n['m'] for n in notes])
    shift = 0 if cfg.get('refs') else 12 * round((cfg.get('center', 66) - med) / 12)
    if cfg.get('refs'):
        # notes hors phrases de référence : octave la plus proche de la note précédente
        prev = None
        for n in notes:
            if not n.get('ref') and prev is not None:
                n['m'] = min((n['m'] + 12 * o for o in (-2, -1, 0, 1, 2)), key=lambda m: abs(m - prev))
            prev = n['m']
    for n in notes:
        n['m'] += shift
        while n['m'] < 52:
            n['m'] += 12
        while n['m'] > 84:
            n['m'] -= 12

    clean = [[n['s'], n['e'], n['m']] for n in notes]
    # Fragments isolés (instrument qui déborde sur la voix, bruit) : groupes de moins de 4 notes entourés de silence
    barlen = lens[0]
    phrases, cur = [], []
    for n in clean:
        if cur and n[0] - cur[-1][1] >= barlen:
            phrases.append(cur)
            cur = []
        cur.append(n)
    if cur:
        phrases.append(cur)
    clean = [n for ph in phrases if len(ph) >= cfg.get('min_phrase', 4) for n in ph]
    if cfg.get('start_bar'):
        clean = [n for n in clean if n[0] >= sum(lens[:cfg['start_bar']])]
    # Legato : on prolonge jusqu'à la note suivante si le trou est court
    for a, b in zip(clean, clean[1:]):
        if 0 < b[0] - a[1] <= cfg.get('gap', 2 * q):
            a[1] = b[0]
    flat = mode == 'min' and tonic in (2, 7, 0, 5) or mode == 'maj' and tonic in (5, 10, 3, 8)
    name = lambda m: (NAMES_F if flat else NAMES_S)[m % 12] + str(m // 12 - 1)

    # Écriture : mesures, liaisons, accords sur la bonne case
    events = []  # (slot, len, midi|None)
    cur = 0
    for s, e, m in clean:
        if s > cur:
            events.append((cur, s - cur, None))
        events.append((s, e - s, m))
        cur = e
    if cur < total:
        events.append((cur, total - cur, None))
    cuts = set()
    acc = 0
    for L in lens:
        cuts.add(acc)
        acc += L
    cuts |= set(chords)
    out_bars, bar, bar_i, bar_end = [], [], 0, lens[0]
    for s, L, m in events:
        first = True
        while L > 0:
            nxt = min([c for c in cuts if c > s] + [s + L])
            seg = nxt - s
            for d, code in ((16, '1'), (12, '2.'), (8, '2'), (6, '4.'), (4, '4'), (3, '8.'), (2, '8'), (1, '16')):
                if d <= seg:
                    break
            if (s // q) % 2 and d > q and seg > q:  # ne pas faire déborder une note longue d'un contretemps
                d, code = q, '16' if q == 1 else '8'
            tok = ('r' if m is None else (name(m) if first else '-')) + ':' + code
            if s in chords:
                tok += '@' + chords[s]
            bar.append(tok)
            first = False
            s += d
            L -= d
            if s >= bar_end:
                out_bars.append(' '.join(bar))
                bar = []
                bar_i += 1
                bar_end += lens[bar_i] if bar_i < len(lens) else 10**9
    if bar:
        out_bars.append(' '.join(bar))
    nota = ' | '.join(out_bars)

    # Contrôle : part des trames chantées où la note écrite est juste (à l'octave près)
    ok = tot = 0
    for s, e, m in clean:
        i0, i1 = fr(t0 + s * d16), fr(t0 + e * d16)
        v = midi[i0:i1][voiced[i0:i1]]
        if len(v):
            tot += len(v)
            ok += int(np.sum(np.abs(((v - m + 6) % 12) - 6) < 0.6))
    print(f"{len(clean)} notes, {len(out_bars)} mesures, justesse {100 * ok / max(tot, 1):.0f} %")
    return nota


if __name__ == '__main__':
    cfg = json.loads(sys.argv[1])
    nota = main(cfg)
    json.dump({'notation': nota}, open(cfg['out'], 'w'))
