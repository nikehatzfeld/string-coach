"""2e passe : les débuts de riff servent d'ancres. Corrige un temps perdu/ajouté par le suivi de tempo."""
import sys, os, json, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import P
from ana import load, notes_from
from build import onsets_grid, unit_seq, seq_dist
cfg = json.load(open(sys.argv[1])); src_mix = sys.argv[2]; out = sys.argv[3]; srcs = sys.argv[4:]
cfg['grid'] = P(cfg['grid']); cfg['stems'] = [P(p) for p in cfg['stems']]
wd = os.path.dirname(cfg['grid'])
g = json.load(open(cfg['grid'])); per = 60 / g['bpm']; t0 = g['t0'] % per; step = per / 4
stem = sum(load(p) for p in cfg['stems']); f0, vp, times, ons, rms = notes_from(stem)
nb = int((len(stem) / 22050 - t0) / (per * 4)) - 1
ev, _ = onsets_grid(per, t0, 0, f0, vp, times, ons, rms, nb * 16)
R = [(n[0], n[1]) for n in cfg['riffs'][0]['notes']]
U = cfg.get('unit', 2) * 16
obs = []
for u in range(nb * 16 // U):
    d, s = min(((seq_dist(unit_seq(ev, u * U + s, U), R, U), s) for s in range(-U // 2, U // 2)), key=lambda x: x[0])
    if d < 0.3: obs.append((u, s))
obs = np.array(obs)
S = int(np.round(np.median(obs[:, 1])))
# chaque riff observé : position réelle (dans l'audio recalé) -> position voulue (grille régulière)
# on corrige seulement l'écart au plus proche multiple de temps (4 slots) : la dérive fine reste.
anchors = []
for u, s in obs:
    tw = t0 + (u * U + s) * step
    shift_beats = round((s - S) / 4)
    tt = tw - shift_beats * per
    anchors.append((tw, tt))
anchors = np.array(anchors)
# carte d'origine : source -> recalé
m = np.loadtxt(os.path.join(wd, 'map.txt')) / 44100.0
inv = lambda t: np.interp(t, m[:, 1], m[:, 0])
fwd = lambda t: np.interp(t, m[:, 0], m[:, 1])
# nouvelle carte : points de l'ancienne carte, décalés par la correction locale (interpolée entre ancres)
corr_t = anchors[:, 0]; corr_v = anchors[:, 1] - anchors[:, 0]
# lissage : une correction ne change qu'aux transitions
newmap = []
for s_, w_ in m:
    c = np.interp(w_, corr_t, corr_v)
    newmap.append((s_, w_ + c))
newmap = np.array(newmap)
os.makedirs(out, exist_ok=True)
np.savetxt(os.path.join(out, 'map.txt'), np.round(newmap * 44100).astype(int), fmt='%d')
import soundfile as sf
src_dur = sf.info(src_mix).duration
dur_t = newmap[-1, 1] + (src_dur - newmap[-1, 0])
json.dump({'bpm': g['bpm'], 't0': float(t0 + S * step), 'S': S, 'shifts': [int(x) for x in obs[:, 1]]}, open(os.path.join(out, 'grid.json'), 'w'))
print('S', S, 'corrections (temps):', sorted(set(round((s - S) / 4) for s in obs[:, 1])))
for p in [src_mix] + srcs:
    name = 'mix' if p == src_mix else os.path.splitext(os.path.basename(p))[0]
    subprocess.run(['rubberband', '-3', '-q', '-M', os.path.join(out, 'map.txt'), '-D', f"{dur_t:.3f}", p, os.path.join(out, name + '.wav')], check=True)
print('ok')
