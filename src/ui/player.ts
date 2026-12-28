import type * as alphaTab from '@coderline/alphatab';
import { synth } from '@coderline/alphatab';
import { legatoFlags, notePositions, sectionsFor, songToAlphaTex, type Section, type Song } from '../songs/alphatex';
import { fingerNote, INSTRUMENTS } from '../songs/instruments';
import { centsToNearestOctave, freqToMidiFloat, midiName } from '../songs/notation';
import { centsStats, summarize, type NoteLog } from '../academy/metrics';
import { critique } from '../academy/critique';
import { logAttempt } from '../academy/store';
import { playHook } from '../academy/hook';
import { fingerLabel, fingerVariant, placeMelody, positionLabel, solfege, type Placed } from '../songs/positions';
import { MicPitchDetector, type PitchReading } from '../practice/pitch-detector';
import { StepTrainer, type StepTarget, type TrainerUpdate } from '../practice/step-trainer';
import { GameJudge, type GameNote } from '../game/judge';
import { Highway } from '../game/highway';
import { CrowdSound, Hype, Stage } from '../game/crowd';
import { checkBadges, recordResult } from '../game/progress';
import type { Exercise } from '../songs/exercise-bank';
import { ScoreKeeper, type Judgment } from '../game/scoring';
import { persist, progress, setPracticeActive, todayChallenge } from '../game/store';
import { prefs, savePrefs } from '../state/prefs';
import { openMicTest } from './mic-test';
import { RecorderBoard } from './recorder-board';
import { isRap } from '../songs/rap-originals';
import { positionVersion, versionLabel } from '../songs/position-version';
import { academy } from '../academy/store';
import { globalLevel } from '../academy/coach';
import { RapVoice, speechSupported, voicesFor } from '../audio/rap-voice';
import { loadAudio } from '../state/audio-store';
import { inTodo, toggleTodo } from '../state/todo';
import { SingJudge } from '../game/sing';
import { SingLane } from '../game/sing-lane';
import { LyricsStrip } from './lyrics-strip';
import { lyricsOf, lyricSyllables } from '../songs/lyrics';
import { PitchTrace } from './voice-board';
import { recorderTip } from '../songs/recorder';
import { chartFromSong } from '../courses/chords-content';
import { bothToAlphaTex, chordChanges, chordsToAlphaTex, strumPattern } from '../songs/guitar-tex';
import { ChordJudge, type ChordEvent } from '../game/chord-judge';
import { ChordListener, chordHeardLoosely, matchChord } from '../practice/chord-detector';
import { chordNameFr, setEasyChords } from '../songs/chords';
import { chordDiagram } from './chord-diagram';
import { Fingerboard, suggestedFinger, type BoardNote } from './fingerboard';
import { ScoreView, type ViewMode } from './score-view';
import { byId as $, esc, on } from './dom';
import { showResults, showSummary, toast } from './results';
import { stopSummary } from '../academy/stop-summary';
import { isMetronomeRunning, setSuggestedTempo, startMetronome, stopMetronome } from './metronome';
import { startVoice, stopVoice, voiceSupported, type VoiceCommand } from './voice';

export type Source =
  | { kind: 'library'; song: Song }
  | { kind: 'file'; id: string; name: string; data: ArrayBuffer | Uint8Array; origin: 'import' | 'vault' };

type Mode = 'live' | 'step' | 'game';

export function sourceId(s: Source): string {
  return s.kind === 'library' ? s.song.id : `${s.origin}:${s.id}`;
}


let cleanup: (() => void) | null = null;

export function closePlayer(): void {
  cleanup?.();
  cleanup = null;
}

export function openPlayer(app: HTMLElement, source: Source, onExit: () => void, initialMode: Mode = 'live'): void {
  closePlayer();
  const inst = INSTRUMENTS[prefs.instrument];
  // Morceau personnel : jouable à tous les instruments, choix direct dans l'en-tête.
  const personal = source.kind === 'library' && /^(user|lib|midi)-/.test(source.song.id);
  // Violon : version 1re position / jusqu'en 3e (transposée si besoin), selon le choix ou le niveau du parcours.
  const baseSong = source.kind === 'library' ? source.song : null;
  const versionable = !!baseSong && inst.id === 'violin' && baseSong.style !== 'Exercices' && !baseSong.string && !baseSong.position && !/~pos\d$/.test(baseSong.id) && baseSong.level <= 4;
  let versionNote = '';
  if (versionable && baseSong) {
    const st = academy();
    const auto = !st.placed && !st.attempts.length ? null : globalLevel(st).stage < 5 ? 1 : globalLevel(st).stage < 7 ? 3 : null;
    const want = prefs.violinVersion === 'pos1' ? 1 : prefs.violinVersion === 'pos3' ? 3 : prefs.violinVersion === 'auto' ? auto : null;
    const ver = want ? (positionVersion(baseSong, want) ?? (want === 1 ? positionVersion(baseSong, 3) : null)) : null;
    if (ver) {
      source = { kind: 'library', song: ver };
      versionNote = versionLabel(baseSong, ver);
    }
  }
  // Rap : le chant est jugé sur le placement (flow), pas sur la justesse.
  const rapFlow = inst.kind === 'voice' && source.kind === 'library' && (isRap(source.song.style) || !!source.song.flow);
  // Rap : les vers sont dits par une vraie voix (synthèse vocale) à la place des notes « ooh ».
  const spoken = rapFlow && source.kind === 'library' ? source.song.spoken : undefined;
  const rapVoice = spoken && source.kind === 'library' && speechSupported() ? new RapVoice(spoken, source.song.tempo) : null;
  if (rapVoice) rapVoice.voiceName = prefs.rapVoice;
  const tolerance = () => (rapFlow ? 1200 : inst.kind === 'voice' ? prefs.voiceTolerance : prefs.tolerance);
  const title = source.kind === 'library' ? source.song.title : source.name;
  const songId = sourceId(source);
  const best = progress.songs[songId];
  let mode: Mode = initialMode;
  let mic: MicPitchDetector | null = null;

  // Guitare : choix entre tablature de la mélodie et tablature d'accords (si le morceau a des accords).
  const gChords = inst.id === 'guitar' && source.kind === 'library' && !source.song.tex && !!chordsToAlphaTex(source.song, { backing: false, melody: false });
  /** Tablature affichée à la guitare : mélodie, accords, ou les deux l'une sous l'autre. */
  const gView = (): 'notes' | 'chords' | 'both' => (gChords ? prefs.guitarView : 'notes');
  const chordView = () => gView() !== 'notes';
  const gTracks = () => (gView() === 'both' ? [0, 1] : [0]);
  const gViewMode = () => (gView() === 'chords' ? 'tab' : gView() === 'both' ? 'score-tab' : prefs.views[inst.id]);
  if (chordView()) mode = 'live';
  app.innerHTML = `
    <div class="player mode-${mode} inst-${inst.id}${chordView() ? ' gchords' : ''}">
    <header class="top player-top">
      <button id="back" class="ghost" aria-label="Retour">←</button>
      <div class="ptitle"><h1 title="${best ? `Record ${best.best.toLocaleString('fr-FR')} · ${'★'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)}` : esc(title)}">${esc(title)}</h1>${
        personal
          ? `<select id="instSel" class="pinst" aria-label="Instrument">${(['voice', 'recorder', 'violin', 'guitar'] as const).map((id) => `<option value="${id}" ${prefs.instrument === id ? 'selected' : ''}>${INSTRUMENTS[id].icon} ${INSTRUMENTS[id].label}</option>`).join('')}</select>`
          : `<span class="pinst muted">${inst.icon} ${inst.label}</span>`
      }</div>
      <div class="seg modes" role="group" aria-label="Mode">
        <button data-mode="live" title="Écouter le morceau">🎧<span class="ml"> Écoute</span></button>
        <button data-mode="step" title="Pas à pas, avec l'accordeur">🎯<span class="ml"> Pas à pas</span></button>
        <button data-mode="game" title="Jeu façon Guitar Hero et play-along">🎮<span class="ml"> Jeu</span></button>
      </div>
    <div class="toolbar">
      ${gChords ? `<div class="seg gview no-game" role="group" aria-label="Que jouer"><button data-gtab="notes" aria-pressed="${gView() === 'notes'}" title="La mélodie, note par note (corde et case)">🎼 Mélodie</button><button data-gtab="chords" aria-pressed="${gView() === 'chords'}" title="Les accords à gratter (↓ ↑)">🎸 Accords</button><button data-gtab="both" aria-pressed="${gView() === 'both'}" title="La mélodie et les accords l'une sous l'autre">🎼+🎸</button></div>` : ''}
      <button id="play" class="primary only-live" disabled>▶ Lecture</button>
      <button id="stop" class="only-live" disabled aria-label="Stop">■</button>
      <div class="bpm" role="group" aria-label="Tempo">
        <button id="bpmDown" aria-label="Ralentir de 5 BPM">−</button>
        <label title="Tempo (BPM)">♩ <input id="bpm" type="number" min="30" max="240" step="1" inputmode="numeric" aria-label="Tempo en BPM" /></label>
        <button id="bpmUp" aria-label="Accélérer de 5 BPM">+</button>
        <label class="more">♩ Tempo <input id="bpmRange" type="range" min="30" max="240" step="1" aria-label="Tempo" /></label>
        <button id="bpmReset" class="ghost more" title="Tempo d'origine">↺</button>
      </div>
      <div class="game-opts only-game">
      <div class="game-views seg" role="group" aria-label="Affichage du jeu">
        <button data-gview="highway" title="Piste façon Guitar Hero" aria-pressed="${prefs.gameView === 'highway'}">🎮</button>
        <button data-gview="score" title="Partition (play-along)" aria-pressed="${prefs.gameView === 'score'}">🎼</button>
      </div>
      <div class="seg gpace" role="group" aria-label="Rythme du jeu">
        <button data-pace="rythme" aria-pressed="${!prefs.gameWait}" title="La musique avance en rythme : joue chaque note à temps">▶<span class="ml"> En rythme</span></button>
        <button data-pace="note" aria-pressed="${prefs.gameWait}" title="Note par note : la musique s'arrête sur chaque note et repart dès que tu la joues juste">👣<span class="ml"> Note par note</span></button>
      </div>
      ${gChords ? `<div class="seg gpart" role="group" aria-label="Je joue">
        <button data-gpart="notes" title="Tu joues la mélodie, note par note">🎵 Notes</button>
        <button data-gpart="chords" title="Tu grattes les accords (diagrammes et sens du grattage)">🎸 Accords</button>
        <button data-gpart="duo" title="À deux : l'un joue la mélodie, l'autre les accords">👥 À deux</button>
      </div>` : ''}
      </div>
      <select id="section" aria-label="Partie à travailler" hidden></select>
      <span id="rangeBox" class="range-box" hidden>mes. <input id="rFrom" type="number" min="1" inputmode="numeric" aria-label="Première mesure" /> à <input id="rTo" type="number" min="1" inputmode="numeric" aria-label="Dernière mesure" /> <button id="rOnce" title="Écouter ce passage une fois">▶ Une fois</button> <button id="rOk" class="primary" title="Travailler ces mesures en boucle">🔁 En boucle</button></span>
 ${inst.id === 'guitar' && source.kind === 'library' && chartFromSong(source.song) ? '<button id="chordsBtn" class="more" title="S’entraîner aux accords du morceau au micro (grattage, capo)">🎤 Entraînement accords</button>' : ''}
      ${source.kind === 'library' ? `<button id="todoBtn" class="more" aria-pressed="${inTodo(source.song.id)}" title="Ajouter au registre « À faire » de l’accueil">📋 À faire</button>` : ''}
      <button id="tunerBtn" title="Accordeur" aria-label="Accordeur">🎚</button>
      <button id="voiceBtn" class="voice-btn" aria-pressed="false" ${voiceSupported() ? '' : 'disabled'} title="${voiceSupported() ? 'Commandes vocales : touche pour activer, puis dis « joue », « pause », « reprends », « stop », « recommence », « boucle », « plus vite », « moins vite », « tempo 80 », « partie 2 »' : 'Commandes vocales indisponibles dans ce navigateur (Chrome, Edge ou Safari)'}" aria-label="Commandes vocales">🗣 Voix</button>
      <button id="moreBtn" class="ghost more-btn" aria-expanded="false" aria-label="Plus de réglages">⚙</button>
      <button id="loop" class="only-live" aria-pressed="false" title="Écouter en boucle (le morceau ou le passage choisi)" aria-label="En boucle">🔁</button>
      <button id="metro" class="only-live more" aria-pressed="false">Métronome</button>
      <button id="countin" class="only-live more" aria-pressed="false">Décompte</button>
      ${personal ? `<span id="musicInfo" class="music-info">${source.kind === 'library' && source.song.audio ? '⏳ Instru…' : '🔇 Pas d’instru enregistrée pour ce morceau : retranscris-le depuis le mp3 (stéréo) pour avoir la musique.'}</span>` : ''}
      <button id="sndBtn" class="snd-btn" title="Ce que tu entends, en écoute comme en jeu : touche pour changer (musique originale / notes / les deux)">🔊 …</button>
      <button id="backing" class="more" aria-pressed="${prefs.backing}" hidden title="Fond musical : accords, basse et batterie">🎶 Accompagnement</button>
      ${versionable ? `<select id="verSel" title="Version du morceau : sans démanché, ou jusqu’en 3e position (transposée si besoin)${versionNote ? ` · ${versionNote}` : ''}" aria-label="Version">
        <option value="auto" ${prefs.violinVersion === 'auto' ? 'selected' : ''}>🎻 Version auto (selon mon niveau)</option>
        <option value="orig" ${prefs.violinVersion === 'orig' ? 'selected' : ''}>Version originale</option>
        <option value="pos1" ${prefs.violinVersion === 'pos1' ? 'selected' : ''}>1re position uniquement</option>
        <option value="pos3" ${prefs.violinVersion === 'pos3' ? 'selected' : ''}>Jusqu’en 3e position</option>
      </select>${versionNote ? `<span class="muted ver-note">${esc(versionNote)}</span>` : ''}` : ''}
      ${rapVoice ? '<select id="rapVoiceSel" title="Voix du rappeur (synthèse vocale de ton appareil)" aria-label="Voix du rappeur"></select>' : ''}
      <select id="viewMode" class="no-game more" aria-label="Affichage" ${inst.kind !== 'strings' ? 'hidden' : ''}>
        <option value="score">${inst.id === 'violin' ? 'Partition + doigtés' : 'Partition'}</option>
        <option value="score-tab">Partition + tablature${inst.id === 'violin' ? ' (demi-tons)' : ''}</option>
        <option value="tab">Tablature${inst.id === 'violin' ? ' (demi-tons)' : ''}</option>
      </select>
      <select id="track" class="more" aria-label="Piste" hidden></select>
      <button id="neckBtn" class="no-game more" aria-pressed="${prefs.showNeck}">Manche</button>
      <button id="zoomOut" class="no-game more" aria-label="Dézoomer">A−</button>
      <button id="zoomIn" class="no-game more" aria-label="Zoomer">A+</button>
      <select id="repeat" class="no-live more" aria-label="Répétitions" title="Répéter l'exercice">
        ${[1, 3, 5, 10, 0].map((r) => `<option value="${r}" ${prefs.repeat === r ? 'selected' : ''}>${r === 0 ? '🔁 ∞' : r === 1 ? '🔁 1 fois' : `🔁 ${r} fois`}</option>`).join('')}
      </select>
      ${inst.id === 'violin' ? `<label class="more" title="Coups d'archet proposés quand la partition n'en donne pas : ⊓ tiré, ∨ poussé ; une liaison (arc) = plusieurs notes dans le même coup d'archet">🎻 Archet <select id="bowSel">
        <option value="legato" ${prefs.bowing === 'legato' ? 'selected' : ''}>Liés proposés (⊓ ∨ + liaisons)</option>
        <option value="detache" ${prefs.bowing === 'detache' ? 'selected' : ''}>Détaché (⊓ ∨, une note par coup)</option>
        <option value="none" ${prefs.bowing === 'none' ? 'selected' : ''}>Sans indication</option></select></label>` : ''}
      ${inst.id === 'violin' ? `<button id="posColBtn" class="more" aria-pressed="${prefs.positionColors}" title="Fond très légèrement coloré selon la position : bleu 1re, vert 2e, jaune 3e, rose 4e et plus">🎨 Couleur des positions</button>
      <button id="fretBtn" class="more" aria-pressed="${prefs.violinFrets}" title="Manche dessiné avec des frettes (doigt entre deux frettes)">🎻 Violon à frettes</button>` : ''}
      ${inst.kind === 'strings' ? `<button id="hoverNeckBtn" class="more" aria-pressed="${prefs.hoverNeck}" title="Survole (ou touche) une note : un petit manche montre où poser le doigt">🖱 Manche au survol</button>` : ''}
      <button id="hintsBtn" class="more" aria-pressed="${prefs.liveHints}" title="Remarques pendant le jeu (justesse, tôt / tard). Coupées par défaut : le micro se trompe parfois ; un bilan court s'affiche à chaque Stop">💬 Remarques en direct</button>
      ${inst.id === 'guitar' ? `<button id="easyBtn" class="more" aria-pressed="${prefs.easyChords}" title="Accords faciles pour débuter : sans barré, 2-3 doigts, près du sillet (la forme peut être un renversement ou une 7e proche)">🖐 Accords faciles</button>` : ''}
      <button id="ksBtn" class="more" aria-pressed="${prefs.keySignatures}" title="Armure à la clé, ou dièses et bémols écrits devant chaque note">Armure</button>
      ${rapFlow ? '<span class="muted" title="Pour le rap, le jeu et le pas à pas jugent le placement des syllabes, pas la hauteur">🎤 Rap : seul le placement compte</span>' : ''}
      <label class="no-live ${inst.kind === 'voice' ? '' : 'more'}" ${rapFlow ? 'style="display:none"' : ''} title="Justesse demandée">Justesse <input id="tol" type="range" min="10" max="100" step="5" value="${inst.kind === 'voice' ? prefs.voiceTolerance : prefs.tolerance}" /> <output id="tolOut">±${inst.kind === 'voice' ? prefs.voiceTolerance : prefs.tolerance} cents</output></label>
      <label class="more" title="Écoute : la musique originale seule, les notes seules (son de synthèse), ou les deux ensemble">🔊 Écoute <select id="mixSel">
        <option value="instru" ${prefs.listenMix === 'instru' ? 'selected' : ''}>Musique originale seule</option>
        <option value="notes" ${prefs.listenMix === 'notes' ? 'selected' : ''}>Notes seules</option>
        <option value="both" ${prefs.listenMix === 'both' ? 'selected' : ''}>Les deux</option></select></label>
      <label class="more" title="Jeu : retard accepté sur chaque note (l'avance et le « Parfait » en découlent). Plus petit = plus exigeant">🎮 Timing <input id="gTiming" type="range" min="80" max="300" step="10" value="${prefs.timingMs}" /> <output id="gTimingOut">±${prefs.timingMs} ms</output></label>
      <label class="more" title="Jeu : niveau du micro en dessous duquel rien n'est compté (monte-le si des notes sont validées toutes seules)">🎮 Seuil micro <input id="gGate" type="range" min="0" max="0.8" step="0.05" value="${prefs.micGate}" /> <output id="gGateOut">${Math.round(prefs.micGate * 100)} %</output></label>
      <label class="more" title="Jeu : volume de la musique. Plus bas, le micro l'entend moins (avec un casque, mets-le à fond)">🎮 Musique <input id="gVol" type="range" min="0" max="1" step="0.05" value="${prefs.gameMusicVol}" /> <output id="gVolOut">${Math.round(prefs.gameMusicVol * 100)} %</output></label>
      <label class="more" title="Jeu : exigence du public (vitesse à laquelle la popularité monte et retombe)">👏 Public <select id="gCrowdLvl">
        <option value="facile" ${prefs.crowdLevel === 'facile' ? 'selected' : ''}>Facile</option>
        <option value="normal" ${prefs.crowdLevel === 'normal' ? 'selected' : ''}>Normal</option>
        <option value="expert" ${prefs.crowdLevel === 'expert' ? 'selected' : ''}>Exigeant</option></select></label>
      <button id="stepHold" class="only-step more" aria-pressed="${prefs.stepHold}" title="Tenir chaque note sa durée écrite (au tempo choisi)">⏱ Tenir la durée</button>
      <button id="stepDetache" class="only-step more" aria-pressed="${prefs.stepDetache}" title="Chaque note doit être attaquée : ${inst.id === 'violin' ? 'coup d’archet' : inst.id === 'guitar' ? 'nouveau coup de médiator ou de doigt' : inst.id === 'recorder' ? 'coup de langue « tu »' : 'nouvelle syllabe'} ou petit silence entre deux notes">✂ Détaché</button>
      <button id="restart" class="only-step more">↻ Recommencer</button>
      <button id="micTest" class="more">🎤 Test micro</button>
      <label class="more" title="Si le son est étouffé ou absent, essaie l’autre banque de sons">🔈 Sons <select id="sfSel"><option value="musescore" ${prefs.soundfont === 'musescore' ? 'selected' : ''}>Qualité</option><option value="sonivox" ${prefs.soundfont === 'sonivox' ? 'selected' : ''}>Compatible</option></select></label>
      <label class="no-live more" title="Fréquence du La : 440 Hz standard, ou celle de ton accordage">La = <input id="a4" type="number" min="415" max="466" step="0.5" value="${prefs.a4}" /> Hz</label>
      <label class="no-live more">🎤 <select id="micSel" aria-label="Micro"><option value="">Micro par défaut</option></select></label>
    </div>
    <div id="morePanel" class="more-panel" hidden></div>
    </header>
    <div id="micHelp" class="mic-help" role="status" hidden></div>
    <div id="voiceMsg" class="voice-msg" role="status" hidden></div>
    <div id="lyrics"></div>
    <div class="viz">
      <section id="neck" class="neck no-game" ${prefs.showNeck ? '' : 'hidden'}></section>
    </div>
    <section id="step" class="step only-step">
      <div class="target">
        <strong id="tNote">–</strong>
        <span id="tPos" class="pos"></span>
      </div>
      <div class="tuner" aria-live="polite">
        <div class="bar"><div class="zone"></div><div id="needle" class="needle" hidden></div></div>
        <div class="tuner-line"><span id="verdict" class="verdict">▶</span><span id="progress" class="muted"></span><span id="sCombo"></span><span id="sScore" class="muted">0 pt</span></div>
      </div>
      <div class="step-actions">
        <button id="micBtn" class="primary">▶ Commencer</button>
        <button id="autoHear" aria-pressed="${prefs.autoHear}" title="Jouer chaque nouvelle note automatiquement">🔊 auto</button>
        <div class="mic-meter" title="Niveau du micro"><span class="lvl" id="sLvl"></span></div>
        <span id="sHeard" class="heard muted">—</span>
        <button id="hear" aria-label="Écouter la note">🔊</button>
        <button id="prev" aria-label="Note précédente">◀</button>
        <button id="skip" aria-label="Passer la note">▶</button>
      </div>
    </section>
    <section id="game" class="game only-game">
      <div id="gFlash" class="g-flash"></div>
      <div class="arena">
        <canvas id="stage" class="stage" ${prefs.crowd ? '' : 'hidden'}></canvas>
        <canvas id="highway" class="highway"></canvas>
        <div class="hud">
          <div><span class="hud-label">Score</span><strong id="gScore">0</strong></div>
          <div><span class="hud-label">Combo</span><strong id="gCombo">0</strong><span id="gMult" class="mult">×1</span></div>
          <div><span class="hud-label">Justesse</span><strong id="gAcc">–</strong></div>
          <div class="hud-p2"><span class="hud-label">J2 · accords</span><strong id="gScore2">0</strong><span id="gAcc2" class="mult"></span></div>
        </div>
        <div id="chordRail" class="chord-rail">
          <div class="cr-now"><div class="cr-label">Maintenant</div><div id="crNow" class="cr-chord"></div><div id="crStrum" class="cr-strum"></div><div class="cr-bar"><span id="crProg"></span></div><div id="crHeard" class="cr-heard"></div></div>
          <div class="cr-next"><div id="crNextLbl" class="cr-label">Ensuite</div><div id="crNext" class="cr-chord"></div></div>
        </div>
        <div class="hype-meter" title="Ferveur du public"><span id="gHype"></span></div>
        <div id="gWaitMsg" class="g-wait" hidden></div>
        <div id="countdown" class="countdown" hidden></div>
      </div>
      <div class="game-actions">
        <button id="gStart" class="primary big">▶ Jouer</button>
        <button id="gStop" hidden>■ Arrêter</button>
        <button id="gCrowd" aria-pressed="${prefs.crowd}" title="Public : acclamations et scène qui s'allument quand tu joues juste">👏 Public</button>
        <button id="gGuide" hidden aria-pressed="${prefs.guide}" title="Joue la mélodie pendant que tu joues. Coupe-le avec des haut-parleurs : le micro l'entendrait.">🎵 Guide audio</button>
        <div class="mic-meter" title="Niveau du micro"><span class="lvl" id="gLvl"></span></div>
        <span id="gHeard" class="heard muted">—</span>
        <label title="Retard du micro à compenser (augmente-le si tes notes à l'heure sont jugées « en retard »)">🎮 Latence <input id="gLat" type="range" min="0" max="250" step="10" value="${prefs.latencyMs}" /> <output id="gLatOut">${prefs.latencyMs} ms</output></label>
      </div>
    </section>
    ${gChords && source.kind === 'library' ? `<div class="chord-strip no-game">
      <div class="cs-list" id="csList">${[...new Set(chordChanges(source.song).map((c) => c.name))].map((c) => chordDiagram(c, { size: 'md' })).join('')}</div>
      <p class="cs-legend"><b>×</b> ne pas jouer · <b>○</b> à vide · <b>1 2 3</b> doigts · <b>↓ ↑</b> sens du grattage · tablature : 6 lignes = 6 cordes (la plus fine en haut), le chiffre = la case</p>
    </div>` : ''}
    ${inst.id === 'violin' ? `<p class="bow-legend no-game"><span id="bowLegend" ${prefs.bowing === 'none' ? 'hidden' : ''}><b>⊓</b> tiré · <b>∨</b> poussé · <b>⌒</b> lié</span><span id="posLegend" class="pos-legend" ${prefs.positionColors ? '' : 'hidden'}>Fond : <i class="pl1">1re</i><i class="pl2">2e</i><i class="pl3">3e</i><i class="pl4">4e+ position</i></span></p>` : ''}
    <div id="scroll" class="score-scroll no-game"><div id="score"></div></div>
    <p id="status" class="status">Chargement…</p>
    ${source.kind === 'library' && source.song.source ? `<p class="credit">Partition : <a href="${esc(source.song.source.url)}" target="_blank" rel="noopener">Mutopia Project</a> · ${esc(source.song.source.license)} · mélodie extraite automatiquement</p>` : ''}
    </div>`;

  const root = app.querySelector<HTMLElement>('.player')!;
  const v = new ScoreView($('score'), $('scroll'));
  const api = v.api;
  // Guitare : les diagrammes d'accords sont au-dessus de la 1re ligne ; le défilement automatique les garde visibles.
  if (inst.id === 'guitar') {
    api.settings.player.scrollOffsetY = -170;
    api.updateSettings();
  }
  const playBtn = $<HTMLButtonElement>('play');
  const stopBtn = $<HTMLButtonElement>('stop');
  const viewSel = $<HTMLSelectElement>('viewMode');
  const trackSel = $<HTMLSelectElement>('track');
  viewSel.value = prefs.views[inst.id];

  // ---------- Chargement ----------
  api.playerReady.on(() => {
    playBtn.disabled = false;
    stopBtn.disabled = false;
    $('status').textContent = instruMissing;
  });
  let firstRender = true;
  api.renderFinished.on(() => {
    if (firstRender) {
      firstRender = false;
      if (chordView()) v.setViewMode(gViewMode());
      else if (prefs.views[inst.id] !== 'score-tab') v.setViewMode(prefs.views[inst.id]);
    }
  });
  // ---------- Parties ----------
  let sections: Section[] = [];
  let section: Section | null = null;
  const sectionSel = $<HTMLSelectElement>('section');
  const inSection = (beat: alphaTab.model.Beat) => !section || (beat.voice.bar.index >= section.first && beat.voice.bar.index <= section.last);
  function sectionRange(): { start: number; end: number } | null {
    const mbs = api.score?.masterBars;
    if (!section || !mbs) return null;
    const last = mbs[section.last];
    return { start: mbs[section.first].start, end: last.start + last.calculateDuration() };
  }
  function applySection() {
    const r = sectionRange();
    if (r) {
      const range = new synth.PlaybackRange();
      range.startTick = r.start;
      range.endTick = r.end;
      api.playbackRange = range;
    } else api.playbackRange = null;
    api.tickPosition = r ? r.start : 0;
  }
  /** Clé de progression d'une partie (prédéfinie : n°, choisie : plage de mesures). */
  const sectionKey = () => {
    if (!section) return '';
    const i = sections.indexOf(section);
    return i >= 0 ? `#${i + 1}` : `#m${section.first + 1}-${section.last + 1}`;
  };
  let barCount = 0;
  function fillSections() {
    sectionSel.hidden = barCount < 2;
    const custom = section && !sections.includes(section) ? section : null;
    sectionSel.innerHTML =
      `<option value="">Morceau entier</option>` +
      sections.map((s, i) => `<option value="${i}">${esc(s.name)} · mes. ${s.first + 1}-${s.last + 1}</option>`).join('') +
      (custom ? `<option value="c">🔁 ${esc(custom.name)}</option>` : '') +
      `<option value="line">📏 Ligne en cours (en boucle)</option><option value="pick">✂ Choisir des mesures…</option>`;
    sectionSel.value = custom ? 'c' : section ? String(sections.indexOf(section)) : '';
  }
  api.scoreLoaded.on((score) => {
    barCount = score.masterBars.length;
    sections = sectionsFor(barCount, source.kind === 'library' ? source.song.sections : undefined);
    section = null;
    fillSections();
  });
  /** Mesure où se trouve le curseur (lecture ou note à jouer). */
  function cursorBar(): number {
    const mbs = api.score?.masterBars ?? [];
    const tick = api.tickPosition;
    let bar = 0;
    for (let i = 0; i < mbs.length; i++) if (mbs[i].start <= tick) bar = i;
    return bar;
  }
  /** Mesures de la ligne affichée qui contient la mesure donnée. */
  function lineOf(bar: number): [number, number] {
    for (const sys of api.renderer.boundsLookup?.staffSystems ?? []) {
      const idx = sys.bars.map((b) => b.index);
      if (idx.includes(bar)) return [Math.min(...idx), Math.max(...idx)];
    }
    return [bar, Math.min(barCount - 1, bar + 3)];
  }
  /** Écoute un passage une seule fois (mode écoute), sans boucle. */
  function playBarsOnce(first: number, last: number) {
    first = Math.max(0, Math.min(barCount - 1, first));
    last = Math.max(first, Math.min(barCount - 1, last));
    section = { name: `Mesures ${first + 1}-${last + 1}`, first, last };
    fillSections();
    $('rangeBox').hidden = true;
    if (api.isLooping) $('loop').click();
    if (mode !== 'live') setMode('live');
    applySection();
    api.play();
  }
  /** Travaille une plage de mesures en boucle, dans tous les modes. */
  function loopBars(first: number, last: number) {
    first = Math.max(0, Math.min(barCount - 1, first));
    last = Math.max(first, Math.min(barCount - 1, last));
    section = { name: `Mesures ${first + 1}-${last + 1}`, first, last };
    fillSections();
    $('rangeBox').hidden = true;
    if (!api.isLooping) $('loop').click();
    const rep = $<HTMLSelectElement>('repeat');
    if (rep.value !== '0') {
      rep.value = '0';
      rep.dispatchEvent(new Event('change'));
    }
    applySection();
    setMode(mode);
  }
  sectionSel.addEventListener('change', () => {
    const v = sectionSel.value;
    if (v === 'line') return loopBars(...lineOf(cursorBar()));
    if (v === 'pick') {
      const [a, b] = section ? [section.first, section.last] : lineOf(cursorBar());
      $<HTMLInputElement>('rFrom').value = String(a + 1);
      $<HTMLInputElement>('rTo').value = String(b + 1);
      $<HTMLInputElement>('rFrom').max = $<HTMLInputElement>('rTo').max = String(barCount);
      $('rangeBox').hidden = false;
      $<HTMLInputElement>('rFrom').focus();
      return;
    }
    if (v === 'c') return;
    $('rangeBox').hidden = true;
    section = v === '' ? null : sections[Number(v)];
    applySection();
    setMode(mode);
  });
  $('rOnce').addEventListener('click', () => playBarsOnce(Number($<HTMLInputElement>('rFrom').value) - 1, Number($<HTMLInputElement>('rTo').value) - 1));
  $('rOk').addEventListener('click', () => loopBars(Number($<HTMLInputElement>('rFrom').value) - 1, Number($<HTMLInputElement>('rTo').value) - 1));
  ['rFrom', 'rTo'].forEach((id) => $(id).addEventListener('keydown', (e) => (e as KeyboardEvent).key === 'Enter' && $('rOk').click()));

  const backingTracks = () => (source.kind === 'library' ? (api.score?.tracks.slice(1) ?? []) : []);
  /** Volume relatif de l'accompagnement : la mélodie reste devant. */
  const BACKING_VOLUME = 0.3;
  // ---------- Instru originale (piste audio personnelle) ----------
  const songAudio = source.kind === 'library' ? source.song.audio : undefined;
  let instru: HTMLAudioElement | null = null;
  let instruMissing = '';
  let instruUrl = '';
  if (songAudio) {
    void loadAudio(songAudio.id)
      .then((blob) => {
        if (!blob) {
          // Partition synchronisée depuis un autre appareil, ou données du site effacées : l'instru n'est pas ici.
          instruMissing = '🔇 Instru originale introuvable sur cet appareil (elle reste sur l’appareil où le morceau a été transcrit) : accompagnement généré à la place.';
          $('status').textContent = instruMissing;
          const mi = document.getElementById('musicInfo');
          if (mi) mi.textContent = '🔇 Instru introuvable sur cet appareil : retranscris le morceau ici pour avoir la musique.';
          return;
        }
        instruUrl = URL.createObjectURL(blob);
        instru = new Audio(instruUrl);
        (instru as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        instru.muted = !prefs.backing;
        if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __instru: unknown }).__instru = instru;
        $('backing').hidden = false;
        $('backing').textContent = '🎶 Instru originale';
        const mi = document.getElementById('musicInfo');
        if (mi) mi.hidden = true;
        applyBacking();
      })
      .catch(() => {});
  }
  // iPhone / Safari : un son ne peut démarrer que pendant un toucher. On « débloque » l'instru au premier toucher.
  let instruBlocked = false;
  let instruUnlocked = false;
  app.addEventListener(
    'pointerdown',
    () => {
      if (!instru || instruUnlocked) return;
      instruUnlocked = true;
      const a = instru;
      const was = a.muted;
      a.muted = true;
      void a
        .play()
        .then(() => {
          a.pause();
          a.muted = was;
        })
        .catch(() => (a.muted = was));
    },
    { capture: true },
  );
  /** Seconde de l'instru qui correspond à un tick de la partition (tempo d'origine du morceau). */
  const instruTime = (tick: number) => (songAudio ? songAudio.offset + (tick / 960) * (60 / (source.kind === 'library' ? source.song.tempo : 120)) : 0);
  const syncInstru = (tick: number, playing: boolean) => {
    if (!instru) return;
    instru.playbackRate = Math.max(0.5, Math.min(2, api.playbackSpeed || 1));
    if (!playing) {
      if (!instru.paused) instru.pause();
      return;
    }
    const want = instruTime(tick);
    if (Math.abs(instru.currentTime - want) > 0.25) instru.currentTime = Math.max(0, want);
    if (instru.paused)
      void instru.play().catch((err: DOMException) => {
        // play() interrompu par un pause() (changement d'état rapide du lecteur) : pas un blocage.
        if (err?.name === 'AbortError') return;
        // Lecture refusée par le navigateur : on revient à l'accompagnement synthétique pour avoir du son.
        if (!instruBlocked) {
          instruBlocked = true;
          applyBacking();
          $('status').textContent = '🔇 Le navigateur bloque l’instru : accompagnement généré à la place. Touche l’écran puis relance la lecture pour l’instru originale.';
        }
      });
    else if (instruBlocked) {
      instruBlocked = false;
      applyBacking();
    }
  };
  api.playerPositionChanged.on((e) => syncInstru(e.currentTick, api.playerState === 1));
  document.getElementById('todoBtn')?.addEventListener('click', (e) => {
    if (source.kind !== 'library') return;
    const on = toggleTodo(source.song);
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(on));
    toast(on ? '📋 Ajouté au registre « À faire »' : 'Retiré du registre « À faire »');
  });
  document.getElementById('instSel')?.addEventListener('change', (e) => {
    prefs.instrument = (e.target as HTMLSelectElement).value as typeof prefs.instrument;
    savePrefs();
    instru?.pause();
    api.stop();
    if (source.kind === 'library') openPlayer(app, source, onExit, mode);
  });
  document.getElementById('verSel')?.addEventListener('change', (e) => {
    prefs.violinVersion = (e.target as HTMLSelectElement).value as typeof prefs.violinVersion;
    savePrefs();
    if (baseSong) openPlayer(app, { kind: 'library', song: baseSong }, onExit, mode);
  });
  const rapVoiceOn = () => mode === 'live' || (mode === 'game' && gameRunning && soundMix() !== 'instru');
  if (rapVoice) {
    api.playerPositionChanged.on((e) => rapVoice.update(e.currentTick, api.playerState === 1 && rapVoiceOn(), api.playbackSpeed));
    api.playerStateChanged.on((e) => e.state !== 1 && rapVoice.stop());
    const sel = document.getElementById('rapVoiceSel') as HTMLSelectElement | null;
    const fill = () => {
      if (!sel) return;
      const vs = voicesFor(spoken!.lang);
      sel.hidden = !vs.length;
      sel.innerHTML = vs.map((v) => `<option value="${esc(v.name)}" ${v.name === rapVoice.voiceName ? 'selected' : ''}>🗣 ${esc(v.name.replace(/^(Microsoft|Google)\s*/, '').replace(/\s*\(.*\)$/, '').slice(0, 28))}</option>`).join('');
      if (!rapVoice.voiceName && vs[0]) rapVoice.voiceName = vs[0].name;
    };
    fill();
    speechSynthesis.addEventListener('voiceschanged', fill);
    sel?.addEventListener('change', () => {
      rapVoice.voiceName = prefs.rapVoice = sel.value;
      savePrefs();
    });
  }
  api.playerStateChanged.on((e) => syncInstru(api.tickPosition, e.state === 1));

  /** Rap avec voix parlée : la piste « Voix » (notes ooh) se tait. */
  const muteRapMelody = () => {
    if (rapVoice && api.score?.tracks[0]) api.changeTrackMute([api.score.tracks[0]], true);
  };
  /** Son choisi (bouton 🔊) : « instru » = musique originale seule, « notes » = mélodie seule, « both ». */
  const soundMix = (): 'instru' | 'notes' | 'both' => {
    const orig = !!instru && !instruBlocked;
    if (!orig && !backingTracks().length) return 'notes';
    // « Musique seule » ne vaut que pour une vraie instru : un accompagnement généré sans la mélodie n'aide pas.
    if (prefs.listenMix === 'instru' && !orig) return 'both';
    return prefs.listenMix;
  };
  const showSnd = () => {
    const b = document.getElementById('sndBtn');
    if (!b) return;
    const orig = !!instru && !instruBlocked;
    const m = soundMix();
    b.textContent = m === 'instru' ? '🔊 Original' : m === 'notes' ? '🔊 Notes' : '🔊 Les 2';
    b.title = `Son : ${m === 'instru' ? 'musique originale seule' : m === 'notes' ? 'notes seules' : orig ? 'musique originale + notes' : 'notes + accompagnement'} — touche pour changer`;
    b.toggleAttribute('disabled', !orig && !backingTracks().length);
  };
  const applyBacking = () => {
    muteRapMelody();
    const t = backingTracks();
    const orig = !!instru && !instruBlocked;
    const hasMusic = orig || t.length > 0;
    // Écoute : musique originale seule, notes seules, ou les deux (jamais imposé : sans fond musical, on entend les notes).
    const mix = soundMix();
    showSnd();
    const musicOn = hasMusic && mix !== 'notes';
    if (!gameRunning) {
      const mel = api.score?.tracks[Number(trackSel.value) || 0];
      if (mel && !rapVoice) api.changeTrackMute([mel], mix === 'instru');
    }
    // En jeu, la musique est moins forte : le micro l'entend moins (réglage avancé).
    const vol = mode === 'game' ? prefs.gameMusicVol : 1;
    if (orig) {
      // Avec l'instru originale, l'accompagnement synthétique se tait.
      instru!.muted = !musicOn;
      instru!.volume = Math.max(0, Math.min(1, vol));
      if (t.length) api.changeTrackMute(t, true);
      return;
    }
    if (!t.length) return;
    // Plus fort quand rien d'autre ne joue (rap, ou jeu sans guide) : c'est la musique qu'on accompagne.
    api.changeTrackVolume(t, (rapVoice || (mode === 'game' && soundMix() === 'instru') ? 0.6 : BACKING_VOLUME) * vol);
    api.changeTrackMute(t, !musicOn);
  };
  api.playerReady.on(applyBacking);
  api.scoreLoaded.on((score) => {
    if (source.kind === 'file' && score.tracks.length > 1) {
      trackSel.hidden = false;
      trackSel.innerHTML = score.tracks.map((t, i) => `<option value="${i}">${esc(t.name || `Piste ${i + 1}`)}</option>`).join('');
    }
    setTimeout(() => setMode(mode), 0);
  });
  api.error.on((e) => ($('status').textContent = `Erreur : ${e.message}`));

  /** Violon : notes liées à la précédente (même coup d'archet), dans l'ordre des notes jouées. */
  const legatoNow = (): boolean[] => (source.kind === 'library' && inst.id === 'violin' && prefs.bowing !== 'none' ? legatoFlags(source.song.id) : []);
  const texFor = (song: Song) =>
    (gView() === 'chords' && chordsToAlphaTex(song)) ||
    (gView() === 'both' && bothToAlphaTex(song, songToAlphaTex(song, inst, { backing: false, keySignature: prefs.keySignatures, bowing: prefs.bowing }))) ||
    songToAlphaTex(song, inst, { keySignature: prefs.keySignatures, bowing: prefs.bowing });
  if (source.kind === 'library') {
    v.setSpacing(chordView());
    v.loadTex(texFor(source.song), gTracks());
  } else {
    const bytes = source.data instanceof Uint8Array ? source.data : new Uint8Array(source.data);
    if (source.name.endsWith('.tex') || looksLikeAlphaTex(bytes)) v.loadTex(new TextDecoder().decode(bytes));
    else if (!v.loadFile(bytes.slice().buffer)) $('status').textContent = 'Format non reconnu.';
  }

  // ---------- Barre d'outils ----------
  playBtn.addEventListener('click', () => api.playPause());
  stopBtn.addEventListener('click', () => api.stop());
  api.playerStateChanged.on((e) => {
    const playing = e.state === 1;
    playBtn.textContent = playing ? '❚❚ Pause' : '▶ Lecture';
    setPracticeActive(playing || !!mic);
  });
  // ---------- Tempo en BPM ----------
  let originalBpm = source.kind === 'library' ? source.song.tempo : 120;
  const bpmInput = $<HTMLInputElement>('bpm');
  const bpmRange = $<HTMLInputElement>('bpmRange');
  let trainer: StepTrainer | null = null;
  let trace: PitchTrace | null = null;
  function setBpm(bpm: number, save = true) {
    const v2 = Math.round(Math.max(30, Math.min(240, bpm || originalBpm)));
    bpmInput.value = String(v2);
    bpmRange.value = String(v2);
    api.playbackSpeed = v2 / originalBpm;
    applyHold();
    if (save) {
      if (v2 === originalBpm) delete prefs.bpmBySong[songId];
      else prefs.bpmBySong[songId] = v2;
      savePrefs();
    }
  }
  api.scoreLoaded.on((score) => {
    originalBpm = Math.round(score.tempo) || originalBpm;
    setBpm(prefs.bpmBySong[songId] ?? (inst.kind === 'voice' ? Math.min(originalBpm, 92) : originalBpm), false);
  });
  setBpm(prefs.bpmBySong[songId] ?? originalBpm, false);
  bpmInput.addEventListener('change', () => setBpm(Number(bpmInput.value)));
  bpmRange.addEventListener('input', () => setBpm(Number(bpmRange.value)));
  $('bpmDown').addEventListener('click', () => setBpm(Number(bpmInput.value) - 5));
  $('bpmUp').addEventListener('click', () => setBpm(Number(bpmInput.value) + 5));
  $('bpmReset').addEventListener('click', () => setBpm(originalBpm));
  const toggle = (id: string, apply: (on: boolean) => void) => {
    const b = $<HTMLButtonElement>(id);
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      apply(on);
    });
  };
  toggle('loop', (on) => (api.isLooping = on));
  toggle('metro', (on) => (api.metronomeVolume = on ? 1 : 0));
  toggle('countin', (on) => (api.countInVolume = on ? 1 : 0));
  toggle('backing', (on) => {
    prefs.backing = on;
    savePrefs();
    applyBacking();
  });
  viewSel.addEventListener('change', () => {
    prefs.views[inst.id] = viewSel.value as ViewMode;
    savePrefs();
    v.setViewMode(prefs.views[inst.id]);
  });
  trackSel.addEventListener('change', () => {
    v.selectTrack(Number(trackSel.value));
    setMode(mode);
  });
  let zoom = prefs.zoom;
  if (zoom !== 1.1) v.setZoom(zoom);
  $('zoomIn').addEventListener('click', () => {
    v.setZoom((zoom = Math.min(3, zoom + 0.15)));
    prefs.zoom = zoom;
    savePrefs();
  });
  $('zoomOut').addEventListener('click', () => {
    v.setZoom((zoom = Math.max(0.6, zoom - 0.15)));
    prefs.zoom = zoom;
    savePrefs();
  });
  $<HTMLSelectElement>('repeat').addEventListener('change', (e) => {
    prefs.repeat = Number((e.target as HTMLSelectElement).value);
    savePrefs();
  });
  $('ksBtn').addEventListener('click', () => {
    prefs.keySignatures = !prefs.keySignatures;
    savePrefs();
    if (source.kind === 'library') {
      v.setSpacing(chordView());
      v.loadTex(texFor(source.song), gTracks());
    }
    $('ksBtn').setAttribute('aria-pressed', String(prefs.keySignatures));
  });
  $('back').addEventListener('click', () => exit());
  const toolbar = app.querySelector<HTMLElement>('.toolbar')!;
  // Réglages secondaires : rangés dans un panneau sous le ⚙, l'en-tête reste sur une seule ligne.
  const morePanel = $('morePanel');
  // ⚙ toujours visible au bout de la ligne, même si la barre défile.
  morePanel.before($('moreBtn'));
  for (const el of [...toolbar.querySelectorAll<HTMLElement>('.more'), $('gLat').closest('label'), document.getElementById('instSel')]) if (el) morePanel.append(el);
  root.addEventListener('pointerdown', (e) => {
    if (morePanel.hidden || morePanel.contains(e.target as Node) || $('moreBtn').contains(e.target as Node)) return;
    morePanel.hidden = true;
    $('moreBtn').setAttribute('aria-expanded', 'false');
  });
  $('moreBtn').addEventListener('click', () => {
    const open = morePanel.hidden;
    morePanel.hidden = !open;
    $('moreBtn').setAttribute('aria-expanded', String(open));
  });

  // ---------- Doigtés et manche ----------
  function beatFingerings(beat: alphaTab.model.Beat | undefined): BoardNote[] {
    if (!beat || beat.isRest) return [];
    if (inst.kind !== 'strings') return beat.notes.filter((n) => !n.isTieDestination || beat.notes.length === 1).map((n) => ({ midi: n.realValue, string: 0, fret: 0 }));
    const tuning = beat.voice.bar.staff.stringTuning.tunings;
    return beat.notes
      .filter((n) => !n.isTieDestination || beat.notes.length === 1)
      .map((n) => {
        if (tuning.length === inst.tuning.length && n.fret >= 0 && n.string > 0) {
          // Dans le modèle alphaTab, la corde 1 est la plus grave ; doigt : 1 = index … 4 = auriculaire.
          const finger = n.fret === 0 ? 0 : n.leftHandFinger >= 1 && n.leftHandFinger <= 4 ? n.leftHandFinger : undefined;
          return { midi: n.realValue, string: tuning.length - n.string + 1, fret: n.fret, finger };
        }
        try {
          return { midi: n.realValue, ...fingerNote(n.realValue, inst) };
        } catch {
          return null;
        }
      })
      .filter((x): x is BoardNote => x !== null);
  }
  /** Nom de la note du beat : celui écrit sous la portée, sinon déduit de l'armure (bémols si armure en bémols). */
  function beatName(beat: alphaTab.model.Beat, midi: number): string {
    const written = beat.lyrics?.[0];
    if (written && written !== '_') return written;
    return solfege(midi, beat.voice.bar.masterBar.keySignature < 0);
  }
  /** Placement calculé (position, doigt bas/haut) de chaque note de la mélodie, pour les morceaux de la bibliothèque. */
  const placements = new Map<alphaTab.model.Beat, Placed>();
  function computePlacements() {
    placements.clear();
    if (source.kind !== 'library' || inst.kind !== 'strings') return;
    const beats = v.trackBeats.filter((b) => !b.isRest && b.notes.length && !b.notes.every((n) => n.isTieDestination));
    const midis = beats.map((b) => Math.max(...b.notes.map((n) => n.realValue)));
    try {
      placeMelody(midis, inst, { onlyString: source.song.string, position: source.song.position }).forEach((p, i) => placements.set(beats[i], p));
    } catch {
      /* note hors tessiture : on garde les doigts de la partition */
    }
  }
  api.scoreLoaded.on(() => setTimeout(computePlacements, 0));

  // ---------- Paroles (karaoké) ----------
  const lyrics = new LyricsStrip($('lyrics'));
  const lyricIndex = new Map<alphaTab.model.Beat, number>();
  function computeLyrics() {
    lyricIndex.clear();
    const text = source.kind === 'library' ? lyricsOf(source.song) : undefined;
    if (source.kind === 'library' && source.song.timedLyrics?.length) {
      // Paroles calées dans le temps : chaque note reçoit la syllabe qui se chante à son instant.
      const tl = source.song.timedLyrics;
      const spq = 60 / source.song.tempo;
      let used = -1;
      for (const b of v.trackBeats) {
        if (b.isRest || !b.notes.length || b.notes.every((n) => n.isTieDestination)) continue;
        const sec = (b.absolutePlaybackStart / 960) * spq;
        let k = -1;
        for (let i = 0; i < tl.length && tl[i].t <= sec + 0.2; i++) k = i;
        // Une syllabe déjà donnée à une note précédente n'est pas répétée sur les notes suivantes.
        if (k > used) {
          lyricIndex.set(b, k);
          used = k;
        }
      }
      return lyrics.setLines(tl);
    }
    const hasMelody = v.trackBeats.some((b) => !b.isRest && b.notes.length);
    if (!hasMelody && source.kind === 'library')
      return lyrics.setMessage(
        '🎤 <strong>Instru seule</strong> : ce morceau n’a ni mélodie ni paroles (grille d’accords). Appuie sur ▶ Lecture et chante ou rappe librement. Pour le karaoké : ajoute les paroles et la mélodie dans le fichier d’import, ou utilise <strong>🎧 Transcrire</strong> avec ton mp3 pour avoir l’instru originale.',
      );
    if (!text && source.kind === 'library' && source.song.id.startsWith('user-'))
      return lyrics.setMessage('🎤 <strong>Pas de paroles</strong> pour ce morceau. Ajoute-les : <strong>🎧 Transcrire</strong> › Mes transcriptions › <strong>✏️ Paroles</strong> (colle le texte, ou un .lrc).');
    if (!text) return lyrics.setSyllables([]);
    const syl = lyricSyllables(text);
    let k = 0;
    for (const b of v.trackBeats) if (!b.isRest && b.notes.length && !b.notes.every((n) => n.isTieDestination)) lyricIndex.set(b, k++);
    lyrics.setSyllables(syl);
  }
  api.scoreLoaded.on(() => setTimeout(computeLyrics, 0));
  // Karaoké calé dans le temps : syllabe en cours d'après la position de lecture.
  const timed = source.kind === 'library' ? source.song.timedLyrics : undefined;
  if (timed?.length) {
    const spq = 60 / (source.kind === 'library' ? source.song.tempo : 120);
    api.playerPositionChanged.on((e) => {
      const sec = (e.currentTick / 960) * spq;
      let k = -1;
      for (let i = 0; i < timed.length && timed[i].t <= sec + 0.05; i++) k = i;
      lyrics.setIndex(k);
    });
  }
  // Voix : échelle verticale fixe = tessiture du morceau.
  api.scoreLoaded.on(() =>
    setTimeout(() => {
      if (!trace) return;
      const ms = v.trackBeats.filter((b) => !b.isRest).flatMap((b) => b.notes.map((n) => n.realValue));
      if (ms.length) trace.setRange(Math.min(...ms), Math.max(...ms));
      trace.toleranceCents = rapFlow ? 150 : tolerance();
    }, 0),
  );

  const topFingering = (beat: alphaTab.model.Beat) => {
    const top = beatFingerings(beat).reduce<BoardNote | null>((a, b) => (!a || b.midi > a.midi ? b : a), null);
    if (!top) return null;
    const p = placements.get(beat);
    const extra = p && p.fret === top.fret && p.string === top.string ? { label: fingerLabel(p, inst), position: p.position } : {};
    return { ...top, name: beatName(beat, top.midi), ...extra };
  };

  function stringLabel(beat: alphaTab.model.Beat): string {
    const f = topFingering(beat);
    if (!f) return '';
    if (inst.kind === 'wind') return recorderTip(f.midi) || 'doigté ci-dessus';
    if (inst.kind === 'voice') return 'chante la note (ou une octave plus bas)';
    const sName = `corde de ${inst.stringNamesFr[f.string - 1]}`;
    if (f.fret === 0) return `${sName}, à vide`;
    const finger = f.finger ?? suggestedFinger(f.fret, inst);
    const p = placements.get(beat);
    const variant = p ? fingerVariant(p, inst) : '';
    const doigt = finger ? `, doigt ${finger}${variant ? ` ${variant}` : ''}` : '';
    const pos = p ? ` · ${positionLabel(p.position, inst)}` : '';
    return inst.id === 'violin' ? `${sName}${doigt}${pos}` : `${sName}, case ${f.fret}${doigt}${pos}`;
  }

  const board: { show(c: BoardNote[], n?: BoardNote[], l?: BoardNote[]): void } =
    inst.kind === 'wind' ? new RecorderBoard($('neck')) : inst.kind === 'voice' ? (trace = new PitchTrace($('neck'), 'ta voix')) : new Fingerboard($('neck'), inst);
  $('neckBtn').addEventListener('click', () => {
    prefs.showNeck = !prefs.showNeck;
    savePrefs();
    $('neckBtn').setAttribute('aria-pressed', String(prefs.showNeck));
    $('neck').hidden = !prefs.showNeck;
  });
  // Violon : fond très légèrement coloré selon la position de la main (1re, 2e, 3e, 4e et plus).
  const posLayer = document.createElement('div');
  posLayer.className = 'pos-layer';
  function paintPositions() {
    posLayer.replaceChildren();
    const lookup = api.renderer.boundsLookup;
    if (inst.id !== 'violin' || !prefs.positionColors || !placements.size || !lookup) return;
    const host = $('score');
    if (posLayer.parentElement !== host) host.appendChild(posLayer);
    // Positions écrites sur la partition (une par note jouée), à défaut celles du placement local.
    const written = source.kind === 'library' ? notePositions(source.song.id) : [];
    const posOf = new Map<alphaTab.model.Beat, number>();
    let ni = -1;
    for (const b of v.trackBeats) {
      if (b.isRest || !b.notes.length || b.notes.every((n) => n.isTieDestination)) continue;
      ni++;
      const w = written[ni] ?? placements.get(b)?.position;
      if (w) posOf.set(b, w);
    }
    let pos = 1;
    for (const sys of lookup.staffSystems)
      for (const mb of sys.bars)
        for (const bar of mb.bars) {
          if (bar.bar.staff.track.index !== 0 || !bar.beats.length) continue;
          const vb = bar.visualBounds;
          const end = bar.realBounds.x + bar.realBounds.w;
          let run: { pos: number; x: number } | null = null;
          const close = (x1: number) => {
            if (!run || run.pos < 1) return;
            const d = document.createElement('div');
            d.className = `pos-bg pos-bg-${Math.min(run.pos, 4)}`;
            d.style.cssText = `left:${run.x}px;top:${vb.y - 6}px;width:${Math.max(0, x1 - run.x)}px;height:${vb.h + 12}px`;
            posLayer.appendChild(d);
          };
          bar.beats.forEach((bb, i) => {
            const p = posOf.get(bb.beat);
            if (p) pos = p;
            const x = i === 0 ? bar.realBounds.x : bb.realBounds.x;
            if (!run || run.pos !== pos) {
              close(x);
              run = { pos, x };
            }
          });
          close(end);
        }
  }
  api.postRenderFinished.on(() => setTimeout(paintPositions, 0));
  api.scoreLoaded.on(() => setTimeout(paintPositions, 20));

  // Manche miniature au survol (souris) ou au toucher d'une note : où poser le doigt.
  const hoverEl = document.createElement('div');
  hoverEl.className = 'hover-neck';
  hoverEl.hidden = true;
  hoverEl.innerHTML = '<div class="hn-board"></div><p class="hn-cap"></p>';
  let hoverBoard: Fingerboard | null = null;
  let hoverBeat: alphaTab.model.Beat | null = null;
  let hoverTimer: number | undefined;
  const hideHover = () => {
    hoverEl.hidden = true;
    hoverBeat = null;
  };
  function showHoverAt(clientX: number, clientY: number, touch: boolean) {
    if (inst.kind !== 'strings' || !prefs.hoverNeck || mode === 'game') return hideHover();
    const lookup = api.renderer.boundsLookup;
    const host = $('score');
    if (!lookup) return;
    const r = host.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const beat = lookup.getBeatAtPos(x, y);
    const bb = beat ? lookup.findBeat(beat) : null;
    if (!beat || !bb || beat.isRest) return hideHover();
    const vb = bb.visualBounds;
    const sb = bb.barBounds.visualBounds;
    if (Math.abs(x - (vb.x + vb.w / 2)) > Math.max(18, vb.w) || y < sb.y - 50 || y > sb.y + sb.h + 30) return hideHover();
    const f = topFingering(beat);
    if (!f) return hideHover();
    if (!hoverEl.isConnected) ($('scroll').parentElement ?? document.body).appendChild(hoverEl);
    hoverEl.hidden = false;
    if (!hoverBoard) hoverBoard = new Fingerboard(hoverEl.querySelector('.hn-board') as HTMLElement, inst);
    if (beat !== hoverBeat) {
      hoverBeat = beat;
      hoverBoard.show([f]);
      (hoverEl.querySelector('.hn-cap') as HTMLElement).textContent = `${f.name ?? ''} · ${stringLabel(beat)}`;
    }
    // Sous la note, ou au-dessus si on est en bas de l'écran.
    const w = hoverEl.offsetWidth;
    const h = hoverEl.offsetHeight;
    const nx = r.left + vb.x + vb.w / 2;
    const below = r.top + sb.y + sb.h + 36;
    hoverEl.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, nx - w / 2))}px`;
    hoverEl.style.top = `${below + h < innerHeight - 8 ? below : Math.max(8, r.top + sb.y - h - 40)}px`;
    clearTimeout(hoverTimer);
    if (touch) hoverTimer = window.setTimeout(hideHover, 4000);
  }
  $('score').addEventListener('mousemove', (e) => showHoverAt(e.clientX, e.clientY, false));
  $('score').addEventListener('mouseleave', hideHover);
  $('score').addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') showHoverAt(e.clientX, e.clientY, true);
  });
  $('scroll').addEventListener('scroll', hideHover, { passive: true });

  const nextSounding = (beat: alphaTab.model.Beat) => {
    const beats = v.trackBeats;
    for (let i = beats.indexOf(beat) + 1; i < beats.length; i++) if (!beats[i].isRest) return beats[i];
    return undefined;
  };
  api.playedBeatChanged.on((beat) => {
    if (mode !== 'step' && lyricIndex.has(beat) && !timed?.length) lyrics.setIndex(lyricIndex.get(beat)!);
    if (mode !== 'live' && !(mode === 'game' && prefs.gameView === 'score')) return;
    const named = (b: alphaTab.model.Beat | undefined) => (b ? beatFingerings(b).map((f) => ({ ...f, name: beatName(b, f.midi) })) : []);
    const n1 = nextSounding(beat);
    board.show(named(beat), named(n1), named(n1 ? nextSounding(n1) : undefined));
  });
  api.playerStateChanged.on((e) => {
    if (e.stopped && mode === 'live') board.show([]);
  });

  // ---------- Modes ----------
  function setMode(m: Mode) {
    stopGame(false);
    stopMic();
    if (m !== 'live') api.stop();
    if (chordView() && m !== 'live' && source.kind === 'library') {
      // Jeu depuis la vue accords : on joue les accords ; depuis « les deux » : à deux.
      // Pas à pas : il se fait note par note, on repasse sur la tablature des notes.
      if (m === 'game') prefs.gamePart = gView() === 'both' ? 'duo' : prefs.gamePart === 'notes' ? 'chords' : prefs.gamePart;
      prefs.guitarView = 'notes';
      savePrefs();
      showGtab();
      v.setSpacing(chordView());
    v.loadTex(texFor(source.song), gTracks());
      v.setViewMode(prefs.views[inst.id]);
      judge = null;
      showGamePart();
    }
    if (chordView() && m !== 'live') {
      toast('En tablature d’accords : écoute et joue avec la lecture. Pour le pas à pas et le jeu au micro, passe en 🎵 Notes (ou 🎤 Entraînement accords).');
      m = 'live';
    }
    mode = m;
    root.className = `player mode-${m} inst-${inst.id}${chordView() ? ' gchords' : ''}`;
    root.classList.toggle('gview-score', prefs.gameView === 'score');
    showGamePart();
    app.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.mode === m)));
    api.clearPlaybackRangeHighlight();
    if (m === 'step') setupTrainer();
    if (m === 'game') setupGame();
    if (m === 'live') board.show([]);
    applyBacking();
  }
  app.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode as Mode)));
  const showGtab = () => app.querySelectorAll('[data-gtab]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.gtab === prefs.guitarView)));
  app.querySelectorAll<HTMLButtonElement>('[data-gtab]').forEach((b) =>
    b.addEventListener('click', () => {
      if (source.kind !== 'library') return;
      prefs.guitarView = b.dataset.gtab as 'notes' | 'chords' | 'both';
      savePrefs();
      showGtab();
      api.stop();
      setMode('live');
      // Accords : tablature seule ; notes : la vue choisie (partition + tablature par défaut).
      v.setSpacing(chordView());
    v.loadTex(texFor(source.song), gTracks());
      v.setViewMode(gViewMode());
    }),
  );

  /** Indicateur micro : niveau et note entendue. */
  function showMic(r: PitchReading) {
    trace?.feed(r.freq ? freqToMidiFloat(r.freq, prefs.a4) : null, r.time);
    const lvl = document.getElementById(mode === 'game' ? 'gLvl' : 'sLvl');
    const heard = document.getElementById(mode === 'game' ? 'gHeard' : 'sHeard');
    if (lvl) lvl.style.width = `${Math.round(r.level * 100)}%`;
    if (!heard) return;
    heard.hidden = !prefs.liveHints;
    if (r.rawFreq > 0) {
      const m = freqToMidiFloat(r.rawFreq, prefs.a4);
      const near = Math.round(m);
      const c = Math.round((m - near) * 100);
      heard.textContent = `🎤 ${solfege(near, false)}${Math.floor(near / 12) - 1} ${Math.abs(c) <= 10 ? '·' : c > 0 ? '♯' : '♭'}`;
      heard.classList.toggle('weak', !r.freq);
    } else heard.textContent = r.level > 0.15 ? '🎤 ~' : '🎤 –';
  }

  /** Message d'aide affiché tant que le micro n'est pas opérationnel. */
  function micHelp(html: string | null) {
    const el = document.getElementById('micHelp');
    if (!el) return;
    el.hidden = !html;
    el.innerHTML = html ?? '';
  }

  async function startMic(onReading: (r: PitchReading) => void): Promise<boolean> {
    stopMic();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      micHelp(`🔒 Le micro n'est disponible que sur une page sécurisée (adresse en <strong>https://</strong>) et dans un vrai navigateur (Chrome, Edge, Firefox, Safari). Ouvre <a href="https://nikehatzfeld.github.io/string-coach/" target="_blank" rel="noopener">l'app dans ton navigateur</a>.`);
      return false;
    }
    micHelp('🎤 <strong>Autorise le micro</strong> dans la petite fenêtre du navigateur, en haut près de la barre d’adresse (« Autoriser »).');
    let pending = true;
    const slow = setTimeout(() => {
      if (pending) micHelp('⏳ Toujours en attente du micro : regarde en haut de l’écran, le navigateur te demande l’autorisation. Si rien n’apparaît, clique sur l’icône 🔒 ou 🎤 à gauche de l’adresse › Micro › Autoriser, puis recharge la page.');
    }, 5000);
    const m = new MicPitchDetector({ deviceId: prefs.micId });
    mic = m;
    try {
      let pitched = 0;
      let loud = 0;
      const t0 = performance.now();
      let warned = false;
      await m.start((r) => {
        if (r.level > 0.2) loud++;
        if (r.freq) pitched++;
        // Du son mais jamais de hauteur nette après 8 s : un filtre « voix » efface probablement l'instrument.
        if (!warned && pitched < 10 && loud > 60 && performance.now() - t0 > 8000) {
          warned = true;
          micHelp(noPitchHelp(m.info));
        }
        if (pitched === 10 && warned) micHelp(null);
        showMic(r);
        onReading(r);
      });
      pending = false;
      clearTimeout(slow);
      const info = m.info;
      micHelp(info.filtered.length ? noPitchHelp(info) : null);
      const heardEl = document.getElementById('sHeard');
      if (heardEl) heardEl.title = `Micro : ${info.label || 'par défaut'}`;
      setPracticeActive(true);
      startRecording(m.mediaStream);
      return true;
    } catch (err) {
      pending = false;
      clearTimeout(slow);
      if (mic === m) mic = null;
      micHelp(micErrorText(err));
      return false;
    }
  }
  // ---------- Enregistrement de la prise (reste sur l'appareil) ----------
  let recorder: MediaRecorder | null = null;
  let recChunks: Blob[] = [];
  let takeUrl = '';
  let takeReady: Promise<string> | null = null;
  function startRecording(stream: MediaStream | null) {
    if (!stream || typeof MediaRecorder === 'undefined') return;
    try {
      recChunks = [];
      takeReady = null;
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => e.data.size && recChunks.push(e.data);
      recorder.start(1000);
    } catch {
      recorder = null;
    }
  }
  function stopRecording() {
    const r = recorder;
    recorder = null;
    if (!r || r.state === 'inactive') return;
    takeReady = new Promise((res) => {
      r.onstop = () => {
        if (takeUrl) URL.revokeObjectURL(takeUrl);
        takeUrl = recChunks.length ? URL.createObjectURL(new Blob(recChunks, { type: r.mimeType || 'audio/webm' })) : '';
        res(takeUrl);
      };
    });
    r.stop();
  }

  function stopMic() {
    if (!mic) return;
    stopRecording();
    mic.stop();
    mic = null;
    setPracticeActive(false);
    const btn = document.getElementById('micBtn');
    if (btn) btn.textContent = '▶ Commencer';
  }

  // ---------- Pas à pas (noté) ----------
  let beatsByTarget: alphaTab.model.Beat[] = [];
  let keeper = new ScoreKeeper(0);
  let errorSince: number | null = null;
  let hadError = false;
  // Mesures fines (justesse, stabilité, placement) note par note, pour le coach violon.
  let noteLog: NoteLog[] = [];
  let holdCents: number[] = [];
  let targetSince = 0;
  const fingerInfo = (beat: alphaTab.model.Beat | undefined) => {
    const p = beat ? placements.get(beat) : undefined;
    return p ? { finger: p.finger, string: p.string } : {};
  };
  let stepAssisted = false;

  function setupTrainer() {
    const targets: StepTarget[] = [];
    beatsByTarget = [];
    const leg = legatoNow();
    let ni = -1;
    v.trackBeats.forEach((beat, i) => {
      if (beat.isRest || beat.notes.length === 0) return;
      if (beat.notes.every((n) => n.isTieDestination)) return;
      ni++;
      if (!inSection(beat)) return;
      // Durée écrite, liaisons comprises (en ticks : 960 par noire).
      let ticks = beat.playbackDuration;
      const all = v.trackBeats;
      for (let k = i + 1; k < all.length && all[k].notes.length && all[k].notes.every((n) => n.isTieDestination); k++) ticks += all[k].playbackDuration;
      targets.push({ midi: Math.max(...beat.notes.map((n) => n.realValue)), beatIndex: i, ticks, legato: leg[ni] } as StepTarget & { ticks: number });
      beatsByTarget.push(beat);
    });
    // Voix : pas d'exigence de détaché (le chant lié ne baisse pas forcément le volume entre deux syllabes).
    trainer = new StepTrainer(targets, { toleranceCents: tolerance(), a4: prefs.a4, detache: prefs.stepDetache && inst.kind !== 'voice' });
    applyHold();
    keeper = new ScoreKeeper(targets.length);
    noteLog = [];
    holdCents = [];
    hadError = false;
    errorSince = null;
    stepAssisted = false;
    updateStepHud();
    showTarget();
  }

  /** Tenue demandée : 70 % de la durée écrite au tempo choisi (min. 80 ms, max. 4 s). */
  function applyHold() {
    if (!trainer) return;
    const bpm = Number(bpmInput.value) || originalBpm;
    for (const t of trainer.targets as (StepTarget & { ticks?: number })[])
      t.holdMs = prefs.stepHold && t.ticks ? Math.min(4000, Math.max(80, ((t.ticks / 960) * 60000 * 0.7) / bpm)) : undefined;
  }

  function updateStepHud() {
    $('sScore').textContent = `${keeper.score.toLocaleString('fr-FR')} pt`;
    $('sCombo').textContent = keeper.combo >= 3 ? `🔥 ${keeper.combo} ×${keeper.multiplier}` : '';
    if (trainer) $('progress').textContent = `${Math.min(trainer.index + 1, trainer.targets.length)} / ${trainer.targets.length}`;
  }

  function showTarget() {
    if (!trainer) return;
    updateStepHud();
    if (!trainer.targets.length) {
      $('tNote').textContent = '–';
      return;
    }
    const t = trainer.current;
    if (!t) {
      $('tNote').textContent = 'Bravo !';
      $('tPos').textContent = 'Morceau terminé';
      setVerdict('🎉', 'ok');
      board.show([]);
      if (!stepAssisted && nextRound('step', keeper)) {
        // Nouveau tour : on garde le micro allumé.
        setTimeout(() => setupTrainer(), 600);
        return;
      }
      stopMic();
      finish('step', keeper, stepAssisted);
      return;
    }
    const beat = beatsByTarget[trainer.index];
    holdCents = [];
    targetSince = performance.now();
    const name = beatName(beat, t.midi);
    const octave = Math.floor(t.midi / 12) - 1;
    $('tNote').innerHTML = `${name}<small>${octave}</small>`;
    $('tPos').textContent = `${/♯/.test(name) ? 'dièse · ' : /♭/.test(name) ? 'bémol · ' : ''}${midiName(t.midi, 'en')} · ${stringLabel(beat)}`;
    v.focusBeat(beat);
    lyrics.setIndex(lyricIndex.get(beat) ?? -1);
    if (prefs.autoHear) api.playBeat(beat);
    const cur = topFingering(beat);
    const at = (k: number) => {
      const b = beatsByTarget[trainer!.index + k];
      const f = b ? topFingering(b) : null;
      return f ? [f] : [];
    };
    board.show(cur ? [cur] : [], at(1), at(2));
  }

  /**
   * Pas à pas avec instru originale : chaque note validée fait entendre le passage de l'instru
   * correspondant (jusqu'à la note suivante, 4 s max), pour avancer dans la musique au rythme de l'élève.
   */
  let stepStop: ReturnType<typeof setTimeout> | undefined;
  function stepInstru(index: number) {
    const a = instru;
    const beat = beatsByTarget[index];
    if (!a || !beat || instruBlocked || soundMix() === 'notes') return;
    const next = beatsByTarget[index + 1];
    const from = beat.absolutePlaybackStart;
    const to = next ? next.absolutePlaybackStart : from + beat.playbackDuration;
    const rate = Math.max(0.5, Math.min(2, (Number(bpmInput.value) || originalBpm) / originalBpm));
    const secs = Math.min(4, ((to - from) / 960) * (60 / (source.kind === 'library' ? source.song.tempo : 120)) / rate);
    clearTimeout(stepStop);
    a.playbackRate = rate;
    a.currentTime = Math.max(0, instruTime(from));
    void a.play().catch(() => {});
    stepStop = setTimeout(() => a.pause(), secs * 1000);
  }

  function setVerdict(text: string, cls: string) {
    const el = $('verdict');
    el.textContent = text;
    el.className = `verdict ${cls}`;
  }

  function onUpdate(u: TrainerUpdate, now: number) {
    const needle = $('needle');
    if (u.cents !== null) {
      needle.style.left = `${50 + Math.max(-50, Math.min(50, u.cents))}%`;
      needle.hidden = false;
    } else needle.hidden = true;
    const heard = u.heardMidi !== null ? midiName(Math.round(u.heardMidi), 'fr') : '';
    if (u.verdict === 'too-low' || u.verdict === 'too-high') {
      if (errorSince === null) errorSince = now;
      if (now - errorSince >= 150) hadError = true;
    } else errorSince = null;
    switch (u.verdict) {
      case 'silence':
        setVerdict('…', '');
        break;
      case 'listening':
        setVerdict('↺', '');
        break;
      case 'too-low':
        setVerdict(prefs.liveHints ? `${heard} ♭ ↑` : '…', prefs.liveHints ? 'bad' : '');
        break;
      case 'too-high':
        setVerdict(prefs.liveHints ? `${heard} ♯ ↓` : '…', prefs.liveHints ? 'bad' : '');
        break;
      case 'holding':
        if (u.cents !== null) holdCents.push(u.cents);
        setVerdict(prefs.stepHold && u.hold !== undefined ? `✓ ${'▮'.repeat(Math.round(u.hold * 8))}${'▯'.repeat(8 - Math.round(u.hold * 8))}` : '✓ …', 'near');
        break;
      case 'validated': {
        if (u.cents !== null) holdCents.push(u.cents);
        const st = centsStats(holdCents);
        const tg = trainer?.targets[u.index];
        if (tg) noteLog.push({ midi: tg.midi, cents: st?.mean ?? null, spread: st?.spread, findMs: Math.round(performance.now() - targetSince), bar: (beatsByTarget[u.index]?.voice.bar.index ?? -1) + 1 || undefined, ...fingerInfo(beatsByTarget[u.index]) });
        holdCents = [];
        const j: Judgment = hadError ? 'ok' : 'perfect';
        keeper.register(j);
        hadError = false;
        setVerdict(j === 'perfect' ? '✔✔' : '✔', 'ok');
        pulse($('tNote'));
        stepInstru(u.index);
        showTarget();
        break;
      }
    }
  }

  $('micBtn').addEventListener('click', async () => {
    if (mic) {
      stopMic();
      showSummary(stopSummary(noteLog, { instrument: inst.id }));
      return;
    }
    if (!trainer) setupTrainer();
    $('micBtn').textContent = '⏳ Micro';
    setVerdict('🎤 …', '');
    const ok = await startMic((r) => trainer && onUpdate(trainer.update(r.freq, r.time, r.rms), r.time));
    $('micBtn').textContent = ok ? '⏹ Arrêter' : '▶ Commencer';
    if (ok) setVerdict('…', '');
    else setVerdict('🎤 ✖', 'bad');
  });
  $('hear').addEventListener('click', () => {
    const beat = trainer && beatsByTarget[trainer.index];
    if (beat) api.playBeat(beat);
  });
  const skip = () => {
    if (!trainer || trainer.finished) return;
    if (trainer.current) noteLog.push({ midi: trainer.current.midi, cents: null, miss: true, bar: (beatsByTarget[trainer.index]?.voice.bar.index ?? -1) + 1 || undefined });
    keeper.register('miss');
    hadError = false;
    trainer.skip();
    showTarget();
  };
  const back = () => {
    stepAssisted = true;
    trainer?.back();
    showTarget();
  };
  $('skip').addEventListener('click', skip);
  $('prev').addEventListener('click', back);
  $('restart').addEventListener('click', () => setupTrainer());
  // Choix du micro (utile si le micro par défaut est un casque ou un micro virtuel qui filtre l'instrument).
  const micSel = $<HTMLSelectElement>('micSel');
  async function fillMics() {
    const devs = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
    const ins = devs.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
    micSel.innerHTML = '<option value="">Micro par défaut</option>' + ins.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === prefs.micId ? 'selected' : ''}>${esc(d.label || `Micro ${i + 1}`)}</option>`).join('');
  }
  void fillMics();
  navigator.mediaDevices?.addEventListener?.('devicechange', () => void fillMics());
  micSel.addEventListener('focus', () => void fillMics());
  micSel.addEventListener('change', () => {
    prefs.micId = micSel.value;
    savePrefs();
    if (mic) $('micBtn').click(); // arrête : le prochain ▶ utilisera le nouveau micro
  });
  $('a4').addEventListener('change', () => {
    const v = Number($<HTMLInputElement>('a4').value);
    prefs.a4 = v >= 415 && v <= 466 ? v : 440;
    $<HTMLInputElement>('a4').value = String(prefs.a4);
    savePrefs();
    if (trainer) trainer.options.a4 = prefs.a4;
  });
  app.querySelector('#chordsBtn')?.addEventListener('click', () => {
    if (source.kind !== 'library') return;
    const c = chartFromSong(source.song);
    if (c) dispatchEvent(new CustomEvent('open-chords', { detail: c }));
  });
  $('sfSel').addEventListener('change', () => {
    prefs.soundfont = $<HTMLSelectElement>('sfSel').value as 'musescore' | 'sonivox';
    savePrefs();
    // Nouvelle banque : on recharge le lecteur.
    location.reload();
  });
  $('micTest').addEventListener('click', () => {
    stopMic();
    openMicTest();
  });
  const tol = $<HTMLInputElement>('tol');
  tol.addEventListener('input', () => {
    if (inst.kind === 'voice') prefs.voiceTolerance = Number(tol.value);
    else prefs.tolerance = Number(tol.value);
    savePrefs();
    $('tolOut').textContent = `±${tolerance()} cents`;
    if (trainer) trainer.options.toleranceCents = tolerance();
    if (trace) trace.toleranceCents = rapFlow ? 150 : tolerance();
  });

  // ---------- Mode jeu ----------
  let highway: Highway | SingLane | null = null;
  let judge: GameJudge | SingJudge | null = null;
  let gameKeeper = new ScoreKeeper(0);
  let gameRunning = false;
  let lastTick = 0;
  let ticksPerMs = 1.6;
  // Ambiance : ferveur du public, son de foule, scène ; « la musique m'attend ».
  const hype = new Hype();
  const crowd = new CrowdSound();
  crowd.enabled = prefs.crowd;
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __hype: unknown }).__hype = hype;
  let stage: Stage | null = null;
  let ambTimer = 0;
  let ambLast = 0;
  /** Ce qu'on attend pour relancer la musique (mode « la musique m'attend »). */
  let waiting: (() => boolean) | null = null;
  let waitSkip: (() => void) | null = null;
  /** Note par note : note attendue, images justes d'affilée, attaque vue depuis la pause (corde rejouée), niveau plancher. */
  let waitNote: GameNote | null = null;
  let waitFrames = 0;
  let waitAttack = false;
  let waitRmsMin = Infinity;
  /** Dernière note validée (pour exiger de rejouer la corde si la suivante est la même). */
  let waitLastMidi: number | null = null;
  /** Justesse exigée en note par note (cents, n'importe quelle octave : le micro confond souvent les octaves). */
  const waitTolerance = () => Math.max(25, prefs.tolerance - 10);
  let waitCents = 0;
  /** Fausse note tenue : images d'affilée, hauteur déjà comptée (une seule pénalité par note tenue). */
  let wrongFrames = 0;
  let wrongLock: number | null = null;
  /** Dernière note validée (son qui résonne encore : pas une fausse note). */
  let lastOkMidi: number | null = null;
  let fireOn = false;
  // Guitare : je joue les notes, les accords, ou à deux.
  const gamePart = (): 'notes' | 'chords' | 'duo' => (gChords ? prefs.gamePart : 'notes');
  let chordJudge: ChordJudge | null = null;
  let chordKeeper = new ScoreKeeper(0);
  let chordMic: ChordListener | null = null;
  let railKey = '';
  let strumKey = '';
  const strum = source.kind === 'library' ? strumPattern(source.song.timeSignature) : [];
  function showGamePart() {
    const p = gamePart();
    root.classList.remove('gpart-notes', 'gpart-chords', 'gpart-duo');
    if (gChords) root.classList.add(`gpart-${p}`);
    app.querySelectorAll('[data-gpart]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.gpart === p)));
  }
  function setupChords() {
    chordJudge = null;
    const mbs = api.score?.masterBars;
    if (!gChords || source.kind !== 'library' || !mbs?.length) return;
    const last = mbs[mbs.length - 1];
    const songEnd = last.start + last.calculateDuration();
    const evs: ChordEvent[] = chordChanges(source.song)
      .filter((c) => mbs[c.bar])
      .map((c) => ({ tick: mbs[c.bar].start + Math.round(c.beat * 960), end: 0, name: c.name, frames: 0, ok: 0 }));
    evs.forEach((e, i) => (e.end = evs[i + 1]?.tick ?? songEnd));
    const r = sectionRange();
    const list = r ? evs.filter((e) => e.end > r.start && e.tick < r.end).map((e) => ({ ...e, tick: Math.max(e.tick, r.start), end: Math.min(e.end, r.end) })) : evs;
    chordJudge = new ChordJudge(list);
    chordKeeper = new ScoreKeeper(list.length);
    railKey = '';
    renderRail(lastTick);
  }
  function renderRail(tick: number) {
    if (!chordJudge || gamePart() === 'notes') return;
    const cur = chordJudge.current(tick) ?? (tick < (chordJudge.chords[0]?.tick ?? 0) ? chordJudge.chords[0] : undefined);
    const nxt = chordJudge.next(Math.max(tick, cur?.tick ?? tick));
    const key = `${cur?.tick}|${nxt?.tick}`;
    if (key !== railKey) {
      railKey = key;
      $('crNow').innerHTML = cur ? chordDiagram(cur.name, { size: 'lg' }) : '';
      $('crNext').innerHTML = nxt ? chordDiagram(nxt.name, { size: 'sm' }) : '<div class="muted">Fin</div>';
    }
    if (cur) $('crProg').style.width = `${Math.round(Math.max(0, Math.min(1, (tick - cur.tick) / Math.max(1, cur.end - cur.tick))) * 100)}%`;
    const beats = nxt ? Math.max(0, Math.ceil((nxt.tick - tick) / 960)) : 99;
    $('crNextLbl').textContent = beats <= 4 ? `Ensuite · dans ${beats} temps` : 'Ensuite';
    // Sens du grattage : le coup en cours s'allume.
    const mbs = api.score?.masterBars ?? [];
    let start = 0;
    for (const m of mbs) {
      if (m.start <= tick) start = m.start;
      else break;
    }
    const eighth = gameRunning ? Math.floor((tick - start) / 480) : -1;
    const sk = String(eighth);
    if (sk !== strumKey) {
      strumKey = sk;
      $('crStrum').innerHTML = strum.map(([st, len, dir]) => `<span class="${eighth >= st && eighth < st + len ? 'on' : ''}">${dir === 'D' ? '↓' : '↑'}</span>`).join('');
    }
  }
  async function startChordMic(): Promise<boolean> {
    const m = new ChordListener();
    try {
      await m.start((chroma) => {
        if (!gameRunning || !chordJudge || !highway) return;
        const eff = highway.tick - prefs.latencyMs * ticksPerMs;
        const c = chordJudge.current(eff);
        const r = chroma && c ? { ...matchChord(chroma, c.name), loose: chordHeardLoosely(chroma, c.name) } : null;
        if (r) r.ok = r.ok || r.loose;
        $('crHeard').innerHTML = !chroma ? '…' : r && c ? (r.ok ? `✔ ${esc(chordNameFr(c.name))}` : `🎤 <strong>${esc(chordNameFr(r.best))}</strong> ✖`) : '';
        const keeper = gamePart() === 'chords' ? gameKeeper : chordKeeper;
        for (const ev of chordJudge.update(eff, r ? r.ok : null)) {
          keeper.register(ev.judgment);
          hype.hit(ev.judgment);
          flash(ev.judgment, chordNameFr(ev.chord.name));
        }
        updateGameHud();
      }, prefs.micId || undefined);
      chordMic = m;
      return true;
    } catch {
      toast('Micro refusé ou indisponible.');
      return false;
    }
  }
  /** Fausse note tenue (ni la note attendue, ni celle qui résonne encore) : la jauge baisse, une fois par note. */
  function detectWrong(heard: number | null, judged: boolean) {
    if (heard === null || judged || !judge || !highway) {
      wrongFrames = 0;
      if (heard === null) wrongLock = null;
      return;
    }
    const near = (m: number | null | undefined) => m !== null && m !== undefined && Math.abs(centsToNearestOctave((heard - m) * 100)) <= 60;
    const eff = highway.tick - prefs.latencyMs * ticksPerMs;
    const win = 350 * ticksPerMs;
    const expected = waiting && waitNote ? [waitNote] : judge.notes.filter((x) => !x.judged && Math.abs(x.tick - eff) <= win);
    if (!expected.length || expected.some((x) => near(x.midi)) || near(lastOkMidi) || (wrongLock !== null && Math.round(heard) === wrongLock)) {
      wrongFrames = 0;
      return;
    }
    if (++wrongFrames >= 8) {
      wrongFrames = 0;
      wrongLock = Math.round(heard);
      hype.wrong();
      updateGameHud();
    }
  }
  const setWaitMsg = (txt: string) => {
    const el = $('gWaitMsg');
    el.hidden = !txt;
    el.textContent = txt;
    if (txt) {
      const hint = document.createElement('small');
      hint.textContent = '⏭';
      el.append(hint);
    }
  };
  // Note par note : la musique attend la bonne note ; toucher le message passe la note (comptée ratée).
  $('gWaitMsg').addEventListener('click', () => {
    if (!waiting) return;
    waitSkip?.();
    waiting = () => true;
  });
  function ambience() {
    const now = performance.now();
    hype.tick((now - ambLast) / 1000);
    ambLast = now;
    crowd.set(hype.value);
    if (stage) {
      stage.level = prefs.crowd ? hype.value : 0;
      // Très juste longtemps : feux d'artifice (et la foule exulte au démarrage).
      const fire = prefs.crowd && hype.fireworks;
      if (fire && !fireOn) crowd.cheer(1.4);
      fireOn = fire;
      stage.fireworks = fire;
      if (highway instanceof Highway) stage.roadWidth = highway.roadFraction;
      else stage.roadWidth = 0.35;
    }
    $('gHype').style.width = `${Math.round(hype.value * 100)}%`;
    if (highway && mode === 'game') renderRail(highway.tick);
    // La musique attend la bonne note (ou le bon accord) : pause juste après le moment prévu, reprise dès qu'on la joue.
    if (!gameRunning || !judge || !highway) return;
    if (waiting) {
      // La musique ne repart qu'une fois la bonne note jouée (ou si on touche le message pour passer).
      if (waiting()) {
        waiting = null;
        waitSkip = null;
        waitNote = null;
        highway.release();
        setWaitMsg('');
        api.play();
      }
      return;
    }
    if (!prefs.gameWait || api.playerState !== 1) return;
    const pause = (done: () => boolean, msg: string, skip?: () => void) => {
      waiting = done;
      waitSkip = skip ?? null;
      api.pause();
      syncInstru(lastTick, false);
      setWaitMsg(msg);
    };
    if (gamePart() === 'chords') {
      const c = chordJudge?.current(highway.tick - prefs.latencyMs * ticksPerMs);
      if (c && !c.judged && c.ok < 2 && highway.tick >= c.tick + (prefs.latencyMs + 150) * ticksPerMs) pause(() => c.ok >= 2, `⏸ ${chordNameFr(c.name)}`, () => (c.ok = 2));
      return;
    }
    const n = judge.notes.find((x) => !x.judged);
    highway.ceiling = n ? n.tick : null;
    // La note attendue arrive sur la ligne : la musique s'arrête, la note reste posée dessus sans la dépasser.
    if (n && highway.tick >= n.tick) {
      highway.hold = n.tick;
      waitNote = n;
      waitFrames = 0;
      // Note différente de la précédente : la jouer suffit (même attaquée un peu en avance). Même note : rejouer la corde.
      waitAttack = n.midi !== waitLastMidi;
      waitRmsMin = Infinity;
      pause(() => {
        // Note par note : la corde doit être rejouée (attaque) et la note tenue juste 4 images d'affilée.
        if (!n.judged && waitAttack && waitFrames >= 4) {
          waitLastMidi = n.midi;
          lastOkMidi = n.midi;
          const cents = waitCents / waitFrames;
          const j: Judgment = Math.abs(cents) <= 15 ? 'perfect' : 'good';
          n.judged = j;
          noteLog.push({ midi: n.midi, cents: Math.round(cents), bar: n.bar });
          gameKeeper.register(j);
          hype.hit(j, cents);
          highway!.feedback(n, j);
          flash(j, n.name);
          updateGameHud();
        }
        return !!n.judged;
      }, `⏸ ${n.name ?? n.label}${inst.kind === 'strings' && n.name ? ` · ${n.label}` : ''}`, () => {
        n.judged = 'miss';
        noteLog.push({ midi: n.midi, cents: null, miss: true, bar: n.bar });
        gameKeeper.register('miss');
        highway!.feedback(n, 'miss');
        updateGameHud();
      });
    }
  }

  function buildGameNotes(): GameNote[] {
    const notes: GameNote[] = [];
    const leg = legatoNow();
    let ni = -1;
    for (const beat of v.trackBeats) {
      if (beat.isRest || beat.notes.length === 0) continue;
      const tieDest = beat.notes.every((n) => n.isTieDestination);
      if (!tieDest) ni++;
      if (!inSection(beat)) continue;
      const f = topFingering(beat);
      if (!f) continue;
      if (tieDest) {
        const prev = notes[notes.length - 1];
        if (prev) prev.duration += beat.playbackDuration;
        continue;
      }
      const legato = inst.id === 'violin' && !!leg[ni];
      const finger = f.finger ?? suggestedFinger(f.fret, inst);
      if (inst.kind !== 'strings') {
        // Flûte, voix : une piste par nom de note (Do à Si) ; la voix affiche la syllabe à chanter.
        const lt = source.kind === 'library' ? lyricsOf(source.song) : undefined;
        const tl = source.kind === 'library' ? source.song.timedLyrics : undefined;
        const li = lyricIndex.get(beat);
        const syl = li === undefined ? undefined : lt ? lyricSyllables(lt)[li] : tl?.[li]?.s;
        notes.push({
          tick: beat.absolutePlaybackStart,
          duration: beat.playbackDuration,
          midi: f.midi,
          lane: [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][f.midi % 12],
          bar: beat.voice.bar.index + 1,
          label: inst.kind === 'voice' && syl ? syl.replace(/[-,.;:!?]+$/, '') : beatName(beat, f.midi).replace(/♯|♭/, ''),
          name: f.name ?? beatName(beat, f.midi),
        });
        continue;
      }
      notes.push({
        tick: beat.absolutePlaybackStart,
        duration: beat.playbackDuration,
        midi: f.midi,
        lane: inst.tuning.length - f.string,
        bar: beat.voice.bar.index + 1,
        // Violon : doigt ; guitare : case (comme sur la tablature).
        label: inst.id === 'violin' ? (f.label ?? String(finger ?? f.fret)) : String(f.fret),
        name: f.name,
        ...(legato ? { legato } : {}),
      });
    }
    return notes;
  }

  function setupGame() {
    highway?.destroy();
    if (!stage) stage = new Stage($<HTMLCanvasElement>('stage'));
    const notes = buildGameNotes();
    if (inst.kind === 'voice') {
      // Voix : piste de chant (barres à tenir + paroles), marge de timing avant / après chaque note.
      judge = new SingJudge(notes, { latencyMs: prefs.latencyMs, toleranceCents: tolerance() });
      const lane = new SingLane($<HTMLCanvasElement>('highway'), notes);
      lane.toleranceCents = rapFlow ? 50 : tolerance();
      highway = lane;
      highway.sync(notes[0] ? notes[0].tick - 960 * 2 : 0, ticksPerMs, false);
      gameKeeper = new ScoreKeeper(notes.length);
      updateGameHud();
      return;
    }
    judge = new GameJudge(notes, { latencyMs: prefs.latencyMs, toleranceCents: Math.max(30, prefs.tolerance - 5), ...timing() });
    const lanes = inst.kind === 'strings' ? [...inst.stringNamesFr].reverse() : ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
    highway = new Highway($<HTMLCanvasElement>('highway'), notes, lanes);
    highway.sync(notes[0] ? notes[0].tick - 960 * 2 : 0, ticksPerMs, false);
    gameKeeper = new ScoreKeeper(notes.length);
    if (gamePart() !== 'notes') setupChords();
    updateGameHud();
  }

  function updateGameHud() {
    $('gScore').textContent = gameKeeper.score.toLocaleString('fr-FR');
    $('gCombo').textContent = String(gameKeeper.combo);
    $('gMult').textContent = `×${gameKeeper.multiplier}`;
    $('gMult').className = `mult m${gameKeeper.multiplier}`;
    $('gAcc').textContent = gameKeeper.played ? `${Math.round(gameKeeper.accuracy * 100)} %` : '–';
    $('gScore2').textContent = chordKeeper.score.toLocaleString('fr-FR');
    $('gAcc2').textContent = chordKeeper.played ? `${Math.round(chordKeeper.accuracy * 100)} %` : '';
  }

  api.playerPositionChanged.on((e) => {
    // Fin de la partie travaillée en mode jeu.
    const r = sectionRange();
    if (mode === 'game' && gameRunning && r && e.currentTick >= r.end - 1) setTimeout(() => stopGame(true), 400);
    if (e.modifiedTempo > 0) ticksPerMs = (e.modifiedTempo * 960) / 60000;
    lastTick = e.currentTick;
    if (mode === 'game' && highway) highway.sync(e.currentTick, ticksPerMs, gameRunning && api.playerState === 1);
  });
  api.playerStateChanged.on((e) => {
    if (mode === 'game' && highway) highway.sync(lastTick, ticksPerMs, gameRunning && e.state === 1);
  });

  async function startGame() {
    // Débloque l'audio du lecteur pendant le clic (Safari / Android refusent de démarrer le son plus tard).
    if (instru && instru.paused) {
      const a = instru;
      a.muted = true;
      void a
        .play()
        .then(() => {
          if (!gameRunning) a.pause();
          a.muted = soundMix() === 'notes';
        })
        .catch(() => (a.muted = soundMix() === 'notes'));
    }
    try {
      api.play();
      api.pause();
    } catch {
      /* lecteur pas encore prêt */
    }
    if (!judge || !highway) setupGame();
    const part = gamePart();
    if (part !== 'notes' && !chordJudge) setupChords();
    if (part === 'chords' ? !chordJudge?.chords.length : !judge?.notes.length) return;
    if (!judge) return;
    crowd.start();
    hype.reset();
    hype.level = prefs.crowdLevel;
    lastOkMidi = null;
    wrongFrames = 0;
    wrongLock = null;
    waiting = null;
    waitNote = null;
    if (highway) highway.clearHold();
    waitLastMidi = null;
    setWaitMsg('');
    judge.reset();
    chordJudge?.reset();
    chordKeeper = new ScoreKeeper(chordJudge?.chords.length ?? 0);
    gameKeeper = new ScoreKeeper(part === 'chords' ? (chordJudge?.chords.length ?? 0) : judge.notes.length);
    noteLog = [];
    judge.opts.latencyMs = prefs.latencyMs;
    updateGameHud();
    const ok = part === 'chords' || (await startMic((r) => {
      if (!gameRunning || !judge || !highway) return;
      // Seuil micro (réglage avancé) : un son trop faible (musique de fond, résonance) ne compte pas.
      const heard = r.freq && r.level >= prefs.micGate ? freqToMidiFloat(r.freq, prefs.a4) : null;
      if (waitNote && waiting) {
        const rms = r.rms ?? 0;
        waitRmsMin = Math.min(waitRmsMin, rms);
        if (rms > Math.max(0.008, waitRmsMin * 1.8)) waitAttack = true;
        const c = heard !== null ? centsToNearestOctave((heard - waitNote.midi) * 100) : 999;
        const ok = Math.abs(c) <= waitTolerance() && waitAttack;
        waitFrames = ok ? waitFrames + 1 : 0;
        waitCents = ok ? waitCents + c : 0;
      }
      if (highway instanceof SingLane) highway.heard = heard;
      // Pendant l'attente (note par note), c'est la validation stricte ci-dessus qui juge la note.
      const evs = judge.update(waiting ? null : heard, highway.tick, highway.speed, r.rms);
      detectWrong(heard, evs.length > 0);
      for (const ev of evs) {
        const lane = ev.note.lane;
        if (ev.judgment !== 'miss') lastOkMidi = ev.note.midi;
        noteLog.push(
          ev.judgment === 'miss'
            ? { midi: ev.note.midi, cents: null, miss: true, bar: ev.note.bar }
            : {
                midi: ev.note.midi,
                bar: ev.note.bar,
                cents: heard !== null ? Math.round(centsToNearestOctave((heard - ev.note.midi) * 100)) : null,
                deltaMs: Math.round(ev.deltaMs),
                ...(inst.id === 'violin' ? { string: inst.tuning.length - lane, finger: Number.parseInt(ev.note.label, 10) || 0 } : {}),
              },
        );
        gameKeeper.register(ev.judgment);
        hype.hit(ev.judgment, ev.cents);
        if (hype.combo > 0 && hype.combo % 10 === 0 && hype.value > 0.45) crowd.cheer(Math.min(1.2, hype.value + 0.2));
        highway.feedback(ev.note, ev.judgment, ev.deltaMs);
        flash(ev.judgment, ev.note.name);
        if (gameKeeper.combo > 0 && gameKeeper.combo % 10 === 0) pulse($('gMult'));
      }
      updateGameHud();
    }));
    if (!ok) {
      return;
    }
    if (part !== 'notes' && !(await startChordMic())) {
      stopMic();
      return;
    }
    $('gStart').hidden = true;
    $('gStop').hidden = false;
    api.stop();
    const track = api.score?.tracks[Number(trackSel.value) || 0];
    if (track) api.changeTrackMute([track], soundMix() === 'instru');
    applyBacking();
    // Tu grattes les accords : la guitare d'accompagnement générée se tait.
    if (part !== 'notes') {
      const g = backingTracks().filter((t) => /guitare/i.test(t.name));
      if (g.length) api.changeTrackMute(g, true);
    }
    // Métronome seulement s'il n'y a ni mélodie guide ni accompagnement pour donner le tempo.
    api.metronomeVolume = soundMix() !== 'instru' || (soundMix() !== 'notes' && backingTracks().length) || (!!instru && !instruBlocked && soundMix() !== 'notes') ? 0 : 0.8;
    await countdown();
    gameRunning = true;
    root.classList.add('playing');
    clearInterval(ambTimer);
    ambLast = performance.now();
    ambTimer = window.setInterval(ambience, 40);
    api.play();
  }

  function stopGame(withResults: boolean) {
    if (!gameRunning) return;
    gameRunning = false;
    root.classList.remove('playing');
    waiting = null;
    waitNote = null;
    if (highway) highway.clearHold();
    waitLastMidi = null;
    setWaitMsg('');
    api.stop();
    api.metronomeVolume = 0;
    const track = api.score?.tracks[Number(trackSel.value) || 0];
    if (track) api.changeTrackMute([track], false);
    applyBacking();
    rapVoice?.stop();
    stopMic();
    void chordMic?.stop();
    chordMic = null;
    const start = document.getElementById('gStart');
    const stop = document.getElementById('gStop');
    if (start) start.hidden = false;
    if (stop) stop.hidden = true;
    if (withResults && judge && highway) {
      const part = gamePart();
      if (part !== 'chords') for (const ev of judge.update(null, lastTick + 1e9, ticksPerMs)) gameKeeper.register(ev.judgment);
      if (chordJudge && part !== 'notes') for (const ev of chordJudge.update(1e12, null)) (part === 'chords' ? gameKeeper : chordKeeper).register(ev.judgment);
      updateGameHud();
      if (part === 'duo' && chordKeeper.played) toast(`👥 Joueur 2 (accords) : ${chordKeeper.score.toLocaleString('fr-FR')} pts · ${Math.round(chordKeeper.accuracy * 100)} % de justesse`);
      // Fin de morceau : ovation si c'était juste, la salle se vide sinon.
      if (gameKeeper.accuracy >= 0.7) {
        hype.value = Math.max(hype.value, gameKeeper.accuracy);
        crowd.cheer(1.4);
      }
      if (nextRound('game', gameKeeper)) {
        setupGame();
        setTimeout(() => startGame(), 1200);
        return;
      }
      finish('game', gameKeeper, false);
    }
  }

  api.playerFinished.on(() => {
    if (mode === 'game' && gameRunning) stopGame(true);
  });
  $('gStart').addEventListener('click', () => startGame());
  $('gStop').addEventListener('click', () => {
    const log = [...noteLog];
    const combo = gameKeeper?.maxCombo ?? 0;
    stopGame(false);
    showSummary(stopSummary(log, { instrument: inst.id, maxCombo: combo }));
    setupGame();
  });
  app.querySelectorAll<HTMLButtonElement>('[data-gpart]').forEach((b) =>
    b.addEventListener('click', () => {
      if (gameRunning) stopGame(false);
      prefs.gamePart = b.dataset.gpart as typeof prefs.gamePart;
      savePrefs();
      showGamePart();
      setupGame();
    }),
  );
  showGamePart();
  on(root, '[data-pace]', 'click', (b) => {
    const on = b.dataset.pace === 'note';
    prefs.gameWait = on;
    savePrefs();
    root.querySelectorAll<HTMLElement>('[data-pace]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.pace === b.dataset.pace)));
    if (!on && highway) highway.clearHold();
    if (!on && waiting) {
      waiting = null;
      waitNote = null;
      waitLastMidi = null;
      setWaitMsg('');
      if (gameRunning) api.play();
    }
  });
  toggle('gCrowd', (on) => {
    prefs.crowd = on;
    savePrefs();
    crowd.enabled = on;
    if (on && gameRunning) crowd.start();
    if (!on) crowd.stop();
    $('stage').hidden = !on;
  });
  toggle('gGuide', (on) => {
    prefs.guide = on;
    savePrefs();
  });
  /** Fenêtres de timing du jeu, depuis le réglage avancé. */
  const timing = () => ({ lateMs: prefs.timingMs, earlyMs: Math.round(prefs.timingMs * 0.7), perfectMs: Math.round(prefs.timingMs * 0.3) });
  const slider = (id: string, out: string, fmt: (v: number) => string, set: (v: number) => void) => {
    const el = $<HTMLInputElement>(id);
    el.addEventListener('input', () => {
      const val = Number(el.value);
      set(val);
      savePrefs();
      $(out).textContent = fmt(val);
    });
  };
  slider('gTiming', 'gTimingOut', (v) => `±${v} ms`, (v) => {
    prefs.timingMs = v;
    if (judge) Object.assign(judge.opts, timing());
  });
  slider('gGate', 'gGateOut', (v) => `${Math.round(v * 100)} %`, (v) => (prefs.micGate = v));
  slider('gVol', 'gVolOut', (v) => `${Math.round(v * 100)} %`, (v) => {
    prefs.gameMusicVol = v;
    applyBacking();
  });
  $<HTMLSelectElement>('gCrowdLvl').addEventListener('change', (e) => {
    prefs.crowdLevel = (e.target as HTMLSelectElement).value as typeof prefs.crowdLevel;
    hype.level = prefs.crowdLevel;
    savePrefs();
  });
  document.getElementById('posColBtn')?.addEventListener('click', () => {
    prefs.positionColors = !prefs.positionColors;
    savePrefs();
    $('posColBtn').setAttribute('aria-pressed', String(prefs.positionColors));
    $('posLegend').hidden = !prefs.positionColors;
    paintPositions();
  });
  document.getElementById('fretBtn')?.addEventListener('click', () => {
    prefs.violinFrets = !prefs.violinFrets;
    savePrefs();
    $('fretBtn').setAttribute('aria-pressed', String(prefs.violinFrets));
    if (hoverBeat) {
      const b = hoverBeat;
      hoverBeat = null;
      const f = topFingering(b);
      if (f) hoverBoard?.show([f]);
    }
    if (board instanceof Fingerboard) board.redraw();
  });
  document.getElementById('hoverNeckBtn')?.addEventListener('click', () => {
    prefs.hoverNeck = !prefs.hoverNeck;
    savePrefs();
    $('hoverNeckBtn').setAttribute('aria-pressed', String(prefs.hoverNeck));
    hideHover();
  });
  document.getElementById('bowSel')?.addEventListener('change', (e) => {
    prefs.bowing = (e.target as HTMLSelectElement).value as typeof prefs.bowing;
    savePrefs();
    if (source.kind !== 'library') return;
    api.stop();
    v.loadTex(texFor(source.song), gTracks());
    $('bowLegend').hidden = prefs.bowing === 'none';
  });
  $('hintsBtn').addEventListener('click', () => {
    prefs.liveHints = !prefs.liveHints;
    savePrefs();
    $('hintsBtn').setAttribute('aria-pressed', String(prefs.liveHints));
  });
  document.getElementById('easyBtn')?.addEventListener('click', () => {
    prefs.easyChords = !prefs.easyChords;
    savePrefs();
    setEasyChords(prefs.easyChords);
    $('easyBtn').setAttribute('aria-pressed', String(prefs.easyChords));
    if (source.kind !== 'library') return;
    const list = document.getElementById('csList');
    if (list) list.innerHTML = [...new Set(chordChanges(source.song).map((c) => c.name))].map((c) => chordDiagram(c, { size: 'md' })).join('');
    api.stop();
    v.loadTex(texFor(source.song), gTracks());
  });
  const setMix = (m: typeof prefs.listenMix) => {
    prefs.listenMix = m;
    const eff = soundMix();
    prefs.backing = eff !== 'notes';
    prefs.guide = eff !== 'instru';
    savePrefs();
    $<HTMLSelectElement>('mixSel').value = m;
    $('gGuide').setAttribute('aria-pressed', String(prefs.guide));
    $('backing').setAttribute('aria-pressed', String(prefs.backing));
    if (gameRunning) {
      const track = api.score?.tracks[Number(trackSel.value) || 0];
      if (track) api.changeTrackMute([track], soundMix() === 'instru');
    }
    applyBacking();
  };
  $<HTMLSelectElement>('mixSel').addEventListener('change', (e) => setMix((e.target as HTMLSelectElement).value as typeof prefs.listenMix));
  $('sndBtn').addEventListener('click', () => {
    const orig = !!instru && !instruBlocked;
    const order: (typeof prefs.listenMix)[] = orig ? ['instru', 'notes', 'both'] : ['both', 'notes'];
    const cur = soundMix();
    setMix(order[(order.indexOf(cur) + 1) % order.length]);
  });
  const lat = $<HTMLInputElement>('gLat');
  lat.addEventListener('input', () => {
    prefs.latencyMs = Number(lat.value);
    savePrefs();
    $('gLatOut').textContent = `${prefs.latencyMs} ms`;
    if (judge) judge.opts.latencyMs = prefs.latencyMs;
  });

  function countdown(): Promise<void> {
    const el = $('countdown');
    el.hidden = false;
    return new Promise((resolve) => {
      let n = 3;
      const step = () => {
        if (n === 0) {
          el.hidden = true;
          resolve();
          return;
        }
        el.textContent = String(n);
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        n--;
        setTimeout(step, 700);
      };
      step();
    });
  }

  // ---------- Fin de morceau ----------
  async function finish(m: 'step' | 'game', k: ScoreKeeper, assisted: boolean) {
    const accuracy = k.finalAccuracy();
    const stars = assisted ? Math.min(1, k.stars()) as 0 | 1 : k.stars();
    // Coach violon : chaque passage nourrit le niveau par domaine et le diagnostic.
    const playedAt = Number(bpmInput.value);
    const result = { songId, mode: m, accuracy, stars, bpm: playedAt, log: noteLog };
    if (inst.id === 'violin' && source.kind === 'library' && !songId.startsWith('assess-') && !assisted) {
      const sm = summarize(noteLog);
      logAttempt({ id: songId, t: Date.now(), bpm: playedAt, acc: accuracy, stars, mode: m, m: { intonation: sm.intonation, bias: sm.bias, stability: sm.stability, timing: sm.timing, rush: sm.rush, find: sm.find, byFinger: sm.byFinger, byString: sm.byString } });
    }
    const hook = playHook();
    if (hook && (await hook(result))) return;
    const analysis = assisted ? null : critique(noteLog, m, inst.id === 'violin');
    const recordingUrl = takeReady ? await Promise.race([takeReady, new Promise<string>((r) => setTimeout(() => r(''), 1500))]) : '';
    const outcome = recordResult(
      progress,
      {
        songId: section ? `${songId}${sectionKey()}` : songId,
        style: source.kind === 'library' ? source.song.style : undefined,
        mode: m,
        score: k.score,
        stars,
        notes: k.total,
        perfect: k.counts.perfect,
        accuracy,
        maxCombo: k.maxCombo,
      },
      todayChallenge(),
    );
    persist();
    // Règle de progression du tempo (seulement sur le morceau entier ou la partie travaillée, pas en mode assisté).
    let tempoNote: string | undefined;
    if (outcome.tempoChange && !assisted) {
      const before = Number(bpmInput.value);
      setBpm(before + outcome.tempoChange);
      tempoNote =
        outcome.tempoChange > 0
          ? `🚀 3 passages propres : tempo monté à ${bpmInput.value} BPM (+${outcome.tempoChange})`
          : `🐢 Tempo baissé à ${bpmInput.value} BPM (−${-outcome.tempoChange}) pour consolider`;
    } else {
      const streak = progress.songs[section ? `${songId}${sectionKey()}` : songId]?.cleanStreak ?? 0;
      if (streak > 0) tempoNote = `Passages propres : ${streak} / 3 avant de monter le tempo`;
    }
    // Exercice : validé avec 3 étoiles au tempo cible ou plus vite.
    const ex = source.kind === 'library' ? (source.song as Partial<Exercise>) : null;
    if (ex?.targetBpm && /^(ex|tx|vn)-/.test(songId) && !section) {
      const playedBpm = Number(bpmInput.value) - (outcome.tempoChange > 0 ? outcome.tempoChange : 0);
      if (stars === 3 && playedBpm >= ex.targetBpm && !progress.validated?.[songId]) {
        progress.validated = { ...(progress.validated ?? {}), [songId]: new Date().toISOString().slice(0, 10) };
        outcome.newBadges.push(...checkBadges(progress, null));
        persist();
        tempoNote = `✅ Exercice validé à ${playedBpm} BPM !`;
      } else if (!progress.validated?.[songId]) {
        tempoNote = `${tempoNote ? `${tempoNote} · ` : ''}Objectif de validation : 3 étoiles à ${ex.targetBpm} BPM (joué à ${playedBpm})`;
      }
    }
    const act = await showResults({
      tempoNote,
      title: section ? `${title} · ${section.name}` : title,
      mode: m,
      score: k.score,
      stars,
      accuracy,
      maxCombo: k.maxCombo,
      counts: k.counts,
      analysis,
      recordingUrl,
      summary: stopSummary(noteLog, { instrument: inst.id, maxCombo: k.maxCombo }),
      outcome,
      xpTotal: progress.xp,
    });
    if (act === 'replay') setMode(m);
    else exit();
  }

  // ---------- Répétitions ----------
  let round = 0;
  /** Faut-il enchaîner un nouveau tour sans afficher les résultats ? */
  function nextRound(m: 'step' | 'game', k: ScoreKeeper): boolean {
    const total = prefs.repeat;
    if (total === 1 || (total > 1 && round >= total - 1)) {
      round = 0;
      return false;
    }
    round++;
    const pct = Math.round(k.finalAccuracy() * 100);
    toast(`🔁 Tour ${round}${total ? ` / ${total}` : ''} : ${pct} % · ${k.stars()} ★ — on enchaîne`, 2500);
    recordResult(progress, { songId, mode: m, score: k.score, stars: k.stars(), notes: k.total, perfect: k.counts.perfect, accuracy: k.finalAccuracy(), maxCombo: k.maxCombo }, todayChallenge());
    persist();
    return true;
  }

  // ---------- Clavier / télécommande ----------
  const keyHandler = (e: KeyboardEvent) => {
    if (document.querySelector('.modal-backdrop')) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    if (e.key === ' ' || e.key === 'MediaPlayPause') {
      e.preventDefault();
      if (mode === 'live') api.playPause();
      else if (mode === 'game') gameRunning ? stopGame(false) : startGame();
    } else if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'BrowserBack') {
      e.preventDefault();
      exit();
    } else if (mode === 'step' && (e.key === 'n' || e.key === 'MediaTrackNext' || e.key === 'PageDown')) {
      e.preventDefault();
      skip();
    } else if (mode === 'step' && (e.key === 'p' || e.key === 'MediaTrackPrevious' || e.key === 'PageUp')) {
      e.preventDefault();
      back();
    } else if (e.key === 'PageDown' && mode === 'live') {
      e.preventDefault();
      api.playPause();
    } else if (e.key === 'PageDown' && mode === 'game') {
      e.preventDefault();
      gameRunning ? stopGame(false) : startGame();
    }
  };
  document.addEventListener('keydown', keyHandler);

  function exit() {
    closePlayer();
    onExit();
  }

  // ---------- Vue du jeu et retours visuels ----------
  const applyGameView = () => {
    root.classList.toggle('gview-score', prefs.gameView === 'score');
    app.querySelectorAll('[data-gview]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.gview === prefs.gameView)));
    if (prefs.gameView === 'score' && mode === 'game') $('neck').hidden = !prefs.showNeck;
  };
  app.querySelectorAll<HTMLButtonElement>('[data-gview]').forEach((b) =>
    b.addEventListener('click', () => {
      prefs.gameView = b.dataset.gview as 'highway' | 'score';
      savePrefs();
      applyGameView();
    }),
  );
  applyGameView();
  let flashTimer = 0;
  function flash(j: Judgment, name?: string) {
    const el = document.getElementById('gFlash');
    if (!el || prefs.gameView !== 'score') return;
    if (j === 'miss' && !prefs.liveHints) return;
    el.textContent = !prefs.liveHints ? '✔' : j === 'perfect' ? `✔✔ ${name ?? ''}` : j === 'good' ? `✔ ${name ?? ''}` : j === 'miss' ? `✖ ${name ?? ''}` : '';
    el.className = `g-flash show ${j}`;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => (el.className = 'g-flash'), 600);
  }
  $('stepHold').addEventListener('click', () => {
    prefs.stepHold = !prefs.stepHold;
    savePrefs();
    $('stepHold').setAttribute('aria-pressed', String(prefs.stepHold));
    applyHold();
  });
  $('stepDetache').addEventListener('click', () => {
    prefs.stepDetache = !prefs.stepDetache;
    savePrefs();
    $('stepDetache').setAttribute('aria-pressed', String(prefs.stepDetache));
    if (trainer) trainer.options.detache = prefs.stepDetache;
  });
  $('autoHear').addEventListener('click', () => {
    prefs.autoHear = !prefs.autoHear;
    savePrefs();
    $('autoHear').setAttribute('aria-pressed', String(prefs.autoHear));
  });

  // ---------- Commandes vocales ----------
  let voiceMsgTimer: ReturnType<typeof setTimeout> | undefined;
  const voiceMsg = (msg: string, ok: boolean, ms = 2500) => {
    const el = document.getElementById('voiceMsg');
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    el.classList.toggle('bad', !ok);
    clearTimeout(voiceMsgTimer);
    voiceMsgTimer = setTimeout(() => (el.hidden = true), ms);
  };
  for (const id of ['voiceMsg', 'micHelp']) document.getElementById(id)?.addEventListener('click', (e) => ((e.currentTarget as HTMLElement).hidden = true));
  function onVoice(c: VoiceCommand, heard: string) {
    voiceMsg(`🗣 « ${heard.trim()} »`, true);
    if (c.kind === 'bpm' && c.value) return setBpm(c.value);
    if (c.kind === 'section' && c.value) {
      const opt = sections[c.value - 1];
      if (opt) {
        sectionSel.value = String(c.value - 1);
        sectionSel.dispatchEvent(new Event('change'));
      }
      return;
    }
    switch (c.action) {
      case 'start':
        if (mode === 'live') api.play();
        else if (mode === 'step') !mic && $('micBtn').click();
        else if (!gameRunning) startGame();
        else api.play();
        break;
      case 'stop':
        if (mode === 'live') api.stop();
        else if (mode === 'step') stopMic();
        else stopGame(false);
        break;
      case 'pause':
        if (mode === 'step') stopMic();
        else api.pause();
        break;
      case 'next':
        if (mode === 'step') skip();
        break;
      case 'prev':
        if (mode === 'step') back();
        break;
      case 'restart':
        if (mode === 'live') {
          api.stop();
          api.play();
        } else if (mode === 'step') setupTrainer();
        else {
          stopGame(false);
          setupGame();
          startGame();
        }
        break;
      case 'faster':
        setBpm(Number(bpmInput.value) + 5);
        break;
      case 'slower':
        setBpm(Number(bpmInput.value) - 5);
        break;
      case 'metronome':
        isMetronomeRunning() ? stopMetronome() : startMetronome();
        break;
      case 'line':
        loopBars(...lineOf(cursorBar()));
        voiceMsg('🔁 Ligne en boucle', true);
        break;
      case 'loop':
        if (mode === 'live') $('loop').click();
        else {
          prefs.repeat = prefs.repeat === 0 ? 1 : 0;
          savePrefs();
          $<HTMLSelectElement>('repeat').value = String(prefs.repeat);
          voiceMsg(prefs.repeat === 0 ? '🔁 Répétition à l’infini' : '🔁 Une seule fois', true);
        }
        break;
      case 'mic':
        $('micBtn').click();
        break;
      case 'hear':
        $('hear').click();
        break;
      case 'mode-live':
      case 'mode-step':
      case 'mode-game':
        setMode(c.action.slice(5) as Mode);
        break;
      case 'whole':
        sectionSel.value = '';
        sectionSel.dispatchEvent(new Event('change'));
        break;
    }
  }
  const setVoice = (on: boolean) => {
    prefs.voice = on;
    savePrefs();
    $('voiceBtn').setAttribute('aria-pressed', String(on));
    if (on) {
      startVoice(onVoice, voiceMsg);
      voiceMsg('🗣 Dis : « joue » · « pause » · « stop » · « recommence » · « plus vite »', true, 5000);
    }
    else {
      stopVoice();
      const el = document.getElementById('voiceMsg');
      if (el) el.hidden = true;
    }
  };
  $('voiceBtn').addEventListener('click', () => setVoice(!prefs.voice));
  // Les commandes vocales ouvrent le micro : Windows baisse alors le son des autres applications
  // (« atténuation des communications »). Elles ne se relancent donc plus toutes seules : un clic sur 🗣 Voix.
  if (prefs.voice) {
    prefs.voice = false;
    savePrefs();
  }

  setSuggestedTempo(() => Number(bpmInput.value) || null);
  // Accordeur et métronome flottants : masqués dans le lecteur (ils cachaient la partition), accordeur dans la barre.
  document.body.classList.add('in-player');
  app.querySelector('#tunerBtn')?.addEventListener('click', () => (document.querySelector('.tuner-fab') as HTMLElement | null)?.click());
  cleanup = () => {
    document.body.classList.remove('in-player');
    rapVoice?.stop();
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    instru?.pause();
    if (instruUrl) URL.revokeObjectURL(instruUrl);
    stopVoice();
    setSuggestedTempo(null);
    gameRunning = false;
    stopMic();
    highway?.destroy();
    clearInterval(ambTimer);
    void chordMic?.stop();
    crowd.destroy();
    stage?.destroy();
    v.destroy();
    setPracticeActive(false);
    document.removeEventListener('keydown', keyHandler);
  };

  setMode(mode);
  playBtn.focus();
}

/** Explication claire d'un échec d'accès au micro. */
function noPitchHelp(info: { label: string; filtered: string[] }): string {
  const f = info.filtered.length ? ` Filtres actifs : <strong>${info.filtered.join(', ')}</strong>.` : '';
  return `🎻 Le micro <strong>${info.label || 'par défaut'}</strong> capte du son mais aucune note nette.${f} Un filtre « voix » efface sans doute l'instrument :
    <br>• Mac : Centre de contrôle › <strong>Mode micro › Standard</strong> (pas « Isolement de la voix »).
    <br>• Windows : Paramètres › Son › micro › désactive <strong>Effets audio / Effets de studio / Voice Focus</strong>.
    <br>• Casque Bluetooth / AirPods : utilise plutôt le micro de l'ordinateur.
    <br>• Coupe 🗣 Voix pour tester. Puis ⚙ › <strong>🎤 Test micro</strong>.`;
}

function micErrorText(err: unknown): string {
  const name = (err as DOMException)?.name ?? '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '🚫 <strong>Accès au micro bloqué.</strong> Clique sur l’icône 🔒 (ou 🎤 barrée) à gauche de l’adresse › Micro › <strong>Autoriser</strong>, puis recharge la page. Sur Mac : Réglages Système › Confidentialité et sécurité › Microphone › autorise ton navigateur. Sur Windows : Paramètres › Confidentialité › Microphone.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return '🔌 <strong>Aucun micro trouvé.</strong> Branche ou active un micro, vérifie qu’il est choisi comme entrée dans les réglages son de ton ordinateur, puis réessaie.';
    case 'NotReadableError':
    case 'AbortError':
      return '🔇 <strong>Le micro est occupé ou bloqué par le système.</strong> Ferme les autres applications qui l’utilisent (Zoom, Teams, Discord…), vérifie les autorisations du système, puis réessaie.';
    default:
      return `⚠️ Le micro n’a pas pu démarrer (${name || (err as Error)?.message || 'erreur inconnue'}). Essaie de recharger la page ou un autre navigateur (Chrome, Edge, Firefox).`;
  }
}

function pulse(el: HTMLElement) {
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function looksLikeAlphaTex(bytes: Uint8Array): boolean {
  return bytes.length > 0 && bytes[0] === 0x5c; // commence par « \ »
}
