import type { AvatarConfig, ProfileResponse } from '@mundoazul/shared';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accountDataText } from '../../features/account/account-name';
import type { AccountActions } from '../../features/account/use-account-actions';
import type { AccountRoomController } from '../../features/account/use-account-room';
import { CompanionControls } from '../../lib/voice/CompanionControls';
import { AvatarHead } from '../AvatarHead';
import { Arriba, Boton, color, colorIsla, entrar, Fila, Fondo, fuente, Hoja, medida, Pagina, Pila, Seccion, sombra, Titulo, Volver } from '../adn';
import { Icon } from '../icons';

/*
 * Mi cuenta: quién eres arriba; guardar con tu número si hace falta; Acompañarme en otras apps,
 * a la vista (sin desplegar nada); ayuda; y al final cerrar sesión y borrar, que siempre se
 * confirman en una hoja.
 */

export interface CuentaVistaProps {
  avatar: AvatarConfig;
  room: AccountRoomController;
  actions: AccountActions;
  profile: { profile: ProfileResponse | undefined; failed: boolean; retry: () => void };
  volver: () => void;
  abrirRopa: () => void;
  /** Abre la confirmación de borrar (el rincón «borrar» del controlador). */
  confirmarBorrado: () => void;
  /** Cierra cualquier confirmación y vuelve a «Mis datos». */
  cancelarBorrado: () => void;
}

export function CuentaVista(p: CuentaVistaProps) {
  const insets = useSafeAreaInsets();
  // La hoja abierta es el rincón del controlador: así la voz y los enlaces (?spot=salir) la abren igual que un toque.
  const hoja = p.room.spot === 'salir' || p.room.spot === 'borrar' ? p.room.spot : null;
  const perfil = p.profile.profile;
  const datos = perfil ? accountDataText(perfil) : null;
  const companion = p.room.voice.companion;
  const cerrar = () => {
    if (!p.actions.leaving) p.cancelarBorrado();
  };
  return (
    <Fondo tono="marca" tapa>
      <Arriba izquierda={<Volver onPress={p.volver} />} />
      <Pagina arriba={insets.top + 84} abajo={40 + insets.bottom}>
        <Titulo tinta="#FFFFFF">Mi cuenta</Titulo>

        <Animated.View entering={entrar(1)} style={styles.quien} accessible accessibilityLabel={datos?.etiqueta ?? 'Trayendo tus datos'}>
          <View style={styles.cara}>
            <AvatarHead config={p.avatar} size={64} ring="transparent" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {datos ? (
              <>
                <Text style={styles.nombre} numberOfLines={2}>
                  {datos.titulo}
                </Text>
                <Text style={styles.detalle}>{datos.detalle}</Text>
              </>
            ) : p.profile.failed ? (
              <>
                <Text style={styles.detalle}>No pude traer tus datos. Revisa tu conexión.</Text>
                <Boton texto="Intentar de nuevo" variante="suave" onPress={p.profile.retry} style={{ marginTop: 8 }} />
              </>
            ) : (
              <Text style={styles.detalle}>Trayendo tus datos…</Text>
            )}
          </View>
        </Animated.View>

        <Pila style={{ marginTop: 14 }}>
          {perfil?.anonymous ? <Fila orden={2} icono="celular" tinte={color.marca} titulo="Guardar con mi número" detalle="Hoy solo está en este celular" onPress={p.actions.saveWithPhone} /> : null}
          <Fila orden={3} icono="ropa" tinte={color.marca} titulo="Cambiar mi personaje" detalle="Tu cara, cabello y ropa" onPress={p.abrirRopa} />
        </Pila>

        {companion.supported && p.room.prefs.enabled ? (
          <>
            <Seccion tinta="#FFFFFF">Acompañarme en otras apps</Seccion>
            <Animated.View entering={entrar(4)} style={styles.tarjeta}>
              <View style={styles.tarjetaTitulo}>
                <Icon name="portal" size={30} />
                <Text style={styles.tarjetaTexto}>Te guío en WhatsApp y otras apps, paso a paso.</Text>
              </View>
              <CompanionControls controls={companion} />
            </Animated.View>
          </>
        ) : null}

        <Seccion tinta="#FFFFFF">Ayuda</Seccion>
        <Pila>
          <Fila orden={5} icono="lista" tinte={colorIsla('digital')} titulo="Escribirle a mi personaje" detalle="Si prefieres no hablar" onPress={p.room.voice.write} />
          {p.room.voice.screenReaderEnabled ? <Fila orden={6} icono="info" tinte={colorIsla('digital')} titulo="Con lector de pantalla" detalle="Toca el micrófono para hablarle" final="nada" /> : null}
        </Pila>

        {p.actions.error ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <Icon name="alerta" size={26} color={color.peligro} />
            <Text style={styles.errorTexto}>{p.actions.error}</Text>
          </View>
        ) : null}

        <Pila style={{ marginTop: 28 }}>
          <Fila orden={7} icono="llave" tinte={color.tinta2} titulo="Cerrar sesión" detalle={perfil?.anonymous ? 'Primero guarda tu cuenta' : 'Todo queda guardado'} onPress={() => p.room.select('salir')} />
          <Fila orden={8} icono="borrar" tinte={color.peligro} peligro titulo="Borrar mi cuenta" detalle="Te pregunto antes de borrar" onPress={p.confirmarBorrado} />
        </Pila>
      </Pagina>

      <Hoja
        visible={hoja === 'salir'}
        onCerrar={cerrar}
        titulo={perfil?.anonymous ? 'Primero guarda tu cuenta' : '¿Cerrar sesión?'}
        texto={perfil?.anonymous ? 'Solo está en este celular. Guárdala con tu número para volver a entrar.' : 'Todo queda guardado. Vuelves con tu número.'}
      >
        {perfil?.anonymous ? (
          <Boton
            texto="Guardar con mi número"
            icono="celular"
            onPress={() => {
              p.cancelarBorrado();
              p.actions.saveWithPhone();
            }}
          />
        ) : (
          <Boton texto="Cerrar sesión" icono="atras" cargando={p.actions.leaving} onPress={() => void p.actions.signOut()} />
        )}
        <Boton texto="No, quedarme" variante="suave" desactivado={p.actions.leaving} onPress={cerrar} />
      </Hoja>

      <Hoja visible={hoja === 'borrar'} onCerrar={cerrar} titulo="¿Seguro?" texto="Se borran tu personaje y tus datos. No se puede deshacer.">
        <Boton texto="Sí, borrar mi cuenta" icono="borrar" variante="peligro" cargando={p.actions.leaving} onPress={() => void p.actions.deleteAccount()} />
        <Boton texto="No, volver" variante="suave" desactivado={p.actions.leaving} onPress={cerrar} />
      </Hoja>
    </Fondo>
  );
}

const styles = StyleSheet.create({
  quien: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 16, ...sombra.tarjeta },
  cara: { width: 76, height: 76, borderRadius: medida.radioFila, backgroundColor: color.marcaClara, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nombre: { fontFamily: fuente.titulo, fontSize: 24, lineHeight: 28, color: color.tinta },
  detalle: { fontFamily: fuente.fuerte, fontSize: 17, lineHeight: 22, color: color.tinta2, marginTop: 2 },
  tarjeta: { backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 16, gap: 12, ...sombra.tarjeta },
  tarjetaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tarjetaTexto: { flex: 1, fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 23, color: color.tinta },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, padding: 14, borderRadius: medida.radioFila, backgroundColor: color.peligroSuave },
  errorTexto: { flex: 1, fontFamily: fuente.fuerte, fontSize: 18, color: color.peligro },
});
