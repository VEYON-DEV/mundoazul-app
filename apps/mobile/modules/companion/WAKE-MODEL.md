# Activador local

El modelo español `vosk-model-small-es-0.42` se incluye en el APK preparado, sin descargas ni proveedores en el celular. Sus pesos públicos no se guardan en Git. Antes de construir el APK:

```sh
python3 scripts/prepare-wake-model.py
```

El script verifica el ZIP con SHA-256 `09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f` y prepara archivos/manifest bajo el directorio de assets ignorado. Acepta `--archive /ruta/al/modelo.zip` para prepararlo sin red. Un binario construido sin estos assets informa que el activador no está disponible; el toque sigue disponible.

Fuente del modelo y licencia Apache-2.0: https://alphacephei.com/vosk/models. Vosk API también usa Apache-2.0; JNA 5.18.1 permite elegir Apache-2.0 (https://github.com/java-native-access/jna/blob/master/LICENSE). Dependencias Android fijadas a Vosk 0.3.75 y JNA 5.18.1, como el demo oficial actual. Conservar los avisos/licencias incluidos por las dependencias al distribuir.

Llamado local: «hola», «oye» o «hey» al empezar a hablar, solos o seguidos de lo que sea («Hola, MundoAzul» también vale). Solo cuenta la palabra que llama, con confianza mínima de 0,8; el detector no ejecuta órdenes. Despierta en reposo, mientras el personaje habla y con un aviso de error a la vista; no mientras escucha o piensa. Después de liberar su grabador, el turno explícito usa la captura/STT canónicos. Si la persona siguió hablando tras la palabra («Oye, ¿puedes ver mi pantalla?» de un tirón), esa frase —desde justo antes de la palabra, nunca lo dicho antes, máximo 8 s— pasa en RAM al turno que abrió ese llamado (misma sesión y época, 5 s como mucho) y va al dictado como el comienzo del turno; cualquier otro toque, ocultar o detener la borra. Con «hola» solo, el turno escucha como siempre. Escucha en dos casos, con la preferencia encendida y el permiso del micrófono: durante una sesión de Acompañarme iniciada por la persona (teléfono desbloqueado; su lector, `CompanionWake`), y dentro de MundoAzul con la app delante y Acompañarme apagado (`AppWake`). Dentro de la app solo llama en calma: mientras el personaje habla, escucha o piensa queda en pausa, para que su propia voz no lo llame; los conteos de la rutina son cortos y entre uno y otro «hola, descansar» llega. Suelta el micrófono antes de cualquier dictado (espera hasta 1 s) y vuelve cuando termina; la cámara de la rutina no usa micrófono y no lo detiene. Con la app detrás no escucha. La frase dicha con el llamado pasa igual al turno de ese llamado (`startAfterWake`). Ocultar conserva la escucha solo si está habilitada; Detener la libera y exige otra acción explícita para iniciar.

Las estimaciones públicas de memoria (~300 MB) y el código no prueban precisión, batería, micrófono ni compatibilidad física. Esas mediciones se documentan por separado. No se usa un detector privilegiado del sistema ni se promete escucha tras quitar la tarea o bloquear el teléfono.
