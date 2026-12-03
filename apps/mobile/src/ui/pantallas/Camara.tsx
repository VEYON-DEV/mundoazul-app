import { CameraView } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import type { RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CompanionSpeech } from '../../features/juego/AvatarSpeech';
import { Icon } from '../icons';
import { aparecer, Boton, BotonChico, color, medida, Parrafo, sombra, subirHoja, Titulo, Volver } from '../adn';

/*
 * La cámara con tu personaje: lo que apuntas, a pantalla completa, y tu personaje abajo en su
 * circulito con «Hablar». Arriba solo «Cerrar» y «Escribir». Le hablas como siempre; al terminar,
 * el celular saca una foto fija de ese instante y tu personaje la mira solo si tu pregunta lo
 * necesita. Lo que conversan va en la tarjeta de siempre.
 */

export interface CamaraVistaProps {
  camara: RefObject<CameraView | null>;
  /** Tamaño de la foto fija («AnchoxAlto»); vacío o sin definir: el de siempre. */
  tamano?: string | undefined;
  enfocada: boolean;
  permiso: 'cargando' | 'si' | 'preguntar' | 'ajustes';
  alListo: () => void;
  permitir: () => void;
  abrirAjustes: () => void;
  escribir: () => void;
  cerrar: () => void;
}

const PISTA = 'Apunta a lo que quieras y pregúntame. Solo miro cuando me preguntas.';

export function CamaraVista(p: CamaraVistaProps) {
  const insets = useSafeAreaInsets();
  const viendo = p.permiso === 'si' && p.enfocada;
  return (
    <View style={styles.root}>
      {viendo ? (
        <CameraView ref={p.camara} style={StyleSheet.absoluteFill} facing="back" animateShutter={false} mute onCameraReady={p.alListo} {...(p.tamano ? { pictureSize: p.tamano } : {})} />
      ) : (
        <LinearGradient colors={['#1D4ED8', '#0C1E4A']} style={StyleSheet.absoluteFill} />
      )}
      {/* Velos arriba y abajo: lo de encima se lee sobre cualquier cosa que apuntes. */}
      <LinearGradient pointerEvents="none" colors={['rgba(5,14,36,0.55)', 'rgba(5,14,36,0)']} style={[styles.velo, { height: insets.top + 110 }]} />
      <LinearGradient pointerEvents="none" colors={['rgba(5,14,36,0)', 'rgba(5,14,36,0.5)']} style={[styles.velo, styles.veloAbajo, { height: insets.bottom + 200 }]} />

      <View style={[styles.arriba, { top: insets.top + medida.hueco }]} pointerEvents="box-none">
        <Volver texto="Cerrar" onPress={p.cerrar} />
        {viendo ? <BotonChico texto="Escribir" claro onPress={p.escribir} etiqueta="Escribirle a tu personaje en vez de hablar" /> : null}
      </View>

      {p.permiso === 'preguntar' || p.permiso === 'ajustes' ? (
        <Animated.View entering={subirHoja()} style={[styles.permiso, { marginTop: insets.top + 96 }]}>
          <View style={styles.permisoIcono}>
            <Icon name="camara" size={40} color={color.marca} />
          </View>
          <Titulo>Para mostrarme cosas, permite la cámara</Titulo>
          <Parrafo>Solo miro cuando me preguntas algo. Las fotos no se guardan.</Parrafo>
          {p.permiso === 'preguntar' ? (
            <Boton texto="Permitir la cámara" icono="camara" onPress={p.permitir} />
          ) : (
            <Boton texto="Abrir ajustes" icono="ajustes" onPress={p.abrirAjustes} etiqueta="Abrir los ajustes del celular para permitir la cámara" />
          )}
        </Animated.View>
      ) : null}

      <Animated.View entering={aparecer(260)} style={[styles.abajo, { paddingBottom: insets.bottom + medida.hueco }]} pointerEvents="box-none">
        <CompanionSpeech text={viendo ? PISTA : ''} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  velo: { position: 'absolute', left: 0, right: 0, top: 0 },
  veloAbajo: { top: undefined, bottom: 0 },
  arriba: { position: 'absolute', left: medida.margen, right: medida.margen, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 10 },
  permiso: { marginHorizontal: medida.margen, padding: 22, gap: 14, borderRadius: medida.radioTarjeta, backgroundColor: '#FFFFFF', ...sombra.tarjeta },
  permisoIcono: { width: 72, height: 72, borderRadius: 24, backgroundColor: color.niebla, alignItems: 'center', justifyContent: 'center' },
  abajo: { position: 'absolute', left: 12, right: 12, bottom: 0 },
});
