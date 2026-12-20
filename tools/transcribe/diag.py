import sys, json, numpy as np
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import P
from ana import load, notes_from
from build import onsets_grid, unit_seq, seq_dist
cfg=json.load(open(sys.argv[1])); g=json.load(open(P(cfg['grid']))); per=60/g['bpm']; t0=g['t0']%per
stem=sum(load(P(p)) for p in cfg['stems']); f0,vp,times,ons,rms=notes_from(stem)
nb=int((len(stem)/22050-t0)/(per*4))-1
ev,snd=onsets_grid(per,t0,0,f0,vp,times,ons,rms,nb*16)
R=[(n[0],n[1]) for n in cfg['riffs'][0]['notes']]
line=[]
for u in range(nb//2):
    best=min(((seq_dist(unit_seq(ev,u*32+s,32),R,32),s) for s in range(-16,16)), key=lambda x:x[0])
    line.append(f"{u}:{best[1]}({best[0]:.2f})" if best[0]<0.5 else f"{u}:-")
print(' '.join(line))
