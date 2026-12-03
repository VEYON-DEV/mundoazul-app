/// <reference types="node" />
// Este archivo corre en Node al compilar (no en el celular); los tipos de Node vienen del paquete raíz.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/*
 * Presentation build installs alongside the original, never replacing its data.
 * Firebase solo sirve para los avisos con la app cerrada. google-services.json no va en Git: si está
 * en esta carpeta (se baja del proyecto «MundoAzul avisos»), el APK lo incluye; si no, compila igual y
 * los avisos con la app cerrada no se activan. Ese archivo solo trae pe.veyon.mundoazul, así que la
 * versión de presentación (otro paquete) va sin Firebase.
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  if (process.env.MUNDO_PREVIEW_V2 === 'true') {
    return { ...config, name: 'MundoAzul v2', slug: config.slug ?? 'mundoazul', scheme: 'mundoazul-v2',
      android: { ...config.android, package: 'pe.veyon.mundoazul.v2' },
      ios: { ...config.ios, bundleIdentifier: 'pe.veyon.mundoazul.v2' } };
  }
  if (!existsSync(join(projectRoot, 'google-services.json'))) return config as ExpoConfig;
  return { ...config, android: { ...config.android, googleServicesFile: './google-services.json' } } as ExpoConfig;
};
