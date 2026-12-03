import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../icons';
import { aparecer, bajar, bajarHoja, desaparecer, subirHoja } from './movimiento';
import { color, fuente, letra, medida, sombra } from './tokens';

/*
 * Hoja que sube desde abajo para confirmar algo (comprar, borrar) y el aviso que aparece arriba
 * un momento («Guardé tu nota»). Tocar fuera de la hoja la cierra.
 */

export function Hoja({
  visible,
  onCerrar,
  titulo,
  texto,
  arte,
  children,
}: {
  visible: boolean;
  onCerrar: () => void;
  titulo: string;
  texto?: string;
  /** Dibujo que asoma por encima de la hoja (p. ej. el objeto que vas a comprar). */
  arte?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible={visible} onRequestClose={onCerrar} statusBarTranslucent navigationBarTranslucent animationType="none">
      {visible ? (
        <View style={StyleSheet.absoluteFill}>
          <Animated.View entering={aparecer()} exiting={desaparecer()} style={styles.velo}>
            <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar" onPress={onCerrar} />
          </Animated.View>
          <Animated.View entering={subirHoja()} exiting={bajarHoja()} style={[styles.hoja, { paddingBottom: 24 + insets.bottom }]} accessibilityViewIsModal>
            {arte ? <View style={styles.arte}>{arte}</View> : null}
            <Text accessibilityRole="header" style={styles.titulo}>
              {titulo}
            </Text>
            {texto ? <Text style={styles.texto}>{texto}</Text> : null}
            <View style={{ gap: 12 }}>{children}</View>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  );
}

/** Aviso que baja, se queda ~2,4 s y se va. Cambiar `texto` lo vuelve a mostrar. */
export function Aviso({ texto, arriba = 84 }: { texto: string | null; arriba?: number }) {
  const [visible, setVisible] = useState<string | null>(texto);
  useEffect(() => {
    setVisible(texto);
    if (!texto) return;
    const t = setTimeout(() => setVisible(null), 2400);
    return () => clearTimeout(t);
  }, [texto]);
  if (!visible) return null;
  return (
    <Animated.View key={visible} entering={bajar()} exiting={desaparecer()} style={[styles.aviso, { top: arriba }]} accessibilityLiveRegion="polite" pointerEvents="none">
      <View style={styles.avisoVisto}>
        <Icon name="check" size={22} color={color.ok} />
      </View>
      <Text style={styles.avisoTexto}>{visible}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  velo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,14,40,0.55)' },
  hoja: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: medida.radioPanel,
    borderTopRightRadius: medida.radioPanel,
    paddingTop: 26,
    paddingHorizontal: 20,
    ...sombra.barra,
  },
  arte: { alignItems: 'center', marginTop: -96, marginBottom: 6 },
  titulo: { ...letra.subtitulo, color: color.tinta, textAlign: 'center' },
  texto: { ...letra.texto, color: color.tinta2, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  aviso: {
    position: 'absolute',
    left: medida.margen,
    right: medida.margen,
    zIndex: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: color.tinta,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    ...sombra.tarjeta,
  },
  avisoVisto: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  avisoTexto: { flex: 1, fontFamily: fuente.titulo, fontSize: 19, color: '#FFFFFF' },
});
