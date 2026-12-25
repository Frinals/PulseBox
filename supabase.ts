import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const SUPABASE_URL = 'https://hpftxjxzsozdbaiydxw.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhwZnR4anh6c2pvemRiYWl5ZHh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMjYwNjAsImV4cCI6MjExMzcwMjA2MH0.6Kz6ll3frtQEHLHzxpdUubw5XHzCDQc6vxTpEzHtkb';

// На сайте используем localStorage, на телефоне — AsyncStorage
const storage =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.localStorage
    : AsyncStorage;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: storage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
