import type { ProfileResponse } from '@mundoazul/shared';

type Identidad = Pick<ProfileResponse, 'name' | 'nickname'>;
const clean = (value?: string | null) => value?.trim().replace(/\s+/g, ' ') ?? '';

export function nombreVisible(profile: Identidad): string {
  return clean(profile.nickname) || clean(profile.name);
}

export function accountDataText(profile: Identidad & Pick<ProfileResponse, 'phoneNumber'>) {
  const nombre = clean(profile.name);
  const titulo = nombreVisible(profile);
  const phone = profile.phoneNumber ? `Celular ${profile.phoneNumber}` : 'Sin número guardado';
  const detalle = nombre && nombre.toLocaleLowerCase('es') !== titulo.toLocaleLowerCase('es') ? `${nombre} · ${phone}` : phone;
  return { titulo, detalle, etiqueta: [titulo, detalle].filter(Boolean).join('. ') };
}
