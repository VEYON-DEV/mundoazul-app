import { useMemo } from 'react';
import { View, type AccessibilityRole } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOCKUP_BOX, lockupSvg } from './brand-art';

interface Props {
  height: number;
  /** Sobre fondos claros el nombre pasa a azul noche y azul planeta; sobre azul noche queda como en el logo. */
  onLight?: boolean;
  accessibilityRole?: AccessibilityRole;
}

/** Logo aprobado de Mundo Azul: símbolo y nombre rotulado, el mismo último fotograma de la animación. */
export function BrandMark({ height, onLight = false, accessibilityRole = 'image' }: Props) {
  const xml = useMemo(() => lockupSvg({ background: false, onLight }), [onLight]);
  return (
    <View accessible accessibilityRole={accessibilityRole} accessibilityLabel="Mundo Azul">
      <SvgXml xml={xml} width={(height * LOCKUP_BOX.width) / LOCKUP_BOX.height} height={height} />
    </View>
  );
}
