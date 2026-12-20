import { openMicTest } from './mic-test';
import { openTranscriber } from './transcribe-ui';
import { openLibraryImport } from './import-library';
import { userSongs } from '../state/user-songs';
import { NEXT_STATUS, removeTodo, setTodoStatus, STATUS_LABEL, todoList, type TodoItem } from '../state/todo';
import { BADGES, currentStreak, dailyMinutes, dueReviews, levelInfo, levelTitle } from '../game/progress';
import { persist, progress, todayChallenge } from '../game/store';
import { INSTRUMENT_IDS, INSTRUMENTS, type InstrumentId } from '../songs/instruments';
import { isPersonal, songFor, LIBRARY, VOCAL_GENRES } from '../songs/library';
import { STYLE_ORDER } from '../songs/alphatex';
import type { Song } from '../songs/alphatex';
import { prefs, savePrefs } from '../state/prefs';
import { fetchEntry, loadVault, lock, prepareAddition, unlock, type VaultState } from '../vault/vault-client';
import { WrongPasswordError } from '../vault/crypto';
import { isPackFile, syncVaultPacks } from '../vault/vault-packs';
import { deleteImport, listImports, saveImport } from './imports-store';
import { download, esc, LEVEL_LABEL, on, ring, starsHtml, STYLE_LOOK } from './dom';
import type { Source } from './player';
import { toast } from './results';
import { bindAccount } from './account';

const UPLOAD_URL = 'https://github.com/nikehatzfeld/string-coach/upload/main/public/vault';

interface Filters {
  style: string | null;
  level: number | null;
  search: string;
  /** Seulement les incontournables (et leurs versions faciles). */
  famous: boolean;
  /** Seulement les morceaux complets. */
  full: boolean;
}
let menuCloser = false;
let packsSynced = false;
const filters: Filters = { style: null, level: null, search: '', full: false, famous: false };

export type OpenFn = (s: Source, mode?: 'live' | 'step' | 'game') => void;

export async function renderHome(app: HTMLElement, open: OpenFn, onCourse: () => void = () => {}, onExercises: () => void = () => {}, onHarmony: () => void = () => {}, onChords: () => void = () => {}, onVoice: () => void = () => {}, onAcademy: () => void = () => {}): Promise<void> {
  const [imports, vault] = await Promise.all([listImports(), loadVault()]);
  // Morceaux rangés dans le coffre (packs chiffrés) : ajoutés à « Mes morceaux » au déverrouillage.
  if (vault.status === 'unlocked' && !packsSynced) {
    packsSynced = true;
    try {
      const n = await syncVaultPacks(vault.entries, fetchEntry);
      if (n) toast(`🔓 ${n} morceau${n > 1 ? 'x' : ''} du coffre ajouté${n > 1 ? 's' : ''} à « Mes morceaux ».`);
    } catch (err) {
      packsSynced = false;
      toast(`Coffre : ${esc((err as Error).message)}`);
    }
  }
  const recent = Object.entries(progress.songs)
    .sort((a, b) => b[1].lastPlayed - a[1].lastPlayed)
    .map(([id]) => LIBRARY.find((s) => s.id === id))
    .filter((s): s is Song => !!s)
    .slice(0, 8);
  const reviews = dueReviews(progress)
    .map((id) => LIBRARY.find((s) => s.id === id))
    .filter((s): s is Song => !!s)
    .slice(0, 8);
  const ALL = [...userSongs(), ...LIBRARY];
  const personal = userSongs();
  const mine = ALL.filter((s) => songFor(s, prefs.instrument) && !isPersonal(s));
  const guitar = prefs.instrument === 'guitar';
  // Style choisi pour un autre instrument (ex. « Rap US » puis Guitare) : on l'oublie plutôt que d'afficher 0 morceau.
  if (filters.style && !mine.some((s) => s.style === filters.style)) filters.style = null;
  const songs = mine.filter(
    (s) =>
      (!filters.style || s.style === filters.style) &&
      (!filters.level || s.level === filters.level) &&
      (!filters.full || !!s.source) &&
      (!filters.famous || !!s.famous) &&
      (!filters.search || `${s.title} ${s.composer}`.toLowerCase().includes(filters.search.toLowerCase())),
  );
  // Guitare : rock, blues, folk et films d'abord ; cantiques et exercices en dernier.
  if (guitar) songs.sort((a, b) => guitarRank(a.style) - guitarRank(b.style));
  const todos = todoList();
  const todoOpen = todos.filter((x) => x.status !== 'done').length;
  const view = currentView(todos.length > 0);
  const tabs: [HomeView, string, number | ''][] = [
    ['todo', '📋 À faire', todoOpen || ''],
    ['resume', '🔁 Reprendre', reviews.length || ''],
    ['library', '📚 Bibliothèque', ''],
    ['mine', '🎵 Mes morceaux', personal.length || ''],
    ['files', '📁 Fichiers & coffre', imports.length || ''],
  ];
  const filtered = !!(filters.style || filters.level || filters.full || filters.famous || filters.search);

  const body = (() => {
    switch (view) {
      case 'todo':
        return todoHtml(imports) || '<p class="hint">Registre vide : ajoute des morceaux avec le bouton 📋 À faire du lecteur.</p>';
      case 'resume':
        return `${reviews.length ? `<section><h2>🔁 À réviser aujourd'hui <span class="muted">J+1, J+3, J+7, J+14, puis tous les mois</span></h2><div class="grid">${reviews.map((s) => songCard(s)).join('')}</div></section>` : ''}
          <section><h2>Joués récemment</h2>${recent.length ? `<div class="grid">${recent.map((s) => songCard(s)).join('')}</div>` : '<p class="hint">Aucun morceau joué pour l’instant.</p>'}</section>`;
      case 'mine':
        return `${vault.status === 'locked' ? `<section class="vault mine-vault"><h2>🔐 Mes morceaux protégés</h2>${unlockForm()}</section>` : ''}<section><div class="view-bar"><span class="muted">Transcriptions et morceaux importés en JSON / MIDI, jouables à tous les instruments.</span><button id="toTranscribe2" class="primary">🎧 Transcrire un morceau</button></div>
          ${personal.length ? `<div class="grid">${personal.map((s) => songCard(s)).join('')}</div>` : '<p class="hint">Aucun morceau personnel : transcris un mp3 avec 🎧 Transcrire.</p>'}</section>`;
      case 'files':
        return `<section id="vault" class="vault">${vaultHtml(vault)}</section>
          <section><h2>📁 Mes fichiers <span class="muted">sur cet appareil</span></h2>
            <p class="hint">Guitar Pro (.gp, .gp5, .gpx), MusicXML (.xml, .musicxml, .mxl) ou alphaTex.</p>
            <label class="drop" tabindex="0" for="file">Glisser des fichiers ici ou choisir…</label>
            <div class="grid">${imports
              .map(
                (i) => `<div class="card imported" style="--hue:${STYLE_LOOK.Import.hue}">
              <button class="open" data-import="${esc(i.id)}"><span class="cicon">📁</span><strong>${esc(i.name)}</strong><span class="meta">Importé</span></button>
              <button class="del" data-del="${esc(i.id)}" aria-label="Supprimer ${esc(i.name)}">✕</button></div>`,
              )
              .join('')}</div></section>`;
      default:
        return `<section>
          <div class="lib-bar">
            <input id="search" type="search" placeholder="🔎 Rechercher un morceau" value="${esc(filters.search)}" />
            <details class="lib-filters" ${filters.level || filters.famous || filters.full ? 'open' : ''}>
              <summary>Filtres${filters.level || filters.famous || filters.full ? ' •' : ''}</summary>
              <div class="lib-filters-pop">
                <select id="lvlSel" aria-label="Niveau">${[0, 1, 2, 3, 4, 5].map((l) => `<option value="${l}" ${(filters.level ?? 0) === l ? 'selected' : ''}>${l ? LEVEL_LABEL[l] : 'Tous niveaux'}</option>`).join('')}</select>
                <select id="kindSel" aria-label="Sélection"><option value="">Tous les morceaux</option><option value="famous" ${filters.famous ? 'selected' : ''}>⭐ Incontournables</option><option value="full" ${filters.full ? 'selected' : ''}>📜 Morceaux complets</option></select>
              </div>
            </details>
            <span class="count">${songs.length}</span>
            ${filtered ? '<button class="chip reset-filters" data-reset aria-label="Effacer les filtres">✕</button>' : ''}
          </div>
          <div class="genre-chips" role="group" aria-label="Styles"><button class="chip ${filters.style ? '' : 'on'}" data-genre="">Tous</button>${(guitar
            ? GUITAR_GENRES.filter((g) => mine.some((s) => s.style === g)).map((g) => [g, mine.filter((s) => s.style === g).length] as [string, number])
            : styleChips(mine, prefs.instrument === 'voice', guitar).filter(([, n]) => n)
          )
            .map(([st, n]) => `<button class="chip ${filters.style === st ? 'on' : ''}" data-genre="${esc(st)}">${STYLE_LOOK[st]?.icon ?? ''} ${esc(st)} <small>${n}</small></button>`)
            .join('')}</div>
          <div class="grid">${songs.map((s) => songCard(s)).join('')}</div>
        </section>`;
    }
  })();

  app.innerHTML = `
    <header class="top home-top">
      <div class="brand"><span class="logo">🎻</span><h1>String Coach</h1></div>
      <div class="seg" role="group" aria-label="Instrument">
        ${INSTRUMENT_IDS.map((id) => `<button data-inst="${id}" aria-pressed="${prefs.instrument === id}">${INSTRUMENTS[id].icon} ${INSTRUMENTS[id].label}</button>`).join('')}
      </div>
      <div class="main-actions">${mainActions()}</div>
      <details class="menu">
        <summary aria-label="Menu">☰</summary>
        <div class="menu-pop"><button id="toDashboard">📊 Mon tableau de bord</button>${menuActions()}</div>
      </details>
      <button id="account" class="account" hidden></button>
    </header>
    <nav class="home-views" role="tablist" aria-label="Afficher">
      ${tabs.map(([id, label, n]) => `<button role="tab" data-view="${id}" aria-selected="${view === id}">${label}${n !== '' ? ` <small>${n}</small>` : ''}</button>`).join('')}
    </nav>
    <input id="file" type="file" accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.tex,.txt" multiple hidden />
    <main class="home view-${view}">${body}</main>`;

  const rerender = () => renderHome(app, open, onCourse, onExercises, onHarmony, onChords, onVoice, onAcademy);
  app.querySelector('#toHarmony')!.addEventListener('click', onHarmony);
  app.querySelector('#toChords')!.addEventListener('click', () => onChords());
  app.querySelector('#toVoice')!.addEventListener('click', () => onVoice());
  app.querySelector('#toImportLib')!.addEventListener('click', () => openLibraryImport(() => rerender()));
  const transcribe = () =>
    openTranscriber((song) => pickInstrument(song, () => open({ kind: 'library', song })), rerender, () => {
      setView('mine');
      rerender();
    });
  app.querySelector('#toTranscribe')!.addEventListener('click', transcribe);
  app.querySelector('#toTranscribe2')?.addEventListener('click', transcribe);
  app.querySelector('#toDashboard')!.addEventListener('click', () => openDashboard(open, rerender));
  on(app, '[data-view]', 'click', (b) => {
    setView(b.dataset.view as HomeView);
    rerender();
  });
  app.querySelector('#toMicTest')!.addEventListener('click', () => openMicTest());
  app.querySelector('#toExercises')!.addEventListener('click', onExercises);
  app.querySelector('#toCourse')!.addEventListener('click', onCourse);
  app.querySelector('#toAcademy')?.addEventListener('click', onAcademy);
  bindAccount(app.querySelector<HTMLButtonElement>('#account')!);
  // Menu ☰ : se ferme après un choix ou un clic ailleurs.
  const menu = app.querySelector<HTMLDetailsElement>('.menu')!;
  menu.querySelectorAll('.menu-pop button').forEach((b) => b.addEventListener('click', () => (menu.open = false)));
  if (!menuCloser) {
    menuCloser = true;
    document.addEventListener('click', (e) => document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach((d) => !d.contains(e.target as Node) && (d.open = false)));
  }

  on(app, '[data-inst]', 'click', (b) => {
    prefs.instrument = b.dataset.inst as InstrumentId;
    savePrefs();
    rerender();
  });
  on(app, '[data-genre]', 'click', (b) => {
    filters.style = !b.dataset.genre || filters.style === b.dataset.genre ? null : b.dataset.genre;
    rerender();
  });
  on(app, '[data-reset]', 'click', () => {
    filters.style = null;
    filters.level = null;
    filters.full = false;
    filters.famous = false;
    filters.search = '';
    rerender();
  });
  app.querySelector<HTMLSelectElement>('#lvlSel')?.addEventListener('change', (e) => {
    filters.level = Number((e.target as HTMLSelectElement).value) || null;
    rerender();
  });
  app.querySelector<HTMLSelectElement>('#kindSel')?.addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    filters.famous = v === 'famous';
    filters.full = v === 'full';
    rerender();
  });
  const searchEl = app.querySelector<HTMLInputElement>('#search');
  searchEl?.addEventListener('change', () => {
    filters.search = searchEl.value;
    rerender();
  });
  on(app, '[data-song]', 'click', (b) => {
    const song = ALL.find((s) => s.id === b.dataset.song)!;
    // Mes morceaux : jouables à tous les instruments, on demande avec lequel.
    if (isPersonal(song)) pickInstrument(song, () => open({ kind: 'library', song }));
    else open({ kind: 'library', song });
  });
  // Registre « À faire »
  on(app, '[data-todo-status]', 'click', (b) => {
    const it = todoList().find((x) => x.id === b.dataset.todoStatus);
    if (it) setTodoStatus(it.id, NEXT_STATUS[it.status]);
    rerender();
  });
  on(app, '[data-todo-del]', 'click', (b) => {
    const it = todoList().find((x) => x.id === b.dataset.todoDel);
    if (it && confirm(`Retirer « ${it.title} » du registre ?`)) removeTodo(it.id);
    rerender();
  });
  on(app, '[data-todo-open]', 'click', (b) => {
    const it = todoList().find((x) => x.id === b.dataset.todoOpen);
    if (!it) return;
    const t = todoTarget(it, imports);
    if (!t) return void app.querySelector<HTMLInputElement>('#file')?.click();
    // Registre de violon : on ouvre au violon.
    prefs.instrument = 'violin';
    savePrefs();
    if (t.kind === 'library') open({ kind: 'library', song: t.song });
    else open({ kind: 'file', id: t.imp.id, name: t.imp.name, data: t.imp.data, origin: 'import' });
  });
  on(app, '[data-import]', 'click', (b) => {
    const imp = imports.find((i) => i.id === b.dataset.import)!;
    open({ kind: 'file', id: imp.id, name: imp.name, data: imp.data, origin: 'import' });
  });
  on(app, '[data-del]', 'click', async (b) => {
    await deleteImport(b.dataset.del!);
    rerender();
  });

  // Import local
  const fileEl = app.querySelector<HTMLInputElement>('#file')!;
  const drop = app.querySelector<HTMLLabelElement>('.drop');
  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    let last = null;
    for (const f of files) last = await saveImport(f);
    if (files.length === 1 && last) open({ kind: 'file', id: last.id, name: last.name, data: last.data, origin: 'import' });
    else rerender();
  };
  fileEl.addEventListener('change', () => handleFiles(fileEl.files));
  if (drop) {
    drop.addEventListener('keydown', (e) => e.key === 'Enter' && fileEl.click());
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('over');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      handleFiles(e.dataTransfer?.files ?? null);
    });
  }

  bindVault(app, vault, open, rerender);
}

function songCard(s: Song): string {
  const rec = progress.songs[s.id];
  const look = STYLE_LOOK[s.style] ?? { icon: '🎵', hue: 220 };
  return `<button class="card" data-song="${s.id}" style="--hue:${look.hue}">
    <span class="cicon">${look.icon}</span>
    <span class="style">${esc(s.style)}</span>
    <strong>${esc(s.title)}</strong>
    <span class="meta">${esc(s.composer)}</span>
    ${s.source ? '<span class="full-badge">Complet</span>' : ''}
    <span class="card-foot"><span class="lvl l${s.level}">${LEVEL_LABEL[s.level]}</span>${rec ? starsHtml(rec.stars) : '<span class="new">Nouveau</span>'}</span>
  </button>`;
}

// ---------- Coffre ----------
const unlockForm = () => `
        <form id="vUnlock" class="vault-unlock">
          <input id="vPass" type="password" placeholder="Mot de passe du coffre" autocomplete="current-password" required />
          <label class="check"><input id="vRemember" type="checkbox" checked /> Rester déverrouillé sur cet appareil</label>
          <button class="primary" type="submit">🔓 Déverrouiller</button>
          <span id="vMsg" class="hint"></span>
        </form>`;

function vaultHtml(v: VaultState): string {
  const head = `<h2>🔒 Mon coffre <span class="muted">chansons protégées, chiffrées</span></h2>`;
  const addTool = (label: string) => `
    <details class="vault-add">
      <summary>${label}</summary>
      <p class="hint">Choisis tes fichiers (Guitar Pro, MusicXML). Ils sont chiffrés ici, dans ton navigateur : rien n'est envoyé. Tu télécharges ensuite les fichiers chiffrés et tu les déposes sur GitHub, dans <code>public/vault/</code>.</p>
      ${v.status === 'empty' ? `<input id="vNew1" type="password" placeholder="Nouveau mot de passe (12 caractères min.)" autocomplete="new-password" />
      <input id="vNew2" type="password" placeholder="Confirme le mot de passe" autocomplete="new-password" />` : ''}
      <input id="vFiles" type="file" accept=".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl" multiple />
      <button id="vPrepare" class="primary">Chiffrer et télécharger</button>
      <p id="vAddMsg" class="hint"></p>
    </details>`;
  switch (v.status) {
    case 'empty':
      return `${head}<p class="hint">Ton coffre est vide. Ajoute tes chansons achetées (Songsterr, MuseScore…) : elles seront publiées chiffrées, illisibles sans ton mot de passe. <a href="https://github.com/nikehatzfeld/string-coach/blob/main/docs/pop-a-importer.md" target="_blank" rel="noopener">Idées de chansons</a></p>${addTool('➕ Créer le coffre')}`;
    case 'error':
      return `${head}<p class="hint">${esc(v.message)}</p>`;
    case 'locked':
      return `${head}
        ${unlockForm()}`;
    case 'unlocked': {
      const files = v.entries.filter((e) => !isPackFile(e));
      return `${head}
        <div class="vault-bar"><span class="muted">${files.length} fichier${files.length > 1 ? 's' : ''}${files.length < v.entries.length ? ' · tes morceaux transcrits sont dans « Mes morceaux »' : ''}</span><button id="vLock">🔒 Verrouiller</button></div>
        <div class="grid">${files
          .map((e) => `<button class="card" data-vault="${e.id}" style="--hue:${STYLE_LOOK.Coffre.hue}"><span class="cicon">🔐</span><span class="style">Coffre</span><strong>${esc(e.name)}</strong>
          <span class="card-foot">${progress.songs[`vault:${e.id}`] ? starsHtml(progress.songs[`vault:${e.id}`].stars) : '<span class="new">Nouveau</span>'}</span></button>`)
          .join('')}</div>
        ${addTool('➕ Ajouter des chansons')}`;
    }
  }
}

function bindVault(app: HTMLElement, v: VaultState, open: OpenFn, rerender: () => void): void {
  const form = app.querySelector<HTMLFormElement>('#vUnlock');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = app.querySelector<HTMLElement>('#vMsg')!;
    msg.textContent = 'Déverrouillage…';
    try {
      await unlock(app.querySelector<HTMLInputElement>('#vPass')!.value, app.querySelector<HTMLInputElement>('#vRemember')!.checked);
      msg.textContent = 'Ajout de tes morceaux…';
      packsSynced = false;
      rerender();
    } catch (err) {
      msg.textContent = err instanceof WrongPasswordError ? 'Mot de passe incorrect.' : 'Impossible d’ouvrir le coffre.';
    }
  });
  app.querySelector('#vLock')?.addEventListener('click', () => {
    lock();
    packsSynced = false;
    rerender();
  });
  if (v.status === 'unlocked') {
    on(app, '[data-vault]', 'click', async (b) => {
      const entry = v.entries.find((e) => e.id === b.dataset.vault)!;
      b.classList.add('loading');
      try {
        const data = await fetchEntry(entry);
        open({ kind: 'file', id: entry.id, name: entry.name, data, origin: 'vault' });
      } catch (err) {
        b.classList.remove('loading');
        toast(`Impossible d’ouvrir « ${esc(entry.name)} » : ${esc((err as Error).message)}`);
      }
    });
  }
  app.querySelector('#vPrepare')?.addEventListener('click', async () => {
    const msg = app.querySelector<HTMLElement>('#vAddMsg')!;
    const files = [...(app.querySelector<HTMLInputElement>('#vFiles')!.files ?? [])];
    if (!files.length) return void (msg.textContent = 'Choisis au moins un fichier.');
    let pw: string | undefined;
    if (v.status === 'empty') {
      pw = app.querySelector<HTMLInputElement>('#vNew1')!.value;
      if (pw.length < 12) return void (msg.textContent = 'Mot de passe trop court (12 caractères minimum).');
      if (pw !== app.querySelector<HTMLInputElement>('#vNew2')!.value) return void (msg.textContent = 'Les mots de passe ne correspondent pas.');
    }
    msg.textContent = 'Chiffrement…';
    try {
      const res = await prepareAddition(files, pw);
      for (const f of res.files) download(f.path, f.data);
      msg.innerHTML = `${res.files.length} fichier(s) téléchargé(s). Dépose-les tous sur <a href="${UPLOAD_URL}" target="_blank" rel="noopener">GitHub › public/vault</a> (remplace <code>vault.json</code>), puis valide. Ton coffre contiendra ${res.count} chanson(s) après la mise à jour du site (1 à 2 min).`;
    } catch (err) {
      msg.textContent = (err as Error).message;
    }
  });
}

/** Guitare : genres mis en avant (puces au-dessus de la grille) et ordre d'affichage. */
const GUITAR_GENRES = ['Cordes à vide', 'Rock & riffs', 'Blues', 'Folk & monde', 'Gospel & jazz', 'Chanson française', 'Noël', 'Comptines', 'Guitare classique'];
const guitarRank = (style: string) => {
  const i = GUITAR_GENRES.indexOf(style);
  return i >= 0 ? i : style === 'Chants & cantiques' || style === 'Exercices' || style === 'Gammes & arpèges' ? 99 : 50;
};

/** Filtres de styles : ceux de l'instrument (avec le nombre de morceaux) ; pour la voix, tous les genres chantés en tête ; pour la guitare, rock et blues en tête. */
function styleChips(songs: Song[], voice: boolean, guitar = false): [string, number][] {
  const count = new Map<string, number>();
  for (const s of songs) count.set(s.style, (count.get(s.style) ?? 0) + 1);
  const order: string[] = voice
    ? [...VOCAL_GENRES, ...STYLE_ORDER.filter((s) => !(VOCAL_GENRES as readonly string[]).includes(s))]
    : guitar
      ? [...STYLE_ORDER].sort((a, b) => guitarRank(a) - guitarRank(b))
      : [...STYLE_ORDER];
  return order.filter((s) => count.get(s) || (voice && (VOCAL_GENRES as readonly string[]).includes(s))).map((s) => [s, count.get(s) ?? 0]);
}

/** Actions principales, selon l'instrument (le reste est dans le menu ☰). */
function mainActions(): string {
  switch (prefs.instrument) {
    case 'violin':
      return '<button id="toAcademy" class="primary" title="Évaluation, séance du jour adaptée, tableau de bord">🧭 Mon parcours</button>';
    case 'guitar':
      return '<button id="toCourse" class="primary">🎓 Cours</button><button id="toChords">🎸 Accords</button>';
    case 'voice':
      return '<button id="toVoice" class="primary">🎤 Studio voix</button><button id="toCourse">🎓 Cours</button>';
    default:
      return '<button id="toCourse" class="primary">🎓 Cours</button>';
  }
}

function menuActions(): string {
  const items: [string, string, string][] = [
    ['toCourse', '🎓 Cours', ''],
    ['toExercises', '💪 Exercices', ''],
    ['toHarmony', '🎼 Harmonie et improvisation', ''],
    ['toChords', '🎸 Accords', ''],
    ['toVoice', '🎤 Studio voix', ''],
    ['toImportLib', '📥 Importer des morceaux', 'Charger une bibliothèque (JSON) ou un fichier MIDI'],
    ['toTranscribe', '🎧 Transcrire un enregistrement', 'Transformer un mp3 en partition (reste sur ton appareil)'],
    ['toMicTest', '🎤 Tester le micro', 'Vérifier que le micro entend ton instrument'],
  ];
  const shown = mainActions();
  return items.filter(([id]) => !shown.includes(`"${id}"`)).map(([id, label, title]) => `<button id="${id}" title="${title}">${label}</button>`).join('');
}

/** Choix de l'instrument avant d'ouvrir un morceau personnel (voix, flûte, violon, guitare). */
export function pickInstrument(song: Song, go: () => void): void {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  const order: InstrumentId[] = ['voice', 'recorder', 'violin', 'guitar'];
  back.innerHTML = `
    <div class="modal inst-pick" role="dialog" aria-label="Choisir l’instrument">
      <h2>${esc(song.title)}</h2>
      <p class="hint">Avec quel instrument veux-tu travailler ce morceau ? Tu pourras changer ensuite dans le lecteur.</p>
      <div class="inst-grid">${order
        .filter((id) => INSTRUMENTS[id])
        .map((id) => `<button data-pick="${id}" class="${prefs.instrument === id ? 'primary' : ''}">${INSTRUMENTS[id].icon} ${INSTRUMENTS[id].label}</button>`)
        .join('')}</div>
      <div class="modal-actions"><button class="ghost" data-cancel>Annuler</button></div>
    </div>`;
  document.body.appendChild(back);
  back.querySelector<HTMLButtonElement>(`[data-pick="${prefs.instrument}"]`)?.focus();
  back.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const id = t.closest<HTMLElement>('[data-pick]')?.dataset.pick as InstrumentId | undefined;
    if (id) {
      prefs.instrument = id;
      savePrefs();
      back.remove();
      return go();
    }
    if (t === back || t.closest('[data-cancel]')) back.remove();
  });
}

type Imported = Awaited<ReturnType<typeof listImports>>[number];

/** Morceau à ouvrir pour une entrée du registre : bibliothèque, Mes morceaux ou fichier importé (par mot-clé). */
function todoTarget(it: TodoItem, imports: Imported[]): { kind: 'library'; song: Song } | { kind: 'file'; imp: Imported } | null {
  if (it.songId) {
    const song = [...userSongs(), ...LIBRARY].find((s) => s.id === it.songId);
    return song ? { kind: 'library', song } : null;
  }
  if (!it.match) return null;
  const re = new RegExp(it.match, 'i');
  const mine = userSongs().find((s) => re.test(s.title));
  if (mine) return { kind: 'library', song: mine };
  const imp = imports.find((i) => re.test(i.name));
  return imp ? { kind: 'file', imp } : null;
}

const TODO_GROUPS: [TodoItem['group'], string][] = [
  ['plan', '🗓 Programme 2027 · 2 mois par morceau'],
  ['option', '🔀 Options pour le 6e morceau'],
  ['modern', '🎸 Plus modernes & rythmés · libres de droits'],
  ['rhythm', '🥁 Rythmés · libres de droits'],
  ['lyric', '🎻 Célèbres & lyriques · libres de droits'],
  ['discover', '🌍 Nouvelles découvertes · libres de droits'],
  ['idea', '💡 Idées / plus tard'],
];

function todoHtml(imports: Imported[]): string {
  const all = todoList();
  if (!all.length) return '';
  const done = all.filter((x) => x.group === 'plan' && x.status === 'done').length;
  const plan = all.filter((x) => x.group === 'plan').length;
  const row = (it: TodoItem) => {
    const t = todoTarget(it, imports);
    return `<li class="todo-row ${it.status}">
      <button class="todo-status" data-todo-status="${esc(it.id)}" title="Changer l’état">${STATUS_LABEL[it.status]}</button>
      <div class="todo-main">
        <strong>${esc(it.title)}</strong>${it.when ? ` <span class="todo-when">${esc(it.when)}</span>` : ''}
        ${it.theme ? `<span class="todo-theme">🎯 ${esc(it.theme)}</span>` : ''}
        ${it.note ? `<span class="todo-note">${esc(it.note)}</span>` : ''}
      </div>
      <button class="${t ? 'primary' : ''}" data-todo-open="${esc(it.id)}" title="${t ? 'Ouvrir au violon' : 'Importer la partition (MusicXML, Guitar Pro) : son nom doit contenir « ' + esc(it.match ?? '') + ' »'}">${t ? '▶ Travailler' : '📥 Importer'}</button>
      <button class="ghost todo-del" data-todo-del="${esc(it.id)}" aria-label="Retirer ${esc(it.title)}">✕</button>
    </li>`;
  };
  return `<section class="todo-box"><p class="muted">${done} / ${plan} morceaux du programme terminés</p>
    ${TODO_GROUPS.map(([g, label]) => {
      const items = all.filter((x) => x.group === g);
      return items.length ? `<h3>${label}</h3><ul class="todo-list">${items.map(row).join('')}</ul>` : '';
    }).join('')}
  </section>`;
}

// ---------- Onglets de l'accueil ----------
type HomeView = 'todo' | 'resume' | 'library' | 'mine' | 'files';
const VIEW_KEY = 'string-coach:home-view';
const VIEWS: HomeView[] = ['todo', 'resume', 'library', 'mine', 'files'];
function currentView(hasTodo: boolean): HomeView {
  const v = localStorage.getItem(VIEW_KEY) as HomeView | null;
  return v && VIEWS.includes(v) ? v : hasTodo ? 'todo' : 'library';
}
function setView(v: HomeView): void {
  localStorage.setItem(VIEW_KEY, v);
}

// ---------- Tableau de bord (menu ☰) ----------
/** Niveau, série, objectif du jour, défi et badges : sortis de l'accueil, ouverts depuis le menu. */
export function openDashboard(open: OpenFn, onClose: () => void): void {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  const draw = () => {
    const lvl = levelInfo(progress.xp);
    const streak = currentStreak(progress);
    const minutes = dailyMinutes(progress);
    const goal = progress.daily.goal;
    const challenge = todayChallenge();
    const chSong = challenge ? LIBRARY.find((s) => s.id === challenge.songId) : undefined;
    const chDone = challenge && progress.challengeDoneDay === challenge.day;
    const earned = BADGES.filter((b) => progress.badges[b.id]).length;
    back.innerHTML = `
    <div class="modal dashboard" role="dialog" aria-label="Mon tableau de bord">
      <h2>📊 Mon tableau de bord</h2>
      <section class="dash">
        <div class="tile level-tile">
          ${ring(lvl.into / lvl.needed, String(lvl.level), 'lvl')}
          <div><span class="tile-label">Niveau ${lvl.level}</span><strong>${levelTitle(lvl.level)}</strong>
          <span class="tile-sub">${lvl.into} / ${lvl.needed} XP</span></div>
        </div>
        <div class="tile streak-tile ${streak ? 'hot' : ''}">
          <span class="flame">${streak ? '🔥' : '🌱'}</span>
          <div><span class="tile-label">Série</span><strong>${streak} jour${streak > 1 ? 's' : ''}</strong>
          <span class="tile-sub">Record ${progress.streak.best}</span></div>
        </div>
        <div class="tile goal-tile">
          ${ring(minutes / goal, `${minutes}′`, minutes >= goal ? 'done' : 'goal')}
          <div><span class="tile-label">Objectif du jour</span><strong>${minutes >= goal ? 'Atteint ✔' : `${goal - minutes} min restantes`}</strong>
          <span class="tile-sub goal-edit"><button data-goal="-5" aria-label="Réduire l’objectif">−</button> ${goal} min <button data-goal="5" aria-label="Augmenter l’objectif">+</button></span></div>
        </div>
        ${
          chSong
            ? `<button class="tile challenge-tile ${chDone ? 'done' : ''}" data-challenge="${chSong.id}">
            <span class="tile-label">🎯 Défi du jour ${chDone ? '· réussi' : '· +100 XP'}</span>
            <strong>${esc(chSong.title)}</strong>
            <span class="tile-sub">${chDone ? 'Reviens demain pour un nouveau défi' : `Obtiens ${'★'.repeat(challenge!.stars)} en pas à pas ou en jeu`}</span>
          </button>`
            : ''
        }
      </section>
      <h3>🏅 Badges <span class="muted">${earned} / ${BADGES.length}</span></h3>
      <div class="badges">
        ${BADGES.map((b) => `<span class="badge ${progress.badges[b.id] ? 'on' : ''}" title="${esc(b.name)} : ${esc(b.description)}" tabindex="0"><span class="bicon">${b.icon}</span><span class="bname">${esc(b.name)}</span></span>`).join('')}
      </div>
      <div class="modal-actions"><button class="ghost" data-close>Fermer</button></div>
    </div>`;
  };
  draw();
  document.body.appendChild(back);
  const close = () => {
    back.remove();
    onClose();
  };
  back.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const g = t.closest<HTMLElement>('[data-goal]')?.dataset.goal;
    if (g) {
      progress.daily.goal = Math.max(5, Math.min(120, progress.daily.goal + Number(g)));
      persist();
      return draw();
    }
    const ch = t.closest<HTMLElement>('[data-challenge]')?.dataset.challenge;
    if (ch) {
      const song = LIBRARY.find((x) => x.id === ch);
      back.remove();
      if (song) open({ kind: 'library', song }, 'step');
      return;
    }
    if (t === back || t.closest('[data-close]')) close();
  });
}
