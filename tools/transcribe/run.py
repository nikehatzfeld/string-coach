import sys, json, numpy as np, librosa
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import P
from ana import load, grid, notes_from, SR
from build import onsets_grid, unit_seq, seq_dist, template, fit_range, chords, write

def run(cfg):
    mix = load(P(cfg['mix'])); stem = sum(load(P(p)) for p in cfg['stems'])
    if cfg.get('grid'):
        g = json.load(open(P(cfg['grid']))); per = 60 / g['bpm']; t0 = g['t0'] % per; res = 0.0
    else:
        per, t0, res, _ = grid(mix, cfg['bpm'])
    if cfg.get('per'): per = cfg['per']
    if cfg.get('t0') is not None: t0 = cfg['t0'] % per
    f0, vp, times, ons, rms = notes_from(stem, fmin=cfg.get('fmin', 38), fmax=cfg.get('fmax', 900))
    nb = int((len(mix) / SR - t0) / (per * 4)) - 1
    best = None
    for ph in range(4):
        ev, snd = onsets_grid(per, t0, ph, f0, vp, times, ons, rms, nb * 16)
        sc = sum(1 for k, _ in ev if k % 16 == 0) + 0.5 * sum(1 for k, _ in ev if k % 16 == 8)
        if best is None or sc > best[0]: best = (sc, ph, ev, snd)
    _, ph, ev, snd = best
    if cfg.get('ph') is not None:
        ph = cfg['ph']; ev, snd = onsets_grid(per, t0, ph, f0, vp, times, ons, rms, nb * 16)
    U = cfg.get('unit', 2); ulen = 16 * U
    riffs = cfg.get('riffs', [])
    if riffs:
        # Départ choisi à la double croche près pour que les riffs connus tombent en début d'unité.
        ev0, snd0 = onsets_grid(per, t0, 0, f0, vp, times, ons, rms, nb * 16)
        bestp = None
        for sh in range(ulen):
            evs = [(k - sh, m) for k, m in ev0 if k >= sh]
            us = [unit_seq(evs, u * ulen, ulen) for u in range((nb * 16 - sh) // ulen)]
            sc = sum(max(0.0, 0.7 - min(seq_dist(x, [(n[0], n[1]) for n in r['notes']], ulen) for r in riffs)) for x in us if x)
            if bestp is None or sc > bestp[0]: bestp = (sc, sh)
        sh = bestp[1]
        ev = [(k - sh, m) for k, m in ev0 if k >= sh]
        snd = snd0[sh:]
        ph = sh / 4
    nunits = nb // U
    units = [unit_seq(ev, u * ulen, ulen) for u in range(nunits)]
    final = [[] for _ in range(nunits)]
    fixed = {}
    for i, sq in enumerate(units):
        if not sq or not riffs: continue
        d, r = min(((seq_dist(sq, [(n[0], n[1]) for n in r['notes']], ulen), r) for r in riffs), key=lambda x: x[0])
        if d <= cfg.get('riff_thr', 0.5): fixed[i] = r
    units = [u if i not in fixed else [] for i, u in enumerate(units)]
    info = [('riff', len(fixed))]
    # regroupement des unités qui se répètent
    clusters = []
    for i, sq in enumerate(units):
        if len(sq) < 2: continue
        bestc = None
        for c in clusters:
            d = np.mean([seq_dist(sq, units[j], ulen) for j in c[:8]])
            if d <= cfg.get('thr', 0.45) and (bestc is None or d < bestc[0]): bestc = (d, c)
        if bestc: bestc[1].append(i)
        else: clusters.append([i])
    for c in clusters:
        if len(c) >= cfg.get('minrep', 3):
            t = template([units[j] for j in c], ulen)
            for j in c: final[j] = t
            info.append((len(c), [(k, m) for k, m in t]))
        else:
            for j in c:
                final[j] = units[j] if cfg.get('keep_unique', True) else []
    # durées : jusqu'à l'attaque suivante, limitées par le son entendu
    allnotes = []
    riffch = {}
    for u, r in fixed.items():
        for n in r['notes']:
            allnotes.append((u * ulen + n[0], n[1], n[2]))
        for k, c in r.get('chords', []):
            riffch[(u * ulen + k) // 8] = c
    for u, seq in enumerate(final):
        if u in fixed: continue
        seq = fit_range(seq, cfg.get('lo', 40), cfg.get('hi', 76)) if seq else seq
        for i, (k, m) in enumerate(seq):
            nxt = seq[i + 1][0] if i + 1 < len(seq) else ulen
            d = nxt - k
            g = u * ulen + k
            # tenue réelle : tant que le son continue
            run_ = 1
            while run_ < d and g + run_ < len(snd) and snd[g + run_]: run_ += 1
            d = max(1, min(d, max(run_, cfg.get('mindur', 2)), 8)) if not cfg.get('legato') else min(d, 8)
            allnotes.append((g, m, d))
    bars = [[] for _ in range(nb)]
    for g, m, d in allnotes:
        b, k = divmod(g, 16)
        if b < nb: bars[b].append((k, m, min(d, 16 - k)))
    arp = cfg.get('arp')
    archords = {}
    if arp:
        # Riff en arpèges : la fondamentale de chaque mesure vient de l'audio, la forme vient de la tablature de référence.
        from collections import Counter
        allowed = arp['roots']  # classes de hauteur permises -> nom de fondamentale
        pmap = {int(k): v for k, v in arp.get('map', {}).items()}
        snap = arp.get('snap', 0)
        for bi, bar in enumerate(bars):
            if not bar: continue
            if snap:
                ks = sorted({min(15, int(round(k / snap)) * snap) for k, _, _ in bar} - {16})
                mm = Counter(m for _, m, _ in bar).most_common(1)[0][0]
                bar = [(k, mm, (ks[i + 1] if i + 1 < len(ks) else 16) - k) for i, k in enumerate(ks)]
                bars[bi] = bar
            pcs = Counter(pmap.get(m % 12, m % 12) for _, m, _ in bar)
            pc = next((p for p, _ in pcs.most_common() if str(p) in allowed), None)
            if pc is None: bars[bi] = []; continue
            base = pc
            while base < arp.get('low', 40): base += 12
            shape = arp['shape']
            bars[bi] = [(k, base + shape[i % len(shape)], d) for i, (k, _, d) in enumerate(sorted(bar))]
            archords[bi] = allowed[str(pc)]
    ch = chords(mix if not cfg.get('chordmix') else load(P(cfg['chordmix'])), per, t0, ph, nb, cfg.get('power', False))
    for bi, c in archords.items():
        if bi * 2 < len(ch): ch[bi * 2] = c; ch[bi * 2 + 1] = c
    for hb, c in riffch.items():
        if hb < len(ch): ch[hb] = c
    # retire les mesures vides de fin
    while bars and not bars[-1]: bars.pop()
    notation = write(bars, ch[:len(bars) * 2])
    # qualité : attaques retrouvées dans la piste (±90 ms) et justesse
    start = t0 + ph * per; step = per / 4
    ft = np.array([start + g * step for g, _, _ in allnotes])
    raw = np.array([o for o in ons])
    hit = sum(1 for x in ft if np.any(np.abs(raw - x) < 0.09))
    pc_ok = 0
    for g, m, d in allnotes:
        a = start + g * step
        sel = (times >= a + 0.03) & (times < a + max(0.08, d * step))
        fr = f0[sel][(vp[sel] > 0.3) & ~np.isnan(f0[sel])]
        if len(fr) and round(np.median(librosa.hz_to_midi(fr)) - m) % 12 == 0: pc_ok += 1
    q = {'bpm': round(60 / per, 2), 'offset': round(start, 3), 'resid_ms': round(res * 1000), 'notes': len(allnotes),
         'onset_match': round(hit / max(1, len(ft)), 2), 'pitch_match': round(pc_ok / max(1, len(allnotes)), 2),
         'riff_units': len(fixed), 'clusters': [(n, len(t)) for n, t in info[1:]]}
    return notation, q, info

if __name__ == '__main__':
    cfg = json.load(open(sys.argv[1]))
    notation, q, info = run(cfg)
    print(json.dumps(q))
    for n, t in info[1:5]:
        from build import tok_note
        print(n, ' '.join(f"{k}:{tok_note(m)}" for k, m in t))
    print(notation[:900])
    json.dump({'notation': notation, 'q': q}, open(sys.argv[2], 'w'))
