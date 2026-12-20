import type { Song } from '../songs/alphatex';
import { estimateTempo, transcribeSong, type TranscribeResult } from '../practice/transcribe';
import { deleteAudio, saveAudio } from '../state/audio-store';
import { alignLyrics, syllabifyLyrics } from '../practice/karaoke';
import { recognizeWords, wordsToText, type AsrLang, type Word } from '../practice/lyrics-asr';
import { cancelWorker } from '../practice/ml-client';
import { buildSong, isLrc, lrcToTimedSyllables, pairFiles, type BulkItem } from '../practice/song-builder';
import { deleteUserSong, saveUserSong, userSongs } from '../state/user-songs';
import { readPack } from '../state/pack';
import { esc } from './dom';

const LYR = /\.(txt|lrc)$/i;

/** Fenêtre de transcription : fichier audio/vidéo → partition personnelle (gardée sur l'appareil). */
export function openTranscriber(onOpen: (song: Song) => void, onChange: () => void, onShowMine?: () => void): void {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  const list = () =>
    userSongs()
      .map((s) => `<li><span><button class="ghost" data-open="${esc(s.id)}">▶ ${esc(s.title)}</button> <small class="muted">${s.audio ? '🎶 instru' : '🔇 sans instru'} · ${s.timedLyrics?.length ? `🎤 ${s.timedLyrics.length} syllabes` : '⚠️ sans paroles'}</small></span> <span><button class="ghost" data-flow="${esc(s.id)}" aria-pressed="${!!s.flow}" title="Rap / parlé : au micro, seul le rythme compte (clic pour basculer)">${s.flow ? '🎤 Rap' : '🎵 Chant'}</button><button class="ghost" data-lyr="${esc(s.id)}" title="Ajouter ou modifier les paroles">✏️ Paroles</button><button class="ghost" data-del="${esc(s.id)}" aria-label="Supprimer">🗑</button></span></li>`)
      .join('');
  back.innerHTML = `
    <div class="modal tr-modal" role="dialog" aria-label="Transcrire un enregistrement">
      <h2>🎧 Transcrire un morceau</h2>
      <p class="hint">Charge un morceau que tu possèdes (mp3, m4a, wav, mp4…). L'app retire la voix pour en faire une <strong>instru</strong> et transcrit la <strong>mélodie chantée</strong>. Tout se passe dans ton navigateur et reste sur cet appareil.</p>
      <label class="tr-row">Morceau complet <input id="trFile" type="file" accept="audio/*,video/*" /></label>
      <details class="tr-adv"><summary>Meilleure qualité : j'ai déjà les pistes séparées (voix / instru)</summary>
        <p class="hint">Sépare d'abord le morceau avec un outil dédié (vocalremover.org, lalal.ai, Moises, ou Demucs sur ton PC), puis charge les deux pistes ici.</p>
        <label class="tr-row">Voix seule <input id="trVoice" type="file" accept="audio/*" /></label>
        <label class="tr-row">Instru seule <input id="trInstru" type="file" accept="audio/*" /></label>
      </details>
      <label class="tr-row">Titre <input id="trTitle" placeholder="Mon morceau" /></label>
      <label class="tr-row"><input id="trAsr" type="checkbox" checked /> Reconnaître les paroles s'il n'y en a pas <select id="trLang"><option value="fr">français</option><option value="en">anglais</option><option value="auto">auto</option></select></label>
      <label class="tr-col">Paroles : colle-les (une ligne par vers), charge un fichier .txt / .lrc, ou laisse vide pour la reconnaissance automatique <textarea id="trLyrics" rows="5" placeholder="Les paroles apparaîtront ici…"></textarea></label>
      <label class="tr-row">Fichier de paroles <input id="trLyrFile" type="file" accept=".txt,.lrc,text/plain" /></label>
      <label class="tr-row"><input id="trChords" type="checkbox" checked /> Ajouter les accords (accompagnement, guitare)</label>
      <label class="tr-row" title="Pour le rap ou le chant parlé : au micro, seul le placement des syllabes est jugé, pas la justesse"><input id="trFlow" type="checkbox" /> 🎤 Rap / parlé : seul le rythme compte</label>
      <details class="tr-adv" id="trBulkBox"><summary>📦 Plusieurs morceaux d'un coup</summary>
        <p class="hint">Sélectionne plusieurs fichiers audio et, si tu les as, leurs paroles en <strong>.txt</strong> ou <strong>.lrc</strong> portant le même nom (« Titre.mp3 » + « Titre.lrc »). Pistes déjà séparées (script PC) : « Titre.voix.mp3 » + « Titre.instru.mp3 » + « Titre.lrc ». Sans fichier de paroles, elles sont reconnues automatiquement (case ci-dessus). Les morceaux sont traités l'un après l'autre et enregistrés dès qu'ils sont prêts (tempo détecté, 4/4) : laisse l'onglet ouvert.</p>
        <label class="tr-row">Fichiers <input id="trBulk" type="file" multiple accept="audio/*,video/*,.txt,.lrc,text/plain" /></label>
        <ul id="trQueue" class="tr-list"></ul>
        <div class="modal-actions"><button id="trBulkGo" class="primary" disabled>📦 Tout analyser</button></div>
      </details>
      <details class="tr-adv" id="trPackBox"><summary>📥 Importer un pack prêt (partitions + instrus)</summary>
        <p class="hint">Un fichier <strong>.json</strong> « pack String Coach » et ses instrus (.mp3) : sélectionne-les <strong>tous d'un coup</strong>. Les morceaux sont aussitôt jouables, sans nouvelle analyse.</p>
        <label class="tr-row">Fichiers <input id="trPack" type="file" multiple accept=".json,application/json,audio/*" /></label>
        <p id="trPackMsg" class="muted"></p>
      </details>
      <div class="mic-meter big"><span class="lvl" id="trBar"></span></div>
      <div id="trSaved" class="tr-saved" hidden></div>
      <p id="trMsg" class="muted">Les 5 premières minutes sont analysées. Le calcul tourne en arrière-plan : la page reste utilisable.</p>
      <div id="trResult" hidden>
        <label class="tr-row">Tempo détecté <input id="trBpm" type="number" min="40" max="220" /> BPM</label>
        <label class="tr-row">Mesure <select id="trTs"><option value="4,4">4/4</option><option value="3,4">3/4</option><option value="6,8">6/8</option><option value="2,4">2/4</option></select></label>
      </div>
      <div class="modal-actions"><button id="trGo" class="primary" disabled>Analyser</button><button id="trStop" hidden>⏹ Annuler</button><button id="trSave" hidden>💾 Appliquer le tempo et ouvrir</button><button id="trClose" class="ghost">Fermer</button></div>
      <h3>Mes transcriptions</h3><ul id="trList" class="tr-list">${list() || '<li class="muted">aucune</li>'}</ul>
    </div>`;
  document.body.appendChild(back);
  const q = <T extends HTMLElement>(id: string) => back.querySelector<T>(`#${id}`)!;
  let res: TranscribeResult | null = null;
  let words: Word[] = [];
  let recognized = '';
  let busy = false;
  let cancelled = false;
  /** Morceau déjà enregistré automatiquement après l'analyse (id + id de l'instru), mis à jour ensuite. */
  let saved: { id: string; audioId?: string } | null = null;
  // Recharger / fermer l'onglet pendant un calcul le perd : le navigateur demande confirmation.
  const guard = (e: BeforeUnloadEvent) => {
    if (!busy) return;
    e.preventDefault();
    e.returnValue = '';
  };
  addEventListener('beforeunload', guard);
  const close = () => {
    removeEventListener('beforeunload', guard);
    back.remove();
  };
  /** Demande un stockage persistant ; renvoie un avertissement si les données risquent d'être effacées. */
  const persistWarning = async (): Promise<string> => {
    try {
      const st = navigator.storage;
      if (!st?.persist) return '';
      if ((await st.persisted()) || (await st.persist())) return '';
      const est = await st.estimate?.();
      // Quota très faible : typique de la navigation privée (tout est effacé à la fermeture).
      if (est?.quota && est.quota < 200 * 1024 * 1024) return '⚠️ Navigation privée probable : le morceau sera effacé à la fermeture du navigateur. Ouvre l’app dans une fenêtre normale pour le garder.';
      return '';
    } catch {
      return '';
    }
  };
  /** Bandeau de confirmation après enregistrement, avec accès direct au morceau. */
  const showSaved = async (song: Song, extra = '') => {
    const ok = userSongs().some((x) => x.id === song.id);
    const box = q('trSaved');
    box.hidden = false;
    if (!ok) {
      box.className = 'tr-saved warn';
      box.innerHTML = '❌ Le morceau n’a pas pu être enregistré sur cet appareil (stockage plein ou bloqué). Supprime une ancienne transcription puis réessaie.';
      return;
    }
    const warn = await persistWarning();
    const n = song.timedLyrics?.length ?? 0;
    const detail = `${song.audio ? '🎶 Instru : oui' : '🔇 Instru : non (fichier mono ou voix non séparable)'} · ${n ? `🎤 Paroles : ${n} syllabes` : '⚠️ Paroles : aucune, ajoute-les (cadre Paroles ou ✏️ Paroles)'}`;
    box.className = `tr-saved${warn || !n ? ' warn' : ''}`;
    box.innerHTML = `<strong>✅ « ${esc(song.title)} » est enregistré dans « Mes morceaux ».</strong> Il reste disponible après un rechargement de la page.<br>${esc(detail)}${extra ? ` ${esc(extra)}` : ''}${warn ? `<br>${esc(warn)}` : ''}
      <div class="modal-actions"><button class="primary" data-saved-open>▶ Ouvrir</button>${onShowMine ? '<button data-saved-lib>📚 Voir dans la bibliothèque</button>' : ''}</div>`;
    box.querySelector('[data-saved-open]')!.addEventListener('click', () => {
      const s = userSongs().find((x) => x.id === song.id);
      close();
      if (s) onOpen(s);
    });
    box.querySelector('[data-saved-lib]')?.addEventListener('click', () => {
      close();
      onShowMine?.();
    });
  };
  const pick = (id: string) => q<HTMLInputElement>(id).files?.[0];
  const show = (p: number, msg: string, prefix = '') => {
    q('trBar').style.width = `${Math.round(p * 100)}%`;
    q('trMsg').textContent = prefix + msg;
  };
  const setBusy = (b: boolean) => {
    busy = b;
    cancelled = false;
    q('trStop').hidden = !b;
    q<HTMLButtonElement>('trGo').disabled = b || !(pick('trFile') ?? pick('trVoice'));
    q<HTMLButtonElement>('trBulkGo').disabled = b || !queue.length;
  };
  // Empêche la mise en veille de l'écran pendant un long calcul (sinon le navigateur ralentit l'onglet).
  let lock: { release(): Promise<void> } | null = null;
  const wake = async (on: boolean) => {
    try {
      if (on) lock = await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null;
      else await lock?.release();
    } catch {
      /* pas de wake lock : sans gravité */
    }
    if (!on) lock = null;
  };
  const refresh = () => {
    const f = pick('trFile') ?? pick('trVoice');
    q<HTMLButtonElement>('trGo').disabled = busy || !f;
    if (f && !q<HTMLInputElement>('trTitle').value) q<HTMLInputElement>('trTitle').value = f.name.replace(/\.[^.]+$/, '');
  };
  ['trFile', 'trVoice', 'trInstru'].forEach((id) => q(id).addEventListener('change', refresh));
  q('trLyrFile').addEventListener('change', async () => {
    const f = pick('trLyrFile');
    if (f) q<HTMLTextAreaElement>('trLyrics').value = await f.text();
  });
  q('trStop').addEventListener('click', () => {
    cancelled = true;
    cancelWorker();
  });

  /** Analyse d'un morceau : notes + instru, puis paroles reconnues si aucune n'est fournie. */
  const analyse = async (files: { mix?: File; voice?: File; instru?: File }, lyrics: string, prefix: string) => {
    const r = await transcribeSong(files, (p, msg) => show(p, msg, prefix));
    if (!r.notes.length) throw new Error('aucune note trouvée');
    let w: Word[] = [];
    let rec = '';
    let asrError = '';
    if (q<HTMLInputElement>('trAsr').checked && !lyrics.trim() && !cancelled) {
      try {
        w = await recognizeWords(r.voice16k, q<HTMLSelectElement>('trLang').value as AsrLang, (p, msg) => show(p, msg, prefix));
        rec = wordsToText(w);
      } catch (e) {
        if (cancelled) throw e;
        asrError = (e as Error).message || String(e);
        console.error('Reconnaissance des paroles', e);
      }
    }
    return { r, w, rec, asrError };
  };
  const errText = (e: unknown) => {
    const msg = String((e as Error).message || e);
    return /dynamically imported module|Importing a module script failed/i.test(msg) ? 'app mise à jour pendant que la page était ouverte : recharge la page (Ctrl+Maj+R)' : msg;
  };
  const store = async (song: Song, instru: Blob | null) => {
    if (song.audio && instru) await saveAudio(song.audio.id, instru);
    saveUserSong(song);
  };

  q('trPack').addEventListener('change', async () => {
    const files = [...(q<HTMLInputElement>('trPack').files ?? [])];
    const msg = (t: string) => (q('trPackMsg').textContent = t);
    const js = files.find((f) => /\.json$/i.test(f.name));
    if (!js) return msg('Il manque le fichier .json du pack : sélectionne-le avec les mp3.');
    try {
      const entries = readPack(JSON.parse(await js.text()));
      const missing: string[] = [];
      for (const e of entries) {
        const f = e.instru ? files.find((x) => x.name === e.instru) : undefined;
        if (e.instru && !f) missing.push(e.instru);
        const song = f ? e.song : { ...e.song, audio: undefined };
        await store(song, f ?? null);
      }
      q('trList').innerHTML = list() || '<li class="muted">aucune</li>';
      msg(`✅ ${entries.length} morceau(x) importé(s), dans « Mes morceaux ».${missing.length ? ` Instru manquante : ${missing.join(', ')} (resélectionne le pack avec ces fichiers).` : ''}`);
      onChange();
    } catch (e) {
      msg(`❌ ${(e as Error).message}`);
    }
  });

  q('trGo').addEventListener('click', async () => {
    const files = { mix: pick('trFile'), voice: pick('trVoice'), instru: pick('trInstru') };
    if (!files.mix && !files.voice) return;
    setBusy(true);
    void wake(true);
    saved = null;
    q('trSaved').hidden = true;
    q('trSave').hidden = true;
    try {
      const out = await analyse(files, q<HTMLTextAreaElement>('trLyrics').value, '');
      res = out.r;
      words = out.w;
      recognized = out.rec;
      if (recognized) q<HTMLTextAreaElement>('trLyrics').value = recognized;
      q<HTMLInputElement>('trBpm').value = String(estimateTempo(res.notes));
      q('trResult').hidden = false;
      q('trSave').hidden = false;
      const instruMsg = res.instru
        ? res.computedInstru
          ? ' Instru créée en retirant la voix (il peut rester un peu de voix : pour mieux, utilise des pistes séparées).'
          : ' Instru chargée.'
        : res.mono
          ? ' Fichier mono : impossible de retirer la voix, pas d’instru.'
          : '';
      const asked = q<HTMLInputElement>('trAsr').checked && !q<HTMLTextAreaElement>('trLyrics').value.trim();
      const lyrMsg = out.asrError
        ? ` Paroles non reconnues (${out.asrError}) : colle-les à la main.`
        : words.length
          ? ` ${words.length} mots de paroles reconnus (relis-les et corrige si besoin).`
          : asked
            ? ' Aucune parole reconnue (voix trop couverte par la musique) : colle-les dans le cadre Paroles puis « Appliquer », ou plus tard avec ✏️ Paroles.'
            : '';
      // Enregistrement automatique : rien n'est perdu si la fenêtre est fermée ou la page rechargée.
      const song = makeSong();
      if (!song.notation) throw new Error('pas de mélodie exploitable');
      try {
        await store(song, res.instru);
        saved = { id: song.id, audioId: song.audio?.id };
        onChange();
        q('trList').innerHTML = list() || '<li class="muted">aucune</li>';
      } catch {
        /* signalé par showSaved */
      }
      await showSaved(song);
      show(1, `${res.notes.length} notes trouvées.${instruMsg}${lyrMsg} Si le tempo semble faux (double ou moitié), corrige-le puis « Appliquer le tempo et ouvrir ».`);
    } catch (e) {
      q('trSaved').hidden = true;
      show(0, cancelled ? 'Analyse annulée.' : `Analyse impossible : ${errText(e)}. Essaie un autre fichier (mp3, wav, m4a).`);
    } finally {
      setBusy(false);
      void wake(false);
    }
  });
  /** Construit le morceau à partir de l'analyse et des réglages affichés (même id une fois enregistré). */
  const makeSong = (): Song => {
    const ts = q<HTMLSelectElement>('trTs').value.split(',').map(Number) as [number, number];
    const song = buildSong(res!, {
      title: q<HTMLInputElement>('trTitle').value,
      bpm: Number(q<HTMLInputElement>('trBpm').value) || undefined,
      ts,
      chords: q<HTMLInputElement>('trChords').checked,
      lyrics: q<HTMLTextAreaElement>('trLyrics').value,
      words,
      recognized,
      audioId: res!.instru ? saved?.audioId ?? `audio-${Date.now()}` : undefined,
      flow: q<HTMLInputElement>('trFlow').checked,
    });
    if (saved) song.id = saved.id;
    return song;
  };
  q('trSave').addEventListener('click', async () => {
    if (!res) return;
    const song = makeSong();
    if (!song.notation) return void show(0, 'Pas de mélodie exploitable.');
    try {
      // L'instru est déjà stockée si le morceau a été enregistré automatiquement.
      if (saved && song.audio?.id === saved.audioId) saveUserSong(song);
      else await store(song, res.instru);
    } catch {
      return void show(0, 'Stockage plein : supprime une ancienne transcription.');
    }
    close();
    onOpen(song);
  });

  // Lot : file d'attente traitée morceau par morceau, chaque réussite enregistrée aussitôt.
  let queue: (BulkItem<File> & { state: string })[] = [];
  const drawQueue = () => {
    q('trQueue').innerHTML = queue
      .map((x) => {
        const parts = [x.mix ? '' : x.instru ? 'voix + instru' : 'voix', x.lyrics ? `paroles ${x.lyrics.name.split('.').pop()}` : ''].filter(Boolean).join(', ');
        return `<li><span>${esc(x.title)}${parts ? ` <span class="muted">(${esc(parts)})</span>` : ''}</span> <span class="muted">${esc(x.state)}</span></li>`;
      })
      .join('');
  };
  q('trBulk').addEventListener('change', () => {
    const files = [...(q<HTMLInputElement>('trBulk').files ?? [])];
    queue = pairFiles(files).map((p) => ({ ...p, state: 'en attente' }));
    const orphans = files.filter((f) => LYR.test(f.name) && !queue.some((x) => x.lyrics === f)).length;
    drawQueue();
    q<HTMLButtonElement>('trBulkGo').disabled = busy || !queue.length;
    show(0, `${queue.length} morceau(x) prêt(s).${orphans ? ` ${orphans} fichier(s) de paroles sans audio du même nom : ignoré(s).` : ''}`);
  });
  q('trBulkGo').addEventListener('click', async () => {
    if (!queue.length) return;
    setBusy(true);
    void wake(true);
    let ok = 0;
    for (const [i, item] of queue.entries()) {
      if (cancelled) break;
      if (item.state.startsWith('✅')) continue;
      const prefix = `${i + 1}/${queue.length} · ${item.title} · `;
      item.state = '⏳ en cours';
      drawQueue();
      try {
        const lyrics = item.lyrics ? await item.lyrics.text() : '';
        const out = await analyse({ mix: item.voice ? undefined : item.mix, voice: item.voice, instru: item.instru }, lyrics, prefix);
        const song = buildSong(out.r, {
          title: item.title,
          chords: q<HTMLInputElement>('trChords').checked,
          lyrics: lyrics || out.rec,
          words: out.w,
          recognized: out.rec,
          audioId: out.r.instru ? `audio-${Date.now()}-${i}` : undefined,
          flow: q<HTMLInputElement>('trFlow').checked,
        });
        if (!song.notation) throw new Error('pas de mélodie exploitable');
        await store(song, out.r.instru);
        ok++;
        const n = song.timedLyrics?.length ?? 0;
        item.state = `✅ ${song.tempo} BPM${n ? `, ${n} syllabes` : ', ⚠️ sans paroles'}${song.audio ? '' : ', sans instru'}${out.asrError ? ' (reconnaissance en erreur)' : ''}`;
        q('trList').innerHTML = list() || '<li class="muted">aucune</li>';
        onChange();
      } catch (e) {
        item.state = cancelled ? '⏹ annulé' : `❌ ${/quota/i.test(String(e)) ? 'stockage plein' : errText(e)}`;
      }
      drawQueue();
    }
    show(1, `Lot terminé : ${ok} morceau(x) enregistré(s) sur ${queue.length}. Ils sont dans « Mes morceaux » (bibliothèque) et dans « Mes transcriptions » ci-dessous ; vérifie le tempo de chacun.`);
    if (ok) {
      const warn = await persistWarning();
      const box = q('trSaved');
      box.hidden = false;
      box.className = `tr-saved${warn ? ' warn' : ''}`;
      box.innerHTML = `<strong>✅ ${ok} morceau(x) enregistré(s) dans « Mes morceaux ».</strong>${warn ? `<br>${esc(warn)}` : ''}${onShowMine ? '<div class="modal-actions"><button data-saved-lib>📚 Voir dans la bibliothèque</button></div>' : ''}`;
      box.querySelector('[data-saved-lib]')?.addEventListener('click', () => {
        close();
        onShowMine?.();
      });
    }
    setBusy(false);
    void wake(false);
  });
  back.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === back || t.id === 'trClose') {
      // Fermer pendant un calcul l'arrêterait : on demande d'abord.
      if (busy && !confirm('Une analyse est en cours. Fermer l’arrête. Fermer quand même ?')) return;
      if (busy) {
        cancelled = true;
        cancelWorker();
      }
      return void close();
    }
    const open = t.closest<HTMLElement>('[data-open]')?.dataset.open;
    const del = t.closest<HTMLElement>('[data-del]')?.dataset.del;
    const lyr = t.closest<HTMLElement>('[data-lyr]')?.dataset.lyr;
    const flow = t.closest<HTMLElement>('[data-flow]')?.dataset.flow;
    if (flow) {
      const s = userSongs().find((x) => x.id === flow);
      if (!s) return;
      if (s.flow) delete s.flow;
      else s.flow = true;
      saveUserSong(s);
      q('trList').innerHTML = list() || '<li class="muted">aucune</li>';
      return;
    }
    if (lyr) {
      const s = userSongs().find((x) => x.id === lyr);
      if (!s) return;
      const box = document.createElement('div');
      box.className = 'tr-lyr-edit';
      box.innerHTML = `<p class="hint">Paroles de « ${esc(s.title)} » : colle-les telles quelles, une ligne par vers. Elles seront calées automatiquement sur la voix.</p><textarea rows="8">${esc((s.timedLyrics ?? []).map((x, i) => `${x.line && i ? '\n' : ''}${x.s.endsWith('-') ? x.s.slice(0, -1) : `${x.s} `}`).join('').trim())}</textarea><div class="modal-actions"><button class="primary" data-lyr-save>💾 Caler et enregistrer</button></div>`;
      t.closest('li')!.after(box);
      box.querySelector('[data-lyr-save]')!.addEventListener('click', () => {
        const text = box.querySelector('textarea')!.value.trim();
        const segs = s.voiceSegments?.length ? s.voiceSegments : [[0, (s.notation.split('|').length * s.timeSignature[0] * 60) / s.tempo] as [number, number]];
        s.timedLyrics = !text ? undefined : isLrc(text) ? lrcToTimedSyllables(text, s.audio?.offset ?? 0) : alignLyrics(syllabifyLyrics(text), segs);
        saveUserSong(s);
        box.innerHTML = `<p class="muted">✅ ${s.timedLyrics?.length ?? 0} syllabes calées.</p>`;
      });
      return;
    }
    if (open) {
      const s = userSongs().find((x) => x.id === open);
      close();
      if (s) onOpen(s);
    }
    if (del) {
      const s = userSongs().find((x) => x.id === del);
      if (s?.audio) void deleteAudio(s.audio.id).catch(() => {});
      deleteUserSong(del);
      q('trList').innerHTML = list() || '<li class="muted">aucune</li>';
      onChange();
    }
  });
}
