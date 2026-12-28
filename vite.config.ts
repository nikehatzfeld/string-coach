import { defineConfig } from 'vite';
import { alphaTab } from '@coderline/alphatab-vite';
import type { Plugin } from 'vite';

/**
 * Altérations toujours visibles : une note marquée « altération forcée » (alphaTex `acc #`, `acc b`, `acc n`)
 * affiche toujours son dièse, bémol ou bécarre, même si la mesure ou l'armure le rendait implicite
 * (pour débuter : chaque Fa♯ a son ♯, chaque Fa redevenu naturel a son ♮).
 */
function forcedAccidentals(): Plugin {
  const SIG = 'static computeAccidentalForSpelling(keySignature, accidentalMode, spelling, quarterBend, currentAccidentalOffset = null) {';
  return {
    name: 'string-coach-forced-accidentals',
    enforce: 'pre',
    transform(code, id) {
      if (!/alphaTab\.core(\.min)?\.mjs/.test(id) || !code.includes(SIG)) return null;
      // Coups d'archet (⊓ / ∨) : alphaTab ne les dessine sur la portée que si la tablature est absente ;
      // on les veut sur la portée du violon même quand la tablature existe (masquée).
      const PICK = `effect: pickStrokeEffectInfo,\n\t\t\t\tmode: 0,\n\t\t\t\tshouldCreate: (staff) => !staff.showTablature`;
      return code
        .replace(SIG, `${SIG}\n\t\tif (!quarterBend && accidentalMode >= 2 && accidentalMode !== 4 && accidentalMode !== 6) return ModelUtils.accidentalOffsetToType(spelling.accidentalOffset);`)
        // 4e doigt en extension : le violon n'utilise jamais le pouce ; « lf 1 » (pouce) est dessiné « 4+ ».
        .replace('const info = new FingeringInfo(steps, [symbol]);', 'const info = new FingeringInfo(steps, symbol === 60696 ? [60692, 58931] : [symbol]);')
        .replace(PICK, `effect: pickStrokeEffectInfo,\n\t\t\t\tmode: 0,\n\t\t\t\tshouldCreate: () => true`);
    },
  };
}

export default defineConfig({
  // GitHub Pages sert l'app sous /string-coach/ ; en local et sur Vercel, à la racine.
  base: process.env.BASE_PATH ?? '/',
  plugins: [forcedAccidentals(), alphaTab()],
  server: { host: true },
  // Worker de calcul en module ES : il charge TF.js et transformers.js à la demande.
  worker: { format: 'es', plugins: () => [forcedAccidentals()] },
});
