import type { IslandId } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CIELO } from '../../world/escena-encuadres';
import { Arriba, color, colorIsla, entrar, Fondo, fuente, medida, mezcla, Pagina, Seccion, usePresion } from '../adn';
import { Icon } from '../icons';
import { MiniPlanet } from '../MiniPlanet';

/*
 * Mundos: una columna de tarjetas anchas, una por isla despierta, con tu personaje en ella (su
 * captura) de borde a borde; el nombre y cuántas actividades tiene van sobre la imagen, en un
 * degradado del color de la isla, con una flecha. Las que aún duermen van aparte en «Pronto».
 */

type IslaFila = { id: IslandId; nombre: string; area: string; actividades: number };

export interface MundosVistaProps {
  energia: number | undefined;
  abrirTienda: () => void;
  islas: readonly IslaFila[];
  dormidas: readonly IslaFila[];
  abrir: (id: IslandId) => void;
  error: string | null;
  /** Tu personaje en esa isla (captura «ancha»). */
  carta?: (id: IslandId) => ReactNode;
}

export function MundosVista(p: MundosVistaProps) {
  const insets = useSafeAreaInsets();
  return (
    <Fondo tono="cielo" tapa>
      {/* El título va en la misma fila que la energía: arriba no queda espacio vacío. */}
      <Arriba
        energia={p.energia}
        onEnergia={p.abrirTienda}
        izquierda={
          <Text style={styles.titulo} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Tus mundos
          </Text>
        }
      />
      <Pagina arriba={insets.top + 78} abajo={130 + insets.bottom}>
        {p.error ? <Text style={styles.error}>{p.error}</Text> : null}
        <View style={styles.columna}>
          {p.islas.map((isla, k) => (
            <TarjetaIsla key={isla.id} isla={isla} orden={k + 1} onPress={() => p.abrir(isla.id)}>
              {p.carta?.(isla.id)}
            </TarjetaIsla>
          ))}
        </View>
        {p.dormidas.length ? (
          <>
            <Seccion tinta="#FFFFFF" extra="Se despiertan pronto">
              Pronto
            </Seccion>
            <View style={styles.pronto}>
              {p.dormidas.map((isla, k) => (
                <Animated.View key={isla.id} entering={entrar(p.islas.length + k + 1)} style={styles.dormida} accessible accessibilityLabel={`${isla.nombre}: todavía duerme`}>
                  <View style={{ opacity: 0.85 }}>
                    <MiniPlanet island={isla.id} color={colorIsla(isla.id)} percent={0} size={56} locked />
                  </View>
                  <Text style={styles.dormidaTexto} numberOfLines={2}>
                    {isla.nombre}
                  </Text>
                </Animated.View>
              ))}
            </View>
          </>
        ) : null}
      </Pagina>
    </Fondo>
  );
}

function TarjetaIsla({ isla, orden, onPress, children }: { isla: IslaFila; orden: number; onPress: () => void; children?: ReactNode }) {
  const tinte = colorIsla(isla.id);
  const [a, b] = CIELO[isla.id];
  const cuenta = isla.actividades === 0 ? 'Tu casa' : isla.actividades === 1 ? '1 actividad' : `${isla.actividades} actividades`;
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 5, achicar: 1 });
  return (
    <Animated.View entering={entrar(orden)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${isla.nombre}. ${cuenta}`}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          alTocar();
          onPress();
        }}
      >
        <View style={[styles.borde, { backgroundColor: mezcla(tinte, -0.38) }]} />
        <Animated.View style={[styles.tarjeta, { backgroundColor: tinte }, estilo]}>
          <LinearGradient colors={[a, b]} style={StyleSheet.absoluteFill} />
          {children ?? (
            <View style={styles.planeta}>
              <MiniPlanet island={isla.id} color={tinte} percent={0} size={92} />
            </View>
          )}
          {/* El nombre se lee sobre un degradado de la isla que sube desde abajo. */}
          <LinearGradient pointerEvents="none" colors={[mezcla(tinte, -0.1) + '00', mezcla(tinte, -0.1) + 'E6', mezcla(tinte, -0.25)]} locations={[0, 0.5, 1]} style={styles.velo} />
          <View style={styles.pie}>
            <View style={styles.textos}>
              <Text style={styles.nombre} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {isla.nombre}
              </Text>
              <Text style={styles.cuenta} numberOfLines={1}>
                {cuenta}
              </Text>
            </View>
            <View style={styles.flecha}>
              <Icon name="derecha" size={26} color={color.tinta} />
            </View>
          </View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  titulo: { flexShrink: 1, fontFamily: fuente.titulo, fontSize: 32, lineHeight: 38, color: '#FFFFFF', letterSpacing: -0.4 },
  columna: { gap: 18, marginTop: 4 },
  borde: { position: 'absolute', left: 0, right: 0, top: 7, bottom: -7, borderRadius: medida.radioTarjeta },
  tarjeta: { borderRadius: medida.radioTarjeta, overflow: 'hidden', aspectRatio: 360 / 202 },
  planeta: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  velo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '40%' },
  pie: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 16, paddingBottom: 14 },
  textos: { flex: 1, minWidth: 0 },
  nombre: { fontFamily: fuente.titulo, fontSize: 24, lineHeight: 28, color: '#FFFFFF', textShadowColor: 'rgba(10,28,68,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  cuenta: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: '#FFFFFF', opacity: 0.95 },
  flecha: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  pronto: { flexDirection: 'row', gap: 10 },
  dormida: { flex: 1, minHeight: 124, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  dormidaTexto: { fontFamily: fuente.fuerte, fontSize: 15, lineHeight: 18, color: '#FFFFFF', textAlign: 'center' },
  error: { marginTop: 12, fontFamily: fuente.fuerte, fontSize: 18, color: '#FFFFFF', backgroundColor: color.peligro, borderRadius: 16, padding: 12 },
});
