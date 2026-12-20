import sys, os, numpy as np, librosa
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ana import load, SR
y = load(sys.argv[1]); hop=128
env = librosa.onset.onset_strength(y=librosa.effects.percussive(y), sr=SR, hop_length=hop); env/=env.max()
dur=len(y)/SR
for bpm in np.arange(float(sys.argv[2])-1.5, float(sys.argv[2])+1.5, 0.1):
    p=60/bpm; best=0
    for off in np.arange(0,p,0.004):
        tt=off+p*np.arange(int((dur-1)/p)); fr=np.round(tt*SR/hop).astype(int)
        best=max(best, env[fr].mean())
    print(round(bpm,2), round(best,4))
