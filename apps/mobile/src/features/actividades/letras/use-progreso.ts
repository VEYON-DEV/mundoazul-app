import type { LetterLessonId, ProgressResponse } from '@mundoazul/shared';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { progressKeyFor, useProgress } from '../../../api/game';
import { useSession } from '../../../api/queries';
import { ordenarLecciones, progresoLetras } from './progreso';

function leerCache(key: string): LetterLessonId[] | undefined {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) : SecureStore.getItem(key);
    const data: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(data) ? ordenarLecciones(data) : undefined;
  } catch {
    return undefined;
  }
}

function guardarCache(key: string, lessons: readonly LetterLessonId[]) {
  try {
    const data = JSON.stringify(lessons);
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(key, data);
    else SecureStore.setItem(key, data);
  } catch {
    // La caché de React Query sigue disponible durante esta sesión.
  }
}

const seleccionarLecciones = (progress?: ProgressResponse) =>
  Array.isArray(progress?.lessons) ? ordenarLecciones(progress.lessons) : undefined;

export function useProgresoLetras() {
  const auth = useSession();
  const userId = auth.data?.user.id;
  const sessionId = auth.data?.session.id;
  const key = userId && `mundoazul.letras.${Array.from(userId, (char) => char.codePointAt(0)!.toString(16)).join('-')}`;
  const queryKey = progressKeyFor(userId, sessionId);
  const client = useQueryClient();
  const progress = useProgress(seleccionarLecciones);
  const cache = useMemo(() => key ? leerCache(key) : undefined, [key]);
  const [confirmadas, setConfirmadas] = useState<{ key: string; lessons: LetterLessonId[] }>();
  const respaldo = confirmadas?.key === key ? confirmadas?.lessons : cache;
  const lessons = progress.data ?? respaldo;
  useEffect(() => {
    if (key && progress.data) guardarCache(key, progress.data);
  }, [key, progress.data]);

  return {
    ...progresoLetras(lessons ?? []),
    cargando: lessons === undefined && ((auth.isPending && auth.fetchStatus === 'fetching')
      || (progress.isPending && progress.fetchStatus === 'fetching')),
    confirmarLeccion(id: LetterLessonId) {
      if (!key || !sessionId) return;
      const snapshot = client.getQueryData<ProgressResponse>(queryKey);
      const anteriores = seleccionarLecciones(snapshot) ?? leerCache(key) ?? respaldo ?? [];
      const done = ordenarLecciones([...anteriores, id]);
      guardarCache(key, done);
      setConfirmadas({ key, lessons: done });
      if (snapshot) client.setQueryData(queryKey, { ...snapshot, lessons: done });
    },
  };
}
