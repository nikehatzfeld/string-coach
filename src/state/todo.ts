/**
 * Registre « À faire » : morceaux à travailler, avec période prévue, thème technique et état.
 * Un morceau est soit dans la bibliothèque (songId), soit à importer (match : mot-clé cherché dans
 * les titres des fichiers importés et de Mes morceaux, pour les œuvres sous droits).
 */
export type TodoStatus = 'todo' | 'doing' | 'done';
export type TodoGroup = 'plan' | 'option' | 'modern' | 'rhythm' | 'lyric' | 'discover' | 'idea';

export interface TodoItem {
  id: string;
  title: string;
  /** Période prévue (« Janv.–févr. 2027 »). */
  when?: string;
  /** Ce que le morceau apprend. */
  theme?: string;
  /** Commentaire (difficulté, conseil, source de la partition). */
  note?: string;
  songId?: string;
  match?: string;
  group: TodoGroup;
  status: TodoStatus;
  /** Dernière modification (ms) : la plus récente gagne à la synchronisation entre appareils. */
  updatedAt?: number;
}

const KEY = 'string-coach:todo';
const VERSION_KEY = 'string-coach:todo-seed';
const DELETED_KEY = 'string-coach:todo-deleted';
const SEED_VERSION = 4;

export const TODO_SEED: Omit<TodoItem, 'status'>[] = [
  { id: 'gavotte-martini', group: 'plan', when: 'Janv.–févr. 2027', title: 'Gavotte · G. B. Martini', songId: 'pd-gavotte-g-b-martini', theme: 'Archet léger et rebondi, ornements, style', note: '1re position uniquement, aucune double croche. Environ 3 pages.' },
  { id: 'red-apple-rag', group: 'plan', when: 'Mars–avril 2027', title: 'Red Apple Rag · traditionnel', songId: 'pd-red-apple-rag-traditionnel', theme: 'Endurance, changements de corde rapides, swing', note: 'Croches continues à 120 et arpèges en saut de corde : costaud. Mais 1re position seule, et ~16 mesures à apprendre (parties A et B répétées). Commence à 70–80.' },
  { id: 'danse-napolitaine', group: 'plan', when: 'Mai–juin 2027', title: 'Danse napolitaine · Tchaïkovski', songId: 'pd-danse-napolitaine-p-i-tchaikovsky', theme: 'Staccato, caractère, tenir l’accélération', note: '1re position uniquement (Fa4 à Sol5).' },
  { id: 'ave-maria', group: 'plan', when: 'Juil.–août 2027', title: 'Ave Maria · Bach-Gounod', songId: 'pd-ave-maria-meditation-on-the-first-prelude-in-c-by-j-s-bach-c', theme: 'Son, vibrato, démanchés expressifs, nuances', note: '1re à 3e position. 2 Mi aigus au-delà : choisis la version « Jusqu’en 3e position » dans le lecteur.' },
  { id: 'canon-complet', group: 'plan', when: 'Sept.–oct. 2027', title: 'Canon complet (3 violons) · Pachelbel', songId: 'pd-canon-per-3-violini-e-basso-j-pachelbel', theme: 'Endurance, régularité, démanchés dans les traits', note: '6e morceau proposé (remplaçable par une option ci-dessous). 1re à 3e position.' },
  { id: 'libertango', group: 'plan', when: 'Nov.–déc. 2027', title: 'Libertango · Piazzolla', match: 'libertango', theme: 'Rythme tango 3-3-2, accents, archet mordant', note: 'Œuvre sous droits : achète un arrangement violon (1re–3e position) en MusicXML (.mxl) puis importe-le (📁 Mes fichiers ou 🔒 Mon coffre).' },
  { id: 'por-una-cabeza', group: 'option', title: 'Por una cabeza · Gardel', match: 'cabeza', theme: 'Tango élégant, rubato, glissés', note: 'Partition à importer (droits encore actifs dans certains pays).' },
  { id: 'pirates', group: 'option', title: 'Pirates des Caraïbes (He’s a Pirate)', match: 'pirate', theme: 'Énergie en 6/8, détaché fort', note: 'Œuvre sous droits : arrangement facile à acheter puis importer.' },
  { id: 'palladio', group: 'option', title: 'Palladio · K. Jenkins', match: 'palladio', theme: 'Précision rythmique, cordes croisées', note: 'Œuvre sous droits : arrangement à acheter puis importer.' },
  // Plus modernes et rythmés, libres de droits (ragtime, airs de films) : version « Jusqu'en 3e position » ou facile.
  { id: 'entertainer', group: 'modern', title: 'The Entertainer · S. Joplin (L’Arnaque)', songId: 'pd-the-entertainer-s-joplin', theme: 'Ragtime : syncopes, swing, staccato', note: 'Choisis « Jusqu’en 3e position » dans le lecteur (sinon trop aigu). Long (~5 pages) : un grand projet rythmé.' },
  { id: 'maple-leaf', group: 'modern', title: 'Maple Leaf Rag · S. Joplin (version facile)', songId: 'film-maple-leaf~facile', theme: 'Syncopes du rag, pulsation', note: 'Version simplifiée, tempo réduit. La version originale est rapide et dense.' },
  { id: 'roi-montagne', group: 'modern', title: 'Dans l’antre du roi de la montagne · Grieg (version facile)', songId: 'film-roi-montagne~facile', theme: 'Accélération progressive, staccato, effet garanti', note: '1re position (Sol3 à La5). Le thème de pubs et de films que tout le monde connaît.' },
  { id: 'marche-turque', group: 'modern', title: 'Marche turque · Mozart', songId: 'pd-marche-turque-rondo-alla-turca-w-a-mozart', theme: 'Doubles croches régulières, articulation, éclat', note: 'Choisis « Jusqu’en 3e position » dans le lecteur : tout tient alors en 1re position (Si3 à Si5). Long et vif : à monter progressivement.' },
  { id: 'carmen', group: 'modern', title: 'Carmen : Prélude · Bizet (version facile)', songId: 'film-carmen-prelude~facile', theme: 'Énergie, accents, rythme de corrida', note: 'Version simplifiée. Thème des Toréadors : spectaculaire.' },
  { id: 'brindisi', group: 'modern', title: 'Brindisi (La Traviata, Pretty Woman) · Verdi', songId: 'film-brindisi', theme: 'Valse entraînante, phrasé dansant', note: 'Choisis « Jusqu’en 3e position » dans le lecteur.' },
  // Libres de droits, dans la bibliothèque, vérifiés : 3e position max (ou version « Jusqu'en 3e position »).
  { id: 'soldiers-joy', group: 'rhythm', title: 'Soldier’s Joy · traditionnel', songId: 'pd-soldier-s-joy-traditionnel', theme: 'Fiddle américain : drive, coups d’archet courts', note: '1re position, court (~1 page) : parfait en échauffement ou en bis avec Red Apple Rag.' },
  { id: 'greensleeves-division', group: 'rhythm', title: 'Greensleeves avec variations · traditionnel', songId: 'pd-27-greensleeves-to-a-ground-with-division-traditionnel', theme: 'Variations de plus en plus vives sur un thème célèbre', note: '1re position seule (Do4 à La♯5), croches au plus, mais long (~6 pages) : un grand projet possible.' },
  { id: 'sousa-fairest', group: 'rhythm', title: 'The Fairest of the Fair (marche) · J. P. Sousa', songId: 'pd-the-fairest-of-the-fair-j-p-sousa', theme: 'Marche américaine : rythme pointé, énergie', note: 'Sol3 à Do6 (1re position + extension). Environ 3 pages.' },
  { id: 'halling', group: 'rhythm', title: 'Halling (danse norvégienne) · traditionnel', songId: 'pd-no1-halling-traditionnel', theme: 'Danse bondissante, accents, doubles croches', note: '1re position. Court : à enchaîner avec la Nöring.' },
  { id: 'gigue-pachelbel', group: 'rhythm', title: 'Gigue · Pachelbel', songId: 'pd-gigue-j-pachelbel', theme: 'Rythme ternaire vif, légèreté d’archet', note: '1re à 3e position (Mi4 à Ré6), court. Suite naturelle du Canon.' },
  { id: 'marche-nuptiale', group: 'lyric', title: 'Marche nuptiale · Mendelssohn', songId: 'film-marche-nuptiale', theme: 'Éclat, son de fanfare, accords', note: 'Effet garanti. Quelques Mi aigus : version « Jusqu’en 3e position » dans le lecteur. Long (~4 pages).' },
  { id: 'corelli-noel', group: 'lyric', title: 'Concerto de Noël · Corelli', songId: 'pd-concerto-grosso-op-6-no-8-christmas-concerto-a-corelli', theme: 'Baroque majestueux, son d’ensemble', note: '1re à 3e position (Ré♯4 à Ré6), croches au plus. Environ 2,5 pages.' },
  { id: 'eccles-sonate', group: 'lyric', title: 'Sonate en sol mineur · H. Eccles', songId: 'pd-sonata-in-g-minor-h-eccles', theme: 'Grand style dramatique, son plein', note: '1re position seule (Sol3 à La♯5). Pièce d’audition très appréciée.' },
  { id: 'handel-hwv370', group: 'lyric', title: 'Sonate en fa majeur HWV 370 · Haendel', songId: 'pd-sonata-for-violin-and-piano-hwv-370-g-f-handel', theme: 'Élégance baroque, traits en doubles croches', note: '1re position seule. Mouvements vifs : à travailler lentement d’abord.' },
  { id: 'don-giovanni', group: 'lyric', title: 'Sérénade « Deh vieni alla finestra » · Mozart', songId: 'pd-canzonetta-deh-vieni-alla-finestra-from-don-giovanni-w-a-moz', theme: 'Air d’opéra charmeur, phrasé chanté', note: '1re à 3e position (Do♯4 à Ré6).' },
  { id: 'siciliano', group: 'lyric', title: 'Sicilienne · Bach', songId: 'pd-siciliano-j-s-bach', theme: 'Rythme berceur pointé, son doux, vibrato', note: '1re à 3e position (Ré4 à Ré6), lent.' },
  { id: 'tango-trifle', group: 'discover', title: 'A Tango Trifle · C. J. Brown', songId: 'pd-a-tango-trifle-c-j-brown', theme: 'Rythme de tango, accents, archet mordant', note: 'Le tango libre de droits pour préparer Libertango. Quelques notes très aiguës : choisis « Jusqu’en 3e position » dans le lecteur.' },
  { id: 'caccia', group: 'discover', title: 'L’Automne, III. La chasse · Vivaldi', songId: 'vivaldi-autumn-iii', theme: 'Rythme en 3/8, appels de cors, énergie', note: 'Long (157 mesures) : travaille-le par sections avec « ▶ Une fois / 🔁 En boucle ». Version « Jusqu’en 3e position » conseillée.' },
  { id: 'beau-danube', group: 'discover', title: 'Le Beau Danube bleu · J. Strauss', songId: 'film-beau-danube', theme: 'Valse viennoise, élan du 1er temps', note: '1re à 3e position (Si3 à Do6), 34 mesures : effet garanti.' },
  { id: 'ombres', group: 'discover', title: 'La Bayadère, Variation des Ombres · Minkus', songId: 'pd-la-bayadere-variation-des-ombres-l-a-minkus', theme: 'Ballet, légèreté, son suspendu', note: 'Court (34 mesures). Montée au-delà de la 3e : version « Jusqu’en 3e position ».' },
  { id: 'gymnopedie', group: 'discover', title: 'Gymnopédie n° 1 · Satie', songId: 'film-gymnopedie-1', theme: 'Son, calme, archet lent', note: 'Sans démanché : 1re position seule (Ré4 à La5). Idéal pour le vibrato.' },
  { id: 'last-rose', group: 'discover', title: 'The Last Rose of Summer · trad. irlandais', songId: 'pd-the-last-rose-of-summer-martha-t-moore', theme: 'Mélodie chantée, vibrato, phrasé', note: 'Sans démanché, 22 mesures (Ré4 à Ré5) : parfait pour soigner le son.' },
  { id: 'bruralaat', group: 'discover', title: 'Brurelått (air de mariage) · trad. norvégien', songId: 'pd-no2-bruralaat-traditionnel', theme: 'Fiddle norvégien, ornements, doubles cordes à vide', note: '1re position, 14 mesures.' },
  { id: 'musette', group: 'discover', title: 'Musette en ré · Bach', songId: 'pd-musette-en-re-j-s-bach', theme: 'Bourdon, rebond, régularité', note: '1re position seule (La3 à La5), 20 mesures.' },
  { id: 'baltzar', group: 'discover', title: 'Prélude pour le violon · T. Baltzar', songId: 'pd-13-a-prelude-for-the-violin-t-baltzar', theme: 'Arpèges, traits baroques, croisements de cordes', note: 'Baltzar fut le premier grand virtuose du violon en Angleterre (XVIIᵉ). 1re à 3e position.' },
  { id: 'kleine-nachtmusik', group: 'discover', title: 'Une petite musique de nuit (1er mvt) · Mozart', songId: 'pd-eine-kleine-nachtmusik-1st-movement-w-a-mozart', theme: 'Énergie classique, détaché, clarté', note: 'Très célèbre mais long (192 mesures). 1re à 3e position, une note plus haute : version « Jusqu’en 3e position ».' },
  { id: 'aase', group: 'discover', title: 'La mort d’Aase · Grieg', songId: 'film-aase', theme: 'Son plein, nuances, lenteur', note: 'Lent, 45 mesures. Version « Jusqu’en 3e position » pour 1 ou 2 notes aiguës.' },
  { id: 'valse-brahms', group: 'discover', title: 'Valse op. 39 n° 15 · Brahms', songId: 'pd-valse-op-39-n-15-j-brahms', theme: 'Tendresse, legato, rubato léger', note: '44 mesures. Monte jusqu’au Sol♯6 : version « Jusqu’en 3e position ».' },
  { id: 'air-bach', group: 'idea', title: 'Air (sur la corde de sol) · Bach', songId: 'pd-air-on-the-g-string-j-s-bach', theme: 'Archet long, vibrato, phrasé', note: '1re position (un Do6 en extension).' },
  { id: 'largo-hiver', group: 'idea', title: 'L’Hiver, II. Largo · Vivaldi', songId: 'vivaldi-winter-ii', theme: 'Chanter au-dessus de l’accompagnement', note: '1re à 3e position, court : à coupler avec le Largo du Printemps.' },
  { id: 'largo-printemps', group: 'idea', title: 'Le Printemps, II. Largo · Vivaldi', songId: 'vivaldi-spring-ii', theme: 'Son, notes longues', note: 'Très lent, 1re à 3e position.' },
  { id: 'rieding', group: 'idea', title: 'Concerto en si mineur · O. Rieding', songId: 'pd-concerto-in-b-minor-o-rieding', theme: 'Doubles cordes, son de concert', note: '1re position, plein de doubles cordes.' },
  { id: 'canon-simple', group: 'idea', title: 'Canon (version simple) · Pachelbel', songId: 'pd-canon-in-d-j-pachelbel', theme: 'Justesse en ré majeur, régularité', note: '1re position uniquement.' },
];

function read(): TodoItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Entrées retirées (pour ne pas les faire revenir depuis un autre appareil). */
export function deletedTodos(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DELETED_KEY) ?? 'null');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function write(all: TodoItem[], deleted = deletedTodos()): void {
  localStorage.setItem(KEY, JSON.stringify(all));
  localStorage.setItem(DELETED_KEY, JSON.stringify(deleted.slice(-500)));
  dispatchEvent(new Event('todo-changed'));
}

/** Entrée d'avant la synchronisation (sans date) : un état changé compte comme une modification. */
const stamp = (x: TodoItem) => x.updatedAt ?? (x.status !== 'todo' ? 1 : 0);

/** Fusion appareil + compte : union par id, version la plus récente, retraits respectés, ordre local d'abord. */
export function mergeTodos(local: TodoItem[], remote: TodoItem[], deleted: string[]): TodoItem[] {
  const gone = new Set(deleted);
  const by = new Map<string, TodoItem>();
  for (const x of [...local, ...remote]) {
    if (gone.has(x.id)) continue;
    const cur = by.get(x.id);
    if (!cur || stamp(x) > stamp(cur)) by.set(x.id, x);
  }
  return [...by.values()];
}

/** Remplace le registre local par le résultat d'une fusion (sans redéclencher de synchronisation). */
export function replaceTodos(all: TodoItem[], deleted: string[]): void {
  localStorage.setItem(KEY, JSON.stringify(all));
  localStorage.setItem(DELETED_KEY, JSON.stringify(deleted.slice(-500)));
}

/** Registre, complété une fois par la sélection 2027 (sans écraser ce que l'utilisateur a changé). */
export function todoList(): TodoItem[] {
  let all = read();
  if (Number(localStorage.getItem(VERSION_KEY)) < SEED_VERSION) {
    const have = new Set([...all.map((x) => x.id), ...deletedTodos()]);
    // Entrées de départ datées de 0 : une modification venue d'un autre appareil l'emporte toujours.
    all = [...all, ...TODO_SEED.filter((s) => !have.has(s.id)).map((s) => ({ ...s, status: 'todo' as const, updatedAt: 0 }))];
    replaceTodos(all, deletedTodos());
    localStorage.setItem(VERSION_KEY, String(SEED_VERSION));
  }
  return all;
}

export function setTodoStatus(id: string, status: TodoStatus): void {
  write(todoList().map((x) => (x.id === id ? { ...x, status, updatedAt: Date.now() } : x)));
}

export function removeTodo(id: string): void {
  write(
    todoList().filter((x) => x.id !== id),
    [...deletedTodos().filter((d) => d !== id), id],
  );
}

export function inTodo(songId: string): boolean {
  return todoList().some((x) => x.songId === songId);
}

/** Ajoute (ou retire) un morceau de la bibliothèque au registre. */
export function toggleTodo(song: { id: string; title: string; composer?: string }): boolean {
  const all = todoList();
  const cur = all.find((x) => x.songId === song.id);
  if (cur) {
    write(
      all.filter((x) => x.songId !== song.id),
      [...deletedTodos().filter((d) => d !== cur.id), cur.id],
    );
    return false;
  }
  const id = `song-${song.id}`;
  write(
    [...all, { id, title: song.composer ? `${song.title} · ${song.composer}` : song.title, songId: song.id, group: 'idea', status: 'todo', updatedAt: Date.now() }],
    deletedTodos().filter((d) => d !== id),
  );
  return true;
}

export const NEXT_STATUS: Record<TodoStatus, TodoStatus> = { todo: 'doing', doing: 'done', done: 'todo' };
export const STATUS_LABEL: Record<TodoStatus, string> = { todo: '⬜ À faire', doing: '🟡 En cours', done: '✅ Fait' };
