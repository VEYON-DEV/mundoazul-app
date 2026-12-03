/*
 * Reino de las Letras: el camino para aprender a leer, una letra por lección.
 *
 * Método fonético-silábico: primero las vocales; después cada consonante con sus sílabas, una
 * palabra clave con su dibujo, palabras para armar y frases cortas. Las palabras y frases son de
 * la vida adulta (el mercado, la chacra, la familia, el té). Cada lección usa solo letras ya
 * aprendidas: lo comprueba una prueba. El orden, las palabras, las frases y los dibujos son
 * propios.
 */

/** Dibujos de la pizarra: alimentos e íconos que ya existen más unos pocos nuevos. */
export const LETTER_DRAWINGS = [
  'agua', 'estrella', 'isla', 'ojo', 'uvas', 'papa', 'mama', 'sopa', 'lupa', 'tomate', 'mano',
  'dado', 'casa', 'radio', 'boca', 'foto', 'gato', 'pollo', 'pina', 'leche', 'aji', 'vaso', 'llave',
  'yuca', 'huevo', 'queso', 'quinua', 'zapato', 'cebolla', 'gente', 'arroz', 'balanza', 'taxi',
  'celular', 'fruta', 'platano', 'plato', 'choclo',
] as const;
export type LetterDrawing = (typeof LETTER_DRAWINGS)[number];

export interface LetterKey {
  /** La letra nueva tal como se resalta en la palabra (minúscula). */
  letter: string;
  word: string;
  drawing: LetterDrawing;
}

export interface LetterBuild {
  word: string;
  /** Las sílabas en orden; se arman tocándolas. */
  parts: readonly string[];
  drawing?: LetterDrawing;
}

export interface LetterLesson {
  id: string;
  /** Grafemas nuevos en minúscula: 'p', 'll', 'qu', 'ce'… Las tildes van con sus vocales. */
  graphemes: readonly string[];
  /** Lo que se ve en grande al conocerla: mayúscula y minúscula. */
  show: readonly string[];
  /** Cómo la nombra tu personaje («la pe»). */
  name: string;
  /** Lo que dice tu personaje al presentarla. */
  intro: string;
  keys: readonly LetterKey[];
  syllables: readonly string[];
  /** Palabras que ya se pueden leer: de aquí salen las rondas de «Encuentra». */
  words: readonly string[];
  build: readonly LetterBuild[];
  /** Frases para leer juntos; si no hay, se leen palabras. */
  sentences: readonly string[];
}

export const LETTER_LESSONS = [
  {
    id: 'vocales-1',
    graphemes: ['a', 'e', 'i'],
    show: ['A a', 'E e', 'I i'],
    name: 'las vocales',
    intro: 'Empezamos por las vocales. Estas tres son la a, la e y la i.',
    keys: [
      { letter: 'a', word: 'agua', drawing: 'agua' },
      { letter: 'e', word: 'estrella', drawing: 'estrella' },
      { letter: 'i', word: 'isla', drawing: 'isla' },
    ],
    syllables: ['a', 'e', 'i'],
    words: [],
    build: [],
    sentences: [],
  },
  {
    id: 'vocales-2',
    graphemes: ['o', 'u'],
    show: ['O o', 'U u'],
    name: 'la o y la u',
    intro: 'Ahora la o y la u. Con ellas ya conoces las cinco vocales.',
    keys: [
      { letter: 'o', word: 'ojo', drawing: 'ojo' },
      { letter: 'u', word: 'uvas', drawing: 'uvas' },
    ],
    syllables: ['a', 'e', 'i', 'o', 'u'],
    words: [],
    build: [],
    sentences: [],
  },
  {
    id: 'p',
    graphemes: ['p'],
    show: ['P p'],
    name: 'la pe',
    intro: 'Esta es la pe, la de papa. Junto a cada vocal suena distinto.',
    keys: [{ letter: 'p', word: 'papa', drawing: 'papa' }],
    syllables: ['pa', 'pe', 'pi', 'po', 'pu'],
    words: ['papa', 'papá', 'pepa', 'pipa', 'Pepe', 'Pía'],
    build: [
      { word: 'papa', parts: ['pa', 'pa'], drawing: 'papa' },
      { word: 'pepa', parts: ['pe', 'pa'] },
    ],
    sentences: [],
  },
  {
    id: 'm',
    graphemes: ['m'],
    show: ['M m'],
    name: 'la eme',
    intro: 'Esta es la eme, la de mamá. Con ella ya se leen las primeras frases.',
    keys: [{ letter: 'm', word: 'mamá', drawing: 'mama' }],
    syllables: ['ma', 'me', 'mi', 'mo', 'mu'],
    words: ['mamá', 'mapa', 'puma', 'mío', 'Memo', 'ama'],
    build: [
      { word: 'mamá', parts: ['ma', 'má'], drawing: 'mama' },
      { word: 'puma', parts: ['pu', 'ma'] },
    ],
    sentences: ['Mi mamá.', 'Mi papá.'],
  },
  {
    id: 's',
    graphemes: ['s'],
    show: ['S s'],
    name: 'la ese',
    intro: 'Esta es la ese, la de sopa.',
    keys: [{ letter: 's', word: 'sopa', drawing: 'sopa' }],
    syllables: ['sa', 'se', 'si', 'so', 'su'],
    words: ['sopa', 'mesa', 'misa', 'paso', 'piso', 'sí'],
    build: [
      { word: 'sopa', parts: ['so', 'pa'], drawing: 'sopa' },
      { word: 'mesa', parts: ['me', 'sa'] },
    ],
    sentences: ['Paso a paso.', 'Mamá amasa.'],
  },
  {
    id: 'l',
    graphemes: ['l'],
    show: ['L l'],
    name: 'la ele',
    intro: 'Esta es la ele, la de lupa.',
    keys: [{ letter: 'l', word: 'lupa', drawing: 'lupa' }],
    syllables: ['la', 'le', 'li', 'lo', 'lu'],
    words: ['sol', 'sala', 'pelo', 'lima', 'loma', 'mula'],
    build: [
      { word: 'lupa', parts: ['lu', 'pa'], drawing: 'lupa' },
      { word: 'pelo', parts: ['pe', 'lo'] },
    ],
    sentences: ['El sol.', 'Lola pela la papa.'],
  },
  {
    id: 't',
    graphemes: ['t'],
    show: ['T t'],
    name: 'la te',
    intro: 'Esta es la te, la de tomate.',
    keys: [{ letter: 't', word: 'tomate', drawing: 'tomate' }],
    syllables: ['ta', 'te', 'ti', 'to', 'tu'],
    words: ['té', 'mate', 'pato', 'tía', 'tío', 'lata'],
    build: [
      { word: 'tomate', parts: ['to', 'ma', 'te'], drawing: 'tomate' },
      { word: 'pato', parts: ['pa', 'to'] },
    ],
    sentences: ['Mi tía toma té.', 'Tomo mate.'],
  },
  {
    id: 'n',
    graphemes: ['n'],
    show: ['N n'],
    name: 'la ene',
    intro: 'Esta es la ene, la de mano.',
    keys: [{ letter: 'n', word: 'mano', drawing: 'mano' }],
    syllables: ['na', 'ne', 'ni', 'no', 'nu'],
    words: ['mano', 'pan', 'luna', 'nieta', 'nieto', 'lana'],
    build: [
      { word: 'mano', parts: ['ma', 'no'], drawing: 'mano' },
      { word: 'luna', parts: ['lu', 'na'] },
    ],
    sentences: ['Mi nieta pinta.', 'Mi nieto toma té.'],
  },
  {
    id: 'd',
    graphemes: ['d'],
    show: ['D d'],
    name: 'la de',
    intro: 'Esta es la de, la de dado.',
    keys: [{ letter: 'd', word: 'dado', drawing: 'dado' }],
    syllables: ['da', 'de', 'di', 'do', 'du'],
    words: ['dedo', 'día', 'todo', 'lado', 'salud', 'nudo'],
    build: [
      { word: 'dado', parts: ['da', 'do'], drawing: 'dado' },
      { word: 'dedo', parts: ['de', 'do'] },
    ],
    sentences: ['Dame la mano.', 'Todo el día.'],
  },
  {
    id: 'c',
    graphemes: ['c'],
    show: ['C c'],
    name: 'la ce',
    intro: 'Esta es la ce, la de casa. Con la a, la o y la u suena como en casa.',
    keys: [{ letter: 'c', word: 'casa', drawing: 'casa' }],
    syllables: ['ca', 'co', 'cu'],
    words: ['casa', 'cama', 'poco', 'cuna', 'Cusco', 'con'],
    build: [
      { word: 'casa', parts: ['ca', 'sa'], drawing: 'casa' },
      { word: 'cama', parts: ['ca', 'ma'] },
    ],
    sentences: ['Mi casa es tu casa.', 'Como pan con palta.'],
  },
  {
    id: 'r',
    graphemes: ['r'],
    show: ['R r'],
    name: 'la ere',
    intro: 'Esta es la ere, la de radio. Al empezar una palabra suena fuerte.',
    keys: [{ letter: 'r', word: 'radio', drawing: 'radio' }],
    syllables: ['ra', 're', 'ri', 'ro', 'ru'],
    words: ['río', 'rosa', 'ropa', 'pera', 'mar', 'Perú'],
    build: [
      { word: 'radio', parts: ['ra', 'dio'], drawing: 'radio' },
      { word: 'pera', parts: ['pe', 'ra'] },
    ],
    sentences: ['Rosa pone la radio.', 'Somos del Perú.'],
  },
  {
    id: 'b',
    graphemes: ['b'],
    show: ['B b'],
    name: 'la be de boca',
    intro: 'Esta es la be, la de boca.',
    keys: [{ letter: 'b', word: 'boca', drawing: 'boca' }],
    syllables: ['ba', 'be', 'bi', 'bo', 'bu'],
    words: ['boca', 'abuela', 'abuelo', 'bus', 'bueno', 'beso'],
    build: [
      { word: 'boca', parts: ['bo', 'ca'], drawing: 'boca' },
      { word: 'abuela', parts: ['a', 'bue', 'la'] },
    ],
    sentences: ['Mi abuela bebe té.', 'Un beso, abuelo.'],
  },
  {
    id: 'f',
    graphemes: ['f'],
    show: ['F f'],
    name: 'la efe',
    intro: 'Esta es la efe, la de foto.',
    keys: [{ letter: 'f', word: 'foto', drawing: 'foto' }],
    syllables: ['fa', 'fe', 'fi', 'fo', 'fu'],
    words: ['foto', 'café', 'fila', 'sofá', 'fe', 'fino'],
    build: [
      { word: 'foto', parts: ['fo', 'to'], drawing: 'foto' },
      { word: 'café', parts: ['ca', 'fé'] },
    ],
    sentences: ['Tomo café.', 'Una foto de mi nieta.'],
  },
  {
    id: 'g',
    graphemes: ['g'],
    show: ['G g'],
    name: 'la ge',
    intro: 'Esta es la ge, la de gato. Con la a, la o y la u suena suave, como en gato.',
    keys: [{ letter: 'g', word: 'gato', drawing: 'gato' }],
    syllables: ['ga', 'go', 'gu'],
    words: ['gato', 'agua', 'amiga', 'amigo', 'lago', 'domingo'],
    build: [
      { word: 'gato', parts: ['ga', 'to'], drawing: 'gato' },
      { word: 'agua', parts: ['a', 'gua'], drawing: 'agua' },
    ],
    sentences: ['Tomo agua.', 'El domingo como con mi amiga.'],
  },
  {
    id: 'll',
    graphemes: ['ll'],
    show: ['Ll ll'],
    name: 'la elle',
    intro: 'Esta es la elle: dos eles juntas. Es la de pollo.',
    keys: [{ letter: 'll', word: 'pollo', drawing: 'pollo' }],
    syllables: ['lla', 'lle', 'lli', 'llo', 'llu'],
    words: ['pollo', 'olla', 'llama', 'calle', 'ella', 'allí'],
    build: [
      { word: 'pollo', parts: ['po', 'llo'], drawing: 'pollo' },
      { word: 'olla', parts: ['o', 'lla'] },
    ],
    sentences: ['Me llamo Rosa.', 'Sopa de pollo en la olla.'],
  },
  {
    id: 'ñ',
    graphemes: ['ñ'],
    show: ['Ñ ñ'],
    name: 'la eñe',
    intro: 'Esta es la eñe, la de piña. Es la ene con una rayita ondulada encima.',
    keys: [{ letter: 'ñ', word: 'piña', drawing: 'pina' }],
    syllables: ['ña', 'ñe', 'ñi', 'ño', 'ñu'],
    words: ['año', 'niño', 'uña', 'baño', 'señora', 'mañana'],
    build: [
      { word: 'piña', parts: ['pi', 'ña'], drawing: 'pina' },
      { word: 'niño', parts: ['ni', 'ño'] },
    ],
    sentences: ['Buenos días, señora.', 'Tengo setenta años.'],
  },
  {
    id: 'ch',
    graphemes: ['ch'],
    show: ['Ch ch'],
    name: 'la che',
    intro: 'Esta es la che: la ce y la hache juntas. Es la de leche.',
    keys: [{ letter: 'ch', word: 'leche', drawing: 'leche' }],
    syllables: ['cha', 'che', 'chi', 'cho', 'chu'],
    words: ['leche', 'noche', 'ocho', 'mucho', 'techo', 'chompa'],
    build: [
      { word: 'leche', parts: ['le', 'che'], drawing: 'leche' },
      { word: 'techo', parts: ['te', 'cho'] },
    ],
    sentences: ['Buenas noches.', 'Tomo leche en la noche.'],
  },
  {
    id: 'j',
    graphemes: ['j'],
    show: ['J j'],
    name: 'la jota',
    intro: 'Esta es la jota, la de ají.',
    keys: [{ letter: 'j', word: 'ají', drawing: 'aji' }],
    syllables: ['ja', 'je', 'ji', 'jo', 'ju'],
    words: ['ají', 'ajo', 'caja', 'jugo', 'rojo', 'José'],
    build: [
      { word: 'ají', parts: ['a', 'jí'], drawing: 'aji' },
      { word: 'jugo', parts: ['ju', 'go'] },
    ],
    sentences: ['José come ají.', 'La caja roja.'],
  },
  {
    id: 'v',
    graphemes: ['v'],
    show: ['V v'],
    name: 'la ve de vaso',
    intro: 'Esta es la ve, la de vaso. Suena igual que la be de boca.',
    keys: [{ letter: 'v', word: 'vaso', drawing: 'vaso' }],
    syllables: ['va', 've', 'vi', 'vo', 'vu'],
    words: ['vaso', 'vida', 'uva', 'llave', 'nuevo', 'vela'],
    build: [
      { word: 'vaso', parts: ['va', 'so'], drawing: 'vaso' },
      { word: 'llave', parts: ['lla', 've'], drawing: 'llave' },
    ],
    sentences: ['Un vaso de agua.', 'Mi nieta vino a mi casa.'],
  },
  {
    id: 'y',
    graphemes: ['y'],
    show: ['Y y'],
    name: 'la ye',
    intro: 'Esta es la ye, la de yuca. Sola, como en «mamá y papá», suena como la i.',
    keys: [{ letter: 'y', word: 'yuca', drawing: 'yuca' }],
    syllables: ['ya', 'ye', 'yo', 'yu'],
    words: ['yuca', 'yo', 'mayo', 'ayuda', 'muy', 'soy'],
    build: [
      { word: 'yuca', parts: ['yu', 'ca'], drawing: 'yuca' },
      { word: 'mayo', parts: ['ma', 'yo'] },
    ],
    sentences: ['Yo soy Rosa.', 'Estoy muy bien.'],
  },
  {
    id: 'h',
    graphemes: ['h'],
    show: ['H h'],
    name: 'la hache',
    intro: 'Esta es la hache, la de huevo. Se escribe, pero no suena.',
    keys: [{ letter: 'h', word: 'huevo', drawing: 'huevo' }],
    syllables: ['ha', 'he', 'hi', 'ho', 'hu'],
    words: ['hola', 'hijo', 'hija', 'hora', 'hoy', 'hermano'],
    build: [
      { word: 'huevo', parts: ['hue', 'vo'], drawing: 'huevo' },
      { word: 'hijo', parts: ['hi', 'jo'] },
    ],
    sentences: ['¡Hola, hija!', 'Hoy viene mi hermano.'],
  },
  {
    id: 'qu',
    graphemes: ['qu'],
    show: ['Qu qu'],
    name: 'la cu',
    intro: 'Esta es la cu. Siempre va con la u, que no suena. Es la de queso.',
    keys: [{ letter: 'qu', word: 'queso', drawing: 'queso' }],
    syllables: ['que', 'qui'],
    words: ['queso', 'quinua', 'quiero', 'aquí', 'paquete', 'parque'],
    build: [
      { word: 'queso', parts: ['que', 'so'], drawing: 'queso' },
      { word: 'quinua', parts: ['qui', 'nua'], drawing: 'quinua' },
    ],
    sentences: ['Te quiero.', 'Quiero agua, por favor.'],
  },
  {
    id: 'z',
    graphemes: ['z'],
    show: ['Z z'],
    name: 'la zeta',
    intro: 'Esta es la zeta, la de zapato.',
    keys: [{ letter: 'z', word: 'zapato', drawing: 'zapato' }],
    syllables: ['za', 'zo', 'zu'],
    words: ['zapato', 'taza', 'maíz', 'azul', 'luz', 'paz'],
    build: [
      { word: 'zapato', parts: ['za', 'pa', 'to'], drawing: 'zapato' },
      { word: 'taza', parts: ['ta', 'za'] },
    ],
    sentences: ['¡Feliz día!', 'Una taza de té.'],
  },
  {
    id: 'ce',
    graphemes: ['ce', 'ci'],
    show: ['Ce ce', 'Ci ci'],
    name: 'la ce suave',
    intro: 'Con la e y la i, la ce suena como la ese: ce, ci. Como en cebolla.',
    keys: [{ letter: 'c', word: 'cebolla', drawing: 'cebolla' }],
    syllables: ['ce', 'ci'],
    words: ['cena', 'cielo', 'dulce', 'once', 'cinco', 'ciudad'],
    build: [
      { word: 'cebolla', parts: ['ce', 'bo', 'lla'], drawing: 'cebolla' },
      { word: 'cena', parts: ['ce', 'na'] },
    ],
    sentences: ['La cena está lista.', 'Mi ciudad es bonita.'],
  },
  {
    id: 'ge',
    graphemes: ['ge', 'gi', 'gue', 'gui'],
    show: ['Ge ge', 'Gi gi', 'Gue gue', 'Gui gui'],
    name: 'la ge fuerte y la ge con u',
    intro: 'Con la e y la i, la ge suena fuerte, como la jota: gente. Si lleva una u en medio, suena suave: guiso.',
    keys: [
      { letter: 'g', word: 'gente', drawing: 'gente' },
      { letter: 'gu', word: 'guiso', drawing: 'plato' },
    ],
    syllables: ['ge', 'gi', 'gue', 'gui'],
    words: ['gente', 'página', 'Miguel', 'guiso', 'juguete', 'guía'],
    build: [
      { word: 'gente', parts: ['gen', 'te'], drawing: 'gente' },
      { word: 'guiso', parts: ['gui', 'so'], drawing: 'plato' },
    ],
    sentences: ['Mucha gente en la calle.', 'Miguel come guiso.'],
  },
  {
    id: 'rr',
    graphemes: ['rr'],
    show: ['rr'],
    name: 'la doble ere',
    intro: 'Esta es la doble ere: dos eres juntas que suenan fuerte. Es la de arroz.',
    keys: [{ letter: 'rr', word: 'arroz', drawing: 'arroz' }],
    syllables: ['rra', 'rre', 'rri', 'rro', 'rru'],
    words: ['arroz', 'perro', 'torre', 'carro', 'barrio', 'cerro'],
    build: [
      { word: 'arroz', parts: ['a', 'rroz'], drawing: 'arroz' },
      { word: 'perro', parts: ['pe', 'rro'] },
    ],
    sentences: ['Arroz con pollo.', 'Mi perro corre en el cerro.'],
  },
  {
    id: 'kwx',
    graphemes: ['k', 'w', 'x'],
    show: ['K k', 'W w', 'X x'],
    name: 'la ka, la doble ve y la equis',
    intro: 'Tres letras que llegaron de viaje y aparecen en la calle: la ka de kilo, la doble ve de wifi y la equis de taxi.',
    keys: [
      { letter: 'k', word: 'kilo', drawing: 'balanza' },
      { letter: 'w', word: 'wifi', drawing: 'celular' },
      { letter: 'x', word: 'taxi', drawing: 'taxi' },
    ],
    syllables: ['ka', 'ke', 'ki', 'ko', 'ku'],
    words: ['kilo', 'wifi', 'taxi', 'kiwi', 'éxito', 'Walter'],
    build: [
      { word: 'kilo', parts: ['ki', 'lo'], drawing: 'balanza' },
      { word: 'taxi', parts: ['ta', 'xi'], drawing: 'taxi' },
    ],
    sentences: ['Un kilo de papa, por favor.', 'Tomo un taxi a mi casa.'],
  },
  {
    id: 'trabadas-r',
    graphemes: ['pr', 'br', 'tr', 'dr', 'cr', 'gr', 'fr'],
    show: ['pr  br  tr', 'dr  cr  gr  fr'],
    name: 'las letras que van con la ere',
    intro: 'Hay letras que se juntan con la ere y se leen de un tirón: fru, tra, bra. Como en fruta.',
    keys: [{ letter: 'fr', word: 'fruta', drawing: 'fruta' }],
    syllables: ['pra', 'bra', 'tra', 'dra', 'cra', 'gra', 'fra'],
    words: ['fruta', 'tres', 'libro', 'grande', 'madre', 'padre'],
    build: [
      { word: 'fruta', parts: ['fru', 'ta'], drawing: 'fruta' },
      { word: 'libro', parts: ['li', 'bro'] },
    ],
    sentences: ['¡Muchas gracias!', 'Compro tres frutas.'],
  },
  {
    id: 'trabadas-l',
    graphemes: ['pl', 'bl', 'cl', 'fl', 'gl'],
    show: ['pl  bl  cl', 'fl  gl'],
    name: 'las letras que van con la ele',
    intro: 'Y estas se juntan con la ele: pla, cla, flo. Como en plátano. Con esta lección ya puedes leer de todo.',
    keys: [{ letter: 'pl', word: 'plátano', drawing: 'platano' }],
    syllables: ['pla', 'bla', 'cla', 'fla', 'gla'],
    words: ['plátano', 'plato', 'flor', 'choclo', 'pueblo', 'iglesia'],
    build: [
      { word: 'plato', parts: ['pla', 'to'], drawing: 'plato' },
      { word: 'choclo', parts: ['cho', 'clo'], drawing: 'choclo' },
    ],
    sentences: ['Un plato de choclo con queso.', 'Mi pueblo es bonito.'],
  },
] as const satisfies readonly LetterLesson[];

export const LETTER_LESSON_IDS = LETTER_LESSONS.map((lesson) => lesson.id) as [
  (typeof LETTER_LESSONS)[number]['id'],
  ...(typeof LETTER_LESSONS)[number]['id'][],
];
export type LetterLessonId = (typeof LETTER_LESSONS)[number]['id'];
