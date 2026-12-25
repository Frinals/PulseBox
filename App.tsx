// App.tsx
// PulseBox — личное видео-приложение с трансляциями по расписанию
// Поддерживает кэш каналов и расписания при плохой сети/офлайне

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { supabase } from './supabase';
import SplashIntro from './SplashIntro';
import {
  isOwner,
  OWNER_EMAIL,
  OwnerCreateChannel,
  OwnerUploadLive,
  OwnerAnalyticsAndSchedule,
} from './OwnerPanel';
import VideoPlayer from './VideoPlayer';
import {
  cacheChannels,
  getCachedChannels,
  cacheChannel,
  getCachedChannel,
  cacheSchedules,
  getCachedSchedules,
  findLiveSchedule,
  isOfflineNow,
  withTimeout,
} from './offlineCache';

type Screen = 'channels' | 'channel' | 'settings';

export default function App() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [splashDone, setSplashDone] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<Screen>('channels');
  const [channelId, setChannelId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!mounted) return;
        setUser(data?.user ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
      })
      .finally(() => {
        if (!mounted) return;
        setCheckingAuth(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        setUser(session?.user ?? null);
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
    } catch {
      // ignore network errors
    }
    setUser(null);
    setChannelId(null);
    setScreen('channels');
  }

  return (
    <View style={styles.root}>
      {splashDone && (
        <View style={styles.appLayer}>
          {!user ? (
            <AuthScreen onAuth={(u) => setUser(u)} />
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
          isReady={!checkingAuth}
          onComplete={() => setSplashDone(true)}
        />
      )}
    </View>
  );
}

// ============================================================
// ЭКРАН ВХОДА И РЕГИСТРАЦИИ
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
      showNotice('Введи корректный email (например, name@mail.ru)', 'error');
      return;
    }

    if (password.length < 6) {
      showNotice('Пароль должен быть минимум 6 символов', 'error');
      return;
    }

    if (isOfflineNow()) {
      showNotice('Нет интернета. Вход и регистрация требуют сеть.', 'error');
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
          10000
        );

        if (error) throw error;

        if (data.user) {
          try {
            await withTimeout<any>(
              supabase.from('profiles').upsert({
                user_id: data.user.id,
                display_name: cleanEmail.split('@')[0],
              }),
              8000
            );
          } catch {
            // профиль можно дозаписать позже
          }

          if (data.session) {
            showNotice('Аккаунт создан! Входим...', 'ok');
            onAuth(data.user);
          } else {
            showNotice(
              'Аккаунт создан. Если в Supabase включено подтверждение почты — перейди по ссылке из письма, затем войди.',
              'info'
            );
            setMode('login');
          }
        }
      } else {
        const { data, error } = await withTimeout<any>(
          supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          }),
          10000
        );

        if (error) {
          const lower = String(error.message ?? '').toLowerCase();

          if (lower.includes('email not confirmed')) {
            throw new Error(
              'Email не подтверждён. Отключи «Confirm email» в Supabase → Authentication → Providers → Email.'
            );
          }

          if (lower.includes('invalid login credentials')) {
            throw new Error('Неверный email или пароль.');
          }

          throw error;
        }

        if (data.user) {
          showNotice('Успешный вход!', 'ok');
          onAuth(data.user);
        }
      }
    } catch (e: any) {
      const raw = String(e?.message ?? '').toLowerCase();

      if (
        raw.includes('failed to fetch') ||
        raw.includes('network request failed') ||
        raw.includes('fetch failed') ||
        raw.includes('load failed') ||
        raw.includes('timeout')
      ) {
        showNotice(
          'Нет/плохая связь с Supabase. Проверь интернет/VPN и что проект активен.',
          'error'
        );
      } else {
        showNotice(e?.message ?? 'Ошибка соединения с сервером', 'error');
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
            <View style={styles.authHeader}>
              <View style={styles.authBadge}>
                <Text style={styles.authBadgeText}>🎬 PULSEBOX</Text>
              </View>

              <Text style={styles.authTitle}>
                {mode === 'login' ? 'С возвращением!' : 'Создай аккаунт'}
              </Text>

              <Text style={styles.authSubtitle}>
                {mode === 'login'
                  ? 'Войди, чтобы смотреть эфиры и управлять каналами'
                  : 'Регистрация занимает 10 секунд — твой ID появится в настройках'}
              </Text>
            </View>

            <View style={styles.tabsRow}>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'login' && styles.tabBtnActive]}
                onPress={() => {
                  setMode('login');
                  setNotice(null);
                }}
                activeOpacity={0.8}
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
                activeOpacity={0.8}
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
              style={[styles.goldBtn, busy && styles.goldBtnDisabled]}
              onPress={handleSubmit}
              disabled={busy}
              activeOpacity={0.85}
            >
              {busy ? (
                <View style={styles.btnLoadingRow}>
                  <ActivityIndicator color="#090C14" size="small" />
                  <Text style={styles.goldBtnText}>  Подожди...</Text>
                </View>
              ) : (
                <Text style={styles.goldBtnText}>
                  {mode === 'login' ? 'Войти в эфир' : 'Создать аккаунт'}
                </Text>
              )}
            </TouchableOpacity>

            <Text style={styles.authFootnote}>
              Нажимая кнопку, ты соглашаешься с правилами сервиса PulseBox.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ============================================================
// ЭКРАН СПИСКА КАНАЛОВ (С КЭШЕМ)
// ============================================================
function ChannelsScreen({ user, onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const owner = isOwner(user);

  async function loadChannels(silent = false) {
    if (!silent) setLoading(true);
    setErrorText(null);

    if (isOfflineNow()) {
      const cached = await getCachedChannels();
      if (cached) {
        setChannels(cached);
        setOfflineNotice('📴 Офлайн-режим: показаны сохранённые каналы');
        setErrorText(null);
      } else {
        setOfflineNotice(null);
        setErrorText('Нет интернета. Сохранённых каналов пока нет.');
      }
      setLoading(false);
      return;
    }

    try {
      const res: any = await withTimeout(
        supabase
          .from('channels')
          .select('id,name,owner_id,views,subscribers,created_at')
          .order('created_at', { ascending: false }) as any,
        7000
      );

      if (res.error) throw res.error;

      const data = res.data ?? [];
      setChannels(data);
      cacheChannels(data);
      setOfflineNotice(null);
    } catch (e: any) {
      const cached = await getCachedChannels();

      if (cached) {
        setChannels(cached);
        setOfflineNotice('🐢 Плохая связь: показаны сохранённые каналы');
        setErrorText(null);
      } else {
        const raw = String(e?.message ?? '').toLowerCase();
        if (
          raw.includes('failed to fetch') ||
          raw.includes('network request failed') ||
          raw.includes('timeout')
        ) {
          setErrorText(
            'Нет связи с Supabase. Проверь интернет/VPN или активность проекта.'
          );
        } else {
          setErrorText(e?.message ?? 'Не удалось загрузить каналы');
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;

    (async () => {
      const cached = await getCachedChannels();
      if (alive && cached) {
        setChannels(cached);
        setLoading(false);
      }
      loadChannels(true);
    })();

    return () => {
      alive = false;
    };
  }, []);

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.pageContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.webCenter}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Каналы</Text>
            <Text style={styles.pageSubtitle}>
              {owner
                ? `👑 Режим владельца (${OWNER_EMAIL})`
                : 'Выбирай канал и смотри эфиры'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => loadChannels(true)}
            activeOpacity={0.75}
          >
            <Text style={styles.iconBtnText}>↻</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconBtn, { marginLeft: 10 }]}
            onPress={onSettings}
            activeOpacity={0.75}
          >
            <Text style={styles.iconBtnText}>⚙️</Text>
          </TouchableOpacity>
        </View>

        {owner && (
          <OwnerCreateChannel user={user} onCreated={() => loadChannels(true)} />
        )}

        {offlineNotice && (
          <View style={styles.offlineBanner}>
            <Text style={styles.offlineBannerText}>{offlineNotice}</Text>
          </View>
        )}

        {errorText && (
          <View style={styles.noticeBoxError}>
            <Text style={styles.noticeTextError}>{errorText}</Text>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Все каналы</Text>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{channels.length}</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#FFB703" />
            <Text style={styles.loadingBoxText}>Загружаем каналы...</Text>
          </View>
        ) : (
          <FlatList
            data={channels}
            scrollEnabled={false}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => {
              const mine = owner && item.owner_id === user.id;
              const views = item.views ?? 0;
              const subscribers = item.subscribers ?? 0;

              return (
                <TouchableOpacity
                  style={styles.channelCard}
                  onPress={() => onOpen(item.id)}
                  activeOpacity={0.82}
                >
                  <View style={styles.channelAvatar}>
                    <Text style={styles.channelAvatarEmoji}>📺</Text>
                  </View>

                  <View style={styles.channelInfo}>
                    <Text style={styles.channelName}>{item.name}</Text>

                    <Text style={styles.channelMeta}>
                      {mine
                        ? '👑 Твой канал • нажми, чтобы управлять эфиром'
                        : 'Канал сообщества • нажми, чтобы смотреть'}
                    </Text>

                    {(views > 0 || subscribers > 0) && (
                      <Text style={styles.channelStatsLine}>
                        👁 {views} просмотров  •  👥 {subscribers} подписчиков
                      </Text>
                    )}
                  </View>

                  <Text style={styles.channelArrow}>›</Text>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyEmoji}>🎬</Text>
                <Text style={styles.emptyTitle}>Пока нет каналов</Text>
                <Text style={styles.emptySubtitle}>
                  {owner
                    ? 'Создай первый канал в блоке выше и запусти трансляцию.'
                    : 'Владелец ещё не добавил ни одного канала.'}
                </Text>
              </View>
            }
          />
        )}
      </View>
    </ScrollView>
  );
}

// ============================================================
// ЭКРАН КАНАЛА (КЭШ + АВТООБНОВЛЕНИЕ + ОФЛАЙН)
// ============================================================
function ChannelScreen({ channelId, user, onBack }: any) {
  const [channel, setChannel] = useState<any>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const owner = isOwner(user);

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

  async function loadFromCache() {
    try {
      const [cachedCh, cachedSchedules] = await Promise.all([
        getCachedChannel(channelId),
        getCachedSchedules(channelId),
      ]);

      if (cachedCh) setChannel(cachedCh);
      if (cachedSchedules) applySchedules(cachedSchedules);
    } catch {
      // ignore
    }
  }

  async function refreshFromNetwork(showOfflineBanner = true) {
    if (isOfflineNow()) {
      await loadFromCache();
      if (showOfflineBanner) {
        setOfflineNotice('📴 Офлайн-режим: показано сохранённое расписание');
      }
      setLoading(false);
      return;
    }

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
        7000
      );

      if (!chRes?.error && chRes?.data) {
        setChannel(chRes.data);
        cacheChannel(channelId, chRes.data);
      }

      if (!scRes?.error) {
        const list = scRes?.data ?? [];
        cacheSchedules(channelId, list);
        applySchedules(list);
      }

      setOfflineNotice(null);

      // Тихо чистим завершённые эфиры, если мы владелец
      if (owner) {
        supabase
          .from('schedules')
          .delete()
          .eq('channel_id', channelId)
          .lt('end_time', new Date(Date.now() - 3600000).toISOString())
          .then(
            () => {},
            () => {}
          );
      }
    } catch {
      const cachedSchedules = await getCachedSchedules(channelId);
      if (cachedSchedules) {
        applySchedules(cachedSchedules);
        if (showOfflineBanner) {
          setOfflineNotice('🐢 Плохая связь: показано сохранённое расписание');
        }
      } else if (showOfflineBanner) {
        setOfflineNotice('Нет связи с сервером. Попробуем снова через несколько секунд...');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;

    (async () => {
      await loadFromCache();
      if (alive) setLoading(false);
      refreshFromNetwork(true);
    })();

    const interval = setInterval(() => {
      refreshFromNetwork(false);
    }, 12000);

    let onlineHandler: any = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      onlineHandler = () => refreshFromNetwork(true);
      window.addEventListener('online', onlineHandler);
    }

    return () => {
      alive = false;
      clearInterval(interval);
      if (
        onlineHandler &&
        Platform.OS === 'web' &&
        typeof window !== 'undefined'
      ) {
        window.removeEventListener('online', onlineHandler);
      }
    };
  }, [channelId]);

  async function handleScheduled() {
    await refreshFromNetwork(true);
  }

  if (loading && !channel && !videoUrl) {
    return (
      <View style={styles.fullScreenLoader}>
        <ActivityIndicator size="large" color="#FFB703" />
        <Text style={styles.loadingBoxText}>Проверяем эфир...</Text>
      </View>
    );
  }

  if (videoUrl) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <VideoPlayer
          uri={videoUrl}
          channelId={channelId}
          title={channel?.name}
          onBack={onBack}
        />
        {offlineNotice && (
          <View pointerEvents="none" style={styles.playerOfflineBanner}>
            <Text style={styles.playerOfflineText}>{offlineNotice}</Text>
          </View>
        )}
      </View>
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
          activeOpacity={0.75}
        >
          <Text style={styles.backBtnText}>← Все каналы</Text>
        </TouchableOpacity>

        {offlineNotice && (
          <View style={styles.offlineBanner}>
            <Text style={styles.offlineBannerText}>{offlineNotice}</Text>
          </View>
        )}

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
            Сейчас трансляция не идёт. Как только владелец запустит ролик по
            расписанию — здесь автоматически появится видео.
          </Text>
        </View>

        {upcoming.length > 0 && (
          <View style={styles.upcomingCard}>
            <Text style={styles.upcomingTitle}>🗓 Ближайшие эфиры</Text>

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
            onScheduled={handleScheduled}
          />
        ) : (
          <View style={styles.lockedCard}>
            <Text style={styles.lockedCardTitle}>🔒 Закрытая зона</Text>
            <Text style={styles.lockedCardText}>
              Загружать видео и запускать эфиры может только владелец
              приложения.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

// ============================================================
// ЭКРАН НАСТРОЕК
// ============================================================
function SettingsScreen({ user, onBack, onLogout }: any) {
  const owner = isOwner(user);
  const [copiedHint, setCopiedHint] = useState(false);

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
            <Text style={styles.pageSubtitle}>
              Профиль, ID и панель владельца
            </Text>
          </View>

          <TouchableOpacity
            style={styles.backBtnCompact}
            onPress={onBack}
            activeOpacity={0.75}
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
                {owner ? '👑 ВЛАДЕЛЕЦ' : '👀 ЗРИТЕЛЬ'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.fieldLabel}>Мой уникальный ID</Text>
          <View style={styles.idBox}>
            <Text selectable style={styles.idValue}>
              {user.id}
            </Text>
          </View>

          <Text style={styles.hintText}>
            Нажми и удерживай ID, чтобы скопировать. Его можно вставить в
            переменную OWNER_ID в файле OwnerPanel.tsx для дополнительной защиты.
          </Text>

          <TouchableOpacity
            style={styles.copyBtn}
            onPress={() => {
              setCopiedHint(true);
              setTimeout(() => setCopiedHint(false), 1800);
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.copyBtnText}>
              {copiedHint ? '✅ ID выделен — скопируй!' : '📋 Показать подсказку'}
            </Text>
          </TouchableOpacity>
        </View>

        <OwnerAnalyticsAndSchedule user={user} />

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={onLogout}
          activeOpacity={0.82}
        >
          <Text style={styles.logoutBtnText}>Выйти из аккаунта</Text>
        </TouchableOpacity>

        <Text style={styles.versionFooter}>
          PulseBox • версия 1.0 • личный видео-эфир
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
    backgroundColor: '#090C14',
  },
  appLayer: {
    flex: 1,
    backgroundColor: '#090C14',
  },
  flex: {
    flex: 1,
  },
  webCenter: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  fullScreenLoader: {
    flex: 1,
    backgroundColor: '#090C14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingBox: {
    alignItems: 'center',
    paddingVertical: 42,
    backgroundColor: '#12192B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#243255',
    marginTop: 8,
  },
  loadingBoxText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
  },

  // Офлайн-баннеры
  offlineBanner: {
    backgroundColor: 'rgba(255, 183, 3, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.45)',
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  offlineBannerText: {
    color: '#FFD166',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  playerOfflineBanner: {
    position: 'absolute',
    top: 96,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.5)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  playerOfflineText: {
    color: '#FFD166',
    fontSize: 12,
    fontWeight: '700',
  },

  // Авторизация
  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 40,
  },
  authCard: {
    backgroundColor: '#12192B',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: '#243255',
  },
  authHeader: {
    marginBottom: 18,
  },
  authBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 14,
  },
  authBadgeText: {
    color: '#FFD166',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 1.2,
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
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#0C1222',
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: '#FFB703',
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
    borderColor: 'rgba(56, 189, 248, 0.42)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  noticeBoxError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.55)',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  noticeBoxOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.55)',
  },
  noticeText: {
    color: '#BAE6FD',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  noticeTextError: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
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
    backgroundColor: '#0C1222',
    borderWidth: 1,
    borderColor: '#27365A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 14,
  },
  goldBtn: {
    backgroundColor: '#FFB703',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  goldBtnDisabled: {
    opacity: 0.65,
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
  authFootnote: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 17,
  },

  // Общие страницы
  page: {
    flex: 1,
    backgroundColor: '#090C14',
  },
  pageContent: {
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 48,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#E2E8F0',
    fontSize: 17,
    fontWeight: '800',
  },
  countPill: {
    marginLeft: 10,
    backgroundColor: 'rgba(255, 183, 3, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countPillText: {
    color: '#FFD166',
    fontSize: 12,
    fontWeight: '800',
  },

  // Карточка канала
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#12192B',
    borderRadius: 18,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#243255',
  },
  channelAvatar: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  channelAvatarEmoji: {
    fontSize: 23,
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
  channelStatsLine: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
  },
  channelArrow: {
    color: '#64748B',
    fontSize: 30,
    fontWeight: '700',
    marginLeft: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 46,
    paddingHorizontal: 20,
    backgroundColor: '#12192B',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#243255',
  },
  emptyEmoji: {
    fontSize: 48,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },

  // Назад / Не в эфире
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 18,
  },
  backBtnCompact: {
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  backBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  offAirCard: {
    backgroundColor: '#12192B',
    borderRadius: 24,
    paddingVertical: 34,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
    marginBottom: 16,
  },
  offAirCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#0C1222',
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  offAirEmoji: {
    fontSize: 52,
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
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.5)',
    paddingHorizontal: 13,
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
    maxWidth: 340,
  },
  upcomingCard: {
    backgroundColor: '#12192B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#243255',
    marginBottom: 14,
  },
  upcomingTitle: {
    color: '#FFD166',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  upcomingRow: {
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  upcomingDate: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  lockedCard: {
    backgroundColor: '#12192B',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
  },
  lockedCardTitle: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  lockedCardText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },

  // Настройки
  profileCard: {
    backgroundColor: '#12192B',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#243255',
    marginBottom: 14,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: '#FFB703',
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
    backgroundColor: 'rgba(255, 183, 3, 0.16)',
    borderColor: 'rgba(255, 183, 3, 0.5)',
  },
  roleBadgeViewer: {
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  roleBadgeTextOwner: {
    color: '#FFD166',
  },
  roleBadgeTextViewer: {
    color: '#CBD5E1',
  },
  divider: {
    height: 1,
    backgroundColor: '#1E293B',
    marginVertical: 16,
  },
  idBox: {
    backgroundColor: '#0C1222',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#27365A',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  idValue: {
    color: '#FFD166',
    fontSize: 12,
    fontWeight: '700',
  },
  hintText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 8,
    lineHeight: 17,
  },
  copyBtn: {
    marginTop: 14,
    backgroundColor: '#0C1222',
    borderWidth: 1,
    borderColor: '#27365A',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  copyBtnText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
  },
  logoutBtn: {
    marginTop: 22,
    paddingVertical: 15,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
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
