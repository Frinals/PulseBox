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

// Каждый запрос к Supabase обрывается через 3.5 сек, если сервер не отвечает.
// Это убирает вечное "Загрузка..." при плохой сети или блокировках.
const fastFetch = async (input: any, init: any = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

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
    detectSessionInUrl: true,
  },
  global: {
    fetch: fastFetch as any,
  },
});
