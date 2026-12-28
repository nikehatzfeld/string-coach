import type { InstrumentId } from '../songs/instruments';
import type { ViewMode } from '../ui/score-view';

/** Préférences propres à chaque appareil. */
export interface Prefs {
  instrument: InstrumentId;
  /** Affichage par instrument : au violon, la partition avec doigtés est plus claire que la tablature en demi-tons. */
  views: Record<InstrumentId, ViewMode>;
  /** Guitare : tablature de la mélodie (notes) ou des accords (diagrammes + grattage). */
  guitarView: 'notes' | 'chords' | 'both';
  tolerance: number;
  speed: number;
  /** Tempo choisi par morceau (BPM). */
  bpmBySong: Record<string, number>;
  showNeck: boolean;
  /** Mode jeu : la mélodie est jouée pendant qu'on joue (à couper avec des haut-parleurs). */
  guide: boolean;
  /** Jeu : la musique s'arrête et attend la bonne note. */
  gameWait: boolean;
  /** Jeu à la guitare : la mélodie, les accords, ou à deux. */
  gamePart: 'notes' | 'chords' | 'duo';
  /** Jeu : public (acclamations, applaudissements) et scène animée. */
  crowd: boolean;
  /** Armure à la clé : sinon les ♯ / ♭ sont écrits devant chaque note. */
  keySignatures: boolean;
  /** Zoom de la partition. */
  zoom: number;
  /** Répétitions en pas à pas / jeu : 1, 3, 5 ou 0 (à l'infini). */
  repeat: number;
  /** Commandes vocales activées. */
  voice: boolean;
  /** Pas à pas : jouer automatiquement chaque nouvelle note. */
  autoHear: boolean;
  /** Pas à pas : tenir chaque note sa durée écrite (au tempo choisi). */
  stepHold: boolean;
  /** Pas à pas : chaque note doit être attaquée (détaché). */
  stepDetache: boolean;
  /** Mode jeu : piste à défilement ou partition. */
  gameView: 'highway' | 'score';
  /** Cercle des notes à côté du manche. */
  showCircle: boolean;
  /** Accompagnement play-along activé. */
  backing: boolean;
  /** Mode jeu : retard du micro à compenser (ms). */
  latencyMs: number;
  /** Micro choisi (deviceId), vide = micro par défaut. */
  micId: string;
  /** Justesse demandée pour la voix (cents) : plus large que pour un instrument. */
  voiceTolerance: number;
  /** Voix de synthèse choisie pour les raps (nom de la voix). */
  rapVoice: string;
  /** Banque de sons : « musescore » (qualité) ou « sonivox » (légère, compatible). */
  soundfont: 'musescore' | 'sonivox';
  /** Violon : version des morceaux (auto = selon le niveau du parcours). */
  violinVersion: 'auto' | 'orig' | 'pos1' | 'pos3';
  /** La de référence en Hz (440 standard ; calibrable sur l'accordage de l'instrument). */
  a4: number;
  /** Écoute : musique originale seule, notes seules, ou les deux. */
  listenMix: 'instru' | 'notes' | 'both';
  /** Jeu : fenêtre de timing (ms de retard acceptées ; l'avance et le « parfait » en découlent). */
  timingMs: number;
  /** Jeu : exigence du public (jauge de popularité). */
  crowdLevel: 'facile' | 'normal' | 'expert';
  /** Jeu : niveau micro minimal pour compter une note (0 = tout, 1 = seulement fort). */
  micGate: number;
  /** Jeu : volume de la musique (plus bas = le micro l'entend moins). */
  gameMusicVol: number;
  /** Guitare : accords faciles pour débutants (sans barré, 2-3 doigts, près du sillet). */
  easyChords: boolean;
  /** Remarques en direct pendant le jeu (justesse, tôt/tard…) ; sinon bilan à l'arrêt seulement. */
  liveHints: boolean;
  /** Violon : coups d'archet proposés (aucun, détaché ⊓ ∨, liaisons proposées). */
  bowing: 'none' | 'detache' | 'legato';
  /** Violon à frettes : manche dessiné avec des frettes (doigt entre deux frettes). */
  violinFrets: boolean;
  /** Violon : fond de la partition légèrement coloré selon la position (1re, 2e, 3e…). */
  positionColors: boolean;
  /** Manche miniature au survol (ou au toucher) d'une note. */
  hoverNeck: boolean;
  /** Migrations des réglages déjà enregistrés. */
  prefsRev: number;
}

const KEY = 'string-coach:prefs';
const DEFAULTS: Prefs = {
  instrument: 'violin',
  views: { violin: 'score', guitar: 'score-tab', recorder: 'score', voice: 'score' },
  guitarView: 'notes',
  tolerance: 35,
  speed: 1,
  bpmBySong: {},
  showNeck: true,
  guide: false,
  gameWait: false,
  gamePart: 'notes',
  crowd: true,
  keySignatures: false,
  zoom: 1.1,
  repeat: 1,
  voice: false,
  autoHear: false,
  stepHold: true,
  stepDetache: true,
  gameView: 'highway',
  showCircle: true,
  backing: true,
  latencyMs: 80,
  micId: '',
  a4: 440,
  voiceTolerance: 60,
  rapVoice: '',
  soundfont: 'musescore',
  violinVersion: 'auto',
  listenMix: 'instru',
  timingMs: 170,
  crowdLevel: 'normal',
  micGate: 0.3,
  gameMusicVol: 0.7,
  easyChords: true,
  liveHints: false,
  bowing: 'legato',
  violinFrets: true,
  positionColors: true,
  hoverNeck: true,
  prefsRev: 1,
};

function load(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // Micro « communications » de Windows : il déclenche l'atténuation des autres sons ; on revient au micro par défaut.
    if (saved.micId === 'communications') saved.micId = '';
    // Rév. 1 : le guide audio (mélodie jouée pendant le jeu) passe à « coupé » : le micro l'entendait et validait des notes.
    if (!saved.prefsRev) {
      saved.guide = false;
      saved.prefsRev = 1;
    }
    return { ...DEFAULTS, ...saved, views: { ...DEFAULTS.views, ...(saved.views ?? {}) } };
  } catch {
    return { ...DEFAULTS };
  }
}

export const prefs: Prefs = load();

export function savePrefs(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}
