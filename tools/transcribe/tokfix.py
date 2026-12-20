import re
DUR={'1':16,'2':8,'4':4,'8':2,'16':1}
def parse(bar):
    out=[];pos=0
    for t in bar.split():
        m=re.match(r'([^:]+):(\d+)(\.?)(?:@(\S+))?',t); n,d,dot,ch=m.groups()
        L=DUR[d]*(1.5 if dot else 1); out.append([n,d+dot,ch,pos]); pos+=L
    return out
def relabel(bar, namer):
    toks=parse(bar); cur=None; res=[]
    for n,d,ch,pos in toks:
        if n not in ('r','-'): cur=n
        lab=None
        if pos in (0,8):
            # note au temps ou la suivante
            nxt=n if n not in ('r','-') else (cur if n=='-' else next((x[0] for x in toks if x[3]>pos and x[0] not in('r','-')),cur))
            lab=namer(nxt) if nxt else None
        res.append(f"{n}:{d}"+(f"@{lab}" if lab else ''))
    # supprime un label identique au précédent dans la mesure
    s=' '.join(res); labs=re.findall(r'@(\S+)',s)
    if len(labs)==2 and labs[0]==labs[1]:
        i=s.rfind('@'+labs[1]); s=s[:i]+s[i+len(labs[1])+1:]
    return s
