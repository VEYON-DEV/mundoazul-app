import type { NotebookPage } from '@mundoazul/shared';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arriba, Boton, color, colorIsla, entrar, Ficha, Fila, Fondo, fuente, medida, Pagina, Seccion, sombra, Titulo, usePresion } from '../adn';
import { Icon, type IconName } from '../icons';

/*
 * Mi cuaderno (ámbar): lo tuyo, anotado y a la mano. La acción grande es dictar una nota; luego
 * hoy, cuatro cajones (medicinas, citas, notas, metas) y lo que tu personaje sabe de ti.
 */

export interface CuadernoVistaProps {
  energia: number | undefined;
  abrirTienda: () => void;
  dosisPendientes: number | undefined;
  abrir: (page: NotebookPage) => void;
  abrirMedicinas: () => void;
  abrirCitas: () => void;
  dictarNota: () => void;
}

const ROJO_MEDICINA = '#E25B6B';

export function CuadernoVista(p: CuadernoVistaProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const lado = (width - medida.margen * 2 - 12) / 2;
  const medicinas = p.dosisPendientes === undefined ? 'Tus pastillas' : p.dosisPendientes === 0 ? 'Nada pendiente' : p.dosisPendientes === 1 ? '1 pendiente hoy' : `${p.dosisPendientes} pendientes hoy`;
  return (
    <Fondo tono="ambar" tapa>
      <Arriba energia={p.energia} onEnergia={p.abrirTienda} />
      <Pagina arriba={insets.top + 84} abajo={130 + insets.bottom}>
        <View style={styles.cabeza}>
          <View style={{ flex: 1 }}>
            <Titulo sub="Lo tuyo, anotado y a la mano.">Mi cuaderno</Titulo>
          </View>
          <Animated.View entering={entrar(1)} style={styles.libreta} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="cuaderno" size={92} />
          </Animated.View>
        </View>

        <Animated.View entering={entrar(2)} style={{ marginTop: 18 }}>
          <Boton texto="Dictar una nota" icono="voz" onPress={p.dictarNota} pista="Dime lo que quieres anotar" />
        </Animated.View>

        <View style={{ marginTop: 16 }}>
          <Fila orden={3} icono="calendario" tinte={colorIsla('tiempo')} titulo="Hoy" detalle="Lo que tienes para hoy" onPress={() => p.abrir('today')} />
        </View>

        <View style={styles.cajones}>
          <Cajon orden={4} lado={lado} icono="corazon" tinte={ROJO_MEDICINA} titulo="Medicinas" detalle={medicinas} onPress={p.abrirMedicinas} />
          <Cajon orden={5} lado={lado} icono="calendario" tinte={colorIsla('tiempo')} titulo="Citas" detalle="Tu agenda" onPress={p.abrirCitas} />
          <Cajon orden={6} lado={lado} icono="hoja" tinte={colorIsla('ciudad')} titulo="Notas" detalle="Tus apuntes" onPress={() => p.abrir('notes')} />
          <Cajon orden={7} lado={lado} icono="objetivos" tinte={colorIsla('vida')} titulo="Metas" detalle="Tus planes" onPress={() => p.abrir('goals')} />
        </View>

        <Seccion>Lo que sé de ti</Seccion>
        <Fila orden={8} icono="ficha" tinte={color.marca} titulo="Mi ficha" detalle="Gustos, salud y familia" onPress={() => p.abrir('facts')} />
      </Pagina>
    </Fondo>
  );
}

function Cajon({ icono, tinte, titulo, detalle, onPress, lado, orden }: { icono: IconName; tinte: string; titulo: string; detalle: string; onPress: () => void; lado: number; orden: number }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.98 });
  return (
    <Animated.View entering={entrar(orden)} style={{ width: lado }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${titulo}. ${detalle}`}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          alTocar();
          onPress();
        }}
      >
        <Animated.View style={[styles.cajon, estilo]}>
          <Ficha icono={icono} tinte={tinte} tam={60} />
          <Text style={styles.cajonTitulo}>{titulo}</Text>
          <Text style={styles.cajonDetalle} numberOfLines={1}>
            {detalle}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  libreta: { transform: [{ rotate: '8deg' }], width: 112, height: 112, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' },
  cajones: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  cajon: { minHeight: 140, borderRadius: medida.radioTarjeta, backgroundColor: '#FFFFFF', padding: 14, gap: 6, borderBottomWidth: 5, borderBottomColor: 'rgba(14,27,61,0.08)', ...sombra.suave },
  cajonTitulo: { fontFamily: fuente.titulo, fontSize: 21, color: color.tinta, marginTop: 4 },
  cajonDetalle: { fontFamily: fuente.fuerte, fontSize: 16, color: color.tinta2 },
});
