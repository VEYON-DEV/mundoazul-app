import type { ActivityId, IslandId } from '@mundoazul/shared';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arriba, Boton, Cabecera, colorIsla, entrar, Fila, fuente, medida, mezcla, Panel, Pila, Premio, SobreEscena, textoSobreIsla, Titulo, Volver } from '../adn';
import type { IconName } from '../icons';
import Animated, { useSharedValue } from 'react-native-reanimated';

/*
 * Una isla: tu personaje haciendo lo suyo en ella (escena viva) y, en la lámina de su color, sus
 * actividades. «Pasear por la isla» abre el mundo 3D de siempre.
 */

export interface IslaVistaProps {
  isla: { id: IslandId; name: string; area: string; estado: 'abierta' | 'dormida' } | null;
  actividades: readonly { id: ActivityId; titulo: string; minutos: number; energia: number; hechaHoy: boolean; icono: IconName }[];
  energia: number | undefined;
  abrirTienda: () => void;
  volver: () => void;
  empezar: (id: ActivityId) => void;
  pasear: () => void;
  escena?: ReactNode;
}

export function IslaVista(p: IslaVistaProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const y = useSharedValue(0);
  if (!p.isla) return <View style={{ flex: 1, backgroundColor: '#1D4ED8' }} />;
  const id = p.isla.id;
  const tinte = colorIsla(id);
  const tinta = textoSobreIsla(id);
  const altoEscena = Math.round((width * 460) / 360);
  const desde = Math.round(altoEscena * 0.86);
  const sinActividades = p.actividades.length === 0;
  return (
    <View style={{ flex: 1, backgroundColor: tinte }}>
      <Cabecera isla={id} alto={altoEscena} velo={tinte} veloDesde={0.74} veloArriba="rgba(10,28,68,0.2)" y={y}>
        {p.escena}
      </Cabecera>
      <Arriba izquierda={<Volver onPress={p.volver} />} energia={p.energia} onEnergia={p.abrirTienda} />
      <SobreEscena y={y} style={[styles.titulo, { top: insets.top + 84, right: width * 0.36 }]}>
        <Titulo tinta={tinta} sombra={tinta === '#FFFFFF'} style={{ fontSize: 32, lineHeight: 35 }}>
          {p.isla.name}
        </Titulo>
      </SobreEscena>

      <Panel desde={desde} colores={[tinte, mezcla(tinte, -0.18)]} abajo={130 + insets.bottom} y={y}>
        <Animated.Text entering={entrar(1)} style={[styles.area, { color: tinta }]}>
          {p.isla.area}
        </Animated.Text>
        <Pila>
          {p.actividades.map((a, k) => (
            <Fila
              key={a.id}
              orden={k + 2}
              icono={a.icono}
              tinte={tinte}
              titulo={a.titulo}
              detalle={a.hechaHoy ? `Hecha hoy · ${a.minutos} min` : `${a.minutos} minutos`}
              hecha={a.hechaHoy}
              final={a.hechaHoy ? 'visto' : <Premio valor={a.energia} />}
              onPress={() => p.empezar(a.id)}
            />
          ))}
        </Pila>
        {p.isla.estado === 'abierta' ? (
          <Animated.View entering={entrar(p.actividades.length + 2)} style={{ marginTop: 18 }}>
            <Boton texto="Pasear por la isla" icono="portal" variante={sinActividades ? 'claro' : 'vidrio'} onPress={p.pasear} />
          </Animated.View>
        ) : (
          <Text style={[styles.area, { color: tinta, marginTop: 12 }]}>Esta isla todavía duerme. Se despierta con el tiempo.</Text>
        )}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  titulo: { position: 'absolute', left: medida.margen, zIndex: 4 },
  area: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, marginHorizontal: 4, marginBottom: 14 },
});
