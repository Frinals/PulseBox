// VideoPlayer.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

type Props = {
  uri: string;
  channelId: string;
  title?: string;
  onBack: () => void;
};

type AdConfig = {
  video_url: string;
  interval_seconds: number;
};

const F = {
  regular: 'Manrope_400Regular',
  semi: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extra: 'Manrope_800ExtraBold',
};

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
  const [activeUri, setActiveUri] = useState(uri);
  const [isPlaying, setIsPlaying] = useState(true);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [savedMs, setSavedMs] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [isAdPlaying, setIsAdPlaying] = useState(false);

  const hideTimer = useRef<any>(null);
  const adConfigRef = useRef<AdConfig | null>(null);
  const isAdPlayingRef = useRef(false);
  const mainUriRef = useRef(uri);

  const playTimeSinceAdRef = useRef(0);
  const lastMainPosRef = useRef(-1);

  const resumeAfterAdRef = useRef(0);
  const pendingSeekMsRef = useRef<number | null>(null);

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

  useEffect(() => {
    let alive = true;
    supabase
      .from('ad_settings')
      .select('video_url, interval_seconds, enabled')
      .eq('enabled', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        if (data && data.video_url && Number(data.interval_seconds) > 0) {
          adConfigRef.current = {
            video_url: data.video_url,
            interval_seconds: Number(data.interval_seconds),
          };
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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
    if (isAdPlayingRef.current) return;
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

  function triggerAd(currentMainPos: number) {
    const ad = adConfigRef.current;
    if (!ad || !ad.video_url) return;

    resumeAfterAdRef.current = currentMainPos;
    playTimeSinceAdRef.current = 0;
    lastMainPosRef.current = -1;

    isAdPlayingRef.current = true;
    setIsAdPlaying(true);
    setLoaded(false);
    setControlsVisible(true);
    setIsPlaying(true);

    setActiveUri(ad.video_url);
  }

  function finishAd() {
    isAdPlayingRef.current = false;
    setIsAdPlaying(false);

    playTimeSinceAdRef.current = 0;
    lastMainPosRef.current = -1;

    pendingSeekMsRef.current = resumeAfterAdRef.current;
    setLoaded(false);
    setControlsVisible(true);
    setIsPlaying(true);

    setActiveUri(mainUriRef.current);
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
        if (isAdPlayingRef.current) {
          await video.playAsync();
        } else {
          const currentPos = status.isLoaded ? status.positionMillis ?? 0 : 0;
          const target = savedMs > 0 ? savedMs : currentPos;
          await video.playFromPositionAsync(target);
        }
      } catch {
        await video.playAsync();
      }
      setIsPlaying(true);
      lastMainPosRef.current = -1;
      scheduleHide();
    }
  }

  async function handleBack() {
    if (isAdPlayingRef.current) {
      try {
        await storage.set(storageKey, String(resumeAfterAdRef.current));
      } catch {}
    } else {
      await saveCurrentPosition();
    }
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
      if (isAdPlayingRef.current) {
        finishAd();
        return;
      }

      setIsPlaying(false);
      setControlsVisible(true);
      setSavedMs(0);
      setPositionMs(0);
      storage.remove(storageKey);
      return;
    }

    if (!isAdPlayingRef.current) {
      if (status.isPlaying) {
        const pos = status.positionMillis ?? 0;
        if (
          lastMainPosRef.current >= 0 &&
          pos > lastMainPosRef.current &&
          pos - lastMainPosRef.current < 5000
        ) {
          playTimeSinceAdRef.current += pos - lastMainPosRef.current;
        }
        lastMainPosRef.current = pos;

        const ad = adConfigRef.current;
        if (
          ad &&
          ad.interval_seconds > 0 &&
          playTimeSinceAdRef.current >= ad.interval_seconds * 1000
        ) {
          triggerAd(pos);
        }
      } else {
        lastMainPosRef.current = status.positionMillis ?? 0;
      }
    }
  }

  async function onLoad(status: AVPlaybackStatus) {
    setLoaded(true);
    if (!status.isLoaded) return;

    setDurationMs(status.durationMillis ?? 0);

    if (isAdPlayingRef.current) {
      try {
        await videoRef.current?.playFromPositionAsync(0);
        await videoRef.current?.playAsync();
      } catch {
        await videoRef.current?.playAsync();
      }
      return;
    }

    if (pendingSeekMsRef.current != null) {
      const seekTo = pendingSeekMsRef.current;
      pendingSeekMsRef.current = null;
      try {
        await videoRef.current?.playFromPositionAsync(seekTo);
        await videoRef.current?.playAsync();
      } catch {
        await videoRef.current?.playAsync();
      }
      setPositionMs(seekTo);
      setSavedMs(seekTo);
      lastMainPosRef.current = -1;
      return;
    }

    if (savedMs > 0) {
      try {
        await videoRef.current?.playFromPositionAsync(savedMs);
        await videoRef.current?.playAsync();
      } catch {
        await videoRef.current?.playAsync();
      }
    } else {
      await videoRef.current?.playAsync();
    }
    lastMainPosRef.current = -1;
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
          key={activeUri}
          ref={videoRef}
          source={{ uri: activeUri }}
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
          <Text style={s.loadingText}>
            {isAdPlaying ? 'Загрузка рекламы...' : 'Загрузка видео...'}
          </Text>
        </View>
      )}

      {isAdPlaying && (
        <View pointerEvents="none" style={s.adBanner}>
          <View style={s.adRow}>
            <Ionicons name="megaphone" size={15} color="#F87171" />
            <Text style={s.adBannerTitle}>РЕКЛАМА</Text>
          </View>
          <Text style={s.adBannerSub}>Эфир продолжится с того же места</Text>
        </View>
      )}

      {controlsVisible && (
        <>
          <View style={s.topBar}>
            <TouchableOpacity style={s.roundBtn} onPress={handleBack}>
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={s.liveBadge}>
              <View
                style={[
                  s.liveDot,
                  isAdPlaying && { backgroundColor: '#F87171' },
                ]}
              />
              <Text style={s.liveText}>
                {isAdPlaying ? 'AD' : title || 'LIVE'}
              </Text>
            </View>
          </View>

          <View style={s.centerWrap} pointerEvents="box-none">
            <TouchableOpacity style={s.bigPlayBtn} onPress={handlePlayPause}>
              <LinearGradient
                colors={['#FFD426', '#FB923C']}
                style={s.bigPlayGradient}
              >
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={30}
                  color="#090C14"
                  style={!isPlaying ? { marginLeft: 4 } : undefined}
                />
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <View style={s.bottomBar}>
            <TouchableOpacity onPress={handlePlayPause} style={s.smallBtn}>
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={16}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <Text style={s.timeText}>{fmt(positionMs)}</Text>

            <View style={s.progressBg}>
              <View
                style={[
                  s.progressFill,
                  {
                    width: `${progress * 100}%`,
                    backgroundColor: isAdPlaying ? '#F87171' : '#FFD426',
                  },
                ]}
              />
            </View>

            <Text style={s.timeText}>
              {durationMs ? fmt(durationMs) : isAdPlaying ? 'AD' : 'LIVE'}
            </Text>

            <TouchableOpacity onPress={handleFullscreen} style={s.smallBtn}>
              <Ionicons name="expand-outline" size={16} color="#FFFFFF" />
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
  loadingText: {
    color: '#FFD426',
    fontSize: 14,
    fontWeight: '700',
  },

  adBanner: {
    position: 'absolute',
    top: 92,
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.55)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  adRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adBannerTitle: {
    color: '#F87171',
    fontFamily: F.extra,
    fontSize: 12,
    letterSpacing: 1.2,
  },
  adBannerSub: {
    color: '#CBD5E1',
    fontFamily: F.semi,
    fontSize: 11,
    marginTop: 3,
  },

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
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFD426',
    marginRight: 6,
  },
  liveText: {
    color: '#fff',
    fontFamily: F.bold,
    fontSize: 11,
    letterSpacing: 0.8,
  },

  centerWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigPlayBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    overflow: 'hidden',
    shadowColor: '#FFD426',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 18,
    elevation: 12,
  },
  bigPlayGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  bottomBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10,15,28,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  smallBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    color: '#CBD5E1',
    fontFamily: F.semi,
    fontSize: 11,
    minWidth: 38,
    textAlign: 'center',
  },
  progressBg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
  },
});
