import { Ellipse, Path } from 'react-native-svg';
import { circle, line, rect, round, Shaded, Solid, sparkle, star, type Glyph } from './icon-kit';

/*
 * Los 24 temas de la hoja aprobada (destinos y contenidos), en su orden: fila
 * por fila, de izquierda a derecha. Cada uno, una silueta azul y dorada.
 */

const RING = 'rotate(-18 32 36)';
const TEETH = [0, 60, 120, 180, 240, 300];
/** Las monedas de abajo arriba: centro y altura de la cara. */
const COINS = [[30, 46], [34, 35], [31, 24]] as const;

export const DOMAIN_GLYPHS = {
  mundo: (p) => (
    <>
      <Path d="M4 36A28 9 0 0 1 60 36" transform={RING} {...line(p.accentShade, 6)} />
      <Solid d={circle(32, 34, 17)} fill={p.body} shade={p.shade} />
      <Path d="M4 36A28 9 0 0 0 60 36" transform={RING} {...line(p.accent, 6)} />
      <Path d={sparkle(53, 10, 6.5)} fill={p.soft} />
    </>
  ),
  casa: (p) => (
    <>
      <Solid d="M14 30L32 15L50 30V52Q50 56 46 56H18Q14 56 14 52Z" fill={p.body} shade={p.shade} join={3} />
      <Shaded fill={p.accent} shade={p.accentShade}>{(c) => <Path d="M8 31L32 11L56 31" {...line(c, 9)} />}</Shaded>
      <Path d={circle(32, 34, 4.5)} fill={p.detail} />
      <Path d="M26 56V48a6 6 0 0 1 12 0V56Z" fill={p.cut} />
    </>
  ),
  miniyo: (p) => (
    <>
      <Shaded fill={p.body} shade={p.shade}>
        {(c) => (
          <>
            <Path d="M23 37L12 31M41 37L52 31" {...line(c, 8)} />
            <Path d={rect(22, 45, 8, 13, 4)} fill={c} />
            <Path d={rect(34, 45, 8, 13, 4)} fill={c} />
            <Path d={rect(20, 31, 24, 19, 9)} fill={c} />
            <Path d={circle(32, 19, 13)} fill={c} />
          </>
        )}
      </Shaded>
      <Path d={`${circle(27.5, 18, 2.2)}${circle(36.5, 18, 2.2)}`} fill={p.detail} />
      <Path d="M28 23.5Q32 27 36 23.5" {...line(p.detail, 2.4)} />
      <Path d={star(32, 40, 6.5)} {...round(p.accent, 1.5)} />
    </>
  ),
  cuaderno: (p) => (
    <>
      <Solid d={rect(14, 7, 36, 50, 6)} fill={p.body} shade={p.shade} />
      <Path d={rect(14, 7, 9, 50, 5)} fill={p.shade} />
      <Path d={rect(28, 15, 14, 8, 2)} fill={p.detail} />
      <Path d={rect(42, 7, 5, 50, 1.5)} fill={p.accent} />
    </>
  ),
  objetivos: (p) => (
    <>
      <Solid d={circle(29, 35, 23)} fill={p.body} shade={p.shade} />
      <Path d={circle(29, 35, 16)} fill={p.detail} />
      <Path d={circle(29, 35, 10)} fill={p.body} />
      <Path d={circle(29, 35, 4.5)} fill={p.detail} />
      <Path d="M30 34L50 14" {...line(p.accent, 5)} />
      <Path d="M47 7L57 7L57 17Z" {...round(p.accent, 3)} />
    </>
  ),
  hitos: (p) => (
    <>
      <Solid d="M6 46a4 4 0 0 1 4-4H20V35a4 4 0 0 1 4-4H34V27a4 4 0 0 1 4-4H54a4 4 0 0 1 4 4V52a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4Z" fill={p.body} shade={p.shade} />
      <Path d={rect(46.5, 5, 3.5, 19, 1.75)} fill={p.accent} />
      <Path d="M50 5.5L60 10.5L50 15.5Z" {...round(p.accent, 2)} />
    </>
  ),
  ficha: (p) => (
    <>
      <Solid d={rect(11, 10, 42, 49, 7)} fill={p.body} shade={p.shade} />
      <Path d={rect(16, 17, 32, 37, 3)} fill={p.detail} />
      <Path d={rect(23, 5, 18, 12, 4)} fill={p.accent} />
      <Path d={circle(32, 28, 5.5)} fill={p.body} />
      <Path d="M22.5 42Q22.5 35 32 35Q41.5 35 41.5 42Z" fill={p.body} />
      <Path d={`${rect(22, 45, 20, 3.5, 1.75)}${rect(25, 50, 14, 3, 1.5)}`} fill={p.body} />
    </>
  ),
  alergias: (p) => (
    <>
      <Solid d={[circle(24, 41, 14), circle(39, 25, 12.5), 'M17.4 34.8L32.4 18.8L45.6 31.2L30.6 47.2Z']} fill={p.accent} shade={p.accentShade} />
      <Path d={`${circle(19, 44, 1.8)}${circle(27, 37, 1.8)}${circle(36, 28, 1.8)}`} fill={p.accentShade} />
      <Path d={circle(49, 15, 10)} fill={p.body} />
      <Path d={circle(49, 15, 7.5)} fill={p.detail} />
      <Path d={`${rect(47.6, 9.5, 2.8, 7.5, 1.4)}${circle(49, 20, 1.6)}`} fill={p.cut} />
    </>
  ),
  calendario: (p) => (
    <>
      <Solid d={rect(8, 12, 48, 46, 7)} fill={p.body} shade={p.shade} />
      <Path d={rect(13, 24, 38, 29, 3)} fill={p.detail} />
      <Path d={[17, 28, 39].flatMap((x) => [28, 39].map((y) => rect(x, y, 8, 7, 2))).join('')} fill={p.body} />
      <Path d={rect(39, 39, 8, 7, 2)} fill={p.accent} />
      <Path d={`${rect(19, 6, 5, 11, 2.5)}${rect(40, 6, 5, 11, 2.5)}`} fill={p.accent} />
    </>
  ),
  movimiento: (p) => (
    <>
      <Path d="M5 27H11M2 35H10M5 43H11" {...line(p.soft, 4.5)} />
      <Solid d="M16 47Q15 33 21 27Q25 23 29 28L35 36Q45 38 53 41Q60 44 60 50H16Z" fill={p.body} shade={p.shade} join={3} />
      <Path d={rect(14, 47, 48, 8, 4)} fill={p.soft} />
      <Path d="M28 33L34 29M33 39L39 35" {...line(p.accent, 3.5)} />
    </>
  ),
  memoria: (p) => (
    <>
      <Solid
        d={['M31 14Q22 10 17 16Q9 18 10 27Q5 33 10 40Q9 49 18 51Q24 57 31 52Z', 'M35 14Q44 10 49 16Q57 18 56 27Q61 33 56 40Q57 49 48 51Q42 57 35 52Z']}
        fill={p.soft}
        shade={p.body}
      />
      <Path d="M22 21Q17 26 21 31M15 37Q21 38 22 45M27 29Q24 34 27 39M44 21Q49 26 45 31M51 37Q45 38 44 45M39 29Q42 34 39 39" {...line(p.body, 3)} />
      <Path d={sparkle(56, 8, 5.5)} fill={p.accent} />
    </>
  ),
  celular: (p) => (
    <>
      <Solid d={rect(17, 4, 30, 56, 8)} fill={p.body} shade={p.shade} />
      <Path d={rect(21, 11, 22, 40, 3)} fill={p.detail} />
      <Path d={rect(28, 6.5, 8, 2.5, 1.25)} fill={p.cut} />
      <Path d={rect(28, 54, 8, 2.5, 1.25)} fill={p.detail} />
      <Path d={circle(32, 31, 5)} fill={p.accent} />
      <Ellipse cx={32} cy={31} rx={10} ry={3} transform="rotate(-18 32 31)" {...line(p.accent, 2.2)} />
    </>
  ),
  musica: (p) => (
    <>
      <Solid d={[circle(18, 48, 8.5), circle(44, 44, 8.5), rect(21.5, 17, 5.5, 32, 2), rect(47.5, 13, 5.5, 32, 2)]} fill={p.body} shade={p.shade} />
      <Path d="M21.5 14L53 7V16L21.5 23Z" {...round(p.accent, 3)} />
    </>
  ),
  familia: (p) => (
    <>
      <Solid d="M32 52C12 41 5 29 10 19C15 10 27 10 32 18C37 10 49 10 54 19C59 29 52 41 32 52Z" fill={p.accent} shade={p.accentShade} />
      <Solid d={[circle(24, 30, 7.5), 'M10 57Q10 40 24 40Q38 40 38 57Z', circle(42, 38, 6), 'M31 58Q31 47 42 47Q53 47 53 58Z']} fill={p.body} shade={p.shade} />
    </>
  ),
  voz: (p) => (
    <>
      <Solid d={[rect(6.5, 25, 7, 14, 3.5), rect(17.5, 18, 7, 28, 3.5), rect(39.5, 18, 7, 28, 3.5), rect(50.5, 25, 7, 14, 3.5)]} fill={p.body} shade={p.shade} />
      <Solid d={rect(28.5, 9, 7, 46, 3.5)} fill={p.accent} shade={p.accentShade} />
    </>
  ),
  ajustes: (p) => (
    <>
      <Shaded fill={p.body} shade={p.shade}>
        {(c) => (
          <>
            <Path d={circle(32, 32, 17)} fill={c} />
            {TEETH.map((a) => <Path key={a} d={rect(27, 7, 10, 12, 3)} transform={`rotate(${a} 32 32)`} fill={c} />)}
          </>
        )}
      </Shaded>
      <Path d={circle(32, 32, 9)} fill={p.detail} />
      <Path d={circle(32, 32, 4.5)} fill={p.accent} />
    </>
  ),
  personas: (p) => (
    <>
      <Path d={`${circle(41, 22, 9.5)}M25 54Q25 36 41 36Q57 36 57 54Z`} fill={p.soft} />
      <Solid d={[circle(24, 27, 10), 'M7 57Q7 40 24 40Q41 40 41 57Z']} fill={p.body} shade={p.shade} />
    </>
  ),
  conversaciones: (p) => (
    <>
      <Solid d={[rect(5, 9, 34, 26, 10), 'M11 31L9 44L22 34Z']} fill={p.body} shade={p.shade} join={2} />
      <Solid d={[rect(24, 23, 35, 26, 10), 'M52 45L56 57L44 48Z']} fill={p.accent} shade={p.accentShade} join={2} />
      <Path d={`${circle(33.5, 36, 2.8)}${circle(41.5, 36, 2.8)}${circle(49.5, 36, 2.8)}`} fill={p.detail} />
    </>
  ),
  eventos: (p) => (
    <>
      <Path d={rect(12, 11, 40, 25, 5)} transform="rotate(-14 32 24)" fill={p.soft} />
      <Path d={rect(10, 17, 42, 26, 5)} transform="rotate(-6 32 30)" fill={p.soft} />
      <Solid d={rect(8, 25, 48, 29, 6)} fill={p.body} shade={p.shade} />
      <Path d={circle(19, 39.5, 4.5)} fill={p.accent} />
      <Path d={rect(28, 37, 20, 5, 2.5)} fill={p.detail} />
    </>
  ),
  trabajos: (p) => (
    <>
      <Path d="M23 19V14a5 5 0 0 1 5-5H36a5 5 0 0 1 5 5V19" {...line(p.accent, 5)} />
      <Solid d={rect(7, 18, 50, 38, 8)} fill={p.body} shade={p.shade} />
      <Path d="M8 30Q32 40 56 30" {...line(p.shade, 2.5)} />
      <Path d={rect(26, 29, 12, 10, 2.5)} fill={p.accent} />
    </>
  ),
  modelos: (p) => (
    <>
      <Solid d={sparkle(24, 37, 21)} fill={p.body} shade={p.shade} />
      <Path d={sparkle(47, 16, 11)} fill={p.accent} />
      <Path d={sparkle(51, 45, 7)} fill={p.soft} />
    </>
  ),
  latencia: (p) => (
    <>
      <Path d={rect(29.5, 8, 5, 6, 1)} fill={p.body} />
      <Path d={rect(26, 3, 12, 7, 2.5)} fill={p.accent} />
      <Solid d={circle(32, 36, 22)} fill={p.body} shade={p.shade} />
      <Path d={circle(32, 36, 15)} fill={p.detail} />
      <Path d="M32 36L39 27" {...line(p.accent, 4.5)} />
      <Path d={circle(32, 36, 3.5)} fill={p.accent} />
    </>
  ),
  costos: (p) => (
    <>
      {COINS.map(([cx, y]) => (
        <Coin key={y} cx={cx} y={y} body={p.body} face={p.accent} />
      ))}
    </>
  ),
  privacidad: (p) => (
    <>
      <Shaded fill={p.accent} shade={p.accentShade}>{(c) => <Path d="M21 31V22a11 11 0 0 1 22 0V31" {...line(c, 6.5)} />}</Shaded>
      <Solid d={rect(11, 28, 42, 30, 8)} fill={p.body} shade={p.shade} />
      <Path d={`${circle(32, 40, 5)}M34.5 42L35.5 51H28.5L29.5 42Z`} fill={p.detail} />
    </>
  ),
} satisfies Record<string, Glyph>;

/** Una moneda de costado: canto azul y cara dorada. */
function Coin({ cx, y, body, face }: { cx: number; y: number; body: string; face: string }) {
  return (
    <>
      <Path d={`M${cx - 20} ${y}V${y + 6}A20 7.5 0 0 0 ${cx + 20} ${y + 6}V${y}Z`} fill={body} />
      <Ellipse cx={cx} cy={y} rx={20} ry={7.5} fill={face} />
    </>
  );
}

export type DomainGlyphName = keyof typeof DOMAIN_GLYPHS;
