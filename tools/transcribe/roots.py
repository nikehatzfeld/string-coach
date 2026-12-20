import os
import re,sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tokfix import parse
def halves(bar):
    """racine dominante (classe de hauteur) de chaque demi-mesure, None si silence"""
    toks=parse(bar); out=[]
    for h in (0,8):
        cnt={}; cur=None
        for n,d,ch,pos in toks:
            if n not in('r','-'): cur=re.match(r'[A-G]#?',n).group(0)
            if h<=pos<h+8 and n!='r' and cur: cnt[cur]=cnt.get(cur,0)+1
        out.append(max(cnt,key=cnt.get) if cnt else None)
    return out
