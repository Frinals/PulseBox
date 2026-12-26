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
import {
  cacheChannels,
  getCachedChannelsSync,
  cacheUser,
  getCachedUserSync,
  cacheChannel,
  getCachedChannelSync,
  cacheSchedules,
  getCachedSchedulesSync,
  findLiveSchedule,
  withTimeout,
} from './offlineCache';

type Screen = 'channels' | 'channel' | 'settings';

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const [user, setUser] = useState<any>(() => getCachedUserSync());
  const [screen, setScreen] = useState<Screen>('channels');
  const [channelId, setChannelId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    // 1. Мгновенно берём локальную сессию (без сети)
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const sessionUser = data?.session?.user ?? null;
        if (sessionUser) {
          setUser(sessionUser);
          cacheUser(sessionUser);
        } else if (!getCachedUserSync()) {
          setUser(null);
        }
      })
      .catch(() => {});

    // 2. Слушаем изменения входа/выхода
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        const sessionUser = session?.user ?? null;
        setUser(sessionUser);
        if (sessionUser) cacheUser(sessionUser);
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    try {
      await withTimeout(supabase.auth.signOut() as any, 2500);
    } catch {}
    setUser(null);
    cacheUser(null);
    setChannelId(null);
    setScreen('channels');
  }

  return (
    <View style={styles.root}>
      {splashDone && (
        <View style={styles.appLayer}>
          {!user ? (
            <AuthScreen onAuth={(u) => { setUser(u); cacheUser(u); }} />
          ) : screen === 'channel' && channelId ? (
            <ChannelScreen
              channelId={channelId}
              user={user}
              onBack={() => {
                setChannelId(null);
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
              onOpen={(id) => {
                setChannelId(id);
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
        const { data, error } = await withTimeout<any>(
          supabase.auth.signUp({
            email: cleanEmail,
            password,
          }),
          5000
        );

        if (error) throw error;

        if (data.user) {
          try {
            await withTimeout<any>(
              supabase.from('profiles').upsert({
                user_id: data.user.id,
                display_name: cleanEmail.split('@')[0],
              }),
              3000
            );
          } catch {}

          if (data.session) {
            showNotice('Добро пожаловать!', 'ok');
            onAuth(data.user);
          } else {
            showNotice('Аккаунт создан. Теперь войдите.', 'info');
            setMode('login');
          }
        }
      } else {
        const { data, error } = await withTimeout<any>(
          supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          }),
          5000
        );

        if (error) {
          const lower = String(error.message ?? '').toLowerCase();
          if (lower.includes('email not confirmed')) {
            throw new Error('Подтвердите почту или включите вход без подтверждения.');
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
        raw.includes('timeout') ||
        raw.includes('abort')
      ) {
        showNotice('Сервер не отвечает. Проверьте интернет и попробуйте снова.', 'error');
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
          <View style={styles.authCard}>
            <View style={styles.authLogoRow}>
              <View style={styles.authLogoDot} />
              <Text style={styles.authLogoText}>PULSEBOX</Text>
            </View>

            <Text style={styles.authTitle}>
              {mode === 'login' ? 'Вход в аккаунт' : 'Регистрация'}
            </Text>
            <Text style={styles.authSubtitle}>
              {mode === 'login'
                ? 'Смотрите эфиры и управляйте своими каналами'
                : 'Создайте аккаунт за пару секунд'}
            </Text>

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
                <Text
                  style={[
                    styles.noticeText,
                    notice.type === 'error' && styles.noticeTextError,
                    notice.type === 'ok' && styles.noticeTextOk,
                  ]}
                >
                  {notice.text}
                </Text>
              </View>
            )}

            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="name@example.com"
              placeholderTextColor="#64748B"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              editable={!busy}
            />

            <Text style={styles.fieldLabel}>Пароль</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="Минимум 6 символов"
              placeholderTextColor="#64748B"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              editable={!busy}
            />

            <TouchableOpacity
              style={[styles.goldBtn, busy && { opacity: 0.65 }]}
              onPress={handleSubmit}
              disabled={busy}
              activeOpacity={0.85}
            >
              {busy ? (
                <View style={styles.btnLoadingRow}>
                  <ActivityIndicator color="#090C14" size="small" />
                  <Text style={styles.goldBtnText}>  Подождите...</Text>
                </View>
              ) : (
                <Text style={styles.goldBtnText}>
                  {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ============================================================
// КАНАЛЫ (МГНОВЕННЫЙ КЭШ + ФОНОВОЕ ОБНОВЛЕНИЕ)
// ============================================================
function ChannelsScreen({ user, onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>(
    () => getCachedChannelsSync() ?? []
  );
  const [loading, setLoading] = useState(channels.length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const owner = isOwner(user);
  const inFlightRef = useRef(false);

  async function loadChannels(silent = false) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (!silent && channels.length === 0) setLoading(true);

    try {
      const res: any = await withTimeout(
        supabase
          .from('channels')
          .select('id,name,owner_id,views,subscribers,created_at')
          .order('created_at', { ascending: false }) as any,
        3500
      );

      if (!res?.error && Array.isArray(res?.data)) {
        setChannels(res.data);
        cacheChannels(res.data);
      }
    } catch {
      // Игнорируем: остаёмся на кэше или пустом списке
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadChannels(true);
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
          tintColor="#FBBF24"
          colors={['#FBBF24']}
        />
      }
    >
      <View style={styles.webCenter}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Каналы</Text>
            <Text style={styles.pageSubtitle}>
              {owner ? 'Управление эфирами' : 'Смотрите трансляции'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onSettings}
            activeOpacity={0.8}
          >
            <Text style={styles.iconBtnText}>⚙️</Text>
          </TouchableOpacity>
        </View>

        {owner && (
          <OwnerCreateChannel user={user} onCreated={() => loadChannels(true)} />
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Список каналов</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{channels.length}</Text>
          </View>
        </View>

        {loading && channels.length === 0 ? (
          <View style={{ gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <View key={i} style={styles.skeletonCard}>
                <View style={styles.skeletonAvatar} />
                <View style={{ flex: 1, gap: 8 }}>
                  <View style={styles.skeletonLineWide} />
                  <View style={styles.skeletonLineShort} />
                </View>
              </View>
            ))}
          </View>
        ) : channels.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyEmoji}>📺</Text>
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
                  onPress={() => onOpen(item.id)}
                  activeOpacity={0.85}
                >
                  <View style={styles.channelAvatar}>
                    <Text style={styles.channelAvatarEmoji}>📺</Text>
                  </View>

                  <View style={styles.channelInfo}>
                    <Text style={styles.channelName}>{item.name}</Text>
                    <Text style={styles.channelMeta}>
                      {mine ? 'Ваш канал' : 'Канал сообщества'}
                    </Text>
                  </View>

                  <Text style={styles.channelArrow}>›</Text>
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
// ЭКРАН КАНАЛА (МГНОВЕННЫЙ КЭШ + БЕЗ ЗАВИСАНИЙ)
// ============================================================
function ChannelScreen({ channelId, user, onBack }: any) {
  const [channel, setChannel] = useState<any>(
    () => getCachedChannelSync(channelId)
  );
  const [videoUrl, setVideoUrl] = useState<string | null>(() => {
    const cached = getCachedSchedulesSync(channelId);
    const live = findLiveSchedule(cached);
    return live ? live.video_url : null;
  });
  const [upcoming, setUpcoming] = useState<any[]>(() => {
    const cached = getCachedSchedulesSync(channelId) ?? [];
    const nowMs = Date.now();
    return cached
      .filter((s) => new Date(s.end_time).getTime() >= nowMs)
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  });
  const [loading, setLoading] = useState(!channel);
  const owner = isOwner(user);

  const inFlightRef = useRef(false);
  const videoRef = useRef<string | null>(videoUrl);
  videoRef.current = videoUrl;

  function applySchedules(list: any[]) {
    const nowMs = Date.now();
    const activeUpcoming = list
      .filter((s) => new Date(s.end_time).getTime() >= nowMs)
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );

    setUpcoming(activeUpcoming);

    const live = findLiveSchedule(list, nowMs);
    setVideoUrl(live ? live.video_url : null);
  }

  async function refresh(silent = true) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent && !channel) setLoading(true);

    try {
      const nowIso = new Date().toISOString();

      const [chRes, scRes]: any = await withTimeout(
        Promise.all([
          supabase
            .from('channels')
            .select('id,name,owner_id,views,subscribers')
            .eq('id', channelId)
            .single() as any,
          supabase
            .from('schedules')
            .select('id,channel_id,video_url,start_time,end_time')
            .eq('channel_id', channelId)
            .gte('end_time', nowIso)
            .order('start_time', { ascending: true })
            .limit(12) as any,
        ]),
        3500
      );

      if (chRes?.data) {
        setChannel(chRes.data);
        cacheChannel(channelId, chRes.data);
      }

      if (scRes?.data) {
        cacheSchedules(channelId, scRes.data);
        applySchedules(scRes.data);
      }
    } catch {
      // остаёмся на кэше
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    let timer: any = null;

    refresh(true);

    const scheduleNext = () => {
      const delay = videoRef.current
        ? 35000 + Math.floor(Math.random() * 15000)
        : 20000 + Math.floor(Math.random() * 12000);

      timer = setTimeout(async () => {
        if (!alive) return;
        await refresh(true);
        if (alive) scheduleNext();
      }, delay);
    };
    scheduleNext();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [channelId]);

  if (loading && !channel && !videoUrl) {
    return (
      <View style={styles.fullScreenLoader}>
        <ActivityIndicator size="large" color="#FBBF24" />
      </View>
    );
  }

  if (videoUrl) {
    return (
      <VideoPlayer
        uri={videoUrl}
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
          <Text style={styles.backBtnText}>← Назад</Text>
        </TouchableOpacity>

        <View style={styles.offAirCard}>
          <View style={styles.offAirCircle}>
            <Text style={styles.offAirEmoji}>📺</Text>
          </View>

          <Text style={styles.offAirTitle}>{channel?.name ?? 'Канал'}</Text>

          <View style={styles.offBadge}>
            <View style={styles.offBadgeDot} />
            <Text style={styles.offBadgeText}>НЕ В ЭФИРЕ</Text>
          </View>

          <Text style={styles.offAirSubtitle}>
            Сейчас трансляция не идёт. Как только начнётся эфир — видео появится здесь автоматически.
          </Text>
        </View>

        {upcoming.length > 0 && (
          <View style={styles.upcomingCard}>
            <Text style={styles.upcomingTitle}>Ближайшие эфиры</Text>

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
            onScheduled={() => refresh(true)}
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
            <Text style={styles.pageTitle}>Настройки</Text>
            <Text style={styles.pageSubtitle}>Профиль и управление</Text>
          </View>

          <TouchableOpacity
            style={styles.backBtnCompact}
            onPress={onBack}
            activeOpacity={0.8}
          >
            <Text style={styles.backBtnText}>← Назад</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.profileHeaderRow}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {(user.email?.[0] ?? 'U').toUpperCase()}
              </Text>
            </View>

            <View style={{ flex: 1, marginLeft: 14 }}>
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
                {owner ? 'Владелец' : 'Зритель'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.fieldLabel}>Ваш ID</Text>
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
            <Text style={styles.copyBtnText}>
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
          <Text style={styles.logoutBtnText}>Выйти из аккаунта</Text>
        </TouchableOpacity>

        <Text style={styles.versionFooter}>PulseBox</Text>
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
    backgroundColor: '#070A12',
  },
  appLayer: {
    flex: 1,
    backgroundColor: '#070A12',
  },
  flex: {
    flex: 1,
  },
  webCenter: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  fullScreenLoader: {
    flex: 1,
    backgroundColor: '#070A12',
    alignItems: 'center',
    justifyContent: 'center',
  },

  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },
  authCard: {
    backgroundColor: '#111827',
    borderRadius: 26,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  authLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  authLogoDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FBBF24',
    marginRight: 8,
  },
  authLogoText: {
    color: '#FBBF24',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  authTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  authSubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    lineHeight: 20,
    marginBottom: 20,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#0B0F19',
    borderRadius: 16,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 12,
  },
  tabBtnActive: {
    backgroundColor: '#FBBF24',
  },
  tabBtnText: {
    color: '#94A3B8',
    fontWeight: '800',
    fontSize: 14,
  },
  tabBtnTextActive: {
    color: '#090C14',
  },
  noticeBox: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  noticeBoxError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  noticeBoxOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.5)',
  },
  noticeText: {
    color: '#BAE6FD',
    fontSize: 13,
    fontWeight: '600',
  },
  noticeTextError: {
    color: '#FCA5A5',
  },
  noticeTextOk: {
    color: '#86EFAC',
  },
  fieldLabel: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 4,
  },
  fieldInput: {
    backgroundColor: '#0B0F19',
    borderWidth: 1,
    borderColor: '#273449',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 14,
  },
  goldBtn: {
    backgroundColor: '#FBBF24',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  goldBtnText: {
    color: '#090C14',
    fontWeight: '900',
    fontSize: 15,
  },
  btnLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  page: {
    flex: 1,
    backgroundColor: '#070A12',
  },
  pageContent: {
    paddingHorizontal: 18,
    paddingTop: 54,
    paddingBottom: 48,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 22,
  },
  pageTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
  },
  iconBtn: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    fontSize: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#E2E8F0',
    fontSize: 17,
    fontWeight: '800',
  },
  countPill: {
    marginLeft: 10,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countPillText: {
    color: '#FCD34D',
    fontSize: 12,
    fontWeight: '800',
  },

  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  channelAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  channelAvatarEmoji: {
    fontSize: 24,
  },
  channelInfo: {
    flex: 1,
  },
  channelName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  channelMeta: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 4,
  },
  channelArrow: {
    color: '#64748B',
    fontSize: 30,
    fontWeight: '700',
    marginLeft: 8,
  },

  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  skeletonAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#1F2937',
    marginRight: 14,
  },
  skeletonLineWide: {
    width: '70%',
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1F2937',
  },
  skeletonLineShort: {
    width: '40%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#1F2937',
  },

  emptyBox: {
    alignItems: 'center',
    paddingVertical: 44,
    paddingHorizontal: 20,
    backgroundColor: '#111827',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  emptyEmoji: {
    fontSize: 46,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },

  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 18,
  },
  backBtnCompact: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1F2937',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  backBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  offAirCard: {
    backgroundColor: '#111827',
    borderRadius: 24,
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: '#1F2937',
    alignItems: 'center',
    marginBottom: 16,
  },
  offAirCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: '#0B0F19',
    borderWidth: 1,
    borderColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  offAirEmoji: {
    fontSize: 50,
  },
  offAirTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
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
    paddingVertical: 6,
    borderRadius: 999,
  },
  offBadgeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#F87171',
    marginRight: 7,
  },
  offBadgeText: {
    color: '#F87171',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  offAirSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 20,
    maxWidth: 320,
  },

  upcomingCard: {
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    marginBottom: 14,
  },
  upcomingTitle: {
    color: '#FCD34D',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  upcomingRow: {
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
  },
  upcomingDate: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },

  profileCard: {
    backgroundColor: '#111827',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1F2937',
    marginBottom: 14,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    color: '#090C14',
    fontSize: 22,
    fontWeight: '900',
  },
  profileName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  profileEmail: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 2,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  roleBadgeOwner: {
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.45)',
  },
  roleBadgeViewer: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  roleBadgeTextOwner: {
    color: '#FCD34D',
  },
  roleBadgeTextViewer: {
    color: '#CBD5E1',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F2937',
    marginVertical: 16,
  },
  idBox: {
    backgroundColor: '#0B0F19',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#273449',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  idValue: {
    color: '#FCD34D',
    fontSize: 12,
    fontWeight: '700',
  },
  copyBtn: {
    marginTop: 12,
    backgroundColor: '#0B0F19',
    borderWidth: 1,
    borderColor: '#273449',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  copyBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  logoutBtn: {
    marginTop: 18,
    paddingVertical: 15,
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  logoutBtnText: {
    color: '#F87171',
    fontWeight: '800',
    fontSize: 14,
  },
  versionFooter: {
    color: '#475569',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 22,
    fontWeight: '600',
  },
});
