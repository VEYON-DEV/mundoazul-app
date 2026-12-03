import type { TodayResponse } from '@mundoazul/shared';
import { useQuery } from '@tanstack/react-query';
import { useSession } from '../../api/queries';
import { todayKey } from '../../api/game';
import { api } from '../../api/http';

/** Projection of the existing agenda, with cache and request bound to this exact owner/session. */
export function useNotebookToday() {
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  const query=useQuery({queryKey:[...todayKey,userId??null,sessionId??null],enabled:Boolean(userId&&sessionId),
    queryFn:({signal})=>api<TodayResponse>('/today',{signal,sessionId}),staleTime:30_000});
  return {phase:query.isError?'error' as const:query.data?'ready' as const:'loading' as const,snapshot:query.data??null};
}
