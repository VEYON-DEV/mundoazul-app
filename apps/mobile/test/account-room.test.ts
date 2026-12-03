import { describe, expect, it, vi } from 'vitest';
import { matchCommand } from '../src/lib/voice/commands';
import { accountEntryCommands } from '../src/lib/voice/account-commands';
import { ACCOUNT_EXPLANATIONS, accountCaption, accountExplanation, accountSpot, ACCOUNT_SPOTS, pageSheet } from '../src/features/account/account-model';
import { createAccountVoiceActions } from '../src/features/account/account-voice-actions';

describe('entrar a Mi cuenta desde el avatar', () => {
  it.each([
    ['abre mis ajustes', 'inicio'], ['quiero cambiar mi voz', 'voz'],
    ['habla más despacio', 'ritmo'], ['quiero ver mi cuenta', 'datos'],
  ])('%s abre únicamente el lugar esperado', (text, spot) => {
    const open = vi.fn();
    matchCommand([text], accountEntryCommands(open))?.run();
    expect(open).toHaveBeenCalledExactlyOnceWith(spot);
  });
  it.each(['borra mi cuenta', 'cerrar sesión', 'cierra mi cuenta'])('no ofrece acciones destructivas: %s', (text) => {
    expect(matchCommand([text], accountEntryCommands(vi.fn()))).toBeNull();
  });
  it('rechaza un destino de ruta desconocido o repetido', () => {
    expect(accountSpot('voz')).toBe('voz');
    expect(accountSpot('/borrar?confirmar=true')).toBe('inicio');
    expect(accountSpot(['borrar', 'voz'])).toBe('inicio');
    expect(accountSpot('borrar')).toBe('datos');
  });
});

describe('ajustes hablados con permiso y foco', () => {
  function fixture() {
    const state = { active: true, enabled: true };
    const patch = vi.fn();
    const speak = vi.fn();
    const stop = vi.fn();
    const requestMic = vi.fn(async () => true);
    const actions = createAccountVoiceActions({
      current: () => state.active, enabled: () => state.enabled, patch,
      voice: { speak, stop, requestMic },
    });
    return { state, patch, speak, stop, requestMic, actions };
  }
  it('no reactiva Hey si el permiso termina después de salir de la casa', async () => {
    const f = fixture();
    let resolve!: (granted: boolean) => void;
    f.requestMic.mockImplementation(() => new Promise((r) => { resolve = r; }));
    const pending = f.actions.setWake(true);
    f.state.active = false;
    resolve(true);
    await pending;
    expect(f.patch).not.toHaveBeenCalled();
    expect(f.speak).not.toHaveBeenCalled();
  });
  it('un permiso denegado no activa Hey', async () => {
    const f = fixture();
    f.requestMic.mockResolvedValue(false);
    await f.actions.setWake(true);
    expect(f.patch).toHaveBeenCalledExactlyOnceWith({ wakeWord: false });
  });
  it('volver a la casa no revive un permiso solicitado durante una visita anterior', async () => {
    const f = fixture();
    let resolve!: (granted: boolean) => void;
    f.requestMic.mockImplementation(() => new Promise((r) => { resolve = r; }));
    const pending = f.actions.setWake(true);
    f.actions.invalidate();
    f.state.active = false;
    f.state.active = true;
    resolve(true);
    await pending;
    expect(f.patch).not.toHaveBeenCalled();
  });
  it('la última elección de Hey prevalece sobre un permiso que aún no termina', async () => {
    const f = fixture();
    let resolve!: (granted: boolean) => void;
    f.requestMic.mockImplementation(() => new Promise((r) => { resolve = r; }));
    const pending = f.actions.setWake(true);
    await f.actions.setWake(false);
    resolve(true);
    await pending;
    expect(f.patch).toHaveBeenCalledExactlyOnceWith({ wakeWord: false });
  });
  it('apagar la voz cancela lo que se decía y elegir otra voz no la enciende', () => {
    const f = fixture();
    f.actions.setEnabled(false);
    expect(f.stop).toHaveBeenCalledOnce();
    expect(f.patch).toHaveBeenNthCalledWith(1, { enabled: false });
    f.state.enabled = false;
    f.actions.setPersona('femenina');
    expect(f.patch).toHaveBeenLastCalledWith({ voice: 'femenina' });
    expect(f.speak).not.toHaveBeenCalled();
  });
  it('guardar ritmo antes del ejemplo y no ejecutar acciones después de perder foco', () => {
    const f = fixture();
    f.actions.setSpeed('lenta');
    expect(f.patch.mock.invocationCallOrder[0]).toBeLessThan(f.speak.mock.invocationCallOrder[0]!);
    f.state.active = false;
    f.actions.setPersona('masculina');
    f.actions.sample();
    expect(f.patch).toHaveBeenCalledOnce();
    expect(f.speak).toHaveBeenCalledOnce();
  });
});

describe('explicación de la frase para llamarlo', () => {
  it('en Android nombra «hola», «oye» o «hey», en la app y acompañando, y no la grabación con Hey', () => {
    const android = accountExplanation('hey', true);
    expect(android).toContain('«hola», «oye» o «hey»');
    expect(android).toContain('aquí en MundoAzul');
    expect(android).not.toMatch(/\bHey\b/);
    expect(accountExplanation('hey', false)).toBe(ACCOUNT_EXPLANATIONS.hey);
  });
  it('los demás lugares dicen la grabación fija en ambas plataformas', () => {
    for (const spot of ['inicio', 'voz', 'ritmo', 'ayuda', 'datos', 'salir', 'borrar'] as const) {
      expect(accountExplanation(spot, true)).toBe(ACCOUNT_EXPLANATIONS[spot]);
    }
  });
});

describe('la hoja de una página de Mi cuaderno', () => {
  it('en el celular ocupa todo el ancho con su margen y el micrófono sube a la cabecera', () => {
    expect(pageSheet(392)).toEqual({ width: 368, alone: true });
    expect(pageSheet(360)).toEqual({ width: 336, alone: true });
  });
  it('en una tablet va junto a tu personaje, con un ancho cómodo', () => {
    expect(pageSheet(800)).toEqual({ width: 588, alone: false });
    expect(pageSheet(1280)).toEqual({ width: 600, alone: false });
    expect(pageSheet(620).alone).toBe(true);
  });
});

describe('lo que se lee en cada panel de la casa', () => {
  it('es una sola línea corta; lo completo lo dice tu personaje', () => {
    for (const spot of ACCOUNT_SPOTS) {
      for (const android of [false, true]) {
        const caption = accountCaption(spot, android);
        expect(caption.length).toBeLessThanOrEqual(40);
        expect(caption.length).toBeLessThan(accountExplanation(spot, android).length);
      }
    }
    expect(accountCaption('hey', true)).toContain('«hola»');
    expect(accountCaption('hey', true)).not.toMatch(/\bHey\b/);
  });
});
