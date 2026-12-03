import type { ProfileResponse } from '@mundoazul/shared';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, space, type } from '../../theme';
import type { IconName } from '../../ui/icons';
import { BigButton, Notice } from '../../ui/kit';
import { accountDataText } from './account-name';
import { MenuList, MenuRow } from './account-controls';
import type { AccountActions } from './use-account-actions';

/*
 * El rincón de la cuenta (la tarjeta y la puerta): tus datos, cerrar sesión y
 * borrar. Borrar se pide siempre dos veces: desde Mis datos y luego un «Sí»
 * en su propio panel, nunca con una orden de voz.
 */

/** Tu perfil tal como llega: puede estar cargando o haber fallado. */
export interface ProfileState {
  profile: ProfileResponse | undefined;
  failed: boolean;
  retry: () => void;
}


export function DataBody({ profile: p, actions, onCharacter, onDelete }: { profile: ProfileState; actions: AccountActions; onCharacter: () => void; onDelete: () => void }) {
  const profile = p.profile;
  if (!profile) return <ProfileMissing state={p} />;
  const { titulo, detalle, etiqueta } = accountDataText(profile);
  // Un menú sencillo: quién eres en dos líneas y las tres cosas que se hacen aquí, una debajo de otra.
  return (
    <View style={styles.body}>
      <View accessible accessibilityLabel={etiqueta} style={styles.who}>
        <Text style={type.title}>{titulo}</Text>
        <Text style={type.bodyMuted}>{detalle}</Text>
      </View>
      <MenuList>
        {profile.anonymous ? <MenuRow first icon="celular" tone="main" label="Guardar con mi número" note="Hoy solo está en este celular" onPress={actions.saveWithPhone} /> : null}
        <MenuRow first={!profile.anonymous} icon="yo" label="Cambiar mi personaje" onPress={onCharacter} />
        <MenuRow icon="borrar" tone="danger" label="Borrar mi cuenta" hint="Te pide confirmarlo antes de borrar" onPress={onDelete} />
      </MenuList>
    </View>
  );
}

/**
 * En la columna angosta de Mi casa los botones grandes van sin ícono: así su
 * nombre entero cabe en dos líneas, también con letra grande.
 */
const iconUnless = (narrow: boolean, icon: IconName) => (narrow ? {} : { icon });

/** Cerrar sesión no borra nada; si la cuenta vive solo en este celular, primero hay que guardarla. */
export function ExitBody({ profile: p, actions, narrow = false }: { profile: ProfileState; actions: AccountActions; narrow?: boolean }) {
  const profile = p.profile;
  if (!profile) return <ProfileMissing state={p} />;
  return (
    <View style={styles.body}>
      {profile.anonymous ? (
        <>
          <Notice tone="info" text="Solo está en este celular. Guárdala con tu número para volver a entrar." />
          <BigButton label="Guardar con mi número" {...iconUnless(narrow, 'celular')} onPress={actions.saveWithPhone} />
        </>
      ) : (
        <>
          <Text style={type.body}>Todo queda guardado. Vuelves con tu número.</Text>
          <BigButton label="Cerrar sesión" {...iconUnless(narrow, 'atras')} loading={actions.leaving} onPress={() => void actions.signOut()} />
        </>
      )}
      {actions.error ? <Notice text={actions.error} /> : null}
    </View>
  );
}

export function DeleteBody({ actions, onCancel, narrow = false }: { actions: AccountActions; onCancel: () => void; narrow?: boolean }) {
  return (
    <View style={styles.body}>
      <View style={styles.danger}>
        <Text style={type.label}>¿Seguro? Se borran tu personaje y tus datos.</Text>
        <BigButton label="Sí, borrar mi cuenta" kind="danger" {...iconUnless(narrow, 'borrar')} loading={actions.leaving} onPress={() => void actions.deleteAccount()} />
        <BigButton label="No, volver" kind="ghost" disabled={actions.leaving} onPress={onCancel} />
      </View>
      {actions.error ? <Notice text={actions.error} /> : null}
    </View>
  );
}

function ProfileMissing({ state }: { state: ProfileState }) {
  return state.failed ? (
    <View style={styles.body}>
      <Notice text="No pude traer tus datos. Revisa tu conexión." />
      <BigButton label="Intentar de nuevo" kind="soft" onPress={state.retry} />
    </View>
  ) : (
    <Text style={type.bodyMuted}>Trayendo tus datos…</Text>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  who: { gap: 2 },
  danger: { gap: space.sm, backgroundColor: colors.errorSoft, borderRadius: radius.md, padding: space.md },
});
