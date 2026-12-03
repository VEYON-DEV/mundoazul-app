import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/voice/agent-connection', () => ({ agentConnection: vi.fn() }));
import { canAnnounceBackground } from '../src/lib/voice/use-agent-background';

describe('completed preparations wait for a foreground conversation hub', () => {
  it.each(['/hoy', '/mundos', '/yo'])('can return a preparation in %s without leaving that conversation', screen => {
    expect(canAnnounceBackground(true, screen)).toBe(true);
    expect(canAnnounceBackground(false, screen)).toBe(false);
  });
  it.each(['/actividad/rutina', '/cuaderno', '/voz', '/isla/mente', '/tienda', '/cuenta', '/pasear', 'companion:whatsapp'])('does not interrupt another surface: %s', screen => {
    expect(canAnnounceBackground(true, screen)).toBe(false);
  });
});
