import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AvatarEditor } from '../../src/features/avatar/AvatarEditor';
import { FromPhotos } from '../../src/features/avatar/FromPhotos';
import { SaveNotices } from '../../src/features/avatar/save-notices';
import { useAvatarEditing } from '../../src/features/avatar/use-avatar-editing';
import { success } from '../../src/lib/feedback';
import { colors, radius, shadow, type } from '../../src/theme';
import { Celebration } from '../../src/ui/Celebration';
import { FieldBubble } from '../../src/ui/FieldBubble';
import { Icon, type IconName } from '../../src/ui/icons';
import { GuideSays, Notice, Screen, Steps } from '../../src/ui/kit';
import { Appear, PressableScale } from '../../src/ui/motion';
import { FieldStage } from '../../src/world/FieldStage';

type Step = 'elegir' | 'fotos' | 'editor';

const GREETING = '¡Hola! Vamos a crear tu personaje: se parecerá a ti y te acompañará en cada isla. ¿Cómo prefieres hacerlo?';

/*
 * Crear tu personaje en el registro: con fotos o a mano. Lo que se edita parte
 * de lo guardado al elegir. Se publica al confirmar en la revisión de fotos o en el probador.
 */
export default function CrearAvatar() {
  const { fontScale } = useWindowDimensions();
  const [step, setStep] = useState<Step>('elegir');
  const [burst, setBurst] = useState(0);
  const editing = useAvatarEditing(step !== 'elegir', () => {
    success();
    setBurst((b) => b + 1);
    // Un momento para ver el confeti antes de seguir.
    setTimeout(() => router.replace('/'), 1100);
  });
  const { me, draft } = editing;

  if (step !== 'elegir' && !draft) {
    return (
      <Screen scroll={false}>
        <SceneSteps />
        {me.isError ? <Notice text={me.error.message} /> : <ActivityIndicator color={colors.azul} accessibilityLabel="Cargando tu personaje" />}
      </Screen>
    );
  }

  if (step === 'editor' && draft) {
    // El estudio ocupa toda la pantalla; los pasos y los avisos flotan arriba.
    return (
      <View style={{ flex: 1 }}>
        <AvatarEditor
          key={draft.n}
          initial={draft.config}
          {...(draft.undo ? { undoTo: draft.undo } : {})}
          saveLabel="Listo, este soy yo"
          saving={editing.saving}
          blocked={editing.unsupported || editing.conflict}
          review={draft.source === 'fotos'}
          gesture={{ kind: 'wave', key: 1 }}
          header={
            <>
              <SceneSteps />
              <SaveNotices editing={editing} />
            </>
          }
          onSave={editing.save}
        />
        <Celebration burst={burst} />
      </View>
    );
  }

  if (step === 'fotos' && draft) {
    return (
      <FromPhotos
        base={draft}
        consented={me.data?.consents.fotos?.accepted === true && !me.data.consents.fotos.outdated}
        saving={editing.saving}
        onBack={() => setStep('elegir')}
        onDiscard={() => {
          // Descartar vuelve a lo guardado; con un guardado sin confirmar se queda en las fotos con el aviso.
          if (!editing.resetToSaved()) return false;
          setStep('editor');
          return true;
        }}
        onDraft={(next) => {
          editing.open(next);
          setStep('editor');
        }}
        onSave={(next) => editing.saveDraft(next, () => setStep('editor'))}
      />
    );
  }

  const choices = (
    <>
      <Appear order={2}>
        <Choice
          icon="camara"
          colors={['#FFE6A8', '#FFC86B']}
          title="Con mis fotos"
          text="Con 1 o 2 fotos te propongo las piezas; tú las revisas antes de guardar."
          // Un guardado sin confirmar se comprueba en el probador antes de pedir fotos.
          onPress={() => setStep(editing.retry ? 'editor' : 'fotos')}
        />
      </Appear>
      <Appear order={3}>
        <Choice icon="mano" colors={['#CFE0FF', '#9DBEFF']} title="Lo armo yo" text="Eliges cada parte: cara, cabello, ropa y más." onPress={() => setStep('editor')} />
      </Appear>
    </>
  );
  // Con letra grande el saludo y las opciones no caben sobre la escena: van en una pantalla que se desliza.
  if (fontScale >= 1.3) {
    return (
      <Screen>
        <Steps current={1} total={3} label="Tu personaje" />
        <GuideSays avatar={me.data?.avatar ?? DEFAULT_AVATAR} text={GREETING} />
        {choices}
      </Screen>
    );
  }
  // Tu personaje de ejemplo te recibe en tu ciudad y te pregunta cómo armarlo.
  return (
    <FieldStage
      config={me.data?.avatar ?? DEFAULT_AVATAR}
      island="ciudad"
      gesture={{ kind: 'wave', key: 1 }}
      top={
        <>
          <SceneSteps />
          <FieldBubble text={GREETING} />
        </>
      }
      bottom={choices}
    />
  );
}

/** Los pasos del registro, legibles sobre la escena. */
function SceneSteps() {
  return (
    <View style={styles.steps}>
      <Steps current={1} total={3} label="Tu personaje" />
    </View>
  );
}

function Choice({ icon, colors: tile, title, text, onPress }: { icon: IconName; colors: readonly [string, string]; title: string; text: string; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} onPress={onPress} scaleTo={0.97} style={[styles.choice, shadow.card]}>
      <LinearGradient colors={tile} style={styles.choiceIcon}>
        <Icon name={icon} size={36} color={colors.ink} fill="#FFFFFF" />
      </LinearGradient>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.label, styles.choiceTitle]}>{title}</Text>
        <Text style={[type.bodyMuted, styles.choiceText]}>{text}</Text>
      </View>
      <Icon name="derecha" size={26} color={colors.ink2} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  // La cápsula de los pasos ya se lee sobre la escena: sin fondo detrás.
  steps: { alignSelf: 'stretch' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: 14 },
  choiceIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  choiceTitle: { fontSize: 20, lineHeight: 25 },
  choiceText: { fontSize: 16, lineHeight: 21 },
});
