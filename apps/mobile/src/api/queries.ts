import type {
  AvatarConfig,
  ConsentDecision,
  ConsentKind,
  ProfileResponse,
  ProfileUpdate,
  WorldResponse,
} from '@mundoazul/shared';
import { normalizeAvatar } from '@mundoazul/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback,useEffect,useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { authClient } from './auth-client';
import { api,ApiError } from './http';
import { AvatarSaveSession,type AvatarSaveInput } from '../lib/personalization/avatar-save';

export interface ConsentState {
  version: string;
  accepted: boolean;
  outdated: boolean;
}

export interface Me {
  profile: ProfileResponse;
  avatar: AvatarConfig | null;
  avatarRevision?:number;
  avatarConfigVersion?:4;
  consents: Record<ConsentKind, ConsentState | null>;
}

export const sessionKey = ['session'] as const;
export const meKey = ['me'] as const;

async function fetchSession() {
  const { data, error } = await authClient.getSession();
  if (error) throw new Error(error.message ?? 'No pudimos revisar tu sesión.');
  return data ?? null;
}

/**
 * Sesión de Better Auth leída con la cookie guardada en el celular. Se usa en vez
 * del hook propio de Better Auth para poder esperar a que esté al día antes de
 * navegar (después de entrar, guardar el número o salir).
 */
export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: fetchSession, staleTime: 5 * 60_000 });
}

/** Vuelve a leer la sesión del servidor y espera a tenerla antes de seguir; devuelve si hay sesión. */
export function useRefreshSession() {
  const qc = useQueryClient();
  return useCallback(async () => {
    qc.removeQueries({ queryKey: meKey });
    return Boolean(await qc.fetchQuery({ queryKey: sessionKey, queryFn: fetchSession, staleTime: 0 }));
  }, [qc]);
}

/** Formas de entrar que ofrece el servidor. Si no responde, quedan las de siempre. */
export function useEntryOptions() {
  return useQuery({ queryKey: ['entrada'], queryFn: () => api<{ google: boolean }>('/entrada'), staleTime: 10 * 60_000, retry: 1 });
}

export function useMe(enabled = true) {
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  return useQuery({queryKey:[...meKey,userId,sessionId],enabled:enabled&&Boolean(userId&&sessionId),
    queryFn:async({signal})=>{const result=await api<Me>('/me',{signal,sessionId});return {...result,avatar:result.avatar?normalizeAvatar(result.avatar):null};}});
}

export function useWorld() {
  return useQuery({ queryKey: ['world'], queryFn: () => api<WorldResponse>('/world'), staleTime: 5 * 60_000 });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileUpdate) => api<void>('/me/profile', { method: 'PUT', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: meKey, refetchType: 'all' }),
  });
}

export function useRecordConsents() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (decisions: ConsentDecision[]) => {
      for (const d of decisions) await api<void>('/me/consents', { method: 'POST', body: d });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: meKey, refetchType: 'all' }),
  });
}

export function useSaveAvatar() {
  const qc = useQueryClient();
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  const [writer]=useState(()=>new AvatarSaveSession({operationId:randomUUID,status:e=>e instanceof ApiError?e.status:null,code:e=>e instanceof ApiError?e.code??null:null,
    write:(owner,body,signal)=>api('/me/avatar',{method:'PUT',body,signal,sessionId:owner.sessionId})}));
  useEffect(()=>{writer.setIdentity(userId&&sessionId?{userId,sessionId}:null);return()=>writer.setIdentity(null);},[userId,sessionId,writer]);
  const mutation = useMutation({
    mutationFn:(input:AvatarSaveInput)=>writer.save(userId&&sessionId?{userId,sessionId}:null,input),
    onSuccess: ({ avatar,avatarRevision }) => {
      qc.setQueryData<Me>([...meKey,userId,sessionId], (prev) => (prev ? { ...prev, avatar,avatarRevision } : prev));
      return qc.invalidateQueries({ queryKey: meKey, refetchType: 'all' });
    },
  });
  return {...mutation,pendingInput:()=>writer.pendingInput(userId&&sessionId?{userId,sessionId}:null)};
}
