// OwnerPanel.tsx
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

// ==== НАСТРОЙКА ДОСТУПА ====
export const OWNER_EMAIL = 'kovalmaksim1706@yandex.ru';
export const OWNER_ID = '';

export function isOwner(user: any): boolean {
  if (!user) return false;
  const byId = OWNER_ID.trim().length > 0 && user.id === OWNER_ID.trim();
  const byEmail =
    typeof user.email === 'string' &&
    user.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
  return byId || byEmail;
}

// Достаём путь файла в бакете "videos" из video_path или из публичного URL
export function extractVideoPath(item: any): string | null {
  if (item?.video_path) return item.video_path;
  const url = String(item?.video_url ?? '');
  const marker = '/object/public/videos/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

// ============================================================
// БЕЗСЛЕДНОЕ УДАЛЕНИЕ ЗАВЕРШЁННЫХ ЭФИРОВ (ТОЛЬКО ПОСЛЕ end_time)
// ============================================================
export async function purgeExpiredBroadcasts(channelId?: string): Promise<number> {
  const nowIso = new Date().toISOString();

  let query = supabase
    .from('schedules')
    .select('id, video_url, video_path, end_time')
    .lt('end_time', nowIso); // строго ПОСЛЕ окончания эфира

  if (channelId) {
    query = query.eq('channel_id', channelId);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) return 0;

  const paths: string[] = [];
  data.forEach((item: any) => {
    const p = extractVideoPath(item);
    if (p) paths.push(p);
  });

  // 1. Сначала удаляем сами файлы из Storage
  if (paths.length > 0) {
    try {
      await supabase.storage.from('videos').remove(paths);
    } catch {
      // попробуем всё равно удалить записи, чтобы не зависало
    }
  }

  // 2. Затем удаляем записи из базы — следов не остаётся
  const ids = data.map((x: any) => x.id);
  const { error: delErr } = await supabase
    .from('schedules')
    .delete()
    .in('id', ids);

  if (delErr) return 0;
  return ids.length;
}

function notify(title: string, msg: string) {
  if (Platform.OS === 'web') {
    console.log(`${title}: ${msg}`);
  } else {
    Alert.alert(title, msg);
  }
}

// ============================================================
// 1. ФОРМА СОЗДАНИЯ КАНАЛА (ТОЛЬКО ВЛАДЕЛЕЦ)
// ============================================================
export function OwnerCreateChannel({
  user,
  onCreated,
}: {
  user: any;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  if (!isOwner(user)) return null;

  async function create() {
    if (!isOwner(user)) {
      setMsg('❌ Только владелец может создавать каналы');
      return;
    }
    if (!name.trim()) {
      setMsg('Введи название канала');
      return;
    }

    setBusy(true);
    setMsg('');

    const { error } = await supabase.from('channels').insert({
      name: name.trim(),
      owner_id: user.id,
      subscribers: 0,
      views: 0,
      live_viewers: 0,
    });

    setBusy(false);

    if (error) {
      setMsg('Ошибка: ' + error.message);
      return;
    }

    setName('');
    setMsg('✅ Канал создан!');
    onCreated();
  }

  return (
    <View style={p.card}>
      <Text style={p.cardTitle}>👑 Создать канал (Только владелец)</Text>

      <TextInput
        style={p.input}
        placeholder="Название канала"
        placeholderTextColor="#64748B"
        value={name}
        onChangeText={setName}
      />

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      <TouchableOpacity style={p.btn} onPress={create} disabled={busy}>
        <Text style={p.btnText}>
          {busy ? 'Создаём...' : 'Создать канал'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ============================================================
// 2. ЗАГРУЗКА ВИДЕО И ЗАПУСК ЭФИРА (ТОЛЬКО ВЛАДЕЛЕЦ)
// ============================================================
export function OwnerUploadLive({
  user,
  channelId,
  onScheduled,
}: {
  user: any;
  channelId: string;
  onScheduled: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [minsStart, setMinsStart] = useState('1');
  const [minsDur, setMinsDur] = useState('10');
  const [msg, setMsg] = useState('');

  if (!isOwner(user)) return null;

  async function pickVideo() {
    if (!isOwner(user)) return setMsg('❌ Нет доступа');

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 0.6,
    });

    if (res.canceled) return;

    const file = res.assets[0];
    const fileName = `${channelId}/${Date.now()}.mp4`;

    setUploading(true);
    setMsg('Загрузка видео...');

    try {
      const response = await fetch(file.uri);
      const arrayBuffer = await response.arrayBuffer();

      const { error } = await supabase.storage
        .from('videos')
        .upload(fileName, arrayBuffer, {
          contentType: 'video/mp4',
          upsert: true,
        });

      if (error) throw error;

      const { data } = supabase.storage.from('videos').getPublicUrl(fileName);

      setPendingUrl(data.publicUrl);
      setPendingPath(fileName);
      setMsg('✅ Видео загружено! Укажи время эфира.');
    } catch (e: any) {
      setMsg('Ошибка: ' + (e.message ?? 'не удалось загрузить'));
    } finally {
      setUploading(false);
    }
  }

  async function scheduleBroadcast() {
    if (!isOwner(user) || !pendingUrl || !pendingPath) return;

    const start = new Date(
      Date.now() + Math.max(0, Number(minsStart) || 0) * 60000
    );
    const end = new Date(
      start.getTime() + Math.max(1, Number(minsDur) || 1) * 60000
    );

    const { error } = await supabase.from('schedules').insert({
      channel_id: channelId,
      video_url: pendingUrl,
      video_path: pendingPath,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      created_by: user.id,
    });

    if (error) return setMsg('Ошибка: ' + error.message);

    setMsg(
      `✅ Эфир с ${start.toLocaleTimeString()} до ${end.toLocaleTimeString()}. После окончания видео удалится навсегда.`
    );
    setPendingUrl(null);
    setPendingPath(null);
    onScheduled();
  }

  return (
    <View style={p.card}>
      <Text style={p.cardTitle}>🎥 Запустить эфир (Только владелец)</Text>

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      {!pendingUrl ? (
        <TouchableOpacity
          style={p.btn}
          onPress={pickVideo}
          disabled={uploading}
        >
          <Text style={p.btnText}>
            {uploading ? 'Загрузка...' : '➕ Выбрать видео из галереи'}
          </Text>
        </TouchableOpacity>
      ) : (
        <>
          <Text style={p.label}>Через сколько минут начать эфир:</Text>
          <TextInput
            style={p.input}
            keyboardType="numeric"
            value={minsStart}
            onChangeText={setMinsStart}
          />

          <Text style={p.label}>Сколько минут длится эфир:</Text>
          <TextInput
            style={p.input}
            keyboardType="numeric"
            value={minsDur}
            onChangeText={setMinsDur}
          />

          <Text style={p.hint}>
            Как только время эфира закончится, ролик будет удалён из хранилища
            и базы навсегда.
          </Text>

          <TouchableOpacity style={p.btn} onPress={scheduleBroadcast}>
            <Text style={p.btnText}>🚀 Запустить в эфир</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

// ============================================================
// 3. ГРАФИКИ КАНАЛОВ И РАСПИСАНИЕ (ТОЛЬКО ВЛАДЕЛЕЦ)
// ============================================================
export function OwnerAnalyticsAndSchedule({ user }: { user: any }) {
  const [channels, setChannels] = useState<any[]>([]);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cleanupInfo, setCleanupInfo] = useState('');

  async function load() {
    if (!isOwner(user)) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // Заодно чистим завершённые эфиры
    const removed = await purgeExpiredBroadcasts();
    if (removed > 0) {
      setCleanupInfo(`Удалено завершённых роликов: ${removed}`);
    }

    const { data: ch } = await supabase
      .from('channels')
      .select('*')
      .eq('owner_id', user.id);
    setChannels(ch ?? []);

    const now = new Date().toISOString();
    const { data: sc } = await supabase
      .from('schedules')
      .select('*')
      .gte('end_time', now)
      .order('start_time', { ascending: true });
    setUpcoming(sc ?? []);

    setLoading(false);
  }

  useEffect(() => {
    load();

    // Пока владелец в приложении, каждые 45 секунд тихо подчищаем
    const t = setInterval(() => {
      purgeExpiredBroadcasts().then((count) => {
        if (count > 0) load();
      });
    }, 45000);

    return () => clearInterval(t);
  }, [user?.id]);

  if (!isOwner(user)) {
    return (
      <View style={p.card}>
        <Text style={p.locked}>
          🔒 Графики и расписание доступны только владельцу
        </Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={p.card}>
        <ActivityIndicator color="#FFB703" />
      </View>
    );
  }

  const maxViews = Math.max(1, ...channels.map((c) => c.views ?? 0));
  const totalSubs = channels.reduce((sum, c) => sum + (c.subscribers ?? 0), 0);
  const totalLive = channels.reduce((sum, c) => sum + (c.live_viewers ?? 0), 0);

  const weekDays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const byDay: Record<string, any[]> = {};

  upcoming.forEach((item) => {
    const d = new Date(item.start_time);
    if (d.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000) {
      const key = `${weekDays[d.getDay()]} ${d.toLocaleDateString()}`;
      if (!byDay[key]) byDay[key] = [];
      byDay[key].push(item);
    }
  });

  return (
    <View style={{ gap: 14 }}>
      <View style={p.card}>
        <Text style={p.cardTitle}>📊 Статистика владельца</Text>

        {cleanupInfo ? <Text style={p.msg}>{cleanupInfo}</Text> : null}

        <View style={p.statsRow}>
          <View style={p.statBox}>
            <Text style={p.statNum}>{channels.length}</Text>
            <Text style={p.statLabel}>Каналов</Text>
          </View>

          <View style={p.statBox}>
            <Text style={p.statNum}>{totalSubs}</Text>
            <Text style={p.statLabel}>Подписчиков</Text>
          </View>

          <View style={p.statBox}>
            <Text style={p.statNum}>{totalLive}</Text>
            <Text style={p.statLabel}>Смотрят сейчас</Text>
          </View>
        </View>

        <Text style={[p.label, { marginTop: 16 }]}>
          Просмотры по каналам:
        </Text>

        <View style={p.chart}>
          {channels.map((c) => {
            const h = Math.max(14, ((c.views ?? 0) / maxViews) * 110);
            return (
              <View key={c.id} style={p.chartCol}>
                <View style={{ height: 115, justifyContent: 'flex-end' }}>
                  <View style={[p.bar, { height: h }]} />
                </View>
                <Text style={p.chartName} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={p.chartVal}>{c.views ?? 0}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={p.card}>
        <Text style={p.cardTitle}>🗓 Расписание роликов на неделю</Text>

        {Object.keys(byDay).length === 0 ? (
          <Text style={p.hint}>На ближайшую неделю эфиров не запланировано.</Text>
        ) : (
          Object.entries(byDay).map(([day, items]) => (
            <View key={day} style={p.dayBlock}>
              <Text style={p.dayTitle}>{day}</Text>
              {items.map((it) => (
                <View key={it.id} style={p.scheduleItem}>
                  <Text style={p.scheduleTime}>
                    {new Date(it.start_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {' – '}
                    {new Date(it.end_time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                  <Text style={p.scheduleUrl} numberOfLines={1}>
                    {extractVideoPath(it)?.split('/').pop() ?? 'video.mp4'}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const p = StyleSheet.create({
  card: {
    backgroundColor: '#12192B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#243255',
    marginBottom: 14,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 12,
  },
  label: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 8,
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
    marginBottom: 10,
  },
  btn: {
    backgroundColor: '#FFB703',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  btnText: {
    color: '#090C14',
    fontWeight: '800',
    fontSize: 15,
  },
  msg: {
    color: '#FFD166',
    fontSize: 13,
    marginBottom: 8,
    fontWeight: '600',
  },
  hint: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 18,
  },
  locked: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#0C1222',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#243255',
  },
  statNum: {
    color: '#FFB703',
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: '#0C1222',
    borderRadius: 14,
    padding: 14,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#243255',
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  bar: {
    width: 22,
    borderRadius: 6,
    backgroundColor: '#FB923C',
  },
  chartName: {
    color: '#CBD5E1',
    fontSize: 11,
    marginTop: 6,
  },
  chartVal: {
    color: '#64748B',
    fontSize: 11,
  },
  dayBlock: {
    marginTop: 10,
    backgroundColor: '#0C1222',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#243255',
  },
  dayTitle: {
    color: '#FFD166',
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 6,
  },
  scheduleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  scheduleTime: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  scheduleUrl: {
    color: '#94A3B8',
    fontSize: 11,
    maxWidth: 140,
  },
});
