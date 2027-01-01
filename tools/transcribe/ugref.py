# Tablature (texte UG) -> suites de hauteurs MIDI par bloc de 6 lignes, transposées.
import re, sys, json
OPEN = {'e': 64, 'B': 59, 'G': 55, 'D': 50, 'A': 45, 'E': 40}
def blocks(txt):
    lines = [l for l in txt.splitlines()]
    out, i = [], 0
    while i < len(lines):
        if re.match(r'^[eBGDAE]\|', lines[i]) and i + 5 < len(lines) and all(re.match(r'^[eBGDAE]\|', lines[i + k]) for k in range(6)):
            rows = lines[i:i + 6]
            W = max(len(r) for r in rows)
            seq, c = [], 2
            while c < W:
                hit = None
                for r in rows:
                    m = re.match(r'\d+', r[c:]) if c < len(r) else None
                    if m:
                        hit = (OPEN[r[0]] + int(m.group(0)), len(m.group(0)))
                        break
                if hit:
                    seq.append(hit[0]); c += hit[1]
                else:
                    c += 1
            out.append(seq); i += 6
        else:
            i += 1
    return out
if __name__ == '__main__':
    t = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    print(json.dumps([[m + t for m in b] for b in blocks(open(sys.argv[1]).read())]))
