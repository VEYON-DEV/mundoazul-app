import type { IslandId, SphereState } from '@mundoazul/shared';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Anillo, Arriba, color, colorIsla, entrar, Fondo, fuente, medida, Pagina, Premio, Seccion, Titulo, Volver } from '../adn';
import { Icon } from '../icons';

/*
 * Mis premios (noche azul): tu energía y tus días seguidos, tus esferas como anillos de color,
 * las misiones de la semana con su barra y los logros.
 */

type Meta = { id: string; title: string; goal: string; island: IslandId; target: number; credits: number; progress: number; done: boolean };

export interface PremiosVistaProps {
  energia: number;
  racha: number;
  esferas: readonly { id: IslandId; nombre: string; percent: number; estado: SphereState }[];
  misiones: readonly Meta[];
  logros: readonly Meta[];
  error: string | null;
  abrirTienda: () => void;
  volver: () => void;
}

export function PremiosVista(p: PremiosVistaProps) {
  const insets = useSafeAreaInsets();
  return (
    <Fondo tono="noche" tapa>
      <Arriba izquierda={<Volver onPress={p.volver} />} energia={p.energia} onEnergia={p.abrirTienda} />
      <Pagina arriba={insets.top + 84} abajo={40 + insets.bottom}>
        <Titulo tinta="#FFFFFF">Mis premios</Titulo>
        {p.error ? <Text style={styles.error}>{p.error}</Text> : null}
        <View style={styles.dos}>
          <Dato orden={1} titulo="Energía Azul" valor={String(p.energia)} icono="energia" />
          <Dato orden={2} titulo="Días seguidos" valor={String(p.racha)} icono="hitos" />
        </View>

        <Seccion tinta="#FFFFFF">Tus esferas</Seccion>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.esferas}>
          {p.esferas.map((e, k) => (
            <Animated.View key={e.id} entering={entrar(k + 3)} style={styles.esfera}>
              <Anillo valor={e.percent / 100} tinte={colorIsla(e.id)} pista="rgba(255,255,255,0.18)" texto={`${e.percent}%`} tintaTexto="#FFFFFF" tam={78} etiqueta={`${e.nombre}: ${e.percent} por ciento`} />
              <Text style={styles.esferaTexto} numberOfLines={2}>
                {e.nombre}
              </Text>
            </Animated.View>
          ))}
        </ScrollView>

        {p.misiones.length ? (
          <>
            <Seccion tinta="#FFFFFF">Misiones de la semana</Seccion>
            <View style={{ gap: 12 }}>
              {p.misiones.map((m, k) => (
                <TarjetaMeta key={m.id} meta={m} orden={k + 4} />
              ))}
            </View>
          </>
        ) : null}

        {p.logros.length ? (
          <>
            <Seccion tinta="#FFFFFF" extra={`${p.logros.filter((l) => l.done).length} de ${p.logros.length}`}>
              Logros
            </Seccion>
            <View style={{ gap: 12 }}>
              {p.logros.map((m, k) => (
                <TarjetaMeta key={m.id} meta={m} orden={k + 6} />
              ))}
            </View>
          </>
        ) : null}
      </Pagina>
    </Fondo>
  );
}

function Dato({ titulo, valor, icono, orden }: { titulo: string; valor: string; icono: 'energia' | 'hitos'; orden: number }) {
  return (
    <Animated.View entering={entrar(orden)} style={styles.dato} accessible accessibilityLabel={`${titulo}: ${valor}`}>
      <Text style={styles.datoTitulo}>{titulo}</Text>
      <View style={styles.datoFila}>
        <Icon name={icono} size={34} color="#FFFFFF" />
        <Text style={styles.datoValor}>{valor}</Text>
      </View>
    </Animated.View>
  );
}

function TarjetaMeta({ meta, orden }: { meta: Meta; orden: number }) {
  const tinte = colorIsla(meta.island);
  const k = Math.max(0, Math.min(1, meta.target ? meta.progress / meta.target : 0));
  return (
    <Animated.View entering={entrar(orden)} style={[styles.meta, meta.done && styles.metaHecha]} accessible accessibilityLabel={`${meta.title}. ${meta.goal}. ${meta.progress} de ${meta.target}${meta.done ? '. Lograda' : ''}`}>
      <View style={styles.metaArriba}>
        <Text style={styles.metaTitulo} numberOfLines={2}>
          {meta.title}
        </Text>
        {meta.done ? <Icon name="check" size={30} color={color.ok} /> : <Premio valor={meta.credits} />}
      </View>
      <Text style={styles.metaTexto}>
        {meta.goal} · {Math.min(meta.progress, meta.target)} de {meta.target}
      </Text>
      <View style={styles.barra}>
        <View style={[styles.barraLlena, { width: `${k * 100}%`, backgroundColor: meta.done ? color.ok : tinte }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dos: { flexDirection: 'row', gap: 12, marginTop: 16 },
  dato: { flex: 1, borderRadius: 24, padding: 14, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)' },
  datoTitulo: { fontFamily: fuente.fuerte, fontSize: 16, color: '#FFFFFF', opacity: 0.9 },
  datoFila: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  datoValor: { fontFamily: fuente.titulo, fontSize: 38, lineHeight: 42, color: '#FFFFFF' },
  esferas: { gap: 10, paddingVertical: 4, paddingHorizontal: 2 },
  esfera: { width: 88, alignItems: 'center', gap: 6 },
  esferaTexto: { fontFamily: fuente.titulo, fontSize: 15, lineHeight: 18, color: '#FFFFFF', textAlign: 'center' },
  meta: { backgroundColor: '#FFFFFF', borderRadius: medida.radioFila, paddingVertical: 14, paddingHorizontal: 16 },
  metaHecha: { opacity: 0.8 },
  metaArriba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metaTitulo: { flex: 1, fontFamily: fuente.titulo, fontSize: 20, lineHeight: 24, color: color.tinta },
  metaTexto: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 22, color: color.tinta2, marginTop: 2 },
  barra: { height: 12, borderRadius: 6, backgroundColor: color.niebla, marginTop: 10, overflow: 'hidden' },
  barraLlena: { height: 12, borderRadius: 6 },
  error: { fontFamily: fuente.fuerte, fontSize: 18, color: '#FFFFFF', backgroundColor: color.peligro, borderRadius: 16, padding: 12, marginTop: 12 },
});
