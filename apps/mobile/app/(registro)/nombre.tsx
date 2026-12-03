import { DEFAULT_AVATAR, TEMP_NAME } from '@mundoazul/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useMe, useUpdateProfile } from '../../src/api/queries';
import { Boton, Pantalla, Quien } from '../../src/ui/adn';
import { Card, Notice, Steps } from '../../src/ui/kit';
import { TextField } from '../../src/ui/TextField';

export default function Nombre() {
  const me = useMe();
  const update = useUpdateProfile();
  const savedName = me.data?.profile.name;
  const [name, setName] = useState(savedName && savedName !== TEMP_NAME ? savedName : '');
  const [nickname, setNickname] = useState(me.data?.profile.nickname ?? '');
  const [nickTouched, setNickTouched] = useState(Boolean(me.data?.profile.nickname));

  const ready = name.trim().length > 0 && nickname.trim().length > 0;

  const save = () =>
    update.mutate(
      { name: name.trim(), nickname: nickname.trim() },
      { onSuccess: () => router.replace('/') },
    );

  return (
    <Pantalla
      arriba={<Steps current={2} total={3} label="Tu nombre" />}
      pie={<Boton texto="Seguir" variante="claro" icono="derecha" onPress={save} desactivado={!ready} cargando={update.isPending} />}
    >
      <Quien enVozAlta avatar={me.data?.avatar ?? DEFAULT_AVATAR} texto="¡Qué bien quedaste! Ahora cuéntame: ¿cómo te llamas?" />

      <Card order={2}>
        <TextField
          id="nombre"
          label="Tu nombre"
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (!nickTouched) setNickname(v.trim().split(/\s+/)[0] ?? '');
          }}
          placeholder="Ej.: Rosa Quispe"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={80}
        />
        <TextField
          id="apodo"
          label="¿Cómo quieres que te llame?"
          value={nickname}
          onChangeText={(v) => {
            setNickname(v);
            setNickTouched(true);
          }}
          placeholder="Ej.: Rosita"
          autoCapitalize="words"
          maxLength={40}
        />
      </Card>

      {update.isError ? <Notice text={update.error.message} /> : null}
    </Pantalla>
  );
}
