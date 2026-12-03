import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { color, Fondo, fuente, medida, Volver } from '../../ui/adn';
import { Celebration } from '../../ui/Celebration';
import { AvatarEditor } from './AvatarEditor';
import { FromPhotos } from './FromPhotos';
import type { RopaProps } from './modelo';
import { SaveNotices } from './save-notices';

/*
 * Tu ropa: el probador a pantalla completa con «Volver» arriba. Mientras llega tu personaje,
 * el fondo de la sección (marca) con un indicador; si falla, el motivo en blanco.
 */
export function Ropa(modelo: RopaProps) {
  const { draft, editing, photos, burst } = modelo;
  if (photos && draft) {
    return (
      <FromPhotos
        showSteps={false}
        base={draft}
        consented={modelo.consented}
        saving={editing.saving}
        onBack={modelo.volverDeFotos}
        onDiscard={modelo.descartarFotos}
        onDraft={modelo.usarFotos}
        onSave={modelo.guardarFotos}
      />
    );
  }
  if (!draft) {
    return (
      <Fondo tono="marca">
        <View style={styles.espera}>
          <View style={styles.volver}>
            <Volver onPress={modelo.volver} />
          </View>
          {modelo.error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {modelo.error}
            </Text>
          ) : (
            <ActivityIndicator size="large" color="#FFFFFF" accessibilityLabel="Cargando tu personaje" />
          )}
        </View>
      </Fondo>
    );
  }
  return (
    <>
      <AvatarEditor
        key={draft.n}
        initial={draft.config}
        undoTo={draft.undo}
        onPhotos={modelo.abrirFotos}
        review={draft.source === 'fotos'}
        saveLabel="Guardar"
        saving={editing.saving}
        blocked={editing.unsupported || editing.conflict}
        gesture={burst > 0 ? { kind: 'cheer', key: burst } : undefined}
        header={
          <>
            <Volver onPress={modelo.volver} />
            <SaveNotices editing={editing} />
          </>
        }
        onSave={modelo.guardar}
      />
      <Celebration burst={burst} />
    </>
  );
}

const styles = StyleSheet.create({
  espera: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: medida.margen },
  volver: { position: 'absolute', top: 56, left: medida.margen },
  error: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: '#FFFFFF', textAlign: 'center', backgroundColor: color.peligro, borderRadius: 18, padding: 14 },
});
