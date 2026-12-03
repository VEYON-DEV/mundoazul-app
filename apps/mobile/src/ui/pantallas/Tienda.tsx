import { SHOP, type ShopItemId } from '@mundoazul/shared';
import { useMemo } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreview } from '../../lib/previews/usePreview';
import { shopPreview } from '../../world/shop-preview';
import { Celebration } from '../Celebration';
import { Arriba, Boton, color, entrar, Fila, Fondo, fuente, Hoja, medida, Pagina, Titulo, usePresion, Volver } from '../adn';
import { Icon } from '../icons';

/*
 * Tienda (noche violeta): cada cosa brilla sobre su foto 3D con su precio dorado. Tocar pide
 * confirmación en una hoja («¿Comprar…? Te quedan N»); lo que ya es tuyo se ve en tu ciudad.
 */

type Item = { id: ShopItemId; nombre: string; precio: number; tuyo: boolean; faltan: number };
type Compra = { fase: 'lista' } | { fase: 'confirmar' | 'comprando'; id: ShopItemId } | { fase: 'comprada'; id: ShopItemId; quedan: number } | { fase: 'error'; id: ShopItemId; mensaje: string };

export interface TiendaVistaProps {
  energia: number;
  items: readonly Item[];
  confirmacion: { id: ShopItemId; nombre: string; precio: number; quedan: number } | null;
  compra: Compra;
  burst: number;
  error: string | null;
  pedir: (id: ShopItemId) => void;
  confirmar: () => void;
  cancelar: () => void;
  verEnMiCiudad: () => void;
  abrirPremios: () => void;
  volver: () => void;
}

export function TiendaVista(p: TiendaVistaProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ancho = (width - medida.margen * 2 - 12) / 2;
  const pendiente = p.compra.fase === 'confirmar' || p.compra.fase === 'comprando' ? p.confirmacion : null;
  const final = p.compra.fase === 'comprada' || p.compra.fase === 'error' ? p.compra : null;
  return (
    <Fondo tono="uva" tapa>
      <Arriba izquierda={<Volver onPress={p.volver} />} energia={p.energia} conEnergia />
      <Pagina arriba={insets.top + 84} abajo={40 + insets.bottom}>
        <Titulo tinta="#FFFFFF" sub="Cosas para tu casa en Mi ciudad.">
          Tienda
        </Titulo>
        <View style={{ marginTop: 16, marginBottom: 18 }}>
          <Fila orden={1} icono="hitos" tinte={color.sol} titulo="Mis premios" detalle="Tus esferas, misiones y logros" onPress={p.abrirPremios} />
        </View>
        {p.error ? <Text style={styles.error}>{p.error}</Text> : null}
        <View style={styles.rejilla}>
          {p.items.map((item, k) => (
            <Producto key={item.id} item={item} ancho={ancho} orden={k + 2} onPress={() => (item.tuyo ? p.verEnMiCiudad() : p.pedir(item.id))} />
          ))}
        </View>
      </Pagina>

      <Hoja
        visible={Boolean(pendiente)}
        onCerrar={p.cancelar}
        titulo={pendiente ? `¿Comprar ${pendiente.nombre.toLowerCase()}?` : ''}
        texto={pendiente ? `Cuesta ${pendiente.precio} de energía. Te quedan ${pendiente.quedan}.` : undefined}
        arte={pendiente ? <FotoProducto id={pendiente.id} alto={150} /> : null}
      >
        <Boton texto="Sí, comprar" icono="check" onPress={p.confirmar} cargando={p.compra.fase === 'comprando'} />
        <Boton texto="No, gracias" variante="suave" onPress={p.cancelar} desactivado={p.compra.fase === 'comprando'} />
      </Hoja>

      <Hoja
        visible={Boolean(final)}
        onCerrar={p.cancelar}
        titulo={final?.fase === 'comprada' ? '¡Ya es tuyo!' : 'No se pudo comprar'}
        texto={
          final?.fase === 'comprada'
            ? `Ya puse ${SHOP[final.id].name.toLowerCase()} en tu ciudad. Te quedan ${final.quedan} de energía.`
            : final?.fase === 'error'
              ? final.mensaje
              : undefined
        }
        arte={final ? <FotoProducto id={final.id} alto={150} /> : null}
      >
        {final?.fase === 'comprada' ? (
          <>
            <Boton texto="Ver en mi ciudad" icono="mundo" onPress={p.verEnMiCiudad} />
            <Boton texto="Seguir mirando" variante="suave" onPress={p.cancelar} />
          </>
        ) : (
          <Boton texto="Entendido" onPress={p.cancelar} />
        )}
      </Hoja>
      <Celebration burst={p.burst} />
    </Fondo>
  );
}

function FotoProducto({ id, alto }: { id: ShopItemId; alto: number }) {
  const source = useMemo(() => shopPreview(id), [id]);
  const preview = usePreview(source);
  return (
    <View style={[styles.fotoCaja, { height: alto, width: alto * 1.2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.brillo, { width: alto, height: alto, borderRadius: alto / 2 }]} />
      {preview.uri ? <Image source={{ uri: preview.uri }} style={{ width: '92%', height: '92%' }} resizeMode="contain" /> : preview.pending ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="casa" size={alto * 0.5} />}
    </View>
  );
}

function Producto({ item, ancho, orden, onPress }: { item: Item; ancho: number; orden: number; onPress: () => void }) {
  const falta = !item.tuyo && item.faltan > 0;
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.96 });
  return (
    <Animated.View entering={entrar(orden)} style={{ width: ancho }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.tuyo ? `${item.nombre}: ya es tuyo. Toca para verlo en tu ciudad` : falta ? `${item.nombre}: cuesta ${item.precio}. Te faltan ${item.faltan}` : `${item.nombre}: cuesta ${item.precio} de energía`}
        accessibilityState={{ disabled: falta }}
        disabled={falta}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          alTocar();
          onPress();
        }}
      >
        <Animated.View style={[styles.producto, item.tuyo && styles.tuyo, estilo]}>
          <FotoProducto id={item.id} alto={116} />
          <Text style={styles.nombre} numberOfLines={2}>
            {item.nombre}
          </Text>
          {item.tuyo ? (
            <View style={[styles.precio, styles.precioTuyo]}>
              <Icon name="check" size={22} color={color.okTexto} />
              <Text style={[styles.precioTexto, { color: color.okTexto }]}>Tuyo</Text>
            </View>
          ) : (
            <View style={[styles.precio, falta && styles.precioFalta]}>
              <Icon name="energia" size={26} />
              <Text style={[styles.precioTexto, falta && { color: '#FFFFFF' }]}>{item.precio}</Text>
            </View>
          )}
          {falta ? <Text style={styles.faltan}>Te faltan {item.faltan}</Text> : null}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  producto: { alignItems: 'center', borderRadius: 26, paddingTop: 8, paddingBottom: 14, paddingHorizontal: 8, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.18)' },
  tuyo: { borderWidth: 3, borderColor: '#6EE7A0' },
  fotoCaja: { alignItems: 'center', justifyContent: 'center' },
  brillo: { position: 'absolute', backgroundColor: 'rgba(255,214,120,0.28)' },
  nombre: { fontFamily: fuente.titulo, fontSize: 18, lineHeight: 21, color: '#FFFFFF', textAlign: 'center', minHeight: 44, marginTop: 6, marginBottom: 10 },
  precio: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 46, paddingLeft: 8, paddingRight: 16, borderRadius: medida.pildora, backgroundColor: color.sol, borderBottomWidth: 4, borderBottomColor: color.solBorde },
  precioFalta: { backgroundColor: 'rgba(255,255,255,0.2)', borderBottomWidth: 0 },
  precioTuyo: { backgroundColor: color.okSuave, borderBottomWidth: 0, paddingLeft: 12 },
  precioTexto: { fontFamily: fuente.titulo, fontSize: 20, color: color.tinta },
  faltan: { fontFamily: fuente.fuerte, fontSize: 15, color: '#FFFFFF', opacity: 0.85, marginTop: 6 },
  error: { fontFamily: fuente.fuerte, fontSize: 18, color: '#FFFFFF', backgroundColor: color.peligro, borderRadius: 16, padding: 12, marginBottom: 12 },
});
