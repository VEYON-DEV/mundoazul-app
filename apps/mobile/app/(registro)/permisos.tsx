import { CONSENT_KINDS, CONSENTS, type ConsentKind, DEFAULT_AVATAR } from '@mundoazul/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useMe, useRecordConsents } from '../../src/api/queries';
import { useVoice } from '../../src/lib/voice';
import { colors, space, type } from '../../src/theme';
import { Icon } from '../../src/ui/icons';
import { Boton, color as adn, fuente, Pantalla, Quien } from '../../src/ui/adn';
import { Card, Notice, Steps } from '../../src/ui/kit';
import { PressableScale } from '../../src/ui/motion';

export default function Permisos() {
  const record = useRecordConsents();
  const { requestMic } = useVoice();
  const me = useMe();
  const [accepted, setAccepted] = useState<Record<ConsentKind, boolean>>({
    datos: false,
    fotos: Boolean(me.data?.consents.fotos?.accepted && !me.data.consents.fotos.outdated),
  });
  const ready = CONSENT_KINDS.every((k) => !CONSENTS[k].required || accepted[k]);

  const save = () =>
    record.mutate(
      CONSENT_KINDS.map((kind) => ({ kind, version: CONSENTS[kind].version, accepted: accepted[kind] })),
      {
        onSuccess: async () => {
          // El micrófono es para hablarle a tu personaje; si no lo da, todo sigue con botones.
          await requestMic().catch(() => false);
          router.replace('/');
        },
      },
    );

  return (
    <Pantalla
      arriba={<Steps current={3} total={3} label="Tus datos" />}
      pie={<Boton texto="Seguir" variante="claro" icono="derecha" onPress={save} desactivado={!ready} cargando={record.isPending} />}
    >
      <Quien enVozAlta avatar={me.data?.avatar ?? DEFAULT_AVATAR} texto="Último paso: te cuento cómo cuidamos tus datos." />

      {CONSENT_KINDS.map((kind, i) => {
        const c = CONSENTS[kind];
        const on = accepted[kind];
        return (
          <Card key={kind} order={i + 2}>
            <View style={styles.head}>
              <View style={[styles.badge, { backgroundColor: c.required ? colors.azulSuave : '#FFF4D6' }]}>
                <Icon name={kind === 'datos' ? 'candado' : 'camara'} size={30} color={c.required ? colors.azul : '#9A6A10'} fill="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.title} accessibilityRole="header">
                  {c.title}
                </Text>
                <Text style={type.kicker}>{c.required ? 'NECESARIO PARA USAR LA APP' : 'OPCIONAL'}</Text>
              </View>
            </View>
            <Text style={type.body}>{c.body}</Text>
            <PressableScale
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`Sí, acepto: ${c.title}`}
              onPress={() => setAccepted((a) => ({ ...a, [kind]: !a[kind] }))}
              style={[styles.check, on && styles.checkOn]}
            >
              <View style={[styles.tick, on && styles.tickOn]}>
                {on ? (
                  <Animated.View entering={ZoomIn.springify().damping(9)}>
                    <Icon name="check" size={28} color={colors.paper} />
                  </Animated.View>
                ) : null}
              </View>
              <Text style={[type.label, { fontSize: 20, fontFamily: fuente.titulo }, on && { color: adn.okTexto }]}>Sí, acepto</Text>
            </PressableScale>
          </Card>
        );
      })}

      {record.isError ? <Notice text={record.error.message} /> : null}
    </Pantalla>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    borderRadius: 999,
    borderWidth: 3,
    borderColor: '#DDE6F5',
    paddingHorizontal: space.md,
    backgroundColor: colors.paper,
  },
  checkOn: { borderColor: adn.ok, backgroundColor: adn.okSuave },
  tick: { width: 40, height: 40, borderRadius: 12, borderWidth: 3, borderColor: colors.ink2, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: adn.ok, borderColor: adn.ok },
});
