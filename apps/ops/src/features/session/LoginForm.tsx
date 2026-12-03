import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/http';
import { authApi } from '../../api/ops';
import { Notice } from '../../ui/States';

const signInMessage = (error: unknown): string => {
  if (!(error instanceof ApiError)) return 'No se pudo iniciar sesión.';
  if (error.status === 401 || error.status === 400) return 'El correo o la contraseña no coinciden.';
  if (error.status === 429) return 'Demasiados intentos. Espera un minuto y vuelve a probar.';
  if (error.status === 403) return 'Esta cuenta no puede entrar con contraseña.';
  return error.kind === 'network' ? 'No hay conexión con el servidor.' : 'No se pudo iniciar sesión. Intenta otra vez.';
};

/** Acceso con correo y contraseña de BetterAuth. Las credenciales solo viven en este formulario. */
export function LoginForm({ onSignedIn, submitLabel = 'Entrar' }: { onSignedIn: () => void; submitLabel?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await authApi.signIn(email.trim(), password);
      setPassword('');
      onSignedIn();
    } catch (failure) {
      setError(signInMessage(failure));
    } finally {
      setPending(false);
    }
  };

  return (
    <form className="login-form" onSubmit={submit} noValidate={false} aria-describedby={error ? errorId : undefined}>
      <label className="field">
        <span className="field-label">Correo</span>
        <input type="email" name="email" autoComplete="username" required value={email} maxLength={254}
          onChange={event => setEmail(event.target.value)} aria-invalid={error ? true : undefined} />
      </label>
      <label className="field">
        <span className="field-label">Contraseña</span>
        <input type="password" name="password" autoComplete="current-password" required value={password} maxLength={256}
          onChange={event => setPassword(event.target.value)} aria-invalid={error ? true : undefined} />
      </label>
      {error && <div id={errorId}><Notice tone="error" title={error} /></div>}
      <button type="submit" className="btn btn-primary btn-block" disabled={pending || !email.trim() || !password}>
        {pending ? 'Entrando…' : submitLabel}
      </button>
    </form>
  );
}
