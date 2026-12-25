import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const SUPABASE_URL = 'https://hpftxjxzsjozdbaiydxw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_irtQkhBb7cLBPjbMtcVwsQ_9DCFOIzB';

const storage =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.localStorage
    : AsyncStorage;

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: storage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
