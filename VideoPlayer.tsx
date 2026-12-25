import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Platform,
} from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Props = {
  uri: string;
  channelId: string;
  title?: string;
  onBack: () => void;
};

// Надёжное хранилище для веба и телефона
const storage = {
  get: async (key: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return window.localStorage.getItem(key);
    }
    return AsyncStorage.getItem(key);
  },
  set: async (key: string, value: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
      return;
    }
    await AsyncStorage.setItem(key, value);
  },
  remove: async (key: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.removeItem(key);
      return;
    }
    await AsyncStorage.removeItem(key);
  },
};

export default function VideoPlayer({ uri, channelId, title, onBack }: Props) {
  const videoRef = useRef<Video>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [savedMs, setSavedMs] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const hideTimer = useRef<any>(null);

  const storageKey = `pulsebox_pos_${channelId}`;

  useEffect(() => {
    let active = true;
    storage.get(storageKey).then((val) => {
      const pos = Number(val ?? '0');
      if (active && pos > 0) {
        setSavedMs(pos);
        setPositionMs(pos);
      }
    });
    return () => {
      active = false;
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [storageKey]);

  function scheduleHide() {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (isPlaying) setControlsVisible(false);
    }, 3500);
  }

  function showControls() {
    setControlsVisible(true);
    scheduleHide();
  }

  async function saveCurrentPosition() {
    const video = videoRef.current;
    if (!video) return;
    try {
      const status = await video.getStatusAsync();
      if (status.isLoaded) {
        const pos = status.positionMillis ?? positionMs;
        setPositionMs(pos);
        setSavedMs(pos);
        await storage.set(storageKey, String(pos));
      }
    } catch {}
  }

  async function handlePlayPause() {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      await saveCurrentPosition();
      await video.pauseAsync();
      setIsPlaying(false);
      setControlsVisible(true);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    } else {
      try {
        const status = await video.getStatusAsync();
        const currentPos = status.isLoaded ? status.positionMillis ?? 0 : 0;
        const target = savedMs > 0 ? savedMs : currentPos;
        await video.playFromPositionAsync(target);
      } catch {
        await video.playAsync();
      }
      setIsPlaying(true);
      scheduleHide();
    }
  }

  async function handleBack() {
    await saveCurrentPosition();
    onBack();
  }

  async function handleFullscreen() {
    try {
      await videoRef.current?.presentFullscreenPlayer();
    } catch {}
  }

  function onStatus(status: AVPlaybackStatus) {
    if (!status.isLoaded) return;
    setPositionMs(status.positionMillis ?? 0);
    if (status.durationMillis) setDurationMs(status.durationMillis);
    if (status.didJustFinish) {
      setIsPlaying(false);
      setControlsVisible(true);
      setSavedMs(0);
      setPositionMs(0);
      storage.remove(storageKey);
    }
  }

  async function onLoad(status: AVPlaybackStatus) {
    setLoaded(true);
    if (status.isLoaded) {
      setDurationMs(status.durationMillis ?? 0);
      if (savedMs > 0) {
        try {
          await videoRef.current?.playFromPositionAsync(savedMs);
        } catch {
          await videoRef.current?.playAsync();
        }
      } else {
        await videoRef.current?.playAsync();
      }
    }
  }

  function fmt(ms: number) {
    const total = Math.floor(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;

  return (
    <View style={s.wrap}>
      <Pressable style={s.videoArea} onPress={showControls}>
        <Video
          ref={videoRef}
          source={{ uri }}
          style={s.video}
          useNativeControls={false}
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay
          onPlaybackStatusUpdate={onStatus}
          onLoad={onLoad}
        />
      </Pressable>

      {!loaded && (
        <View style={s.loadingOverlay} pointerEvents="none">
          <Text style={s.loadingText}>Загрузка видео...</Text>
        </View>
      )}

      {controlsVisible && (
        <>
          {/* Верхняя панель */}
          <View style={s.topBar}>
            <TouchableOpacity style={s.roundBtn} onPress={handleBack}>
              <Text style={s.roundBtnText}>←</Text>
            </TouchableOpacity>
            <View style={s.liveBadge}>
              <View style={s.liveDot} />
              <Text style={s.liveText}>{title || 'ЭФИР'}</Text>
            </View>
          </View>

          {/* Центральная кнопка Play/Pause */}
          <View style={s.centerWrap} pointerEvents="box-none">
            <TouchableOpacity style={s.bigPlayBtn} onPress={handlePlayPause}>
              <Text style={s.bigPlayText}>{isPlaying ? '❚❚' : '▶'}</Text>
            </TouchableOpacity>
          </View>

          {/* Нижняя панель */}
          <View style={s.bottomBar}>
            <TouchableOpacity onPress={handlePlayPause} style={s.smallBtn}>
              <Text style={s.smallBtnText}>{isPlaying ? '❚❚' : '▶'}</Text>
            </TouchableOpacity>

            <Text style={s.timeText}>{fmt(positionMs)}</Text>

            <View style={s.progressBg}>
              <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
            </View>

            <Text style={s.timeText}>{durationMs ? fmt(durationMs) : 'LIVE'}</Text>

            <TouchableOpacity onPress={handleFullscreen} style={s.smallBtn}>
              <Text style={s.smallBtnText}>⛶</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  videoArea: { flex: 1, justifyContent: 'center' },
  video: { flex: 1, backgroundColor: '#000' },

  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  loadingText: { color: '#FFD166', fontSize: 15, fontWeight: '700' },

  topBar: {
    position: 'absolute',
    top: 42,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15,23,42,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundBtnText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.78)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFB703',
    marginRight: 6,
  },
  liveText: { color: '#fff', fontWeight: '700', fontSize: 12 },

  centerWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPlayBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(255,183,3,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPlayText: { color: '#090C14', fontSize: 26, fontWeight: '900' },

  bottomBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  smallBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  timeText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
    minWidth: 36,
    textAlign: 'center',
  },
  progressBg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: { height: 6, backgroundColor: '#FFB703', borderRadius: 3 },
});
