import { View } from 'react-native';
import { BigButton, Notice } from '../../ui/kit';
import type { useAvatarEditing } from './use-avatar-editing';

/**
 * Los avisos de Guardar, arriba del probador: por qué no se puede guardar, un
 * cambio hecho en otro lugar que hay que mirar antes, o un guardado sin
 * confirmar que se reintenta igual.
 */
export function SaveNotices({ editing }: { editing: ReturnType<typeof useAvatarEditing> }) {
  if (editing.unsupported) {
    return <Notice tone="info" text="Ahora no puedo guardar tu personaje: el servidor todavía no tiene esta versión. Puedes probar piezas, pero no se guardarán." />;
  }
  if (editing.conflict) {
    return (
      <View style={{ gap: 8 }}>
        <Notice tone="info" text="Tu personaje cambió en otro lugar. Mira cómo quedó; tu versión queda en «Deshacer»." />
        <BigButton compact kind="soft" icon="ojo" label="Ver el guardado" onPress={() => void editing.reviewSaved()} />
        {editing.error ? <Notice text={editing.error} /> : null}
      </View>
    );
  }
  return (
    <>
      {editing.error ? <Notice text={editing.error} /> : null}
      {editing.retry ? <BigButton compact kind="soft" icon="rotar" label="Reintentar el mismo guardado" loading={editing.saving} onPress={editing.retry} /> : null}
    </>
  );
}
