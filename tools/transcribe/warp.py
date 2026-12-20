"""Recale un morceau joué sans métronome sur un tempo parfaitement régulier (rubberband, hauteur inchangée)."""
import sys, os, json, subprocess, numpy as np, librosa, soundfile as sf
mix_path, outdir, bpm = sys.argv[1], sys.argv[2], float(sys.argv[3])
stems = sys.argv[4:]
os.makedirs(outdir, exist_ok=True)
y, sr = librosa.load(mix_path, sr=44100, mono=True)
hop = 256
oenv = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
_, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, hop_length=hop, start_bpm=bpm, tightness=120, units='time')
beats = np.asarray(beats)
# chaque temps recalé sur le pic d'attaque le plus proche (± 35 ms)
ot = librosa.times_like(oenv, sr=sr, hop_length=hop)
fixed = []
for b in beats:
    sel = np.where(np.abs(ot - b) < 0.035)[0]
    fixed.append(ot[sel[np.argmax(oenv[sel])]] if len(sel) else b)
beats = np.array(fixed)
iv = np.diff(beats)
P = float(np.median(iv))
# temps manqués / doublés : on garde ceux dont l'intervalle est plausible
keep = [0]
for i in range(1, len(beats)):
    d = beats[i] - beats[keep[-1]]
    n = max(1, round(d / P))
    if abs(d / n - P) / P < 0.12: keep.append(i)
beats = beats[keep]
idx = [0]
for i in range(1, len(beats)): idx.append(idx[-1] + max(1, round((beats[i] - beats[i - 1]) / P)))
idx = np.array(idx)
# période finale : régression des temps retenus
P = float(np.polyfit(idx, beats, 1)[0])
target = beats[0] + idx * P
dur = len(y) / sr
end_t = target[-1] + (dur - beats[-1]) * 1.0
with open(os.path.join(outdir, 'map.txt'), 'w') as f:
    for s, t in zip(beats, target): f.write(f"{int(s * sr)} {int(t * sr)}\n")
json.dump({'bpm': 60 / P, 't0': float(beats[0]), 'drift_ms': float(np.max(np.abs(beats - target)) * 1000)}, open(os.path.join(outdir, 'grid.json'), 'w'))
print('bpm', round(60 / P, 3), 'first beat', round(beats[0], 3), 'max drift ms', round(float(np.max(np.abs(beats - target)) * 1000)))
for p in [mix_path] + stems:
    name = os.path.splitext(os.path.basename(p))[0]
    out = os.path.join(outdir, ('mix' if p == mix_path else name) + '.wav')
    subprocess.run(['rubberband', '-3', '-q', '-M', os.path.join(outdir, 'map.txt'), '-D', f"{end_t:.4f}", p, out], check=True)
print('ok')
