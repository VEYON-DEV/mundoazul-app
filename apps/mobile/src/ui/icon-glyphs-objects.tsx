import { Ellipse, Path } from 'react-native-svg';
import { circle, line, rect, round, Shaded, Solid, sparkle, type Glyph } from './icon-kit';

/*
 * Los objetos de cada día (estudio del personaje, actividades, avisos), con la
 * misma mano que la hoja aprobada: cuerpo azul con su sombra y detalles dorados.
 */

/** La lupa de acercar y alejar; el + lleva además la barra vertical. */
const magnifier = (plus: boolean): Glyph => (p) => (
  <>
    <Path d="M41 41L55 55" {...line(p.accent, 9)} />
    <Solid d={circle(27, 27, 20)} fill={p.body} shade={p.shade} />
    <Path d={circle(27, 27, 13)} fill={p.detail} />
    <Path d={`${rect(19.5, 24.5, 15, 5, 2.5)}${plus ? rect(24.5, 19.5, 5, 15, 2.5) : ''}`} fill={p.body} />
  </>
);

export const OBJECT_GLYPHS = {
  /** El lápiz de escribir: cuerpo azul en diagonal, punta de madera y borrador dorado. */
  lapiz: (p) => (
    <>
      <Solid d="M15 39L41 13L51 23L25 49Z" fill={p.body} shade={p.shade} />
      <Path d="M15 39L25 49L8 56Z" fill={p.detail} />
      <Path d="M11.6 49.4L14.6 52.4L8 56Z" fill={p.shade} />
      <Path d="M41 13L45 9Q47 7 49 9L55 15Q57 17 55 19L51 23Z" fill={p.accent} />
      <Path d="M38.5 15.5L48.5 25.5" {...line(p.accentShade, 3)} />
    </>
  ),
  camara: (p) => (
    <>
      <Solid d={[rect(20, 12, 18, 11, 4), rect(6, 19, 52, 36, 9)]} fill={p.body} shade={p.shade} />
      <Path d={rect(45, 24, 7, 4.5, 2.25)} fill={p.accent} />
      <Path d={circle(32, 37, 13)} fill={p.detail} />
      <Path d={circle(32, 37, 8.5)} fill={p.cut} />
      <Path d={circle(29, 34, 2.5)} fill={p.detail} />
    </>
  ),
  mano: (p) => (
    <Shaded fill={p.body} shade={p.shade}>
      {(c) => (
        <>
          <Path d="M19 44L8 32" {...line(c, 9)} />
          <Path d={[rect(15, 15, 8.5, 26, 4.25), rect(24, 8, 8.5, 30, 4.25), rect(33, 9, 8.5, 29, 4.25), rect(42, 15, 8, 24, 4), rect(15, 28, 35, 27, 11)].join('')} fill={c} />
        </>
      )}
    </Shaded>
  ),
  /** Invertida, una cara azul se perdería en el fondo azul: va blanca, con el pelo dorado. */
  cara: (p) => (
    <>
      <Solid d={circle(32, 32, 26)} fill={p.body} shade={p.shade} />
      <Path d={circle(32, 36, 16)} fill={p.inverted ? p.body : p.detail} />
      <Path d="M16 35Q15 17 32 17Q49 17 48 35Q45 27 38 26Q32 31 23 28Q19 30 16 35Z" fill={p.inverted ? p.accent : p.cut} />
      <Path d={`${circle(26.5, 38, 2.3)}${circle(37.5, 38, 2.3)}`} fill={p.cut} />
      <Path d="M27 44Q32 48 37 44" {...line(p.cut, 2.6)} />
    </>
  ),
  cabello: (p) => (
    <>
      <Solid d="M9 42Q7 13 32 10Q57 13 55 42Q55 53 46 55Q47 41 42 31Q33 37 21 33Q18 43 18 55Q9 53 9 42Z" fill={p.body} shade={p.shade} />
      <Path d="M20 20Q28 14 39 16" {...line(p.soft, 3.5)} />
    </>
  ),
  ropa: (p) => (
    <>
      <Solid d="M22 9Q32 16 42 9L55 16Q58 18 56.5 21L51 31L45 28V53a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3V28L13 31L7.5 21Q6 18 9 16Z" fill={p.body} shade={p.shade} join={2} />
      <Path d="M24 10Q32 17.5 40 10M8.5 22.5L13.5 30.5M55.5 22.5L50.5 30.5" {...line(p.accent, 4)} />
    </>
  ),
  extras: (p) => (
    <>
      <Solid d={['M17 43Q17 19 32 19Q47 19 47 43Z', 'M5 44a27 8 0 1 1 54 0a27 8 0 1 1-54 0Z']} fill={p.body} shade={p.shade} />
      <Path d={rect(17, 35, 30, 6, 1)} fill={p.accent} />
      <Path d="M34 38L26 33V43ZM34 38L42 33V43Z" {...round(p.accent, 2)} />
      <Path d={circle(34, 38, 2.6)} fill={p.accentShade} />
    </>
  ),
  portal: (p) => (
    <>
      <Solid d={['M12 53V28a20 20 0 0 1 40 0V53Z', rect(7, 51, 50, 7, 3.5)]} fill={p.body} shade={p.shade} />
      <Path d="M18 51V29a14 14 0 0 1 28 0V51Z" fill={p.cut} />
      <Path d="M18 51Q32 38 46 51Z" fill={p.accent} />
      <Path d={sparkle(27, 28, 4.5)} fill={p.accent} />
      <Path d={sparkle(38, 36, 3)} fill={p.detail} />
    </>
  ),
  borrar: (p) => (
    <>
      <Path d="M25 13V10a3 3 0 0 1 3-3H36a3 3 0 0 1 3 3V13" {...line(p.accent, 4)} />
      <Solid d={rect(9, 12, 46, 8, 4)} fill={p.accent} shade={p.accentShade} />
      <Solid d="M13 22H51L47 54a5 5 0 0 1-5 4.5H22a5 5 0 0 1-5-4.5Z" fill={p.body} shade={p.shade} />
      <Path d={[22.5, 29.75, 37].map((x) => rect(x, 28, 4.5, 23, 2.25)).join('')} fill={p.detail} />
    </>
  ),
  alerta: (p) => (
    <>
      <Solid d="M32 7L59 53H5Z" fill={p.body} shade={p.shade} join={7} />
      <Path d="M32 18L50 48H14Z" {...round(p.accent, 4)} />
      <Path d={`${rect(29.25, 26, 5.5, 13, 2.75)}${circle(32, 44, 3)}`} fill={p.cut} />
    </>
  ),
  info: (p) => (
    <>
      <Solid d={circle(32, 32, 25)} fill={p.body} shade={p.shade} />
      <Path d={`${circle(32, 19.5, 4.2)}${rect(28, 27, 8, 21, 4)}`} fill={p.detail} />
    </>
  ),
  arbol: (p) => (
    <>
      <Solid d={[circle(22, 27, 12), circle(34, 20, 14), circle(45, 30, 11), circle(32, 34, 11)]} fill={p.body} shade={p.shade} />
      <Path d={rect(28, 36, 8, 21, 3.5)} fill={p.accent} />
      <Path d="M32 42L23 34M32 40L41 32" {...line(p.accent, 4.5)} />
    </>
  ),
  hoja: (p) => (
    <>
      <Solid d="M9 55Q6 20 37 10Q48 7 57 7Q58 40 37 51Q22 58 9 55Z" fill={p.body} shade={p.shade} />
      <Path d="M13 51Q30 36 49 15" {...line(p.accent, 3.5)} />
      <Path d="M27 39L25 29M35 32L45 31" {...line(p.accent, 3)} />
    </>
  ),
  corazon: (p) => (
    <>
      <Solid d="M32 57C10 44 3 31 8 20C13 9 27 9 32 18C37 9 51 9 56 20C61 31 54 44 32 57Z" fill={p.body} shade={p.shade} />
      <Path d={circle(19, 22, 4)} fill={p.soft} />
    </>
  ),
  faro: (p) => (
    <>
      <Path d="M24 16L7 10V24ZM40 16L57 10V24Z" {...round(p.accent, 2)} />
      <Solid d={['M24 54L27 23H37L40 54Z', rect(15, 51, 34, 7, 3.5)]} fill={p.body} shade={p.shade} join={2} />
      <Path d="M26.2 32H37.8L38.4 38H25.6ZM25.1 43H38.9L39.5 49H24.5Z" fill={p.detail} />
      <Path d={rect(25, 13, 14, 10, 2.5)} fill={p.accent} />
      <Path d="M23 14L32 5L41 14Z" {...round(p.body, 2)} />
    </>
  ),
  llave: (p) => (
    <>
      <Shaded fill={p.accent} shade={p.accentShade}>
        {(c) => (
          <>
            <Path d="M29 30L53 54M43 44L49 38M50 51L55 46" {...line(c, 8)} />
            <Path d={circle(21, 22, 14)} fill={c} />
          </>
        )}
      </Shaded>
      <Path d={circle(19, 20, 5)} fill={p.body} />
    </>
  ),
  cuerpo: (p) => (
    <Shaded fill={p.body} shade={p.shade}>
      {(c) => (
        <>
          <Path d="M23.5 24L17 39M40.5 24L47 39" {...line(c, 7)} />
          <Path d={[circle(32, 11, 7.5), rect(22, 20, 20, 20, 6), rect(23, 36, 8, 22, 4), rect(33, 36, 8, 22, 4)].join('')} fill={c} />
        </>
      )}
    </Shaded>
  ),
  zapato: (p) => (
    <>
      <Solid d="M7 47V34Q7 28 13 28H23Q27 28 29.5 31.5L35 37Q46 38 54 41Q60 43 60 47Z" fill={p.body} shade={p.shade} join={2} />
      <Path d={rect(5, 45, 57, 8, 4)} fill={p.shade} />
      <Path d="M27 35L31 32M30.5 39.5L34.5 36.5" {...line(p.accent, 3.5)} />
    </>
  ),
  dado: (p) => (
    <>
      <Solid d={rect(8, 10, 46, 46, 11)} fill={p.body} shade={p.shade} />
      <Path d={`${circle(20, 22, 4)}${circle(31, 33, 4)}${circle(42, 44, 4)}`} fill={p.detail} />
    </>
  ),
  foto: (p) => (
    <>
      <Solid d={rect(6, 11, 52, 42, 8)} fill={p.body} shade={p.shade} />
      <Path d={rect(11, 16, 42, 32, 4)} fill={p.soft} />
      <Path d="M11 48V44L24 30L33 39L40 32L53 46V48Z" fill={p.cut} />
      <Path d={circle(42, 24, 5)} fill={p.accent} />
    </>
  ),
  ojo: (p) => (
    <>
      <Solid d="M3 32Q32 2 61 32Q32 62 3 32Z" fill={p.body} shade={p.shade} />
      <Path d="M10 32Q32 10 54 32Q32 54 10 32Z" fill={p.detail} />
      <Path d={circle(32, 32, 11)} fill={p.body} />
      <Path d={circle(32, 32, 5)} fill={p.cut} />
      <Path d={circle(35.5, 28.5, 2.4)} fill={p.detail} />
    </>
  ),
  boca: (p) => (
    <>
      <Solid d={['M5 31Q14 17 25 20Q32 24 39 20Q50 17 59 31Z', 'M5 31Q32 59 59 31Z']} fill={p.body} shade={p.shade} />
      <Path d="M12 32Q32 44 52 32Q32 36 12 32Z" fill={p.detail} />
    </>
  ),
  energia: (p) => (
    <>
      <Solid d="M32 3L51 19L46 46L32 61L18 46L13 19Z" fill={p.body} shade={p.shade} join={2} />
      <Path d="M13 19L32 3L32 24Z" fill={p.soft} />
      <Path d="M13 19L32 24L51 19M32 24V61M18 46L32 24L46 46" {...line(p.detail, 2.4)} />
      <Path d={sparkle(25, 17, 4)} fill={p.accent} />
    </>
  ),
  lista: (p) => (
    <>
      <Solid d={rect(9, 6, 46, 52, 8)} fill={p.body} shade={p.shade} />
      <Path d={rect(14, 11, 36, 42, 4)} fill={p.detail} />
      <Path d="M19 21L22.5 24.5L28 18M19 32L22.5 35.5L28 29M19 43L22.5 46.5L28 40" {...line(p.accent, 3.2)} />
      <Path d={[19, 30, 41].map((y) => rect(32, y, 13, 4.5, 2.25)).join('')} fill={p.body} />
    </>
  ),
  vaso: (p) => (
    <>
      <Solid d="M14 7H50L46 55a4 4 0 0 1-4 3.5H22a4 4 0 0 1-4-3.5Z" fill={p.soft} shade={p.body} />
      <Path d="M16.2 27H47.8L45.6 53a3 3 0 0 1-3 2.5H21.4a3 3 0 0 1-3-2.5Z" fill={p.body} />
      <Path d={rect(19, 10, 4, 13, 2)} fill={p.detail} />
    </>
  ),
  plato: (p) => (
    <>
      <Solid d={circle(32, 33, 17.5)} fill={p.body} shade={p.shade} />
      <Path d={circle(32, 33, 12)} fill={p.detail} />
      <Path d={circle(32, 33, 7)} fill={p.soft} />
      <Path d="M7 9V19M11 9V19M15 9V19" {...line(p.accent, 2.6)} />
      <Path d={`M5.7 18H16.3Q16 25 11 26Q6 25 5.7 18Z${rect(9.25, 24, 3.5, 31, 1.75)}${rect(51.25, 20, 3.5, 35, 1.75)}`} fill={p.accent} />
      <Ellipse cx={53} cy={15} rx={4.5} ry={7.5} fill={p.accent} />
    </>
  ),
  vista: (p) => (
    <>
      <Shaded fill={p.body} shade={p.shade}>
        {(c) => <Path d="M9 21V13a4 4 0 0 1 4-4H21M43 9H51a4 4 0 0 1 4 4V21M55 43V51a4 4 0 0 1-4 4H43M21 55H13a4 4 0 0 1-4-4V43" {...line(c, 6)} />}
      </Shaded>
      <Path d={`${circle(32, 25, 6)}M21 44Q21 33 32 33Q43 33 43 44Z`} fill={p.accent} />
    </>
  ),
  acercar: magnifier(true),
  alejar: magnifier(false),
  adn: (p) => (
    <>
      <Path d="M24 9H40M26 27H38M26 37H38M24 55H40" {...line(p.soft, 3.5)} />
      <Path d="M42 5C42 19 22 19 22 32C22 45 42 45 42 59" {...line(p.accent, 6)} />
      <Path d="M22 5C22 19 42 19 42 32C42 45 22 45 22 59" {...line(p.body, 6)} />
    </>
  ),
  /** Retroceso del teclado: borra la última cifra (no es la papelera de «borrar»). */
  retroceso: (p) => (
    <>
      <Solid d="M22 11H52a6 6 0 0 1 6 6V47a6 6 0 0 1-6 6H22L5 32Z" fill={p.body} shade={p.shade} join={4} />
      <Path d="M30 24L44 40M44 24L30 40" {...line(p.detail, 5.5)} />
    </>
  ),
} satisfies Record<string, Glyph>;

export type ObjectGlyphName = keyof typeof OBJECT_GLYPHS;
