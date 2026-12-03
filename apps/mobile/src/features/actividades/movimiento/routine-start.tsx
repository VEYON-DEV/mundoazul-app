import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { color, fuente } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { BigButton } from '../../../ui/kit';
import { letraValle, Opcion, Placa, VALLE } from './movement-kit';
import { type Passport, PASSPORTS, passportLabel } from './passport-model';
import { SeatedGlyph, StandingGlyph, TorsoGlyph } from './posture-glyphs';
import type { Form } from './routine-model';
import { PROGRAM_WEEKS, type Wheel, WHEEL_FOR } from './wheel-routines';

/** Ancho desde el que las tres formas van una al lado de la otra (crece con la letra del sistema). */
const OPTION_W = 96;

/**
 * Antes de empezar, todo a la vista y sin menús: el nivel en tres botones con su dibujo, la cámara
 * en dos (con o sin), la rueda de tu prueba física y el aviso de cuándo detenerse. Lo elegido la vez
 * pasada ya viene puesto: empezar es un toque. `planned`: la forma de tu plan, que no se cambia aquí.
 */
export function RutinaInicio({
  form,
  wheel,
  chosen,
  onPick,
  camera,
  company,
  planned,
}: {
  form: Form;
  wheel: WheelControl;
  chosen: { wheel: Wheel; plus: boolean } | null;
  onPick: (level: Form) => void;
  camera: { available: boolean; on: boolean; set: (on: boolean) => void };
  company: boolean;
  planned: Form | null;
}) {
  const { saved } = wheel;
  const rueda = chosen ? `Hoy: rueda ${passportLabel(chosen)}` : saved ? `Rueda ${passportLabel(saved)} · Mi prueba física` : 'Mi rueda · Mi prueba física';
  return (
    <Placa>
      {planned ? (
        <Text style={letraValle.fuerte}>Hoy sigues tu plan: {LEVELS.find((l) => l.level === planned)!.title.toLowerCase()}.</Text>
      ) : (
        <View style={styles.niveles} accessibilityRole="radiogroup" accessibilityLabel="Cómo lo hacemos">
          {LEVELS.map((l) => (
            <Opcion
              key={l.level}
              vertical
              rol="radio"
              dibujo={l.glyph}
              texto={l.corto}
              on={!chosen && form === l.level}
              etiqueta={`${l.title}. ${l.text}`}
              onPress={() => onPick(l.level)}
              style={styles.nivel}
            />
          ))}
        </View>
      )}
      {camera.available ? (
        <>
          <View style={styles.par} accessibilityRole="radiogroup" accessibilityLabel="Cámara">
            <Opcion rol="radio" dibujo={<Icon name="camara" size={26} color={camera.on ? VALLE.hondo : color.tinta2} />} texto="Con cámara" on={camera.on} onPress={() => camera.set(true)} style={styles.grow} />
            <Opcion rol="radio" texto="Sin cámara" on={!camera.on} onPress={() => camera.set(false)} style={styles.grow} />
          </View>
          {camera.on ? <Text style={styles.nota}>La cámara queda en tu celular: no se graba ni se envía.</Text> : null}
        </>
      ) : (
        <Text style={styles.nota}>En este celular te acompaño con un ritmo de guía.</Text>
      )}
      {planned ? null : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${rueda}. Toca para elegir tu rueda o abrir Mi prueba física.`} onPress={wheel.open} style={styles.rueda} hitSlop={6}>
          <Text style={[styles.ruedaTexto, chosen && styles.ruedaHoy]}>{rueda}</Text>
          <Icon name="derecha" size={22} color={VALLE.hondo} />
        </Pressable>
      )}
      <View style={styles.cuidado}>
        <Icon name="alerta" size={24} color={color.peligro} />
        <Text style={[styles.safetyText, styles.warn, styles.grow]}>
          Silla firme, sin ruedas, contra la pared. Si te duele el pecho, te mareas o te falta el aire, detente.
          {company ? ' Lo de pie, con alguien cerca.' : ''}
        </Text>
      </View>
    </Placa>
  );
}

const LEVELS: readonly { level: Form; glyph: ReactNode; title: string; corto: string; text: string }[] = [
  { level: 'torso', glyph: <TorsoGlyph size={46} />, title: 'Torso y brazos', corto: 'Torso', text: 'Brazos y respiración, sentado. Sin piernas.' },
  { level: 'sentado', glyph: <SeatedGlyph size={46} />, title: 'Sentado', corto: 'Sentado', text: 'Todos los ejercicios en la silla.' },
  { level: 'de-pie', glyph: <StandingGlyph size={46} />, title: 'Sentado y de pie', corto: 'De pie', text: 'Algunos de pie, agarrado de la silla.' },
];

/**
 * Elegir una forma cambia la propuesta. La confirmación de seguridad inicia la
 * rutina. `chosen`: la rueda elegida para hoy, si la hay (entonces su fila
 * queda marcada y ninguna forma).
 */
export function LevelChoice({ onPick, selected, wheel, chosen = null }: { onPick: (level: Form) => void; selected: Form | null; wheel: WheelControl; chosen?: { wheel: Wheel; plus: boolean } | null }) {
  const basis = OPTION_W * useWindowDimensions().fontScale;
  if (wheel.picking) return <WheelPicker wheel={wheel} />;
  return (
    <View style={styles.choice}>
      {LEVELS.map((l) => (
        <Opcion
          key={l.level}
          vertical
          dibujo={l.glyph}
          texto={l.title}
          on={selected === l.level}
          etiqueta={`${l.title}. ${l.text}`}
          onPress={() => onPick(l.level)}
          style={[styles.grow, { flexBasis: basis }]}
        />
      ))}
      <WheelRow wheel={wheel} chosen={chosen} />
    </View>
  );
}

/** La rueda de tu doctora: la guardada resaltada, u otra solo por hoy. Nunca la elige la app. */
export interface WheelControl {
  saved: Passport | null;
  /** Semana del programa con la rueda guardada. */
  week: number | null;
  picking: boolean;
  /** La letra que dijiste y espera tu «sí» (o que la toques). */
  proposed: { wheel: Wheel; plus: boolean } | null;
  open: () => void;
  close: () => void;
  choose: (pick: { wheel: Wheel; plus: boolean }) => void;
  /** Abre Mi prueba física, que calcula la letra. */
  findLetter: () => void;
}

const wheelText = (p: { wheel: Wheel; plus: boolean }) => `${WHEEL_FOR[p.wheel]}${p.plus ? ' Con riesgo de caídas.' : ''}`;

function WheelRow({ wheel, chosen }: { wheel: WheelControl; chosen: { wheel: Wheel; plus: boolean } | null }) {
  const { saved, week } = wheel;
  const sub = saved && week ? (week > PROGRAM_WEEKS ? `Semana ${week}: pide otra evaluación` : `Semana ${week} de ${PROGRAM_WEEKS}`) : 'La letra de tu pasaporte, de la A a la D';
  const shown = chosen ?? saved;
  return (
    <Opcion
      dibujo={<Text style={[styles.badgeText, !shown && styles.badgeEmpty]}>{shown ? passportLabel(shown) : '?'}</Text>}
      texto={saved ? `Mi rueda ${passportLabel(saved)}` : 'Mi rueda de ejercicios'}
      detalle={sub}
      final={<Icon name="derecha" size={26} color={VALLE.hondo} />}
      on={chosen !== null}
      etiqueta={saved ? `Mi rueda ${passportLabel(saved)}. ${wheelText(saved)} ${sub}.` : `Mi rueda de ejercicios. ${sub}.`}
      pista={saved ? 'Muestra tu letra, u otra para hoy' : 'Elige la letra que te dieron'}
      onPress={wheel.open}
      style={styles.full}
    />
  );
}

/**
 * Las seis letras del pasaporte, como las escribe la doctora, con la tuya
 * resaltada. Al tocar una, queda elegida para hoy y se confirma con «Sí, empezar».
 */
function WheelPicker({ wheel }: { wheel: WheelControl }) {
  const basis = 88 * useWindowDimensions().fontScale;
  const { saved } = wheel;
  return (
    <Placa>
      <Text style={letraValle.titulo} accessibilityRole="header">
        {saved ? '¿Cuál hacemos hoy?' : '¿Qué letra te dieron?'}
      </Text>
      {wheel.saved && wheel.week && wheel.week > PROGRAM_WEEKS ? (
        <Text style={letraValle.suave}>Si te volvieron a evaluar, toca tu letra: empiezan otras {PROGRAM_WEEKS} semanas.</Text>
      ) : null}
      <View style={styles.choice}>
        {PASSPORTS.map((p) => {
          const label = passportLabel(p);
          const mark = wheel.proposed ?? saved;
          const on = mark?.wheel === p.wheel && mark.plus === p.plus;
          const mine = saved?.wheel === p.wheel && saved.plus === p.plus;
          return (
            <Opcion
              key={label}
              letra
              texto={label}
              detalle={mine ? 'Tu letra' : undefined}
              on={on}
              resaltar={mine}
              etiqueta={`Rueda ${label}${mine ? ', tu letra' : ''}. ${wheelText(p)}`}
              onPress={() => wheel.choose(p)}
              style={[styles.grow, { flexBasis: basis }]}
            />
          );
        })}
      </View>
      {wheel.proposed ? (
        <BigButton label={`Sí, la ${passportLabel(wheel.proposed)}`} icon="check" hint="Empieza esa rueda" onPress={() => wheel.choose(wheel.proposed!)} />
      ) : null}
      <View style={styles.choice}>
        {wheel.proposed ? null : (
          <BigButton
            label={saved ? 'Cambiar mi letra' : '¿No sabes tu letra?'}
            icon="objetivos"
            kind="ghost"
            hint={saved ? 'Abre Mi prueba física: hazla otra vez o elige la que te dieron' : 'Abre Mi prueba física, que la calcula con tres pruebas'}
            onPress={wheel.findLetter}
            style={styles.grow}
          />
        )}
        {/* «Volver» por voz sale de la actividad: este botón dice otra cosa. */}
        <BigButton label="Otras formas" icon="atras" kind="ghost" hint="Vuelve a las formas de hacer la rutina" onPress={wheel.close} style={styles.grow} />
      </View>
    </Placa>
  );
}

/**
 * Lo que hace la cámara y lo que no, antes de pedir el permiso. Sin cámara se
 * ve el mismo camino. `toggle`: al empezar, la ficha que la pone o la quita.
 */
export function CameraInvite({ available, toggle }: { available: boolean; toggle?: { on: boolean; onPress: () => void } }) {
  return (
    <Placa>
      <View style={styles.invite}>
        <View style={styles.inviteIcon}>
          <Icon name="camara" size={34} color={VALLE.hondo} />
        </View>
        <View style={styles.inviteBody}>
          <Text style={letraValle.fuerte}>{available ? 'Puedo acompañarte viendo tus movimientos.' : 'En este celular lo hacemos con un ritmo de guía.'}</Text>
          <Text style={letraValle.suave}>
            {available ? 'La cámara queda en tu celular: no se guarda ni se envía video. También podemos hacerlo sin ella.' : 'Yo llevo el ritmo y al final me dices si lo hiciste.'}
          </Text>
        </View>
      </View>
      {toggle ? (
        <Opcion
          rol="switch"
          dibujo={<Icon name="camara" size={30} color={toggle.on ? VALLE.hondo : color.tinta2} />}
          texto={toggle.on ? 'Con cámara (toca para quitarla)' : 'Sin cámara (toca para usarla)'}
          on={toggle.on}
          onPress={toggle.onPress}
        />
      ) : null}
    </Placa>
  );
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1, flexShrink: 1 },
  niveles: { flexDirection: 'row', gap: 8 },
  nivel: { flex: 1 },
  par: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  nota: { fontFamily: fuente.texto, fontSize: 17, lineHeight: 22, color: color.tinta2 },
  rueda: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ruedaTexto: { fontFamily: fuente.titulo, fontSize: 19, color: VALLE.hondo, textDecorationLine: 'underline' },
  ruedaHoy: { textDecorationLine: 'none' },
  cuidado: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  full: { flexBasis: '100%' },
  choice: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  safetyText: { fontFamily: fuente.texto, fontSize: 18, lineHeight: 24, color: color.tinta },
  warn: { fontFamily: fuente.fuerte, color: color.peligro },
  badgeText: { fontFamily: fuente.titulo, fontSize: 26, lineHeight: 30, color: VALLE.hondo },
  badgeEmpty: { color: color.tinta2 },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inviteIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  inviteBody: { flex: 1, minWidth: 0, gap: 4 },
});
