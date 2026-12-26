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
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

// ==== НАСТРОЙКА ДОСТУПА ВЛАДЕЛЬЦА ====
export const OWNER_EMAIL = 'kovalmaksim1706@yandex.ru';
export const OWNER_ID = '3e5eda1d-67ea-492e-8b45-6ffb1e7dcfb8';

export function isOwner(user: any): boolean {
  if (!user) return false;

  const byId =
    OWNER_ID.trim().length > 0 &&
    String(user.id).toLowerCase() === OWNER_ID.trim().toLowerCase();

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

function formatDbError(error: any): string {
  if (!error) return 'неизвестная ошибка';

  const parts: string[] = [];
  if (error.message) parts.push(error.message);
  if (error.code) parts.push(`код ${error.code}`);
  if (error.details) parts.push(error.details);
  if (error.hint) parts.push(error.hint);

  return parts.join(' • ');
}

function notify(title: string, msg: string) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, msg);
  }
}

const F = {
  heading: 'SpaceGrotesk_600SemiBold',
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semi: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extra: 'Manrope_800ExtraBold',
};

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
    if (!name.trim() || busy) return;

    setBusy(true);
    setMsg('');

    try {
      // Отправляем только name и owner_id — остальные поля подставятся из DEFAULT в БД
      const { data, error } = await supabase
        .from('channels')
        .insert({
          name: name.trim(),
          owner_id: user.id,
        })
        .select()
        .single();

      if (error) {
        console.error('Create channel error:', error);
        throw new Error(formatDbError(error));
      }

      console.log('Channel created:', data);
      setName('');
      onCreated();
    } catch (e: any) {
      const raw = String(e?.message ?? '').toLowerCase();

      if (
        raw.includes('failed to fetch') ||
        raw.includes('network') ||
        raw.includes('abort') ||
        raw.includes('timeout')
      ) {
        setMsg('Нет связи с сервером. Проверьте интернет.');
      } else {
        setMsg('Ошибка БД: ' + (e?.message || 'не удалось создать канал'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={p.card}>
      <View style={p.cardHeader}>
        <View style={p.iconCircle}>
          <Ionicons name="add-circle-outline" size={20} color="#FFD426" />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={p.cardTitle}>Новый канал</Text>
          <Text style={p.cardSubtitle}>
            Создайте канал для запуска эфиров
          </Text>
        </View>
      </View>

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
        style={[p.btnWrap, busy && { opacity: 0.6 }]}
        onPress={create}
        disabled={busy}
        activeOpacity={0.88}
      >
        <LinearGradient
          colors={['#FFD426', '#FB923C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={p.btn}
        >
          <Text style={p.btnText}>
            {busy ? 'Создаём...' : 'Создать канал'}
          </Text>
        </LinearGradient>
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
  const [saving, setSaving] = useState(false);

  if (!isOwner(user)) return null;

  async function pickVideo() {
    if (uploading) return;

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

      if (error) throw new Error(formatDbError(error));

      const { data } = supabase.storage.from('videos').getPublicUrl(fileName);

      setPendingUrl(data.publicUrl);
      setPendingPath(fileName);
      setMsg('Видео загружено. Укажите время эфира.');
    } catch (e: any) {
      setMsg('Ошибка загрузки: ' + (e?.message ?? 'не удалось'));
    } finally {
      setUploading(false);
    }
  }

  async function scheduleBroadcast() {
    if (!pendingUrl || !pendingPath || saving) return;
    setSaving(true);

    const start = new Date(
      Date.now() + Math.max(0, Number(minsStart) || 0) * 60000
    );
    const end = new Date(
      start.getTime() + Math.max(1, Number(minsDur) || 1) * 60000
    );

    try {
      const { error } = await supabase.from('schedules').insert({
        channel_id: channelId,
        video_url: pendingUrl,
        video_path: pendingPath,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        created_by: user.id,
      });

      if (error) {
        console.error('Schedule insert error:', error);
        throw new Error(formatDbError(error));
      }

      notify(
        'Эфир запущен',
        `С ${start.toLocaleTimeString()} до ${end.toLocaleTimeString()}`
      );

      setPendingUrl(null);
      setPendingPath(null);
      setMsg('');
      onScheduled();
    } catch (e: any) {
      setMsg('Ошибка запуска: ' + (e?.message ?? 'не удалось'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={p.card}>
      <View style={p.cardHeader}>
        <View style={p.iconCircle}>
          <Ionicons name="radio-outline" size={20} color="#FFD426" />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={p.cardTitle}>Запуск эфира</Text>
          <Text style={p.cardSubtitle}>
            Видео удалится навсегда после окончания
          </Text>
        </View>
      </View>

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      {!pendingUrl ? (
        <TouchableOpacity
          style={[p.btnWrap, uploading && { opacity: 0.6 }]}
          onPress={pickVideo}
          disabled={uploading}
          activeOpacity={0.88}
        >
          <LinearGradient
            colors={['#FFD426', '#FB923C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={p.btn}
          >
            <Ionicons
              name="cloud-upload-outline"
              size={18}
              color="#090C14"
              style={{ marginRight: 8 }}
            />
            <Text style={p.btnText}>
              {uploading ? 'Загрузка видео...' : 'Выбрать видео'}
            </Text>
          </LinearGradient>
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

          <TouchableOpacity
            style={[p.btnWrap, saving && { opacity: 0.6 }]}
            onPress={scheduleBroadcast}
            disabled={saving}
            activeOpacity={0.88}
          >
            <LinearGradient
              colors={['#FFD426', '#FB923C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={p.btn}
            >
              <Text style={p.btnText}>
                {saving ? 'Запускаем...' : 'Запустить в эфир'}
              </Text>
            </LinearGradient>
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

    supabase
      .from('ad_settings')
      .select('video_url, video_path, interval_seconds, enabled')
      .eq('owner_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        if (data) {
          setVideoUrl(data.video_url ?? null);
          setVideoPath(data.video_path ?? null);
          setIntervalText(String(data.interval_seconds ?? 300));
          setEnabled(Boolean(data.enabled));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [owner, user?.id]);

  if (!owner) return null;

  async function pickAdVideo() {
    if (uploading) return;

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 0.6,
    });

    if (res.canceled) return;

    const file = res.assets[0];
    const fileName = `ads/${Date.now()}.mp4`;

    setUploading(true);
    setMsg('Загрузка рекламы...');

    try {
      const response = await fetch(file.uri);
      const arrayBuffer = await response.arrayBuffer();

      const { error } = await supabase.storage
        .from('videos')
        .upload(fileName, arrayBuffer, {
          contentType: 'video/mp4',
          upsert: true,
        });

      if (error) throw new Error(formatDbError(error));

      const { data } = supabase.storage.from('videos').getPublicUrl(fileName);

      setVideoUrl(data.publicUrl);
      setVideoPath(fileName);
      setMsg('Ролик загружен. Нажмите «Сохранить».');
    } catch (e: any) {
      setMsg('Не удалось загрузить ролик: ' + (e?.message ?? ''));
    } finally {
      setUploading(false);
    }
  }

  async function saveSettings() {
    if (saving) return;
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
      await supabase.from('ad_settings').delete().eq('owner_id', user.id);

      const { error } = await supabase.from('ad_settings').insert({
        owner_id: user.id,
        video_url: videoUrl,
        video_path: videoPath,
        interval_seconds: Math.round(seconds),
        enabled,
      });

      if (error) throw new Error(formatDbError(error));

      setMsg(
        enabled
          ? `Сохранено. Реклама каждые ${Math.round(seconds)} сек.`
          : 'Сохранено. Реклама выключена.'
      );
    } catch (e: any) {
      setMsg('Не удалось сохранить: ' + (e?.message ?? ''));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={p.card}>
        <Text style={p.cardTitle}>Реклама в эфирах</Text>
        <ActivityIndicator color="#FFD426" style={{ marginTop: 10 }} />
      </View>
    );
  }

  return (
    <View style={p.card}>
      <View style={p.cardHeader}>
        <View style={p.iconCircle}>
          <Ionicons name="megaphone-outline" size={20} color="#FFD426" />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={p.cardTitle}>Реклама в эфирах</Text>
          <Text style={p.cardSubtitle}>
            Вставка рекламы без потери места эфира
          </Text>
        </View>
      </View>

      {msg ? <Text style={p.msg}>{msg}</Text> : null}

      <Text style={p.hint}>
        {videoUrl ? 'Видео рекламы выбрано' : 'Видео рекламы не выбрано'}
      </Text>

      <TouchableOpacity
        style={[p.btnWrap, uploading && { opacity: 0.6 }]}
        onPress={pickAdVideo}
        disabled={uploading}
        activeOpacity={0.88}
      >
        <LinearGradient
          colors={['#FFD426', '#FB923C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={p.btn}
        >
          <Text style={p.btnText}>
            {uploading
              ? 'Загрузка...'
              : videoUrl
              ? 'Заменить видео рекламы'
              : 'Выбрать видео рекламы'}
          </Text>
        </LinearGradient>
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
        style={[p.toggleBtn, enabled ? p.toggleOn : p.toggleOff]}
        onPress={() => setEnabled((v) => !v)}
        activeOpacity={0.8}
      >
        <Ionicons
          name={enabled ? 'checkmark-circle' : 'close-circle-outline'}
          size={18}
          color={enabled ? '#4ADE80' : '#94A3B8'}
          style={{ marginRight: 8 }}
        />
        <Text style={[p.toggleText, !enabled && { color: '#CBD5E1' }]}>
          {enabled ? 'Реклама включена' : 'Реклама выключена'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[p.btnWrap, saving && { opacity: 0.6 }]}
        onPress={saveSettings}
        disabled={saving}
        activeOpacity={0.88}
      >
        <LinearGradient
          colors={['#FFD426', '#FB923C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={p.btn}
        >
          <Text style={p.btnText}>
            {saving ? 'Сохраняем...' : 'Сохранить настройки'}
          </Text>
        </LinearGradient>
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

    (async () => {
      try {
        const now = new Date().toISOString();

        const [chRes, scRes]: any = await Promise.all([
          supabase
            .from('channels')
            .select('id,name,views,subscribers,live_viewers')
            .eq('owner_id', user.id),
          supabase
            .from('schedules')
            .select('id,start_time,end_time,video_url,video_path')
            .gte('end_time', now)
            .order('start_time', { ascending: true })
            .limit(30),
        ]);

        if (!alive) return;
        if (chRes?.data) setChannels(chRes.data);
        if (scRes?.data) setUpcoming(scRes.data);
      } catch {
        // не блокируем UI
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
  const totalLive = channels.reduce(
    (sum, c) => sum + (c.live_viewers ?? 0),
    0
  );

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
        <View style={p.cardHeader}>
          <View style={p.iconCircle}>
            <Ionicons name="bar-chart-outline" size={20} color="#FFD426" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={p.cardTitle}>Статистика</Text>
            <Text style={p.cardSubtitle}>Обзор ваших каналов</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#FFD426" style={{ marginVertical: 12 }} />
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
                        <View
                          style={{ height: 105, justifyContent: 'flex-end' }}
                        >
                          <LinearGradient
                            colors={['#FFD426', '#FB923C']}
                            style={[p.bar, { height: h }]}
                          />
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
        <View style={p.cardHeader}>
          <View style={p.iconCircle}>
            <Ionicons name="calendar-outline" size={20} color="#FFD426" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={p.cardTitle}>Расписание</Text>
            <Text style={p.cardSubtitle}>Ближайшие эфиры на неделю</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#FFD426" style={{ marginVertical: 12 }} />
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
    backgroundColor: 'rgba(15, 22, 38, 0.86)',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 212, 38, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#FFFFFF',
    fontFamily: F.heading,
    fontSize: 17,
  },
  cardSubtitle: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 12,
    marginTop: 2,
  },
  label: {
    color: '#94A3B8',
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: 'rgba(5, 7, 13, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#FFFFFF',
    fontFamily: F.medium,
    fontSize: 15,
    marginBottom: 10,
  },
  btnWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 6,
  },
  btn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  btnText: {
    color: '#090C14',
    fontFamily: F.extra,
    fontSize: 14,
  },
  toggleBtn: {
    flexDirection: 'row',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 8,
    borderWidth: 1,
  },
  toggleOn: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.45)',
  },
  toggleOff: {
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  toggleText: {
    color: '#86EFAC',
    fontFamily: F.bold,
    fontSize: 13,
  },
  msg: {
    color: '#FCA5A5',
    fontFamily: F.semi,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  hint: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 13, 0.9)',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  statNum: {
    color: '#FFD426',
    fontFamily: F.extra,
    fontSize: 22,
  },
  statLabel: {
    color: '#94A3B8',
    fontFamily: F.semi,
    fontSize: 11,
    marginTop: 4,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(5, 7, 13, 0.9)',
    borderRadius: 16,
    padding: 14,
    marginTop: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  bar: {
    width: 22,
    borderRadius: 7,
  },
  chartName: {
    color: '#CBD5E1',
    fontFamily: F.medium,
    fontSize: 11,
    marginTop: 6,
  },
  chartVal: {
    color: '#64748B',
    fontFamily: F.bold,
    fontSize: 11,
  },
  dayBlock: {
    marginTop: 10,
    backgroundColor: 'rgba(5, 7, 13, 0.9)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  dayTitle: {
    color: '#FFD426',
    fontFamily: F.bold,
    fontSize: 13,
    marginBottom: 6,
  },
  scheduleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  scheduleTime: {
    color: '#E2E8F0',
    fontFamily: F.semi,
    fontSize: 12,
  },
  scheduleUrl: {
    color: '#94A3B8',
    fontFamily: F.regular,
    fontSize: 11,
    maxWidth: 140,
  },
});
