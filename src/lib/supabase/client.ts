import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { env, isSupabaseConfigured } from '../env';
import type { Database } from './database.types';
import { createChunkedStorage } from './secureStorage';

/**
 * La sesión vive solo en el llavero del teléfono (SecureStore). En web (solo pruebas)
 * se usa el almacenamiento del navegador.
 */
function authStorage() {
  if (Platform.OS === 'web') return typeof window === 'undefined' ? undefined : AsyncStorage;
  return createChunkedStorage(
    {
      getItem: (k) => SecureStore.getItemAsync(k),
      setItem: (k, v) => SecureStore.setItemAsync(k, v),
      removeItem: (k) => SecureStore.deleteItemAsync(k),
    },
    // Versiones anteriores la guardaban aquí: se mueve al llavero la primera vez
    AsyncStorage,
  );
}

// Si no hay configuración, se crea un cliente apuntando a un host inválido;
// la app muestra la pantalla de "Falta configurar" en lugar de usarlo.
export const supabase = createClient<Database>(
  isSupabaseConfigured ? env.supabaseUrl : 'http://localhost:54321',
  isSupabaseConfigured ? env.supabaseAnonKey : 'sin-configurar',
  {
    auth: {
      storage: authStorage(),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresca el token solo con la app en primer plano (recomendación de Supabase para RN)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];
export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T];
