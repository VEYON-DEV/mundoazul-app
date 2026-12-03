import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import { prefersReducedMotion, success } from '../../../lib/feedback';
import { useVoiceCommands } from '../../../lib/voice';
import { colors, fonts, gradients, radius, shadow, space, type } from '../../../theme';
import { Icon, type IconName } from '../../../ui/icons';
import { BigButton, Card, Notice } from '../../../ui/kit';
import { Appear } from '../../../ui/motion';
import { barajar, elegir } from '../mente/comun';
import { useFeedbackAdvance } from '../use-feedback-advance';
import type { ActivityProps } from '../types';
import { Avatar, Burbuja, Celular, DIGITAL, Encabezado, Marco, useLatido } from './comun';

/*
 * ¿Es una estafa?: mensajes que de verdad llegan en el Perú, dibujados en un
 * celular genérico. La persona decide si es de confianza o una estafa y luego
 * se resaltan las pistas del mensaje, en palabras sencillas. Cada partida trae
 * 6 de los 9 casos (4 estafas y 2 de confianza, mezclados) y termina con las
 * 3 reglas de oro.
 *
 * Contenido basado en las recomendaciones públicas de:
 * - SBS, "Fraudes digitales y telefónicos" y "Consejos de seguridad"
 *   (sbs.gob.pe/usuarios): SMS de bloqueo de cuenta con enlace (smishing),
 *   llamadas falsas del banco (vishing: cuelga y llama tú al canal oficial),
 *   nunca compartir claves, token ni códigos de verificación.
 * - Policía Nacional del Perú, DIVINDAT: el banco nunca pide claves ni
 *   códigos; el falso familiar que "cambió de número" y pide dinero con
 *   apuro; no abrir enlaces de desconocidos; denunciar en la comisaría.
 * - INDECOPI (Código de Protección y Defensa del Consumidor): nadie puede
 *   exigir pagos ni datos de tarjeta para entregar un premio.
 * - MIDIS / gob.pe: los bonos no se cobran por enlaces en SMS o WhatsApp; se
 *   consultan solo en gob.pe.
 * - Asbanc: la banca nunca pide claves ni códigos por teléfono, SMS o correo.
 *
 * Los textos marcan las pistas con {n:texto}; n es la posición en `pistas`.
 */

interface Caso {
  id: string;
  via: 'sms' | 'chat' | 'llamada';
  /** Remitente tal como se ve en el celular. */
  de: string;
  /** Contacto guardado (se ve su nombre) o número desconocido. */
  guardado?: boolean;
  /** El remitente también es una pista. */
  dePista?: number;
  /** Lo que la persona sabe y el celular no muestra. */
  contexto?: string;
  /** Notificación que llega antes (en la llamada, el SMS con el código). */
  aviso?: string;
  mensajes: readonly string[];
  estafa: boolean;
  pistas: readonly string[];
  porque: string;
}

const CASOS: readonly Caso[] = [
  {
    id: 'bloqueo',
    via: 'sms',
    de: 'BANCO-AVISO',
    mensajes: ['Estimado cliente: su cuenta será {0:BLOQUEADA HOY}. Para evitarlo, actualice sus datos aquí: {1:bnco-pe.xyz/valida}'],
    estafa: true,
    pistas: ['Te asustan y te apuran', 'Un enlace raro que pide tus datos'],
    porque: 'Los bancos no te piden actualizar datos por un enlace. El susto y el apuro son la trampa. Si tienes dudas, llama tú al número que está detrás de tu tarjeta.',
  },
  {
    id: 'cambie-numero',
    via: 'chat',
    de: '+51 912 384 507',
    mensajes: ['Hola, soy yo, tu hijo 😊 {0:Cambié de número}, guárdalo.', 'Estoy en un apuro. ¿Me puedes {1:yapear S/ 450 ahorita}? Mañana te devuelvo. {2:No le digas a nadie}.'],
    estafa: true,
    pistas: ['Un número nuevo que no conoces', 'Te pide dinero con apuro', 'Te pide guardar el secreto'],
    porque: 'Antes de mandar dinero, llama a tu familiar a su número de siempre. Los estafadores se hacen pasar por hijos o nietos y te apuran para que no lo pienses.',
  },
  {
    id: 'sorteo',
    via: 'sms',
    de: '+51 987 112 640',
    contexto: 'No participaste en ningún sorteo.',
    mensajes: ['¡FELICIDADES! {0:Ganaste un televisor} en el sorteo de aniversario. Para recibirlo {1:paga S/ 49.90 de envío} aquí: {2:premios-pe.click/tv}'],
    estafa: true,
    pistas: ['Un premio de un sorteo en el que no estuviste', 'Te cobran para darte el premio', 'Un enlace raro'],
    porque: 'Nadie gana un sorteo en el que no participó. Y un premio de verdad nunca te pide pagar ni dar los datos de tu tarjeta para recibirlo.',
  },
  {
    id: 'paquete',
    via: 'sms',
    de: 'ENVIOS-PE',
    contexto: 'No compraste nada por internet.',
    mensajes: ['Su paquete está {0:retenido}. {1:Pague S/ 8.50 hoy} para liberarlo o será devuelto: {2:envios-pe.top/pago}'],
    estafa: true,
    pistas: ['Un paquete que no esperas', 'Te cobran con apuro', 'Un enlace raro'],
    porque: 'Si no compraste nada, no hay paquete. Las empresas de envío no te cobran por un enlace en un mensaje. Si esperas algo, revisa en la tienda donde compraste.',
  },
  {
    id: 'codigo',
    via: 'llamada',
    de: '01 640 9921',
    aviso: 'Tu código de verificación es 482915. {0:No lo compartas con nadie.}',
    mensajes: ['Buenas tardes, le llamo de su banco. Le acabamos de enviar un código para proteger su cuenta. {1:Dígamelo, por favor}, {2:es urgente}.'],
    estafa: true,
    pistas: ['El mismo mensaje te avisa: no lo compartas', 'Te piden el código', 'Te apuran'],
    porque: 'Ese código es como la llave de tu casa: solo para ti. Ningún banco te lo pide por teléfono. Cuelga y llama tú al número oficial.',
  },
  {
    id: 'bono',
    via: 'sms',
    de: 'BONO-PERU',
    mensajes: ['Usted es beneficiario del Bono de S/ 600. Cobre hoy {0:ingresando su DNI y el número de su tarjeta} aquí: {1:bono-peru.net/cobrar}'],
    estafa: true,
    pistas: ['Te piden tu DNI y tu tarjeta', 'Un enlace que no es gob.pe'],
    porque: 'El Estado no entrega bonos por enlaces en mensajes ni te pide tu tarjeta. Los bonos de verdad se consultan solo en la página oficial gob.pe.',
  },
  {
    id: 'cita',
    via: 'sms',
    de: 'POLICLINICO',
    contexto: 'La semana pasada sacaste una cita en tu policlínico.',
    mensajes: [
      'Policlínico Santa Ana: le recordamos su cita de Medicina General el {0:jueves a las 9:00 a. m.} {1:Traiga su DNI.} Si no puede venir, {2:llame a la central de citas}.',
    ],
    estafa: false,
    pistas: ['Es la cita que tú sacaste', 'Te pide llevar tu DNI, no enviarlo', 'Te dice que llames tú'],
    porque: 'Es el aviso de una cita que tú pediste. No trae enlaces y no te pide claves ni dinero. Si tienes dudas, igual puedes llamar tú a tu policlínico.',
  },
  {
    id: 'familia',
    via: 'chat',
    de: 'Mi hija Rosa',
    guardado: true,
    dePista: 0,
    mensajes: ['Hola, ¿{1:cómo amaneciste}? 🌞', 'El domingo vamos a almorzar a tu casa con los chicos. {2:¿Te llevamos algo?} 😊'],
    estafa: false,
    pistas: ['Es su número de siempre, guardado', 'Una conversación de todos los días', 'No te pide dinero ni claves'],
    porque: 'Es tu hija, desde su número de siempre, conversando como siempre. No te pide dinero, ni claves, ni que toques un enlace.',
  },
  {
    id: 'compra',
    via: 'sms',
    de: 'TU BANCO',
    contexto: 'Ayer pagaste S/ 35 en la bodega con tu tarjeta.',
    mensajes: [
      'Realizaste una compra de {0:S/ 35.00 en Bodega Don Lucho}. Si no la reconoces, {1:llama al número que está detrás de tu tarjeta}. {2:Nunca te pediremos tu clave ni códigos.}',
    ],
    estafa: false,
    pistas: ['Es una compra que sí hiciste', 'Te dice que llames tú', 'Te recuerda cuidar tu clave'],
    porque: 'Es el aviso de una compra que tú hiciste. No trae enlaces ni te pide nada. Un banco de verdad nunca te pide tu clave ni tus códigos.',
  },
];

const ESTAFAS = CASOS.filter((c) => c.estafa);
const CONFIABLES = CASOS.filter((c) => !c.estafa);

const ELOGIOS = ['¡Muy bien!', '¡Excelente ojo!', '¡Así se hace!', '¡Correcto!'];
/** Lo que dice el globo al llegar el mensaje siguiente. */
const PREGUNTA = '¿Este mensaje es de confianza?';
const VIA = { sms: 'Mensaje de texto', chat: 'Chat', llamada: 'Llamada en curso' } as const;
const MARCA = {
  estafa: { fondo: '#FDE68A', borde: '#B45309' },
  confianza: { fondo: '#BBF7D0', borde: colors.ok },
} as const;
type Tono = keyof typeof MARCA;

const REGLAS: readonly { icon: IconName; titulo: string; detalle: string }[] = [
  { icon: 'candado', titulo: 'Nunca compartas claves ni códigos', detalle: 'Ni con el banco, ni con quien diga ser tu familiar.' },
  { icon: 'reloj', titulo: 'Si te apuran, desconfía', detalle: 'El apuro es la trampa. Respira y consulta con alguien de confianza.' },
  { icon: 'celular', titulo: 'Llama tú al número oficial', detalle: 'El que está detrás de tu tarjeta, o el número de siempre de tu familiar.' },
];

function mensajeFinal(pct: number): string {
  if (pct === 100) return '¡Perfecto! Tienes muy buen ojo para las estafas.';
  if (pct >= 65) return '¡Muy bien! Ya reconoces casi todas las trampas.';
  return '¡Buen comienzo! Cada práctica te hace más difícil de engañar.';
}

export default function Estafa({ onComplete, say, mostrar, avance }: ActivityProps) {
  // 4 estafas y 2 de confianza, mezcladas: así no conviene responder siempre lo mismo.
  const [casos] = useState(() => barajar([...elegir(ESTAFAS, 4), ...elegir(CONFIABLES, 2)]));
  const [i, setI] = useState(0);
  /** Lo que eligió en el caso actual: true = "es una estafa". */
  const [eleccion, setEleccion] = useState<boolean | null>(null);
  const [aciertos, setAciertos] = useState(0);
  const [fiesta, setFiesta] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const answered = useRef(false);
  const [keepReading, setKeepReading] = useState(false);
  // «Seguir leyendo» detiene el paso al siguiente mensaje y baja hasta las señales.
  const seguirLeyendo = () => {
    setKeepReading(true);
    scroll.current?.scrollToEnd({ animated: !prefersReducedMotion() });
  };

  const total = casos.length;
  const caso = casos[i];
  const pct = Math.round((aciertos * 100) / total);

  const responder = (esEstafa: boolean) => {
    if (!caso || answered.current) return;
    answered.current = true;
    setEleccion(esEstafa);
    if (esEstafa === caso.estafa) {
      setAciertos((n) => n + 1);
      setFiesta((n) => n + 1);
      success();
    }
  };

  const siguiente = () => {
    if (!answered.current || eleccion === null) return;
    answered.current = false;
    setKeepReading(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
    setEleccion(null);
    setI((n) => n + 1);
    if (i + 1 === total) {
      if (pct >= 50) setFiesta((n) => n + 1);
      say(`Acertaste ${aciertos} de ${total}. ${mensajeFinal(pct)} Recuerda tus tres reglas de oro.`);
    } else {
      // La explicación del mensaje anterior ya se dijo: el globo pregunta por el nuevo.
      mostrar?.(PREGUNTA);
    }
  };

  const feedback = caso && eleccion !== null
    ? `${eleccion === caso.estafa ? ELOGIOS[i % ELOGIOS.length] : 'Esta vez no.'} Este mensaje ${caso.estafa ? 'es una estafa' : 'es de confianza'}. ${caso.porque}`
    : '';
  const readingWords = caso ? [feedback, ...caso.pistas].join(' ').split(/\s+/).length : 0;
  useFeedbackAdvance({ line: feedback, minimumMs: Math.max(7000, readingWords * 400), onAdvance: siguiente, say, paused: keepReading });

  const terminar = () => onComplete({ score: pct, data: { aciertos, total } });

  // Al responder, baja hasta la explicación sin perder de vista el mensaje.
  const mostrarExplicacion = (e: LayoutChangeEvent) =>
    scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 220), animated: !prefersReducedMotion() });

  useVoiceCommands(
    [
      { phrases: ['es una estafa', 'estafa'], label: 'Es una estafa', run: () => responder(true) },
      { phrases: ['es de confianza', 'de confianza', 'confianza'], label: 'Es de confianza', run: () => responder(false) },
    ],
    Boolean(caso) && eleccion === null,
  );
  useVoiceCommands([
    { phrases: ['siguiente', 'continuar'], label: 'Siguiente', run: siguiente },
    { phrases: ['seguir leyendo', 'mas tiempo'], label: 'Seguir leyendo', run: seguirLeyendo },
  ], Boolean(caso) && eleccion !== null);
  useVoiceCommands([{ phrases: ['terminar', 'listo'], label: 'Terminar', run: terminar }], !caso);

  // El avance va en la cápsula de arriba: «1/6» con el primer mensaje.
  useEffect(() => {
    avance?.({ hecho: Math.min(i + 1, total), total });
  }, [avance, i, total]);

  if (!caso) {
    return (
      <Marco fiesta={fiesta} pieKey="fin" pie={<BigButton label="Terminar" icon="check" onPress={terminar} />}>
        <Card order={0} style={styles.resultado}>
          <Text style={type.kicker}>TU RESULTADO</Text>
          <Animated.Text entering={ZoomIn.delay(150).springify().damping(10)} style={styles.resultadoNum} accessibilityLabel={`Acertaste ${aciertos} de ${total}`}>
            {aciertos} de {total}
          </Animated.Text>
          <Text style={[type.body, { textAlign: 'center' }]}>{mensajeFinal(pct)}</Text>
        </Card>
        <Appear order={2}>
          <View style={[styles.oro, shadow.card]}>
            <LinearGradient colors={gradients.sun} style={styles.oroFondo}>
              <Text style={type.title} accessibilityRole="header">
                Tus 3 reglas de oro
              </Text>
              {REGLAS.map((r, k) => (
                <Appear key={r.titulo} order={k + 4}>
                  <View style={styles.regla}>
                    <View style={styles.reglaIcono}>
                      <Icon name={r.icon} size={32} color={colors.ink} fill="#FFF4D0" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={type.label}>{r.titulo}</Text>
                      <Text style={styles.reglaDetalle}>{r.detalle}</Text>
                    </View>
                  </View>
                </Appear>
              ))}
            </LinearGradient>
          </View>
        </Appear>
        <Appear order={8}>
          <Notice tone="info" text="Si alguna vez te pasa: llama a tu banco para bloquear tu tarjeta y denuncia en la comisaría." />
        </Appear>
      </Marco>
    );
  }

  const bien = eleccion === caso.estafa;
  return (
    <Marco
      scrollRef={scroll}
      fiesta={fiesta}
      pieKey={eleccion === null ? `p${i}` : `r${i}`}
      pie={
        eleccion === null ? (
          <>
            <BigButton label="Es de confianza" icon="check" kind="ok" onPress={() => responder(false)} />
            <BigButton label="Es una estafa" icon="alerta" kind="danger" onPress={() => responder(true)} />
          </>
        ) : (
          keepReading
            ? <BigButton label={i + 1 === total ? 'Ver mi resultado' : 'Siguiente mensaje'} icon="derecha" onPress={siguiente} />
            : <BigButton label="Seguir leyendo" icon="ojo" kind="ghost" onPress={seguirLeyendo} />
        )
      }
    >
      <Animated.View key={caso.id} entering={FadeInDown.springify().damping(18)} style={styles.caso}>
        {caso.contexto ? (
          <Text style={styles.sabes}>
            <Text style={styles.sabesTitulo}>Lo que sabes: </Text>
            {caso.contexto}
          </Text>
        ) : null}
        <Pantallazo caso={caso} ver={eleccion !== null} />
      </Animated.View>
      {eleccion !== null ? (
        <Animated.View entering={FadeInDown.delay(200).springify().damping(16)} onLayout={mostrarExplicacion} accessibilityLiveRegion="polite">
          <Card style={{ backgroundColor: bien ? colors.okSoft : DIGITAL.suave }}>
            <View style={styles.veredicto}>
              <Animated.View entering={ZoomIn.delay(350).springify().damping(9)} style={[styles.sello, { backgroundColor: bien ? colors.ok : DIGITAL.hondo }]}>
                <Icon name={bien ? 'check' : 'info'} size={30} color={colors.paper} fill="transparent" />
              </Animated.View>
              <Text style={[styles.veredictoTexto, { color: bien ? colors.ok : DIGITAL.hondo }]}>
                {bien ? ELOGIOS[i % ELOGIOS.length] : 'Esta vez no.'} {caso.estafa ? 'Es una estafa.' : 'Es de confianza.'}
              </Text>
            </View>
            {/* El porqué lo dice el globo; aquí queda lo que hay que mirar en el mensaje. */}
            <Text style={type.kicker}>{caso.estafa ? 'SEÑALES DE ESTAFA' : 'SEÑALES DE CONFIANZA'}</Text>
            {caso.pistas.map((p, k) => (
              <Appear key={p} order={k + 5}>
                <View style={styles.pista}>
                  <Icon name={caso.estafa ? 'alerta' : 'check'} size={26} color={MARCA[caso.estafa ? 'estafa' : 'confianza'].borde} fill={MARCA[caso.estafa ? 'estafa' : 'confianza'].fondo} />
                  <Text style={[styles.pistaTexto, { backgroundColor: MARCA[caso.estafa ? 'estafa' : 'confianza'].fondo }]}>{p}</Text>
                </View>
              </Appear>
            ))}
          </Card>
        </Animated.View>
      ) : null}
    </Marco>
  );
}

/* ---------- El mensaje en el celular ---------- */

function Pantallazo({ caso, ver }: { caso: Caso; ver: boolean }) {
  const tono: Tono = caso.estafa ? 'estafa' : 'confianza';
  const latido = useLatido(ver, 3, 550);
  const llamada = caso.via === 'llamada';
  const marcas = { ver, tono, latido };
  return (
    <Celular>
      <Encabezado
        avatar={
          llamada ? (
            <Avatar glyph="llamada" color="#2E7D4F" />
          ) : caso.guardado ? (
            <Avatar letra={caso.de.split(' ').pop()?.[0]} color="#C2547A" />
          ) : (
            <Avatar letra={/^[+\d]/.test(caso.de) ? '?' : caso.de[0]} color={/^[+\d]/.test(caso.de) ? '#7A869C' : '#3B5BA9'} />
          )
        }
        titulo={
          caso.dePista === undefined ? (
            caso.de
          ) : (
            <View accessible accessibilityRole="header" accessibilityLabel={caso.de}>
              <TextoPistas texto={`{${caso.dePista}:${caso.de}}`} estilo={styles.remitente} {...marcas} />
            </View>
          )
        }
        detalle={caso.via === 'chat' && !caso.guardado ? 'Chat · número no guardado' : VIA[caso.via]}
      />
      <View style={styles.chat}>
        {caso.aviso ? (
          <View style={[styles.aviso, shadow.soft]} accessible accessibilityLabel={`Notificación de mensaje: ${textoPlano(caso.aviso)}`}>
            <Text style={styles.avisoDe}>Mensajes · ahora</Text>
            <TextoPistas texto={caso.aviso} {...marcas} />
          </View>
        ) : null}
        {caso.mensajes.map((m, k) => (
          <Burbuja key={k} quien={llamada ? 'Te dicen por teléfono:' : undefined} etiqueta={textoPlano(m)}>
            <TextoPistas texto={m} retraso={(k + (caso.aviso ? 1 : 0)) * 450} {...marcas} />
          </Burbuja>
        ))}
      </View>
    </Celular>
  );
}

/* ---------- Texto con pistas resaltables ---------- */

interface Palabra {
  t: string;
  pista: number | null;
  /** Va pegada a la anterior, sin espacio ("número" + ","). */
  pegada: boolean;
  /** La anterior es de la misma pista: el resaltado cubre el espacio entre ambas. */
  continua: boolean;
  /** Orden entre las palabras resaltadas, para barrerlas una tras otra. */
  n: number;
}

const PISTA = /\{(\d):([^}]+)\}/g;
/** Parece una dirección web ("algo.xyz/ruta"); "S/ 35" no cuenta. */
const ENLACE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(xyz|top|net|click|com|pe)(\/\S*)?$/i;
const GAP = 5;

const textoPlano = (texto: string) => texto.replace(PISTA, '$2');

function palabras(texto: string): Palabra[] {
  const out: Palabra[] = [];
  let espacio = true;
  let n = 0;
  const agregar = (trozo: string, pista: number | null) => {
    if (!trozo) return;
    trozo
      .split(/\s+/)
      .filter(Boolean)
      // «S/» va pegado a su monto: que no quede al final de un renglón y el número en el siguiente.
      .reduce<string[]>((ts, t) => {
        if (ts[ts.length - 1] === 'S/') ts[ts.length - 1] = `S/\u00A0${t}`;
        else ts.push(t);
        return ts;
      }, [])
      .forEach((t, k) => {
        const prev = out[out.length - 1];
        out.push({
          t,
          pista,
          pegada: k === 0 && prev !== undefined && !espacio && !/^\s/.test(trozo),
          continua: k > 0 && pista !== null && prev?.pista === pista,
          n: pista === null ? 0 : n++,
        });
      });
    espacio = /\s$/.test(trozo);
  };
  let desde = 0;
  for (const m of texto.matchAll(PISTA)) {
    agregar(texto.slice(desde, m.index), null);
    agregar(m[2] ?? '', Number(m[1]));
    desde = m.index + m[0].length;
  }
  agregar(texto.slice(desde), null);
  return out;
}

/**
 * Texto en palabras sueltas para poder resaltar las pistas: al revelar, un
 * marcador las barre de izquierda a derecha y late unas veces.
 */
function TextoPistas({
  texto,
  ver,
  tono,
  latido,
  estilo,
  retraso = 0,
}: {
  texto: string;
  ver: boolean;
  tono: Tono;
  latido: SharedValue<number>;
  estilo?: object;
  retraso?: number;
}) {
  const lista = useMemo(() => palabras(texto), [texto]);
  return (
    <View style={styles.palabras} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {lista.map((p, k) => (
        <PalabraVista key={k} p={p} pegaSiguiente={lista[k + 1]?.pegada !== false} ver={ver} tono={tono} latido={latido} estilo={estilo} retraso={retraso + 300 + p.n * 90} />
      ))}
    </View>
  );
}

function PalabraVista({
  p,
  pegaSiguiente,
  ver,
  tono,
  latido,
  estilo,
  retraso,
}: {
  p: Palabra;
  /** La que sigue va pegada (puntuación) o no hay más: sin espacio a la derecha. */
  pegaSiguiente: boolean;
  ver: boolean;
  tono: Tono;
  latido: SharedValue<number>;
  estilo?: object;
  retraso: number;
}) {
  const marcada = ver && p.pista !== null;
  const barrido = useSharedValue(0);
  useEffect(() => {
    if (!marcada) barrido.value = 0;
    else if (prefersReducedMotion()) barrido.value = 1;
    else barrido.value = withDelay(retraso, withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }));
  }, [marcada, retraso, barrido]);
  const marca = useAnimatedStyle(() => ({ opacity: 1 - latido.value * 0.4, transform: [{ scaleX: barrido.value }] }));

  return (
    // El espacio va a la derecha: al bajar de renglón queda al final de la línea y no se ve.
    <View style={{ marginRight: pegaSiguiente ? 0 : GAP }}>
      {p.pista !== null ? (
        <Animated.View
          style={[
            styles.marca,
            { left: p.continua ? -(GAP + 2) : -3, backgroundColor: MARCA[tono].fondo, borderBottomColor: MARCA[tono].borde },
            marca,
          ]}
        />
      ) : null}
      <Text style={[styles.palabra, estilo, ENLACE.test(p.t) && styles.enlace, marcada && styles.palabraMarcada]}>{p.t}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caso: { gap: 6 },
  // Lo que la persona sabe y el celular no muestra: una línea chica encima del celular.
  sabes: { fontFamily: fonts.body, fontSize: 17, lineHeight: 22, color: colors.ink },
  sabesTitulo: { fontFamily: fonts.bold },
  chat: { paddingVertical: 8, gap: 8, justifyContent: 'flex-end' },
  aviso: { marginHorizontal: space.sm, backgroundColor: colors.paper, borderRadius: radius.sm, padding: space.sm, gap: 4, borderLeftWidth: 5, borderLeftColor: DIGITAL.color },
  avisoDe: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink2 },
  remitente: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24 },
  palabras: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 2 },
  // Un poco más chica que el texto de la app para que el mensaje entero quepa sin bajar.
  palabra: { fontFamily: fonts.body, fontSize: 18, lineHeight: 24, color: colors.ink },
  palabraMarcada: { fontFamily: fonts.bold },
  enlace: { color: colors.azul, textDecorationLine: 'underline' },
  marca: { position: 'absolute', top: 1, bottom: 0, right: -3, borderRadius: 4, borderBottomWidth: 3, transformOrigin: '0% 50%' },
  veredicto: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  veredictoTexto: { flex: 1, fontFamily: fonts.display, fontSize: 24, lineHeight: 29 },
  sello: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  pista: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pistaTexto: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink, paddingHorizontal: 6, borderRadius: 4, overflow: 'hidden' },
  resultado: { alignItems: 'center', paddingVertical: space.lg },
  resultadoNum: { fontFamily: fonts.display, fontSize: 52, lineHeight: 60, color: DIGITAL.hondo },
  oro: { borderRadius: radius.lg },
  oroFondo: { borderRadius: radius.lg, padding: space.md, gap: space.md },
  regla: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  reglaIcono: { width: 56, height: 56, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' },
  reglaDetalle: { fontFamily: fonts.body, fontSize: 18, lineHeight: 24, color: colors.ink },
});
