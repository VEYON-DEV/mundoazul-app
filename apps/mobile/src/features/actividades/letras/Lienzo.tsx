import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedProps, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Polygon } from 'react-native-svg';
import { prefersReducedMotion } from '../../../lib/feedback';
import type { Glifo } from './glifos';
import { LETRAS } from './pizarra';
import type { GuiaTrazo, Punto, Tinta } from './trazo';

/*
 * El lienzo de la pizarra para trazar con el dedo. Dibuja la pauta de cuatro líneas, la letra
 * fantasma (gruesa y tenue), el punto de inicio numerado y la flecha de cada trazo, y la tinta
 * de tiza. Con `demostrar`, la letra se escribe sola en dorado, trazo por trazo.
 *
 * Coordenadas: las del glifo (ver glifos.ts). La pauta va de 0 a 3; se deja aire arriba para
 * tildes y virgulillas.
 */

/** Aire sobre la línea de mayúsculas (más si la letra lleva tilde) y bajo la de descendentes. */
const AIRE = 0.25;
const ABAJO = 3 + AIRE;
const AIRE_LADOS = 0.7;

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface Acciones {
  empezar(x: number, y: number): void;
  mover(x: number, y: number): void;
  soltar(): void;
}

export function Lienzo({
  glifo,
  guia,
  tinta,
  demostrar,
  acciones,
  etiqueta,
}: {
  glifo: Glifo;
  guia: readonly GuiaTrazo[];
  tinta: Tinta;
  demostrar: boolean;
  acciones: Acciones;
  /** Lo que se anuncia con el lector de pantalla («Traza la letra eme»). */
  etiqueta: string;
}) {
  // Ocupa todo el espacio que le dan y la letra crece hasta llenarlo.
  const [{ ancho, alto }, setTamano] = useState({ ancho: 0, alto: 0 });
  const arriba = useMemo(() => AIRE + Math.max(0, -Math.min(0, ...guia.flatMap((t) => t.puntos.map((p) => p.y)))), [guia]);
  const escala = ancho && alto ? Math.min(ancho / (glifo.ancho + AIRE_LADOS * 2), alto / (arriba + ABAJO)) : 0;
  const ox = (ancho - glifo.ancho * escala) / 2;
  const oy = arriba * escala + (alto - (arriba + ABAJO) * escala) / 2;

  // El PanResponder se crea una vez: lee la geometría y las acciones del último render.
  const vivo = useRef({ escala, ox, oy, acciones });
  vivo.current = { escala, ox, oy, acciones };
  const responder = useMemo(() => {
    const a = (x: number, y: number) => {
      const { escala: e, ox: x0, oy: y0 } = vivo.current;
      return [(x - x0) / e, (y - y0) / e] as const;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => vivo.current.acciones.empezar(...a(e.nativeEvent.locationX, e.nativeEvent.locationY)),
      onPanResponderMove: (e) => vivo.current.acciones.mover(...a(e.nativeEvent.locationX, e.nativeEvent.locationY)),
      onPanResponderRelease: () => vivo.current.acciones.soltar(),
      onPanResponderTerminate: () => vivo.current.acciones.soltar(),
    });
  }, []);

  const px = (p: Punto) => `${ox + p.x * escala},${oy + p.y * escala}`;
  return (
    <View
      style={s.lienzoLleno}
      onLayout={(e) => setTamano({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}
      accessible
      accessibilityLabel={etiqueta}
      accessibilityHint="Traza con el dedo sobre la letra"
      {...responder.panHandlers}
    >
      {escala ? (
        <Svg width={ancho} height={alto} pointerEvents="none">
          <Guia guia={guia} ancho={ancho} alto={alto} escala={escala} ox={ox} oy={oy} />
          {demostrar ? <Demostracion guia={guia} escala={escala} ox={ox} oy={oy} /> : null}
          {tinta.map((linea, i) =>
            linea.length === 1 ? (
              <Circle key={i} cx={ox + linea[0]!.x * escala} cy={oy + linea[0]!.y * escala} r={escala * 0.09} fill={LETRAS.tiza} />
            ) : (
              <Path key={i} d={`M${linea.map(px).join(' L')}`} stroke={LETRAS.tiza} strokeWidth={escala * 0.17} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.95} />
            ),
          )}
        </Svg>
      ) : null}
    </View>
  );
}

/** Lo que no cambia mientras se traza: pauta, letra fantasma, puntos de inicio y flechas. */
const Guia = memo(function Guia({ guia, ancho, alto, escala, ox, oy }: { guia: readonly GuiaTrazo[]; ancho: number; alto: number; escala: number; ox: number; oy: number }) {
  const x = (p: Punto) => ox + p.x * escala;
  const y = (p: Punto) => oy + p.y * escala;
  const puestos: (readonly [number, number])[] = [];
  return (
    <G>
      {[0, 1, 2, 3].map((linea) => (
        <Line
          key={linea}
          x1={8}
          x2={ancho - 8}
          y1={oy + linea * escala}
          y2={oy + linea * escala}
          stroke={linea === 2 ? 'rgba(247,243,230,0.55)' : LETRAS.tizaSuave}
          strokeWidth={linea === 2 ? 2.5 : 1.5}
          strokeDasharray={linea === 2 ? undefined : '8 8'}
        />
      ))}
      {guia.map((trazo, i) => (
        <Path key={`f${i}`} d={`M${trazo.puntos.map((p) => `${x(p)},${y(p)}`).join(' L')}`} stroke="rgba(247,243,230,0.2)" strokeWidth={escala * 0.34} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
      {guia.map((trazo, i) => (
        <Path key={`c${i}`} d={`M${trazo.puntos.map((p) => `${x(p)},${y(p)}`).join(' L')}`} stroke="rgba(247,243,230,0.45)" strokeWidth={2} strokeDasharray="5 7" strokeLinecap="round" fill="none" />
      ))}
      {guia.map((trazo, i) => {
        const [ix, iy] = [x(trazo.inicio), y(trazo.inicio)];
        const ang = Math.atan2(y(trazo.direccion) - iy, x(trazo.direccion) - ix);
        const r = Math.max(11, escala * 0.13);
        // Si dos trazos empiezan casi en el mismo punto (p, d, M), el número se corre a un lugar libre dentro del lienzo:
        // primero hacia atrás de su flecha, si no a un costado o abajo.
        const libre = ([cx, cy]: readonly [number, number]) => cx >= r && cx <= ancho - r && cy >= r && cy <= alto - r
          && puestos.every(([px, py]) => Math.hypot(px - cx, py - cy) >= r * 2.4);
        // Con aire entre los dos números, para que se lean por separado.
        const opciones = [ang + Math.PI, Math.PI, 0, Math.PI / 2].map((a) => [ix + Math.cos(a) * r * 2.7, iy + Math.sin(a) * r * 2.7] as const);
        const [nx, ny] = libre([ix, iy]) ? ([ix, iy] as const) : (opciones.find(libre) ?? opciones[0]!);
        const encima = nx !== ix || ny !== iy;
        puestos.push([nx, ny]);
        const punta = r * 2.1;
        const flecha = [
          [ix + Math.cos(ang) * (punta + 9), iy + Math.sin(ang) * (punta + 9)],
          [ix + Math.cos(ang + 2.5) * 7 + Math.cos(ang) * punta, iy + Math.sin(ang + 2.5) * 7 + Math.sin(ang) * punta],
          [ix + Math.cos(ang - 2.5) * 7 + Math.cos(ang) * punta, iy + Math.sin(ang - 2.5) * 7 + Math.sin(ang) * punta],
        ];
        return (
          <G key={`i${i}`}>
            {trazo.corto ? null : <Polygon points={flecha.map((p) => p.join(',')).join(' ')} fill={LETRAS.sol} />}
            {encima ? <Line x1={nx} y1={ny} x2={ix} y2={iy} stroke={LETRAS.sol} strokeWidth={3} /> : null}
            <Circle cx={nx} cy={ny} r={r} fill={LETRAS.sol} stroke="#7A5200" strokeWidth={1.5} />
            <NumeroTrazo n={i + 1} x={nx} y={ny} r={r} />
          </G>
        );
      })}
    </G>
  );
});

/** El número del trazo dentro de su punto de inicio, hecho con rayitas (sin fuentes en el SVG). */
function NumeroTrazo({ n, x, y, r }: { n: number; x: number; y: number; r: number }) {
  const h = r * 0.55;
  const w = r * 0.32;
  const DIGITOS: Record<number, string> = {
    1: `M${x - w * 0.4},${y - h * 0.5} L${x},${y - h} L${x},${y + h}`,
    2: `M${x - w},${y - h * 0.6} Q${x},${y - h * 1.3} ${x + w},${y - h * 0.5} Q${x + w},${y} ${x - w},${y + h} L${x + w},${y + h}`,
    3: `M${x - w},${y - h} L${x + w},${y - h} L${x},${y - h * 0.1} Q${x + w * 1.4},${y + h * 0.1} ${x + w * 0.6},${y + h * 0.8} Q${x},${y + h * 1.2} ${x - w},${y + h * 0.7}`,
    4: `M${x + w * 0.5},${y + h} L${x + w * 0.5},${y - h} L${x - w},${y + h * 0.35} L${x + w * 1.1},${y + h * 0.35}`,
  };
  const d = DIGITOS[n];
  return d ? <Path d={d} stroke="#3A2A00" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null;
}

/** La letra se escribe sola en dorado, un trazo tras otro, y vuelve a empezar. */
function Demostracion({ guia, escala, ox, oy }: { guia: readonly GuiaTrazo[]; escala: number; ox: number; oy: number }) {
  const trazos = useMemo(
    () =>
      guia.map((t) => {
        const pts = t.puntos.map((p) => [ox + p.x * escala, oy + p.y * escala] as const);
        const largo = pts.reduce((suma, p, i) => (i ? suma + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0), 0);
        return { d: `M${pts.map((p) => p.join(',')).join(' L')}`, largo: Math.max(largo, 1) };
      }),
    [guia, escala, ox, oy],
  );
  return (
    <G>
      {trazos.map((t, i) => (
        <TrazoDorado key={i} d={t.d} largo={t.largo} retraso={i * 900} total={trazos.length * 900 + 900} grosor={escala * 0.17} />
      ))}
    </G>
  );
}

function TrazoDorado({ d, largo, retraso, total, grosor }: { d: string; largo: number; retraso: number; total: number; grosor: number }) {
  const avance = useSharedValue(prefersReducedMotion() ? 1 : 0);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    avance.value = withRepeat(
      withSequence(withTiming(0, { duration: 0 }), withDelay(retraso, withTiming(1, { duration: 800 })), withDelay(Math.max(0, total - retraso - 800), withTiming(1, { duration: 0 }))),
      -1,
      false,
    );
    return () => cancelAnimation(avance);
  }, [avance, retraso, total]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: largo * (1 - avance.value) }));
  return <AnimatedPath d={d} stroke={LETRAS.sol} strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={`${largo} ${largo}`} animatedProps={props} />;
}

/** La firma: tinta libre sobre un renglón, en puntos de pantalla, sin guía ni revisión. Ocupa el espacio que le dan. */
export function Firma({ tinta, acciones }: { tinta: Tinta; acciones: Acciones }) {
  const [{ ancho, alto }, setTamano] = useState({ ancho: 0, alto: 0 });
  const vivo = useRef(acciones);
  vivo.current = acciones;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => vivo.current.empezar(e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderMove: (e) => vivo.current.mover(e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderRelease: () => vivo.current.soltar(),
        onPanResponderTerminate: () => vivo.current.soltar(),
      }),
    [],
  );
  const renglon = alto * 0.72;
  return (
    <View
      style={s.firma}
      onLayout={(e) => setTamano({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}
      accessible
      accessibilityLabel="Firma aquí con tu dedo"
      {...responder.panHandlers}
    >
      {ancho && alto ? (
        <Svg width={ancho} height={alto} pointerEvents="none">
          <Line x1={16} x2={ancho - 16} y1={renglon} y2={renglon} stroke="rgba(247,243,230,0.55)" strokeWidth={2.5} />
          <Path d={`M22,${renglon - 26} l14,14 m0,-14 l-14,14`} stroke={LETRAS.sol} strokeWidth={3} strokeLinecap="round" />
          {tinta.map((linea, i) =>
            linea.length === 1 ? (
              <Circle key={i} cx={linea[0]!.x} cy={linea[0]!.y} r={4} fill={LETRAS.tiza} />
            ) : (
              <Path key={i} d={`M${linea.map((p) => `${p.x},${p.y}`).join(' L')}`} stroke={LETRAS.tiza} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ),
          )}
        </Svg>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  firma: { flex: 1, width: '100%', minHeight: 140 },
  lienzoLleno: { flex: 1, width: '100%', minHeight: 200 },
});
