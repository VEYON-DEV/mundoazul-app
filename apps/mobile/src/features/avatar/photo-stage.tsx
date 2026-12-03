import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { AvatarPhotoState } from '../../lib/avatar-photo/session';
import { colors, radius, shadow, space, type } from '../../theme';
import { Icon } from '../../ui/icons';
import { BigButton, Screen, Steps } from '../../ui/kit';

/*
 * Mientras se arma el candidato: en qué paso va, con palabras, y siempre la
 * opción de cancelar (las piezas del borrador se conservan).
 */

const STAGES = [
  { phase: 'preparing', title: 'Preparar tus fotos' },
  { phase: 'looking', title: 'Mirar tus fotos y el catálogo' },
  { phase: 'rendering', title: 'Dibujar el candidato de cerca y de cuerpo entero' },
] as const;

export function PhotoStage({ state, showSteps, onCancel }: { state: AvatarPhotoState; showSteps: boolean; onCancel: () => void }) {
  const discarding = state.phase === 'discarding';
  const current = STAGES.findIndex((s) => s.phase === state.phase);
  return (
    <Screen footer={discarding ? undefined : <BigButton label="Cancelar el ajuste" kind="soft" icon="cerrar" onPress={onCancel} />}>
      {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
      <View style={styles.center}>
        <Animated.View entering={FadeIn} style={[styles.card, shadow.card]} accessibilityLiveRegion="polite">
          <Icon name={discarding ? 'borrar' : 'foto'} size={64} color={colors.azul} />
          <Text style={[type.title, styles.text]} accessibilityRole="header">
            {discarding ? 'Descartando la propuesta…' : 'Armando tu personaje…'}
          </Text>
          {discarding ? null : (
            <View style={styles.steps}>
              {STAGES.map((stage, i) => {
                const done = i < current;
                const now = i === current;
                return (
                  <View key={stage.phase} style={styles.step} accessibilityLabel={`${stage.title}: ${done ? 'listo' : now ? 'en curso' : 'pendiente'}`}>
                    {now ? <ActivityIndicator color={colors.azul} /> : <Icon name={done ? 'check' : 'reloj'} size={24} color={done ? colors.ok : colors.ink2} />}
                    <Text style={[now ? type.label : type.bodyMuted, { flex: 1 }]}>{stage.title}</Text>
                  </View>
                );
              })}
            </View>
          )}
          {state.message ? <Text style={[type.bodyMuted, styles.text]}>{state.message}</Text> : null}
        </Animated.View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { paddingTop: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: radius.lg, padding: space.lg, alignItems: 'center', gap: space.sm },
  text: { textAlign: 'center' },
  steps: { alignSelf: 'stretch', gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
});
