import { DOMAINS, STAGES, VIOLIN_PATH, byStage, type Domain, type VExercise } from '../academy/curriculum';
import { currentStage, diagnose, globalLevel, levelOf, pathPosition, planSession, stageStatus, suggestedBpm, type SessionItem } from '../academy/coach';
import { EXPERIENCE, nextProbe, placementSkills, placementStage, probeExercise, totalProbes, PASS, type Placement } from '../academy/assessment';
import { academy, saveAcademy, toggleLesson, togglePiece } from '../academy/store';
import { LESSONS, LESSON_MODULES, lessonsOf, nextLesson, type Lesson, type LessonModule } from '../academy/lessons';
import { setPlayHook, type PlayResult } from '../academy/hook';
import { LIBRARY, songFor } from '../songs/library';
import { progress } from '../game/store';
import { prefs, savePrefs } from '../state/prefs';
import { activeProfile, addProfile, profiles, removeProfile, switchProfile, updateProfile } from '../state/profiles';
import { esc, on } from './dom';
import { toast } from './results';
import type { OpenFn } from './home';

/**
 * Parcours violon : tableau de bord personnel (niveau par domaine, diagnostic, position dans le parcours),
 * séance du jour adaptée, carte des 12 paliers, évaluation de départ et profils de la famille.
 */
type View = { kind: 'dash' } | { kind: 'stage'; n: number } | { kind: 'assess-intro' } | { kind: 'assess-done'; placement: Placement } | { kind: 'profiles' } | { kind: 'pieces' } | { kind: 'browse' } | { kind: 'lessons'; module?: LessonModule } | { kind: 'lesson'; id: string };
let pieceFilter = { q: '', level: 0, style: '' };
let browseFilter = { q: '', domain: '' as Domain | '', stage: 0, todo: false };
let view: View = { kind: 'dash' };

const dom = (d: Domain) => DOMAINS.find((x) => x.id === d)!;
const validated = () => progress.validated ?? {};

export function renderAcademy(app: HTMLElement, open: OpenFn, back: () => void, v: View = view): void {
  view = v;
  setPlayHook(null);
  const rerender = (nv: View = view) => renderAcademy(app, open, back, nv);
  const p = activeProfile();
  const head = (title: string, onBack: () => void) => {
    app.innerHTML = `
    <header class="top">
      <button id="aBack" class="ghost" aria-label="Retour">←</button>
      <div class="ptitle"><h1>${title}</h1></div>
      <button id="aProfile" class="chip" title="Changer de profil">${esc(p.emoji)} ${esc(p.name)} ▾</button>
    </header>
    <main class="home academy" id="aMain"></main>`;
    app.querySelector('#aBack')!.addEventListener('click', onBack);
    app.querySelector('#aProfile')!.addEventListener('click', () => rerender({ kind: 'profiles' }));
    return app.querySelector<HTMLElement>('#aMain')!;
  };

  if (v.kind === 'profiles') return renderProfiles(head('👪 Profils', () => rerender({ kind: 'dash' })), rerender);
  if (v.kind === 'assess-intro') return renderAssessIntro(head('🧭 Évaluation', () => rerender({ kind: 'dash' })), open, rerender);
  if (v.kind === 'assess-done') return renderAssessDone(head('🧭 Résultats', () => rerender({ kind: 'dash' })), v.placement, rerender);
  if (v.kind === 'pieces') return renderPieces(head('🎵 Choisir mes morceaux', () => rerender({ kind: 'dash' })), open, rerender);
  if (v.kind === 'browse') return renderBrowse(head('🔎 Tous les exercices', () => rerender({ kind: 'dash' })), open, rerender);
  if (v.kind === 'lessons') return renderLessons(head('📚 Leçons', () => rerender({ kind: 'dash' })), v.module, rerender);
  if (v.kind === 'lesson') {
    const l = LESSONS.find((x) => x.id === v.id);
    if (l) return renderLesson(head(`${LESSON_MODULES.find((m) => m.id === l.module)!.icon} ${esc(l.title)}`, () => rerender({ kind: 'lessons', module: l.module })), l, open, rerender);
  }
  if (v.kind === 'stage') return renderStage(head(`Palier ${v.n} · ${STAGES[v.n - 1].name}`, () => rerender({ kind: 'dash' })), v.n, open);

  const main = head('🎻 Mon parcours violon', back);
  const st = academy();
  const val = validated();
  const fresh = !st.placed && st.attempts.length === 0;
  const lvl = globalLevel(st);
  const pos = pathPosition(val, st);
  const plan = planSession(val, st);
  const diag = diagnose(st);
  const cs = currentStage(val, st);
  const pod = pieceOfTheDay(lvl.stage);
  const lessonsDone = st.lessons ?? [];
  const nl = nextLesson(lessonsDone, cs);

  main.innerHTML = `
    ${
      fresh
        ? `<section class="acad-hero">
        <h2>Bienvenue ${esc(p.name)} 👋</h2>
        <p class="hint">Une courte évaluation (≈ 7 min, 10 à 12 mini-tests au micro) place ton niveau dans chaque domaine : justesse, archet, doigts, gammes, rythme, positions. Le parcours et le tempo s'adaptent ensuite à chaque séance.</p>
        <div class="row"><button id="aAssess" class="primary big">🧭 Faire l'évaluation</button><button id="aSkip" class="ghost">Commencer au palier 1</button></div>
      </section>`
        : `<section class="acad-level">
        <div class="lvl-big"><span class="lvl-n">${lvl.stage}</span><span>Palier<br><strong>${esc(lvl.label)}</strong></span></div>
        <div class="lvl-info">
          <div>Palier en cours : <strong>${cs} · ${esc(STAGES[cs - 1].name)}</strong></div>
          <div class="muted">Exercice clé n° ${pos.rank} sur ${pos.total} · ${pos.done} validés${st.placed ? ` · paliers 1 à ${st.placed - 1} acquis à l'évaluation` : ''}</div>
          <div class="session-bar"><div style="width:${(pos.rank / pos.total) * 100}%"></div></div>
        </div>
      </section>`
    }
    <section>
      <h2>📅 Séance du jour <span class="muted">${plan.reduce((a, x) => a + x.minutes, 0)} min</span>
        <select id="aMin" aria-label="Durée">${[15, 20, 30, 45].map((m) => `<option ${st.minutes === m ? 'selected' : ''}>${m}</option>`).join('')}</select> <span class="muted">min</span></h2>
      <ol class="acad-plan">${plan.map((it, i) => planRow(it, i)).join('')}${pod ? `<li><button class="acad-item" data-piece="${esc(pod.id)}"><span class="ai-icon">🎵</span><span class="ai-body"><strong>${esc(pod.title)}</strong><span class="muted">Morceau du jour · ${st.pieces.includes(pod.id) ? 'dans ta liste' : 'conseillé à ton niveau'} · version adaptée à ton niveau</span></span></button></li>` : ''}</ol>
      <button id="aRun" class="primary">▶ Lancer la séance</button>
    </section>
    <section>
      <h2>📚 Leçons <span class="muted">${lessonsDone.length}/${LESSONS.length} faites</span> <button id="aLessons" class="chip">Toutes les leçons</button></h2>
      ${nl ? `<button class="lesson-next" data-lesson="${nl.id}"><span class="ln-k">Leçon conseillée · ${nl.minutes} min</span><strong>${esc(nl.title)}</strong><span class="muted">${esc(nl.intro)}</span></button>` : '<p class="hint">Toutes les leçons sont faites 🎉 Relis-les quand tu veux.</p>'}
      <div class="lesson-mods">${LESSON_MODULES.map((m) => {
        const ls = lessonsOf(m.id);
        const d = ls.filter((l) => lessonsDone.includes(l.id)).length;
        return `<button class="lesson-mod ${d === ls.length ? 'ok' : ''}" data-lmod="${m.id}"><span class="lm-icon">${m.icon}</span><span><strong>${esc(m.label)}</strong><span class="muted">${d}/${ls.length} · ${esc(m.what)}</span></span></button>`;
      }).join('')}</div>
    </section>
    <section>
      <h2>📊 Mes niveaux</h2>
      <div class="acad-skills">${DOMAINS.map((d) => skillBar(d.id, st.skill[d.id])).join('')}</div>
    </section>
    ${
      diag.strengths.length || diag.weaknesses.length
        ? `<section class="acad-diag">
      <div><h3>💪 Points forts</h3><ul>${diag.strengths.map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">Encore quelques séances pour les repérer</li>'}</ul></div>
      <div><h3>🛠 À travailler</h3><ul>${diag.weaknesses.map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="muted">Rien de marquant pour l’instant</li>'}</ul></div>
      ${diag.tips.length ? `<div class="tips"><h3>💡 Conseils</h3><ul>${diag.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    </section>`
        : ''
    }
    <section>
      <h2>🗺 Le parcours <span class="muted">${VIOLIN_PATH.length} exercices · 12 paliers</span></h2>
      <div class="acad-map">${STAGES.map((s) => stageRow(s.n, cs)).join('')}</div>
    </section>
    <section>
      <h2>🎵 Mes morceaux <button id="aPick" class="chip">＋ Choisir mes morceaux</button></h2>
      ${piecesBlock(lvl.stage)}
    </section>
    <p class="row"><button id="aBrowse">🔎 Tous les exercices, à la carte</button><button id="aReassess" class="ghost">🧭 Refaire l'évaluation</button></p>`;

  const runItem = (it: SessionItem, list?: SessionItem[], idx = 0) => startExercise(it.ex, it.bpm, it.mode, open, list, idx);
  main.querySelector('#aPick')!.addEventListener('click', () => rerender({ kind: 'pieces' }));
  main.querySelector('#aLessons')!.addEventListener('click', () => rerender({ kind: 'lessons' }));
  on(main, '[data-lesson]', 'click', (b) => rerender({ kind: 'lesson', id: b.dataset.lesson! }));
  on(main, '[data-lmod]', 'click', (b) => rerender({ kind: 'lessons', module: b.dataset.lmod as LessonModule }));
  main.querySelector('#aBrowse')!.addEventListener('click', () => rerender({ kind: 'browse' }));
  main.querySelector('#aAssess')?.addEventListener('click', () => rerender({ kind: 'assess-intro' }));
  main.querySelector('#aReassess')?.addEventListener('click', () => rerender({ kind: 'assess-intro' }));
  main.querySelector('#aSkip')?.addEventListener('click', () => {
    st.placed = 1;
    st.placedAt = new Date().toISOString().slice(0, 10);
    st.updatedAt = Date.now();
    saveAcademy();
    rerender();
  });
  main.querySelector<HTMLSelectElement>('#aMin')!.addEventListener('change', (e) => {
    st.minutes = Number((e.target as HTMLSelectElement).value) as 20;
    saveAcademy();
    rerender();
  });
  main.querySelector('#aRun')!.addEventListener('click', () => plan[0] && runItem(plan[0], plan, 0));
  on(main, '[data-plan]', 'click', (b) => runItem(plan[Number(b.dataset.plan)]));
  on(main, '[data-stage]', 'click', (b) => rerender({ kind: 'stage', n: Number(b.dataset.stage) }));
  on(main, '[data-piece]', 'click', (b) => {
    const s = LIBRARY.find((x) => x.id === b.dataset.piece);
    if (s) open({ kind: 'library', song: s }, 'live');
  });
}

function planRow(it: SessionItem, i: number): string {
  const d = dom(it.ex.domain);
  return `<li><button class="acad-item" data-plan="${i}">
    <span class="ai-icon">${d.icon}</span>
    <span class="ai-body"><strong>${esc(it.ex.title)}</strong><span class="muted">${esc(it.why)} · palier ${it.ex.stage} · ${it.mode === 'step' ? '🎯 pas à pas' : '🎮 jeu'} · ♩ ${it.bpm}</span></span>
  </button></li>`;
}

function skillBar(d: Domain, v: number): string {
  const x = dom(d);
  return `<div class="skill"><span class="sk-name">${x.icon} ${esc(x.label)}</span><span class="sk-bar"><span style="width:${(Math.min(12, v) / 12) * 100}%"></span></span><span class="sk-val">${levelOf(v)}</span></div>`;
}

function stageRow(n: number, current: number): string {
  const ss = stageStatus(validated(), academy(), n);
  const state = ss.complete ? 'done' : n === current ? 'current' : n < current ? 'done' : 'locked';
  return `<button class="stage ${state}" data-stage="${n}">
    <span class="st-n">${ss.complete ? '✓' : n}</span>
    <span class="st-body"><strong>${esc(STAGES[n - 1].name)}</strong><span class="muted">${esc(STAGES[n - 1].level)} · clés ${ss.coreDone}/${ss.coreTotal} · ${ss.done}/${ss.total} validés${ss.placed ? ' · acquis' : ''}</span></span>
  </button>`;
}

/** Morceaux travaillés + suggestions au niveau (palier → niveau de morceau 1 à 5). */
function piecesBlock(stage: number): string {
  const st = academy();
  const maxLevel = Math.min(5, Math.max(1, Math.ceil(stage / 2.4)));
  const recs = progress.songs;
  const mine = st.pieces.map((id) => LIBRARY.find((s) => s.id === id)).filter(Boolean);
  const isPiece = (s: (typeof LIBRARY)[number]) => s.style !== 'Exercices' && songFor(s, 'violin');
  const suggest = LIBRARY.filter((s) => isPiece(s) && s.level <= maxLevel && s.level >= maxLevel - 1 && !st.pieces.includes(s.id) && (recs[s.id]?.stars ?? 0) < 3)
    .sort((a, b) => Number(!!b.famous) - Number(!!a.famous) || b.level - a.level)
    .slice(0, 6);
  const card = (s: (typeof LIBRARY)[number]) => `<button class="card" data-piece="${esc(s.id)}" style="--hue:${30 + s.level * 40}"><span class="style">${esc(s.style)}</span><strong>${esc(s.title)}</strong><span class="meta">${esc(s.composer)}</span><span class="card-foot"><span class="muted">${'★'.repeat(recs[s.id]?.stars ?? 0) || '—'}</span></span></button>`;
  return `${mine.length ? `<h3>En cours</h3><div class="grid">${mine.map((s) => card(s!)).join('')}</div>` : ''}
    <h3>Conseillés à ton niveau</h3><div class="grid">${suggest.map(card).join('') || '<p class="muted">Aucun pour l’instant.</p>'}</div>`;
}

/** Lance un exercice (ou une séance entière : chaque fin d'exercice enchaîne le suivant). */
function startExercise(ex: VExercise, bpm: number, mode: 'step' | 'game', open: OpenFn, list?: SessionItem[], idx = 0): void {
  prefs.bpmBySong[ex.id] = bpm;
  savePrefs();
  if (list && idx + 1 < list.length) {
    setPlayHook((r: PlayResult) => {
      const next = list[idx + 1];
      toast(`${r.accuracy >= 0.9 ? '✅' : r.accuracy >= 0.75 ? '👍' : '🔁'} ${Math.round(r.accuracy * 100)} % · suivant : ${esc(next.ex.title)} (${idx + 2}/${list.length})`);
      setTimeout(() => startExercise(next.ex, suggestedBpm(next.ex, academy()), next.mode, open, list, idx + 1), 1200);
      return true;
    });
  } else setPlayHook(null);
  open({ kind: 'library', song: ex }, mode);
}

function renderStage(main: HTMLElement, n: number, open: OpenFn): void {
  const val = validated();
  const st = academy();
  const list = byStage(n);
  main.innerHTML = `<p class="hint">${esc(STAGES[n - 1].level)} · les exercices ⭐ sont les clés du palier (à valider pour passer au suivant). Validation : 3 étoiles au tempo cible.</p>
    ${DOMAINS.filter((d) => list.some((e) => e.domain === d.id))
      .map(
        (d) => `<h2>${d.icon} ${esc(d.label)} <span class="muted">${esc(d.what)}</span></h2>
      <div class="acad-list">${list
        .filter((e) => e.domain === d.id)
        .map(
          (e) => `<button class="acad-item ${val[e.id] ? 'ok' : ''}" data-ex="${e.id}"><span class="ai-icon">${val[e.id] ? '✅' : e.core ? '⭐' : '·'}</span>
          <span class="ai-body"><strong>${esc(e.title)}</strong><span class="muted">${esc(e.how)} · 🎯 ${e.targetBpm}${st.bestBpm[e.id] ? ` · record ${st.bestBpm[e.id]}` : ''}</span></span></button>`,
        )
        .join('')}</div>`,
      )
      .join('')}`;
  on(main, '[data-ex]', 'click', (b) => {
    const ex = list.find((e) => e.id === b.dataset.ex)!;
    startExercise(ex, suggestedBpm(ex, st), st.attempts.some((a) => a.id === ex.id && a.acc >= 0.8) ? 'game' : 'step', open);
  });
}

// ---------- Évaluation ----------
function renderAssessIntro(main: HTMLElement, open: OpenFn, rerender: (v?: View) => void): void {
  main.innerHTML = `<section class="acad-hero">
    <h2>Depuis combien de temps joues-tu du violon ?</h2>
    <p class="hint">Le test commence à ce niveau puis s'ajuste : plus difficile si tu réussis, plus facile sinon. Chaque mini-test dure 4 mesures, en mode jeu (justesse et rythme). Accorde-toi avant, et utilise des écouteurs si possible.</p>
    <div class="acad-list">${EXPERIENCE.map((x, i) => `<button class="acad-item" data-xp="${i}"><span class="ai-icon">${['🌱', '🌿', '🌳', '🎻', '🎼', '🏆'][i]}</span><span class="ai-body"><strong>${esc(x.label)}</strong></span></button>`).join('')}</div>
  </section>`;
  on(main, '[data-xp]', 'click', (b) => runAssessment({ guess: EXPERIENCE[Number(b.dataset.xp)].stage, results: [] }, open, rerender));
}

function runAssessment(pl: Placement, open: OpenFn, rerender: (v?: View) => void): void {
  const nx = nextProbe(pl);
  if (!nx) {
    finishAssessment(pl);
    rerender({ kind: 'assess-done', placement: pl });
    return;
  }
  const ex = probeExercise(nx.domain, nx.stage);
  if (!ex) {
    pl.results.push({ domain: nx.domain, stage: nx.stage, acc: 0, pass: false });
    return runAssessment(pl, open, rerender);
  }
  const n = pl.results.length + 1;
  const probe = { ...ex, title: `Test ${n}/${totalProbes(pl)} · ${dom(nx.domain).label} · ${ex.title}` };
  prefs.bpmBySong[probe.id] = probe.tempo;
  savePrefs();
  setPlayHook((r) => {
    const pass = r.accuracy >= PASS;
    pl.results.push({ domain: nx.domain, stage: nx.stage, acc: r.accuracy, pass });
    toast(`${pass ? '✅ Réussi' : '➖ Pas encore'} (${Math.round(r.accuracy * 100)} %)`);
    setTimeout(() => runAssessment(pl, open, rerender), 900);
    return true;
  });
  open({ kind: 'library', song: probe }, 'game');
}

function finishAssessment(pl: Placement): void {
  const st = academy();
  st.skill = placementSkills(pl);
  st.placed = placementStage(st.skill);
  st.placedAt = new Date().toISOString().slice(0, 10);
  st.updatedAt = Date.now();
  saveAcademy();
}

function renderAssessDone(main: HTMLElement, pl: Placement, rerender: (v?: View) => void): void {
  const st = academy();
  main.innerHTML = `<section class="acad-hero">
    <h2>Ton niveau : palier ${st.placed} · ${esc(STAGES[(st.placed ?? 1) - 1].level)}</h2>
    <p class="hint">Les paliers 1 à ${(st.placed ?? 1) - 1 || 0} sont considérés comme acquis ; tu peux toujours y revenir. Les domaines plus faibles reçoivent plus d'exercices dans tes séances.</p>
    <div class="acad-skills">${DOMAINS.map((d) => skillBar(d.id, st.skill[d.id])).join('')}</div>
    <h3>Détail des tests</h3>
    <ul>${pl.results.map((r) => `<li>${dom(r.domain).icon} ${esc(dom(r.domain).label)} · palier ${r.stage} : ${r.pass ? '✅' : '➖'} ${Math.round(r.acc * 100)} %</li>`).join('')}</ul>
    <button id="aGo" class="primary big">Voir ma séance du jour</button>
  </section>`;
  main.querySelector('#aGo')!.addEventListener('click', () => rerender({ kind: 'dash' }));
}

// ---------- Profils ----------
const EMOJIS = ['🎻', '👩', '👨', '👦', '👧', '🧒', '🦊', '🐼', '🦁', '🌟', '🎸', '🎵'];
function renderProfiles(main: HTMLElement, rerender: (v?: View) => void): void {
  const cur = activeProfile();
  main.innerHTML = `<p class="hint">Chaque profil a sa progression, son parcours et son tableau de bord. Les réglages (micro, son) sont communs à l'appareil ; avec un compte, tous les profils sont synchronisés.</p>
    <div class="acad-list">${profiles()
      .map(
        (p) => `<div class="acad-item ${p.id === cur.id ? 'ok' : ''}"><span class="ai-icon">${esc(p.emoji)}</span>
        <span class="ai-body"><strong>${esc(p.name)}</strong><span class="muted">${p.id === cur.id ? 'Profil actif' : ''}</span></span>
        ${p.id === cur.id ? '' : `<button data-use="${p.id}" class="primary">Utiliser</button>`}
        <button data-ren="${p.id}" class="ghost" title="Renommer">✏️</button>
        ${p.id === 'main' ? '' : `<button data-del="${p.id}" class="ghost" title="Supprimer">🗑</button>`}</div>`,
      )
      .join('')}</div>
    <h2>Ajouter un profil</h2>
    <div class="row"><input id="pName" type="text" placeholder="Prénom" maxlength="24" />
    <select id="pEmoji">${EMOJIS.map((e) => `<option>${e}</option>`).join('')}</select>
    <button id="pAdd" class="primary">Ajouter</button></div>`;
  on(main, '[data-use]', 'click', (b) => switchProfile(b.dataset.use!));
  on(main, '[data-ren]', 'click', (b) => {
    const p = profiles().find((x) => x.id === b.dataset.ren)!;
    const name = prompt('Nouveau nom', p.name);
    if (name?.trim()) updateProfile(p.id, { name: name.trim().slice(0, 24) });
    rerender({ kind: 'profiles' });
  });
  on(main, '[data-del]', 'click', (b) => {
    const p = profiles().find((x) => x.id === b.dataset.del)!;
    if (confirm(`Supprimer le profil « ${p.name} » et toute sa progression sur cet appareil ?`)) removeProfile(p.id);
    rerender({ kind: 'profiles' });
  });
  main.querySelector('#pAdd')!.addEventListener('click', () => {
    const name = main.querySelector<HTMLInputElement>('#pName')!.value;
    if (!name.trim()) return;
    const p = addProfile(name, main.querySelector<HTMLSelectElement>('#pEmoji')!.value);
    if (confirm(`Profil « ${p.name} » créé. L'utiliser maintenant ?`)) switchProfile(p.id);
    else rerender({ kind: 'profiles' });
  });
}

/** Vue courante à la réouverture (après un exercice, on revient là où on était). */
export function resetAcademyView(): void {
  view = { kind: 'dash' };
}

const violinPieces = () => LIBRARY.filter((s) => s.style !== 'Exercices' && s.style !== 'Gammes & arpèges' && songFor(s, 'violin'));

/** Morceau du jour : le morceau choisi joué il y a le plus longtemps, sinon une suggestion au niveau. */
function pieceOfTheDay(stage: number) {
  const st = academy();
  const recs = progress.songs;
  const mine = st.pieces.map((id) => LIBRARY.find((s) => s.id === id)).filter((s): s is (typeof LIBRARY)[number] => !!s);
  if (mine.length) return [...mine].sort((a, b) => (recs[a.id]?.lastPlayed ?? 0) - (recs[b.id]?.lastPlayed ?? 0))[0];
  const maxLevel = Math.min(5, Math.max(1, Math.ceil(stage / 2.4)));
  return violinPieces().find((s) => s.level === maxLevel && s.famous && (recs[s.id]?.stars ?? 0) < 3) ?? violinPieces().find((s) => s.level <= maxLevel);
}

function renderPieces(main: HTMLElement, open: OpenFn, rerender: (v?: View) => void): void {
  const st = academy();
  const all = violinPieces();
  const styles = [...new Set(all.map((s) => s.style))];
  const f = pieceFilter;
  const list = all.filter((s) => (!f.level || s.level === f.level) && (!f.style || s.style === f.style) && (!f.q || `${s.title} ${s.composer}`.toLowerCase().includes(f.q.toLowerCase())));
  main.innerHTML = `<p class="hint">Coche les morceaux que tu veux travailler : ils entrent dans ta séance du jour (un par séance, à tour de rôle). Chaque morceau s'ouvre dans la version adaptée à ton niveau (1re position, jusqu'en 3e, ou originale).</p>
    <div class="filters"><input id="pq" type="search" placeholder="🔎 Titre ou compositeur" value="${esc(f.q)}" />
    <select id="pl"><option value="0">Tous niveaux</option>${[1, 2, 3, 4, 5].map((l) => `<option value="${l}" ${f.level === l ? 'selected' : ''}>Niveau ${l}</option>`).join('')}</select>
    <select id="ps"><option value="">Tous styles</option>${styles.map((x) => `<option ${f.style === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <span class="count">${list.length} morceaux · ${st.pieces.length} choisis</span></div>
    <div class="acad-list">${list
      .slice(0, 200)
      .map(
        (s) => `<div class="acad-item ${st.pieces.includes(s.id) ? 'ok' : ''}"><button class="ghost" data-tog="${esc(s.id)}" title="Je travaille ce morceau">${st.pieces.includes(s.id) ? '✅' : '⬜'}</button>
        <span class="ai-body"><strong>${esc(s.title)}</strong><span class="muted">${esc(s.composer)} · ${esc(s.style)} · niveau ${s.level}</span></span>
        <button data-play="${esc(s.id)}" title="Écouter / jouer">▶</button></div>`,
      )
      .join('')}</div>`;
  const q = main.querySelector<HTMLInputElement>('#pq')!;
  q.addEventListener('change', () => ((pieceFilter.q = q.value), rerender({ kind: 'pieces' })));
  main.querySelector('#pl')!.addEventListener('change', (e) => ((pieceFilter.level = Number((e.target as HTMLSelectElement).value)), rerender({ kind: 'pieces' })));
  main.querySelector('#ps')!.addEventListener('change', (e) => ((pieceFilter.style = (e.target as HTMLSelectElement).value), rerender({ kind: 'pieces' })));
  on(main, '[data-tog]', 'click', (b) => {
    togglePiece(b.dataset.tog!);
    rerender({ kind: 'pieces' });
  });
  on(main, '[data-play]', 'click', (b) => {
    const s = LIBRARY.find((x) => x.id === b.dataset.play);
    if (s) open({ kind: 'library', song: s }, 'live');
  });
}

/** À la carte : tous les exercices du parcours, filtrables, au choix de l'élève. */
function renderBrowse(main: HTMLElement, open: OpenFn, rerender: (v?: View) => void): void {
  const st = academy();
  const val = validated();
  const f = browseFilter;
  const list = VIOLIN_PATH.filter((e) => (!f.domain || e.domain === f.domain) && (!f.stage || e.stage === f.stage) && (!f.todo || !val[e.id]) && (!f.q || `${e.title} ${e.how}`.toLowerCase().includes(f.q.toLowerCase())));
  main.innerHTML = `<p class="hint">Choisis librement ce que tu veux travailler. Le tempo proposé tient compte de ton niveau ; chaque passage compte pour ton tableau de bord.</p>
    <div class="filters"><input id="bq" type="search" placeholder="🔎 Ex. « Ré majeur », « démanché », « trille »" value="${esc(f.q)}" />
    <select id="bd"><option value="">Tous domaines</option>${DOMAINS.map((d) => `<option value="${d.id}" ${f.domain === d.id ? 'selected' : ''}>${d.icon} ${esc(d.label)}</option>`).join('')}</select>
    <select id="bs"><option value="0">Tous paliers</option>${STAGES.map((x) => `<option value="${x.n}" ${f.stage === x.n ? 'selected' : ''}>Palier ${x.n} · ${esc(x.name)}</option>`).join('')}</select>
    <label><input id="bt" type="checkbox" ${f.todo ? 'checked' : ''}/> À faire seulement</label>
    <span class="count">${list.length} exercices</span></div>
    <div class="acad-list">${list
      .slice(0, 150)
      .map(
        (e) => `<button class="acad-item ${val[e.id] ? 'ok' : ''}" data-ex="${e.id}"><span class="ai-icon">${val[e.id] ? '✅' : dom(e.domain).icon}</span>
        <span class="ai-body"><strong>${esc(e.title)}</strong><span class="muted">Palier ${e.stage}${e.core ? ' · ⭐ clé' : ''} · ${esc(e.how)} · 🎯 ${e.targetBpm}</span></span></button>`,
      )
      .join('')}${list.length > 150 ? `<p class="muted">… ${list.length - 150} de plus : affine la recherche.</p>` : ''}</div>`;
  const q = main.querySelector<HTMLInputElement>('#bq')!;
  q.addEventListener('change', () => ((browseFilter.q = q.value), rerender({ kind: 'browse' })));
  main.querySelector('#bd')!.addEventListener('change', (e) => ((browseFilter.domain = (e.target as HTMLSelectElement).value as Domain), rerender({ kind: 'browse' })));
  main.querySelector('#bs')!.addEventListener('change', (e) => ((browseFilter.stage = Number((e.target as HTMLSelectElement).value)), rerender({ kind: 'browse' })));
  main.querySelector('#bt')!.addEventListener('change', (e) => ((browseFilter.todo = (e.target as HTMLInputElement).checked), rerender({ kind: 'browse' })));
  on(main, '[data-ex]', 'click', (b) => {
    const ex = VIOLIN_PATH.find((e) => e.id === b.dataset.ex)!;
    startExercise(ex, suggestedBpm(ex, st), st.attempts.some((a) => a.id === ex.id && a.acc >= 0.8) ? 'game' : 'step', open);
  });
}

/** Sommaire des leçons, par module. */
function renderLessons(main: HTMLElement, module: LessonModule | undefined, rerender: (v?: View) => void): void {
  const done = academy().lessons ?? [];
  const mods = module ? LESSON_MODULES.filter((m) => m.id === module) : LESSON_MODULES;
  main.innerHTML = `<p class="hint">De courtes fiches pratiques, à lire violon en main : étapes, auto-vérification, mini-quiz, puis exercices et morceaux pour appliquer.</p>
    <div class="view-bar lesson-tabs"><button class="chip ${module ? '' : 'on'}" data-lmod="">Tout</button>${LESSON_MODULES.map((m) => `<button class="chip ${module === m.id ? 'on' : ''}" data-lmod="${m.id}">${m.icon} ${esc(m.label)}</button>`).join('')}</div>
    ${mods
      .map(
        (m) => `<section><h2>${m.icon} ${esc(m.label)} <span class="muted">${esc(m.what)}</span></h2>
      <div class="acad-list">${lessonsOf(m.id)
        .map(
          (l) => `<button class="acad-item ${done.includes(l.id) ? 'ok' : ''}" data-lesson="${l.id}"><span class="ai-icon">${done.includes(l.id) ? '✅' : m.icon}</span>
          <span class="ai-body"><strong>${esc(l.title)}</strong><span class="muted">${l.minutes} min · ${esc(l.intro)}</span></span></button>`,
        )
        .join('')}</div></section>`,
      )
      .join('')}`;
  on(main, '[data-lmod]', 'click', (b) => rerender({ kind: 'lessons', module: (b.dataset.lmod || undefined) as LessonModule | undefined }));
  on(main, '[data-lesson]', 'click', (b) => rerender({ kind: 'lesson', id: b.dataset.lesson! }));
}

/** Une leçon : étapes, auto-vérification, erreurs, quiz, mise en pratique. */
function renderLesson(main: HTMLElement, l: Lesson, open: OpenFn, rerender: (v?: View) => void): void {
  const st = academy();
  const done = (st.lessons ?? []).includes(l.id);
  const exs = (l.exercises ?? []).map((t) => VIOLIN_PATH.find((e) => e.title === t)).filter((e): e is VExercise => !!e);
  const pcs = (l.pieces ?? []).map((id) => LIBRARY.find((s) => s.id === id)).filter((s): s is (typeof LIBRARY)[number] => !!s);
  const siblings = lessonsOf(l.module);
  const next = siblings[siblings.indexOf(l) + 1] ?? LESSONS[LESSONS.indexOf(l) + 1];
  main.innerHTML = `
    <section class="lesson">
      <p class="lesson-intro">${esc(l.intro)}</p>
      <h2>👣 Pas à pas <span class="muted">${l.minutes} min</span></h2>
      <ol class="lesson-steps">${l.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${l.checks?.length ? `<h2>🪞 Je vérifie <span class="muted">devant un miroir ou en me filmant</span></h2><div class="lesson-checks">${l.checks.map((c, i) => `<label><input type="checkbox" data-chk="${i}" /> ${esc(c)}</label>`).join('')}</div>` : ''}
      ${l.mistakes?.length ? `<h2>⚠️ Erreurs fréquentes</h2><ul class="lesson-mistakes">${l.mistakes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${l.fact ? `<aside class="lesson-fact"><strong>💡 Le saviez-vous ?</strong> ${esc(l.fact)}</aside>` : ''}
      ${
        l.quiz?.length
          ? `<h2>❓ Mini-quiz</h2>${l.quiz
              .map(
                (q, qi) => `<div class="quiz" data-q="${qi}"><p><strong>${esc(q.q)}</strong></p><div class="quiz-opts">${q.options.map((o, oi) => `<button class="chip" data-opt="${qi}:${oi}">${esc(o)}</button>`).join('')}</div><p class="quiz-why muted" hidden></p></div>`,
              )
              .join('')}`
          : ''
      }
      ${
        exs.length || pcs.length
          ? `<h2>🎻 Mettre en pratique</h2><div class="acad-list">${exs
              .map((e) => `<button class="acad-item" data-ex="${e.id}"><span class="ai-icon">${dom(e.domain).icon}</span><span class="ai-body"><strong>${esc(e.title)}</strong><span class="muted">Exercice · palier ${e.stage} · ${esc(e.how)}</span></span></button>`)
              .join('')}${pcs
              .map((s) => `<button class="acad-item" data-piece="${esc(s.id)}"><span class="ai-icon">🎵</span><span class="ai-body"><strong>${esc(s.title)}</strong><span class="muted">${esc(s.composer)} · niveau ${s.level}</span></span></button>`)
              .join('')}</div>`
          : ''
      }
      <div class="row lesson-end">
        <button id="lDone" class="${done ? 'ghost' : 'primary'}">${done ? '↺ Marquer comme à revoir' : '✅ Leçon comprise'}</button>
        ${next ? `<button id="lNext">Suivante : ${esc(next.title)} →</button>` : ''}
      </div>
    </section>`;
  on(main, '[data-opt]', 'click', (b) => {
    const [qi, oi] = b.dataset.opt!.split(':').map(Number);
    const q = l.quiz![qi];
    const box = main.querySelector<HTMLElement>(`[data-q="${qi}"]`)!;
    box.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((x, i) => {
      x.classList.toggle('good', i === q.answer);
      x.classList.toggle('bad', i === oi && oi !== q.answer);
    });
    const why = box.querySelector<HTMLElement>('.quiz-why')!;
    why.hidden = false;
    why.textContent = `${oi === q.answer ? '✅ Bien vu !' : '❌ Pas tout à fait.'} ${q.why}`;
  });
  on(main, '[data-ex]', 'click', (b) => {
    const ex = VIOLIN_PATH.find((e) => e.id === b.dataset.ex)!;
    startExercise(ex, suggestedBpm(ex, st), 'step', open);
  });
  on(main, '[data-piece]', 'click', (b) => {
    const s = LIBRARY.find((x) => x.id === b.dataset.piece);
    if (s) open({ kind: 'library', song: s }, 'live');
  });
  main.querySelector('#lDone')!.addEventListener('click', () => {
    toggleLesson(l.id, !done);
    if (!done) toast('✅ Leçon validée');
    rerender({ kind: 'lesson', id: l.id });
  });
  main.querySelector('#lNext')?.addEventListener('click', () => {
    if (!done) toggleLesson(l.id, true);
    rerender({ kind: 'lesson', id: next!.id });
    window.scrollTo(0, 0);
  });
}
