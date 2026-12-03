import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { IconName } from '../icons';
import { Boton, type Variante } from './Boton';
import { color, fuente } from './tokens';

/*
 * El pie de una pantalla: una sola acción grande y, si hace falta, otra más chica que no compite.
 * La principal va ancha (píldora azul marino); la secundaria, angosta y blanca a su lado. Con letra
 * grande, la secundaria baja a su propia fila. Lo que casi no se usa va como enlace subrayado
 * debajo («Ver ejemplo», «Guardar y anotar otra»).
 */

export interface Accion {
  texto: string;
  onPress: () => void;
  icono?: IconName;
  variante?: Variante;
  cargando?: boolean;
  desactivado?: boolean;
  /** Para el lector de pantalla, si el texto no basta. */
  etiqueta?: string;
  pista?: string;
}

export function PieAcciones({ principal, secundaria, enlace, alto }: { principal: Accion; secundaria?: Accion | null; enlace?: Accion | null; alto?: number }) {
  return (
    <View style={styles.pie}>
      <View style={styles.fila}>
        <BotonDe accion={principal} alto={alto} style={secundaria ? styles.ancha : styles.sola} />
        {secundaria ? <BotonDe accion={{ variante: 'claro', ...secundaria }} alto={alto} style={styles.angosta} compacto /> : null}
      </View>
      {enlace ? <Enlace texto={enlace.texto} onPress={enlace.onPress} desactivado={enlace.desactivado} etiqueta={enlace.etiqueta} /> : null}
    </View>
  );
}

function BotonDe({ accion, alto, style, compacto = false }: { accion: Accion; alto: number | undefined; style: object; compacto?: boolean }) {
  return (
    <Boton
      texto={accion.texto}
      onPress={accion.onPress}
      variante={accion.variante ?? 'principal'}
      {...(accion.icono ? { icono: accion.icono } : {})}
      {...(alto ? { alto } : {})}
      cargando={accion.cargando === true}
      desactivado={accion.desactivado === true}
      {...(accion.etiqueta ? { etiqueta: accion.etiqueta } : {})}
      {...(accion.pista ? { pista: accion.pista } : {})}
      compacto={compacto}
      style={style}
    />
  );
}

/** Una acción poco usada: texto subrayado, con un área de toque de 48 dp. */
export function Enlace({
  texto,
  onPress,
  desactivado = false,
  claro = false,
  etiqueta,
  children,
}: {
  texto: string;
  onPress: () => void;
  desactivado?: boolean | undefined;
  /** Blanco, para fondos de color. */
  claro?: boolean;
  etiqueta?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityState={{ disabled: desactivado }}
      disabled={desactivado}
      onPress={onPress}
      hitSlop={6}
      style={[styles.enlace, desactivado && styles.apagado]}
    >
      {children}
      <Text style={[styles.enlaceTexto, claro && styles.enlaceClaro]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pie: { gap: 4 },
  // Si con letra grande no caben, la secundaria baja a su propia fila.
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sola: { flexGrow: 1, flexBasis: '100%' },
  ancha: { flexGrow: 2, flexBasis: 180 },
  angosta: { flexGrow: 1, flexBasis: 110 },
  enlace: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  apagado: { opacity: 0.5 },
  enlaceTexto: { fontFamily: fuente.titulo, fontSize: 19, color: color.tinta, textDecorationLine: 'underline' },
  enlaceClaro: { color: '#FFFFFF' },
});
