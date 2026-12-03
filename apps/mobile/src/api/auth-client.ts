import { expoClient } from '@better-auth/expo/client';
import { anonymousClient, phoneNumberClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3100').replace(/\/$/, '');

// En web el navegador guarda la cookie; SecureStore solo existe en el celular.
const memory = new Map<string, string>();
const webStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  getItemAsync: async (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  setItemAsync: async (key: string, value: string) => void memory.set(key, value),
};

export const authClient = createAuthClient({
  baseURL: API_URL,
  fetchOptions: { credentials: 'include' },
  plugins: [
    expoClient({
      scheme: 'mundoazul',
      storagePrefix: 'mundoazul',
      storage: Platform.OS === 'web' ? webStorage : SecureStore,
    }),
    anonymousClient(),
    phoneNumberClient(),
  ],
});
