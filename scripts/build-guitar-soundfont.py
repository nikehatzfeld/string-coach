#!/usr/bin/env python3
"""
Banque de sons de VRAIES guitares enregistrées (format SF3, échantillons Ogg Vorbis), chargée par-dessus
la banque générale quand on joue de la guitare.

    python3 -I scripts/build-guitar-soundfont.py <dossier des échantillons> public/soundfont/guitars.sf3

Échantillons : tonejs-instruments (N. Brosowsky), licence CC BY 3.0, d'après des enregistrements libres :
guitare acier = University of Iowa MIS, guitare électrique et basse = Karoryfer, nylon = Freesound #11573.
Le dossier contient guitar-acoustic/, guitar-electric/, guitar-nylon/, bass-electric/ (fichiers A2.ogg, Fs3.ogg…).

Presets General MIDI produits :
  24 nylon · 25 acier · 26 et 27 électrique claire · 28 électrique étouffée (palm mute)
  29 saturée (overdrive) · 30 distorsion · 33 et 34 basse électrique.
Les sons saturés sont obtenus à partir de la guitare électrique claire (saturation douce + filtre de baffle).
"""
import os
import struct
import subprocess
import sys

import numpy as np

SR = 32000
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi_of(name):
    """'Fs3' / 'As2' / 'C4' → numéro MIDI."""
    n = NOTE[name[0]] + (1 if name[1] == 's' else 0)
    return n + 12 * (int(name[-1]) + 1)


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def encode(x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    return subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', '-f', 'ogg', '-'],
        input=pcm, capture_output=True, check=True,
    ).stdout


def lp(x, hz):
    # Passe-bas ~2e ordre, phase nulle, appliqué par FFT.
    n = len(x)
    f = np.fft.rfftfreq(n * 2, 1 / SR)
    h = 1 / np.sqrt(1 + (f / hz) ** 4)  # ~ 2e ordre, phase nulle
    X = np.fft.rfft(np.concatenate([x, np.zeros(n)]))
    return np.fft.irfft(X * h)[:n].astype(np.float32)


def hp(x, hz):
    n = len(x)
    f = np.fft.rfftfreq(n * 2, 1 / SR)
    h = 1 / np.sqrt(1 + (hz / np.maximum(f, 1e-3)) ** 4)
    X = np.fft.rfft(np.concatenate([x, np.zeros(n)]))
    return np.fft.irfft(X * h)[:n].astype(np.float32)


def eq(x, curve):
    """Filtre à réponse en fréquence arbitraire (module, phase nulle), par FFT."""
    n = len(x)
    f = np.fft.rfftfreq(n * 2, 1 / SR)
    X = np.fft.rfft(np.concatenate([x, np.zeros(n)]))
    return np.fft.irfft(X * curve(np.maximum(f, 1e-3)))[:n].astype(np.float32)


def peak(f, f0, db, q):
    """Bosse (ou creux) en cloche, en gain linéaire."""
    g = 10 ** (db / 20)
    return 1 + (g - 1) / (1 + (q * (f / f0 - f0 / f)) ** 2)


def drive(x, gain, tone, scoop=0.0):
    """
    Chaîne d'ampli : pédale type « tube screamer » (bosse de médiums), deux étages de préampli
    à saturation asymétrique, baffle 4x12 (résonance basse, présence, coupure raide des aigus),
    puis une petite pièce (premières réflexions) pour l'air.
    """
    y = eq(x, lambda f: (1 / np.sqrt(1 + (110 / f) ** 4)) * peak(f, 720, 7, 0.8))
    y = y * gain
    y = np.tanh(y + 0.25) - np.tanh(0.25)          # étage 1 : asymétrique (harmoniques paires, chaleur)
    y = lp(y, 6500) * 2.5
    y = np.tanh(y)                                  # étage 2 : écrêtage plus franc
    cab = lambda f: (
        (1 / np.sqrt(1 + (75 / f) ** 8))
        * peak(f, 110, 4, 1.4)
        * peak(f, 420, -scoop, 0.9)
        * peak(f, 2600, 4, 1.2)
        * (1 / np.sqrt(1 + (f / tone) ** 10))
    )
    y = eq(y, cab)
    room = y.copy()
    for ms, g in ((11, 0.22), (17, 0.16), (29, 0.11), (41, 0.07)):
        d = int(SR * ms / 1000)
        room[d:] += g * y[:-d]
    return room


def shape(x, seconds, fade=0.25):
    """Coupe le silence initial, limite la durée, fondu de sortie, normalise."""
    idx = np.argmax(np.abs(x) > 0.01 * np.max(np.abs(x)))
    x = x[max(0, idx - 32):]
    n = min(len(x), int(seconds * SR))
    x = x[:n].copy()
    f = min(n, int(fade * SR))
    x[n - f:] *= np.linspace(1, 0, f) ** 2
    peak = np.max(np.abs(x)) or 1
    return x * (0.8 / peak)


def mute(x):
    """Étouffé (palm mute) : enveloppe courte et moins d'aigus."""
    n = min(len(x), int(0.45 * SR))
    env = np.exp(-np.arange(n) / (0.09 * SR))
    return lp(x[:n] * env, 2200)


class Bank:
    def __init__(self):
        self.smpl = bytearray()
        self.shdr = []  # (nom, début, fin, nb d'échantillons décodés, note de référence)
        self.instruments = []  # (nom, [(lo, hi, root, sample_index)], release)
        self.presets = []  # (nom, preset, instrument_index)

    def add_sample(self, name, x, root):
        data = encode(x)
        start = len(self.smpl)
        self.smpl += data
        self.shdr.append((name[:19], start, len(self.smpl), len(x), root))
        return len(self.shdr) - 1

    def add_instrument(self, name, samples, release=0.35, lo_limit=0, hi_limit=127):
        """samples : [(root, sample_index)] ; chaque échantillon couvre les notes jusqu'à mi-chemin des voisins."""
        samples = sorted(samples)
        zones = []
        for i, (root, si) in enumerate(samples):
            lo = lo_limit if i == 0 else (samples[i - 1][0] + root) // 2 + 1
            hi = hi_limit if i == len(samples) - 1 else (root + samples[i + 1][0]) // 2
            zones.append((lo, hi, root, si))
        self.instruments.append((name[:19], zones, release))
        return len(self.instruments) - 1

    def add_preset(self, name, number, inst):
        self.presets.append((name[:19], number, inst))

    def write(self, path):
        def chunk(cid, data):
            pad = b'\0' if len(data) & 1 else b''
            return cid + struct.pack('<I', len(data)) + data + pad

        def lst(kind, body):
            return chunk(b'LIST', kind + body)

        def zstr(s):
            b = s.encode('ascii') + b'\0'
            return b + (b'\0' if len(b) & 1 else b'')

        info = lst(b'INFO', chunk(b'ifil', struct.pack('<HH', 3, 1)) + chunk(b'isng', zstr('EMU8000')) + chunk(b'INAM', zstr('String Coach Guitars'))
                   + chunk(b'ICOP', zstr('Samples: tonejs-instruments, CC BY 3.0')))
        sdta = lst(b'sdta', chunk(b'smpl', bytes(self.smpl)))

        tc = lambda sec: int(round(1200 * np.log2(sec)))  # secondes → timecents
        phdr, pbag, pgen = b'', b'', b''
        bag = gen = 0
        for name, number, inst in self.presets:
            phdr += struct.pack('<20sHHHIII', name.encode(), number, 0, bag, 0, 0, 0)
            pbag += struct.pack('<HH', gen, 0)
            pgen += struct.pack('<HH', 41, inst)  # instrument
            bag += 1
            gen += 1
        phdr += struct.pack('<20sHHHIII', b'EOP', 0, 0, bag, 0, 0, 0)
        pbag += struct.pack('<HH', gen, 0)
        pgen += struct.pack('<HH', 0, 0)
        pmod = b'\0' * 10

        ihdr, ibag, igen = b'', b'', b''
        bag = gen = 0
        for name, zones, release in self.instruments:
            ihdr += struct.pack('<20sH', name.encode(), bag)
            for lo, hi, root, si in zones:
                ibag += struct.pack('<HH', gen, 0)
                gens = [
                    (43, lo | (hi << 8)),  # keyRange (doit être le premier)
                    (38, tc(release) & 0xFFFF),  # releaseVolEnv
                    (54, 0),  # sampleModes : pas de boucle
                    (58, root),  # overridingRootKey
                    (53, si),  # sampleID (doit être le dernier)
                ]
                for op, amt in gens:
                    igen += struct.pack('<HH', op, amt)
                gen += len(gens)
                bag += 1
        ihdr += struct.pack('<20sH', b'EOI', bag)
        ibag += struct.pack('<HH', gen, 0)
        igen += struct.pack('<HH', 0, 0)
        imod = b'\0' * 10

        shdr = b''
        for name, start, end, frames, root in self.shdr:
            # SF3 : début et fin en octets dans le bloc Ogg ; boucle en échantillons décodés (inutilisée ici).
            shdr += struct.pack('<20sIIIIIBbHH', name.encode(), start, end, max(0, frames - 64), max(1, frames - 32), SR, root, 0, 0, 0x11)
        shdr += struct.pack('<20sIIIIIBbHH', b'EOS', 0, 0, 0, 0, 0, 0, 0, 0, 0)

        pdta = lst(b'pdta', chunk(b'phdr', phdr) + chunk(b'pbag', pbag) + chunk(b'pmod', pmod) + chunk(b'pgen', pgen)
                   + chunk(b'inst', ihdr) + chunk(b'ibag', ibag) + chunk(b'imod', imod) + chunk(b'igen', igen) + chunk(b'shdr', shdr))
        body = b'sfbk' + info + sdta + pdta
        with open(path, 'wb') as f:
            f.write(b'RIFF' + struct.pack('<I', len(body)) + body)


def load(folder, step=1):
    files = sorted((midi_of(f[:-4]), f) for f in os.listdir(folder) if f.endswith('.ogg'))
    return [(m, decode(os.path.join(folder, f))) for m, f in files][::step]


def main(src, dst):
    b = Bank()
    # Acier : un échantillon sur deux suffit (tous les tons), 3,5 s.
    steel = [(m, b.add_sample(f'steel {m}', shape(x, 3.5), m)) for m, x in load(os.path.join(src, 'guitar-acoustic'), 2)]
    nylon = [(m, b.add_sample(f'nylon {m}', shape(x, 3.5), m)) for m, x in load(os.path.join(src, 'guitar-nylon'), 2)]
    el = load(os.path.join(src, 'guitar-electric'))
    clean = [(m, b.add_sample(f'clean {m}', shape(x, 3.0), m)) for m, x in el]
    muted = [(m, b.add_sample(f'mute {m}', shape(mute(x), 0.45, 0.1), m)) for m, x in el]
    over = [(m, b.add_sample(f'od {m}', shape(drive(shape(x, 3.5), 5, 5200), 3.5), m)) for m, x in el]
    dist = [(m, b.add_sample(f'dist {m}', shape(drive(shape(x, 3.5), 18, 4800, scoop=4), 3.5), m)) for m, x in el]
    bass = [(m, b.add_sample(f'bass {m}', shape(x, 2.5), m)) for m, x in load(os.path.join(src, 'bass-electric'))]

    i_nylon = b.add_instrument('Nylon', nylon, 0.4)
    i_steel = b.add_instrument('Steel', steel, 0.4)
    i_clean = b.add_instrument('Clean', clean, 0.3)
    i_mute = b.add_instrument('Muted', muted, 0.08)
    i_over = b.add_instrument('Overdrive', over, 0.15)
    i_dist = b.add_instrument('Distortion', dist, 0.15)
    i_bass = b.add_instrument('Bass', bass, 0.12)
    for name, num, inst in [('Nylon Guitar', 24, i_nylon), ('Steel Guitar', 25, i_steel), ('Jazz Guitar', 26, i_clean), ('Clean Guitar', 27, i_clean),
                            ('Muted Guitar', 28, i_mute), ('Overdrive Guitar', 29, i_over), ('Distortion Guitar', 30, i_dist),
                            ('Finger Bass', 33, i_bass), ('Pick Bass', 34, i_bass)]:
        b.add_preset(name, num, inst)
    b.write(dst)
    print(f'{dst}: {os.path.getsize(dst) / 1e6:.1f} Mo, {len(b.shdr)} échantillons')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
