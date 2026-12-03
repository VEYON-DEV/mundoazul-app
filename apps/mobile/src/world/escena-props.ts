import * as THREE from 'three';

/*
 * Utilería de vóxel de las escenas (tu personaje haciendo lo de cada isla): mesa, cartas de
 * memoria, celular, reloj despertador y plato. Son grupos chicos de cajas con el material mate
 * de la app; no traen lógica ni texturas de lienzo, así que sirven igual en nativo y en web.
 * Las medidas están en metros del mundo (tu personaje mide ~1,3).
 */

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

function box(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, extra?: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.Mesh(UNIT, mat(color, extra));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Mesa de madera con mantel; el tablero queda en y = h. */
export function voxTable(w = 0.86, d = 0.56, h = 0.4): THREE.Group {
  const g = new THREE.Group();
  box(g, w, 0.045, d, '#B9814E', 0, h - 0.022, 0);
  box(g, w - 0.04, 0.02, d - 0.04, '#F3E3C4', 0, h + 0.006, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.05, h - 0.04, 0.05, '#8E5D35', x * (w / 2 - 0.06), (h - 0.04) / 2, z * (d / 2 - 0.06));
  return g;
}

/** Carta de memoria: dorso morado o, volteada, cara blanca con un limón. */
export function voxCard(faceUp = false): THREE.Group {
  const g = new THREE.Group();
  const f = new THREE.Group();
  g.add(f);
  box(f, 0.1, 0.008, 0.135, '#7C5CE0', 0, 0.004, 0);
  box(f, 0.05, 0.003, 0.05, '#B7A6F2', 0, 0.0095, 0);
  box(f, 0.1, 0.004, 0.135, '#FFFFFF', 0, -0.002, 0);
  box(f, 0.05, 0.004, 0.05, '#8BD15A', 0, -0.006, 0, { emissive: '#4C9A2A', emissiveIntensity: 0.15 });
  if (faceUp) f.rotation.z = Math.PI;
  return g;
}

/** Celular en la mano: cuerpo oscuro y una pantalla de WhatsApp hecha de planos de color. */
export function voxPhone(): THREE.Group {
  const g = new THREE.Group();
  box(g, 0.085, 0.165, 0.014, '#1D2433', 0, 0, 0);
  const screen = (w: number, h: number, color: string, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    m.position.set(x, y, 0.0076 + 0.0002 * g.children.length);
    g.add(m);
  };
  screen(0.075, 0.148, '#ECE5DD', 0, 0);
  screen(0.075, 0.02, '#1F8F5F', 0, 0.064);
  screen(0.05, 0.03, '#FFFFFF', -0.008, 0.03);
  screen(0.05, 0.022, '#DCF8C6', 0.008, -0.004);
  return g;
}

/** Reloj despertador con campanas; `hora` en horas (0..12, con fracción). */
export function voxClock(r = 0.15, hora = 9.5): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const cyl = (rad: number, h: number, color: string, z: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28, 1), mat(color));
    m.rotation.x = Math.PI / 2;
    m.position.z = z;
    m.castShadow = true;
    body.add(m);
  };
  cyl(r, r * 0.42, '#E4572E', 0);
  cyl(r * 0.84, 0.02, '#FFF8EC', r * 0.21);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(body, i % 3 ? 0.009 : 0.015, i % 3 ? 0.02 : 0.03, 0.006, '#24345C', Math.sin(a) * r * 0.68, Math.cos(a) * r * 0.68, r * 0.225).rotation.z = -a;
  }
  const hand = (len: number, wid: number, color: string, angle: number) => {
    const p = new THREE.Group();
    p.position.z = r * 0.24;
    box(p, wid, len, 0.006, color, 0, len / 2, 0);
    p.rotation.z = angle;
    body.add(p);
  };
  hand(r * 0.42, 0.02, '#24345C', -(hora / 12) * Math.PI * 2);
  hand(r * 0.62, 0.013, '#E4572E', -(hora % 1) * Math.PI * 2);
  for (const side of [-1, 1]) {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#F2B233', { metalness: 0.3, roughness: 0.45 }));
    bell.position.set(side * r * 0.62, r * 0.86, 0);
    bell.rotation.z = -side * 0.55;
    body.add(bell);
    box(body, 0.025, r * 0.3, 0.025, '#24345C', side * r * 0.55, -r * 1.02, 0).rotation.z = side * 0.4;
  }
  box(body, 0.015, r * 0.2, 0.015, '#24345C', 0, r * 1.06, 0);
  return g;
}

const VERDES = ['#4FA34A', '#3E8E3C', '#5DBB63'] as const;

/** Plato balanceado (mitad verduras, un cuarto proteína, un cuarto granos) y un vaso de agua. */
export function voxMeal(): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.022, 32), mat('#FFFFFF', { roughness: 0.4 }));
  plate.position.y = 0.011;
  g.add(plate);
  const put = (x: number, z: number, s: number, color: string, h = 1) => box(g, s, s * h, s, color, x, 0.022 + (s * h) / 2, z);
  for (let i = 0; i < 9; i++) put(-0.07 + (i % 3) * 0.03, -0.05 + Math.floor(i / 3) * 0.033, 0.028, VERDES[i % 3] ?? '#4FA34A');
  for (let i = 0; i < 4; i++) put(-0.03 + i * 0.02, 0.06, 0.018, '#F28C28', 1.6);
  for (let i = 0; i < 2; i++) put(0.06 + i * 0.022, -0.03 + i * 0.03, 0.036, '#C98A4B', 0.6);
  for (let i = 0; i < 6; i++) put(0.045 + (i % 3) * 0.02, 0.04 + Math.floor(i / 3) * 0.02, 0.018, '#F6EEDB', 0.7);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 20, 1, true), mat('#DDEFFF', { transparent: true, opacity: 0.45, roughness: 0.1, side: THREE.DoubleSide }));
  glass.position.set(0.23, 0.055, -0.02);
  g.add(glass);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.028, 0.08, 20), mat('#7CC4F2', { roughness: 0.15, emissive: '#2E86C9', emissiveIntensity: 0.12 }));
  water.position.set(0.23, 0.042, -0.02);
  g.add(water);
  return g;
}

/** Mesa con cartas de memoria (algunas volteadas), delante de la silla. */
export function mesaDeCartas(): THREE.Group {
  const g = new THREE.Group();
  const table = voxTable();
  table.position.z = 0.62;
  g.add(table);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const card = voxCard((r + c) % 3 === 0);
      card.position.set(-0.18 + c * 0.12, 0.41, 0.46 + r * 0.155);
      g.add(card);
    }
  }
  return g;
}

/** Mesa con el plato saludable, delante de la silla. */
export function mesaConPlato(): THREE.Group {
  const g = new THREE.Group();
  const table = voxTable();
  table.position.z = 0.62;
  g.add(table);
  const meal = voxMeal();
  meal.position.set(-0.02, 0.41, 0.58);
  g.add(meal);
  return g;
}

/** Reloj grande de pie, a un costado de tu personaje. */
export function relojDePie(): THREE.Group {
  const g = new THREE.Group();
  const clock = voxClock(0.15, 9.5);
  clock.position.set(-0.42, 0.15 * 1.17, 0.3);
  clock.rotation.y = 0.3;
  g.add(clock);
  return g;
}

/** Letras de tiza de 3×5 (para la pizarra). */
const TIZA_LETRAS: Record<string, readonly string[]> = {
  A: ['..X..', '.X.X.', 'X...X', 'XXXXX', 'X...X', 'X...X'],
  a: ['.....', '.XXX.', '....X', '.XXXX', 'X...X', '.XXXX'],
};

/** Pizarra verde con marco de madera dorada sobre su caballete, con «Aa» escrito con tiza. */
export function voxPizarra(ancho = 0.62, alto = 0.46): THREE.Group {
  const g = new THREE.Group();
  const centro = 0.62 + alto / 2;
  for (const x of [-1, 1]) box(g, 0.04, centro + alto / 2 + 0.06, 0.04, '#8E5D35', x * (ancho / 2 - 0.05), (centro + alto / 2 + 0.06) / 2, 0).rotation.z = x * 0.06;
  box(g, 0.04, 0.9, 0.04, '#8E5D35', 0, 0.42, -0.2).rotation.x = -0.28;
  box(g, ancho, alto, 0.025, '#2F5A46', 0, centro, 0.03);
  for (const y of [-1, 1]) box(g, ancho + 0.05, 0.04, 0.04, '#E8B04A', 0, centro + y * (alto / 2), 0.04);
  for (const x of [-1, 1]) box(g, 0.04, alto + 0.05, 0.04, '#E8B04A', x * (ancho / 2), centro, 0.04);
  box(g, ancho * 0.7, 0.025, 0.06, '#C98F12', 0, centro - alto / 2 - 0.03, 0.06);
  box(g, 0.06, 0.015, 0.015, '#F4F1E6', 0.12, centro - alto / 2 - 0.008, 0.07);
  const px = 0.042;
  ['A', 'a'].forEach((letra, n) => {
    TIZA_LETRAS[letra]!.forEach((fila, j) => {
      for (let i = 0; i < fila.length; i++) {
        if (fila[i] !== 'X') continue;
        box(g, px * 0.92, px * 0.92, 0.008, '#F4F1E6', (n === 0 ? -0.14 : 0.14) + (i - (fila.length - 1) / 2) * px, centro + 0.12 - j * px, 0.047, { emissive: '#F4F1E6', emissiveIntensity: 0.12 });
      }
    });
  });
  return g;
}

/** Cuaderno abierto con renglones y un lápiz al lado. */
export function voxCuaderno(): THREE.Group {
  const g = new THREE.Group();
  for (const lado of [-1, 1]) {
    const hoja = new THREE.Group();
    hoja.position.x = lado * 0.07;
    hoja.rotation.z = -lado * 0.08;
    box(hoja, 0.13, 0.008, 0.18, '#FFFFFF', 0, 0.006, 0);
    for (let r = 0; r < 5; r++) box(hoja, 0.1, 0.002, 0.004, '#8FB4E8', 0, 0.011, -0.06 + r * 0.03);
    g.add(hoja);
  }
  box(g, 0.012, 0.01, 0.19, '#C2461F', 0, 0.004, 0);
  const lapiz = box(g, 0.014, 0.014, 0.15, '#F2B233', 0.2, 0.008, 0.02);
  lapiz.rotation.y = 0.5;
  box(g, 0.016, 0.016, 0.02, '#E5687A', 0.235, 0.008, -0.04).rotation.y = 0.5;
  return g;
}

/** Mesa con el cuaderno abierto, delante de la silla, y la pizarra a un costado. */
export function mesaDeLetras(): THREE.Group {
  const g = new THREE.Group();
  const table = voxTable();
  table.position.z = 0.62;
  g.add(table);
  const cuaderno = voxCuaderno();
  cuaderno.position.set(0, 0.41, 0.52);
  g.add(cuaderno);
  const pizarra = voxPizarra();
  pizarra.position.set(-0.82, 0, 0.32);
  pizarra.rotation.y = 0.55;
  g.add(pizarra);
  return g;
}
