import type { TNote } from './transcribe';
import type { AsrLang, Word } from './lyrics-asr';

/** Accès au worker de calcul (ml-worker.ts) : une file de requêtes, avancement relayé, annulation. */
type Progress = (p: number, msg: string) => void;
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress: Progress };

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();

function get(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./ml-worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; type: string; p?: number; msg?: string; result?: unknown; message?: string }>) => {
    const m = e.data;
    const job = pending.get(m.id);
    if (!job) return;
    if (m.type === 'progress') job.onProgress(m.p ?? 0, m.msg ?? '');
    else {
      pending.delete(m.id);
      if (m.type === 'done') job.resolve(m.result);
      else job.reject(new Error(m.message || 'erreur du calcul'));
    }
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || 'le calcul a planté (mémoire ?)');
    pending.forEach((j) => j.reject(err));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function call<T>(msg: Record<string, unknown>, data: Float32Array, onProgress: Progress): Promise<T> {
  const id = ++seq;
  // Copie transférée : l'original reste utilisable par la page.
  const copy = data.slice();
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
    get().postMessage({ ...msg, id, data: copy }, [copy.buffer]);
  });
}

export function pitchInWorker(data: Float32Array, onProgress: Progress): Promise<TNote[]> {
  const modelUrl = new URL(`${import.meta.env.BASE_URL}basic-pitch/model.json`, location.href).href;
  return call<TNote[]>({ kind: 'pitch', modelUrl }, data, onProgress);
}

export function asrInWorker(data: Float32Array, lang: AsrLang, onProgress: Progress): Promise<Word[]> {
  return call<Word[]>({ kind: 'asr', lang }, data, onProgress);
}

/** Arrête net le calcul en cours (bouton Annuler) ; les modèles seront rechargés à la prochaine analyse. */
export function cancelWorker(): void {
  const err = new Error('annulé');
  pending.forEach((j) => j.reject(err));
  pending.clear();
  worker?.terminate();
  worker = null;
}
