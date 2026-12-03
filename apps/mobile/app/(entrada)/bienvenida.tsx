import { router } from 'expo-router';
import { useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authClient } from '../../src/api/auth-client';
import { useEntryOptions, useRefreshSession } from '../../src/api/queries';
import { BrandMark } from '../../src/features/brand/BrandMark';
import { Boton, Cabecera, entrar, fuente, medida, Titulo } from '../../src/ui/adn';
import { GoogleButton } from '../../src/ui/GoogleButton';
import { Notice } from '../../src/ui/kit';
import { Escena } from '../../src/world/Escena';

export default function Bienvenida() {
  const [starting, setStarting] = useState<'google' | 'sin-correo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refreshSession = useRefreshSession();
  // Google aparece solo si el servidor lo tiene listo; si no, se entra como siempre.
  const google = useEntryOptions().data?.google === true;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  // Con tu correo de Google: después haces tu personaje y el avatar te pregunta cómo llamarte.
  const withGoogle = async () => {
    setStarting('google');
    setError(null);
    try {
      // Si Google rechaza o falla, la ventana vuelve aquí en vez de quedarse en una página de error.
      const { error: err } = await authClient.signIn.social({ provider: 'google', callbackURL: '/', errorCallbackURL: '/bienvenida' });
      if (err) throw err;
      // Si cerró la ventana de Google sin elegir cuenta, sigue aquí sin aviso.
      if (await refreshSession()) router.replace('/');
    } catch {
      setError('No pudimos entrar con Google. Revisa que tengas internet y prueba otra vez.');
    } finally {
      setStarting(null);
    }
  };

  // Sin correo, número ni código: se crea una cuenta en este celular y se entra directo a crear el personaje.
  const start = async () => {
    setStarting('sin-correo');
    setError(null);
    const { error: err } = await authClient.signIn.anonymous();
    // Si este celular ya tenía su cuenta, simplemente se sigue con ella.
    if (err && err.code !== 'ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY') {
      setStarting(null);
      setError('No pudimos empezar. Revisa que tengas internet y prueba otra vez.');
      return;
    }
    await refreshSession();
    setStarting(null);
    router.replace('/');
  };

  return (
    <View style={styles.root}>
      <Cabecera isla="ciudad" alto={height} veloArriba="rgba(10,28,68,0.5)">
        <Escena island="ciudad" uso="bienvenida" animada style={StyleSheet.absoluteFill} />
      </Cabecera>
      <LinearGradient pointerEvents="none" colors={['rgba(12,30,74,0)', 'rgba(12,30,74,0.82)', '#0C1E4A']} locations={[0, 0.38, 1]} style={styles.abajo} />
      <View style={[styles.arriba, { paddingTop: insets.top + 16 }]}>
        <Animated.View entering={entrar(0)}>
          <BrandMark height={46} accessibilityRole="header" />
        </Animated.View>
        <Titulo tinta="#FFFFFF" enorme sombra orden={1} style={{ marginTop: 18 }}>
          {'Tu mundo,\na tu ritmo.'}
        </Titulo>
      </View>
      <View style={[styles.botones, { paddingBottom: insets.bottom + 18 }]}>
        <Animated.Text entering={entrar(2)} style={styles.tip}>
          Haces tu personaje con una foto o a tu gusto, y conversamos.
        </Animated.Text>
        {error ? <Notice text={error} /> : null}
        <Animated.View entering={entrar(3)} style={{ gap: 12 }}>
          {google ? <GoogleButton onPress={() => void withGoogle()} loading={starting === 'google'} disabled={starting !== null} /> : null}
          <Boton
            texto={google ? 'Empezar sin correo' : 'Crear mi personaje'}
            variante={google ? 'vidrio' : 'claro'}
            icono="derecha"
            onPress={() => void start()}
            cargando={starting === 'sin-correo'}
            desactivado={starting === 'google'}
          />
          <Boton texto="Ya tengo una cuenta" variante="vidrio" icono="celular" onPress={() => router.push('/celular')} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0C1E4A' },
  abajo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '46%' },
  arriba: { paddingHorizontal: medida.margen },
  botones: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: medida.margen, gap: 14 },
  tip: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: '#FFFFFF', textAlign: 'center', opacity: 0.92 },
});
