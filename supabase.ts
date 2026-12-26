import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const SUPABASE_URL = 'https://hpftxjxzsjozdbaiydxw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_irtQkhBb7cLBPjbMtcVwsQ_9DCFOIzB';

const storage =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.localStorage
    : AsyncStorage;

const fastFetch = async (input: any, init: any = {}) => {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input?.url ?? '';

  const method = String(init?.method || input?.method || 'GET').toUpperCase();

  // Загрузка видео в Storage может идти долго — не режем её
  const isUpload =
    url.includes('/storage/v1/object/') &&
    (method === 'POST' || method === 'PUT');

  // Обычные запросы к базе/авторизации обрываем через 4.5 сек,
  // чтобы не забивать 6 слотов браузера на домен
  const timeoutMs = isUpload ? 120000 : 4500;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: storage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Убираем зависание на navigator.locks в мобильных браузерах
    lock: (_name: string, _acquireTimeout: number, fn: () => Promise<any>) =>
      fn(),
  },
  global: {
    fetch: fastFetch as any,
  },
} as any);
