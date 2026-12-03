import type { CuadernoPaginaProps } from './modelo';
import { PersonalNotebook } from './PersonalNotebook';

export function CuadernoPagina({ ownerKey, notebook }: CuadernoPaginaProps) {
  return <PersonalNotebook key={ownerKey} {...notebook} />;
}
