import { useIsFocused } from 'expo-router';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shadow, space } from '../../theme';
import { tonos } from '../../ui/adn/tokens';
import { Ribbon, Spine, usePinnedChrome } from './notebook-parts';
import { notebook } from './notebook-tokens';

/*
 * La hoja del cuaderno: una sola, enfocada (nunca un libro abierto a dos
 * páginas), sobre el ámbar del Cuaderno. La cabecera y los avisos quedan fijos y
 * lo largo se desplaza dentro de la hoja; con letra muy grande todo se desplaza
 * junto, para que lo fijo no se coma la pantalla.
 */

export function NotebookFrame({ header, notice, dialogOpen, onBack, scrollKey, topSignal, scrollRef, children }: {
  header: ReactNode;
  /** Recibo o aviso de guardado; null si no hay. */
  notice: ReactNode;
  dialogOpen: boolean;
  onBack: () => void;
  /** Cambia con la página: la hoja nueva empieza arriba. */
  scrollKey?: string;
  /** Cambia cuando llega un recibo o una duda: sin partes fijas, la hoja sube hasta el aviso. */
  topSignal: unknown;
  /** Para llevar la hoja hasta lo que pidió el asistente. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const pinned = usePinnedChrome();
  const own = useRef<ScrollViewInstance>(null);
  const scroll = scrollRef ?? own;

  useEffect(() => {
    if (!pinned && topSignal) scroll.current?.scrollTo({ y: 0, animated: !reduce });
  }, [pinned, topSignal, reduce]);

  // Volver del celular: con un diálogo abierto lo cierra el diálogo; si no, sale del cuaderno.
  useEffect(() => {
    if (!focused || dialogOpen || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [focused, dialogOpen, onBack]);

  const page = (
    <View style={styles.page}>
      {pinned && header ? <View style={styles.header}>{header}</View> : null}
      <ScrollView key={scrollKey} ref={scroll} style={styles.scroll} contentContainerStyle={styles.content}>
        {pinned || !header ? null : <View style={styles.headerFlow}>{header}</View>}
        {pinned ? null : notice}
        {children}
      </ScrollView>
      {pinned && notice ? <View style={styles.footer}>{notice}</View> : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      {/* ADN: el ámbar de la pestaña Cuaderno; la hoja con su lomo y su cinta es la forma propia del cuaderno. */}
      <LinearGradient colors={tonos.ambar.colores} style={StyleSheet.absoluteFill} />
      {/* Con un diálogo abierto, la hoja de atrás sale del lector y del teclado (en Android el diálogo ya es otra ventana). */}
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']} aria-hidden={dialogOpen} importantForAccessibility={dialogOpen ? 'no-hide-descendants' : 'auto'}>
        <Animated.View entering={reduce ? undefined : FadeIn.duration(240)} style={[styles.sheet, shadow.card]}>
          <Spine />
          {page}
          <Ribbon />
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tonos.ambar.colores[1] },
  safe: { flex: 1 },
  sheet: { flex: 1, flexDirection: 'row', marginHorizontal: 10, marginTop: 16, marginBottom: 10, backgroundColor: notebook.sheet, borderRadius: 30, borderBottomWidth: 7, borderBottomColor: '#D98A1F' },
  page: { flex: 1, minWidth: 0 },
  header: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: notebook.rule },
  headerFlow: { paddingBottom: space.sm, borderBottomWidth: 2, borderBottomColor: notebook.rule },
  scroll: { flex: 1 },
  content: { padding: 14, paddingBottom: space.xl, gap: space.md },
  footer: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderTopWidth: 2, borderTopColor: notebook.rule },
});
