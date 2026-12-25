import React, { useEffect, useRef, useState } from 'react';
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
  Animated,
  Easing,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { supabase } from './supabase';
import {
  isOwner,
  OWNER_EMAIL,
  OwnerCreateChannel,
  OwnerUploadLive,
  OwnerAnalyticsAndSchedule,
} from './OwnerPanel';
import VideoPlayer from './VideoPlayer';

type Screen = 'channels' | 'channel' | 'settings';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<Screen>('channels');
  const [channelId, setChannelId] = useState<string | null>(null);
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setLoading(false);
    });
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setScreen('channels');
  }

  if (loading) {
    return (
      <View style={s.splashLoading}>
        <ActivityIndicator size="large" color="#FFB703" />
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { zIndex: introDone ? 1 : 20 },
        ]}
        pointerEvents="none"
      >
        <SunIntro onComplete={() => setIntroDone(true)} />
      </View>

      <Animated.View style={[s.flex, { opacity: introDone ? 1 : 0, zIndex: 5 }]}>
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
            onLogout={logout}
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
      </Animated.View>
    </View>
  );
}

// ================= ПЛАВНОЕ СОЛНЦЕ =================
function SunIntro({ onComplete }: { onComplete: () => void }) {
  const { width, height } = useWindowDimensions();
  const pos = useRef(new Animated.ValueXY({ x: 24, y: height - 140 })).current;
  const scale = useRef(new Animated.Value(1)).current;
  const rayRotate = useRef(new Animated.Value(0)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;
  const [raysActive, setRaysActive] = useState(false);

  useEffect(() => {
    const size = 72;
    const left = 24;
    const right = Math.max(left + 50, width - size - 24);
    const top = 74;
    const bottom = Math.max(top + 50, height - size - 140);

    const glide = (toX: number, toY: number, duration = 1200) =>
      Animated.parallel([
        Animated.timing(pos, {
          toValue: { x: toX, y: toY },
          duration,
          easing: Easing.bezier(0.45, 0.05, 0.35, 1),
          useNativeDriver: false,
        }),
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.06,
            duration: duration * 0.45,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(scale, {
            toValue: 0.95,
            duration: duration * 0.55,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]);

    const settle = (toX: number, toY: number, duration = 1400) =>
      Animated.parallel([
        Animated.timing(pos, {
          toValue: { x: toX, y: toY },
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(scale, {
          toValue: 1.2,
          duration,
          easing: Easing.out(Easing.back(1.1)),
          useNativeDriver: false,
        }),
      ]);

    Animated.sequence([
      glide(left, top, 1250),
      glide(right, top, 1200),
      glide(right, bottom, 1250),
      glide(left, bottom, 1200),
      settle(width - size + 18, -34, 1450),
    ]).start(() => {
      setRaysActive(true);
      onComplete();

      Animated.loop(
        Animated.timing(rayRotate, {
          toValue: 1,
          duration: 26000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulse, {
            toValue: 1,
            duration: 2200,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(glowPulse, {
            toValue: 0,
            duration: 2200,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
        ])
      ).start();
    });
  }, [width, height]);

  const rotateInterpolate = rayRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const glowScale = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.18],
  });
  const glowOpacity = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.28, 0.52],
  });

  const rays = Array.from({ length: 14 });

  return (
    <View style={StyleSheet.absoluteFill}>
      {raysActive && (
        <Animated.View
          style={[s.raysContainer, { transform: [{ rotate: rotateInterpolate }] }]}
        >
          {rays.map((_, i) => {
            const long = i % 2 === 0;
            return (
              <View
                key={i}
                style={[
                  s.ray,
                  {
                    height: long ? 120 : 82,
                    backgroundColor: long
                      ? 'rgba(255, 183, 3, 0.22)'
                      : 'rgba(251, 146, 60, 0.16)',
                    transform: [
                      { rotate: `${i * (360 / rays.length)}deg` },
                      { translateY: long ? 86 : 76 },
                    ],
                  },
                ]}
              />
            );
          })}
        </Animated.View>
      )}

      {raysActive && (
        <Animated.View
          style={[
            s.glowOrb,
            { opacity: glowOpacity, transform: [{ scale: glowScale }] },
          ]}
        />
      )}

      <Animated.View
        style={[
          s.sunWrap,
          {
            transform: [
              { translateX: pos.x },
              { translateY: pos.y },
              { scale },
            ],
          },
        ]}
      >
        <View style={s.sunAuraOuter} />
        <View style={s.sunAuraMid} />
        <View style={s.sunOuter}>
          <View style={s.sunMid}>
            <View style={s.sunCore} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

// ================= АВТОРИЗАЦИЯ =================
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

  async function submit() {
    setNotice(null);
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return showNotice('Введи корректный email (name@mail.ru)', 'error');
    }
    if (password.length < 6) {
      return showNotice('Пароль должен быть минимум 6 символов', 'error');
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
          await supabase.from('profiles').upsert({
            user_id: data.user.id,
            display_name: cleanEmail.split('@')[0],
          });

          if (data.session) {
            showNotice('Аккаунт создан! Входим...', 'ok');
            onAuth(data.user);
          } else {
            showNotice(
              'Аккаунт создан. Если включено подтверждение почты — перейди по ссылке в письме, затем войди.',
              'info'
            );
            setMode('login');
          }
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            throw new Error('Email не подтверждён. Выключи Confirm email в Supabase.');
          }
          if (error.message.toLowerCase().includes('invalid login credentials')) {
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
      showNotice(e?.message ?? 'Ошибка соединения с сервером', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={s.authScroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.brandBadge}>
          <Text style={s.brandBadgeText}>🎬 PULSEBOX</Text>
        </View>
        <Text style={s.heroTitle}>Твой личный{'\n'}видео-эфир</Text>
        <Text style={s.heroSub}>
          Загружай ролики, ставь время трансляции и смотри в любой момент.
        </Text>

        <View style={s.authCard}>
          <View style={s.tabs}>
            <TouchableOpacity
              style={[s.tab, mode === 'login' && s.tabActive]}
              onPress={() => {
                setMode('login');
                setNotice(null);
              }}
            >
              <Text style={[s.tabText, mode === 'login' && s.tabTextActive]}>
                Вход
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.tab, mode === 'register' && s.tabActive]}
              onPress={() => {
                setMode('register');
                setNotice(null);
              }}
            >
              <Text style={[s.tabText, mode === 'register' && s.tabTextActive]}>
                Регистрация
              </Text>
            </TouchableOpacity>
          </View>

          {notice && (
            <View
              style={[
                s.noticeBox,
                notice.type === 'error' && s.noticeError,
                notice.type === 'ok' && s.noticeOk,
              ]}
            >
              <Text
                style={[
                  s.noticeText,
                  notice.type === 'error' && { color: '#FCA5A5' },
                  notice.type === 'ok' && { color: '#86EFAC' },
                ]}
              >
                {notice.text}
              </Text>
            </View>
          )}

          <Text style={s.inputLabel}>Email</Text>
          <TextInput
            style={s.input}
            placeholder="name@example.com"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            editable={!busy}
          />
          <Text style={s.inputLabel}>Пароль</Text>
          <TextInput
            style={s.input}
            placeholder="Минимум 6 символов"
            placeholderTextColor="#64748B"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!busy}
          />
          <TouchableOpacity style={s.primaryBtn} onPress={submit} disabled={busy}>
            <Text style={s.primaryBtnText}>
              {busy
                ? 'Соединяемся...'
                : mode === 'login'
                ? 'Войти в эфир'
                : 'Создать аккаунт'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ================= СПИСОК КАНАЛОВ =================
function ChannelsScreen({ user, onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const owner = isOwner(user);

  async function load() {
    const { data } = await supabase
      .from('channels')
      .select('*')
      .order('created_at', { ascending: false });
    setChannels(data ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <ScrollView style={s.page} contentContainerStyle={{ paddingBottom: 50 }}>
      <View style={s.topBar}>
        <View>
          <Text style={s.pageTitle}>Каналы</Text>
          <Text style={s.pageSub}>
            {owner ? '👑 Режим владельца' : 'Смотри доступные эфиры'}
          </Text>
        </View>
        <TouchableOpacity style={s.iconBtn} onPress={onSettings}>
          <Text style={{ fontSize: 20 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      {owner && (
        <OwnerCreateChannel user={user} onCreated={load} />
      )}

      <FlatList
        data={channels}
        scrollEnabled={false}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingTop: 10 }}
        renderItem={({ item }) => (
          <TouchableOpacity style={s.channelCard} onPress={() => onOpen(item.id)}>
            <View style={s.channelAvatar}>
              <Text style={{ fontSize: 22 }}>📺</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.channelName}>{item.name}</Text>
              <Text style={s.channelMeta}>
                {owner && item.owner_id === user.id
                  ? '👑 Твой канал'
                  : 'Канал сообщества'}
              </Text>
            </View>
            <Text style={s.arrow}>›</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={s.emptyBox}>
            <Text style={{ fontSize: 46 }}>🎬</Text>
            <Text style={s.emptyTitle}>Пока нет каналов</Text>
            <Text style={s.emptySub}>
              {owner
                ? 'Создай первый канал выше и запусти эфир'
                : 'Владелец ещё не добавил каналы'}
            </Text>
          </View>
        }
      />
    </ScrollView>
  );
}

// ================= ЭКРАН КАНАЛА =================
function ChannelScreen({ channelId, user, onBack }: any) {
  const [channel, setChannel] = useState<any>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const owner = isOwner(user);

  async function loadChannel() {
    const { data } = await supabase
      .from('channels')
      .select('*')
      .eq('id', channelId)
      .single();
    setChannel(data);
  }

  async function checkLive() {
    const now = new Date().toISOString();
    const { data } = await supabase
      .from('schedules')
      .select('*')
      .eq('channel_id', channelId)
      .lte('start_time', now)
      .gte('end_time', now)
      .maybeSingle();
    setVideo(data?.video_url ?? null);
    setLoading(false);
  }

  useEffect(() => {
    loadChannel();
    checkLive();
    const t = setInterval(checkLive, 10000);
    return () => clearInterval(t);
  }, [channelId]);

  if (loading) {
    return (
      <View style={s.splashLoading}>
        <ActivityIndicator size="large" color="#FFB703" />
      </View>
    );
  }

  if (!video) {
    return (
      <ScrollView style={s.page}>
        <TouchableOpacity style={s.backBtn} onPress={onBack}>
          <Text style={s.backBtnText}>← Все каналы</Text>
        </TouchableOpacity>

        <View style={s.offAirBox}>
          <View style={s.offAirCircle}>
            <Text style={{ fontSize: 54 }}>📺</Text>
          </View>
          <Text style={s.offAirTitle}>{channel?.name ?? 'Канал'}</Text>
          <View style={s.offBadge}>
            <Text style={s.offBadgeText}>НЕ В ЭФИРЕ</Text>
          </View>
          <Text style={s.offAirSub}>
            Сейчас трансляция не идёт. Загляни позже!
          </Text>
        </View>

        {owner ? (
          <OwnerUploadLive
            user={user}
            channelId={channelId}
            onScheduled={checkLive}
          />
        ) : (
          <Text style={s.lockedNote}>
            🔒 Загружать видео и запускать эфиры может только владелец
          </Text>
        )}
      </ScrollView>
    );
  }

  return (
    <VideoPlayer
      uri={video}
      channelId={channelId}
      title={channel?.name}
      onBack={onBack}
    />
  );
}

// ================= НАСТРОЙКИ =================
function SettingsScreen({ user, onBack, onLogout }: any) {
  const owner = isOwner(user);

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ paddingTop: 65, paddingBottom: 50 }}
    >
      <TouchableOpacity style={s.backBtn} onPress={onBack}>
        <Text style={s.backBtnText}>← Назад</Text>
      </TouchableOpacity>
      <Text style={s.pageTitle}>Настройки</Text>

      <View style={s.cardBox}>
        <Text style={s.inputLabel}>Мой ID</Text>
        <Text selectable style={s.idText}>
          {user.id}
        </Text>
        <Text style={s.hint}>
          Скопируй и вставь в OWNER_ID в файле OwnerPanel.tsx
        </Text>
        <Text
          style={[
            s.hint,
            { color: owner ? '#4ADE80' : '#94A3B8', marginTop: 10 },
          ]}
        >
          {owner
            ? `👑 Владелец: ${OWNER_EMAIL}`
            : `Аккаунт зрителя (${user.email})`}
        </Text>
      </View>

      <OwnerAnalyticsAndSchedule user={user} />

      <TouchableOpacity style={s.logoutBtn} onPress={onLogout}>
        <Text style={s.logoutBtnText}>Выйти из аккаунта</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ================= СТИЛИ =================
const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#090C14',
  },
  flex: {
    flex: 1,
  },
  splashLoading: {
    flex: 1,
    backgroundColor: '#090C14',
    justifyContent: 'center',
    alignItems: 'center',
  },

  sunWrap: {
    position: 'absolute',
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sunAuraOuter: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(251, 146, 60, 0.10)',
  },
  sunAuraMid: {
    position: 'absolute',
    width: 98,
    height: 98,
    borderRadius: 49,
    backgroundColor: 'rgba(255, 183, 3, 0.20)',
  },
  sunOuter: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FB923C',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 20,
    elevation: 14,
  },
  sunMid: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFB703',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sunCore: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFF3B0',
  },
  raysContainer: {
    position: 'absolute',
    top: -95,
    right: -95,
    width: 260,
    height: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ray: {
    position: 'absolute',
    width: 4,
    borderRadius: 4,
  },
  glowOrb: {
    position: 'absolute',
    top: -48,
    right: -48,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(251, 146, 60, 0.26)',
  },

  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingTop: 70,
    paddingBottom: 40,
  },
  brandBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 16,
  },
  brandBadgeText: {
    color: '#FFD166',
    fontWeight: '800',
    fontSize: 12,
    letterSpacing: 1.2,
  },
  heroTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 40,
    marginBottom: 10,
  },
  heroSub: {
    color: '#94A3B8',
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 24,
    maxWidth: 320,
  },
  authCard: {
    backgroundColor: '#12192B',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#243255',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#0C1222',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#FFB703',
  },
  tabText: {
    color: '#94A3B8',
    fontWeight: '700',
    fontSize: 14,
  },
  tabTextActive: {
    color: '#090C14',
  },
  noticeBox: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  noticeError: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  noticeOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.5)',
  },
  noticeText: {
    color: '#BAE6FD',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    backgroundColor: '#0C1222',
    borderWidth: 1,
    borderColor: '#27365A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 14,
  },
  primaryBtn: {
    backgroundColor: '#FFB703',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#090C14',
    fontWeight: '800',
    fontSize: 15,
  },

  page: {
    flex: 1,
    backgroundColor: '#090C14',
    paddingHorizontal: 20,
    paddingTop: 60,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pageSub: {
    color: '#94A3B8',
    fontSize: 14,
    marginTop: 4,
  },
  iconBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#12192B',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#243255',
  },
  channelAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  channelName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  channelMeta: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 3,
  },
  arrow: {
    color: '#64748B',
    fontSize: 28,
    marginLeft: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
  },
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 22,
  },
  backBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  offAirBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  offAirCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  offAirTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
  },
  offBadge: {
    marginTop: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.5)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  offBadgeText: {
    color: '#F87171',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  offAirSub: {
    color: '#94A3B8',
    marginTop: 14,
    textAlign: 'center',
    maxWidth: 260,
  },
  lockedNote: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },
  cardBox: {
    backgroundColor: '#12192B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#243255',
    marginTop: 14,
  },
  idText: {
    color: '#FFD166',
    fontSize: 12,
    marginTop: 6,
  },
  hint: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 6,
  },
  logoutBtn: {
    marginTop: 24,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  logoutBtnText: {
    color: '#F87171',
    fontWeight: '700',
  },
});
