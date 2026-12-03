import { type ReactNode, type Ref, useEffect } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, type SharedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { prefersReducedMotion } from '../../../lib/feedback';
import { limaHour } from '../../../lib/lima-time';
import { colors, fonts, shadow, space, type } from '../../../theme';
import { Celebration } from '../../../ui/Celebration';

/*
 * Piezas comunes de la Ciudad Digital: el celular dibujado genérico de ¿Es una
 * estafa? (sin marcas ni logos de apps reales, con su encabezado y burbujas de
 * chat) y el marco de cada actividad con sus botones grandes abajo. Envía un
 * mensaje y Una foto para tu familia se hacen en el WhatsApp de verdad
 * (GuiaReal), no en este dibujo.
 */

/** Color de la isla (islands.ts) y tonos con buen contraste para texto y fondos. */
export const DIGITAL = {
  color: '#16A0B8',
  hondo: '#0B5F6E',
  suave: '#E3F5F8',
  fondo: '#EAF1F8',
} as const;

/** Hora de Lima para el celular dibujado ("9:05"). */
export function horaActual(): string {
  const h = limaHour();
  const hh = Math.floor(h);
  return `${hh}:${String(Math.floor((h - hh) * 60)).padStart(2, '0')}`;
}

/* ---------- Glifo que falta en ui/icons (mismo trazo) ---------- */

/** El auricular de una llamada entrante. */
function Auricular({ size, color, fill }: { size: number; color: string; fill: string }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Path d="M20 8 L28 9 L32 22 L25 27 Q29 37 38 40 L44 33 L56 37 L56 45 Q55 56 44 56 Q9 52 8 20 Q8 9 20 8 Z" fill={fill} stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/* ---------- Animaciones ---------- */

/**
 * Valor que va de 0 a 1 y vuelve: sin parar (veces < 0) o `veces` latidos.
 * Con movimiento reducido se queda quieto en 0.
 */
export function useLatido(activo: boolean, veces = -1, ms = 750): SharedValue<number> {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!activo || prefersReducedMotion()) {
      v.value = 0;
      return;
    }
    v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.quad) }), veces < 0 ? -1 : veces * 2, true);
    return () => cancelAnimation(v);
  }, [activo, veces, ms, v]);
  return v;
}

/* ---------- Celular dibujado ---------- */

export function Celular({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.celular, shadow.card, style]}>
      <View style={styles.pantalla}>
        <View style={styles.barra} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.barraHora}>{horaActual()}</Text>
          <View style={styles.camarita} />
          <View style={styles.barraIconos}>
            {[5, 8, 11, 14].map((h) => (
              <View key={h} style={[styles.senal, { height: h }]} />
            ))}
            <View style={styles.bateria}>
              <View style={styles.bateriaCarga} />
            </View>
          </View>
        </View>
        {children}
      </View>
    </View>
  );
}

/** Foto redonda de un contacto: una inicial o un glifo sobre su color. */
export function Avatar({ letra, glyph, color = DIGITAL.color, size = 40 }: { letra?: string; glyph?: 'llamada'; color?: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      {glyph ? <Auricular size={size * 0.62} color={colors.paper} fill="rgba(255,255,255,0.3)" /> : <Text style={[styles.avatarLetra, { fontSize: size * 0.44 }]}>{letra}</Text>}
    </View>
  );
}

/** Barra de arriba de una app de mensajes: flecha, contacto y una línea de detalle. */
export function Encabezado({ titulo, detalle, avatar, atras = true }: { titulo: ReactNode; detalle?: string; avatar?: ReactNode; atras?: boolean }) {
  return (
    <View style={styles.encabezado}>
      {atras ? (
        <Text style={styles.flecha} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          ‹
        </Text>
      ) : null}
      {avatar}
      <View style={{ flex: 1 }}>
        {typeof titulo === 'string' ? (
          <Text style={styles.encabezadoTitulo} numberOfLines={1} accessibilityRole="header">
            {titulo}
          </Text>
        ) : (
          titulo
        )}
        {detalle ? (
          <Text style={styles.encabezadoDetalle} numberOfLines={1}>
            {detalle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Burbuja de chat. `mia` va a la derecha, en celeste. */
export function Burbuja({
  mia,
  children,
  quien,
  hora,
  estado,
  etiqueta,
  sinFondo,
}: {
  mia?: boolean;
  children: ReactNode;
  quien?: string;
  hora?: string;
  estado?: string;
  /** Lo que lee el lector de pantalla cuando children no es texto. */
  etiqueta?: string;
  /** Para un emoji suelto, grande y sin globo. */
  sinFondo?: boolean;
}) {
  const texto = typeof children === 'string' ? children : etiqueta ?? '';
  return (
    <View style={[styles.burbujaFila, mia ? styles.derecha : styles.izquierda]}>
      <View
        style={[styles.burbuja, sinFondo ? styles.burbujaSinFondo : mia ? styles.burbujaMia : styles.burbujaSuya]}
        accessible
        accessibilityLabel={`${mia ? 'Tú' : quien ?? 'Mensaje'}: ${texto}${estado ? `. ${estado}` : ''}`}
      >
        {quien ? <Text style={styles.quien}>{quien}</Text> : null}
        {typeof children === 'string' ? <Text style={styles.burbujaTexto}>{children}</Text> : children}
        {hora || estado ? <Text style={styles.burbujaHora}>{[hora, estado].filter(Boolean).join('  ')}</Text> : null}
      </View>
    </View>
  );
}

/* ---------- Marco de la actividad ---------- */

/**
 * Contenido que se desplaza y las acciones fijas abajo (`pie`). `pieKey`
 * hace que las acciones nuevas entren con un rebote; `fiesta` lanza confeti.
 */
export function Marco({
  children,
  pie,
  pieKey,
  fiesta = 0,
  scroll = true,
  scrollRef,
}: {
  children: ReactNode;
  pie?: ReactNode;
  pieKey?: string;
  fiesta?: number;
  scroll?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
}) {
  return (
    <View style={styles.marco}>
      {scroll ? (
        <ScrollView ref={scrollRef} contentContainerStyle={styles.marcoContenido} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.marcoContenido, { flex: 1 }]}>{children}</View>
      )}
      {pie ? (
        <Animated.View key={pieKey} entering={FadeInDown.springify().damping(18)} style={styles.pie}>
          {pie}
        </Animated.View>
      ) : null}
      <Celebration burst={fiesta} />
    </View>
  );
}

const styles = StyleSheet.create({
  celular: { backgroundColor: '#1B2740', borderRadius: 30, padding: 5 },
  pantalla: { flex: 1, backgroundColor: DIGITAL.fondo, borderRadius: 26, overflow: 'hidden' },
  barra: {
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: colors.paper,
  },
  barraHora: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  camarita: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#1B2740' },
  barraIconos: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  senal: { width: 3, borderRadius: 1, backgroundColor: colors.ink },
  bateria: { width: 22, height: 11, borderRadius: 3, borderWidth: 1.5, borderColor: colors.ink, padding: 1, marginLeft: 5 },
  bateriaCarga: { flex: 1, width: '75%', borderRadius: 1, backgroundColor: colors.ink },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarLetra: { fontFamily: fonts.bold, color: colors.paper },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    backgroundColor: colors.paper,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  flecha: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 36, color: DIGITAL.hondo, marginTop: -4 },
  encabezadoTitulo: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, color: colors.ink },
  encabezadoDetalle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 20, color: colors.ink2 },
  burbujaFila: { flexDirection: 'row', paddingHorizontal: space.sm },
  derecha: { justifyContent: 'flex-end', paddingLeft: 16 },
  izquierda: { justifyContent: 'flex-start', paddingRight: 16 },
  burbuja: { borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, gap: 4, maxWidth: '100%' },
  burbujaMia: { backgroundColor: '#CDEFF5', borderBottomRightRadius: 6 },
  burbujaSuya: { backgroundColor: colors.paper, borderBottomLeftRadius: 6 },
  burbujaSinFondo: { paddingHorizontal: 4 },
  quien: { fontFamily: fonts.bold, fontSize: 16, color: DIGITAL.hondo },
  burbujaTexto: { ...type.body },
  burbujaHora: { fontFamily: fonts.body, fontSize: 14, color: colors.ink2, alignSelf: 'flex-end' },
  marco: { flex: 1 },
  marcoContenido: { gap: space.md, paddingBottom: space.sm, flexGrow: 1 },
  pie: { gap: space.sm, paddingTop: space.sm },
});
