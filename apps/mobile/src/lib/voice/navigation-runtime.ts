import type { AssistantTarget } from '@mundoazul/shared';
import { router } from 'expo-router';
import { abrirDestino, activityHref, notebookPage, originFromPath, pasearParams } from '../../features/navegacion/destinos';
import { assistantDestination, CAMERA_ROUTE } from './navigation-destinations';

export function openAssistantCamera(): void {
  abrirDestino(router, CAMERA_ROUTE);
}

/** Solo los destinos del contrato se convierten en navegación. */
export function navigateAssistantTarget(input: AssistantTarget, screen = ''): void {
  const target = assistantDestination(input);
  const [path = '', search] = screen.split('?');
  if (target.kind === 'activity') {
    const page = notebookPage(new URLSearchParams(search).get('page'));
    router.push(activityHref(target.id, originFromPath(path, page)));
  } else if (target.kind === 'island' && path === '/pasear') {
    router.setParams(pasearParams(target.id, 'dentro'));
  } else if (target.kind === 'route' || target.kind === 'island') {
    abrirDestino(router, target.href);
  }
}
