import type { ReactNode, Ref } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent, type ViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts, radius, space } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';
import { notebook, TOUCH_MIN } from './notebook-tokens';

/*
 * Piezas del cuaderno: el lomo con argollas, la cinta, los
 * botones de la hoja y los avisos. Lo decorativo queda oculto al lector.
 */

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/**
 * Si caben partes fijas (cabecera, avisos, botones del diálogo). Con letra muy
 * grande o pantalla baja todo se desplaza en una sola columna, para que lo fijo
 * no se coma la pantalla.
 */
export function usePinnedChrome(): boolean {
  const { fontScale, height } = useWindowDimensions();
  return fontScale <= 1.3 && height >= 600;
}

/** El lomo azul con sus argollas doradas, al borde izquierdo de la hoja. */
export function Spine() {
  return (
    <View style={styles.spine} {...hidden}>
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} style={styles.ring}>
          <View style={styles.hole} />
        </View>
      ))}
    </View>
  );
}

/** La cinta separadora dorada: asoma por arriba de la hoja, sin tapar las pestañas. */
export function Ribbon() {
  return (
    <View style={styles.ribbon} pointerEvents="none" {...hidden}>
      <Svg width={22} height={28} viewBox="0 0 22 28">
        <Path d="M2.5 0H22V28L12.25 21L2.5 28Z" fill={notebook.goldShade} />
        <Path d="M0 0H19.5V26L9.75 19L0 26Z" fill={notebook.gold} />
      </Svg>
    </View>
  );
}

/** Ícono de la familia en su recuadro de papel, o sobre el tinte de su grupo. */
export function IconTile({ name, size = 30, tint }: { name: IconName; size?: number; tint?: string }) {
  return (
    <View style={[styles.tile, { width: size + 16, height: size + 16 }, tint ? { backgroundColor: tint, borderColor: tint } : null]} {...hidden}>
      <Icon name={name} size={size} />
    </View>
  );
}

type Tone = 'quiet' | 'add' | 'danger';

/** Botón de la hoja: Cambiar (quiet), Anotar (add, borde punteado) o Quitar (danger). */
export function PaperButton(props: {
  label: string;
  /** Nombre completo para el lector, cuando el texto visible solo no alcanza («Cambiar alergia: maní»). */
  a11yLabel?: string;
  icon?: IconName;
  tone?: Tone;
  disabled?: boolean;
  /** Si despliega opciones: abiertas o cerradas, para el lector. */
  expanded?: boolean;
  onPress: (e: GestureResponderEvent) => void;
}) {
  const { label, a11yLabel, icon, tone = 'quiet', disabled, expanded, onPress } = props;
  const ink = tone === 'danger' ? colors.error : tone === 'add' ? colors.ink : colors.azulHondo;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled), ...(expanded === undefined ? {} : { expanded }) }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.97}
      style={[styles.button, styles[tone], disabled && styles.off]}
    >
      {icon ? <Icon name={icon} size={24} color={tone === 'danger' ? colors.error : colors.azul} /> : null}
      <Text style={[styles.buttonText, { color: ink }]}>{label}</Text>
    </PressableScale>
  );
}

export type StatusTone = 'ok' | 'error' | 'info' | 'warn';

const STATUS: Record<StatusTone, { back: string; ink: string; icon: IconName }> = {
  ok: { back: colors.okSoft, ink: colors.ok, icon: 'check' },
  error: { back: colors.errorSoft, ink: colors.error, icon: 'alerta' },
  info: { back: notebook.infoBack, ink: colors.azulHondo, icon: 'info' },
  warn: { back: notebook.warnBack, ink: notebook.warnInk, icon: 'alerta' },
};

/** Aviso en la hoja o en el diálogo, sin sacudidas. `focusRef` permite llevar el foco del lector hasta él. */
export function Status({ tone, text, live = false, focusRef, onClose, children }: {
  tone: StatusTone;
  text: string;
  live?: boolean;
  focusRef?: Ref<ViewInstance>;
  onClose?: () => void;
  children?: ReactNode;
}) {
  const s = STATUS[tone];
  return (
    <View style={[styles.status, { backgroundColor: s.back }]}>
      <View style={styles.statusRow}>
        <View ref={focusRef} tabIndex={-1} accessible role={live ? 'status' : undefined} accessibilityLiveRegion={live ? 'polite' : 'none'} style={styles.statusText}>
          <Icon name={s.icon} size={26} color={s.ink} />
          <Text style={[styles.statusLabel, { color: s.ink }]}>{text}</Text>
        </View>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar aviso" onPress={onClose} hitSlop={6} style={styles.close}>
            <Icon name="cerrar" size={20} color={s.ink} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export type TagTone = 'plain' | 'live' | 'done' | 'warn' | 'quiet';

const TAG: Record<TagTone, { back: string; ink: string }> = {
  plain: { back: colors.paper2, ink: colors.ink2 },
  live: { back: colors.azulSuave, ink: colors.azulHondo },
  done: { back: colors.okSoft, ink: colors.ok },
  warn: { back: notebook.warnBack, ink: notebook.warnInk },
  quiet: { back: 'transparent', ink: colors.ink2 },
};

/** Etiqueta corta de estado o de origen («En marcha», «Lo contaste tú»): ícono y texto, nunca solo color. */
export function Tag({ text, icon, tone = 'plain' }: { text: string; icon?: IconName; tone?: TagTone }) {
  const t = TAG[tone];
  return (
    <View style={[styles.tag, { backgroundColor: t.back }, tone === 'quiet' && styles.tagQuiet]}>
      {icon ? <Icon name={icon} size={18} color={t.ink} /> : null}
      <Text style={[styles.tagText, { color: t.ink }]}>{text}</Text>
    </View>
  );
}

/** Lo que pidió ver la persona (por voz o al asistente): con texto e ícono, no solo con el borde dorado. */
export function FocusMark() {
  return (
    <View style={styles.mark}>
      <Icon name="ojo" size={18} color={colors.ink} />
      <Text style={styles.markText}>Lo que pediste ver</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: notebook.gold },
  markText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  tagQuiet: { paddingHorizontal: 0 },
  tagText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  spine: {
    width: 20,
    backgroundColor: notebook.spine,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
    borderRightWidth: 3,
    borderRightColor: notebook.spineShade,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ring: { width: 13, height: 13, borderRadius: 7, backgroundColor: notebook.gold, borderWidth: 2, borderColor: notebook.goldShade, alignItems: 'center', justifyContent: 'center' },
  hole: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.azulHondo },
  ribbon: { position: 'absolute', top: -14, right: 26 },
  tile: { borderRadius: 14, backgroundColor: colors.paper, borderWidth: 2, borderColor: notebook.rule, alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: TOUCH_MIN,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
  },
  quiet: { backgroundColor: colors.azulSuave },
  add: { backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed', borderColor: notebook.ruleStrong, alignSelf: 'flex-start' },
  danger: { backgroundColor: colors.paper, borderWidth: 2, borderColor: notebook.dangerRule },
  off: { opacity: 0.5 },
  buttonText: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, flexShrink: 1 },
  status: { borderRadius: radius.md, padding: 12, gap: space.sm },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  statusText: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  statusLabel: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  close: { width: 48, height: 48, marginTop: -10, marginRight: -6, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
