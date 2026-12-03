import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Arriba, Cabecera, color, colorIsla, Fila, Fondo, medida, Panel, Pila, SobreEscena, Titulo } from '../adn';
import { useSharedValue } from 'react-native-reanimated';

/*
 * Yo: tu personaje de cuerpo entero (escena viva, en tu ciudad) y, debajo, lo tuyo: tu ropa, la
 * tienda y los premios, tu voz y tu cuenta. Una lista corta, nada escondido.
 */

const VELOCIDAD: Record<string, string> = { lenta: 'despacio', normal: 'normal', rapida: 'rápida' };

export interface YoVistaProps {
  energia: number | undefined;
  abrirTienda: () => void;
  nombre: string;
  voz: { activa: boolean; nombre?: string; velocidad?: string };
  abrirRopa: () => void;
  abrirVoz: () => void;
  abrirCuenta: () => void;
  escena?: ReactNode;
}

export function YoVista(p: YoVistaProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const altoEscena = Math.round((width * 460) / 360);
  const desde = Math.round(altoEscena * 0.9);
  const y = useSharedValue(0);
  return (
    <Fondo tono="marca">
      <Cabecera isla="ciudad" alto={altoEscena} velo="#1D4ED8" veloDesde={0.7} veloArriba="rgba(10,28,68,0.35)" y={y}>
        {p.escena}
      </Cabecera>
      <Arriba energia={p.energia} onEnergia={p.abrirTienda} />
      <SobreEscena y={y} style={[styles.titulo, { top: insets.top + 84 }]}>
        <Titulo tinta="#FFFFFF" sombra>
          {p.nombre}
        </Titulo>
      </SobreEscena>
      <Panel desde={desde} colores={['#2F64EA', '#1D4ED8']} abajo={130 + insets.bottom} y={y}>
        <Pila>
          <Fila orden={1} icono="ropa" tinte={color.marca} titulo="Cambiar mi ropa" detalle="Y tu cara, cabello y más" onPress={p.abrirRopa} />
          <Fila orden={2} icono="energia" tinte={colorIsla('ciudad')} titulo="Tienda y premios" detalle={`Tienes ${p.energia ?? 0} de energía`} onPress={p.abrirTienda} />
          <Fila
            orden={3}
            icono="voz"
            tinte={colorIsla('mente')}
            titulo="Mi voz"
            detalle={p.voz.activa ? [p.voz.nombre, p.voz.velocidad ? (VELOCIDAD[p.voz.velocidad] ?? p.voz.velocidad) : null].filter(Boolean).join(' · ') : 'Tu personaje no habla en voz alta'}
            onPress={p.abrirVoz}
          />
          <Fila orden={4} icono="yo" tinte={color.tinta2} titulo="Mi cuenta" detalle="Tu número, Acompañarme y ayuda" onPress={p.abrirCuenta} />
        </Pila>
      </Panel>
    </Fondo>
  );
}

const styles = StyleSheet.create({
  titulo: { position: 'absolute', left: medida.margen, right: medida.margen, zIndex: 4 },
});
