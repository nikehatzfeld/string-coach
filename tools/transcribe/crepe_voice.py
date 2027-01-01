# Suivi de hauteur de la voix isolée (CREPE « tiny », rapide sur CPU) : warp/<clé>/f0.npz pour mel.py.
# Usage : python crepe_voice.py <clé> [<clé>…]   (pip install torchcrepe)
import sys, numpy as np, soundfile as sf, librosa, torch, torchcrepe, os
torch.set_num_threads(4)
for k in sys.argv[1:]:
    out = f'warp/{k}/f0.npz'
    if os.path.exists(out): continue
    y, sr = sf.read(f'warp/{k}/vocals.wav'); y = y.mean(1) if y.ndim > 1 else y
    y = librosa.resample(y, orig_sr=sr, target_sr=16000).astype(np.float32)
    x = torch.from_numpy(y)[None]
    f0, per = torchcrepe.predict(x, 16000, 160, 60, 1000, 'tiny', batch_size=1024, device='cpu', return_periodicity=True, decoder=torchcrepe.decode.viterbi)
    per = torchcrepe.filter.median(per, 3)
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=160)[0]
    np.savez(out, f0=f0[0].numpy(), per=per[0].numpy(), rms=rms[:f0.shape[1]])
    print(k, 'ok', flush=True)
