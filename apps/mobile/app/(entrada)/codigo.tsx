import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { StyleSheet, Text, View } from 'react-native';
import { authClient } from '../../src/api/auth-client';
import { useRefreshSession } from '../../src/api/queries';
import { success } from '../../src/lib/feedback';
import { getPendingPhone } from '../../src/lib/pending-phone';
import { Boton, fuente, Pantalla, Quien, Volver } from '../../src/ui/adn';
import { CodeBoxes } from '../../src/ui/CodeBoxes';
import { Notice, NumberPad } from '../../src/ui/kit';

const WAIT_SECONDS = 30;

export default function Codigo() {
  const phone = getPendingPhone();
  const refreshSession = useRefreshSession();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCount, setErrorCount] = useState(0);
  const [info, setInfo] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [wait, setWait] = useState(WAIT_SECONDS);
  const [channel, setChannel] = useState<'whatsapp' | 'sms'>('whatsapp');

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  useEffect(() => {
    if (code.length !== 6 || !phone) return;
    let cancelled = false;
    setChecking(true);
    setError(null);
    void authClient.phoneNumber.verify({ phoneNumber: phone, code }).then(async ({ error: err }) => {
      if (cancelled) return;
      setChecking(false);
      if (err) {
        setCode('');
        setErrorCount((n) => n + 1);
        setError(
          // El código era bueno, pero juntar las dos fichas pasaría su límite: nada se perdió ni se movió.
          err.code === 'PERSONAL_FICHA_MERGE_LIMIT'
            ? 'Las dos fichas siguen guardadas y sigues en esta cuenta. Quita algún dato de tu ficha antes de volver a intentarlo.'
            : err.code === 'TOO_MANY_ATTEMPTS' || err.code === 'OTP_EXPIRED'
              ? 'Ese código ya no sirve. Pide uno nuevo con el botón de abajo.'
              : 'Ese código no es. Revísalo y prueba otra vez.',
        );
        return;
      }
      success();
      await refreshSession();
      router.replace('/');
    });
    return () => {
      cancelled = true;
    };
  }, [code, phone, refreshSession]);

  const resend = async (via: 'whatsapp' | 'sms') => {
    if (!phone) return;
    setError(null);
    const { error: err } = await authClient.phoneNumber.sendOtp(
      { phoneNumber: phone },
      { headers: { 'x-otp-channel': via } },
    );
    if (err) {
      setError(err.message ?? 'No pudimos mandar el código. Prueba otra vez en un momento.');
      return;
    }
    setChannel(via);
    setCode('');
    setWait(WAIT_SECONDS);
    setInfo(via === 'sms' ? 'Te mandamos el código por mensaje de texto (SMS).' : 'Te mandamos otro código por WhatsApp.');
  };

  if (!phone) return <Redirect href="/celular" />;

  const via = channel === 'sms' ? 'por mensaje de texto' : 'por WhatsApp';

  return (
    <Pantalla arriba={<Volver texto="Cambiar mi número" onPress={() => router.back()} />}>
      <Quien enVozAlta avatar={DEFAULT_AVATAR} texto={`Te mandé un código de 6 números ${via}. Escríbelo aquí.`} />

      <CodeBoxes value={code} errorCount={errorCount} />

      {checking ? <Notice tone="info" text="Revisando tu código…" /> : null}
      {error ? <Notice text={error} /> : null}
      {info && !error ? <Notice tone="ok" text={info} /> : null}

      <NumberPad onDigit={(d) => setCode((v) => (v.length < 6 ? v + d : v))} onDelete={() => setCode((v) => v.slice(0, -1))} />

      {wait > 0 ? (
        <Text style={styles.espera}>¿No llegó? En {wait} segundos te ayudo.</Text>
      ) : (
        <View style={{ gap: 12 }}>
          <Boton texto="Mándamelo por SMS" variante="claro" icono="celular" onPress={() => void resend('sms')} />
          <Boton texto="Otra vez por WhatsApp" variante="vidrio" onPress={() => void resend('whatsapp')} />
        </View>
      )}
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  espera: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 24, color: '#FFFFFF', textAlign: 'center', opacity: 0.9 },
});
