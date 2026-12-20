import sys, os, numpy as np, librosa
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ana import load, SR
y = load(sys.argv[1]); bpm = float(sys.argv[2])
oenv = librosa.onset.onset_strength(y=y, sr=SR, hop_length=512)
for tight in (100, 400):
    tempo, b = librosa.beat.beat_track(onset_envelope=oenv, sr=SR, hop_length=512, start_bpm=bpm, tightness=tight, units='time')
    iv = np.diff(b)
    print(tight, len(b), 'bpm local min/med/max', round(60/np.percentile(iv,95),1), round(60/np.median(iv),1), round(60/np.percentile(iv,5),1))
    # dérive : tempo par tranche de 30 s
    print('  ', [round(60/np.median(iv[(b[:-1]>=s)&(b[:-1]<s+30)]),1) for s in range(0,int(b[-1]),30) if ((b[:-1]>=s)&(b[:-1]<s+30)).sum()>4])
