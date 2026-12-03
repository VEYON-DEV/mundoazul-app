import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';
import { notebook } from './notebook-tokens';

/*
 * Controles de elegir del cuaderno: opciones en lista vertical de ancho
 * completo (se leen bien con letra grande) y un contador con − y +.
 */

export interface Option<T extends string> {
  value: T;
  label: string;
  icon: IconName;
  /** Una segunda línea, más suave (por ejemplo, la fecha). */
  note?: string;
}

/** `title` solo nombra el grupo para el lector: el título visible ya está arriba. */
export function Choices<T extends string>({ title, hint, options, selected, multi = false, disabled, onPick }: {
  title: string;
  hint: string | null;
  options: readonly Option<T>[];
  selected: readonly T[];
  multi?: boolean;
  disabled: boolean;
  onPick: (value: T) => void;
}) {
  return (
    <View style={styles.fields}>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={styles.options} accessibilityRole={multi ? 'list' : 'radiogroup'} accessibilityLabel={title}>
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <PressableScale
              key={o.value}
              scaleTo={0.98}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityLabel={o.note ? `${o.label}, ${o.note}` : o.label}
              // aria-*: los entiende el celular y también react-native-web (que ignora accessibilityState.checked).
              aria-checked={on}
              aria-disabled={disabled}
              disabled={disabled}
              onPress={() => onPick(o.value)}
              style={[styles.option, on && styles.optionOn]}
            >
              <Icon name={o.icon} size={30} />
              <View style={styles.optionText}>
                <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{o.label}</Text>
                {o.note ? <Text style={styles.optionNote}>{o.note}</Text> : null}
              </View>
              <View style={[styles.mark, multi ? styles.box : styles.dot, on && styles.markOn]}>
                {on ? <Icon name="check" size={18} color={colors.paper} /> : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** Un número que sube y baja con dos botones grandes; también responde a los gestos del lector. */
export function Stepper({ label, value, min, max, unit, step, disabled, onStep }: {
  label: string;
  value: number;
  min: number;
  max: number;
  /** «minutos», «días»: lo que se lee debajo del número. */
  unit: string;
  /** Lo que dicen los botones («5» → «−5» y «+5»). */
  step: string;
  disabled: boolean;
  onStep: (direction: 1 | -1) => void;
}) {
  return (
    <View style={styles.stepper}>
      <StepButton label={`Menos ${unit}`} text={`−${step}`} disabled={disabled || value <= min} onPress={() => onStep(-1)} />
      <View
        accessible
        role="slider"
        accessibilityLabel={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} ${unit}`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => !disabled && onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={styles.value}
      >
        <Text style={styles.number}>{value}</Text>
        <Text style={styles.unit}>{unit}</Text>
      </View>
      <StepButton label={`Más ${unit}`} text={`+${step}`} disabled={disabled || value >= max} onPress={() => onStep(1)} />
    </View>
  );
}

function StepButton({ label, text, disabled, onPress }: { label: string; text: string; disabled: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} aria-disabled={disabled} disabled={disabled} onPress={onPress} style={[styles.step, disabled && styles.stepOff]}>
      <Text style={styles.stepText}>{text}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.sm },
  hint: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  options: { gap: space.sm },
  option: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: notebook.ruleStrong,
    backgroundColor: colors.paper,
  },
  optionOn: { borderColor: colors.azul, borderWidth: 3, backgroundColor: colors.azulSuave },
  optionText: { flex: 1, gap: 2 },
  optionLabel: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink },
  optionLabelOn: { color: colors.azulHondo },
  optionNote: { fontFamily: fonts.body, fontSize: 16, lineHeight: 21, color: colors.ink2 },
  mark: { width: 30, height: 30, borderWidth: 3, borderColor: notebook.ruleStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper },
  dot: { borderRadius: 15 },
  box: { borderRadius: 8 },
  markOn: { borderColor: colors.azul, backgroundColor: colors.azul },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  step: { width: 72, minHeight: 64, borderRadius: radius.md, backgroundColor: colors.azulSuave, borderWidth: 2, borderColor: '#C9D8F7', alignItems: 'center', justifyContent: 'center' },
  stepOff: { opacity: 0.45 },
  stepText: { fontFamily: fonts.bold, fontSize: 22, color: colors.azulHondo },
  value: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.md, backgroundColor: colors.paper, borderWidth: 2, borderColor: notebook.rule },
  number: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46, color: colors.ink },
  unit: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink2 },
});
