import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight, ZoomIn } from 'react-native-reanimated';
import { colors, fonts, radius, space, type } from '../../../theme';
import { Icon } from '../../../ui/icons';
import { PressableScale } from '../../../ui/motion';
import { fechaDicha, hoy, MESES, TIEMPO } from './comun';

/*
 * Calendario de un mes (sin el selector nativo, que es diminuto): flechas y días de 48 dp, el
 * mínimo de toque, para que el mes entero, aun de seis semanas, quepa a la vista junto con la
 * pregunta y el pie. La semana empieza en lunes, como en los calendarios del Perú.
 */

const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const CELDA = 48;
const GAP = 2;
const pad = (n: number) => String(n).padStart(2, '0');

function mover(mes: string, delta: number): string {
  const y = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7)) - 1 + delta;
  return `${y + Math.floor(m / 12)}-${pad((((m % 12) + 12) % 12) + 1)}`;
}

export function Calendario({ valor, onElegir, desde }: { valor: string | null; onElegir: (ymd: string) => void; desde?: string }) {
  const hoyStr = hoy();
  const [mes, setMes] = useState(() => (valor ?? hoyStr).slice(0, 7));
  const [ancho, setAncho] = useState(0);
  const dir = useRef<1 | -1>(1);

  const y = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const inicio = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const celdas: (number | null)[] = [...Array<null>(inicio).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  const lado = ancho > 0 ? Math.floor((ancho - GAP * 6) / 7) : 0;
  const puedeAtras = !desde || mes > desde.slice(0, 7);

  const cambiar = (d: 1 | -1) => {
    dir.current = d;
    setMes((v) => mover(v, d));
  };

  return (
    <View style={styles.calendario}>
      <View style={styles.cabecera}>
        <Flecha nombre="izquierda" label="Mes anterior" disabled={!puedeAtras} onPress={() => cambiar(-1)} />
        <Animated.Text
          key={mes}
          entering={FadeIn.duration(220)}
          style={styles.mes}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
        >
          {MESES[m - 1]!.charAt(0).toUpperCase() + MESES[m - 1]!.slice(1)} {y}
        </Animated.Text>
        <Flecha nombre="derecha" label="Mes siguiente" onPress={() => cambiar(1)} />
      </View>

      <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
        {lado > 0 ? (
          <>
            <View style={styles.fila} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {SEMANA.map((d, i) => (
                <Text key={i} style={[styles.diaSemana, { width: lado }, i >= 5 && { color: TIEMPO.color }]}>
                  {d}
                </Text>
              ))}
            </View>
            <Animated.View key={mes} entering={(dir.current === 1 ? FadeInRight : FadeInLeft).springify().damping(20)} style={[styles.fila, styles.rejilla]}>
              {celdas.map((dia, i) => {
                if (dia === null) return <View key={`v${i}`} style={{ width: lado, height: CELDA }} />;
                const ymd = `${mes}-${pad(dia)}`;
                const pasado = desde !== undefined && ymd < desde;
                const elegido = ymd === valor;
                const esHoy = ymd === hoyStr;
                return (
                  <PressableScale
                    key={ymd}
                    scaleTo={0.88}
                    disabled={pasado}
                    accessibilityRole="button"
                    accessibilityLabel={`${fechaDicha(ymd)}${esHoy ? ', hoy' : ''}`}
                    accessibilityState={{ selected: elegido, disabled: pasado }}
                    onPress={() => onElegir(ymd)}
                    style={[styles.dia, { width: lado }, esHoy && styles.diaHoy]}
                  >
                    {elegido ? <Animated.View entering={ZoomIn.springify().damping(12)} style={styles.diaElegido} /> : null}
                    <Text style={[styles.diaText, pasado && styles.diaPasado, elegido && { color: colors.paper }]}>{dia}</Text>
                  </PressableScale>
                );
              })}
            </Animated.View>
          </>
        ) : null}
      </View>
    </View>
  );
}

function Flecha({ nombre, label, onPress, disabled }: { nombre: 'izquierda' | 'derecha'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressableScale
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.flecha, disabled && { opacity: 0.35 }]}
    >
      <Icon name={nombre} size={28} color={TIEMPO.hondo} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  calendario: { gap: 4 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  mes: { ...type.title, flex: 1, textAlign: 'center', fontSize: 24 },
  flecha: {
    width: CELDA,
    height: CELDA,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: TIEMPO.borde,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  rejilla: { marginTop: GAP },
  diaSemana: { height: 20, fontFamily: fonts.bold, fontSize: 18, lineHeight: 20, textAlign: 'center', color: colors.ink2 },
  dia: { height: CELDA, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: TIEMPO.suave },
  diaHoy: { borderWidth: 2.5, borderColor: TIEMPO.color },
  diaElegido: { ...StyleSheet.absoluteFill, borderRadius: radius.sm, backgroundColor: TIEMPO.hondo },
  diaText: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  diaPasado: { color: '#A4AEC2' },
});
