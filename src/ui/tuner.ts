import { MicPitchDetector } from '../practice/pitch-detector';
import { INSTRUMENTS, type InstrumentId } from '../songs/instruments';
import { freqToMidiFloat } from '../songs/notation';
import { solfege } from '../songs/positions';
import { prefs, savePrefs } from '../state/prefs';
import { GUITAR_STRINGS, advice, centsFrom, verdictOf } from '../practice/guitar-tuning';

/** Accordeur flottant, disponible sur toutes les pages (au-dessus du métronome). */

let root: HTMLElement | null = null;

export function mountTuner(): void {
  if (root) return;
  root = document.createElement('div');
  root.className = 'tuner-float';
  root.innerHTML = `
    <button class="tuner-fab" aria-expanded="false" title="Accordeur"><span>🎚</span><small>Accordeur</small></button>
    <div class="tuner-panel" hidden role="dialog" aria-label="Accordeur">
      <div class="seg tn-inst">${(['violin', 'guitar'] as InstrumentId[]).map((id) => `<button data-tinst="${id}">${id === 'violin' ? '🎻' : '🎸'} ${INSTRUMENTS[id].label}</button>`).join('')}</div>
      <div class="tn-guitar" hidden>
        <p class="tn-g-intro">On accorde <strong>une corde après l’autre</strong>, de la <strong>6e</strong> (Mi grave, la plus grosse) à la <strong>1re</strong> (Mi aigu, la plus fine). Touche une corde pour la choisir.</p>
        <div class="tn-g-strings"></div>
        <div class="tn-g-card">
          <div class="tn-g-title"></div>
          <div class="tn-g-where muted"></div>
          <div class="tn-g-row"><button class="tn-g-listen">🔊 Écouter la note</button><button class="tn-g-next ghost">Corde suivante →</button></div>
          <div class="tn-g-gauge"><span class="tn-g-lo">♭ trop bas</span><div class="tn-g-bar"><div class="tn-g-zone"></div><div class="tn-g-needle" hidden></div></div><span class="tn-g-hi">trop haut ♯</span></div>
          <p class="tn-g-advice">Appuie sur ▶ Accorder, puis pince la corde (à vide, sans appuyer sur le manche) et laisse-la sonner.</p>
        </div>
      </div>
      <div class="tn-note"><strong class="tn-name">—</strong><span class="tn-cents"></span></div>
      <div class="tn-scale"><div class="tn-zone"></div><div class="tn-needle" hidden></div></div>
      <p class="tn-hint muted">Joue une corde à vide</p>
      <div class="tn-strings"></div>
      <div class="tn-row">
        <label>La = <select class="tn-a4"></select></label>
        <button class="tn-toggle primary">▶ Accorder</button>
      </div>
    </div>`;
  document.body.appendChild(root);
  const $ = <T extends HTMLElement>(sel: string) => root!.querySelector<T>(sel)!;
  let inst: InstrumentId = prefs.instrument;
  let mic: MicPitchDetector | null = null;
  const recent: number[] = [];

  const strings = () => INSTRUMENTS[inst].tuning.map((m) => m).sort((a, b) => a - b);
  // Guitare : corde visée (index dans GUITAR_STRINGS, 0 = 6e corde), cordes déjà justes, tenue de la justesse.
  let gi = 0;
  const done = new Set<number>();
  let okSince = 0;
  const ref = new Audio();
  function renderGuitar() {
    const cur = GUITAR_STRINGS[gi];
    $('.tn-g-strings').innerHTML = GUITAR_STRINGS.map(
      (g, i) => `<button data-gs="${i}" class="${i === gi ? 'cur' : ''} ${done.has(i) ? 'ok' : ''}"><b>${g.n}</b><span>${g.name}</span><small>${done.has(i) ? '✅' : g.note}</small></button>`,
    ).join('');
    $('.tn-g-title').innerHTML = `Corde <b>${cur.n}</b> · ${cur.name} <small>(${cur.note})</small>`;
    $('.tn-g-where').textContent = `C’est ${cur.where}.`;
    $('.tn-g-next').textContent = gi < 5 ? `Corde suivante (${GUITAR_STRINGS[gi + 1].n} · ${GUITAR_STRINGS[gi + 1].name}) →` : 'Recommencer à la 6e';
    $('.tn-g-needle').hidden = true;
    if (done.size === 6) $('.tn-g-advice').textContent = '🎉 Les 6 cordes sont justes. Tu peux jouer ! (Repasse une fois sur toutes : en tendant une corde, le manche bouge un peu.)';
  }
  function selectString(i: number) {
    gi = (i + 6) % 6;
    okSince = 0;
    recent.length = 0;
    renderGuitar();
  }
  function guitarFreq(med: number) {
    const cur = GUITAR_STRINGS[gi];
    const c = centsFrom(med, cur.midi);
    const v = verdictOf(c);
    const needle = $('.tn-g-needle');
    needle.hidden = false;
    needle.style.left = `${50 + Math.max(-50, Math.min(50, c / 2))}%`;
    needle.className = `tn-g-needle ${v === 'ok' ? 'ok' : Math.abs(c) <= 25 ? 'near' : ''}`;
    $('.tn-g-advice').textContent = advice(v, cur, c);
    $('.tn-g-advice').className = `tn-g-advice v-${v}`;
    if (v === 'ok') {
      okSince ||= performance.now();
      // Juste pendant ~0,8 s : corde validée, on passe à la suivante.
      if (performance.now() - okSince > 800 && !done.has(gi)) {
        done.add(gi);
        const next = GUITAR_STRINGS.findIndex((_, i) => !done.has(i));
        setTimeout(() => (next >= 0 ? selectString(next) : renderGuitar()), 700);
        renderGuitar();
        $('.tn-g-advice').textContent = `✔ Corde ${cur.n} (${cur.name}) juste !${next >= 0 ? ` Maintenant la corde ${GUITAR_STRINGS[next].n}.` : ''}`;
      }
    } else okSince = 0;
  }
  function renderStatic() {
    const g = inst === 'guitar';
    root!.classList.toggle('tn-guitar-mode', g);
    $('.tn-guitar').hidden = !g;
    $('.tn-strings').hidden = g;
    $('.tn-scale').hidden = g;
    $('.tn-hint').hidden = g;
    if (g) renderGuitar();
    root!.querySelectorAll<HTMLButtonElement>('[data-tinst]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tinst === inst)));
    $('.tn-strings').innerHTML = strings()
      .map((m) => `<span data-m="${m}">${solfege(m, false)}<small>${Math.floor(m / 12) - 1}</small></span>`)
      .join('');
    const opts = [...new Set([440, 442, 432, prefs.a4])].sort((a, b) => a - b);
    $<HTMLSelectElement>('.tn-a4').innerHTML = opts.map((f) => `<option value="${f}" ${f === prefs.a4 ? 'selected' : ''}>${f} Hz${f === 440 ? ' (standard)' : ''}</option>`).join('');
  }

  function onFreq(freq: number | null) {
    const needle = $('.tn-needle');
    if (!freq) return;
    // Pendant la note de référence, le micro l'entendrait : on n'écoute pas.
    if (inst === 'guitar' && !ref.paused && !ref.ended) return;
    const m = freqToMidiFloat(freq, prefs.a4);
    recent.push(m);
    if (recent.length > 5) recent.shift();
    const med = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
    if (inst === 'guitar') {
      const near = Math.round(med);
      $('.tn-name').textContent = `${solfege(near, false)}${Math.floor(near / 12) - 1}`;
      $('.tn-cents').textContent = 'entendu';
      return guitarFreq(med);
    }
    // Corde la plus proche (octave tolérée : le micro entend parfois l'harmonique).
    const ss = strings();
    let best = ss[0];
    let bestD = 99;
    for (const s of ss) {
      for (const oct of [0, 12, -12]) {
        const d = med - (s + oct);
        if (Math.abs(d) < Math.abs(bestD)) {
          bestD = d;
          best = s;
        }
      }
    }
    const near = Math.round(med);
    const c = Math.round((med - near) * 100);
    $('.tn-name').textContent = `${solfege(near, false)}${Math.floor(near / 12) - 1}`;
    $('.tn-cents').textContent = `${c >= 0 ? '+' : ''}${c}`;
    needle.hidden = false;
    needle.style.left = `${50 + Math.max(-50, Math.min(50, c))}%`;
    const ok = Math.abs(c) <= 5;
    needle.classList.toggle('ok', ok);
    root!.querySelectorAll<HTMLElement>('[data-m]').forEach((el) => el.classList.toggle('on', Number(el.dataset.m) === best));
    const dc = Math.round(bestD * 100);
    $('.tn-hint').textContent =
      Math.abs(dc) > 150 ? 'Joue une corde à vide' : Math.abs(dc) <= 5 ? `✔ Corde de ${solfege(best, false)} juste` : `Corde de ${solfege(best, false)} : ${dc < 0 ? 'trop bas → monte' : 'trop haut → descends'} (${dc > 0 ? '+' : ''}${dc})`;
  }

  async function start() {
    mic = new MicPitchDetector({ deviceId: prefs.micId });
    try {
      await mic.start((r) => onFreq(r.freq));
      $('.tn-toggle').textContent = '⏹ Arrêter';
    } catch {
      mic = null;
      $('.tn-hint').textContent = 'Micro refusé : clique sur 🔒 à gauche de l’adresse › Micro › Autoriser.';
    }
  }
  function stop() {
    void mic?.stop();
    mic = null;
    recent.length = 0;
    $('.tn-toggle').textContent = '▶ Accorder';
    $('.tn-needle').hidden = true;
  }

  $('.tuner-fab').addEventListener('click', () => {
    const panel = $('.tuner-panel');
    panel.hidden = !panel.hidden;
    $('.tuner-fab').setAttribute('aria-expanded', String(!panel.hidden));
    if (panel.hidden) stop();
    else {
      inst = prefs.instrument;
      renderStatic();
    }
  });
  $('.tn-toggle').addEventListener('click', () => (mic ? stop() : void start()));
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-gs]');
    if (b) selectString(Number(b.dataset.gs));
  });
  $('.tn-g-next').addEventListener('click', () => {
    if (gi === 5) done.clear();
    selectString(gi + 1);
  });
  $('.tn-g-listen').addEventListener('click', () => {
    // Note de référence jouée sur une vraie guitare (enregistrement), pour accorder aussi à l'oreille.
    ref.src = `${import.meta.env.BASE_URL}tuner/guitar-${GUITAR_STRINGS[gi].note}.mp3`;
    void ref.play().catch(() => {});
  });
  root.querySelectorAll<HTMLButtonElement>('[data-tinst]').forEach((b) =>
    b.addEventListener('click', () => {
      inst = b.dataset.tinst as InstrumentId;
      renderStatic();
    }),
  );
  $<HTMLSelectElement>('.tn-a4').addEventListener('change', (e) => {
    prefs.a4 = Number((e.target as HTMLSelectElement).value) || 440;
    savePrefs();
  });
  renderStatic();
}
