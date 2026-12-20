import type { Judgment } from './scoring';

/**
 * Ambiance du mode jeu : une « ferveur » (0 → 1) qui monte quand on joue juste,
 * tient d'autant plus longtemps que la série est longue, et retombe quand on rate.
 * Elle pilote le public (son de foule synthétisé) et la scène dessinée sur les côtés.
 */
export class Hype {
  value = 0;
  private streak = 0;

  hit(j: Judgment): void {
    if (j === 'miss') {
      this.streak = 0;
      this.value = Math.max(0, this.value - 0.14);
      return;
    }
    this.streak++;
    const gain = j === 'perfect' ? 0.075 : 0.045;
    // Les premières notes réveillent la salle, une longue série la fait exploser.
    this.value = Math.min(1, this.value + gain * (1 + Math.min(1, this.streak / 20)));
  }

  /** Retombée naturelle : plus la série est longue, plus la ferveur tient. */
  tick(dtSec: number): void {
    const hold = Math.min(0.85, this.streak / 35);
    this.value = Math.max(0, this.value - 0.035 * (1 - hold) * dtSec);
  }

  get combo(): number {
    return this.streak;
  }

  reset(): void {
    this.value = 0;
    this.streak = 0;
  }
}

/** Son de public synthétisé : brouhaha, applaudissements et acclamations, selon la ferveur. */
export class CrowdSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private murmur: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private level = 0;
  private lastCheer = 0;
  enabled = true;

  /** À appeler pendant un clic (les navigateurs exigent un geste pour démarrer le son). */
  start(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      // Bruit rose (plus doux que le blanc), 3 s en boucle.
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029591;
        b1 = 0.985 * b1 + w * 0.032534;
        b2 = 0.95 * b2 + w * 0.048056;
        d[i] = (b0 + b1 + b2 + w * 0.05) * 2.2;
      }
      this.noise = buf;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(ctx.destination);
      // Brouhaha : bruit filtré dans la zone des voix, lentement modulé.
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 650;
      bp.Q.value = 0.6;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.35;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain).connect(bp.frequency);
      this.murmur = ctx.createGain();
      this.murmur.gain.value = 0;
      src.connect(bp).connect(this.murmur).connect(this.master);
      src.start();
      lfo.start();
    }
    void this.ctx.resume();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  /** Ferveur courante (0 → 1). */
  set(level: number): void {
    this.level = level;
    if (!this.ctx || !this.murmur) return;
    const target = this.enabled && level > 0.12 ? 0.02 + (level - 0.12) * 0.16 : 0;
    this.murmur.gain.setTargetAtTime(target, this.ctx.currentTime, 0.6);
  }

  /** Grosse acclamation (série de 10, fin de morceau réussie). */
  cheer(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise || !this.enabled) return;
    const now = ctx.currentTime;
    if (now - this.lastCheer < 2.5) return;
    this.lastCheer = now;
    // « Ouaaais » : bruit passé dans deux formants qui glissent vers le haut.
    for (const [f0, f1, q] of [
      [500, 750, 4],
      [1100, 1500, 5],
    ] as const) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, now);
      bp.frequency.linearRampToValueAtTime(f1, now + 0.8);
      bp.frequency.linearRampToValueAtTime(f1 * 0.92, now + 2.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.35 * strength, now + 0.35);
      g.gain.setTargetAtTime(0, now + 1.2, 0.5);
      src.connect(bp).connect(g).connect(this.master);
      src.start(now, Math.random() * 2);
      src.stop(now + 3.5);
    }
    // Applaudissements nourris pendant l'acclamation.
    for (let i = 0; i < 70 * strength; i++) this.clap(now + Math.random() * 2.4, 0.6 + Math.random() * 0.5);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    // Applaudissements : densité selon la ferveur (rien en dessous d'un seuil).
    const rate = Math.max(0, this.level - 0.3) * 45; // claps par seconde
    const n = rate * 0.05;
    let count = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    while (count-- > 0) this.clap(ctx.currentTime + Math.random() * 0.05, 0.35 + Math.random() * 0.4);
  }

  /** Un clap : salve de bruit très courte, filtrée et placée aléatoirement gauche / droite. */
  private clap(at: number, vol: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 1600;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    const dur = 0.03 + Math.random() * 0.05;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol * 0.5, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;
    src.connect(bp).connect(g);
    (pan ? g.connect(pan) : g).connect(this.master);
    src.start(at, Math.random() * 2.8);
    src.stop(at + dur + 0.02);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
    this.set(0);
  }

  destroy(): void {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}

interface Fan {
  x: number;
  size: number;
  hue: number;
  phase: number;
  side: -1 | 1;
  /** Seuil de ferveur à partir duquel il apparaît. */
  at: number;
}

/**
 * Scène dessinée derrière la piste : projecteurs qui s'allument et public qui arrive
 * sur les côtés à mesure que la ferveur monte, et qui s'en va quand elle retombe.
 */
export class Stage {
  private readonly g: CanvasRenderingContext2D;
  private raf = 0;
  private shown = 0;
  private fans: Fan[] = [];
  private last = performance.now();
  /** Ferveur cible (0 → 1). */
  level = 0;
  /** Largeur de la piste au bas de l'écran, pour placer le public de part et d'autre. */
  roadWidth = 0.5;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    for (let i = 0; i < 60; i++) {
      this.fans.push({
        x: Math.random(),
        size: 0.7 + Math.random() * 0.6,
        hue: Math.floor(Math.random() * 360),
        phase: Math.random() * Math.PI * 2,
        side: i % 2 ? 1 : -1,
        at: Math.random() * 0.9,
      });
    }
    this.fans.sort((a, b) => a.size - b.size);
    const loop = () => {
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
  }

  private draw(): void {
    const { canvas, g } = this;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    // Transition douce vers la ferveur cible.
    this.shown += (this.level - this.shown) * Math.min(1, dt * 1.5);
    const L = this.shown;
    const t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // Lueur de scène au fond.
    const glow = g.createRadialGradient(w / 2, h, 0, w / 2, h, Math.max(w, h) * 0.8);
    glow.addColorStop(0, `rgba(255,181,71,${0.05 + L * 0.25})`);
    glow.addColorStop(1, 'rgba(255,181,71,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    // Projecteurs : cônes depuis le haut, qui balaient doucement et s'intensifient.
    const spots = [
      { x: 0.08, hue: 40, sp: 0.5 },
      { x: 0.92, hue: 200, sp: 0.6 },
      { x: 0.28, hue: 320, sp: 0.8 },
      { x: 0.72, hue: 160, sp: 0.7 },
    ];
    g.globalCompositeOperation = 'lighter';
    spots.forEach((s, i) => {
      const on = Math.max(0, Math.min(1, (L - i * 0.18) / 0.3));
      if (on <= 0.01) return;
      const sx = s.x * w;
      const ang = Math.sin(t * s.sp + i) * 0.35 + (s.x < 0.5 ? 0.35 : -0.35);
      const len = h * 1.15;
      const ex = sx + Math.sin(ang) * len;
      const ey = Math.cos(ang) * len;
      const half = len * 0.16;
      const grad = g.createLinearGradient(sx, 0, ex, ey);
      grad.addColorStop(0, `hsla(${s.hue},90%,65%,${0.24 * on})`);
      grad.addColorStop(1, `hsla(${s.hue},90%,65%,0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(sx - 4, -4);
      g.lineTo(ex - Math.cos(ang) * half, ey + Math.sin(ang) * half);
      g.lineTo(ex + Math.cos(ang) * half, ey - Math.sin(ang) * half);
      g.lineTo(sx + 4, -4);
      g.closePath();
      g.fill();
    });
    g.globalCompositeOperation = 'source-over';

    // Public : silhouettes de part et d'autre de la piste, qui arrivent avec la ferveur.
    const side = Math.max(40, (w * (1 - this.roadWidth)) / 2);
    const base = h;
    for (const f of this.fans) {
      const vis = Math.max(0, Math.min(1, (L - f.at) / 0.12));
      if (vis <= 0.01) continue;
      const s = Math.min(1.6, (h / 520) * f.size) * Math.min(58, side / 5);
      const x = f.side < 0 ? 8 + f.x * (side - 16) : w - 8 - f.x * (side - 16);
      // Sautille et lève les bras quand la salle est chaude.
      const jump = L > 0.55 ? Math.max(0, Math.sin(t * 6 + f.phase)) * s * 0.35 * (L - 0.5) * 2 : Math.sin(t * 1.5 + f.phase) * s * 0.04;
      const y = base - s * 0.6 - jump - (1.3 - f.size) * s * 2.2;
      const a = vis * (0.35 + f.size * 0.4);
      g.fillStyle = `hsla(${f.hue},25%,${18 + L * 22}%,${a})`;
      // Corps
      g.beginPath();
      g.ellipse(x, y + s * 0.9, s * 0.55, s * 0.8, 0, Math.PI, 0);
      g.fill();
      // Tête
      g.beginPath();
      g.arc(x, y - s * 0.05, s * 0.32, 0, Math.PI * 2);
      g.fill();
      // Bras levés
      if (L > 0.4) {
        const up = Math.min(1, (L - 0.4) / 0.3) * (0.6 + 0.4 * Math.sin(t * 5 + f.phase));
        g.strokeStyle = g.fillStyle;
        g.lineWidth = Math.max(2, s * 0.16);
        g.lineCap = 'round';
        for (const dir of [-1, 1]) {
          g.beginPath();
          g.moveTo(x + dir * s * 0.42, y + s * 0.45);
          g.lineTo(x + dir * s * (0.55 + 0.2 * up), y + s * 0.45 - s * (0.4 + 0.75 * up));
          g.stroke();
        }
      }
      // Lumières de téléphones quand la salle est en feu.
      if (L > 0.75 && f.phase > 3.5) {
        const blink = 0.5 + 0.5 * Math.sin(t * 2 + f.phase * 3);
        g.fillStyle = `rgba(255,240,200,${(L - 0.75) * 4 * blink * vis})`;
        g.beginPath();
        g.arc(x + s * 0.7, y - s * 0.75, Math.max(1.5, s * 0.08), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}
