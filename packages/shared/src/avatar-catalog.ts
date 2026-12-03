export interface Swatch {
  label: string;
  hex: string;
}

export const HEX_RE = /^#[0-9A-F]{6}$/;

/* ---------- Tonos sugeridos (el editor los muestra; se puede elegir cualquier otro) ---------- */

export const SKIN = {
  'piel-1': { label: 'Muy clara', hex: '#F8DDCB' },
  'piel-2': { label: 'Clara', hex: '#F2CDB0' },
  'piel-3': { label: 'Clara rosada', hex: '#EEC0A6' },
  'piel-4': { label: 'Trigueña clara', hex: '#E8B48F' },
  'piel-5': { label: 'Trigueña', hex: '#D9A07A' },
  'piel-6': { label: 'Canela', hex: '#C68A62' },
  'piel-7': { label: 'Canela oscura', hex: '#B57A53' },
  'piel-8': { label: 'Morena clara', hex: '#A86F4C' },
  'piel-9': { label: 'Morena', hex: '#8D5A3B' },
  'piel-10': { label: 'Morena oscura', hex: '#7A4B30' },
  'piel-11': { label: 'Muy morena', hex: '#6B4229' },
  'piel-12': { label: 'Ébano', hex: '#4E2F1E' },
} as const satisfies Record<string, Swatch>;

export const HAIR = {
  blanco: { label: 'Blanco', hex: '#F1F2F4' },
  canoso: { label: 'Canoso', hex: '#DADDE2' },
  gris: { label: 'Gris', hex: '#A3A7AE' },
  'sal-pimienta': { label: 'Sal y pimienta', hex: '#7C8088' },
  rubio: { label: 'Rubio', hex: '#D8B26E' },
  'castano-claro': { label: 'Castaño claro', hex: '#9A6A43' },
  castano: { label: 'Castaño', hex: '#6B4228' },
  negro: { label: 'Negro', hex: '#2B2321' },
  caoba: { label: 'Caoba', hex: '#7A2E2A' },
  cobrizo: { label: 'Cobrizo', hex: '#B5562E' },
  violeta: { label: 'Violeta', hex: '#8C6CB8' },
  azulado: { label: 'Azulado', hex: '#9FB6D9' },
} as const satisfies Record<string, Swatch>;

export const EYE = {
  negro: { label: 'Negros', hex: '#1B1B1B' },
  cafe: { label: 'Cafés', hex: '#4A2C1A' },
  miel: { label: 'Miel', hex: '#9A6A1F' },
  verde: { label: 'Verdes', hex: '#3E7A4A' },
  azul: { label: 'Azules', hex: '#3C6FB4' },
  gris: { label: 'Grises', hex: '#6E7A86' },
} as const satisfies Record<string, Swatch>;

export const CLOTH = {
  azul: { label: 'Azul', hex: '#3B6FD8' },
  celeste: { label: 'Celeste', hex: '#5DB7E8' },
  turquesa: { label: 'Turquesa', hex: '#1FA6A0' },
  verde: { label: 'Verde', hex: '#2E9E5B' },
  oliva: { label: 'Oliva', hex: '#7A8B3A' },
  amarillo: { label: 'Amarillo', hex: '#F2B233' },
  mostaza: { label: 'Mostaza', hex: '#C9962C' },
  naranja: { label: 'Naranja', hex: '#E8643C' },
  terracota: { label: 'Terracota', hex: '#B9583A' },
  rojo: { label: 'Rojo', hex: '#D64545' },
  vino: { label: 'Vino', hex: '#7E2440' },
  rosado: { label: 'Rosado', hex: '#E07AA0' },
  fucsia: { label: 'Fucsia', hex: '#C23A6B' },
  lila: { label: 'Lila', hex: '#A98BD8' },
  morado: { label: 'Morado', hex: '#6E4BC2' },
  crema: { label: 'Crema', hex: '#F1E6CF' },
  beige: { label: 'Beige', hex: '#D9C3A0' },
  cafe: { label: 'Café', hex: '#7A5136' },
  gris: { label: 'Gris', hex: '#8C95A6' },
  marino: { label: 'Azul marino', hex: '#2B3A55' },
  negro: { label: 'Negro', hex: '#2A2D34' },
  blanco: { label: 'Blanco', hex: '#F7F7F4' },
} as const satisfies Record<string, Swatch>;

export const FRAME = {
  cafe: { label: 'Carey', hex: '#7A4E2D' },
  negro: { label: 'Negro', hex: '#1B1B1B' },
  dorado: { label: 'Dorado', hex: '#C9A23A' },
  plateado: { label: 'Plateado', hex: '#B9C0CA' },
  rojo: { label: 'Rojo', hex: '#B83A3A' },
  azul: { label: 'Azul', hex: '#2E5BB8' },
} as const satisfies Record<string, Swatch>;

/** Degradados para "Más tonos": se toca cualquier punto de la barra. */
export const RAMPS = {
  piel: ['#FBE6D8', '#F2CDB0', '#E8B48F', '#D9A07A', '#C68A62', '#A86F4C', '#8D5A3B', '#6B4229', '#46291A'],
  cabello: ['#F4F4F2', '#D7DADF', '#A3A7AE', '#E9D3A1', '#C99A5B', '#9A6A43', '#6B4228', '#3A2A22', '#141111'],
  ojos: ['#6E7A86', '#3C6FB4', '#3E7A4A', '#9A6A1F', '#4A2C1A', '#1B1B1B'],
  ropa: ['#D64545', '#E8643C', '#F2B233', '#8DBF3A', '#2E9E5B', '#1FA6A0', '#3B9AD8', '#3B6FD8', '#6E4BC2', '#C23A6B', '#7E2440'],
  neutros: ['#FFFFFF', '#F1E6CF', '#D9C3A0', '#A08870', '#7A5136', '#8C95A6', '#4A5568', '#2B3A55', '#1F2228'],
} as const;

/* ---------- Formas y prendas (id → etiqueta) ---------- */

export const SHAPES = {
  faceShape: { redonda: 'Redonda', cuadrada: 'Cuadrada', ovalada: 'Ovalada', corazon: 'Corazón' },
  eyes: {
    normales: 'Normales',
    redondos: 'Redondos',
    almendrados: 'Almendrados',
    sonrientes: 'Sonrientes',
    serenos: 'Con párpado',
    caidos: 'Caídos',
  },
  lashes: { no: 'Sin pestañas', si: 'Con pestañas' },
  eyeBags: { no: 'Sin ojeras', si: 'Con ojeras' },
  brows: { rectas: 'Rectas', arqueadas: 'Arqueadas', caidas: 'Caídas', anguladas: 'En ángulo' },
  nose: { recta: 'Recta', respingada: 'Respingada', aguilena: 'Aguileña', redonda: 'Redondeada' },
  mouth: { sonrisa: 'Sonrisa', amplia: 'Sonrisa amplia', tranquila: 'Tranquila', risa: 'Risa' },
  lipstick: { no: 'Sin labial', rosado: 'Rosado', rojo: 'Rojo', coral: 'Coral', vino: 'Vino' },
  cheeks: { no: 'Sin rubor', rubor: 'Con rubor' },
  mark: { ninguno: 'Nada', lunar: 'Lunar', pecas: 'Pecas' },
  hairStyle: {
    corto: 'Corto',
    'raya-lado': 'Raya al costado',
    'peinado-atras': 'Hacia atrás',
    tupe: 'Tupé',
    flequillo: 'Con flequillo',
    ondulado: 'Ondulado',
    rizado: 'Rizado',
    permanente: 'Permanente',
    afro: 'Afro',
    'media-melena': 'Media melena',
    melena: 'Melena',
    'melena-larga': 'Melena larga',
    mono: 'Moño',
    recogido: 'Recogido bajo',
    cola: 'Cola',
    trenza: 'Trenza',
    entradas: 'Con entradas',
    calvicie: 'Calvo arriba',
    rapado: 'Rapado',
    calvo: 'Calvo',
  },
  facialHair: {
    ninguno: 'Nada',
    sombra: 'Barba de días',
    bigote: 'Bigote',
    'bigote-grueso': 'Bigote grueso',
    chivo: 'Chivo',
    candado: 'Candado',
    patillas: 'Patillas',
    'barba-corta': 'Barba corta',
    'barba-completa': 'Barba completa',
  },
  glasses: {
    ninguno: 'Sin lentes',
    finos: 'Marco fino',
    gruesos: 'Marco grueso',
    redondos: 'Redondos',
    lectura: 'De lectura',
    sol: 'De sol',
  },
  top: {
    camiseta: 'Polo',
    polo: 'Polo con cuello',
    camisa: 'Camisa',
    guayabera: 'Guayabera',
    blusa: 'Blusa',
    chompa: 'Chompa',
    'chompa-v': 'Chompa cuello V',
    cardigan: 'Cárdigan',
    casaca: 'Casaca',
    chaqueta: 'Casaca acolchada',
    saco: 'Saco',
    chaleco: 'Chaleco',
    poncho: 'Poncho',
    vestido: 'Vestido',
    mandil: 'Mandil',
    buzo: 'Polerón',
  },
  pattern: { liso: 'Liso', rayas: 'Rayas', cuadros: 'Cuadros', flores: 'Flores', puntos: 'Puntos', andino: 'Andino' },
  bottom: {
    pantalon: 'Pantalón',
    jean: 'Jean',
    buzo: 'Buzo',
    bermuda: 'Bermuda',
    falda: 'Falda',
    'falda-larga': 'Falda larga',
    pollera: 'Pollera',
  },
  shoes: { zapatos: 'Zapatos', mocasines: 'Mocasines', zapatillas: 'Zapatillas', sandalias: 'Sandalias', botas: 'Botas', pantuflas: 'Pantuflas' },
  hat: {
    ninguno: 'Nada',
    'sombrero-paja': 'Sombrero de paja',
    'sombrero-andino': 'Sombrero andino',
    'sombrero-ala': 'Sombrero de vestir',
    gorra: 'Gorra',
    boina: 'Boina',
    chullo: 'Chullo',
    'panuelo-cabeza': 'Pañuelo en la cabeza',
  },
  neck: { ninguno: 'Nada', bufanda: 'Bufanda', chal: 'Chal', perlas: 'Collar de perlas', collar: 'Collar', corbata: 'Corbata', panuelo: 'Pañuelo' },
  ears: { ninguno: 'Nada', perla: 'Perlas', oro: 'Dorados', argollas: 'Argollas' },
  wrist: { ninguno: 'Nada', reloj: 'Reloj', pulsera: 'Pulsera', ambos: 'Reloj y pulsera' },
  hand: { ninguno: 'Nada', baston: 'Bastón', bolso: 'Cartera', canasta: 'Canasta', libro: 'Libro' },
} as const;

/* ---------- Medidas por niveles (el valor del medio es lo normal) ---------- */

export interface LevelSpec {
  min: number;
  max: number;
  /** Una etiqueta por nivel, de menor a mayor. */
  labels: readonly string[];
}

const five = (a: string, b: string, c: string, d: string, e: string) => ({ min: -2, max: 2, labels: [a, b, c, d, e] });

export const LEVELS = {
  faceWidth: five('Muy angosta', 'Angosta', 'Normal', 'Ancha', 'Muy ancha'),
  faceLength: five('Muy corta', 'Corta', 'Normal', 'Larga', 'Muy larga'),
  wrinkles: { min: 0, max: 3, labels: ['Sin arrugas', 'Pocas', 'Varias', 'Muchas'] },
  earSize: five('Muy pequeñas', 'Pequeñas', 'Normales', 'Grandes', 'Muy grandes'),
  eyeSize: five('Muy pequeños', 'Pequeños', 'Normales', 'Grandes', 'Muy grandes'),
  eyeSpacing: five('Muy juntos', 'Juntos', 'Normal', 'Separados', 'Muy separados'),
  eyeHeight: five('Muy abajo', 'Abajo', 'Normal', 'Arriba', 'Muy arriba'),
  browThickness: five('Muy finas', 'Finas', 'Normales', 'Gruesas', 'Muy gruesas'),
  noseSize: five('Muy pequeña', 'Pequeña', 'Normal', 'Grande', 'Muy grande'),
  noseWidth: five('Muy angosta', 'Angosta', 'Normal', 'Ancha', 'Muy ancha'),
  mouthWidth: five('Muy pequeña', 'Pequeña', 'Normal', 'Ancha', 'Muy ancha'),
  lips: five('Muy delgados', 'Delgados', 'Normales', 'Gruesos', 'Muy gruesos'),
  hairGray: { min: 0, max: 3, labels: ['Sin canas', 'Algunas canas', 'Bastantes canas', 'Muchas canas'] },
  build: five('Muy delgada', 'Delgada', 'Media', 'Robusta', 'Muy robusta'),
  height: five('Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta'),
  belly: { min: 0, max: 2, labels: ['Sin barriga', 'Un poco', 'Bastante'] },
} as const satisfies Record<string, LevelSpec>;

/** Campos de color: tonos sugeridos y la barra de "Más tonos". */
export const COLOR_FIELDS = {
  skin: { presets: SKIN, ramp: RAMPS.piel },
  eyeColor: { presets: EYE, ramp: RAMPS.ojos },
  browColor: { presets: HAIR, ramp: RAMPS.cabello },
  hairColor: { presets: HAIR, ramp: RAMPS.cabello },
  beardColor: { presets: HAIR, ramp: RAMPS.cabello },
  glassesColor: { presets: FRAME, ramp: RAMPS.neutros },
  topColor: { presets: CLOTH, ramp: RAMPS.ropa },
  topColor2: { presets: CLOTH, ramp: RAMPS.ropa },
  bottomColor: { presets: CLOTH, ramp: RAMPS.neutros },
  shoesColor: { presets: CLOTH, ramp: RAMPS.neutros },
  /** Legacy projection only; v4 controls use independent slots. */
  accentColor: { presets: CLOTH, ramp: RAMPS.ropa },
  hatColor: { presets: CLOTH, ramp: RAMPS.ropa },
  hatColor2: { presets: CLOTH, ramp: RAMPS.ropa },
  neckColor: { presets: {...CLOTH,dorado:{label:'Dorado',hex:'#D4AF37'},perla:{label:'Perla',hex:'#FAFAF7'}}, ramp: RAMPS.ropa },
  earsColor: { presets: {...FRAME,dorado:{label:'Dorado',hex:'#D4AF37'},perla:{label:'Perla',hex:'#FAFAF7'}}, ramp: RAMPS.neutros },
  wristColor: { presets: {...FRAME,dorado:{label:'Dorado',hex:'#D4AF37'},perla:{label:'Perla',hex:'#FAFAF7'}}, ramp: RAMPS.neutros },
  handColor: { presets: {...CLOTH,madera:{label:'Madera',hex:'#6B4228'},mimbre:{label:'Mimbre',hex:'#A47A45'}}, ramp: RAMPS.ropa },
  hairTieColor: { presets: CLOTH, ramp: RAMPS.ropa },
  topTrimColor: { presets: CLOTH, ramp: RAMPS.ropa },
  bottomTrimColor: { presets: CLOTH, ramp: RAMPS.ropa },
  bottomColor2: { presets: CLOTH, ramp: RAMPS.ropa },
} as const satisfies Record<string, { presets: Record<string, Swatch>; ramp: readonly string[] }>;

/** Campos de forma/prenda y sus etiquetas. */
export const SHAPE_FIELDS = SHAPES;

/** Medidas por niveles y sus etiquetas. */
export const LEVEL_FIELDS = LEVELS;

