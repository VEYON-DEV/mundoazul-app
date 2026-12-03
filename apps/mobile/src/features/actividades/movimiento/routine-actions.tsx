import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Boton } from '../../../ui/adn';
import { PausaGrande } from './movement-kit';
import type { useRoutineController } from './use-routine-controller';

type Routine = ReturnType<typeof useRoutineController>;

/**
 * Las respuestas de cada momento. Mientras el cuerpo trabaja (explicación,
 * ejercicio, descanso, encuadre) solo hay una «Pausa» enorme; las preguntas
 * tienen una acción principal y, a su lado o debajo, la otra.
 */
export function routineActions(r: Routine): ReactNode {
  const go = r.dispatch;
  switch (r.p.kind) {
    case 'inicio': {
      if (r.wheel.picking) return null;
      return (
        <>
          <Boton texto="Empezar" icono="derecha" onPress={r.start} style={styles.empezar} />
          <Boton texto="Aún no" variante="claro" onPress={r.notReady} style={styles.aunNo} />
        </>
      );
    }
    case 'camara':
      return null;
    case 'encuadre':
      return r.framingPaused ? (
        <>
          <Boton texto="Seguir" onPress={r.resume} style={styles.pair} />
          <Boton texto="Sin cámara" variante="claro" onPress={r.toggleDuet} style={styles.pair} />
        </>
      ) : <PausaGrande onPress={r.pause} />;
    case 'listo':
    case 'demostracion':
    case 'preparado':
      return (
        <>
          <PausaGrande onPress={r.pause} />
          {r.speechStatus === 'interrupted' && r.p.kind === 'listo'
            ? <Boton texto="Ver demostración" variante="claro" alto={64} onPress={r.demonstrate} style={styles.full} />
            : null}
          {r.speechStatus === 'interrupted' && r.p.kind === 'preparado'
            ? <Boton texto="Estoy listo" icono="derecha" onPress={r.startPractice} style={styles.full} />
            : null}
          {r.speechStatus === 'interrupted'
            ? <Boton texto="Repetir explicación" variante="claro" alto={64} onPress={r.repeatInstruction} style={styles.full} />
            : null}
        </>
      );
    case 'ejercicio':
    case 'descanso':
      return <PausaGrande onPress={r.pause} />;
    case 'comprobacion':
      return (
        <>
          <Boton texto="Lo hice" icono="check" onPress={() => go({ type: 'hecho' })} style={styles.pair} />
          <Boton texto="Repetir" variante="claro" pista={r.ex.serie ? 'Volvemos a hacer esta serie' : 'Volvemos a hacer este ejercicio'} onPress={() => go({ type: 'repetir' })} style={styles.pair} />
          <Boton texto="Pausa" icono="corazon" variante="suave" onPress={r.pause} style={styles.full} />
        </>
      );
    case 'pausa':
      return (
        <>
          <Boton texto="Terminar" variante="claro" pista="Termina la rutina aquí" onPress={() => go({ type: 'terminar' })} style={styles.pair} />
          <Boton texto="Seguir" icono="derecha" onPress={r.resume} style={styles.pair} />
        </>
      );
    case 'fin':
      return null;
  }
}

const styles = StyleSheet.create({
  // Dos del mismo ancho; si con letra grande no caben, la segunda baja.
  pair: { flexGrow: 1, flexBasis: 140 },
  full: { flexGrow: 1, flexBasis: '100%' },
  // La principal, ancha; «Aún no» al lado, angosta. Con letra grande, «Aún no» baja.
  empezar: { flexGrow: 2, flexBasis: 180 },
  aunNo: { flexGrow: 1, flexBasis: 110 },
});
