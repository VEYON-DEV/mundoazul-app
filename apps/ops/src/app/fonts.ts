import fraunces600 from '@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf?url';
import atkinson400 from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular/AtkinsonHyperlegibleNext_400Regular.ttf?url';
import atkinson700 from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold/AtkinsonHyperlegibleNext_700Bold.ttf?url';

// Las mismas familias de la app móvil (paquetes ya instalados). Mientras cargan, se usa la pila de sistema.
const FACES: [family: string, url: string, weight: string][] = [
  ['Fraunces', fraunces600, '600'],
  ['Atkinson Hyperlegible Next', atkinson400, '400'],
  ['Atkinson Hyperlegible Next', atkinson700, '700'],
];

export function loadFonts() {
  if (!('fonts' in document)) return;
  for (const [family, url, weight] of FACES) {
    const face = new FontFace(family, `url(${url}) format('truetype')`, { weight, display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => undefined);
  }
}
