import type { IslandId, SphereState } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Anillo, bajar, color, Energia, fuente, medida, sombra, usePresion, Volver } from '../../../ui/adn';
import { Icon, type IconName } from '../../../ui/icons';
import { CassetteImage, type SceneMusic, useCassette } from '../../../ui/music-cassette';
import { MusicGlyph } from '../../../ui/music-glyphs';
import { ISLAND_ICON } from '../../../world/island-icons';

/*
 * Arriba del paseo, con el ADN: «Volver» y tu energía en sus píldoras, y debajo el nombre del
 * lugar en grande, en blanco sobre un velo suave para que se lea sobre cualquier cielo, con su
 * esfera al lado. A la derecha, una columna con lo que no es el paseo en sí (la música y tu ropa).
 * Nada más flota sobre el mundo: lo demás está en la tarjeta de abajo.
 */

const ESFERA: Record<SphereState, string> = {
  dormida: 'Esfera dormida',
  activa: 'Esfera activa',
  fortalecida: 'Esfera fortalecida',
  avanzada: 'Esfera avanzada',
  maestra: 'Esfera maestra',
};

export function PaseoArriba({
  isla,
  nombre,
  antetitulo,
  tinte,
  esfera,
  dormida,
  energia,
  onVolver,
  onEnergia,
  herramientas,
  debajo,
  onAlto,
}: {
  isla: IslandId;
  nombre: string;
  /** «Leer y escribir», «Isla 3 de 9»… */
  antetitulo: string;
  tinte: string;
  esfera: { state: SphereState; percent: number } | null;
  dormida: boolean;
  energia: number | undefined;
  onVolver: () => void;
  onEnergia: () => void;
  /** Los botones redondos de la derecha (música, ropa). */
  herramientas: ReactNode;
  /** Lo que se abre debajo del título (los controles de la música). */
  debajo?: ReactNode;
  /** Dónde termina lo de arriba (para que las marcas de la isla no se metan debajo). */
  onAlto: (alto: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const estado = esfera ? (dormida ? 'Esfera dormida' : `${ESFERA[esfera.state]} · ${esfera.percent} %`) : '';
  return (
    <View style={[s.arriba, { paddingTop: insets.top + 12 }]} pointerEvents="box-none" onLayout={(e) => onAlto(e.nativeEvent.layout.height)}>
      <LinearGradient pointerEvents="none" colors={['rgba(10,28,68,0.55)', 'rgba(10,28,68,0.22)', 'rgba(10,28,68,0)']} style={s.velo} />
      <View style={s.fila} pointerEvents="box-none">
        <Volver onPress={onVolver} />
        <Energia valor={energia} onPress={onEnergia} />
      </View>
      <View style={s.fila} pointerEvents="box-none">
        <Animated.View key={isla} entering={bajar(0)} style={s.titulo} accessible accessibilityRole="header" accessibilityLabel={[nombre, antetitulo, estado].filter(Boolean).join('. ')}>
          {esfera ? (
            <Anillo valor={dormida ? 0 : esfera.percent / 100} tinte={dormida ? '#AEB7C6' : tinte} tam={52} grosor={6} pista="rgba(255,255,255,0.35)">
              <View style={[s.centroEsfera, { backgroundColor: dormida ? '#AEB7C6' : tinte }]}>
                <Icon name={ISLAND_ICON[isla]} size={22} color="#FFFFFF" fill="rgba(255,255,255,0.3)" />
              </View>
            </Anillo>
          ) : (
            <View style={[s.centroEsfera, s.ciudad, { backgroundColor: tinte }]}>
              <Icon name={ISLAND_ICON[isla]} size={26} color="#FFFFFF" fill="rgba(255,255,255,0.3)" />
            </View>
          )}
          <View style={s.textos}>
            {/* La esfera se ve en el anillo; su estado lo dice el lector de pantalla. */}
            <Text style={s.antetitulo} numberOfLines={1}>
              {antetitulo}
            </Text>
            <Text style={s.nombre} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
              {nombre}
            </Text>
          </View>
        </Animated.View>
        <View style={s.herramientas} pointerEvents="box-none">
          {herramientas}
        </View>
      </View>
      {debajo}
    </View>
  );
}

/** Botón redondo de vidrio claro sobre el mundo (música, ropa): 60 dp, se hunde al tocarlo. */
export function BotonRedondo({ icono, etiqueta, pista, onPress, activo, children }: { icono?: IconName; etiqueta: string; pista?: string; onPress: () => void; activo?: boolean; children?: ReactNode }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 2, achicar: 0.92 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={pista}
      accessibilityState={activo === undefined ? undefined : { expanded: activo }}
      hitSlop={6}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[s.redondo, activo && s.redondoActivo, estilo]}>{children ?? (icono ? <Icon name={icono} size={30} /> : null)}</Animated.View>
    </Pressable>
  );
}

/** La música de la escena en su botón redondo: el casete de la canción que suena (apagado y con la nota tachada en pausa). */
export function BotonMusica({ music, abierta, onPress }: { music: SceneMusic; abierta: boolean; onPress: () => void }) {
  const uri = useCassette(music.trackId);
  return (
    <BotonRedondo
      etiqueta={`Música: ${music.title}, de ${music.artist}. ${music.enabled ? 'Sonando' : 'En pausa'}`}
      pista={abierta ? 'Cierra los controles de la música' : 'Abre los controles de la música y las canciones'}
      activo={abierta}
      onPress={onPress}
    >
      <CassetteImage uri={uri} width={44} dim={!music.enabled} lifted />
      {music.enabled ? null : (
        <View style={s.notaApagada} pointerEvents="none">
          <MusicGlyph name="nota-apagada" size={14} color={color.marcaHonda} />
        </View>
      )}
    </BotonRedondo>
  );
}

const s = StyleSheet.create({
  notaApagada: { position: 'absolute', right: 4, bottom: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...sombra.suave },
  arriba: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: medida.margen, paddingBottom: 10, gap: 12 },
  velo: { position: 'absolute', top: 0, left: 0, right: 0, height: '130%' },
  fila: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  titulo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  centroEsfera: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  ciudad: { width: 48, height: 48, borderRadius: 16, borderWidth: 3, borderColor: '#FFFFFF' },
  textos: { flex: 1, minWidth: 0 },
  antetitulo: {
    fontFamily: fuente.fuerte,
    fontSize: 17,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.95)',
    textShadowColor: 'rgba(10,28,68,0.6)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
  nombre: {
    fontFamily: fuente.titulo,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.4,
    color: '#FFFFFF',
    textShadowColor: 'rgba(10,28,68,0.65)',
    textShadowRadius: 10,
    textShadowOffset: { width: 0, height: 2 },
  },
  herramientas: { gap: 10, alignItems: 'flex-end' },
  redondo: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center', ...sombra.suave },
  redondoActivo: { backgroundColor: color.marcaClara, borderWidth: 3, borderColor: color.marca },
});
