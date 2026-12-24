import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, Button, FlatList, TouchableOpacity,
  ScrollView, StyleSheet, Alert,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

type Screen = 'login' | 'channels' | 'channel' | 'settings';

export default function App() {
  const [screen, setScreen] = useState<Screen>('login');
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // При старте — проверяем, вошёл ли уже
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        setScreen('channels');
      }
    });
  }, []);

  // ---------- РЕГИСТРАЦИЯ / ВХОД ----------
  async function register() {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return Alert.alert('Ошибка', error.message);
    if (data.user) {
      await supabase.from('profiles').insert({
        user_id: data.user.id,
        display_name: email.split('@')[0],
      });
      setUser(data.user);
      setScreen('channels');
    }
  }

  async function login() {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return Alert.alert('Ошибка', error.message);
    setUser(data.user);
    setScreen('channels');
  }

  if (!user) {
    return (
      <View style={s.center}>
        <Text style={s.title}>🎬 Мой Эфир</Text>
        <TextInput style={s.input} placeholder="Email" value={email} onChangeText={setEmail} />
        <TextInput style={s.input} placeholder="Пароль" secureTextEntry value={password} onChangeText={setPassword} />
        <Button title="Войти" onPress={login} />
        <View style={{ height: 10 }} />
        <Button title="Зарегистрироваться" onPress={register} />
      </View>
    );
  }

  // ---------- СПИСОК КАНАЛОВ ----------
  if (screen === 'channels') return <ChannelsScreen onOpen={(id) => { setScreen('channel'); setCurrentChannel(id); }} onSettings={() => setScreen('settings')} />;

  // ---------- КАНАЛ ----------
  if (screen === 'channel') return <ChannelScreen channelId={currentChannel!} onBack={() => setScreen('channels')} user={user} />;

  // ---------- НАСТРОЙКИ ----------
  if (screen === 'settings') return <SettingsScreen user={user} onBack={() => setScreen('channels')} />;

  return null;
}

// разделяемое состояние текущего канала
let currentChannel: string | null = null;
let setCurrentChannel: (id: string) => void = () => {};

// ================= СПИСОК КАНАЛОВ =================
function ChannelsScreen({ onOpen, onSettings }: any) {
  const [channels, setChannels] = useState<any[]>([]);
  const [name, setName] = useState('');

  async function load() {
    const { data } = await supabase.from('channels').select('*').order('created_at');
    setChannels(data ?? []);
  }
  useEffect(() => { load(); }, []);

  async function createChannel() {
    if (!name.trim()) return;
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from('channels').insert({ name, owner_id: user!.id });
    setName('');
    load();
  }

  return (
    <View style={{ flex: 1, padding: 20, paddingTop: 60 }}>
      <View style={s.row}>
        <Text style={s.title}>Каналы</Text>
        <Button title="⚙️" onPress={onSettings} />
      </View>

      <View style={s.row}>
        <TextInput style={[s.input, { flex: 1 }]} placeholder="Новый канал" value={name} onChangeText={setName} />
        <Button title="+" onPress={createChannel} />
      </View>

      <FlatList
        data={channels}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={s.card} onPress={() => onOpen(item.id)}>
            <Text style={{ fontSize: 18 }}>📺 {item.name}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

// ================= ПРОСМОТР КАНАЛА =================
function ChannelScreen({ channelId, onBack, user }: any) {
  const [video, setVideo] = useState<string | null>(null);
  const [channel, setChannel] = useState<any>(null);

  useEffect(() => {
    supabase.from('channels').select('*').eq('id', channelId).single()
      .then(({ data }) => setChannel(data));

    async function check() {
      const now = new Date().toISOString();
      const { data } = await supabase.from('schedules')
        .select('*')
        .eq('channel_id', channelId)
        .lte('start_time', now)
        .gte('end_time', now)
        .maybeSingle();
      setVideo(data?.video_url ?? null);
    }
    check();
    const t = setInterval(check, 10000);
    return () => clearInterval(t);
  }, [channelId]);

  const isOwner = channel?.owner_id === user.id;

  if (!video) {
    return (
      <View style={s.center}>
        <Button title="← Назад" onPress={onBack} />
        <Text style={{ fontSize: 60 }}>📺</Text>
        <Text style={s.title}>Не в эфире</Text>
        <Text>Сейчас ничего не идёт</Text>
        {isOwner && (
          <View style={{ marginTop: 20 }}>
            <Button title="➕ Загрузить видео" onPress={() => uploadVideo(channelId)} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: 'black' }}>
      <Video
        source={{ uri: video }}
        style={{ flex: 1 }}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
      />
      <Button title="← Назад" onPress={onBack} />
    </View>
  );
}

// ---------- ЗАГРУЗКА ВИДЕО ----------
async function uploadVideo(channelId: string) {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    quality: 0.7,
  });
  if (result.canceled) return;

  const file = result.assets[0];
  const fileName = `${channelId}/${Date.now()}.mp4`;
  const blob = await (await fetch(file.uri)).blob();

  const { error } = await supabase.storage.from('videos').upload(fileName, blob, {
    contentType: 'video/mp4',
  });
  if (error) return Alert.alert('Ошибка', error.message);

  const { data: urlData } = supabase.storage.from('videos').getPublicUrl(fileName);

  // Спрашиваем время эфира (простыми окнами)
  const mins = prompt('Через сколько минут начать эфир?', '1');
  const duration = prompt('Сколько минут длится эфир?', '5');
  const start = new Date(Date.now() + Number(mins) * 60000);
  const end = new Date(start.getTime() + Number(duration) * 60000);

  await supabase.from('schedules').insert({
    channel_id: channelId,
    video_url: urlData.publicUrl,
    start_time: start.toISOString(),
    end_time: end.toISOString(),
  });

  Alert.alert('Готово!', 'Видео выйдет в эфир в ' + start.toLocaleTimeString());
}

// ================= НАСТРОЙКИ =================
function SettingsScreen({ user, onBack }: any) {
  return (
    <ScrollView style={{ padding: 20, paddingTop: 60 }}>
      <Button title="← Назад" onPress={onBack} />
      <Text style={s.title}>Настройки</Text>

      <Text style={{ marginTop: 20, fontWeight: 'bold' }}>Мой ID:</Text>
      <Text selectable style={{ fontSize: 12, marginTop: 5 }}>{user.id}</Text>
      <Text style={{ marginTop: 10, color: 'gray' }}>
        Отправь этот ID другу — только с ним он получит доступ к твоим каналам.
      </Text>

      <Text style={{ marginTop: 30, fontWeight: 'bold' }}>📊 Статистика</Text>
      <Text style={{ marginTop: 10, color: 'gray' }}>
        График просмотров — добавим в следующей итерации (нужна таблица analytics).
      </Text>
    </ScrollView>
  );
}

// ================= СТИЛИ =================
const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 10 },
  input: { borderWidth: 1, borderColor: '#ccc', padding: 10, marginBottom: 10, borderRadius: 8, width: '100%' },
  card: { padding: 20, borderBottomWidth: 1, borderColor: '#eee' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15, gap: 10 },
});
  
