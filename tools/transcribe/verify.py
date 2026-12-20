"""Contrôle du calage : part des notes de chaque partition qui tombent sur une attaque de l'instru (± 50 ms),
avec la grille décalée de -2 à +2 doubles croches. Un bon calage a son maximum à 0 (égalité à ±2 normale pour des croches continues).
Usage : python verify.py final/mes-morceaux.pack.json"""
import json, sys, os, numpy as np, librosa
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import P
from tokfix import parse
pk = P(sys.argv[1]); base = os.path.dirname(pk)
for e in json.load(open(pk))['songs']:
    s = e['song']
    if 'instru' not in e: continue
    y, sr = librosa.load(os.path.join(base, e['instru']), sr=22050)
    ons = librosa.onset.onset_detect(y=y, sr=sr, hop_length=256, units='time')
    per16 = 60 / s['tempo'] / 4; off = s['audio']['offset']; ts = []
    for bi, bar in enumerate(s['notation'].split(' | ')):
        for n, d, ch, pos in parse(bar):
            if n not in ('r', '-'): ts.append(off + (bi * 16 + pos) * per16)
    ts = np.array(ts); ts = ts[ts < len(y) / sr - 1]
    r = [np.mean([np.min(np.abs(ons - (t + k * per16))) < 0.05 for t in ts]) for k in (-2, -1, 0, 1, 2)]
    ok = r[2] >= max(r) - 0.02
    print(f"{s['title'][:30]:30s} {len(ts):5d} notes  -2..+2 : " + ' '.join(f'{x:.2f}' for x in r) + ('  OK' if ok else '  ⚠ décalé'))
