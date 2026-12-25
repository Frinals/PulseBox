import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const SUPABASE_URL = 'https://hpftxjxzsozdbaiydxw.supabase.co';

// Новый публичный ключ
const PUBLISHABLE_KEY = 'sb_publishable_irtQkhBb7cLBPjbMtcVwsQ_9DCFOIzB';

// Резервный старый anon JWT-ключ
const LEGACY_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhwZnR4anh6c2pvemRiYWl5ZHh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMjYwNjAsImV4cCI6MjExMzcwMjA2MH0.6Kz6ll3frtQEHLHzxpdUubw5XHzCDQc6vxTpEzHtkb';

let activeKey = PUBLISHABLE_KEY;

const storage =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.localStorage
    : AsyncStorage;

function hasUserJwt(headers: Headers): boolean {
  const auth = headers.get('Authorization') || headers.get('authorization');
  if (!auth) return false;
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  // Пользовательский JWT всегда начинается с eyJ
  return token.startsWith('eyJ');
}

async function customFetch(input: any, init?: any): Promise<Response> {
  const originalFetch =
    typeof globalThis !== 'undefined' && globalThis.fetch
      ? globalThis.fetch.bind(globalThis)
      : fetch;

  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.toString()
      : input?.url;

  const options: any = { ...(init || {}) };

  const headers = new Headers(
    options.headers || (input instanceof Request ? input.headers : undefined)
  );

  // Всегда подставляем apikey
  headers.set('apikey', activeKey);

  // Убираем Authorization: Bearer sb_publishable_... (это НЕ JWT и ломает запрос)
  const authHeader = headers.get('Authorization') || headers.get('authorization');
  if (authHeader) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token.startsWith('sb_publishable_') || token.startsWith('sb_secret_')) {
      headers.delete('Authorization');
      headers.delete('authorization');

      if (activeKey.startsWith('eyJ')) {
        headers.set('Authorization', `Bearer ${activeKey}`);
      }
    }
  } else if (activeKey.startsWith('eyJ')) {
    headers.set('Authorization', `Bearer ${activeKey}`);
  }

  options.headers = headers;

  try {
    const res = await originalFetch(url, options);

    // Если ключ отклонён (401/403) — переключаемся на резервный JWT-ключ
    if ((res.status === 401 || res.status === 403) && activeKey === PUBLISHABLE_KEY) {
      activeKey = LEGACY_ANON_KEY;
      headers.set('apikey', LEGACY_ANON_KEY);
      if (!hasUserJwt(headers)) {
        headers.set('Authorization', `Bearer ${LEGACY_ANON_KEY}`);
      }
      options.headers = headers;
      return await originalFetch(url, options);
    }

    return res;
  } catch (err) {
    // Если браузер выдал Failed to fetch из-за отклонённого заголовка —
    // пробуем ещё раз со старым JWT-ключом
    if (activeKey === PUBLISHABLE_KEY) {
      activeKey = LEGACY_ANON_KEY;
      headers.set('apikey', LEGACY_ANON_KEY);
      if (!hasUserJwt(headers)) {
        headers.set('Authorization', `Bearer ${LEGACY_ANON_KEY}`);
      }
      options.headers = headers;
      return await originalFetch(url, options);
    }
    throw err;
  }
}

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: {
    storage: storage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  global: {
    fetch: customFetch as any,
  },
});
