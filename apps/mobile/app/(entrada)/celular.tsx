import { DEFAULT_AVATAR, normalizePeruMobile } from '@mundoazul/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { authClient } from '../../src/api/auth-client';
import { setPendingPhone } from '../../src/lib/pending-phone';
import { colors, fonts, radius, shadow, space } from '../../src/theme';
import { Boton, fuente, Pantalla, Quien, Volver } from '../../src/ui/adn';
import { Notice, NumberPad } from '../../src/ui/kit';

function pretty(digits: string): string {
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)].filter(Boolean).join(' ');
}

export default function Celular() {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const phone = normalizePeruMobile(digits);
  const startsWrong = digits.length > 0 && !digits.startsWith('9');

  const send = async () => {
    if (!phone) return;
    setSending(true);
    setError(null);
    const { error: err } = await authClient.phoneNumber.sendOtp({ phoneNumber: phone });
    setSending(false);
    if (err) {
      setError(err.message ?? 'No pudimos mandar el código. Prueba otra vez en un momento.');
      return;
    }
    setPendingPhone(phone);
    router.push('/codigo');
  };

  return (
    <Pantalla
      arriba={<Volver onPress={() => (router.canGoBack() ? router.back() : router.replace('/bienvenida'))} />}
      pie={<Boton texto="Mandarme el código" variante="claro" icono="celular" onPress={send} desactivado={!phone} cargando={sending} />}
    >
      <Quien enVozAlta avatar={DEFAULT_AVATAR} texto="¿Cuál es tu número de celular? Te mando un código para entrar." />

      <View style={[styles.display, shadow.card]} accessible accessibilityLabel={`Número: más 51 ${digits.split('').join(' ') || 'vacío'}`}>
        <View style={styles.prefixChip}>
          <View style={styles.flag}>
            <View style={[styles.flagStripe, { backgroundColor: '#D91023' }]} />
            <View style={[styles.flagStripe, { backgroundColor: '#FFFFFF' }]} />
            <View style={[styles.flagStripe, { backgroundColor: '#D91023' }]} />
          </View>
          <Text style={styles.prefix}>+51</Text>
        </View>
        <Text style={[styles.number, !digits && styles.placeholder]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {digits ? pretty(digits) : '9__ ___ ___'}
        </Text>
      </View>

      {startsWrong ? <Notice tone="info" text="Los celulares en Perú empiezan con 9." /> : null}
      {error ? <Notice text={error} /> : null}

      <NumberPad
        onDigit={(d) => setDigits((v) => (v.length < 9 ? v + d : v))}
        onDelete={() => setDigits((v) => v.slice(0, -1))}
      />
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  display: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 4,
    borderColor: '#FFC53D',
    paddingHorizontal: space.sm,
    minHeight: 84,
  },
  prefixChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.paper2, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  flag: { flexDirection: 'row', width: 30, height: 20, borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: '#E3E8F0' },
  flagStripe: { flex: 1 },
  prefix: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink2 },
  number: { flex: 1, fontFamily: fuente.titulo, fontSize: 34, color: colors.ink, letterSpacing: 1 },
  placeholder: { color: '#9AA6BC' },
});
