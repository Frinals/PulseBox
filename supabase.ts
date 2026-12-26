import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

export const SUPABASE_URL = 'https://hpftxjxzsjozdbaiydxw.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_irtQkhBb7cLBPjbMtcVwsQ_9DCFOIzB';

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

  const isUpload =
    url.includes('/storage/v1/object/') &&
    (method === 'POST' || method === 'PUT');

  // Обычные запросы — 4.5 сек, загрузка видео — до 5 минут
  const timeoutMs = isUpload ? 300000 : 4500;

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
    lock: (_name: string, _acquireTimeout: number, fn: () => Promise<any>) =>
      fn(),
  },
  global: {
    fetch: fastFetch as any,
  },
} as any);

// ============================================================
// ПОТОКОВАЯ ЗАГРУЗКА ВИДЕО БЕЗ ЧТЕНИЯ В ПАМЯТЬ
// ============================================================
const MAX_VIDEO_BYTES = 45 * 1024 * 1024; // 45 МБ (лимит Supabase 50 МБ)

export async function uploadVideoToStorage(
  fileName: string,
  uri: string,
  asset?: any
): Promise<string> {
  // 1. Проверяем размер ДО загрузки
  let size: number | undefined =
    typeof asset?.fileSize === 'number' ? asset.fileSize : undefined;

  if (Platform.OS !== 'web' && !size) {
    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists && typeof (info as any).size === 'number') {
        size = (info as any).size;
      }
    } catch {
      // не смогли получить размер — идём дальше
    }
  }

  if (size && size > MAX_VIDEO_BYTES) {
    const mb = (size / 1024 / 1024).toFixed(1);
    throw new Error(
      `Видео слишком большое (${mb} МБ). Максимум 45 МБ. Сожмите видео или выберите короче.`
    );
  }

  // 2. Получаем токен текущего пользователя
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token || SUPABASE_KEY;

  // 3. Web — отправляем File/Blob напрямую
  if (Platform.OS === 'web') {
    let blob: Blob;

    if (typeof Blob !== 'undefined' && asset?.file instanceof Blob) {
      blob = asset.file;
    } else {
      const res = await fetch(uri);
      blob = await res.blob();
    }

    const { error } = await supabase.storage
      .from('videos')
      .upload(fileName, blob, {
        contentType: 'video/mp4',
        upsert: true,
      });

    if (error) throw new Error(error.message);

    const { data } = supabase.storage.from('videos').getPublicUrl(fileName);
    return data.publicUrl;
  }

  // 4. Native — потоковая загрузка через FileSystem.uploadAsync
  const endpoint = `${SUPABASE_URL}/storage/v1/object/videos/${fileName}`;

  const result = await FileSystem.uploadAsync(endpoint, uri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'video/mp4',
      'x-upsert': 'true',
    },
  });

  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Ошибка хранилища (${result.status}): ${result.body}`);
  }

  const { data } = supabase.storage.from('videos').getPublicUrl(fileName);
  return data.publicUrl;
}
