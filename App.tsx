// App.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import {
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { supabase } from './supabase';
import SplashIntro from './SplashIntro';
import {
  isOwner,
  OwnerCreateChannel,
  OwnerUploadLive,
  OwnerAnalyticsAndSchedule,
  OwnerAdSettings,
} from './OwnerPanel';
import VideoPlayer from './VideoPlayer';

type Screen = 'channels' | 'channel' | 'settings';

const F = {
  brand: 'SpaceGrotesk_700Bold',
  heading: 'SpaceGrotesk_600SemiBold',
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semi: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extra: 'Manrope_800ExtraBold',
};

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<Screen>('channels');
  const [selectedChannel, setSelectedChannel] = useState<any>(null);
  const [fontFallback, setFontFallback] = useState(false);

  const [fontsLoaded, fontError] = useFonts({
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // Если шрифты по какой-то причине не загрузятся за 6 сек — не держим пользователя
  useEffect(() => {
    const t = setTimeout(() => setFontFallback(true), 6000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setUser(data?.session?.user ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
      })
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        setUser(session?.user ?? null);
        setAuthChecked(true);
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    try {
      await supabase.auth.signOut();
    } catch {}
    setUser(null);
    setSelectedChannel(null);
    setScreen('channels');
  }

  const fontsReady = fontsLoaded || !!fontError || fontFallback;

  return (
    <View style={styles.root}>
      {/* Мягкие фоновые свечения на всех экранах */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={['rgba(255, 212, 38, 0.11)', 'rgba(255, 212, 38, 0)']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.8, y: 0.7 }}
          style={styles.ambientTop}
        />
        <LinearGradient
          colors={['rgba(56, 189, 248, 0.08)', 'rgba(56, 189, 248, 0)']}
          start={{ x: 1, y: 1 }}
          end={{ x: 0.2, y: 0.3 }}
          style={styles.ambientBottom}
        />
      </View>

      {splashDone && authChecked && fontsReady && (
        <View style={styles.appLayer}>
          {!user ? (
            <AuthScreen onAuth={(u) => setUser(u)} />
          ) : screen === 'channel' && selectedChannel ? (
            <ChannelScreen
              channel={selectedChannel}
              user={user}
              onBack={() => {
                setSelectedChannel(null);
                setScreen('channels');
              }}
            />
          ) : screen === 'settings' ? (
            <SettingsScreen
              user={user}
              onBack={() => setScreen('channels')}
              onLogout={handleLogout}
            />
          ) : (
            <ChannelsScreen
              user={user}
              onOpen={(ch) => {
                setSelectedChannel(ch);
                setScreen('channel');
              }}
              onSettings={() => setScreen('settings')}
            />
          )}
        </View>
      )}

      {!splashDone && (
        <SplashIntro
          isReady={true}
          onComplete={() => setSplashDone(true)}
        />
      )}
    </View>
  );
}

// ============================================================
// АВТОРИЗАЦИЯ
// ============================================================
function AuthScreen({ onAuth }: { onAuth: (u: any) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    type: 'error' | 'ok' | 'info';
  } | null>(null);

  function showNotice(text: string, type: 'error' | 'ok' | 'info' = 'info') {
    setNotice({ text, type });
    if (Platform.OS !== 'web') {
      Alert.alert(type === 'error' ? 'Ошибка' : 'PulseBox', text);
    }
  }

  async function handleSubmit() {
    if (busy) return;
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      showNotice('Введите корректный email', 'error');
      return;
    }

    if (password.length < 6) {
      showNotice('Пароль должен быть минимум 6 символов', 'error');
      return;
    }

    setBusy(true);

    try {
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });

        if (error) throw error;

        if (data.user) {
          supabase
            .from('profiles')
            .upsert({
              user_id: data.user.id,
              display_name: cleanEmail.split('@')[0],
            })
            .then(
              () => {},
              () => {}
            );

          if (data.session) {
            onAuth(data.user);
          } else {
            showNotice('Аккаунт создан. Теперь войдите.', 'info');
            setMode('login');
          }
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          const lower = String(error.message ?? '').toLowerCase();

          if (lower.includes('email not confirmed')) {
            throw new Error(
              'Подтвердите почту или включите вход без подтверждения.'
            );
          }

          if (lower.includes('invalid login credentials')) {
            throw new Error('Неверный email или пароль.');
          }

          if (lower.includes('email logins are disabled')) {
            throw new Error('Вход по почте отключён в настройках проекта.');
          }

          throw error;
        }

        if (data.user) {
          onAuth(data.user);
        }
      }
    } catch (e: any) {
      const raw = String(e?.message ?? '').toLowerCase();

      if (
        raw.includes('failed to fetch') ||
        raw.includes('network') ||
        raw.includes('abort') ||
        raw.includes('timeout')
      ) {
        showNotice('Сервер не отвечает. Проверьте интернет.', 'error');
      } else {
        showNotice(e?.message ?? 'Не удалось выполнить действие', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.authScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.webCenter}>
          {/* Верхний бренд-блок */}
          <View style={styles.authHero}>
            <View style={styles.brandPill}>
              <View style={styles.brandPillDot} />
              <Text style={styles.brandPillText}>PULSEBOX STUDIO</Text>
            </View>

            <Text style={styles.heroTitle}>
              Твой личный{'\n'}
              <Text style={styles.heroTitleAccent}>видео-эфир</Text>
            </Text>

            <Text style={styles.heroSubtitle}>
              Загружай ролики, назначай время трансляции и смотри в один клик.
            </Text>
          </View>

          {/* Стеклянная карточка входа */}
          <View style={styles.glassCard}>
            <View style={styles.tabsRow}>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'login' && styles.tabBtnActive]}
                onPress={() => {
                  setMode('login');
                  setNotice(null);
                }}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    mode === 'login' && styles.tabBtnTextActive,
                  ]}
                >
                  Вход
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  mode === 'register' && styles.tabBtnActive,
                ]}
                onPress={() => {
                  setMode('register');
                  setNotice(null);
                }}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    mode === 'register' && styles.tabBtnTextActive,
                  ]}
                >
                  Регистрация
                </Text>
              </TouchableOpacity>
            </View>

            {notice && (
              <View
                style={[
                  styles.noticeBox,
                  notice.type === 'error' && styles.noticeBoxError,
                  notice.type === 'ok' && styles.noticeBoxOk,
                ]}
              >
                <Ionicons
                  name={
                    notice.type === 'error'
                      ? 'alert-circle-outline'
                      : notice.type === 'ok'
                      ? 'checkmark-circle-outline'
                      : 'information-circle-outline'
                  }
                  size={18}
                  color={
                    notice.type === 'error'
                      ? '#FCA5A5'
                      : notice.type === 'ok'
                      ? '#86EFAC'
                      : '#7DD3FC'
                  }
                  style={{ marginRight: 8 }}
                />
                <Text
                  style={[
                    styles.noticeText,
                    notice.type === 'error' && styles.noticeTextError,
                    notice.type === 'ok' && styles.noticeTextOk,
                    { flex: 1 },
                  ]}
                >
                  {notice.text}
                </Text>
              </View>
            )}

            <Text style={styles.fieldLabel}>ЭЛЕКТРОННАЯ ПОЧТА</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="mail-outline"
                size={18}
                color="#64748B"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.inputInner}
                placeholder="name@example.com"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                editable={!busy}
              />
            </View>

            <Text style={styles.fieldLabel}>ПАРОЛЬ</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color="#64748B"
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.inputInner}
                placeholder="Минимум 6 символов"
                placeholderTextColor="#64748B"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                editable={!busy}
              />
            </View>

            <TouchableOpacity
              style={[styles.ctaWrap, busy && { opacity: 0.65 }]}
              onPress={handleSubmit}
              disabled={busy}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={['#FFD426', '#FB923C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.ctaBtn}
              >
                {busy ? (
                  <View style={styles.btnLoadingRow}>
                    <ActivityIndicator color="#090C14" size="small" />
                    <Text style={styles.ctaText}>  Подождите...</Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.ctaText}>
                      {mode === 'login' ? 'Войти в эфир' : 'Создать аккаунт'}
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={18}
                      color="#090C14"
                      style={{ marginLeft: 8 }}
                    />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ============================================================
// СПИСОК КАНАЛОВ
// ============================================================
function ChannelsScreen({ user, onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const owner = isOwner(user);
  const inFlightRef = useRef(false);

  async function loadChannels(silent = false) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (!silent) setLoading(true);
    setErrorText(null);

    try {
      const { data, error } = await supabase
        .from('channels')
        .select('id,name,owner_id,views,subscribers')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setChannels(data ?? []);
    } catch (e: any) {
      setErrorText('Не удалось загрузить каналы. Проверьте соединение.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadChannels(false);
  }, []);

  function onRefresh() {
    setRefreshing(true);
    loadChannels(true);
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#FFD426"
          colors={['#FFD426']}
        />
      }
    >
      <View style={styles.webCenter}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandMicro}>PULSEBOX</Text>
            <Text style={styles.pageTitle}>Каналы</Text>
            <Text style={styles.pageSubtitle}>
              {owner
                ? 'Панель управления эфирами'
                : 'Выбирайте канал и смотрите трансляции'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onSettings}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={21} color="#E2E8F0" />
          </TouchableOpacity>
        </View>

        {owner && (
          <OwnerCreateChannel
            user={user}
            onCreated={() => loadChannels(true)}
          />
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Все каналы</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{channels.length}</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.glassCard}>
            <ActivityIndicator size="large" color="#FFD426" />
            <Text style={styles.loadingText}>Загружаем каналы...</Text>
          </View>
        ) : errorText ? (
          <View style={styles.emptyBox}>
            <Ionicons name="cloud-offline-outline" size={42} color="#64748B" />
            <Text style={styles.emptyTitle}>{errorText}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => loadChannels(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.retryBtnText}>Повторить</Text>
            </TouchableOpacity>
          </View>
        ) : channels.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="tv-outline" size={36} color="#FFD426" />
            </View>
            <Text style={styles.emptyTitle}>Каналов пока нет</Text>
            <Text style={styles.emptySubtitle}>
              {owner
                ? 'Создайте первый канал выше, чтобы запустить трансляцию'
                : 'Как только появится первый канал — он отобразится здесь'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {channels.map((item) => {
              const mine = owner && item.owner_id === user.id;

              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.channelCard}
                  onPress={() => onOpen(item)}
                  activeOpacity={0.85}
                >
                  <View style={styles.channelAvatar}>
                    <Ionicons name="play-circle" size={26} color="#FFD426" />
                  </View>

                  <View style={styles.channelInfo}>
                    <Text style={styles.channelName}>{item.name}</Text>
                    <View style={styles.channelMetaRow}>
                      <View
                        style={[
                          styles.miniBadge,
                          mine ? styles.miniBadgeOwner : styles.miniBadgeViewer,
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniBadgeText,
                            mine
                              ? { color: '#FFD426' }
                              : { color: '#CBD5E1' },
                          ]}
                        >
                          {mine ? 'ВАШ КАНАЛ' : 'СООБЩЕСТВО'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color="#64748B"
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

// ============================================================
// ЭКРАН КАНАЛА
// ============================================================
function ChannelScreen({ channel, user, onBack }: any) {
  const channelId = channel.id;
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  const owner = isOwner(user);
  const inFlightRef = useRef(false);

  async function loadSchedules(silent = false) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (!silent) setLoading(true);
    setErrorText(null);

    try {
      const nowIso = new Date().toISOString();

      const { data, error } = await supabase
        .from('schedules')
        .select('id,channel_id,video_url,start_time,end_time')
        .eq('channel_id', channelId)
        .gte('end_time', nowIso)
        .order('start_time', { ascending: true })
        .limit(10);

      if (error) throw error;
      setSchedules(data ?? []);
    } catch (e: any) {
      setErrorText('Не удалось проверить эфир. Проверьте соединение.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    let timer: any = null;

    loadSchedules(false);

    const scheduleNext = () => {
      timer = setTimeout(async () => {
        if (!alive) return;
        await loadSchedules(true);
        if (alive) scheduleNext();
      }, 20000);
    };

    scheduleNext();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [channelId]);

  const nowMs = Date.now();

  const live = schedules.find((s) => {
    const start = new Date(s.start_time).getTime();
    const end = new Date(s.end_time).getTime();
    return start <= nowMs && nowMs <= end;
  });

  const upcoming = schedules
    .filter((s) => new Date(s.end_time).getTime() >= nowMs)
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
    );

  if (live) {
    return (
      <VideoPlayer
        uri={live.video_url}
        channelId={channelId}
        title={channel?.name}
        onBack={onBack}
      />
    );
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.webCenter}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={onBack}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={16} color="#E2E8F0" />
          <Text style={[styles.backBtnText, { marginLeft: 6 }]}>
            Все каналы
          </Text>
        </TouchableOpacity>

        <View style={styles.offAirCard}>
          <View style={styles.offAirCircle}>
            <Ionicons name="radio-outline" size={46} color="#FFD426" />
          </View>

          <Text style={styles.offAirTitle}>{channel?.name ?? 'Канал'}</Text>

          <View style={styles.offBadge}>
            <View style={styles.offBadgeDot} />
            <Text style={styles.offBadgeText}>НЕ В ЭФИРЕ</Text>
          </View>

          <Text style={styles.offAirSubtitle}>
            Сейчас трансляция не идёт. Как только начнётся эфир — плеер
            откроется автоматически.
          </Text>
        </View>

        {loading && upcoming.length === 0 && (
          <View style={styles.glassCard}>
            <ActivityIndicator color="#FFD426" />
            <Text style={styles.loadingText}>Проверяем расписание...</Text>
          </View>
        )}

        {!loading && errorText && (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>{errorText}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              onPress={() => loadSchedules(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.retryBtnText}>Повторить</Text>
            </TouchableOpacity>
          </View>
        )}

        {upcoming.length > 0 && (
          <View style={styles.glassCard}>
            <View style={styles.cardHeaderRow}>
              <Ionicons name="time-outline" size={18} color="#FFD426" />
              <Text style={[styles.cardHeaderTitle, { marginLeft: 8 }]}>
                Ближайшие эфиры
              </Text>
            </View>

            {upcoming.map((item) => {
              const start = new Date(item.start_time);
              const end = new Date(item.end_time);

              return (
                <View key={item.id} style={styles.upcomingRow}>
                  <Text style={styles.upcomingDate}>
                    {start.toLocaleDateString()} •{' '}
                    {start.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    –{' '}
                    {end.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {owner ? (
          <OwnerUploadLive
            user={user}
            channelId={channelId}
            onScheduled={() => loadSchedules(true)}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

// ============================================================
// НАСТРОЙКИ
// ============================================================
function SettingsScreen({ user, onBack, onLogout }: any) {
  const owner = isOwner(user);
  const [copied, setCopied] = useState(false);

  function copyId() {
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard
      ) {
        navigator.clipboard.writeText(user.id);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.webCenter}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandMicro}>PULSEBOX</Text>
            <Text style={styles.pageTitle}>Настройки</Text>
            <Text style={styles.pageSubtitle}>Профиль и управление</Text>
          </View>

          <TouchableOpacity
            style={styles.backBtnCompact}
            onPress={onBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={16} color="#E2E8F0" />
            <Text style={[styles.backBtnText, { marginLeft: 6 }]}>Назад</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.glassCard}>
          <View style={styles.profileHeaderRow}>
            <LinearGradient
              colors={['#FFD426', '#FB923C']}
              style={styles.profileAvatar}
            >
              <Text style={styles.profileAvatarText}>
                {(user.email?.[0] ?? 'U').toUpperCase()}
              </Text>
            </LinearGradient>

            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>
                {user.email?.split('@')[0] ?? 'Пользователь'}
              </Text>
              <Text style={styles.profileEmail}>{user.email}</Text>
            </View>

            <View
              style={[
                styles.roleBadge,
                owner ? styles.roleBadgeOwner : styles.roleBadgeViewer,
              ]}
            >
              <Text
                style={[
                  styles.roleBadgeText,
                  owner
                    ? styles.roleBadgeTextOwner
                    : styles.roleBadgeTextViewer,
                ]}
              >
                {owner ? 'OWNER' : 'VIEWER'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.fieldLabel}>ВАШ УНИКАЛЬНЫЙ ID</Text>
          <View style={styles.idBox}>
            <Text selectable style={styles.idValue}>
              {user.id}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.copyBtn}
            onPress={copyId}
            activeOpacity={0.8}
          >
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={16}
              color="#E2E8F0"
            />
            <Text style={[styles.copyBtnText, { marginLeft: 8 }]}>
              {copied ? 'Скопировано' : 'Скопировать ID'}
            </Text>
          </TouchableOpacity>
        </View>

        {owner && (
          <>
            <OwnerAnalyticsAndSchedule user={user} />
            <OwnerAdSettings user={user} />
          </>
        )}

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={onLogout}
          activeOpacity={0.85}
        >
          <Ionicons name="log-out-outline" size={18} color="#F87171" />
          <Text style={[styles.logoutBtnText, { marginLeft: 8 }]}>
            Выйти из аккаунта
          </Text>
        </TouchableOpacity>

        <Text style={styles.versionFooter}>
          PulseBox • Premium Dark Edition
        </Text>
      </View>
    </ScrollView>
  );
}

// ============================================================
// СТИЛИ
// ============================================================
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#05070D',
  },
  appLayer: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  webCenter: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },

  ambientTop: {
    position: 'absolute',
    top: -140,
    right: -100,
    width: 420,
    height: 420,
    borderRadius: 210,
  },
  ambientBottom: {
    position: 'absolute',
    bottom: -180,
    left: -120,
    width: 380,
    height: 380,
    borderRadius: 190,
  },

  brandMicro: {
    color: '#FFD426',
    fontFamily: F.brand,
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 4,
  },

  // ---------- Авторизация ----------
  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 40,
  },
  authHero: {
    marginBottom: 24,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 212, 38, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 38, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 16,
  },
  brandPillDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFD426',
    marginRight: 8,
  },
  brandPillText: {
    color: '#FFD426',
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1.5,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: F.brand,
    fontSize: 38,
    lineHeight: 44,
    marginBottom: 10,
  },
  heroTitleAccent: {
    color: '#FFD426',
  },
  heroSubtitle: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 340,
  },

  glassCard: {
    backgroundColor: 'rgba(15, 22, 38, 0.86)',
    borderRadius: 26,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 14,
  },

  tabsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(5, 7, 13, 0.85)',
    borderRadius: 16,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 12,
  },
  tabBtnActive: {
    backgroundColor: '#FFD426',
  },
  tabBtnText: {
    color: '#94A3B8',
    fontFamily: F.bold,
    fontSize: 13,
  },
  tabBtnTextActive: {
    color: '#090C14',
  },

  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  noticeBoxError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.45)',
  },
  noticeBoxOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.45)',
  },
  noticeText: {
    color: '#BAE6FD',
    fontFamily: F.semi,
    fontSize: 12,
    lineHeight: 17,
  },
  noticeTextError: {
    color: '#FCA5A5',
  },
  noticeTextOk: {
    color: '#86EFAC',
  },

  fieldLabel: {
    color: '#64748B',
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1.2,
    marginBottom: 6,
    marginTop: 4,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(5, 7, 13, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  inputIcon: {
    marginRight: 10,
  },
  inputInner: {
    flex: 1,
    paddingVertical: 13,
    color: '#FFFFFF',
    fontFamily: F.medium,
    fontSize: 15,
  },

  ctaWrap: {
    marginTop: 6,
    borderRadius: 15,
    overflow: 'hidden',
  },
  ctaBtn: {
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  ctaText: {
    color: '#090C14',
    fontFamily: F.extra,
    fontSize: 15,
  },
  btnLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // ---------- Общие экраны ----------
  page: {
    flex: 1,
  },
  pageContent: {
    paddingHorizontal: 18,
    paddingTop: 50,
    paddingBottom: 48,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  pageTitle: {
    color: '#FFFFFF',
    fontFamily: F.brand,
    fontSize: 32,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 13,
    marginTop: 4,
  },
  iconBtn: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 22, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#E2E8F0',
    fontFamily: F.heading,
    fontSize: 18,
  },
  countPill: {
    marginLeft: 10,
    backgroundColor: 'rgba(255, 212, 38, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 38, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countPillText: {
    color: '#FFD426',
    fontFamily: F.extra,
    fontSize: 11,
  },

  loadingText: {
    color: '#94A3B8',
    fontFamily: F.semi,
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },

  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 22, 38, 0.88)',
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  channelAvatar: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 212, 38, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  channelInfo: {
    flex: 1,
  },
  channelName: {
    color: '#FFFFFF',
    fontFamily: F.heading,
    fontSize: 17,
  },
  channelMetaRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  miniBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniBadgeOwner: {
    backgroundColor: 'rgba(255, 212, 38, 0.12)',
    borderColor: 'rgba(255, 212, 38, 0.35)',
  },
  miniBadgeViewer: {
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  miniBadgeText: {
    fontFamily: F.bold,
    fontSize: 9,
    letterSpacing: 0.8,
  },

  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 22,
    backgroundColor: 'rgba(15, 22, 38, 0.86)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  emptyIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255, 212, 38, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontFamily: F.heading,
    fontSize: 18,
    textAlign: 'center',
    marginTop: 8,
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: '#FFD426',
  },
  retryBtnText: {
    color: '#090C14',
    fontFamily: F.extra,
    fontSize: 13,
  },

  // ---------- Экран канала ----------
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(15, 22, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 13,
    marginBottom: 18,
  },
  backBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 22, 38, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 13,
  },
  backBtnText: {
    color: '#E2E8F0',
    fontFamily: F.bold,
    fontSize: 13,
  },

  offAirCard: {
    backgroundColor: 'rgba(15, 22, 38, 0.86)',
    borderRadius: 26,
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    marginBottom: 16,
  },
  offAirCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: 'rgba(255, 212, 38, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 38, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  offAirTitle: {
    color: '#FFFFFF',
    fontFamily: F.brand,
    fontSize: 24,
    textAlign: 'center',
  },
  offBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  offBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F87171',
    marginRight: 7,
  },
  offBadgeText: {
    color: '#F87171',
    fontFamily: F.extra,
    fontSize: 10,
    letterSpacing: 1.2,
  },
  offAirSubtitle: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 20,
    maxWidth: 310,
  },

  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardHeaderTitle: {
    color: '#FFFFFF',
    fontFamily: F.heading,
    fontSize: 16,
  },
  upcomingRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  upcomingDate: {
    color: '#CBD5E1',
    fontFamily: F.semi,
    fontSize: 13,
  },

  // ---------- Настройки ----------
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    color: '#090C14',
    fontFamily: F.brand,
    fontSize: 22,
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  profileName: {
    color: '#FFFFFF',
    fontFamily: F.heading,
    fontSize: 18,
  },
  profileEmail: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 13,
    marginTop: 2,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  roleBadgeOwner: {
    backgroundColor: 'rgba(255, 212, 38, 0.14)',
    borderColor: 'rgba(255, 212, 38, 0.45)',
  },
  roleBadgeViewer: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  roleBadgeText: {
    fontFamily: F.extra,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  roleBadgeTextOwner: {
    color: '#FFD426',
  },
  roleBadgeTextViewer: {
    color: '#CBD5E1',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    marginVertical: 16,
  },
  idBox: {
    backgroundColor: 'rgba(5, 7, 13, 0.92)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  idValue: {
    color: '#FFD426',
    fontFamily: F.medium,
    fontSize: 12,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    backgroundColor: 'rgba(5, 7, 13, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 14,
    paddingVertical: 12,
  },
  copyBtnText: {
    color: '#E2E8F0',
    fontFamily: F.bold,
    fontSize: 13,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    paddingVertical: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  logoutBtnText: {
    color: '#F87171',
    fontFamily: F.extra,
    fontSize: 14,
  },
  versionFooter: {
    color: '#475569',
    fontFamily: F.semi,
    fontSize: 11,
    letterSpacing: 0.6,
    textAlign: 'center',
    marginTop: 22,
  },
});
