/// <reference lib="webworker" />
/**
 * Calculs lourds hors du fil de l'interface : notes (Basic Pitch, TF.js) et paroles (Whisper,
 * transformers.js). Sans ce worker, la page gèle pendant plusieurs minutes et le navigateur peut
 * la déclarer « ne répond pas ». Le décodage audio reste sur la page (AudioContext n'existe pas ici).
 */
import type { TNote } from './transcribe';
import type { AsrLang, Word } from './lyrics-asr';

type Req = { id: number; kind: 'pitch'; data: Float32Array; modelUrl: string } | { id: number; kind: 'asr'; data: Float32Array; lang: AsrLang };

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const progress = (id: number, p: number, msg: string) => post({ id, type: 'progress', p, msg });

// Modèles chargés une fois, réutilisés d'un morceau à l'autre (lot).
let bpModel: unknown = null;
let asr: ((a: Float32Array, o: Record<string, unknown>) => Promise<unknown>) | null = null;

// TF.js WebGL teste « !window » : dans un worker, cela lève une erreur et l'attente GPU ne se termine
// jamais. Une variable « window » définie mais vide lui fait prendre le simple setTimeout ; un test
// « typeof window » donne toujours « undefined ».
(globalThis as { window?: unknown }).window = undefined;

async function pitch(id: number, data: Float32Array, modelUrl: string): Promise<TNote[]> {
  progress(id, 0, 'Chargement du modèle de notes…');
  const tf = await import('@tensorflow/tfjs');
  // Backend : WebGL (OffscreenCanvas) s'il calcule vraiment, sinon processeur. Un essai minuscule évite
  // de rester bloqué sur un WebGL de secours qui ne répond pas.
  const ok = async (name: string) => {
    try {
      if (!(await tf.setBackend(name))) return false;
      await tf.ready();
      const t = tf.tensor1d([1, 2, 3]).square().sum();
      const probe = t.data();
      const v = await Promise.race([probe, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
      return v !== null && (v as Float32Array)[0] === 14;
    } catch {
      return false;
    }
  };
  if (!(await ok('webgl'))) await ok('cpu');
  console.info(`[notes] calcul sur ${tf.getBackend()}`);
  progress(id, 0, `Chargement du modèle de notes (${tf.getBackend()})…`);
  const bp = await import('@spotify/basic-pitch');
  bpModel ??= new bp.BasicPitch(modelUrl);
  const model = bpModel as InstanceType<typeof bp.BasicPitch>;
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  await model.evaluateModel(
    data,
    (f, o, c) => {
      frames.push(...f);
      onsets.push(...o);
      contours.push(...c);
    },
    (p) => progress(id, p, `Analyse des notes : ${Math.round(p * 100)} %`),
  );
  const ev = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours, bp.outputToNotesPoly(frames, onsets, 0.5, 0.3, 8)));
  return ev.map((n) => ({ start: n.startTimeSeconds, dur: n.durationSeconds, midi: n.pitchMidi, amp: n.amplitude }));
}

const MODEL = 'onnx-community/whisper-base_timestamped';

async function loadAsr(id: number): Promise<NonNullable<typeof asr>> {
  if (asr) return asr;
  progress(id, 0, 'Chargement de la reconnaissance des paroles (une seule fois, ~80 Mo)…');
  const { pipeline } = await import('@huggingface/transformers');
  const files = new Map<string, number>();
  const progress_callback = (e: { status?: string; file?: string; progress?: number }) => {
    if (e.status !== 'progress' || !e.file) return;
    files.set(e.file, e.progress ?? 0);
    const avg = [...files.values()].reduce((a, b) => a + b, 0) / files.size;
    progress(id, avg / 200, `Téléchargement du modèle de paroles : ${Math.round(avg)} %`);
  };
  const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } };
  let gpu = false;
  try {
    gpu = !!(await nav.gpu?.requestAdapter());
  } catch {
    gpu = false;
  }
  // WebGPU : encodeur en fp32 (q8 y est lent ou instable), décodeur quantifié. Processeur : q8 partout.
  const make = (device: 'webgpu' | 'wasm') =>
    pipeline('automatic-speech-recognition', MODEL, {
      device,
      dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
      progress_callback,
    } as Record<string, unknown>);
  let p;
  try {
    p = await make(gpu ? 'webgpu' : 'wasm');
  } catch (e) {
    if (!gpu) throw e;
    p = await make('wasm');
  }
  asr = p as unknown as NonNullable<typeof asr>;
  return asr;
}

async function recognize(id: number, data: Float32Array, lang: AsrLang): Promise<Word[]> {
  const run = await loadAsr(id);
  // Par tranches de 30 s pour suivre l'avancement (le pipeline ne donne aucun retour sinon).
  const rate = 16000;
  const step = 30 * rate;
  const words: Word[] = [];
  for (let off = 0; off < data.length; off += step) {
    progress(id, 0.5 + (0.5 * off) / data.length, `Écoute des paroles : ${Math.round((100 * off) / data.length)} %`);
    const part = data.subarray(off, Math.min(data.length, off + step));
    // Tranche quasi silencieuse (intro, solo) : rien à reconnaître.
    let e = 0;
    for (let i = 0; i < part.length; i += 16) e += part[i] * part[i];
    if (e / (part.length / 16) < 1e-6) continue;
    const out = (await run(part, {
      ...(lang === 'auto' ? {} : { language: lang === 'fr' ? 'french' : 'english' }),
      task: 'transcribe',
      return_timestamps: 'word',
    })) as { chunks?: { text: string; timestamp: [number, number | null] }[] };
    const t0 = off / rate;
    for (const c of out.chunks ?? []) {
      const text = c.text.trim();
      // « ... », « ♪ » : Whisper sur un passage sans voix.
      if (!/[\p{L}\p{N}]/u.test(text) || !Number.isFinite(c.timestamp[0])) continue;
      words.push({ text, start: t0 + c.timestamp[0], end: t0 + (c.timestamp[1] ?? c.timestamp[0] + 0.3) });
    }
  }
  progress(id, 1, 'Paroles reconnues');
  return words;
}

self.onmessage = async (e: MessageEvent<Req>) => {
  const r = e.data;
  try {
    const result = r.kind === 'pitch' ? await pitch(r.id, r.data, r.modelUrl) : await recognize(r.id, r.data, r.lang);
    post({ id: r.id, type: 'done', result });
  } catch (err) {
    post({ id: r.id, type: 'error', message: (err as Error)?.message || String(err) });
  }
};
