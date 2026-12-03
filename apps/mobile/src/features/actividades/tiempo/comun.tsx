import { limaDate, nextYearly } from '@mundoazul/shared';
import { Children, isValidElement, type ReactNode, type RefObject, useEffect, useState } from 'react';
import { Keyboard, Platform, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { colors, fonts, radius, space, TOUCH, type } from '../../../theme';
import { Enlace } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { BigButton } from '../../../ui/kit';
import { PressableScale } from '../../../ui/motion';

/*
 * Piezas comunes de la Torre del Tiempo (Mis medicinas y Mi agenda): chips
 * grandes, la hora y la fecha dichas como se hablan en el Perú ("8:00 de la
 * mañana", "martes 28 de octubre") y un selector de hora sin relojitos nativos.
 */

/** Color de la isla (islands.ts) y tonos con buen contraste sobre blanco. */
export const TIEMPO = { color: '#5A66D6', hondo: '#2F3A9E', suave: '#ECEEFF', borde: '#CDD2F7' } as const;

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const pad = (n: number) => String(n).padStart(2, '0');
export const hhmm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
export const minutosDe = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Parte del día de una hora "HH:MM". */
export function parteDelDia(t: string): 'manana' | 'tarde' | 'noche' {
  const h = Number(t.slice(0, 2));
  return h >= 5 && h < 12 ? 'manana' : h >= 12 && h < 19 ? 'tarde' : 'noche';
}

/** "08:30" → "8:30 de la mañana"; "12:00" → "12:00 del mediodía". */
export function horaDicha(t: string): string {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const parte = h === 12 && m === '00' ? 'del mediodía' : h < 5 ? 'de la madrugada' : h < 12 ? 'de la mañana' : h < 19 ? 'de la tarde' : 'de la noche';
  return `${h12}:${m} ${parte}`;
}

/** Hora corta para un chip: "8:00" y debajo "mañana". */
export function horaCorta(t: string): { hora: string; parte: string } {
  const h = Number(t.slice(0, 2));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const parte = h === 12 && t.endsWith('00') ? 'mediodía' : h < 5 ? 'madrugada' : h < 12 ? 'mañana' : h < 19 ? 'tarde' : 'noche';
  return { hora: `${h12}:${t.slice(3, 5)}`, parte };
}

const fechaUTC = (ymd: string) => new Date(`${ymd}T12:00:00Z`);

/** "2026-10-28" → "martes 28 de octubre" (o "28 de octubre" sin el día de la semana). */
export function fechaDicha(ymd: string, conDia = true): string {
  const d = fechaUTC(ymd);
  const base = `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
  return conDia ? `${DIAS[d.getUTCDay()]} ${base}` : base;
}

export const hoy = () => limaDate();

/** Días desde hoy (en Lima) hasta una fecha "AAAA-MM-DD". */
export function diasHasta(ymd: string, desde = hoy()): number {
  return Math.round((fechaUTC(ymd).getTime() - fechaUTC(desde).getTime()) / 86_400_000);
}

/** Próxima vez que cae una fecha que se repite cada año (cumpleaños, aniversario). */
export const proximaVez = (ymd: string, desde = hoy()): string => nextYearly(ymd, desde);

/** "Hoy", "Mañana", "Pasado mañana", "En 5 días", "Hace 2 días". */
export function cuandoDicho(dias: number): string {
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  if (dias === 2) return 'Pasado mañana';
  if (dias < 0) return dias === -1 ? 'Fue ayer' : `Hace ${-dias} días`;
  return `En ${dias} días`;
}

export { enumerar } from '../../../lib/texto';


/* ---------- Diseño de pantalla ---------- */

/** Contenido que se desplaza y, abajo, los botones siempre a la vista. */
export function ConPie({ children, pie, scrollRef }: { children: ReactNode; pie?: ReactNode; scrollRef?: RefObject<ScrollViewInstance | null> }) {
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      {pie ? <View style={styles.pie}>{pie}</View> : null}
    </View>
  );
}

/** Desde la segunda pregunta: «Atrás» y «Cancelar» como enlaces, pegados al botón del pie. */
export function EnlacesPaso({ onAtras, onCancelar, desactivado = false }: { onAtras: () => void; onCancelar: () => void; desactivado?: boolean }) {
  return (
    <View style={styles.enlaces}>
      <Enlace texto="Atrás" etiqueta="Volver a la pregunta anterior" desactivado={desactivado} onPress={onAtras} />
      <Enlace texto="Cancelar" desactivado={desactivado} onPress={onCancelar} />
    </View>
  );
}

/** Si el teclado está abierto: mientras se escribe se pliega lo que no hace falta. */
export function useTeclado(): boolean {
  const [abierto, setAbierto] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const abre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setAbierto(true));
    const cierra = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setAbierto(false));
    return () => {
      abre.remove();
      cierra.remove();
    };
  }, []);
  return abierto;
}

/* ---------- Opción grande a lo ancho: dibujo y palabra ---------- */

/** La elegida va rellena de azul y con un check. */
export function Opcion({ dibujo, label, on, onPress }: { dibujo: ReactNode; label: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.opcion, on && styles.opcionOn]}
    >
      <View style={[styles.opcionFicha, on && styles.opcionFichaOn]}>{dibujo}</View>
      <Text style={[styles.opcionTexto, on && { color: colors.paper }]} numberOfLines={2}>
        {label}
      </Text>
      {on ? (
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <Icon name="check" size={30} color={colors.paper} />
        </Animated.View>
      ) : null}
    </PressableScale>
  );
}

/* ---------- Chips grandes ---------- */

export function Chips({ children }: { children: ReactNode }) {
  return <View style={styles.chips}>{children}</View>;
}

/** Opción grande que se marca al tocarla. `sub` va debajo, más chico ("mañana"). */
export function Chip({ label, sub, on, onPress, a11y }: { label: string; sub?: string; on: boolean; onPress: () => void; a11y?: string }) {
  return (
    <PressableScale
      scaleTo={0.94}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? (sub ? `${label}, ${sub}` : label)}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      {on ? (
        <Animated.View entering={ZoomIn.springify().damping(12)}>
          <Icon name="check" size={22} color={colors.paper} fill="transparent" />
        </Animated.View>
      ) : null}
      <View style={{ flexShrink: 1 }}>
        <Text style={[styles.chipText, on && { color: colors.paper }]}>{label}</Text>
        {sub ? <Text style={[styles.chipSub, on && { color: 'rgba(255,255,255,0.92)' }]}>{sub}</Text> : null}
      </View>
    </PressableScale>
  );
}

/* ---------- Rejilla: casillas iguales, todas a la vista ---------- */

/** Tres columnas por defecto (dos con letra grande); el ancho de cada casilla sale del ancho disponible. */
export function Rejilla({ children, columnas: pedidas = 3 }: { children: ReactNode; columnas?: number }) {
  const { fontScale } = useWindowDimensions();
  const columnas = fontScale >= 1.3 ? Math.min(2, pedidas) : pedidas;
  const [ancho, setAncho] = useState(0);
  const lado = ancho > 0 ? Math.floor((ancho - space.sm * (columnas - 1)) / columnas) : 0;
  return (
    <View style={styles.chips} onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
      {lado > 0
        ? Children.toArray(children).map((c, i) => (
            <View key={isValidElement(c) && c.key !== null ? c.key : i} style={{ width: lado }}>
              {c}
            </View>
          ))
        : null}
    </View>
  );
}

/** Casilla de la rejilla: la hora grande y debajo la parte del día ("mañana"), o una palabra. */
export function Casilla({ label, sub, on, onPress, a11y }: { label: string; sub?: string; on: boolean; onPress: () => void; a11y?: string }) {
  return (
    <PressableScale
      scaleTo={0.94}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? (sub ? `${label}, ${sub}` : label)}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, styles.casilla, on && styles.chipOn]}
    >
      <View style={styles.casillaFila}>
        {on ? (
          <Animated.View entering={ZoomIn.springify().damping(12)}>
            <Icon name="check" size={18} color={colors.paper} fill="transparent" />
          </Animated.View>
        ) : null}
        <Text style={[styles.chipText, styles.centrado, styles.casillaTexto, on && { color: colors.paper }]}>{label}</Text>
      </View>
      {sub ? (
        <Text style={[styles.chipSub, styles.centrado, on && { color: 'rgba(255,255,255,0.92)' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {sub}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/* ---------- Otra hora: botones grandes de más y menos ---------- */

function Ajuste({ label, signo, onPress }: { label: string; signo: '+' | '−'; onPress: () => void }) {
  return (
    <PressableScale scaleTo={0.9} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.ajuste}>
      <Text style={styles.ajusteText}>{signo}</Text>
    </PressableScale>
  );
}

/** Elegir una hora exacta con botones grandes (de 5 en 5 minutos). */
export function OtraHora({ inicial = '09:00', onListo, onCancelar }: { inicial?: string; onListo: (t: string) => void; onCancelar: () => void }) {
  const [h, setH] = useState(Number(inicial.slice(0, 2)));
  const [m, setM] = useState(Number(inicial.slice(3, 5)));
  const t = hhmm(h, m);
  const corta = horaCorta(t);
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.otra}>
      <View style={styles.otraFila}>
        <Ajuste label="Una hora menos" signo="−" onPress={() => setH((v) => (v + 23) % 24)} />
        <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLiveRegion="polite" accessibilityLabel={horaDicha(t)}>
          <Animated.Text key={t} entering={FadeIn.duration(160)} style={styles.otraHora}>
            {corta.hora}
          </Animated.Text>
          <Text style={type.label}>de la {corta.parte}</Text>
        </View>
        <Ajuste label="Una hora más" signo="+" onPress={() => setH((v) => (v + 1) % 24)} />
      </View>
      <View style={styles.otraFila}>
        <Ajuste label="Cinco minutos menos" signo="−" onPress={() => setM((v) => (v + 55) % 60)} />
        <Text style={[type.label, { flex: 1, textAlign: 'center' }]}>Minutos: {pad(m)}</Text>
        <Ajuste label="Cinco minutos más" signo="+" onPress={() => setM((v) => (v + 5) % 60)} />
      </View>
      <BigButton label={`Usar ${horaDicha(t)}`} icon="check" onPress={() => onListo(t)} />
      <BigButton label="Cancelar" kind="soft" onPress={onCancelar} />
    </Animated.View>
  );
}

/* ---------- Confirmar antes de borrar ---------- */

export function Confirmar({ pregunta, onSi, onNo, cargando }: { pregunta: string; onSi: () => void; onNo: () => void; cargando?: boolean }) {
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.confirmar} accessibilityLiveRegion="polite">
      <Text style={[type.label, { color: colors.error }]}>{pregunta}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <BigButton label="Sí, borrar" kind="danger" onPress={onSi} loading={cargando} style={{ flex: 1 }} />
        <BigButton label="No" kind="soft" onPress={onNo} style={{ flex: 1 }} />
      </View>
    </Animated.View>
  );
}

/** Botón chico (pero de 64 dp) para borrar algo de una lista. */
export function BotonBorrar({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale scaleTo={0.92} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.borrar}>
      <Icon name="borrar" size={26} color={colors.error} fill={colors.errorSoft} />
      <Text style={[type.label, { color: colors.error }]}>Borrar</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: space.md, paddingBottom: space.xs, flexGrow: 1 },
  pie: { gap: space.sm, paddingTop: space.sm },
  enlaces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.lg, marginTop: -6 },
  centrado: { textAlign: 'center' },
  // 56 dp: las cinco clases de cita caben a la vista junto con el pie.
  opcion: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 3,
    paddingLeft: 6,
    paddingRight: space.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: TIEMPO.borde,
    backgroundColor: colors.paper,
  },
  opcionOn: { backgroundColor: colors.azul, borderColor: colors.azul, borderBottomColor: '#12318F' },
  opcionFicha: { width: 42, height: 42, borderRadius: 13, backgroundColor: TIEMPO.suave, alignItems: 'center', justifyContent: 'center' },
  opcionFichaOn: { backgroundColor: '#EAF1FF' },
  opcionTexto: { flex: 1, fontFamily: fonts.display, fontSize: 22, lineHeight: 27, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: TIEMPO.borde,
    backgroundColor: colors.paper,
  },
  chipOn: { backgroundColor: TIEMPO.hondo, borderColor: TIEMPO.hondo, borderBottomColor: '#1C2470' },
  chipText: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25, color: colors.ink },
  chipSub: { fontFamily: fonts.body, fontSize: 17, lineHeight: 21, color: colors.ink2 },
  casilla: { flexGrow: 1, flexDirection: 'column', justifyContent: 'center', gap: 0, paddingHorizontal: 6, paddingVertical: 5, borderRadius: radius.md },
  casillaFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  casillaTexto: { flexShrink: 1 },
  otra: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: TIEMPO.suave, borderBottomWidth: 5, borderBottomColor: TIEMPO.borde },
  otraFila: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  otraHora: { fontFamily: fonts.display, fontSize: 44, lineHeight: 52, color: TIEMPO.hondo },
  ajuste: {
    width: TOUCH + 4,
    height: TOUCH + 4,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: TIEMPO.borde,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ajusteText: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42, color: TIEMPO.hondo },
  confirmar: { gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.errorSoft },
  borrar: {
    minHeight: TOUCH,
    minWidth: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: '#F3C4CB',
    backgroundColor: colors.paper,
  },
});
