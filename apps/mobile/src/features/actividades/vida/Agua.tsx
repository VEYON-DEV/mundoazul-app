import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSetDayCounter, useToday } from '../../../api/game';
import { prefersReducedMotion, success } from '../../../lib/feedback';
import { useVoiceCommands, type VoiceCommand } from '../../../lib/voice';
import { space } from '../../../theme';
import { Celebration } from '../../../ui/Celebration';
import { Anillo, color, entrar, fuente, PieAcciones, type Accion } from '../../../ui/adn';
import { Notice } from '../../../ui/kit';
import type { ActivityProps } from '../types';
import { AGUA, VIDA } from './comun';
import { ALTO_POR_ANCHO, Vaso } from './Vaso';

/*
 * Meta de agua (Jardín de la Vida): 8 vasos que se llenan con una ola al
 * tocarlos y se vacían si fue un error. El contador del día se guarda en el
 * servidor (useSetDayCounter('agua')). La cápsula de arriba lleva la cuenta y
 * tu personaje dice en el globo cómo vas.
 *
 * Referencias (orientación general, no indicación médica):
 * - MINSA / INS-CENAN, "Guías alimentarias para la población peruana" (2019,
 *   RM 1353-2018/MINSA): tomar de 6 a 8 vasos de agua al día.
 * - Volkert D. et al., "ESPEN guideline on clinical nutrition and hydration in
 *   geriatrics", Clin Nutr 2019;38(1):10-47: ofrecer al menos 1,6 L (mujeres) y
 *   2,0 L (hombres) de bebidas al día, salvo que una condición clínica pida otra cosa.
 * - OMS, "Keep fit for life: meeting the nutritional needs of older persons"
 *   (2002): con la edad disminuye la sensación de sed y sube el riesgo de
 *   deshidratación.
 */

const META = 8;
const COLUMNAS = 4;
const GAP = 12;
/** Margen del mantel alrededor de los vasos y su borde de abajo. */
const MANTEL = 12;
const BORDE_MANTEL = 6;
/** Con letra grande los vasos no bajan de este ancho; la pantalla se desliza. */
const LADO_MIN = 44;

function mensaje(vasos: number): string {
  if (vasos === 0) return 'Empieza con un vaso ahora.';
  if (vasos < META / 2) return '¡Buen comienzo! Sigue a tu ritmo.';
  if (vasos === META / 2) return '¡Vas por la mitad!';
  if (vasos < META) return META - vasos === 1 ? '¡Ya casi! Te falta 1 vaso.' : `¡Ya casi! Te faltan ${META - vasos} vasos.`;
  return '¡Meta cumplida!';
}

export default function Agua({ onComplete, say, mostrar, avance }: ActivityProps) {
  const today = useToday();
  const guardar = useSetDayCounter('agua');
  const [propio, setPropio] = useState<number | null>(null);
  const vasos = Math.min(META, propio ?? today.data?.counters.agua ?? 0);
  const [burst, setBurst] = useState(0);
  const [mesa, setMesa] = useState({ w: 0, h: 0 });
  const terminado = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const reducir = prefersReducedMotion();

  // La cápsula de arriba muestra cuántos vasos van («3/8»).
  useEffect(() => {
    avance?.({ hecho: vasos, total: META });
  }, [avance, vasos]);

  const completar = () => {
    if (terminado.current) return;
    terminado.current = true;
    success();
    setBurst((b) => b + 1);
    say('¡Lo lograste! Ocho vasos de agua hoy. Tu cuerpo te lo agradece.');
    timer.current = setTimeout(() => onComplete({ score: 100, data: { vasos: META } }), reducir ? 800 : 2200);
  };

  const cambiar = (valor: number) => {
    const v = Math.max(0, Math.min(META, valor));
    if (v === vasos) return;
    setPropio(v);
    guardar.mutate(v);
    if (v < vasos) {
      // Si se equivocó justo al llegar a 8, no se da por terminada.
      if (timer.current && v < META) {
        clearTimeout(timer.current);
        timer.current = null;
        terminado.current = false;
      }
      mostrar?.(mensaje(v));
      return;
    }
    if (v === META / 2) say('¡Vas por la mitad! Cuatro vasos de agua. Sigue así.');
    else if (v === META) completar();
    else mostrar?.(mensaje(v));
  };

  const voz = useRef({ uno: () => {}, quitar: () => {}, listo: () => {} });
  voz.current = {
    uno: () => cambiar(vasos + 1),
    quitar: () => cambiar(vasos - 1),
    listo: () => (vasos >= META ? completar() : say(`Llevas ${vasos} ${vasos === 1 ? 'vaso' : 'vasos'}. Te faltan ${META - vasos}.`)),
  };
  useVoiceCommands(
    useMemo<VoiceCommand[]>(
      () => [
        { phrases: ['un vaso', 'tomé un vaso', 'otro vaso', 'ya tomé agua'], label: 'Un vaso', run: () => voz.current.uno() },
        { phrases: ['quitar un vaso', 'me equivoqué'], label: 'Quitar un vaso', run: () => voz.current.quitar() },
        { phrases: ['listo', 'terminar'], label: 'Listo', run: () => voz.current.listo() },
      ],
      [],
    ),
  );

  const yaCumplida = vasos >= META && !terminado.current;
  // Los vasos tan grandes como quepan en el mantel, a lo ancho y a lo alto.
  const porAncho = (mesa.w - MANTEL * 2 - GAP * (COLUMNAS - 1)) / COLUMNAS;
  const porAlto = (mesa.h - MANTEL * 2 - BORDE_MANTEL - GAP) / 2 / ALTO_POR_ANCHO;
  const lado = mesa.w > 0 ? Math.floor(Math.max(LADO_MIN, Math.min(porAncho, porAlto))) : 0;

  const principal: Accion | null = yaCumplida
    ? { texto: 'Listo', icono: 'check', onPress: completar }
    : vasos < META
      ? { texto: 'Tomé un vaso', icono: 'check', onPress: () => cambiar(vasos + 1) }
      : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.cuenta}>
          <Animated.View entering={entrar(0)} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${vasos} de ${META} vasos. ${mensaje(vasos)}`}>
            <Anillo valor={vasos / META} tinte={AGUA.medio} pista="#E3F2FB" tam={112} grosor={12}>
              <Animated.Text key={vasos} entering={reducir ? undefined : ZoomIn.springify().damping(10)} style={styles.numero}>
                {vasos}
              </Animated.Text>
              <Text style={styles.deMeta}>de {META}</Text>
            </Anillo>
          </Animated.View>
          <View style={styles.cuentaTexto}>
            <Text style={styles.titulo}>vasos de agua</Text>
            <Text style={styles.medico}>Si tu médico te indicó tomar menos líquido, sigue su indicación.</Text>
          </View>
        </View>

        {/* La mesa: los ocho vasos sobre un mantel claro. */}
        <View
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            setMesa((m) => (m.w === w && m.h === h ? m : { w, h }));
          }}
          style={styles.vasos}
        >
          {lado > 0
            ? Array.from({ length: META }, (_, i) => (
                <Vaso key={i} n={i + 1} lleno={i < vasos} ancho={lado} reducir={reducir} onPress={() => cambiar(i < vasos ? vasos - 1 : vasos + 1)} />
              ))
            : null}
        </View>

        {guardar.isError ? <Notice text="No pudimos guardar tu vaso. Revisa tu conexión a internet." /> : null}
        {yaCumplida && propio === null ? <Notice tone="ok" text="Ya cumpliste tu meta de agua de hoy." /> : null}
      </ScrollView>

      {principal ? (
        <View style={styles.pie}>
          <PieAcciones
            principal={principal}
            enlace={vasos > 0 && !terminado.current ? { texto: 'Quitar uno', etiqueta: 'Quitar un vaso', onPress: () => cambiar(vasos - 1) } : null}
          />
        </View>
      ) : null}
      <Celebration burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  // El mantel se estira hasta el pie; con letra grande, la pantalla se desliza.
  scroll: { flexGrow: 1, gap: space.md },
  cuenta: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cuentaTexto: { flex: 1, gap: 4 },
  numero: { fontFamily: fuente.titulo, fontSize: 48, lineHeight: 52, color: AGUA.hondo },
  deMeta: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 20, color: AGUA.hondo, marginTop: -4 },
  titulo: { fontFamily: fuente.titulo, fontSize: 24, lineHeight: 28, color: color.tinta },
  // Aviso de salud: una línea roja corta.
  medico: { fontFamily: fuente.fuerte, fontSize: 16, lineHeight: 21, color: color.peligro },
  vasos: {
    flexGrow: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignContent: 'center',
    gap: GAP,
    padding: MANTEL,
    borderRadius: 26,
    backgroundColor: VIDA.suave,
    borderBottomWidth: BORDE_MANTEL,
    borderBottomColor: VIDA.borde,
  },
  pie: { paddingTop: space.sm },
});
