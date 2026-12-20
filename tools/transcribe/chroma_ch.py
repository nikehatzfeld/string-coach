import librosa,numpy as np
N='C C# D D# E F F# G G# A A# B'.split()
def tmpl(name):
    r=name.rstrip('m5').replace('m',''); minor=name.endswith('m') and not name.endswith('5')
    p=N.index(name[:2] if len(name)>1 and name[1]=='#' else name[0])
    iv=[0,7] if name.endswith('5') else ([0,3,7] if minor else [0,4,7])
    v=np.zeros(12); v[[(p+i)%12 for i in iv]]=1; v[p]+=0.5; return v/np.linalg.norm(v)
def bar_chords(path, offset, per, nbars, cands, beats=4, tuning=None):
    y,sr=librosa.load(path,sr=22050)
    C=librosa.feature.chroma_cqt(y=y,sr=sr,hop_length=512,tuning=tuning); t=librosa.times_like(C[0],sr=sr,hop_length=512)
    T={c:tmpl(c) for c in cands}; out=[]
    for b in range(nbars):
        a=offset+b*beats*per; s=(t>=a)&(t<a+beats*per)
        if not s.any(): out.append((None,0)); continue
        e=C[:,s].mean(1); e=e/ (np.linalg.norm(e)+1e-9)
        sc={c:float(e@T[c]) for c in cands}; best=max(sc,key=sc.get); out.append((best,sc[best]))
    return out
