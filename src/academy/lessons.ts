/**
 * Leçons du parcours violon : la théorie utile en petites fiches pratiques (tenue, archet, main gauche,
 * doigtés, entretien, culture). Chaque leçon = étapes concrètes, auto-vérification, erreurs fréquentes,
 * mini-quiz, puis exercices du parcours et morceaux pour mettre en pratique.
 */
export type LessonModule = 'hold' | 'bow' | 'left' | 'fingering' | 'care' | 'culture';

export const LESSON_MODULES: { id: LessonModule; icon: string; label: string; what: string }[] = [
  { id: 'hold', icon: '🧍', label: 'Tenue du violon', what: 'Posture, appui, liberté' },
  { id: 'bow', icon: '🏹', label: 'L’archet', what: 'Tenue, son, coups d’archet' },
  { id: 'left', icon: '✋', label: 'Main gauche', what: 'Forme, justesse, positions, vibrato' },
  { id: 'fingering', icon: '🔢', label: 'Doigtés & lecture', what: 'Chiffres, signes, choisir un doigté' },
  { id: 'care', icon: '🧰', label: 'Entretien', what: 'Accorder, colophane, cordes' },
  { id: 'culture', icon: '📜', label: 'Culture du violon', what: 'Histoire, luthiers, grands violonistes' },
];

export interface QuizQ {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Lesson {
  id: string;
  module: LessonModule;
  title: string;
  minutes: number;
  /** Palier du parcours à partir duquel la leçon est conseillée. */
  stage: number;
  intro: string;
  steps: string[];
  /** Auto-vérification (à cocher devant un miroir ou en se filmant). */
  checks?: string[];
  mistakes?: string[];
  /** Encadré « Le saviez-vous ? ». */
  fact?: string;
  quiz?: QuizQ[];
  /** Exercices du parcours (titres exacts). */
  exercises?: string[];
  /** Morceaux de la bibliothèque (ids). */
  pieces?: string[];
}

export const LESSONS: Lesson[] = [
  // ───────────── Tenue du violon ─────────────
  {
    id: 'posture',
    module: 'hold',
    title: 'Se tenir et poser le violon',
    minutes: 5,
    stage: 1,
    intro: 'Une bonne tenue, c’est un violon qui tient presque tout seul : la main gauche doit être libre de bouger.',
    steps: [
      'Debout, pieds écartés à la largeur des hanches, le poids un peu plus sur le pied gauche. Genoux souples.',
      'Pose le violon sur la clavicule gauche, le bouton (bas de l’instrument) près du cou, pas au milieu de la poitrine.',
      'Tourne la tête vers la volute et laisse le poids de la mâchoire reposer sur la mentonnière : on pose, on ne serre pas.',
      'Le violon pointe vers l’avant-gauche (≈ 45°), à peu près horizontal, la volute au niveau du nez.',
      'Épaules basses. Le coussin (épaulière) comble l’espace : on ne lève pas l’épaule pour tenir.',
    ],
    checks: ['Je peux lâcher la main gauche 5 secondes sans que le violon tombe', 'Mes épaules sont à la même hauteur', 'Je respire librement, mâchoire non crispée', 'Assis : bord de chaise, dos droit, pieds à plat'],
    mistakes: ['Serrer avec la mâchoire ou lever l’épaule → réglage du coussin ou de la mentonnière à revoir', 'Violon qui pique vers le sol → l’archet glisse vers la touche', 'Tête penchée vers l’avant → nuque crispée en fin de séance'],
    fact: 'Il n’existe pas de tenue universelle : longueur du cou et carrure changent tout. Un luthier peut adapter la hauteur de la mentonnière et du coussin.',
    quiz: [
      { q: 'Qui « tient » le violon ?', options: ['La main gauche', 'Le poids de la tête sur la clavicule', 'L’épaule levée'], answer: 1, why: 'La main gauche doit rester libre pour bouger, démancher et vibrer.' },
      { q: 'Où pointe la volute ?', options: ['Droit devant le nez', 'Vers l’avant-gauche, à peu près horizontale', 'Vers le sol'], answer: 1, why: 'Un violon horizontal aide l’archet à rester sur son point de contact.' },
    ],
    exercises: ['Cordes à vide : La en noires'],
  },
  {
    id: 'relax',
    module: 'hold',
    title: 'Jouer sans tension : routine de 2 minutes',
    minutes: 3,
    stage: 1,
    intro: 'La crispation est l’ennemi n° 1 du son et de la justesse. Cette routine se fait avant chaque séance.',
    steps: [
      'Roule les épaules en arrière 5 fois, laisse tomber les bras.',
      'Secoue doucement les mains, poignets souples, 10 secondes.',
      'Inspire en 4 temps, expire en 6 temps, 3 fois.',
      'Violon en place : vérifie la mâchoire (dents non serrées) et le pouce gauche (il ne presse pas le manche).',
      'Toutes les 10 minutes de jeu : pause de 30 secondes, bras le long du corps.',
    ],
    checks: ['Pouce gauche : je peux le faire glisser le long du manche à tout moment', 'Pas de douleur aux épaules ni au cou après 20 minutes'],
    mistakes: ['Jouer longtemps sans pause en cas de douleur : une douleur est un signal, pas une étape'],
    fact: 'Beaucoup de violonistes pros pratiquent la méthode Alexander ou le yoga pour prévenir les tendinites.',
    quiz: [{ q: 'Le pouce gauche…', options: ['serre le manche pour stabiliser', 'reste souple, en contact léger', 'se cache sous le manche'], answer: 1, why: 'Un pouce qui serre bloque les démanchés et le vibrato.' }],
  },
  // ───────────── Archet ─────────────
  {
    id: 'bow-hold',
    module: 'bow',
    title: 'Tenir l’archet (prise franco-belge)',
    minutes: 6,
    stage: 1,
    intro: 'La main droite façonne le son. Elle doit être ronde, souple et stable, comme si tu tenais un petit oiseau.',
    steps: [
      'Pouce plié (articulation en « bosse »), son bout posé contre la baguette, juste devant la hausse.',
      'Majeur et annulaire tombent en face du pouce, enveloppant la baguette par-dessus.',
      'L’index se pose sur la baguette au niveau de sa 2e phalange : c’est lui qui donne le poids.',
      'L’auriculaire se pose, arrondi, sur le dessus de la baguette : il équilibre l’archet au talon.',
      'Exercice : tiens un crayon de la même façon, puis fais « l’essuie-glace » avec l’archet vertical, doigts souples.',
    ],
    checks: ['Pouce plié (jamais tendu)', 'Auriculaire arrondi, pas raide ni à plat', 'Le poignet est souple, la main ne serre pas', 'Je peux faire « l’araignée » : les doigts montent et descendent le long de la baguette'],
    mistakes: ['Pouce tendu et bloqué → son dur, tremblements', 'Auriculaire écrasé → aucune maîtrise au talon', 'Main qui serre → archet qui saute en arrivant à la pointe'],
    fact: 'Il existe d’autres prises (russe, allemande). Celle-ci, dite franco-belge, est la plus répandue aujourd’hui.',
    quiz: [
      { q: 'Quel doigt équilibre l’archet au talon ?', options: ['L’index', 'L’auriculaire', 'Le majeur'], answer: 1, why: 'Arrondi sur la baguette, il fait contrepoids quand l’archet est lourd près de la main.' },
      { q: 'Le pouce de l’archet est…', options: ['plié', 'tendu', 'sous la hausse'], answer: 0, why: 'Plié, il agit comme un ressort : c’est la clé d’un son souple.' },
    ],
    exercises: ['Archets entiers sur La', 'Cordes à vide : Ré en blanches'],
  },
  {
    id: 'sound',
    module: 'bow',
    title: 'Faire un beau son : les 3 réglages',
    minutes: 6,
    stage: 1,
    intro: 'Le son dépend de trois choses seulement : la vitesse de l’archet, le poids (le bras) et le point de contact (où l’archet touche la corde).',
    steps: [
      'Tire l’archet parallèle au chevalet : vérifie dans un miroir de face.',
      'Point de contact : à mi-chemin entre chevalet et touche pour un son normal ; plus près du chevalet pour plus de puissance.',
      'Plus de poids → archet plus lent ou plus près du chevalet. Plus de vitesse → moins de poids ou plus près de la touche.',
      'Un archet entier = 4 temps à 60 : divise l’archet en 4 parts égales et vise-les.',
      'Écoute : son « grinçant » = trop de poids pour la vitesse ; son « soufflé » = pas assez de poids ou trop près de la touche.',
    ],
    checks: ['L’archet reste au même point de contact du talon à la pointe', 'Le son est égal du début à la fin de la note'],
    mistakes: ['L’archet glisse vers la touche en allant vers la pointe : le bras ne s’ouvre pas assez (coude qui reste fermé)'],
    fact: 'Le grand pédagogue Ivan Galamian (professeur d’Itzhak Perlman) a bâti son enseignement du son sur ces 3 paramètres.',
    quiz: [
      { q: 'Ton son grince. Que faire ?', options: ['Ajouter du poids', 'Aller plus vite ou alléger', 'Jouer plus près du chevalet'], answer: 1, why: 'Le grincement vient d’un poids trop fort pour la vitesse.' },
      { q: 'Pour jouer plus fort, on peut…', options: ['se rapprocher du chevalet', 'se rapprocher de la touche', 'serrer l’archet'], answer: 0, why: 'Près du chevalet, la corde accepte plus de poids et de vitesse.' },
    ],
    exercises: ['Archets entiers sur Ré', 'Notes longues : La majeur sur La'],
  },
  {
    id: 'strings',
    module: 'bow',
    title: 'Les 4 plans de cordes et les passages',
    minutes: 4,
    stage: 1,
    intro: 'Chaque corde a son « étage » : c’est le bras (coude) qui change de plan, pas le poignet seul.',
    steps: [
      'Sol (grave) : coude haut. Mi (aigu) : coude bas. Ré et La entre les deux.',
      'Avant de changer de corde, prépare le bras à la fin de la note précédente.',
      'Joue en douceur deux cordes voisines en même temps : c’est le plan « double corde », le chemin entre les deux.',
      'Dans les croisements rapides (bariolage), c’est le poignet qui fait le petit mouvement, le bras reste sur le plan moyen.',
    ],
    checks: ['Je change de corde sans accrocher la corde voisine', 'Le coude bouge avant le changement, pas pendant la note'],
    quiz: [{ q: 'Pour jouer sur la corde de Sol, le coude droit est…', options: ['haut', 'bas', 'collé au corps'], answer: 0, why: 'Plus la corde est grave (à gauche), plus le bras monte.' }],
    exercises: ['Passage Ré–La en noires', 'Croisements Ré–La en croches', 'Arpège Sol-Ré-La-Mi en noires'],
  },
  {
    id: 'strokes',
    module: 'bow',
    title: 'Les coups d’archet essentiels',
    minutes: 6,
    stage: 4,
    intro: 'Un même passage change de caractère selon le coup d’archet. Voici ceux à connaître à ton niveau.',
    steps: [
      '⊓ = tiré (du talon vers la pointe), V = poussé (de la pointe vers le talon).',
      'Détaché : un archet par note, son continu, sans coupure.',
      'Legato (lié) : plusieurs notes dans le même archet (signe de liaison) ; seuls les doigts changent la note.',
      'Martelé : attaque mordante (on « pince » la corde), puis on relâche ; un silence sépare les notes.',
      'Staccato : petites notes détachées, souvent plusieurs dans le même archet, l’archet reste sur la corde.',
      'Spiccato (plus tard) : l’archet rebondit tout seul au milieu, poignet souple. Vient après un détaché parfaitement égal.',
    ],
    checks: ['Je peux jouer une gamme en détaché puis en 2 et 4 notes liées sans changer de qualité de son'],
    mistakes: ['Lier en accélérant l’archet à la fin → répartis la longueur selon le nombre de notes'],
    fact: 'Le « spiccato » vient de l’italien « détaché, séparé » ; le vocabulaire du violon est presque entièrement italien, héritage de Corelli et Vivaldi.',
    quiz: [
      { q: 'Le signe V signifie…', options: ['tiré', 'poussé', 'vibrato'], answer: 1, why: 'V = poussé (de la pointe vers le talon), ⊓ = tiré.' },
      { q: 'Dans un martelé…', options: ['les notes sont liées', 'on attaque puis on relâche, avec un silence', 'l’archet rebondit'], answer: 1, why: 'Attaque nette puis détente : c’est un coup d’archet « à la corde ».' },
    ],
    exercises: ['Ré majeur détaché en croches', 'Ré majeur, 2 notes liées par archet', 'Martelé sur La majeur'],
    pieces: ['pd-gavotte-g-b-martini'],
  },
  // ───────────── Main gauche ─────────────
  {
    id: 'left-shape',
    module: 'left',
    title: 'La forme de la main gauche',
    minutes: 5,
    stage: 1,
    intro: 'La main gauche forme un cadre stable et léger. Les doigts tombent d’en haut, comme des marteaux.',
    steps: [
      'Poignet droit (ni cassé vers l’intérieur, ni sous le manche).',
      'Pouce souple, en face du 1er ou du 2e doigt ; la paume ne touche pas le manche.',
      'Doigts arrondis, on joue sur le bout du doigt (près de l’ongle, ongles courts !).',
      'Le coude passe sous le violon et tourne vers la droite pour la corde de Sol, vers la gauche pour la corde de Mi.',
      'Laisse les doigts posés quand c’est possible : la main garde ses repères (« doigts posés »).',
    ],
    checks: ['Je vois un petit espace entre la paume et le manche', 'Mes doigts ne touchent pas la corde voisine', 'Mon poignet est dans le prolongement de l’avant-bras'],
    mistakes: ['Poignet cassé appuyé contre la caisse → impossible de démancher et de vibrer', 'Doigts plats → ils touchent la corde voisine (son étouffé)'],
    quiz: [{ q: 'Où se pose le doigt sur la corde ?', options: ['Sur la pulpe à plat', 'Sur le bout, doigt arrondi', 'Sur le côté'], answer: 1, why: 'Le bout du doigt arrondi est précis et n’étouffe pas la corde voisine.' }],
    exercises: ['Doigts 0-1-2-3 sur La', 'Doigts posés 0-1-2-3 sur La en blanches'],
  },
  {
    id: 'patterns',
    module: 'left',
    title: 'Les schémas de doigts (tons et demi-tons)',
    minutes: 7,
    stage: 2,
    intro: 'Sur le violon, il n’y a pas de cases : tout est affaire d’écarts. Quatre schémas couvrent presque toutes les tonalités.',
    steps: [
      '« 2 haut » : 2e et 3e doigts collés (demi-ton entre 2 et 3). Ex. : La-Si-Do♯-Ré sur la corde de La. Ré, La et Sol majeur.',
      '« 2 bas » : 1er et 2e doigts collés. Ex. : La-Si-Do-Ré. Do majeur, la mineur.',
      '« 1 bas » : le 1er doigt recule contre le sillet (Si♭ sur La). Fa et Si♭ majeur.',
      '« 3 haut » : le 3e doigt avance (Ré♯ sur La). Mi majeur et notes altérées.',
      'Avant de jouer un morceau, regarde l’armure et déduis le schéma de chaque corde.',
    ],
    checks: ['Je sais dire le schéma de chaque corde en Ré majeur (Sol : 2 haut, Ré : 2 haut, La : 2 haut, Mi : 2 bas)'],
    mistakes: ['Garder le même écartement partout : c’est la tonalité qui décide du schéma'],
    fact: 'Ce système de « cadres de main » est utilisé par Suzuki, Rolland et la plupart des méthodes modernes.',
    quiz: [
      { q: 'En Do majeur, sur la corde de La, le 2e doigt est…', options: ['haut (Do♯)', 'bas (Do)'], answer: 1, why: 'Do majeur n’a pas de dièse : Do naturel, collé au 1er doigt.' },
      { q: 'Le demi-ton se joue avec…', options: ['deux doigts collés', 'deux doigts écartés', 'la corde à vide'], answer: 0, why: 'Demi-ton = doigts qui se touchent ; ton = un doigt d’écart.' },
    ],
    exercises: ['Schéma 2 haut sur La', 'Schéma 2 bas sur La', 'Schéma 1 bas sur La'],
  },
  {
    id: 'intonation',
    module: 'left',
    title: 'Jouer juste : écouter les résonances',
    minutes: 6,
    stage: 2,
    intro: 'La justesse s’entend avant de se voir. Le violon a un outil intégré : ses cordes à vide qui vibrent par sympathie.',
    steps: [
      'Accorde d’abord (La 440 Hz) : chaque corde doit être parfaitement juste, elle sert de référence.',
      'Joue Sol avec le 3e doigt sur la corde de Ré : si c’est juste, la corde de Sol à vide se met à vibrer (le son « s’ouvre »).',
      'Même chose pour Ré (3e doigt sur La) et La (3e doigt sur Mi) : ce sont tes repères.',
      'Chante la note dans ta tête avant de la jouer. L’oreille guide le doigt, pas l’inverse.',
      'Corrige en glissant le doigt, puis rejoue directement juste pour mémoriser.',
    ],
    checks: ['J’entends la différence entre un Sol juste (résonant) et un Sol faux (sec)'],
    fact: 'Un violoniste ajuste la justesse en permanence : une tierce majeure jouée avec un piano n’est pas la même que dans un quatuor à cordes !',
    quiz: [{ q: 'Comment vérifier un Ré (3e doigt sur La) ?', options: ['La corde de Ré à vide doit vibrer', 'Il faut regarder le doigt', 'Le Ré doit sonner plus fort'], answer: 0, why: 'La note juste fait vibrer la corde à vide à l’octave.' }],
    exercises: ['Résonance : 3e doigt contre la corde à vide', 'Octaves avec la corde à vide', 'Notes longues : Ré majeur sur Ré'],
  },
  {
    id: 'positions',
    module: 'left',
    title: 'Les positions et les démanchés',
    minutes: 7,
    stage: 5,
    intro: 'Changer de position, c’est déplacer toute la main le long du manche pour atteindre d’autres notes, ou rester sur une corde pour un plus beau phrasé.',
    steps: [
      '1re position : la main près du sillet, le 1er doigt donne la note un ton au-dessus de la corde à vide.',
      '3e position : le 1er doigt se pose là où était le 3e doigt en 1re position. Repère : la paume effleure la caisse.',
      'Démanché : pouce et main bougent ensemble, le doigt qui vient de jouer glisse légèrement sur la corde (doigt-guide).',
      'Allège la pression du doigt pendant le glissé, puis repose-le une fois arrivé.',
      'Entraîne-toi lentement en faisant entendre le glissé, puis rends-le de plus en plus discret.',
    ],
    checks: ['J’arrive juste en 3e position sans corriger', 'Le pouce suit la main (il ne reste pas en 1re position)'],
    mistakes: ['Pouce qui reste en arrière → main tordue et note fausse', 'Démancher en appuyant fort → bruit de glissé'],
    fact: 'Les « glissandos » expressifs étaient très à la mode chez les violonistes du début du XXᵉ siècle, comme Fritz Kreisler.',
    quiz: [{ q: 'En 3e position, le 1er doigt se place…', options: ['là où était le 2e doigt', 'là où était le 3e doigt', 'à la place du 4e'], answer: 1, why: 'On « monte » de deux crans de doigts : la position prend le nom du degré atteint par le 1er doigt.' }],
    exercises: ['3e position sur La : 1-2-3-4', 'Démanché 1→3 au 1er doigt sur La', 'Démanché 1→3 au 2e doigt sur La'],
    pieces: ['pd-ave-maria-meditation-on-the-first-prelude-in-c-by-j-s-bach-c'],
  },
  {
    id: 'vibrato',
    module: 'left',
    title: 'Le vibrato, pas à pas',
    minutes: 6,
    stage: 5,
    intro: 'Le vibrato est une petite oscillation de hauteur qui fait chanter la note. Il s’apprend lentement, comme un mouvement de gymnastique.',
    steps: [
      'Sans violon : pose le bout du 2e doigt sur ton avant-bras droit et fais-le rouler d’avant en arrière (poignet souple).',
      'Avec violon, en 3e position (la main s’appuie sur la caisse) : 2e doigt sur La, balance vers l’arrière (vers le grave) puis reviens.',
      'Lent et régulier : 2 oscillations par temps à 60, puis 3, puis 4.',
      'La note juste est le point le plus haut du mouvement : on oscille vers le bas, jamais au-dessus.',
      'Ensuite seulement en 1re position, puis avec tous les doigts (le 4e en dernier).',
    ],
    checks: ['Le pouce reste souple pendant le vibrato', 'La note reste juste au centre (l’accordeur ne dérive pas)'],
    mistakes: ['Vibrer en serrant → vibrato nerveux et serré', 'Vibrer au-dessus de la note → son faux'],
    quiz: [{ q: 'Le vibrato oscille…', options: ['autour et au-dessus de la note', 'de la note vers le grave', 'sans changer la hauteur'], answer: 1, why: 'On part de la note juste et on balance vers le bas : l’oreille perçoit le sommet.' }],
    exercises: ['Vibrato lent (croches) sur La, 2e doigt', 'Vibrato en doubles croches sur La, 3e doigt'],
    pieces: ['pd-air-on-the-g-string-j-s-bach', 'vivaldi-winter-ii'],
  },
  // ───────────── Doigtés & lecture ─────────────
  {
    id: 'fingerings',
    module: 'fingering',
    title: 'Lire les doigtés sur la partition',
    minutes: 5,
    stage: 1,
    intro: 'Au violon, le pouce ne joue pas : 0 = corde à vide, 1 = index, 2 = majeur, 3 = annulaire, 4 = auriculaire.',
    steps: [
      'Le chiffre au-dessus d’une note indique le doigt. Un 0 demande la corde à vide.',
      'Un chiffre romain (I, II, III…) indique la position ; parfois il désigne la corde (I = Mi, IV = Sol).',
      '« Sul G » ou « sul Sol » : jouer tout le passage sur la corde de Sol, pour sa couleur sombre.',
      'Le même chiffre sur deux notes qui se suivent (1–1) annonce un démanché avec ce doigt.',
      'Petit cercle « o » au-dessus d’une note : harmonique (doigt effleuré) ou corde à vide selon le contexte.',
    ],
    checks: ['Je sais jouer Mi (corde de Ré) avec 1 et Mi avec 0 (corde de Mi) et je choisis selon le phrasé'],
    quiz: [
      { q: '0 au-dessus d’une note signifie…', options: ['silence', 'corde à vide', 'pouce'], answer: 1, why: 'Le pouce ne joue jamais : 0 = corde à vide.' },
      { q: '« Sul G » demande de…', options: ['jouer fort', 'rester sur la corde de Sol', 'jouer près du chevalet'], answer: 1, why: 'G = Sol en notation anglo-saxonne et allemande.' },
    ],
    exercises: ['Doigts 0-1-2-3 sur Ré'],
  },
  {
    id: 'choose-fingering',
    module: 'fingering',
    title: 'Choisir son doigté : 4 règles simples',
    minutes: 5,
    stage: 3,
    intro: 'Un bon doigté rend un passage facile et beau. Quand la partition n’en donne pas, applique ces règles.',
    steps: [
      'Le 4e doigt plutôt que la corde à vide pour une note longue expressive : on peut la vibrer.',
      'La corde à vide pour les passages rapides ou pour faire résonner (folk, fiddle, Bach).',
      'Rester sur la même corde pour une phrase liée (même couleur), quitte à démancher.',
      'Éviter les croisements de corde inutiles dans les traits rapides : regroupe les notes par corde.',
      'Écris ton doigté au crayon sur la partition et garde-le : la régularité crée l’automatisme.',
    ],
    checks: ['Pour chaque note longue de mon morceau, j’ai décidé : corde à vide ou 4e doigt'],
    fact: 'Les grands violonistes publient leurs « éditions » avec leurs propres doigtés : les éditions de Carl Flesch ou d’Ivan Galamian sont encore utilisées.',
    quiz: [{ q: 'Note longue et expressive sur Mi : tu prends…', options: ['la corde de Mi à vide', 'le 4e doigt sur La'], answer: 1, why: 'Doigtée, la note peut être vibrée et colorée.' }],
    exercises: ['Schéma 2 haut sur Ré'],
    pieces: ['pd-musette-en-re-j-s-bach'],
  },
  {
    id: 'signs',
    module: 'fingering',
    title: 'Les signes du violoniste',
    minutes: 4,
    stage: 3,
    intro: 'Les compositeurs écrivent des indications propres aux cordes. Les reconnaître, c’est savoir quel son produire.',
    steps: [
      'pizz. (pizzicato) : pincer la corde avec l’index droit. arco : reprendre l’archet.',
      'con sordino : avec sourdine (son voilé). senza sordino : sans.',
      'sul ponticello : près du chevalet (son métallique, effet). sul tasto : sur la touche (son flûté).',
      'Point au-dessus de la note : court (staccato). Tiret : tenu, appuyé (tenuto).',
      'Accolade de liaison sous plusieurs notes : même archet. Petit « tr » : trille.',
    ],
    quiz: [{ q: '« sul tasto » donne un son…', options: ['métallique', 'doux et flûté', 'pincé'], answer: 1, why: 'Sur la touche, la corde vibre avec moins d’harmoniques aigus.' }],
  },
  // ───────────── Entretien ─────────────
  {
    id: 'tuning',
    module: 'care',
    title: 'Accorder son violon',
    minutes: 5,
    stage: 1,
    intro: 'Un violon s’accorde en quintes : Sol – Ré – La – Mi. On commence toujours par le La (440 Hz, parfois 442 en orchestre).',
    steps: [
      'Accorde le La avec l’accordeur de l’app ou un diapason.',
      'Petits écarts : tendeurs fins (sur le cordier). Gros écarts : chevilles, en poussant vers la volute pour qu’elles tiennent.',
      'Puis Ré, Sol, Mi. Vérifie les quintes à l’oreille en jouant deux cordes ensemble : une quinte juste « ne bat pas ».',
      'Approche toujours la note par en dessous (on remonte vers la note) : la corde tient mieux.',
    ],
    mistakes: ['Tourner une cheville trop fort → corde cassée ou chevalet qui bascule'],
    quiz: [{ q: 'Dans quel ordre de cordes accorde-t-on habituellement ?', options: ['Mi, La, Ré, Sol', 'La, puis Ré, Sol, Mi', 'Sol, Ré, La, Mi'], answer: 1, why: 'Le La est la référence (diapason), les autres s’accordent en quintes à partir de lui.' }],
  },
  {
    id: 'care',
    module: 'care',
    title: 'Entretenir violon et archet',
    minutes: 4,
    stage: 1,
    intro: 'Quelques gestes simples évitent la plupart des réparations.',
    steps: [
      'Colophane : quelques passages sur le crin avant de jouer (plus si le son « glisse »). Trop de colophane → son poussiéreux.',
      'Après chaque séance : essuie la colophane sur les cordes et la table avec un chiffon doux, et détends l’archet.',
      'Vérifie le chevalet : il doit rester droit (perpendiculaire à la table). S’il penche, demande à un luthier.',
      'Cordes : à changer environ une fois par an (plus souvent si tu joues beaucoup) quand le son devient terne.',
      'Ni chaleur, ni froid, ni humidité extrême : jamais dans une voiture au soleil.',
    ],
    fact: 'Le crin d’un archet vient de la queue de chevaux, souvent de Mongolie ou de Sibérie : environ 150 à 200 crins.',
    quiz: [{ q: 'Après avoir joué, on…', options: ['laisse l’archet tendu', 'détend l’archet', 'remet de la colophane'], answer: 1, why: 'Un archet toujours tendu perd sa cambrure.' }],
  },
  // ───────────── Culture ─────────────
  {
    id: 'history',
    module: 'culture',
    title: 'Naissance du violon (XVIᵉ siècle)',
    minutes: 4,
    stage: 1,
    intro: 'Le violon apparaît en Italie du Nord vers 1530, et sa forme n’a presque pas changé depuis.',
    steps: [
      'Ancêtres : la vièle médiévale, le rebec et la lira da braccio.',
      'Andrea Amati, à Crémone, fabrique parmi les plus anciens violons conservés, dont des instruments pour la cour du roi de France Charles IX.',
      'Au départ instrument de danse et de bal, il devient la vedette de la musique baroque au XVIIᵉ siècle.',
      'La famille : violon, alto, violoncelle, et contrebasse (cousine issue de la famille des violes).',
    ],
    fact: 'Les « 24 Violons du Roy » de Louis XIII puis Louis XIV furent l’un des premiers orchestres permanents d’Europe.',
    quiz: [{ q: 'Dans quelle ville est né le violon tel qu’on le connaît ?', options: ['Vienne', 'Crémone', 'Paris'], answer: 1, why: 'Crémone, en Lombardie, avec la dynastie des Amati.' }],
  },
  {
    id: 'luthiers',
    module: 'culture',
    title: 'Les grands luthiers et l’anatomie du violon',
    minutes: 5,
    stage: 2,
    intro: 'Un violon compte environ 70 pièces de bois, assemblées à la colle chaude, sans vis ni clou.',
    steps: [
      'Table en épicéa (souple, elle vibre), fond et éclisses en érable ondé, touche en ébène.',
      'L’âme : une petite baguette d’épicéa coincée (non collée) entre table et fond, sous le pied droit du chevalet. Elle transmet les vibrations : son nom dit tout.',
      'La barre d’harmonie, collée sous la table côté grave, soutient la pression des cordes.',
      'Antonio Stradivari (1644–1737) : environ 650 instruments conservés. Giuseppe Guarneri « del Gesù » : son plus sombre et puissant.',
      'En France, Mirecourt (Vosges) fut la capitale de la lutherie ; Jean-Baptiste Vuillaume y a appris le métier.',
    ],
    fact: 'Le « Lady Blunt » de Stradivarius a été vendu près de 16 millions de dollars en 2011, au profit des victimes du tsunami au Japon.',
    quiz: [
      { q: 'Comment s’appelle la petite pièce de bois à l’intérieur du violon ?', options: ['Le cœur', 'L’âme', 'Le chevalet'], answer: 1, why: 'L’âme transmet les vibrations entre table et fond.' },
      { q: 'La table du violon est en…', options: ['érable', 'épicéa', 'ébène'], answer: 1, why: 'Épicéa pour la table, érable pour le fond et les éclisses.' },
    ],
  },
  {
    id: 'bow-history',
    module: 'culture',
    title: 'L’archet moderne : l’invention de Tourte',
    minutes: 3,
    stage: 3,
    intro: 'L’archet baroque était plus court et cambré vers l’extérieur. Vers 1785 à Paris, François-Xavier Tourte fixe la forme moderne.',
    steps: [
      'Baguette en pernambouc (bois du Brésil), cambrée vers le crin : plus de puissance et de contrôle.',
      'Hausse à vis pour régler la tension, garniture et recouvrement pour la prise.',
      'Cette évolution accompagne les grandes salles de concert : il faut plus de son.',
      'Aujourd’hui, le pernambouc étant protégé, beaucoup d’archets sont en fibre de carbone.',
    ],
    fact: 'Tourte est parfois surnommé « le Stradivarius de l’archet ».',
    quiz: [{ q: 'Qui a fixé la forme de l’archet moderne ?', options: ['Stradivari', 'Tourte', 'Paganini'], answer: 1, why: 'François-Xavier Tourte, à Paris, à la fin du XVIIIᵉ siècle.' }],
  },
  {
    id: 'virtuosos',
    module: 'culture',
    title: 'Grands violonistes, d’hier à aujourd’hui',
    minutes: 5,
    stage: 3,
    intro: 'Le répertoire du violon a été écrit en grande partie par et pour des violonistes virtuoses.',
    steps: [
      'Baroque : Arcangelo Corelli (fonde l’école italienne), Antonio Vivaldi, le « prêtre roux » de Venise (Les Quatre Saisons, 1725).',
      'XIXᵉ : Niccolò Paganini, virtuose génois dont on disait qu’il avait pactisé avec le diable (24 Caprices).',
      'Fin XIXᵉ–XXᵉ : Eugène Ysaÿe, Fritz Kreisler, Jascha Heifetz, David Oïstrakh, Yehudi Menuhin.',
      'En France : Ginette Neveu, Ivry Gitlis, Renaud Capuçon. Et Stéphane Grappelli, inventeur du violon jazz avec Django Reinhardt.',
      'Aujourd’hui : Hilary Hahn, Janine Jansen, Augustin Hadelich… à écouter en comparant les interprétations d’un même morceau.',
    ],
    fact: 'Paganini jouait un Guarneri del Gesù surnommé « Il Cannone » pour sa puissance ; il est toujours joué à Gênes, sa ville natale.',
    quiz: [{ q: 'Qui a composé les Quatre Saisons ?', options: ['Corelli', 'Vivaldi', 'Paganini'], answer: 1, why: 'Antonio Vivaldi, publié en 1725 à Amsterdam.' }],
    pieces: ['vivaldi-spring-i', 'pd-24-caprices-for-solo-violin-24-n-paganini', 'pd-partita-i-for-solo-violin-j-s-bach'],
  },
  {
    id: 'world',
    module: 'culture',
    title: 'Le violon dans les musiques du monde',
    minutes: 4,
    stage: 2,
    intro: 'Violon et « fiddle » sont le même instrument : seule la façon de jouer change.',
    steps: [
      'Irlande, Écosse, Appalaches : le fiddle des reels, jigs et du bluegrass (cordes à vide, doubles cordes, archet rythmique).',
      'Europe de l’Est : musique tsigane (Csárdás) et klezmer, avec glissés et ornements expressifs.',
      'Norvège : le hardingfele, violon à cordes sympathiques des danses traditionnelles (halling).',
      'Inde du Sud : en musique carnatique, le violon se joue assis, la volute posée sur le pied.',
      'Argentine : le violon de l’orquesta típica de tango, avec ses effets percussifs (chicharra, látigo).',
    ],
    fact: 'Le jazz a aussi ses violonistes : Stéphane Grappelli, Jean-Luc Ponty, Didier Lockwood.',
    quiz: [{ q: 'Fiddle et violon…', options: ['sont deux instruments différents', 'sont le même instrument', 'n’ont pas le même nombre de cordes'], answer: 1, why: 'Même instrument ; c’est le style de jeu qui diffère.' }],
    pieces: ['pd-red-apple-rag-traditionnel', 'pd-soldier-s-joy-traditionnel', 'pd-no1-halling-traditionnel', 'pd-a-tango-trifle-c-j-brown'],
  },
  {
    id: 'practice',
    module: 'culture',
    title: 'Comment travaillent les pros',
    minutes: 4,
    stage: 1,
    intro: 'Le secret n’est pas de jouer longtemps, mais de travailler intelligemment.',
    steps: [
      'Séances courtes et régulières (20–30 min par jour) plutôt qu’une longue séance par semaine.',
      'Lent d’abord : un passage joué juste lentement 5 fois vaut mieux que 20 fois vite et faux.',
      'Isoler la difficulté : 2 mesures, puis 1 mesure de plus de chaque côté.',
      'Monter le métronome par paliers de 4 bpm une fois que c’est parfait.',
      'S’enregistrer et s’écouter : on entend des choses qu’on ne perçoit pas en jouant.',
    ],
    fact: 'Le « passage » de l’app (▶ Une fois / 🔁 En boucle) sert exactement à ça : isoler 2 mesures et les répéter.',
    quiz: [{ q: 'Un passage ne passe pas à 100. Tu…', options: ['le rejoues à 100 jusqu’à ce que ça passe', 'descends à 70, réussis 3 fois, puis remontes', 'passes au suivant'], answer: 1, why: 'La réussite lente construit le bon automatisme.' }],
  },
];

export const lessonsOf = (m: LessonModule): Lesson[] => LESSONS.filter((l) => l.module === m);

/** Leçon conseillée : la première non faite accessible au palier en cours. */
export function nextLesson(done: string[], stage: number): Lesson | undefined {
  return LESSONS.find((l) => !done.includes(l.id) && l.stage <= stage) ?? LESSONS.find((l) => !done.includes(l.id));
}
