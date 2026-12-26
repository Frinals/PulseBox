// OwnerPanel.tsx
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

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

export function extractVideoPath(item: any): string | null {
  if (item?.video_path) return item.video_path;
  const url = String(item?.video_url ?? '');
  const marker = '/object/public/videos/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

// Надёжный таймаут, чтобы интерфейс никогда не зависал
function withTimeout<T>(promise: PromiseLike<T>, ms = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

// Фоновая чистка завершённых эфиров (никогда не блокирует UI)
export async function purgeExpiredBroadcasts(channelId?: string): Promise<number> {
  try {
    const nowIso = new Date().toISOString();

    let query = supabase
      .from('schedules')
      .select('id, video_url, video_path, end_time')
      .lt('end_time', nowIso);

    if (channelId) {
      query = query.eq('channel_id', channelId);
    }

    const res: any = await withTimeout(query as any, 3000);
    if (res?.error || !res?.data || res.data.length === 0) return 0;

    const paths: string[] = [];
    res.data.forEach((item: any) => {
      const p = extractVideoPath(item);
      if (p) paths.push(p);
    });

    if (paths.length > 0) {
      try {
        await withTimeout(
          supabase.storage.from('videos').remove(paths) as any,
          3000
        );
      } catch {}
    }

    const ids = res.data.map((x: any) => x.id);
    const delRes: any = await withTimeout(
      supabase.from('schedules').delete().in('id', ids) as any,
      3000
    );

    if (delRes?.error) return 0;
    return ids.length;
  } catch {
    return 0;
  }
}

function notify(title: string, msg: string) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, msg);
  }
}

// ============================================================
// 1. СОЗДАНИЕ КАНАЛА (ТОЛЬКО ВЛАДЕЛЕЦ)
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
    if (!name.trim()) {
      setMsg('Введите название канала');
      return;
    }

    setBusy(true);
    setMsg('');

    try {
      const res: any = await withTimeout(
        supabase.from('channels').insert({
          name: name.trim(),
          owner_id: user.id,
          subscribers: 0,
          views: 0,
          live_viewers: 0,
        }) as any,
        4000
      );

      if (res?.error) throw res.error;

      setName('');
      setMsg('Канал создан');
      notify('Готово', 'Канал успешно создан');
      onCreated();
    } catch (e: any) {
      setMsg('Не удалось создать канал. Проверьте связь.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={p.card}>
      <Text style={p.cardTitle}>Новый канал</Text>
      <Text style={p.cardSubtitle}>
        Создайте канал, чтобы запускать в нём эфиры и рекламу
      </Text>

      <TextInput
        style={p.input}
        placeholder="Название канала"
        placeholderTextColor="#64748B"
        value={name}
        onChangeText={setName}
        editable={!busy}
      />

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      <TouchableOpacity
        style={[p.btn, busy && { opacity: 0.6 }]}
        onPress={create}
        disabled={busy}
        activeOpacity={0.85}
      >
        <Text style={p.btnText}>
          {busy ? 'Создаём...' : 'Создать канал'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ============================================================
// 2. ЗАГРУЗКА ВИДЕО И ЗАПУСК ЭФИРА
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

      const upRes: any = await withTimeout(
        supabase.storage.from('videos').upload(fileName, arrayBuffer, {
          contentType: 'video/mp4',
          upsert: true,
        }) as any,
        20000
      );

      if (upRes?.error) throw upRes.error;

      const { data } = supabase.storage.from('videos').getPublicUrl(fileName);

      setPendingUrl(data.publicUrl);
      setPendingPath(fileName);
      setMsg('Видео готово. Укажите время эфира.');
    } catch (e: any) {
      setMsg('Ошибка загрузки видео');
    } finally {
      setUploading(false);
    }
  }

  async function scheduleBroadcast() {
    if (!pendingUrl || !pendingPath) return;

    const start = new Date(
      Date.now() + Math.max(0, Number(minsStart) || 0) * 60000
    );
    const end = new Date(
      start.getTime() + Math.max(1, Number(minsDur) || 1) * 60000
    );

    try {
      const res: any = await withTimeout(
        supabase.from('schedules').insert({
          channel_id: channelId,
          video_url: pendingUrl,
          video_path: pendingPath,
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          created_by: user.id,
        }) as any,
        4000
      );

      if (res?.error) throw res.error;

      setMsg(
        `Эфир запланирован: с ${start.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })} до ${end.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      );

      setPendingUrl(null);
      setPendingPath(null);
      onScheduled();
    } catch {
      setMsg('Не удалось запустить эфир');
    }
  }

  return (
    <View style={p.card}>
      <Text style={p.cardTitle}>Запуск эфира</Text>

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      {!pendingUrl ? (
        <TouchableOpacity
          style={[p.btn, uploading && { opacity: 0.6 }]}
          onPress={pickVideo}
          disabled={uploading}
          activeOpacity={0.85}
        >
          <Text style={p.btnText}>
            {uploading ? 'Загрузка видео...' : 'Выбрать видео'}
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

          <Text style={p.label}>Сколько минут идёт эфир:</Text>
          <TextInput
            style={p.input}
            keyboardType="numeric"
            value={minsDur}
            onChangeText={setMinsDur}
          />

          <TouchableOpacity style={p.btn} onPress={scheduleBroadcast}>
            <Text style={p.btnText}>Запустить в эфир</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

// ============================================================
// 3. НАСТРОЙКИ РЕКЛАМЫ (ТОЛЬКО ВЛАДЕЛЕЦ)
// ============================================================
export function OwnerAdSettings({ user }: { user: any }) {
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoPath, setVideoPath] = useState<string | null>(null);
  const [intervalText, setIntervalText] = useState('300');
  const [enabled, setEnabled] = useState(true);
  const [msg, setMsg] = useState('');

  const owner = isOwner(user);

  useEffect(() => {
    if (!owner) {
      setLoading(false);
      return;
    }

    let alive = true;

    (async () => {
      try {
        const res: any = await withTimeout(
          supabase
            .from('ad_settings')
            .select('*')
            .eq('owner_id', user.id)
            .maybeSingle() as any,
          2500
        );

        if (alive && res?.data) {
          setVideoUrl(res.data.video_url ?? null);
          setVideoPath(res.data.video_path ?? null);
          setIntervalText(String(res.data.interval_seconds ?? 300));
          setEnabled(Boolean(res.data.enabled));
        }
      } catch {
        // Если таблицы/сети нет — просто показываем пустую форму
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [owner, user?.id]);

  if (!owner) return null;

  async function pickAdVideo() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 0.6,
    });

    if (res.canceled) return;

    const file = res.assets[0];
    const fileName = `ads/${Date.now()}.mp4`;

    setUploading(true);
    setMsg('Загрузка ролика...');

    try {
      const response = await fetch(file.uri);
      const arrayBuffer = await response.arrayBuffer();

      const upRes: any = await withTimeout(
        supabase.storage.from('videos').upload(fileName, arrayBuffer, {
          contentType: 'video/mp4',
          upsert: true,
        }) as any,
        20000
      );

      if (upRes?.error) throw upRes.error;

      const { data } = supabase.storage.from('videos').getPublicUrl(fileName);

      setVideoUrl(data.publicUrl);
      setVideoPath(fileName);
      setMsg('Ролик загружен. Нажмите «Сохранить».');
    } catch {
      setMsg('Не удалось загрузить ролик');
    } finally {
      setUploading(false);
    }
  }

  async function saveSettings() {
    if (!videoUrl) {
      setMsg('Сначала выберите видео');
      return;
    }

    const seconds = Number(intervalText);
    if (!Number.isFinite(seconds) || seconds < 5) {
      setMsg('Интервал должен быть от 5 секунд');
      return;
    }

    setSaving(true);
    setMsg('');

    try {
      await withTimeout(
        supabase.from('ad_settings').delete().eq('owner_id', user.id) as any,
        3000
      );

      const insRes: any = await withTimeout(
        supabase.from('ad_settings').insert({
          owner_id: user.id,
          video_url: videoUrl,
          video_path: videoPath,
          interval_seconds: Math.round(seconds),
          enabled,
        }) as any,
        3000
      );

      if (insRes?.error) throw insRes.error;

      setMsg(
        enabled
          ? `Сохранено. Реклама каждые ${Math.round(seconds)} сек.`
          : 'Сохранено. Реклама выключена.'
      );
    } catch {
      setMsg('Не удалось сохранить настройки');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={p.card}>
        <Text style={p.cardTitle}>Реклама в эфирах</Text>
        <ActivityIndicator color="#FBBF24" style={{ marginTop: 10 }} />
      </View>
    );
  }

  return (
    <View style={p.card}>
      <Text style={p.cardTitle}>Реклама в эфирах</Text>
      <Text style={p.cardSubtitle}>
        Ролик прерывает трансляцию и возвращает её на тот же момент
      </Text>

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      <Text style={p.hint}>
        {videoUrl ? 'Видео рекламы выбрано' : 'Видео рекламы не выбрано'}
      </Text>

      <TouchableOpacity
        style={[p.btn, uploading && { opacity: 0.6 }]}
        onPress={pickAdVideo}
        disabled={uploading}
      >
        <Text style={p.btnText}>
          {uploading
            ? 'Загрузка...'
            : videoUrl
            ? 'Заменить видео рекламы'
            : 'Выбрать видео рекламы'}
        </Text>
      </TouchableOpacity>

      <Text style={p.label}>Интервал показа рекламы (секунды):</Text>
      <TextInput
        style={p.input}
        keyboardType="numeric"
        value={intervalText}
        onChangeText={setIntervalText}
        placeholder="Например: 60"
        placeholderTextColor="#64748B"
      />

      <TouchableOpacity
        style={[
          p.toggleBtn,
          enabled ? p.toggleOn : p.toggleOff,
        ]}
        onPress={() => setEnabled((v) => !v)}
      >
        <Text style={[p.toggleText, !enabled && { color: '#CBD5E1' }]}>
          {enabled ? 'Реклама включена' : 'Реклама выключена'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[p.btn, saving && { opacity: 0.6 }]}
        onPress={saveSettings}
        disabled={saving}
      >
        <Text style={p.btnText}>
          {saving ? 'Сохраняем...' : 'Сохранить настройки'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ============================================================
// 4. СТАТИСТИКА И РАСПИСАНИЕ (ТОЛЬКО ВЛАДЕЛЕЦ)
// ============================================================
export function OwnerAnalyticsAndSchedule({ user }: { user: any }) {
  const [channels, setChannels] = useState<any[]>([]);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const owner = isOwner(user);

  useEffect(() => {
    if (!owner) {
      setLoading(false);
      return;
    }

    let alive = true;

    // Фоновая чистка не должна блокировать экран
    purgeExpiredBroadcasts().catch(() => {});

    (async () => {
      try {
        const now = new Date().toISOString();

        const [chRes, scRes]: any = await withTimeout(
          Promise.all([
            supabase.from('channels').select('*').eq('owner_id', user.id) as any,
            supabase
              .from('schedules')
              .select('*')
              .gte('end_time', now)
              .order('start_time', { ascending: true }) as any,
          ]),
          3000
        );

        if (!alive) return;
        if (chRes?.data) setChannels(chRes.data);
        if (scRes?.data) setUpcoming(scRes.data);
      } catch {
        // Оставляем пустые списки, без зависания
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [owner, user?.id]);

  if (!owner) return null;

  const maxViews = Math.max(1, ...channels.map((c) => c.views ?? 0));
  const totalSubs = channels.reduce((sum, c) => sum + (c.subscribers ?? 0), 0);
  const totalLive = channels.reduce((sum, c) => sum + (c.live_viewers ?? 0), 0);

  const weekDays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const byDay: Record<string, any[]> = {};

  upcoming.forEach((item) => {
    const d = new Date(item.start_time);
    if (d.getTime() - Date.now() <= 7 * 24 * 60 * 60 * 1000) {
      const key = `${weekDays[d.getDay()]}, ${d.toLocaleDateString()}`;
      if (!byDay[key]) byDay[key] = [];
      byDay[key].push(item);
    }
  });

  return (
    <View style={{ gap: 14 }}>
      <View style={p.card}>
        <Text style={p.cardTitle}>Статистика</Text>

        {loading ? (
          <ActivityIndicator color="#FBBF24" style={{ marginVertical: 12 }} />
        ) : (
          <>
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
                <Text style={p.statLabel}>В эфире</Text>
              </View>
            </View>

            {channels.length > 0 && (
              <>
                <Text style={[p.label, { marginTop: 16 }]}>
                  Просмотры каналов
                </Text>
                <View style={p.chart}>
                  {channels.map((c) => {
                    const h = Math.max(14, ((c.views ?? 0) / maxViews) * 100);
                    return (
                      <View key={c.id} style={p.chartCol}>
                        <View style={{ height: 105, justifyContent: 'flex-end' }}>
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
              </>
            )}
          </>
        )}
      </View>

      <View style={p.card}>
        <Text style={p.cardTitle}>Расписание на неделю</Text>

        {loading ? (
          <ActivityIndicator color="#FBBF24" style={{ marginVertical: 12 }} />
        ) : Object.keys(byDay).length === 0 ? (
          <Text style={p.hint}>Ближайших эфиров нет</Text>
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
                    {extractVideoPath(it)?.split('/').pop() ?? 'Видео'}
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
    backgroundColor: '#111827',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1F2937',
    marginBottom: 14,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  cardSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  label: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#0B0F19',
    borderWidth: 1,
    borderColor: '#273449',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 10,
  },
  btn: {
    backgroundColor: '#FBBF24',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  btnText: {
    color: '#090C14',
    fontWeight: '900',
    fontSize: 15,
  },
  toggleBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 6,
    borderWidth: 1,
  },
  toggleOn: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderColor: 'rgba(34, 197, 94, 0.5)',
  },
  toggleOff: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  toggleText: {
    color: '#86EFAC',
    fontWeight: '800',
    fontSize: 14,
  },
  msg: {
    color: '#FCD34D',
    fontSize: 13,
    marginBottom: 10,
    fontWeight: '600',
  },
  hint: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#0B0F19',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  statNum: {
    color: '#FBBF24',
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: '#0B0F19',
    borderRadius: 16,
    padding: 14,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  bar: {
    width: 22,
    borderRadius: 7,
    backgroundColor: '#FBBF24',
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
    backgroundColor: '#0B0F19',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  dayTitle: {
    color: '#FCD34D',
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 6,
  },
  scheduleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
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
