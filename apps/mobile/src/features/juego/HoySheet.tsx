import { activityById, ISLANDS, type Goal } from '@mundoazul/shared';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useProgress, useToday } from '../../api/game';
import { Anillo, Boton, color, Fila, fuente, Hoja, mezcla, Premio, sombra } from '../../ui/adn';
import { activityHref } from '../navegacion/destinos';
import { ACTIVITY_ICON } from './activity-icons';

type Mission = Goal & { progress: number; done: boolean };

/*
 * Desafíos del día (sección 16) en la hoja del ADN, con las mismas filas que Hoy: primero las
 * misiones que te propuso tu personaje, luego los desafíos del día. Tocar uno lo empieza.
 */
export function HoySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = useToday();
  const progress = useProgress();
  const { height } = useWindowDimensions();
  const missions = (progress.data?.missions ?? []).filter((m) => m.id.startsWith('ia-') && !m.done);
  const list = today.data?.challenges ?? [];
  const done = list.filter((c) => c.done).length;
  const go = (id: string) => {
    onClose();
    router.push(activityHref(id, 'pasear'));
  };
  const titulo = done === list.length && list.length > 0 ? '¡Completaste todos!' : `Hoy tenemos ${list.length} ${list.length === 1 ? 'desafío' : 'desafíos'}`;
  return (
    <Hoja visible={open} onCerrar={onClose} titulo={titulo} texto={list.length ? `Llevas ${done} de ${list.length}.` : undefined}>
      <ScrollView style={{ maxHeight: height * 0.56 }} contentContainerStyle={styles.lista}>
        {missions.length ? <Text style={styles.seccion}>Tus misiones</Text> : null}
        {missions.map((m, i) => (
          <MissionRow key={m.id} mission={m} orden={i} onPress={() => (m.activities[0] ? go(m.activities[0]) : onClose())} />
        ))}
        {missions.length && list.length ? <Text style={styles.seccion}>Desafíos de hoy</Text> : null}
        {list.map((c, i) => {
          const a = activityById(c.activityId);
          if (!a) return null;
          const isla = ISLANDS.find((x) => x.id === a.island);
          return (
            <Fila
              key={c.activityId}
              orden={missions.length + i}
              icono={ACTIVITY_ICON[a.id]}
              tinte={isla?.color ?? color.marca}
              titulo={a.title}
              detalle={`${a.minutes} min · ${isla?.name ?? ''}`}
              hecha={c.done}
              final={c.done ? 'visto' : <Premio valor={a.energy} />}
              onPress={() => go(a.id)}
            />
          );
        })}
      </ScrollView>
      {today.data?.bonus ? <Text style={styles.bono}>¡Ganaste el bono del día!</Text> : null}
      <Boton texto="Cerrar" variante="suave" icono="cerrar" onPress={onClose} />
    </Hoja>
  );
}

/** Una misión de tu personaje: qué hacer, cuánto vas (en su anillo) y cuánta Energía Azul da. */
function MissionRow({ mission: m, orden, onPress }: { mission: Mission; orden: number; onPress: () => void }) {
  const tinte = ISLANDS.find((i) => i.id === m.island)?.color ?? color.marca;
  const avance = m.target ? Math.min(1, m.progress / m.target) : 0;
  return (
    <Fila
      orden={orden}
      titulo={m.title}
      detalle={`${m.goal} · ${m.progress} de ${m.target}`}
      final={
        <View style={styles.misionFinal}>
          <Anillo valor={avance} tinte={tinte} tam={48} grosor={6} pista={mezcla(tinte, 0.84)} texto={`${m.progress}/${m.target}`} />
          <Premio valor={m.credits} />
        </View>
      }
      etiqueta={`${m.title}. ${m.goal}. Vas ${m.progress} de ${m.target}. Da ${m.credits} de Energía Azul.`}
      onPress={onPress}
      style={[styles.mision, { borderLeftColor: tinte }]}
    />
  );
}

const styles = StyleSheet.create({
  lista: { gap: 10, paddingBottom: 4 },
  seccion: { fontFamily: fuente.titulo, fontSize: 19, lineHeight: 24, color: color.tinta, marginTop: 4 },
  mision: { borderLeftWidth: 6, ...sombra.suave },
  misionFinal: { alignItems: 'center', gap: 4 },
  bono: { fontFamily: fuente.titulo, fontSize: 19, color: color.okTexto, textAlign: 'center' },
});
