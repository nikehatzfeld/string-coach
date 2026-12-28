import type { NoteLog } from './metrics';

/**
 * Bilan court affiché à chaque arrêt (Stop) : au plus 3 lignes, seulement ce qui est sûr.
 * Le micro se trompe parfois et on ne suit pas toujours la partition : on ne conclut que sur assez de notes,
 * avec une tendance nette (même sens sur la plupart des notes), sinon on se tait ou on félicite.
 */
export function stopSummary(log: NoteLog[], opts: { instrument?: string; maxCombo?: number } = {}): string[] {
  const n = log.length;
  if (n < 8) return [];
  const hits = log.filter((e) => !e.miss);
  const rate = hits.length / n;
  if (rate < 0.35) return ['🎧 Peu de notes reconnues : normal si tu jouais autre chose que la partition. Sinon, rapproche-toi du micro.'];
  const good: string[] = [];
  const work: string[] = [];
  if (rate >= 0.9) good.push(`👏 Très propre : ${hits.length}/${n} notes justes.`);
  else if (rate >= 0.7) good.push(`👍 Bien : ${hits.length}/${n} notes justes.`);

  const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  // Justesse : tendance nette seulement.
  const cents = hits.map((e) => e.cents).filter((c): c is number => c !== null && c !== undefined);
  if (cents.length >= 10) {
    const m = med(cents);
    const same = cents.filter((c) => Math.sign(c) === Math.sign(m) && Math.abs(c) > 8).length / cents.length;
    if (Math.abs(m) >= 12 && same >= 0.7) {
      const hi = m > 0;
      work.push(
        opts.instrument === 'violin'
          ? `🎯 Souvent un peu trop ${hi ? 'haut' : 'bas'} (≈ ${hi ? '+' : ''}${Math.round(m)} cents) : vérifie l'accord, puis pose les doigts un poil plus ${hi ? 'vers la volute' : 'vers le chevalet'}.`
          : `🎯 Souvent un peu trop ${hi ? 'haut' : 'bas'} (≈ ${hi ? '+' : ''}${Math.round(m)} cents) : vérifie l'accordage.`,
      );
    } else if (cents.length >= 15 && Math.abs(m) <= 6) good.push('🎯 Justesse solide.');
  }
  // Rythme (jeu) : tendance nette seulement.
  const deltas = hits.map((e) => e.deltaMs).filter((d): d is number => typeof d === 'number');
  if (deltas.length >= 10) {
    const m = med(deltas);
    const same = deltas.filter((d) => Math.sign(d) === Math.sign(m) && Math.abs(d) > 40).length / deltas.length;
    if (Math.abs(m) >= 60 && same >= 0.7) work.push(m < 0 ? `⏱ Souvent en avance (≈ ${-Math.round(m)} ms) : laisse venir la note.` : `⏱ Souvent en retard (≈ ${Math.round(m)} ms) : anticipe, ou monte la latence dans ⚙.`);
    else if (Math.abs(m) <= 30 && deltas.length >= 15) good.push('⏱ Bien en rythme.');
  }
  // Passage difficile : seulement si le reste est bien joué (sinon on ne suivait sans doute pas la partition).
  if (rate >= 0.5) {
    const missBy = new Map<number, number>();
    const allBy = new Map<number, number>();
    for (const e of log) {
      if (!e.bar) continue;
      allBy.set(e.bar, (allBy.get(e.bar) ?? 0) + 1);
      if (e.miss) missBy.set(e.bar, (missBy.get(e.bar) ?? 0) + 1);
    }
    let best: { a: number; miss: number } | null = null;
    for (const b of allBy.keys()) {
      const miss = (missBy.get(b) ?? 0) + (missBy.get(b + 1) ?? 0);
      const all = (allBy.get(b) ?? 0) + (allBy.get(b + 1) ?? 0);
      if (miss >= 3 && miss / all >= 0.6 && (!best || miss > best.miss)) best = { a: b, miss };
    }
    if (best) work.push(`🔁 À retravailler : mesures ${best.a}-${best.a + 1}.`);
    // Pas à pas : notes longues à trouver.
    const finds = log.filter((e) => e.findMs && e.bar) as (NoteLog & { findMs: number; bar: number })[];
    if (!best && finds.length >= 8) {
      const slow = finds.filter((e) => e.findMs > 5000);
      if (slow.length >= 2) {
        const bars = [...new Set(slow.map((e) => e.bar))].sort((a, b) => a - b).slice(0, 3);
        work.push(`🔁 Notes longues à trouver : mesure${bars.length > 1 ? 's' : ''} ${bars.join(', ')}.`);
      }
    }
  }
  if ((opts.maxCombo ?? 0) >= 20) good.push(`🔥 ${opts.maxCombo} notes d'affilée sans faute.`);
  const out = [...good.slice(0, 1), ...work.slice(0, 2)];
  for (const g of good.slice(1)) if (out.length < 3) out.push(g);
  return out.slice(0, 3);
}
