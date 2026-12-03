import { createElement, type ReactNode } from 'react';
import { glyphs, type GlyphName, type GlyphNode } from './icons/glyphs.generated';

// Alias semánticos de Ops → glifo aprobado. Las pantallas nombran la intención, no el dibujo.
const ALIASES = {
  personas: 'personas', conversacion: 'conversaciones', agente: 'modelos', modelo: 'modelos', herramientas: 'ajustes',
  instrucciones: 'cuaderno', guias: 'cuaderno', memoria: 'memoria', trabajos: 'trabajos', costos: 'costos', tiempo: 'latencia',
  eventos: 'eventos', voz: 'voz', credencial: 'llave', admin: 'llave', lectura: 'ojo', historial: 'calendario',
  restaurar: 'deshacer', alerta: 'alerta', info: 'info', acceso: 'candado', catalogo: 'lista', hora: 'reloj',
  completado: 'check', cerrar: 'cerrar', atras: 'atras', actualizar: 'girar', abrir: 'derecha', mas: 'abajo',
} as const satisfies Record<string, GlyphName>;

export type IconName = keyof typeof ALIASES;

const draw = (nodes: readonly GlyphNode[]): ReactNode[] => nodes.map(([tag, attrs, children], index) =>
  createElement(tag, { ...attrs, key: index }, children ? draw(children) : undefined));

interface IconProps {
  name: IconName;
  size?: number;
  /** `claro` es la versión para superficies azules. */
  palette?: 'marca' | 'claro';
  className?: string;
}

export function Icon({ name, size = 24, palette = 'marca', className }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false"
      className={className ? `icon ${className}` : 'icon'}>
      {draw(glyphs[palette][ALIASES[name]])}
    </svg>
  );
}
