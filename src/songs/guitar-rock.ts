import type { Song } from './alphatex';

/**
 * Rock & riffs pour la guitare : riffs ORIGINAUX écrits pour String Coach (libres d'utilisation) et
 * arrangements rock d'œuvres du domaine public (Grieg, Beethoven, Bach, airs traditionnels).
 * Chaque morceau a ses accords (« @E5 ») : il se joue en 🎵 Notes (le riff, en tablature) ou en
 * 🎸 Accords (diagrammes + grattage), avec un accompagnement rock (guitare saturée, basse, batterie).
 * Hauteurs réelles de la guitare (Mi grave = E2).
 */

const rep = (bars: string, n: number) => Array(n).fill(bars).join(' | ');

type Def = Omit<Song, 'style' | 'timeSignature' | 'instruments'> & { timeSignature?: [number, number]; style?: string };

const ROCK: Def[] = [
  // Cordes à vide : aucun doigt à gauche, on ne pense qu'au rythme.
  {
    id: 'vide-tambour',
    title: 'Tambour de rock (cordes à vide)',
    composer: 'Original · String Coach',
    style: 'Cordes à vide',
    level: 1,
    tempo: 88,
    key: 'eminor',
    notation: [
      rep('E2:4@E5 E2 E2 r:4 | E2:4 E2 E2 r:4 | A2:4@A5 A2 A2 r:4 | E2:4@E5 E2 E2:2', 2),
      rep('E2:8@E5 E2 E2:4 E2:8 E2 E2:4 | A2:8@A5 A2 A2:4 A2:8 A2 A2:4 | E2:4@E5 A2:4@A5 E2:4@E5 A2:4@A5 | E2:2@E5 r:2', 2),
      'E2:1@E5',
    ].join(' | '),
  },
  {
    id: 'vide-galop',
    title: 'Galop des cordes graves (cordes à vide)',
    composer: 'Original · String Coach',
    style: 'Cordes à vide',
    level: 1,
    tempo: 96,
    key: 'eminor',
    notation: [
      rep('E2:4@E5 E2 A2:4@A5 A2 | D3:4@D5 D3 A2:4@A5 A2 | E2:4@E5 E2 A2:4@A5 D3:4@D5 | E2:2@E5 E2:2', 2),
      rep('E2:8@E5 E2 E2 E2 A2:8@A5 A2 A2 A2 | D3:8@D5 D3 D3 D3 A2:8@A5 A2 A2 A2 | E2:8@E5 E2 A2:8@A5 A2 D3:8@D5 D3 A2:8@A5 A2 | E2:2@E5 r:2', 2),
      'E2:1@E5',
    ].join(' | '),
  },
  {
    id: 'vide-escalier',
    title: 'L’escalier des 6 cordes (cordes à vide)',
    composer: 'Original · String Coach',
    style: 'Cordes à vide',
    level: 1,
    tempo: 84,
    key: 'eminor',
    timeSignature: [3, 4],
    notation: [
      rep('E2:4@Em A2 D3 | G3:4 B3 E4 | E4:4 B3 G3 | D3:4 A2 E2', 2),
      rep('E2:4@Em G3 B3 | A2:4 G3 B3 | D3:4 G3 E4 | E2:2. ', 2),
      'E2:2.@Em',
    ].join(' | '),
  },
  {
    id: 'rock-premier-riff',
    title: 'Premier riff (rock en Mi)',
    composer: 'Riff original · String Coach',
    level: 1,
    tempo: 92,
    key: 'eminor',
    notation: [
      rep('E2:8@E5 E2 G2 A2 E2 E2 G2 A2 | E2:8 E2 G2 A2 B2:4 A2 | A2:8@A5 A2 C3 D3 A2 A2 C3 D3 | E2:8@E5 E2 G2 A2 E2:2', 2),
      'E2:1@E5',
    ].join(' | '),
  },
  {
    id: 'rock-power-101',
    title: 'Power chords 101',
    composer: 'Exercice original · String Coach',
    level: 1,
    tempo: 100,
    notation: [rep('E2:4@E5 E2 E2 E2 | G2:4@G5 G2 G2 G2 | A2:4@A5 A2 A2 A2 | C3:4@C5 C3 D3:4@D5 D3', 2), 'E2:1@E5'].join(' | '),
  },
  {
    id: 'rock-ode-joie',
    title: 'Ode à la joie (version rock)',
    composer: 'L. v. Beethoven · arr. rock',
    level: 1,
    tempo: 112,
    key: 'C',
    notation: [
      'E3:4@C E3 F3 G3 | G3:4@G F3 E3 D3 | C3:4@C C3 D3 E3 | E3:4.@G D3:8 D3:2',
      'E3:4@C E3 F3 G3 | G3:4@G F3 E3 D3 | C3:4@C C3 D3 E3 | D3:4.@G C3:8 C3:2@C',
      'D3:4@G D3 E3 C3@C | D3:4@G E3:8 F3 E3:4 C3@C | D3:4@G E3:8 F3 E3:4 D3@G | C3:4@C D3 G2:2@G',
      'E3:4@C E3 F3 G3 | G3:4@G F3 E3 D3 | C3:4@C C3 D3 E3 | D3:4.@G C3:8 C3:2@C',
    ].join(' | '),
  },
  {
    id: 'rock-boogie-la',
    title: 'Boogie rock en La (12 mesures)',
    composer: 'Grille traditionnelle · arr. String Coach',
    level: 2,
    tempo: 120,
    key: 'A',
    notation: (() => {
      const A = 'A2:8@A5 E3 A2 E3 A2 F#3 A2 F#3';
      const D = 'D3:8@D5 A3 D3 A3 D3 B3 D3 B3';
      const E = 'E2:8@E5 B2 E2 B2 E2 C#3 E2 C#3';
      return [A, A, A, A, D, D, A, A, E, D, A, E, 'A2:1@A5'].join(' | ');
    })(),
  },
  {
    id: 'rock-penta-mi',
    title: 'Blues-rock en Mi (pentatonique)',
    composer: 'Riff original · String Coach',
    level: 2,
    tempo: 96,
    key: 'eminor',
    notation: [
      rep('E3:8@E5 G3 A3 G3 E3 D3 E3:4 | G3:8 A3 B3 A3 G3 E3 G3:4 | A3:8@A5 B3 D4 B3 A3 G3 A3:4 | E3:8@E5 G3 E3 D3 E3:2', 1),
      'B2:8@B5 D3 E3 D3 B2 A2 B2:4 | A2:8@A5 B2 D3 B2 A2 G2 A2:4 | E3:8@E5 G3 A3 G3 E3 D3 E3:4 | E3:1@E5',
    ].join(' | '),
  },
  {
    id: 'rock-stade-re',
    title: 'Riff de stade (rock en Ré)',
    composer: 'Riff original · String Coach',
    level: 2,
    tempo: 116,
    key: 'D',
    notation: [rep('D3:4@D5 D3 F3:8 G3 r:4 | A3:4@A5 A3 C4:8 A3 r:4 | G3:4@G5 G3 F3:8 D3 r:4 | F3:8@F5 G3 F3 D3 D3:2', 2), 'D3:1@D5'].join(' | '),
  },
  {
    id: 'rock-punk-express',
    title: 'Punk express',
    composer: 'Riff original · String Coach',
    level: 2,
    tempo: 160,
    notation: [
      rep('E2:8@E5 E2 E2 E2 E2 E2 E2 E2 | A2:8@A5 A2 A2 A2 A2 A2 A2 A2 | D3:8@D5 D3 D3 D3 D3 D3 D3 D3 | A2:8@A5 A2 A2 A2 B2:8@B5 B2 B2 B2', 2),
      'E2:2@E5 r:2',
    ].join(' | '),
  },
  {
    id: 'rock-grunge-doux',
    title: 'Grunge doux en Mi mineur (arpèges)',
    composer: 'Original · String Coach',
    level: 2,
    tempo: 76,
    key: 'eminor',
    notation: [
      rep('E2:8@Em B2 E3 G3 B3 G3 E3 B2 | C3:8@C G3 C4 E4 G3 E4 C4 G3 | G2:8@G D3 G3 B3 D4 B3 G3 D3 | D3:8@D A3 D4 F#4 A3 F#4 D4 A3', 2),
      'E2:1@Em',
    ].join(' | '),
  },
  {
    id: 'rock-ballade-sol',
    title: 'Ballade rock en Sol (arpèges)',
    composer: 'Original · String Coach',
    level: 2,
    tempo: 70,
    key: 'G',
    notation: [
      rep('G2:8@G D3 G3 B3 D4 B3 G3 D3 | D3:8@D A3 D4 F#4 D4 A3 F#3 A3 | E2:8@Em B2 E3 G3 B3 G3 E3 B2 | C3:8@C G3 C4 E4 C4 G3 E3 G3', 2),
      'G2:1@G',
    ].join(' | '),
  },
  {
    id: 'rock-rising-sun',
    title: 'House of the Rising Sun (traditionnel, arpèges)',
    composer: 'Traditionnel · arr. String Coach',
    level: 2,
    tempo: 100,
    timeSignature: [6, 8],
    key: 'aminor',
    notation: (() => {
      const Am = 'A2:8@Am E3 A3 C4 A3 E3';
      const C = 'C3:8@C G3 C4 E4 C4 G3';
      const D = 'D3:8@D A3 D4 F#4 D4 A3';
      const F = 'F2:8@F C3 F3 A3 F3 C3';
      const E = 'E2:8@E B2 E3 G#3 E3 B2';
      return [Am, C, D, F, Am, C, E, E, Am, C, D, F, Am, E, Am, E, 'A2:2.@Am'].join(' | ');
    })(),
  },
  {
    id: 'rock-roi-montagne',
    title: 'Dans l’antre du roi de la montagne (version rock)',
    composer: 'E. Grieg · arr. rock',
    level: 2,
    tempo: 120,
    key: 'eminor',
    notation: [
      rep('E3:8@Em F#3 G3 A3 B3 G3 B3:4 | A#3:8@F# F#3 A#3:4 A3:8@F F3 A3:4 | E3:8@Em F#3 G3 A3 B3 G3 B3 E4 | D4:8@D B3 G3 B3 D4:2', 2),
      'E3:1@Em',
    ].join(' | '),
  },
  {
    id: 'rock-galop-mi',
    title: 'Galop hard rock en Mi',
    composer: 'Riff original · String Coach',
    level: 3,
    tempo: 108,
    key: 'eminor',
    notation: (() => {
      const g = (n: string, c?: string) => `${n}:8${c ? `@${c}` : ''} ${n}:16 ${n}`;
      const E = `${g('E2', 'E5')} ${g('E2')} ${g('E2')} ${g('E2')}`;
      const GA = `${g('G2', 'G5')} ${g('G2')} ${g('A2', 'A5')} ${g('A2')}`;
      const DCB = `${g('D3', 'D5')} ${g('C3', 'C5')} ${g('B2', 'B5')} B2:4`;
      return [rep(`${E} | ${GA} | ${E} | ${DCB}`, 2), 'E2:1@E5'].join(' | ');
    })(),
  },
  {
    id: 'rock-surf-mi',
    title: 'Surf rock en Mi',
    composer: 'Riff original · String Coach',
    level: 3,
    tempo: 150,
    key: 'eminor',
    notation: [
      rep('E3:8@Em E3 F#3 G3 A3 G3 F#3 E3 | B2:8@B7 B2 C#3 D#3 E3 D#3 C#3 B2 | E3:8@Em G3 B3 E4 D4 B3 G3 E3 | A2:8@Am C3 E3 A3 B2:4@B7 D#3', 2),
      'E3:1@Em',
    ].join(' | '),
  },
  {
    id: 'rock-funk-mi',
    title: 'Funk rock en Mi',
    composer: 'Riff original · String Coach',
    level: 3,
    tempo: 100,
    notation: (() => {
      const E1 = 'E3:16@E7 r E3 r G3:8 E3:16 E3 r:16 A3:8 G3:16 E3:8 D3';
      const E2 = 'E3:16 r E3 r G3:8 B3:16 A3 r:16 G3:8 E3:16 D3:4';
      const A1 = 'A3:16@A7 r A3 r C4:8 A3:16 A3 r:16 D4:8 C4:16 A3:8 G3';
      return [rep(`${E1} | ${E2} | ${A1} | ${E2.replace('E3:16', 'E3:16@E7')}`, 2), 'E3:1@E7'].join(' | ');
    })(),
  },
  {
    id: 'rock-toccata',
    title: 'Toccata en ré mineur (version metal)',
    composer: 'J. S. Bach · arr. metal',
    level: 3,
    tempo: 100,
    key: 'dminor',
    notation: [
      rep('A3:16@Dm G3 A3:2 r:8 r:4 | G3:16 F3 E3 D3 C#3:4@A D3:2@Dm | A3:8@Dm A3 F3 A3 E3:8@A E3 C#3 E3 | D3:8@Dm F3 A3 D4 D4:2', 2),
      'D3:1@Dm',
    ].join(' | '),
  },
];

export const GUITAR_ROCK: Song[] = ROCK.map((d) => ({ timeSignature: [4, 4], style: 'Rock & riffs', ...d, instruments: ['guitar'] }) as Song);
