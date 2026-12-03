import { useCameraPermissions, type CameraView } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { useVoice } from '../../lib/voice/context';
import { irAPestana } from '../navegacion/destinos';
import { tamanoParaMirar } from './tamano';

/*
 * La cámara con tu personaje (ficha: camarita.md). Esta pantalla solo presta la cámara: mientras
 * está enfocada, con permiso y lista, registra su captura en la voz. Cada vez que terminas de
 * hablar (o envías lo escrito), la voz saca una foto fija de ese instante y tu personaje decide
 * si mirarla. Al salir o perder el foco se desregistra y ya no puede mirar.
 */
export function useCamaraModelo() {
  const voice = useVoice();
  const enfocada = useIsFocused();
  const [permiso, pedirPermiso] = useCameraPermissions();
  const [lista, setLista] = useState(false);
  const [tamano, setTamano] = useState<string | undefined>();
  const camara = useRef<CameraView>(null);
  const pedido = useRef(false);

  // Se abrió para mostrar algo: si nunca se preguntó, se pide el permiso de una vez.
  useEffect(() => {
    if (!permiso || permiso.granted || !permiso.canAskAgain || pedido.current) return;
    if (permiso.status !== 'undetermined') return;
    pedido.current = true;
    void pedirPermiso();
  }, [permiso, pedirPermiso]);

  const concedido = Boolean(permiso?.granted);
  const { registrarCamara } = voice;
  useEffect(() => {
    if (!enfocada || !concedido || !lista) return;
    return registrarCamara(async () => {
      const foto = await camara.current?.takePictureAsync({ quality: 0.6, shutterSound: false });
      return foto ? { uri: foto.uri, width: foto.width, height: foto.height } : null;
    });
  }, [enfocada, concedido, lista, registrarCamara]);
  // Si la vista se apaga (otra pantalla encima), vuelve a avisar cuando esté lista.
  useEffect(() => {
    if (!enfocada) setLista(false);
  }, [enfocada]);

  return {
    camara,
    enfocada,
    permiso: !permiso ? ('cargando' as const) : concedido ? ('si' as const) : permiso.canAskAgain ? ('preguntar' as const) : ('ajustes' as const),
    tamano,
    alListo: () => {
      setLista(true);
      // La foto no necesita todo el sensor: el tamaño más chico que llegue a ~1280 px saca y
      // reduce más rápido (si no hay ninguno, el más grande que haya).
      if (tamano === undefined) void camara.current?.getAvailablePictureSizesAsync().then((t) => setTamano(tamanoParaMirar(t)), () => setTamano(''));
    },
    permitir: () => void pedirPermiso(),
    abrirAjustes: () => void Linking.openSettings(),
    escribir: voice.write,
    cerrar: () => (router.canGoBack() ? router.back() : irAPestana(router, '/hoy')),
  };
}
export type CamaraModelo = ReturnType<typeof useCamaraModelo>;
