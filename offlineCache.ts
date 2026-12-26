import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const memory = new Map<string, any>();

function hasWebStorage(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.localStorage !== 'undefined'
  );
}

export async function saveJson(key: string, value: any): Promise<void> {
  memory.set(key, value);
  try {
    const str = JSON.stringify(value);
    if (hasWebStorage()) {
      window.localStorage.setItem(key, str);
    } else {
      await AsyncStorage.setItem(key, str);
    }
  } catch {}
}

export async function loadJson<T>(key: string): Promise<T | null> {
  if (memory.has(key)) return memory.get(key) as T;
  try {
    let str: string | null = null;
    if (hasWebStorage()) {
      str = window.localStorage.getItem(key);
    } else {
      str = await AsyncStorage.getItem(key);
    }
    if (!str) return null;
    const parsed = JSON.parse(str);
    memory.set(key, parsed);
    return parsed as T;
  } catch {
    return null;
  }
}

// Синхронное чтение из памяти (мгновенно, без ожидания)
export function loadJsonSync<T>(key: string): T | null {
  if (memory.has(key)) return memory.get(key) as T;
  if (hasWebStorage()) {
    try {
      const str = window.localStorage.getItem(key);
      if (!str) return null;
      const parsed = JSON.parse(str);
      memory.set(key, parsed);
      return parsed as T;
    } catch {
      return null;
    }
  }
  return null;
}

export function isOfflineNow(): boolean {
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean'
  ) {
    return !navigator.onLine;
  }
  return false;
}

export function withTimeout<T>(promise: PromiseLike<T>, ms = 3500): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const CHANNELS_KEY = 'pulsebox_cache_channels_v2';
const USER_KEY = 'pulsebox_cache_user_v2';
const channelKey = (id: string) => `pulsebox_cache_channel_${id}_v2`;
const schedulesKey = (id: string) => `pulsebox_cache_schedules_${id}_v2`;

export const cacheChannels = (data: any[]) => saveJson(CHANNELS_KEY, data);
export const getCachedChannels = () => loadJson<any[]>(CHANNELS_KEY);
export const getCachedChannelsSync = () => loadJsonSync<any[]>(CHANNELS_KEY);

export const cacheUser = (u: any) => saveJson(USER_KEY, u);
export const getCachedUserSync = () => loadJsonSync<any>(USER_KEY);
export const getCachedUser = () => loadJson<any>(USER_KEY);

export const cacheChannel = (id: string, data: any) =>
  saveJson(channelKey(id), data);
export const getCachedChannel = (id: string) => loadJson<any>(channelKey(id));
export const getCachedChannelSync = (id: string) =>
  loadJsonSync<any>(channelKey(id));

export const cacheSchedules = (id: string, data: any[]) =>
  saveJson(schedulesKey(id), data);
export const getCachedSchedules = (id: string) =>
  loadJson<any[]>(schedulesKey(id));
export const getCachedSchedulesSync = (id: string) =>
  loadJsonSync<any[]>(schedulesKey(id));

export function findLiveSchedule(
  list: any[] | null | undefined,
  nowMs = Date.now()
): any | null {
  if (!list || !list.length) return null;
  for (const item of list) {
    const start = new Date(item.start_time).getTime();
    const end = new Date(item.end_time).getTime();
    if (start <= nowMs && nowMs <= end) return item;
  }
  return null;
}
