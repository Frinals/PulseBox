// SplashIntro.tsx
// Кинематографичная заставка PulseBox (~11 секунд):
// чёрный фон + 3 медленных драматичных падения объёмной жёлтой капли
// до самого низа экрана. Капля исчезает только коснувшись нижней кромки.

import React, { useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';

type SplashIntroProps = {
  isReady: boolean;
  onComplete: () => void;
};

const DROP_SIZE = 48;
const DROP_HEIGHT = 62;

export default function SplashIntro({ onComplete }: SplashIntroProps) {
  const { height, width } = useWindowDimensions();

  const dropY = useRef(new Animated.Value(-DROP_HEIGHT - 40)).current;
  const dropOpacity = useRef(new Animated.Value(1)).current;
  const dropScaleX = useRef(new Animated.Value(1)).current;
  const dropScaleY = useRef(new Animated.Value(1)).current;
  const trailScaleY = useRef(new Animated.Value(0.3)).current;
  const trailOpacity = useRef(new Animated.Value(0.15)).current;

  const screenOpacity = useRef(new Animated.Value(1)).current;

  const doneRef = useRef(false);

  useEffect(() => {
    // Капля должна долететь так, чтобы её нижняя часть коснулась самого низа экрана
    const bottomTargetY = height - DROP_HEIGHT + 6;

    // Один цикл: падение + касание низа + исчезновение только внизу + пауза
    const singleDropCycle = () =>
      Animated.sequence([
        // Подготовка капли наверху (мгновенно)
        Animated.parallel([
          Animated.timing(dropY, {
            toValue: -DROP_HEIGHT - 20,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropOpacity, {
            toValue: 1,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleX, {
            toValue: 0.94,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleY, {
            toValue: 1.1,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(trailScaleY, {
            toValue: 0.3,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(trailOpacity, {
            toValue: 0.15,
            duration: 0,
            useNativeDriver: false,
          }),
        ]),

        // Медленное драматичное падение до самого низа (1.1 сек)
        Animated.parallel([
          Animated.timing(dropY, {
            toValue: bottomTargetY,
            duration: 1100,
            easing: Easing.bezier(0.4, 0.05, 0.8, 0.4),
            useNativeDriver: false,
          }),
          Animated.sequence([
            Animated.timing(dropScaleY, {
              toValue: 1.22,
              duration: 550,
              easing: Easing.out(Easing.quad),
              useNativeDriver: false,
            }),
            Animated.timing(dropScaleY, {
              toValue: 1.08,
              duration: 550,
              easing: Easing.in(Easing.quad),
              useNativeDriver: false,
            }),
          ]),
          Animated.timing(dropScaleX, {
            toValue: 0.88,
            duration: 900,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          // Золотистый шлейф вытягивается во время полёта
          Animated.timing(trailScaleY, {
            toValue: 3.2,
            duration: 950,
            easing: Easing.in(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(trailOpacity, {
            toValue: 0.6,
            duration: 800,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),

        // Удар о нижнюю кромку: капля сплющивается прямо внизу
        Animated.parallel([
          Animated.timing(dropScaleX, {
            toValue: 1.7,
            duration: 110,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleY, {
            toValue: 0.22,
            duration: 110,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(trailOpacity, {
            toValue: 0,
            duration: 100,
            useNativeDriver: false,
          }),
          Animated.timing(trailScaleY, {
            toValue: 0.2,
            duration: 100,
            useNativeDriver: false,
          }),
        ]),

        // Исчезновение ТОЛЬКО в самом низу экрана
        Animated.timing(dropOpacity, {
          toValue: 0,
          duration: 80,
          easing: Easing.linear,
          useNativeDriver: false,
        }),

        // Тёмная пауза перед следующим падением (2.2 сек)
        Animated.delay(2200),
      ]);

    // Небольшая пауза перед первой каплей (0.4 сек)
    Animated.sequence([
      Animated.delay(400),
      singleDropCycle(), // ~3.49 сек
      singleDropCycle(), // ~3.49 сек
      singleDropCycle(), // ~3.49 сек
    ]).start(() => {
      // Плавно убираем чёрный экран (~0.3 сек)
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => {
        if (!doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
      });
    });

    // Итого ~0.4 + 3*3.49 + 0.3 = ~11.2 секунды
    const safety = setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        onComplete();
      }
    }, 12000);

    return () => clearTimeout(safety);
  }, [height]);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: screenOpacity,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.dropContainer,
          {
            left: width / 2 - DROP_SIZE / 2,
            opacity: dropOpacity,
            transform: [
              { translateY: dropY },
              { scaleX: dropScaleX },
              { scaleY: dropScaleY },
            ],
          },
        ]}
      >
        {/* Шлейф скорости */}
        <Animated.View
          style={[
            styles.speedTrail,
            {
              opacity: trailOpacity,
              transform: [{ scaleY: trailScaleY }, { translateY: -30 }],
            },
          ]}
        />

        {/* Мягкое свечение вокруг капли */}
        <View style={styles.outerGlow} />

        {/* Капля: квадрат с 3 круглыми углами и 1 острым (острый смотрит вверх) */}
        <View style={styles.dropShape}>
          <View style={styles.innerGlow} />
          <View style={styles.glossHighlight} />
          <View style={styles.glossDot} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    zIndex: 60,
    overflow: 'hidden',
  },

  dropContainer: {
    position: 'absolute',
    top: 0,
    width: DROP_SIZE,
    height: DROP_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },

  speedTrail: {
    position: 'absolute',
    top: 0,
    width: 8,
    height: 46,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 196, 0, 0.5)',
  },

  outerGlow: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: 'rgba(255, 183, 3, 0.22)',
  },

  dropShape: {
    width: DROP_SIZE,
    height: DROP_SIZE,
    backgroundColor: '#FFC400',
    borderRadius: DROP_SIZE / 2,
    borderTopRightRadius: 3,
    transform: [{ rotate: '-45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.98,
    shadowRadius: 20,
    elevation: 16,
  },

  innerGlow: {
    width: DROP_SIZE - 12,
    height: DROP_SIZE - 12,
    borderRadius: (DROP_SIZE - 12) / 2,
    backgroundColor: '#FFD633',
    alignItems: 'center',
    justifyContent: 'center',
  },

  glossHighlight: {
    position: 'absolute',
    top: 9,
    left: 8,
    width: 10,
    height: 17,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    transform: [{ rotate: '45deg' }, { translateX: -4 }, { translateY: -4 }],
  },

  glossDot: {
    position: 'absolute',
    top: 8,
    left: 7,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
});
