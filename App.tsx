import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, Button, FlatList, TouchableOpacity,
  ScrollView, StyleSheet, Alert, ActivityIndicator, Modal,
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setLoading(false);
    });
  }, []);

  async function register() {
    if (!email.trim() || password.length < 6) {
      return Alert.alert('Ошибка', 'Введи email и пароль минимум 6 символов');
    }
    setAuthBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    setAuthBusy(false);
    if (error) return Alert.alert('Ошибка регистрации', error.message);
    if (data.user) {
      await supabase.from('profiles').upsert({
        user_id: data.user.id,
        display_name: email.split('@')[0],
      });
      setUser(data.user);
    }
  }

  async function login() {
    if (!email.trim() || !password) return Alert.alert('Ошибка', 'Заполни все поля');
    setAuthBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setAuthBusy(false);
    if (error) return Alert.alert('Ошибка входа', error.message);
    setUser(data.user);
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setScreen('channels');
  }

  if (loading) {
    return <View style={s.center}><ActivityIndicator size="large" /></View>;
  }

  if (!user) {
    return (
      <View style={s.center}>
        <Text style={s.logo}>🎬 PulseBox</Text>
        <Text style={s.subtitle}>Твой личный видео-эфир</Text>
        <TextInput
          style={s.input}
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={s.input}
          placeholder="Пароль (минимум 6 символов)"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <View style={{ width: '100%', gap: 10 }}>
          <Button title={authBusy ? 'Подожди...' : 'Войти'} onPress={login} disabled={authBusy} />
          <Button title="Зарегистрироваться" onPress={register} disabled={authBusy} />
        </View>
      </View>
    );
  }

  if (screen === 'channel' && channelId) {
    return (
      <ChannelScreen
        channelId={channelId}
        user={user}
        onBack={() => { setChannelId(null); setScreen('channels'); }}
      />
    );
  }

  if (screen === 'settings') {
    return <SettingsScreen user={user} onBack={() => setScreen('channels')} onLogout={logout} />;
  }

  return (
    <ChannelsScreen
      onOpen={(id) => { setChannelId(id); setScreen('channel'); }}
      onSettings={() => setScreen('settings')}
    />
  );
}

// ================= СПИСОК КАНАЛОВ =================
function ChannelsScreen({ onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase.from('channels').select('*').order('created_at', { ascending: false });
    setChannels(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function createChannel() {
    if (!name.trim()) return;
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusy(false); return; }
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
      <View style={s.rowBetween}>
        <Text style={s.title}>📺 Каналы</Text>
        <Button title="⚙️" onPress={onSettings} />
      </View>

      <View style={s.rowBetween}>
        <TextInput
          style={[s.input, { flex: 1, marginBottom: 0 }]}
          placeholder="Название канала"
          value={name}
          onChangeText={setName}
        />
        <Button title="Создать" onPress={createChannel} disabled={busy} />
      </View>

      <FlatList
        data={channels}
        keyExtractor={(c) => c.id}
        style={{ marginTop: 15 }}
        renderItem={({ item }) => (
          <TouchableOpacity style={s.card} onPress={() => onOpen(item.id)}>
            <Text style={s.cardTitle}>📺 {item.name}</Text>
            <Text style={s.hint}>Нажми, чтобы открыть эфир</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={s.hint}>Каналов пока нет. Создай первый!</Text>}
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
    const { data } = await supabase.from('channels').select('*').eq('id', channelId).single();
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

    // Автоудаление завершённых эфиров (если ты владелец)
    const { data: expired } = await supabase
      .from('schedules')
      .select('id, video_url')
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

      const { data: urlData } = supabase.storage.from('videos').getPublicUrl(fileName);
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
    return <View style={s.center}><ActivityIndicator size="large" /></View>;
  }

  if (pendingUrl) {
    return (
      <ScrollView style={s.page}>
        <Button title="← Назад" onPress={() => setPendingUrl(null)} />
        <Text style={s.title}>Расписание эфира</Text>
        <Text style={s.label}>Через сколько минут начать:</Text>
        <TextInput style={s.input} keyboardType="numeric" value={minsStart} onChangeText={setMinsStart} />
        <Text style={s.label}>Сколько минут идёт эфир:</Text>
        <TextInput style={s.input} keyboardType="numeric" value={minsDur} onChangeText={setMinsDur} />
        <Button title="Запустить по расписанию" onPress={confirmSchedule} />
      </ScrollView>
    );
  }

  if (!video) {
    return (
      <View style={s.center}>
        <Button title="← Назад" onPress={onBack} />
        <Text style={{ fontSize: 70, marginTop: 20 }}>📺</Text>
        <Text style={s.title}>Не в эфире</Text>
        <Text style={s.hint}>Сейчас ничего не транслируется</Text>

        {isOwner ? (
          <View style={{ marginTop: 20 }}>
            <Button
              title={uploading ? 'Загрузка...' : '➕ Загрузить видео'}
              onPress={pickVideo}
              disabled={uploading}
            />
          </View>
        ) : (
          <Text style={[s.hint, { marginTop: 15 }]}>
            Загружать видео может только владелец канала
          </Text>
        )}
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
      <View style={{ position: 'absolute', top: 40, left: 12 }}>
        <Button title="← Назад" onPress={onBack} />
      </View>
    </View>
  );
}

// ================= НАСТРОЙКИ + ГРАФИКИ + РАСПИСАНИЕ =================
function SettingsScreen({ user, onBack, onLogout }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [stats, setStats] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [modal, setModal] = useState(false);
  const [newName, setNewName] = useState('');

  async function load() {
    const { data: myChannels } = await supabase
      .from('channels')
      .select('*')
      .eq('owner_id', user.id);
    setChannels(myChannels ?? []);
    setStats(myChannels ?? []);
    if (myChannels && myChannels.length && !selected) setSelected(myChannels[0]);
  }

  useEffect(() => { load(); }, []);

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

  const maxViews = Math.max(1, ...stats.map((c: any) => c.views ?? 0));

  return (
    <ScrollView style={s.page}>
      <Button title="← Назад" onPress={onBack} />
      <Text style={s.title}>⚙️ Настройки</Text>

      <View style={s.box}>
        <Text style={s.label}>Мой ID (только по нему добавляются видео):</Text>
        <Text selectable style={s.idText}>{user.id}</Text>
        <Text style={s.hint}>Нажми и удерживай, чтобы скопировать</Text>
      </View>

      <Text style={[s.title, { fontSize: 20, marginTop: 25 }]}>📊 Мои каналы — график</Text>

      {channels.length === 0 && (
        <Text style={s.hint}>У тебя пока нет каналов. Создай первый ниже.</Text>
      )}

      <View style={s.chart}>
        {stats.map((ch: any) => {
          const h = Math.max(8, ((ch.views ?? 0) / maxViews) * 120);
          return (
            <View key={ch.id} style={{ alignItems: 'center', flex: 1 }}>
              <View style={{ height: 120, justifyContent: 'flex-end' }}>
                <View style={{ width: 26, height: h, backgroundColor: '#4f8cff', borderRadius: 6 }} />
              </View>
              <Text style={{ fontSize: 10, marginTop: 5 }} numberOfLines={1}>
                {ch.name}
              </Text>
              <Text style={{ fontSize: 10, color: '#666' }}>{ch.views ?? 0}</Text>
            </View>
          );
        })}
      </View>

      <Button title="➕ Новый канал" onPress={() => setModal(true)} />

      <Text style={[s.title, { fontSize: 20, marginTop: 25 }]}>🗓 Расписание на неделю</Text>
      {channels.map((ch: any) => (
        <View key={ch.id} style={s.box}>
          <Text style={{ fontWeight: 'bold' }}>{ch.name}</Text>
          <Text style={s.hint}>Просмотров: {ch.views ?? 0}</Text>
        </View>
      ))}

      <View style={{ height: 40 }} />
      <Button title="Выйти из аккаунта" color="red" onPress={onLogout} />

      <Modal visible={modal} transparent animationType="slide">
        <View style={s.modalBg}>
          <View style={s.modalBox}>
            <Text style={s.title}>Новый канал</Text>
            <TextInput
              style={s.input}
              placeholder="Название"
              value={newName}
              onChangeText={setNewName}
            />
            <Button title="Создать" onPress={createChannel} />
            <View style={{ height: 8 }} />
            <Button title="Отмена" color="gray" onPress={() => setModal(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ================= СТИЛИ =================
const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  page: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  logo: { fontSize: 34, fontWeight: 'bold', marginBottom: 5 },
  subtitle: { color: '#666', marginBottom: 25 },
  title: { fontSize: 26, fontWeight: 'bold', marginBottom: 15 },
  input: {
    borderWidth: 1, borderColor: '#ccc', padding: 12, marginBottom: 10,
    borderRadius: 8, width: '100%', fontSize: 16, backgroundColor: '#fff',
  },
  label: { fontWeight: 'bold', marginTop: 10, marginBottom: 5 },
  card: { padding: 18, borderBottomWidth: 1, borderColor: '#eee' },
  cardTitle: { fontSize: 18, fontWeight: '600' },
  hint: { color: '#777', fontSize: 13, marginTop: 4 },
  rowBetween: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 12, gap: 10,
  },
  box: {
    backgroundColor: '#f4f6fa', padding: 14, borderRadius: 10, marginTop: 12,
  },
  idText: { fontSize: 12, color: '#222' },
  chart: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around',
    height: 170, backgroundColor: '#f4f6fa', borderRadius: 10, padding: 10, marginVertical: 10,
  },
  modalBg: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  modalBox: { backgroundColor: '#fff', padding: 20, borderRadius: 12, width: '100%' },
});
