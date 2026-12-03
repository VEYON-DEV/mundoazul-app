import { SHOP, type ShopItemId } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { usePreview } from '../../lib/previews/usePreview';
import { colors, fonts, radius, shadow } from '../../theme';
import { Icon } from '../../ui/icons';
import { BigButton } from '../../ui/kit';
import { EnergyGem } from '../../ui/progress-emblems';
import { shopPreview } from '../../world/shop-preview';

const STAGE = 124;

/**
 * Una cosa de la tienda: su modelo en 3D (el mismo que aparecerá en tu
 * jardín), su nombre, para qué sirve, el precio en Energía Azul y el botón.
 * Si ya la tienes lo dice en texto, no solo con el color.
 */
export function ShopCard({
  id,
  order,
  owned,
  credits,
  buying,
  onBuy,
}: {
  id: ShopItemId;
  order: number;
  owned: boolean;
  credits: number;
  buying: boolean;
  onBuy: () => void;
}) {
  const item = SHOP[id];
  const missing = item.price - credits;
  const source = useMemo(() => shopPreview(id), [id]);
  const preview = usePreview(source);

  return (
    <Animated.View entering={FadeInDown.delay(order * 50).springify().damping(16)} style={[styles.card, shadow.soft, owned && styles.owned]}>
      <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LinearGradient colors={owned ? ['#E4F6EA', '#F4FBF6'] : ['#DCEFFF', '#F3F9EC']} style={StyleSheet.absoluteFill} />
        {preview.uri ? (
          <Image source={{ uri: preview.uri }} style={styles.model} resizeMode="contain" />
        ) : preview.pending ? (
          <ActivityIndicator color={colors.azul} />
        ) : null}
      </View>
      <Text style={styles.name}>{item.name}</Text>
      <Text style={styles.about} numberOfLines={3}>
        {item.about}
      </Text>
      {owned ? (
        <View style={styles.have}>
          <Icon name="check" size={22} color={colors.ok} />
          <Text style={styles.haveText}>Ya está en tu casa</Text>
        </View>
      ) : (
        <>
          <View style={styles.price} accessible accessibilityLabel={`Cuesta ${item.price} de Energía Azul`}>
            <EnergyGem size={26} />
            <Text style={styles.priceNum}>{item.price}</Text>
            <Text style={styles.priceUnit}>Energía Azul</Text>
          </View>
          <BigButton
            label={missing > 0 ? `Te faltan ${missing}` : 'Comprar'}
            kind={missing > 0 ? 'soft' : 'primary'}
            disabled={missing > 0}
            loading={buying}
            onPress={onBuy}
            hint={missing > 0 ? `Te falta ${missing} de Energía Azul para comprarlo` : `Comprar ${item.name} por ${item.price} de Energía Azul`}
          />
        </>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { width: '48%', flexGrow: 1, gap: 6, backgroundColor: colors.paper, borderRadius: radius.lg, padding: 8 },
  owned: { backgroundColor: colors.okSoft },
  stage: { height: STAGE, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  model: { width: STAGE, height: STAGE },
  name: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink, paddingHorizontal: 4 },
  about: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink2, paddingHorizontal: 4 },
  price: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2, flexWrap: 'wrap' },
  priceNum: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 25, color: colors.ink },
  priceUnit: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink2 },
  have: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 4 },
  haveText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.ok },
});
