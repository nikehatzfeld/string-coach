import { reloadOnce } from '../state/reload';
import * as alphaTab from '@coderline/alphatab';
import { prefs } from '../state/prefs';

export type ViewMode = 'score-tab' | 'score' | 'tab';

const PROFILE: Record<ViewMode, alphaTab.StaveProfile> = {
  'score-tab': alphaTab.StaveProfile.ScoreTab,
  score: alphaTab.StaveProfile.Score,
  tab: alphaTab.StaveProfile.Tab,
};

/** Enveloppe autour d'alphaTab : rendu partition + tablature et lecture synchronisée. */
export class ScoreView {
  readonly api: alphaTab.AlphaTabApi;
  private beats: alphaTab.model.Beat[] = [];

  constructor(private readonly container: HTMLElement, scrollElement: HTMLElement) {
    this.api = new alphaTab.AlphaTabApi(container, {
      core: { logLevel: 'warning', fontDirectory: `${import.meta.env.BASE_URL}font/` },
      display: { staveProfile: alphaTab.StaveProfile.ScoreTab, scale: 1.1 },
      player: {
        playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
        soundFont: `${import.meta.env.BASE_URL}soundfont/${prefs.soundfont === 'sonivox' ? 'sonivox.sf2' : 'string-coach.sf3'}`,
        enableCursor: true,
        enableAnimatedBeatCursor: true,
        enableElementHighlighting: true,
        enableUserInteraction: true,
        scrollElement,
        scrollOffsetY: -40,
      },
    });
    // Place maximale à la musique : titre, auteurs, accordage, nom des pistes et diagrammes d'accords (affichés en grand au-dessus) sont ailleurs.
    const E = alphaTab.NotationElement;
    for (const el of [E.ScoreTitle, E.ScoreSubTitle, E.ScoreArtist, E.ScoreAlbum, E.ScoreWords, E.ScoreMusic, E.ScoreWordsAndMusic, E.ScoreCopyright, E.GuitarTuning, E.ChordDiagrams, E.TrackNames, E.EffectDynamics, E.EffectTempo])
      this.api.settings.notation.elements.set(el, false);
    this.api.updateSettings();
    // Vraies guitares enregistrées (nylon, acier, électrique, saturée, basse) par-dessus la banque générale :
    // la dernière banque chargée l'emporte pour les mêmes presets.
    let guitars = false;
    this.api.soundFontLoaded.on(() => {
      if (guitars) return;
      guitars = true;
      fetch(`${import.meta.env.BASE_URL}soundfont/guitars.sf3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((buf) => this.api.loadSoundFont(new Uint8Array(buf), true))
        .catch(() => {});
    });
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as unknown as { __at: unknown }).__at = this.api;
    this.api.renderFinished.on(() => {
      this.rendered = true;
      clearTimeout(this.renderTimer);
    });
    this.api.error.on(() => reloadOnce());
    this.api.scoreLoaded.on((score) => {
      this.beats = [];
      const staff = score.tracks[0]?.staves[0];
      if (!staff) return;
      for (const bar of staff.bars) for (const beat of bar.voices[0].beats) this.beats.push(beat);
    });
  }

  /** Charge un morceau alphaTex ; seules les pistes indiquées sont affichées (toutes sont jouées). */
  loadTex(tex: string, tracks: number[] | 'all' = 'all'): void {
    this.watchRender();
    this.api.tex(tex, tracks);
  }

  /**
   * Partition blanche après une mise à jour du site : le worker de rendu (ancien nom de fichier) n'existe plus.
   * Si rien n'est dessiné au bout de 10 s, on recharge la page une fois.
   */
  private renderTimer: number | undefined;
  private watchRender(): void {
    clearTimeout(this.renderTimer);
    this.renderTimer = window.setTimeout(() => {
      if (!this.rendered && document.visibilityState === 'visible' && this.container.isConnected && this.container.offsetParent !== null && this.container.getBoundingClientRect().width > 0) reloadOnce();
    }, 10000);
    this.rendered = false;
  }
  private rendered = false;

  loadFile(data: ArrayBuffer): boolean {
    return this.api.load(new Uint8Array(data));
  }

  /** Beats de la première voix de la piste affichée, dans l'ordre. */
  get trackBeats(): alphaTab.model.Beat[] {
    return this.beats;
  }

  selectTrack(index: number): void {
    const score = this.api.score;
    if (!score || !score.tracks[index]) return;
    const track = score.tracks[index];
    this.beats = [];
    for (const bar of track.staves[0].bars) for (const beat of bar.voices[0].beats) this.beats.push(beat);
    this.api.renderTracks([track]);
  }

  setViewMode(mode: ViewMode): void {
    this.api.settings.display.staveProfile = PROFILE[mode];
    this.api.updateSettings();
    this.api.render();
  }

  /** Accords : mesures aérées (2 par ligne, 1 sur téléphone) pour que la tablature reste lisible. */
  setSpacing(airy: boolean): void {
    const d = this.api.settings.display;
    d.barsPerRow = airy ? (window.innerWidth < 700 ? 1 : 2) : -1;
    d.stretchForce = airy ? 1.5 : 1;
    this.api.updateSettings();
  }

  setZoom(scale: number): void {
    this.api.settings.display.scale = scale;
    this.api.updateSettings();
    this.api.render();
  }

  /** Place le curseur sur un beat (mode pas à pas). */
  focusBeat(beat: alphaTab.model.Beat): void {
    this.api.tickPosition = beat.absolutePlaybackStart;
    this.api.highlightPlaybackRange(beat, beat);
    this.api.scrollToCursor();
  }

  destroy(): void {
    this.api.destroy();
  }
}
