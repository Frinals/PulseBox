import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  ScrollView, StyleSheet, Alert, ActivityIndicator, Modal,
  Animated, Easing, useWindowDimensions, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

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
        <ActivityIndicator size="large" color="#FFD426" />
      </View>
    );
  }

  return (
    <View style={s.root}>
      {/* Анимация жёлтого круга и лучей */}
      <SunIntro onComplete={() => setIntroDone(true)} />

      {/* Основной интерфейс плавно появляется после интро */}
      <Animated.View style={[s.flex, { opacity: introDone ? 1 : 0 }]}>
        {!user ? (
          <AuthScreen onAuth={(u) => setUser(u)} />
        ) : screen === 'channel' && channelId ? (
          <ChannelScreen
            channelId={channelId}
            user={user}
            onBack={() => { setChannelId(null); setScreen('channels'); }}
          />
        ) : screen === 'settings' ? (
          <SettingsScreen user={user} onBack={() => setScreen('channels')} onLogout={logout} />
        ) : (
          <ChannelsScreen
            user={user}
            onOpen={(id) => { setChannelId(id); setScreen('channel'); }}
            onSettings={() => setScreen('settings')}
          />
        )}
      </Animated.View>
    </View>
  );
}

// ================= АНИМАЦИЯ: КРУГ ПО УГЛАМ + ЛУЧИ =================
function SunIntro({ onComplete }: { onComplete: () => void }) {
  const { width, height } = useWindowDimensions();
  const pos = useRef(new Animated.ValueXY({ x: 32, y: height - 130 })).current;
  const scale = useRef(new Animated.Value(1)).current;
  const rayRotate = useRef(new Animated.Value(0)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;
  const [raysActive, setRaysActive] = useState(false);

  useEffect(() => {
    const size = 58;
    const left = 28;
    const right = Math.max(left + 40, width - size - 28);
    const top = 86;
    const bottom = Math.max(top + 40, height - size - 130);

    const step = (toX: number, toY: number, duration: number) =>
      Animated.timing(pos, {
        toValue: { x: toX, y: toY },
        duration,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      });

    const sequence = Animated.sequence([
      // Старт снизу-слева -> верх-лево
      step(left, top, 520),
      // Верх-лево -> верх-право
      step(right, top, 480),
      // Верх-право -> низ-право
      step(right, bottom, 520),
      // Низ-право -> низ-лево
      step(left, bottom, 480),
      // Финальный прыжок в правый верхний угол (наполовину за экран)
      Animated.parallel([
        step(width - 28, -28, 720),
        Animated.timing(scale, {
          toValue: 1.25,
          duration: 720,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: false,
        }),
      ]),
    ]);

    sequence.start(() => {
      setRaysActive(true);
      onComplete();

      // Бесконечное вращение лучей
      Animated.loop(
        Animated.timing(rayRotate, {
          toValue: 1,
          duration: 14000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      // Пульсация свечения
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulse, {
            toValue: 1,
            duration: 1600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(glowPulse, {
            toValue: 0,
            duration: 1600,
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
    outputRange: [0.9, 1.25],
  });

  const glowOpacity = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.55],
  });

  const rays = Array.from({ length: 12 });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Вращающиеся лучи из правого верхнего угла */}
      {raysActive && (
        <Animated.View
          style={[
            s.raysContainer,
            { transform: [{ rotate: rotateInterpolate }] },
          ]}
        >
          {rays.map((_, i) => (
            <View
              key={i}
              style={[
                s.ray,
                { transform: [{ rotate: `${i * 30}deg` }, { translateY: 85 }] },
              ]}
            />
          ))}
        </Animated.View>
      )}

      {/* Пульсирующее свечение */}
      {raysActive && (
        <Animated.View
          style={[
            s.glowOrb,
            {
              opacity: glowOpacity,
              transform: [{ scale: glowScale }],
            },
          ]}
        />
      )}

      {/* Сам жёлтый круг */}
      <Animated.View
        style={[
          s.sunCircle,
          {
            transform: [
              { translateX: pos.x },
              { translateY: pos.y },
              { scale },
            ],
          },
        ]}
      />
    </View>
  );
}

// ================= ЭКРАН ВХОДА / РЕГИСТРАЦИИ =================
function AuthScreen({ onAuth }: { onAuth: (u: any) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || password.length < 6) {
      return Alert.alert('Проверь данные', 'Введи email и пароль минимум 6 символов');
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.user) {
          await supabase.from('profiles').upsert({
            user_id: data.user.id,
            display_name: email.split('@')[0],
          });
          if (data.session) {
            onAuth(data.user);
          } else {
            Alert.alert('Готово!', 'Аккаунт создан. Теперь нажми «Войти».');
            setMode('login');
          }
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.user) onAuth(data.user);
      }
    } catch (e: any) {
      Alert.alert('Ошибка', e.message ?? 'Что-то пошло не так');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={s.authScroll} keyboardShouldPersistTaps="handled">
        <View style={s.brandBadge}>
          <Text style={s.brandBadgeText}>🎬 PULSEBOX</Text>
        </View>

        <Text style={s.heroTitle}>Твой личный{'\n'}видео-эфир</Text>
        <Text style={s.heroSub}>
          Загружай ролики, ставь время трансляции и смотри в любой момент.
        </Text>

        <View style={s.authCard}>
          {/* Переключатель Вход / Регистрация */}
          <View style={s.tabs}>
            <TouchableOpacity
              style={[s.tab, mode === 'login' && s.tabActive]}
              onPress={() => setMode('login')}
            >
              <Text style={[s.tabText, mode === 'login' && s.tabTextActive]}>Вход</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.tab, mode === 'register' && s.tabActive]}
              onPress={() => setMode('register')}
            >
              <Text style={[s.tabText, mode === 'register' && s.tabTextActive]}>
                Регистрация
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={s.inputLabel}>Email</Text>
          <TextInput
            style={s.input}
            placeholder="name@example.com"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={s.inputLabel}>Пароль</Text>
          <TextInput
            style={s.input}
            placeholder="Минимум 6 символов"
            placeholderTextColor="#64748B"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity style={s.primaryBtn} onPress={submit} disabled={busy}>
            <Text style={s.primaryBtnText}>
              {busy ? 'Подожди...' : mode === 'login' ? 'Войти в эфир' : 'Создать аккаунт'}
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
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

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

  async function createChannel() {
    if (!name.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('channels').insert({
      name: name.trim(),
      owner_id: user.id,
    });
    setBusy(false);
    if (error) return Alert.alert('Ошибка', error.message);
    setName('');
    load();
  }

  return (
    <View style={s.page}>
      <View style={s.topBar}>
        <View>
          <Text style={s.pageTitle}>Каналы</Text>
          <Text style={s.pageSub}>Выбирай эфир или создай свой</Text>
        </View>
        <TouchableOpacity style={s.iconBtn} onPress={onSettings}>
          <Text style={{ fontSize: 20 }}>⚙️</Text>
        </TouchableOpacity>
      </View>

      <View style={s.createRow}>
        <TextInput
          style={[s.input, { flex: 1, marginBottom: 0 }]}
          placeholder="Название нового канала"
          placeholderTextColor="#64748B"
          value={name}
          onChangeText={setName}
        />
        <TouchableOpacity style={s.addBtn} onPress={createChannel} disabled={busy}>
          <Text style={s.addBtnText}>+</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={channels}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingBottom: 40, paddingTop: 10 }}
        renderItem={({ item }) => {
          const isMine = item.owner_id === user.id;
          return (
            <TouchableOpacity style={s.channelCard} onPress={() => onOpen(item.id)}>
              <View style={s.channelAvatar}>
                <Text style={{ fontSize: 22 }}>📺</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.channelName}>{item.name}</Text>
                <Text style={s.channelMeta}>
                  {isMine ? '👑 Твой канал' : 'Канал сообщества'}
                </Text>
              </View>
              <Text style={s.arrow}>›</Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={s.emptyBox}>
            <Text style={{ fontSize: 46 }}>🎬</Text>
            <Text style={s.emptyTitle}>Пока нет каналов</Text>
            <Text style={s.emptySub}>Создай первый канал сверху и запусти эфир</Text>
          </View>
        }
      />
    </View>
  );
}

// ================= ЭКРАН КАНАЛА =================
function ChannelScreen({ channelId, user, onBack }: any) {
  const [channel, setChannel] = useState<any>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [minsStart, setMinsStart] = useState('1');
  const [minsDur, setMinsDur] = useState('5');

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

    const { data: expired } = await supabase
      .from('schedules')
      .select('id')
      .eq('channel_id', channelId)
      .lt('end_time', now);

    if (expired && expired.length && channel?.owner_id === user.id) {
      for (const item of expired) {
        await supabase.from('schedules').delete().eq('id', item.id);
      }
    }
  }

  useEffect(() => {
    loadChannel();
    checkLive();
    const t = setInterval(checkLive, 10000);
    return () => clearInterval(t);
  }, [channelId]);

  const isOwner = channel?.owner_id === user.id;

  async function pickVideo() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 0.6,
    });
    if (result.canceled) return;

    const file = result.assets[0];
    const fileName = `${channelId}/${Date.now()}.mp4`;
    setUploading(true);

    try {
      const res = await fetch(file.uri);
      const arrayBuffer = await res.arrayBuffer();
      const { error: upErr } = await supabase.storage
        .from('videos')
        .upload(fileName, arrayBuffer, { contentType: 'video/mp4', upsert: true });

      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage
        .from('videos')
        .getPublicUrl(fileName);
      setPendingUrl(urlData.publicUrl);
    } catch (e: any) {
      Alert.alert('Ошибка загрузки', e.message ?? 'Не удалось загрузить видео');
    } finally {
      setUploading(false);
    }
  }

  async function confirmSchedule() {
    if (!pendingUrl) return;
    const start = new Date(Date.now() + Math.max(0, Number(minsStart) || 0) * 60000);
    const end = new Date(start.getTime() + Math.max(1, Number(minsDur) || 1) * 60000);

    const { error } = await supabase.from('schedules').insert({
      channel_id: channelId,
      video_url: pendingUrl,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
    });

    if (error) return Alert.alert('Ошибка', error.message);

    Alert.alert(
      'Эфир запланирован!',
      `Начало: ${start.toLocaleTimeString()}\nКонец: ${end.toLocaleTimeString()}`
    );
    setPendingUrl(null);
    checkLive();
  }

  if (loading) {
    return (
      <View style={s.splashLoading}>
        <ActivityIndicator size="large" color="#FFD426" />
      </View>
    );
  }

  if (pendingUrl) {
    return (
      <ScrollView style={s.page} contentContainerStyle={{ paddingTop: 70 }}>
        <TouchableOpacity style={s.backBtn} onPress={() => setPendingUrl(null)}>
          <Text style={s.backBtnText}>← Назад</Text>
        </TouchableOpacity>

        <Text style={s.pageTitle}>Расписание эфира</Text>
        <Text style={s.pageSub}>Видео загружено на сервер. Укажи время трансляции.</Text>

        <View style={s.cardBox}>
          <Text style={s.inputLabel}>Через сколько минут начать</Text>
          <TextInput
            style={s.input}
            keyboardType="numeric"
            value={minsStart}
            onChangeText={setMinsStart}
          />
          <Text style={s.inputLabel}>Сколько минут длится эфир</Text>
          <TextInput
            style={s.input}
            keyboardType="numeric"
            value={minsDur}
            onChangeText={setMinsDur}
          />
          <TouchableOpacity style={s.primaryBtn} onPress={confirmSchedule}>
            <Text style={s.primaryBtnText}>Запустить по расписанию</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  if (!video) {
    return (
      <View style={s.page}>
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

          {isOwner ? (
            <TouchableOpacity
              style={[s.primaryBtn, { marginTop: 24, width: '100%' }]}
              onPress={pickVideo}
              disabled={uploading}
            >
              <Text style={s.primaryBtnText}>
                {uploading ? 'Загрузка видео...' : '➕ Загрузить видео'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={s.lockedNote}>
              🔒 Загружать видео может только владелец канала
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Video
        source={{ uri: video }}
        style={{ flex: 1 }}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        shouldPlay
      />
      <TouchableOpacity style={s.videoBackBtn} onPress={onBack}>
        <Text style={s.videoBackText}>← Назад</Text>
      </TouchableOpacity>
    </View>
  );
}

// ================= НАСТРОЙКИ + ГРАФИКИ =================
function SettingsScreen({ user, onBack, onLogout }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [newName, setNewName] = useState('');

  async function load() {
    const { data } = await supabase
      .from('channels')
      .select('*')
      .eq('owner_id', user.id);
    setChannels(data ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function createChannel() {
    if (!newName.trim()) return;
    await supabase.from('channels').insert({
      name: newName.trim(),
      owner_id: user.id,
    });
    setNewName('');
    setModal(false);
    load();
  }

  const maxViews = Math.max(1, ...channels.map((c: any) => c.views ?? 0));

  return (
    <ScrollView style={s.page} contentContainerStyle={{ paddingTop: 65, paddingBottom: 50 }}>
      <TouchableOpacity style={s.backBtn} onPress={onBack}>
        <Text style={s.backBtnText}>← Назад</Text>
      </TouchableOpacity>

      <Text style={s.pageTitle}>Настройки</Text>

      <View style={s.cardBox}>
        <Text style={s.inputLabel}>Мой ID (доступ к загрузке видео)</Text>
        <Text selectable style={s.idText}>
          {user.id}
        </Text>
        <Text style={s.hint}>Нажми и удерживай, чтобы скопировать</Text>
      </View>

      <Text style={[s.pageTitle, { fontSize: 20, marginTop: 26 }]}>
        📊 График каналов
      </Text>

      {channels.length === 0 ? (
        <Text style={s.hint}>Каналов пока нет. Создай первый!</Text>
      ) : (
        <View style={s.chartBox}>
          {channels.map((ch: any) => {
            const h = Math.max(12, ((ch.views ?? 0) / maxViews) * 110);
            return (
              <View key={ch.id} style={s.chartCol}>
                <View style={{ height: 110, justifyContent: 'flex-end' }}>
                  <View style={[s.chartBar, { height: h }]} />
                </View>
                <Text style={s.chartLabel} numberOfLines={1}>
                  {ch.name}
                </Text>
                <Text style={s.chartValue}>{ch.views ?? 0}</Text>
              </View>
            );
          })}
        </View>
      )}

      <TouchableOpacity
        style={[s.primaryBtn, { marginTop: 12 }]}
        onPress={() => setModal(true)}
      >
        <Text style={s.primaryBtnText}>➕ Новый канал</Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.logoutBtn} onPress={onLogout}>
        <Text style={s.logoutBtnText}>Выйти из аккаунта</Text>
      </TouchableOpacity>

      <Modal visible={modal} transparent animationType="fade">
        <View style={s.modalBg}>
          <View style={s.modalBox}>
            <Text style={s.pageTitle}>Новый канал</Text>
            <TextInput
              style={s.input}
              placeholder="Название канала"
              placeholderTextColor="#64748B"
              value={newName}
              onChangeText={setNewName}
            />
            <TouchableOpacity style={s.primaryBtn} onPress={createChannel}>
              <Text style={s.primaryBtnText}>Создать</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.cancelBtn} onPress={() => setModal(false)}>
              <Text style={s.cancelBtnText}>Отмена</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ================= СТИЛИ =================
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0E17' },
  flex: { flex: 1 },
  splashLoading: {
    flex: 1, backgroundColor: '#0B0E17',
    justifyContent: 'center', alignItems: 'center',
  },

  // --- Интро солнце и лучи ---
  sunCircle: {
    position: 'absolute',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFD426',
    shadowColor: '#FFD426',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 22,
    elevation: 12,
  },
  raysContainer: {
    position: 'absolute',
    top: -70,
    right: -70,
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ray: {
    position: 'absolute',
    width: 5,
    height: 90,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 212, 38, 0.18)',
  },
  glowOrb: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 212, 38, 0.22)',
  },

  // --- Авторизация ---
  authScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingTop: 70,
    paddingBottom: 40,
  },
  brandBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 212, 38, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 212, 38, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 16,
  },
  brandBadgeText: {
    color: '#FFD426',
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
    backgroundColor: '#141B2D',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#232F4B',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#0E1424',
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#FFD426',
  },
  tabText: {
    color: '#94A3B8',
    fontWeight: '700',
    fontSize: 14,
  },
  tabTextActive: {
    color: '#0B0E17',
  },
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    backgroundColor: '#0E1424',
    borderWidth: 1,
    borderColor: '#263354',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 14,
  },
  primaryBtn: {
    backgroundColor: '#FFD426',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#0B0E17',
    fontWeight: '800',
    fontSize: 15,
  },

  // --- Общие страницы ---
  page: {
    flex: 1,
    backgroundColor: '#0B0E17',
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
    backgroundColor: '#141B2D',
    borderWidth: 1,
    borderColor: '#232F4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFD426',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0B0E17',
    lineHeight: 28,
  },

  // --- Карточка канала ---
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#141B2D',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#232F4B',
  },
  channelAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 212, 38, 0.14)',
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

  // --- Не в эфире ---
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#141B2D',
    borderWidth: 1,
    borderColor: '#232F4B',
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 60,
  },
  offAirCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#141B2D',
    borderWidth: 1,
    borderColor: '#232F4B',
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
    marginTop: 18,
    textAlign: 'center',
  },
  videoBackBtn: {
    position: 'absolute',
    top: 42,
    left: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  videoBackText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // --- Настройки ---
  cardBox: {
    backgroundColor: '#141B2D',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#232F4B',
    marginTop: 14,
  },
  idText: {
    color: '#FFD426',
    fontSize: 12,
    marginTop: 6,
  },
  hint: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 6,
  },
  chartBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: '#141B2D',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#232F4B',
    padding: 16,
    marginTop: 12,
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  chartBar: {
    width: 24,
    borderRadius: 8,
    backgroundColor: '#FFD426',
  },
  chartLabel: {
    color: '#CBD5E1',
    fontSize: 11,
    marginTop: 8,
  },
  chartValue: {
    color: '#64748B',
    fontSize: 11,
  },
  logoutBtn: {
    marginTop: 28,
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
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: '#141B2D',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#232F4B',
  },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#94A3B8',
    fontWeight: '600',
  },
});
