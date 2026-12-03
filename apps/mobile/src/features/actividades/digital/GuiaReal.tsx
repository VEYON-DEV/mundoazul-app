import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useRef, useState } from 'react';
import { ActivityIndicator, Platform, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useVoiceCommands } from '../../../lib/voice';
import { CompanionControls } from '../../../lib/voice/CompanionControls';
import { colors, fonts, radius, space, type } from '../../../theme';
import { color, Enlace, fuente, medida } from '../../../ui/adn';
import { Icon, type IconName } from '../../../ui/icons';
import { BigButton, Card, Notice } from '../../../ui/kit';
import { Appear } from '../../../ui/motion';
import type { ActivityProps } from '../types';
import { DIGITAL, Marco } from './comun';
import { pasosDe, puedeAbrirWhatsApp, TAREAS, type TareaReal } from './guia-real';
import { useGuiaReal } from './use-guia-real';

/*
 * Envía un mensaje y Una foto para tu familia, en el WhatsApp de verdad: sin
 * chat de práctica. Tu personaje dice «salgamos», sale a flotar sobre las otras
 * apps sabiendo qué guiar y aquí queda solo lo esencial: salir, contar si se
 * logró o instalar WhatsApp si falta. Sin acompañante (iPhone, voz apagada)
 * quedan los tres pasos en pantalla. En cada momento hay una sola acción
 * grande; lo demás va como enlace subrayado debajo.
 */

export function GuiaMensaje(props: ActivityProps) {
  return <GuiaReal {...props} inicial="mensaje" />;
}

export function GuiaFoto(props: ActivityProps) {
  return <GuiaReal {...props} inicial="foto" />;
}

function GuiaReal({ activity, say, onComplete, onExit, inicial }: ActivityProps & { inicial: TareaReal }) {
  const g = useGuiaReal({ inicial, intro: activity.intro, say, onComplete, onExit });
  const { fase, tarea, acciones: a, companion: c } = g;
  const [opciones, setOpciones] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const instalando = tarea === 'instalar';
  const app = instalando ? g.tienda : TAREAS[tarea].app;

  useVoiceCommands([{ phrases: ['ya lo logre', 'lo logre', 'ya lo hice', 'ya lo envie', 'ya la envie', ...(instalando ? ['ya se instalo', 'ya lo instale'] : []), ...(fase === 'volvio' ? ['si', 'si lo logre'] : [])], label: 'Ya lo logré', run: a.logrado }], fase !== 'encendiendo' && fase !== 'permiso');
  useVoiceCommands([{ phrases: ['no', 'todavia no', 'aun no'], label: 'Todavía no', run: a.todaviaNo }], fase === 'volvio');
  useVoiceCommands([{ phrases: ['no tengo whatsapp', 'instalar whatsapp'], label: 'Instalar WhatsApp', run: () => void a.instalar() }], !instalando && fase !== 'encendiendo');
  const permiso = fase === 'permiso';
  useVoiceCommands([{ phrases: ['despues', 'mas tarde', 'lo hago despues', ...(permiso ? ['ahora no'] : [])], label: permiso ? 'Ahora no' : 'Lo hago después', run: a.despues }]);

  useVoiceCommands([
    { phrases: ['abrir whatsapp', 'abre whatsapp'], label: 'Abrir WhatsApp', run: () => void a.abrirWhatsApp() },
  ], puedeAbrirWhatsApp(tarea, fase));
  useVoiceCommands([
    { phrases: ['dar permiso', 'permitir', 'abrir ajustes'], label: 'Dar permiso', run: a.permitir },
  ], permiso);
  useVoiceCommands([
    { phrases: ['abrir tienda', 'abrir play store', 'abrir app store'], label: `Abrir ${g.tienda}`, run: () => void a.abrirTienda() },
  ], instalando && (fase === 'listo' || fase === 'sin-acompanante'));
  useVoiceCommands([
    { phrases: ['salir conmigo otra vez', 'volver a acompanarme'], label: 'Salir conmigo otra vez', run: a.otraVez },
  ], fase === 'apagado');

  const salir = instalando
    ? <BigButton label={`Abrir ${g.tienda}`} icon="derecha" onPress={() => void a.abrirTienda()} />
    : <BigButton label="Abrir WhatsApp" icon="derecha" onPress={() => void a.abrirWhatsApp()} />;
  const yaLo: Atajo = { texto: instalando ? 'Ya lo instalé' : 'Ya lo logré', onPress: a.logrado };
  const sinWhatsApp: Atajo | null = instalando ? null : { texto: 'No tengo WhatsApp', onPress: () => void a.instalar() };

  let escena: ReactNode;
  let pie: ReactNode = null;
  if (fase === 'encendiendo') {
    escena = <Escena icon="portal" titulo="Preparando a tu personaje…" cargando />;
  } else if (permiso) {
    escena = <PasosPermiso />;
    // «Dar permiso», el botón que nombra tu personaje: abre los Ajustes del celular.
    pie = <Acciones principal={<BigButton label="Dar permiso" kind="azul" hint="Abre los ajustes del celular" onPress={a.permitir} />} atajos={[{ texto: 'Ahora no', onPress: a.despues }]} />;
  } else if (fase === 'listo') {
    escena = (
      <>
        <Escena titulo="Te espero afuera">
          <Camino app={app} />
        </Escena>
        {c.screenEnabled ? <Linea icon="ojo" texto="Ve tu pantalla cuando le hablas y al salir para darte el primer paso." /> : null}
      </>
    );
    pie = <Acciones principal={salir} atajos={[yaLo, sinWhatsApp]} />;
  } else if (fase === 'volvio') {
    escena = <Escena icon={instalando ? 'check' : 'corazon'} titulo={instalando ? '¿Ya se instaló?' : '¿Lo lograste?'} />;
    pie = (
      <Acciones
        principal={<BigButton label={instalando ? '¡Sí, ya está!' : '¡Sí, lo logré!'} icon="check" onPress={a.logrado} />}
        atajos={[
          { texto: 'Todavía no', onPress: a.todaviaNo },
          instalando ? null : { texto: 'Abrir WhatsApp otra vez', onPress: () => void a.abrirWhatsApp() },
          { texto: 'Lo hago después', onPress: a.despues },
        ]}
      />
    );
  } else if (fase === 'apagado') {
    // El aviso del acompañante dice por qué; sin aviso, qué hacer.
    escena = <Escena icon="portal" titulo="Tu personaje no está afuera" {...(c.message ? {} : { linea: 'Enciéndelo y sal con él.' })} />;
    pie = <Acciones principal={salir} atajos={[{ texto: 'Salir conmigo otra vez', onPress: a.otraVez }, yaLo]} />;
  } else {
    escena = (
      <>
        <Escena titulo={`Hazlo en ${app}`} />
        {pasosDe(tarea, Platform.OS).map((p, k) => (
          <Card key={p} order={k + 1} style={styles.paso}>
            <View style={styles.numero}>
              <Text style={styles.numeroTexto}>{k + 1}</Text>
            </View>
            <Text style={[type.body, styles.grow]}>{p}</Text>
          </Card>
        ))}
        {g.vozApagada ? <Notice tone="info" text="Enciende la voz de tu personaje en Mi casa y saldrá contigo." /> : null}
      </>
    );
    pie = <Acciones principal={salir} atajos={[yaLo, sinWhatsApp]} />;
  }

  // Detener, ocultar y que vea tu pantalla: el mismo panel de Mi casa, al pedirlo.
  const panel = c.supported && fase === 'listo';
  return (
    <Marco pieKey={`${fase}-${tarea}`} pie={pie} scrollRef={scroll}>
      {escena}
      {g.aviso ? <Notice text={g.aviso} /> : null}
      {fase === 'apagado' && c.message ? <Notice tone="info" text={c.message} /> : null}
      {panel ? (
        <>
          <Enlace
            texto={opciones ? 'Cerrar opciones' : c.screenEnabled ? 'Opciones de tu personaje' : 'Que vea mi pantalla'}
            onPress={() => {
              setOpciones(!opciones);
              // El panel se abre debajo: que quede a la vista.
              if (!opciones) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 150);
            }}
          >
            <Icon name={opciones ? 'cerrar' : c.screenEnabled ? 'ajustes' : 'ojo'} size={26} color={color.tinta} />
          </Enlace>
          {opciones ? <CompanionControls controls={c} /> : null}
        </>
      ) : null}
    </Marco>
  );
}

interface Atajo {
  texto: string;
  onPress: () => void;
}

/** Una sola acción grande y, debajo, lo poco usado como enlaces subrayados. */
function Acciones({ principal, atajos }: { principal: ReactNode; atajos: readonly (Atajo | null)[] }) {
  const visibles = atajos.filter((x): x is Atajo => x !== null);
  return (
    <>
      {principal}
      {visibles.length > 0 ? (
        <View style={styles.atajos}>
          {visibles.map((x) => (
            <Enlace key={x.texto} texto={x.texto} onPress={x.onPress} />
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Qué pasa al dar el permiso, en tres pasos con dibujo y palabra. Solo cuentan lo que viene: no se tocan. */
const PASOS_PERMISO: readonly { icon: IconName; texto: string }[] = [
  { icon: 'mano', texto: 'Toca\nDar permiso' },
  { icon: 'ajustes', texto: 'Activa\nMundoAzul' },
  { icon: 'deshacer', texto: 'Vuelve aquí' },
];

function PasosPermiso() {
  return (
    <View style={styles.pasosPermiso}>
      {PASOS_PERMISO.map((p, k) => (
        <Appear key={p.texto} order={k + 1}>
          <View style={styles.pasoPermiso} accessible accessibilityLabel={`Paso ${k + 1}: ${p.texto.replace('\n', ' ')}`}>
            <View style={styles.pasoPermisoNumero}>
              <Text style={styles.pasoPermisoNumeroTexto}>{k + 1}</Text>
            </View>
            <Icon name={p.icon} size={52} color={color.tinta} />
            <Text style={styles.pasoPermisoTexto}>{p.texto}</Text>
          </View>
        </Appear>
      ))}
    </View>
  );
}

/** Lo grande de cada momento: un dibujo (si no lo trae lo de abajo), una frase y, si hace falta, una línea. */
function Escena({ icon, titulo, linea, cargando = false, children }: { icon?: IconName; titulo: string; linea?: string; cargando?: boolean; children?: ReactNode }) {
  return (
    <LinearGradient colors={[DIGITAL.suave, '#CBEFF5']} style={styles.escena}>
      {icon || cargando ? (
        <Animated.View key={titulo} entering={ZoomIn.springify().damping(12)} style={styles.circulo}>
          {icon && !cargando ? <Icon name={icon} size={64} /> : <ActivityIndicator size="large" color={DIGITAL.hondo} accessibilityLabel="Preparando" />}
        </Animated.View>
      ) : null}
      <Text style={styles.titulo} accessibilityRole="header" accessibilityLiveRegion="polite">
        {titulo}
      </Text>
      {linea ? <Text style={styles.linea}>{linea}</Text> : null}
      {children}
    </LinearGradient>
  );
}

/** Los tres pasos para salir, en dibujos: MundoAzul, la otra app y tocar a tu personaje. */
function Camino({ app }: { app: string }) {
  const pasos: { icon: IconName; texto: string }[] = [
    { icon: 'celular', texto: `Abre ${app}` },
    { icon: 'mano', texto: 'Tócame y te guío' },
  ];
  return (
    <View style={styles.camino} accessible accessibilityLabel={pasos.map((p, k) => `${k + 1}: ${p.texto}`).join('. ')}>
      {pasos.map((p, k) => (
        <View key={p.texto} style={styles.tramo}>
          <View style={styles.tramoCirculo}>
            <Icon name={p.icon} size={40} />
            <View style={styles.tramoNumero}>
              <Text style={styles.tramoNumeroTexto}>{k + 1}</Text>
            </View>
          </View>
          <Text style={styles.tramoTexto}>{p.texto}</Text>
        </View>
      ))}
    </View>
  );
}

function Linea({ icon, texto }: { icon: IconName; texto: string }) {
  return (
    <View style={styles.lineaFila} accessible>
      <Icon name={icon} size={28} color={DIGITAL.hondo} />
      <Text style={[type.bodyMuted, styles.grow]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  escena: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg, paddingHorizontal: space.md, borderRadius: radius.lg },
  circulo: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: colors.ink, textAlign: 'center' },
  linea: { ...type.body, textAlign: 'center', color: colors.ink2 },
  camino: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-between', gap: space.xs, paddingTop: space.sm },
  tramo: { flex: 1, alignItems: 'center', gap: space.xs },
  tramoCirculo: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  tramoNumero: { position: 'absolute', top: -4, right: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: DIGITAL.hondo, alignItems: 'center', justifyContent: 'center' },
  tramoNumeroTexto: { fontFamily: fonts.display, fontSize: 17, color: colors.paper },
  tramoTexto: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20, color: colors.ink, textAlign: 'center' },
  lineaFila: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  paso: { flexDirection: 'row', alignItems: 'center' },
  numero: { width: 40, height: 40, borderRadius: 20, backgroundColor: DIGITAL.hondo, alignItems: 'center', justifyContent: 'center' },
  numeroTexto: { fontFamily: fonts.bold, fontSize: 20, color: colors.paper },
  grow: { flex: 1 },
  atajos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  pasosPermiso: { gap: space.sm },
  pasoPermiso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: medida.radioFila,
    borderWidth: 2,
    borderColor: color.linea,
  },
  pasoPermisoNumero: { width: 40, height: 40, borderRadius: 12, backgroundColor: color.marca, alignItems: 'center', justifyContent: 'center' },
  pasoPermisoNumeroTexto: { fontFamily: fuente.titulo, fontSize: 22, lineHeight: 26, color: '#FFFFFF' },
  pasoPermisoTexto: { flex: 1, fontFamily: fuente.titulo, fontSize: 22, lineHeight: 27, color: color.tinta },
});
