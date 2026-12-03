import { describe, expect, it } from 'vitest';
import { COMPANION_GOAL_MAX } from '@mundoazul/shared';
import { faseGuia, type EstadoGuia, LINEAS, pasosDe, puedeAbrirWhatsApp, TAREAS, tiendaWhatsApp, WHATSAPP_HOME } from '../src/features/actividades/digital/guia-real';

const base: EstadoGuia = { soporta: true, activo: false, encendiendo: false, permitido: true, intentado: false, volvio: false };

describe('tareas de WhatsApp en el celular de verdad', () => {
  it('cada objetivo cabe en companionGoal y no trae comillas que el servidor ya pone', () => {
    for (const tarea of Object.values(TAREAS)) {
      expect(tarea.objetivo.length).toBeLessThanOrEqual(COMPANION_GOAL_MAX);
      expect(tarea.objetivo).not.toMatch(/[«»\p{Cc}]/u);
      expect(tarea.pasos).toHaveLength(3);
    }
    expect(TAREAS.instalar.objetivo).toMatch(/Si ya dice Abrir, ya está instalado/);
    expect(TAREAS.mensaje.objetivo).toMatch(/instalarlo/);
    expect(TAREAS.foto.objetivo).toMatch(/instalarlo/);
  });

  it('las frases de tu personaje son cortas', () => {
    for (const linea of Object.values(LINEAS)) expect(linea.length).toBeLessThanOrEqual(80);
  });

  it('se prepara mientras saluda y sale apenas está encendido', () => {
    expect(faseGuia(base)).toBe('encendiendo');
    expect(faseGuia({ ...base, intentado: true, encendiendo: true })).toBe('encendiendo');
    expect(faseGuia({ ...base, intentado: true, activo: true })).toBe('listo');
    // Ya acompañaba desde Mi casa: no hay que encenderlo de nuevo.
    expect(faseGuia({ ...base, activo: true })).toBe('listo');
  });

  it('sin permiso para mostrarse sobre otras apps lo pide, sin saltarse Ajustes', () => {
    expect(faseGuia({ ...base, permitido: false })).toBe('permiso');
    expect(faseGuia({ ...base, permitido: false, intentado: true })).toBe('permiso');
  });

  it('si se apagó (permiso negado, Detener, bloqueo) ofrece volver a salir', () => {
    expect(faseGuia({ ...base, intentado: true })).toBe('apagado');
  });

  it('al volver siempre pregunta: nunca da la tarea por hecha', () => {
    expect(faseGuia({ ...base, intentado: true, activo: true, volvio: true })).toBe('volvio');
    expect(faseGuia({ ...base, soporta: false, volvio: true })).toBe('volvio');
  });

  it('sin acompañante (iPhone, voz apagada) deja los pasos en pantalla', () => {
    expect(faseGuia({ ...base, soporta: false })).toBe('sin-acompanante');
    expect(faseGuia({ ...base, soporta: false, activo: true, permitido: false })).toBe('sin-acompanante');
  });

  it('instala WhatsApp desde la tienda de cada celular', () => {
    expect(tiendaWhatsApp('android')).toEqual({ nombre: 'Play Store', urls: ['market://details?id=com.whatsapp', 'https://play.google.com/store/apps/details?id=com.whatsapp'] });
    expect(tiendaWhatsApp('ios').nombre).toBe('App Store');
    expect(pasosDe('instalar', 'ios')).toContain('Toca Obtener y espera.');
    expect(pasosDe('instalar', 'android')).toBe(TAREAS.instalar.pasos);
    expect(pasosDe('foto', 'ios')).toBe(TAREAS.foto.pasos);
  });
});

it('el atajo abre solo WhatsApp y respeta las etapas de permiso y de instalación', () => {
  expect(WHATSAPP_HOME).toBe('whatsapp://');
  for (const task of ['mensaje', 'foto'] as const) {
    for (const phase of ['encendiendo', 'permiso'] as const) expect(puedeAbrirWhatsApp(task, phase)).toBe(false);
    for (const phase of ['listo', 'volvio', 'apagado', 'sin-acompanante'] as const) expect(puedeAbrirWhatsApp(task, phase)).toBe(true);
  }
  expect(puedeAbrirWhatsApp('instalar', 'listo')).toBe(false);
  expect(faseGuia({ ...base, activo: true, volvio: true })).toBe('volvio');
});
