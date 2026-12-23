"""Assemble le pack « Mes morceaux » : instrus finales (tempo entier, accordage corrigé) + partitions + paroles recalées.
Usage : python build_pack.py recettes/pack.json [clé…]   (sans clé : toutes les instrus sont refaites ; « none » : aucune)"""
import json, subprocess, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import P
from arrange import dedupe

cfg = json.load(open(P(sys.argv[1])))
only = sys.argv[2:]
out = P(cfg.get('out', 'final')); os.makedirs(out, exist_ok=True)
base = {}
if cfg.get('base_pack'):
    base = {e['song']['title']: e['song'] for e in json.load(open(P(cfg['base_pack'])))['songs']}
REV = cfg['rev']

def tmap(d):
    """Temps de l'original -> temps de l'audio recalé (map.txt de warp/refine, échantillons à 44,1 kHz)."""
    m = np.vstack([[0, 0], np.loadtxt(P(f'warp/{d}/map.txt')) / 44100.0])
    return lambda t: float(np.interp(t, m[:, 0], m[:, 1])) if t <= m[-1, 0] else float(m[-1, 1] + t - m[-1, 0])

def sh(*a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

songs = []
for s in cfg['songs']:
    d, title = s['warp'], s['title']; bpm = s['bpm']; target = round(bpm); k = bpm / target
    W = P(f'warp/{d}/'); mp3 = os.path.join(out, f"{s['instru']}.instru.mp3")
    if not only or d in only:
        stems = s.get('stems', ['bass', 'drums', 'other'])   # sans la voix : karaoké
        args = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-y']
        for st in stems: args += ['-i', W + st + '.wav']
        sh(*args, '-filter_complex', f'amix=inputs={len(stems)}:normalize=0', f'{out}/{d}_inst.wav')
        tun = s.get('tuning', 0); p = -tun if abs(tun) >= 0.1 else 0
        sh('rubberband', '-3', '-q', '-T', str(target / bpm), '-p', str(p), f'{out}/{d}_inst.wav', f'{out}/{d}_rb.wav')
        sh('ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', f'{out}/{d}_rb.wav', '-codec:a', 'libmp3lame', '-b:a', '160k', mp3)
        for f in (f'{out}/{d}_inst.wav', f'{out}/{d}_rb.wav'): os.remove(f)
    src = base.get(s.get('base_title', title))      # base_title : variante d'un morceau existant (mêmes paroles)
    o = dict(src or s['meta'])                      # nouveau morceau : « meta » donne id, composer, style…
    if src and s.get('meta'): o.update(s['meta'])
    f = tmap(d)
    # Paroles : t = secondes depuis le début de la partition (temps audio - offset), dans l'appli comme dans le pack.
    # Ancienne copie : temps partition -> temps audio d'origine (+ ancien offset) -> recalé (map) -> instru finale (× k) -> - nouvel offset.
    off0 = (o.get('audio') or {}).get('offset', 0); new_off = s['offset'] * k
    conv = lambda x: round(f(x + off0) * k - new_off, 3)
    tl = [{**w, 't': conv(w['t'])} for w in (o.get('timedLyrics') or [])]
    if s.get('timed'):   # paroles calées sur l'audio recalé (warp), ex. LRC décalé : temps audio warp
        tl = [{**w, 't': round(w['t'] * k - new_off, 3)} for w in json.load(open(P(s['timed'])))]
    vs = o.get('voiceSegments'); vs = json.loads(vs) if isinstance(vs, str) else (vs or [])
    o.pop('savedAt', None)
    audio_id = s.get('audio_id') or (o.get('audio') or {}).get('id', 'audio-' + o['id']).split('-r')[0] + f'-r{REV}'
    o.update({'title': title, 'notation': dedupe(json.load(open(P(s['notation'])))['notation']), 'tempo': target,
              'timeSignature': o.get('timeSignature', [4, 4]), 'audio': {'id': audio_id, 'offset': round(s['offset'] * k, 4)},
              'instruments': s.get('instruments', ['guitar']), 'packRev': REV, 'level': s.get('level', 2),
              'voiceSegments': [[conv(a), conv(b)] for a, b in vs]})
    for kk in ('flow', 'style', 'composer', 'string'):   # string : tout sur une corde (1 = la plus aiguë)
        if kk in s: o[kk] = s[kk]
    if tl: o['timedLyrics'] = tl
    else: o.pop('timedLyrics', None)
    songs.append({'song': o, 'instru': os.path.basename(mp3)})
    print(title, target, o['audio'], len(o['notation'].split(' | ')), 'mesures', len(tl), 'mots')

for l in cfg.get('loops', []):   # boucles d'apprentissage : un extrait, sans instru, tempo réduit
    o = dict(base.get(l['title']) or l['meta'])
    if 'string' in l: o['string'] = l['string']
    for kk in ('savedAt', 'audio', 'voiceSegments', 'timedLyrics'): o.pop(kk, None)
    bars = json.load(open(P(l['from'])))['notation'].split(' | ')
    a, b = l['bars']; loop = bars[a:b] * l.get('repeat', 2)
    o.update({'title': l['title'], 'notation': dedupe(' | '.join(loop)), 'tempo': l['tempo'], 'timeSignature': o.get('timeSignature', [4, 4]),
              'instruments': ['guitar'], 'packRev': REV, 'level': l.get('level', 1)})
    songs.append({'song': o})
    print(l['title'], l['tempo'], len(loop), 'mesures')

json.dump({'format': 'string-coach-pack', 'version': 1, 'songs': songs}, open(os.path.join(out, cfg.get('pack_name', 'mes-morceaux.pack.json')), 'w'), ensure_ascii=False)
