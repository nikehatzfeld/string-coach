"""Briques d'arrangement : de la grille d'accords (ou d'un riff de référence) à une partie guitare jouable."""
import re
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
def tok_note(m): return f"{NAMES[m % 12]}{m // 12 - 1}"

# Formes ouvertes simples (midi), jouables en 1re position.
SHAPES = {
    'E': [40, 47, 52, 56], 'Em': [40, 47, 52, 55], 'A': [45, 52, 57, 61], 'Am': [45, 52, 57, 60],
    'D': [50, 57, 62, 66], 'Dm': [50, 57, 62, 65], 'G': [43, 50, 55, 59], 'C': [48, 52, 55, 60],
    'Bm': [47, 54, 59, 62], 'B': [47, 54, 59, 63], 'F#m': [42, 49, 54, 57], 'C#m': [49, 56, 61, 64],
    'G#': [44, 51, 56, 60], 'F': [41, 48, 53, 57],
}

def arpeggio_bars(chords_per_bar, idx=(0, 1, 2, 3, 2, 1, 2, 3), shapes=SHAPES):
    """Une mesure 4/4 en croches par accord. chords_per_bar : liste d'accords (1 par mesure) ou de paires (2 par mesure)."""
    bars = []
    for c in chords_per_bar:
        halves = c if isinstance(c, (list, tuple)) else [c]
        k = idx if len(halves) == 1 else idx[:4]
        toks = []
        for h in halves:
            if h is None: toks.append('r:' + ('1' if len(halves) == 1 else '2')); continue
            s = shapes[h]
            toks += [f"{tok_note(s[j])}:8" + (f"@{h}" if i == 0 else '') for i, j in enumerate(k)]
        bars.append(' '.join(toks))
    return bars

def dedupe(notation):
    """Retire un accord répété dans la même mesure (l'affichage reste lisible)."""
    out = []
    for bar in notation.split(' | '):
        seen = None; toks = []
        for tk in bar.split():
            m = re.match(r'(.*)@(\S+)$', tk)
            if m:
                if m.group(2) == seen: tk = m.group(1)
                else: seen = m.group(2)
            toks.append(tk)
        out.append(' '.join(toks))
    return ' | '.join(out)
