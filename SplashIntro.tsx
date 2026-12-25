// SplashIntro.tsx
// Большая кинематографичная заставка PulseBox
// Без кнопки «Пропустить» и без лишних надписей.
// Солнце плавно и медленно проходит по углам и прячется в правом верхнем,
// пуская многослойные вращающиеся лучи, искры и мягкое пульсирующее свечение.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';

type SplashIntroProps = {
  isReady: boolean;
  onComplete: () => void;
};

// ============================================================
// 1. МЕРЦАЮЩАЯ ЗВЕЗДА (3 глубины яркости)
// ============================================================
function TwinkleStar({
  x,
  y,
  size,
  delay,
  duration,
  minOpacity,
  maxOpacity,
  color,
  glow,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  minOpacity: number;
  maxOpacity: number;
  color: string;
  glow: boolean;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(pulse, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, duration, pulse]);

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [minOpacity, maxOpacity],
  });

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1.22],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.star,
        {
          left: x,
          top: y,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
          transform: [{ scale }],
        },
        glow && styles.starGlow,
      ]}
    />
  );
}

// ============================================================
// 2. ПАДАЮЩАЯ ЗВЕЗДА / МЕТЕОР НА ФОНЕ
// ============================================================
function ShootingStar({
  startX,
  startY,
  travelX,
  travelY,
  delay,
  duration,
  angle,
  length,
}: {
  startX: number;
  startY: number;
  travelX: number;
  travelY: number;
  delay: number;
  duration: number;
  angle: string;
  length: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delay, duration]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, travelX],
  });

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, travelY],
  });

  const opacity = anim.interpolate({
    inputRange: [0, 0.15, 0.75, 1],
    outputRange: [0, 0.75, 0.45, 0],
  });

  const scaleX = anim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.3, 1, 0.2],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.shootingStar,
        {
          left: startX,
          top: startY,
          width: length,
          opacity,
          transform: [
            { translateX },
            { translateY },
            { rotate: angle },
            { scaleX },
          ],
        },
      ]}
    />
  );
}

// ============================================================
// 3. ЛЕТЯЩАЯ ИСКРА / УГОЛЁК ВОЗЛЕ СОЛНЦА
// ============================================================
function GoldenEmber({
  x,
  y,
  size,
  delay,
  duration,
  travelX,
  travelY,
  color,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  travelX: number;
  travelY: number;
  color: string;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(anim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delay, duration]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, travelX],
  });

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, travelY],
  });

  const opacity = anim.interpolate({
    inputRange: [0, 0.2, 0.72, 1],
    outputRange: [0, 0.9, 0.55, 0],
  });

  const scale = anim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.35, 1.15, 0.25],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ember,
        {
          left: x,
          top: y,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    />
  );
}

// ============================================================
// 4. КОЛЬЦО ЛУЧЕЙ (НАСТРАИВАЕМОЕ)
// ============================================================
function SolarRayRing({
  count,
  longLength,
  shortLength,
  longThickness,
  shortThickness,
  colorLong,
  colorShort,
  rotation,
  radiusOffset,
  opacity,
}: {
  count: number;
  longLength: number;
  shortLength: number;
  longThickness: number;
  shortThickness: number;
  colorLong: string;
  colorShort: string;
  rotation: Animated.AnimatedInterpolation<string>;
  radiusOffset: number;
  opacity: number;
}) {
  const rays = useMemo(() => Array.from({ length: count }), [count]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.rayRing,
        {
          opacity,
          transform: [{ rotate: rotation }],
        },
      ]}
    >
      {rays.map((_, index) => {
        const isLong = index % 2 === 0;
        const angle = index * (360 / count);
        const height = isLong ? longLength : shortLength;
        const width = isLong ? longThickness : shortThickness;
        const backgroundColor = isLong ? colorLong : colorShort;

        return (
          <View
            key={index}
            style={[
              styles.rayItem,
              {
                width,
                height,
                backgroundColor,
                borderRadius: width,
                transform: [
                  { rotate: `${angle}deg` },
                  { translateY: radiusOffset + height / 2 },
                ],
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

// ============================================================
// 5. ОРБИТАЛЬНЫЕ ТОЧКИ ВОКРУГ СОЛНЦА
// ============================================================
function OrbitalDot({
  radius,
  dotSize,
  delay,
  duration,
  color,
  reverse,
}: {
  radius: number;
  dotSize: number;
  delay: number;
  duration: number;
  color: string;
  reverse?: boolean;
}) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(spin, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, duration, spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: reverse ? ['360deg', '0deg'] : ['0deg', '360deg'],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.orbitalWrap,
        {
          width: radius * 2,
          height: radius * 2,
          marginLeft: -radius,
          marginTop: -radius,
          transform: [{ rotate }],
        },
      ]}
    >
      <View
        style={[
          styles.orbitalDot,
          {
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: color,
            top: 0,
            left: radius - dotSize / 2,
          },
        ]}
      />
    </Animated.View>
  );
}

// ============================================================
// 6. МЯГКОЕ ОБЛАКО ТУМАННОСТИ НА ФОНЕ
// ============================================================
function NebulaCloud({
  x,
  y,
  size,
  color,
  delay,
  duration,
  maxOpacity,
}: {
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
  duration: number;
  maxOpacity: number;
}) {
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(breathe, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [breathe, delay, duration]);

  const opacity = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, maxOpacity],
  });

  const scale = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.08],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.nebula,
        {
          left: x,
          top: y,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity,
          transform: [{ scale }],
        },
      ]}
    />
  );
}

// ============================================================
// 7. ГЛАВНЫЙ КОМПОНЕНТ ЗАСТАВКИ
// ============================================================
export default function SplashIntro({ isReady, onComplete }: SplashIntroProps) {
  const { width, height } = useWindowDimensions();

  // --- Фазы ---
  const [raysVisible, setRaysVisible] = useState(false);
  const [titleVisible, setTitleVisible] = useState(false);

  // --- Контейнер ---
  const screenOpacity = useRef(new Animated.Value(1)).current;

  // --- Солнце ---
  const sunX = useRef(new Animated.Value(26)).current;
  const sunY = useRef(new Animated.Value(height - 130)).current;
  const sunScale = useRef(new Animated.Value(0.72)).current;
  const sunStretchX = useRef(new Animated.Value(1)).current;
  const sunStretchY = useRef(new Animated.Value(1)).current;
  const sunOpacity = useRef(new Animated.Value(0)).current;

  // --- Лучи и свечение ---
  const raysOpacity = useRef(new Animated.Value(0)).current;
  const ringRotatePrimary = useRef(new Animated.Value(0)).current;
  const ringRotateSecondary = useRef(new Animated.Value(0)).current;
  const ringRotateTertiary = useRef(new Animated.Value(0)).current;
  const haloPulse = useRef(new Animated.Value(0)).current;
  const coronaPulse = useRef(new Animated.Value(0)).current;

  // --- Заголовок и полоска ---
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(18)).current;
  const titleScale = useRef(new Animated.Value(0.96)).current;
  const dividerScaleX = useRef(new Animated.Value(0)).current;
  const progressFill = useRef(new Animated.Value(0.12)).current;
  const progressShine = useRef(new Animated.Value(0)).current;

  // --- Служебные флаги ---
  const mountedRef = useRef(true);
  const startedRef = useRef(false);
  const finishedRef = useRef(false);
  const startTimestampRef = useRef(Date.now());
  const timersRef = useRef<any[]>([]);

  // ============================================================
  // ЗВЁЗДЫ (3 слоя: дальние, средние, яркие золотые)
  // ============================================================
  const stars = useMemo(() => {
    const list: Array<{
      id: number;
      x: number;
      y: number;
      size: number;
      delay: number;
      duration: number;
      minOpacity: number;
      maxOpacity: number;
      color: string;
      glow: boolean;
    }> = [];

    const total = 46;

    for (let i = 0; i < total; i++) {
      // Стабильные координаты без Math.random, чтобы не дёргались при ререндере
      const nx = ((i * 41 + 17) % 100) / 100;
      const ny = ((i * 59 + 23) % 100) / 100;

      const layer = i % 3; // 0 - далёкие, 1 - средние, 2 - яркие

      const size = layer === 0 ? 2 : layer === 1 ? 3 : 4;
      const duration = layer === 0 ? 2400 : layer === 1 ? 1900 : 1450;
      const delay = (i % 7) * 320;
      const minOpacity = layer === 0 ? 0.16 : layer === 1 ? 0.28 : 0.38;
      const maxOpacity = layer === 0 ? 0.42 : layer === 1 ? 0.65 : 0.92;

      const color =
        layer === 2
          ? i % 2 === 0
            ? '#FFE08A'
            : '#FFB703'
          : i % 4 === 0
          ? '#BAE6FD'
          : '#FFFFFF';

      list.push({
        id: i,
        x: nx * width,
        y: ny * height,
        size,
        delay,
        duration,
        minOpacity,
        maxOpacity,
        color,
        glow: layer === 2,
      });
    }

    return list;
  }, [width, height]);

  // ============================================================
  // ПАДАЮЩИЕ МЕТЕОРЫ
  // ============================================================
  const shootingStars = useMemo(() => {
    return [
      {
        id: 1,
        startX: width * 0.08,
        startY: height * 0.14,
        travelX: width * 0.42,
        travelY: height * 0.22,
        delay: 500,
        duration: 3200,
        angle: '24deg',
        length: 82,
      },
      {
        id: 2,
        startX: width * 0.62,
        startY: height * 0.06,
        travelX: width * 0.22,
        travelY: height * 0.18,
        delay: 2600,
        duration: 3600,
        angle: '32deg',
        length: 64,
      },
      {
        id: 3,
        startX: width * 0.18,
        startY: height * 0.36,
        travelX: width * 0.36,
        travelY: height * 0.18,
        delay: 4600,
        duration: 3800,
        angle: '20deg',
        length: 56,
      },
    ];
  }, [width, height]);

  // ============================================================
  // ИСКРЫ ВОЗЛЕ ФИНАЛЬНОГО СОЛНЦА В ПРАВОМ ВЕРХНЕМ УГЛУ
  // ============================================================
  const embers = useMemo(() => {
    const baseX = width - 40;
    const baseY = -10;

    return [
      {
        id: 1,
        x: baseX - 30,
        y: baseY + 38,
        size: 5,
        delay: 0,
        duration: 2600,
        travelX: -62,
        travelY: 128,
        color: '#FFD166',
      },
      {
        id: 2,
        x: baseX - 72,
        y: baseY + 18,
        size: 4,
        delay: 420,
        duration: 2900,
        travelX: -44,
        travelY: 168,
        color: '#FFB703',
      },
      {
        id: 3,
        x: baseX - 12,
        y: baseY + 74,
        size: 6,
        delay: 780,
        duration: 2400,
        travelX: -86,
        travelY: 112,
        color: '#FB923C',
      },
      {
        id: 4,
        x: baseX - 96,
        y: baseY + 52,
        size: 3,
        delay: 1120,
        duration: 3100,
        travelX: -58,
        travelY: 192,
        color: '#FFE08A',
      },
      {
        id: 5,
        x: baseX - 48,
        y: baseY + 96,
        size: 5,
        delay: 1460,
        duration: 2700,
        travelX: -108,
        travelY: 144,
        color: '#FFD166',
      },
      {
        id: 6,
        x: baseX - 18,
        y: baseY + 24,
        size: 4,
        delay: 1820,
        duration: 2850,
        travelX: -38,
        travelY: 96,
        color: '#FFB703',
      },
      {
        id: 7,
        x: baseX - 84,
        y: baseY + 86,
        size: 4,
        delay: 2180,
        duration: 3050,
        travelX: -72,
        travelY: 176,
        color: '#FB923C',
      },
      {
        id: 8,
        x: baseX - 56,
        y: baseY + 64,
        size: 3,
        delay: 2540,
        duration: 2500,
        travelX: -50,
        travelY: 136,
        color: '#FFE08A',
      },
    ];
  }, [width]);

  // ============================================================
  // ЗАВЕРШЕНИЕ ЗАСТАВКИ
  // ============================================================
  function finishSplash() {
    if (finishedRef.current) return;
    finishedRef.current = true;

    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 560,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      if (mountedRef.current) {
        onComplete();
      }
    });
  }

  // ============================================================
  // ГЛАВНЫЙ СЦЕНАРИЙ АНИМАЦИИ
  // ============================================================
  useEffect(() => {
    mountedRef.current = true;
    startTimestampRef.current = Date.now();

    if (startedRef.current) return;
    startedRef.current = true;

    const size = 84;
    const leftX = 26;
    const rightX = Math.max(leftX + 80, width - size - 26);
    const topY = 78;
    const bottomY = Math.max(topY + 80, height - size - 140);

    // 1. Плавное появление солнца
    Animated.timing(sunOpacity, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    // Плавный перелёт с лёгким "дыханием" масштаба
    const glideTo = (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      duration: number
    ) => {
      const half = duration / 2;
      const midX = (fromX + toX) / 2 + (toX > fromX ? -10 : 10);
      const midY = (fromY + toY) / 2 + (toY < fromY ? -18 : 14);

      return Animated.parallel([
        Animated.sequence([
          Animated.timing(sunX, {
            toValue: midX,
            duration: half,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunX, {
            toValue: toX,
            duration: half,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(sunY, {
            toValue: midY,
            duration: half,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunY, {
            toValue: toY,
            duration: half,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(sunStretchX, {
            toValue: 1.08,
            duration: half * 0.65,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchX, {
            toValue: 0.98,
            duration: half * 0.7,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchX, {
            toValue: 1,
            duration: half * 0.65,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(sunStretchY, {
            toValue: 0.94,
            duration: half * 0.65,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchY, {
            toValue: 1.05,
            duration: half * 0.7,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchY, {
            toValue: 1,
            duration: half * 0.65,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]);
    };

    // Медленный, спокойный, красивый полёт по 4 углам (по 1.65 сек на угол)
    const pathAnimation = Animated.sequence([
      // Появление в нижнем левом углу
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: leftX,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: bottomY,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.back(1.15)),
          useNativeDriver: false,
        }),
      ]),

      Animated.delay(220),

      // Нижний левый -> Верхний левый
      glideTo(leftX, bottomY, leftX, topY, 1650),

      // Верхний левый -> Верхний правый
      glideTo(leftX, topY, rightX, topY, 1650),

      // Верхний правый -> Нижний правый
      glideTo(rightX, topY, rightX, bottomY, 1650),

      // Нижний правый -> Нижний левый
      glideTo(rightX, bottomY, leftX, bottomY, 1650),

      // Финальный плавный подъём в правый верхний угол (наполовину прячется)
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: width - 38,
          duration: 1700,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: -36,
          duration: 1700,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1.22,
          duration: 1700,
          easing: Easing.out(Easing.back(1.2)),
          useNativeDriver: false,
        }),
      ]),
    ]);

    pathAnimation.start(() => {
      if (!mountedRef.current) return;

      // Включаем кольца лучей
      setRaysVisible(true);

      Animated.timing(raysOpacity, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();

      // Медленное вращение 3 колец лучей
      Animated.loop(
        Animated.timing(ringRotatePrimary, {
          toValue: 1,
          duration: 38000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.timing(ringRotateSecondary, {
          toValue: -1,
          duration: 54000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.timing(ringRotateTertiary, {
          toValue: 1,
          duration: 72000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      // Пульсация большого ореола
      Animated.loop(
        Animated.sequence([
          Animated.timing(haloPulse, {
            toValue: 1,
            duration: 3200,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(haloPulse, {
            toValue: 0,
            duration: 3200,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
        ])
      ).start();

      // Пульсация короны вокруг солнца
      Animated.loop(
        Animated.sequence([
          Animated.timing(coronaPulse, {
            toValue: 1,
            duration: 1900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(coronaPulse, {
            toValue: 0,
            duration: 1900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
        ])
      ).start();

      // Появление центрального названия
      setTitleVisible(true);

      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 850,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: 850,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(titleScale, {
          toValue: 1,
          duration: 850,
          easing: Easing.out(Easing.back(1.08)),
          useNativeDriver: false,
        }),
        Animated.timing(dividerScaleX, {
          toValue: 1,
          duration: 950,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    });

    // Бесконечный блик по полоске загрузки
    Animated.loop(
      Animated.timing(progressShine, {
        toValue: 1,
        duration: 2100,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      })
    ).start();

    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
    };
  }, [width, height]);

  // ============================================================
  // ОЖИДАНИЕ ГОТОВНОСТИ SUPABASE
  // ============================================================
  useEffect(() => {
    if (!isReady) return;
    if (finishedRef.current) return;

    const minDisplayMs = 6400; // даём красиво пройти всему пути солнца и раскрытию лучей
    const elapsed = Date.now() - startTimestampRef.current;
    const wait = Math.max(0, minDisplayMs - elapsed);

    const timer = setTimeout(() => {
      if (!mountedRef.current || finishedRef.current) return;

      Animated.timing(progressFill, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => {
        const endTimer = setTimeout(() => {
          if (mountedRef.current) finishSplash();
        }, 420);
        timersRef.current.push(endTimer);
      });
    }, wait);

    timersRef.current.push(timer);
    return () => clearTimeout(timer);
  }, [isReady]);

  // ============================================================
  // ИНТЕРПОЛЯЦИИ
  // ============================================================
  const primaryRotate = ringRotatePrimary.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const secondaryRotate = ringRotateSecondary.interpolate({
    inputRange: [-1, 0],
    outputRange: ['-360deg', '0deg'],
  });

  const tertiaryRotate = ringRotateTertiary.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const haloScale = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.14],
  });

  const haloOpacity = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.42],
  });

  const coronaScale = coronaPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.07],
  });

  const coronaOpacity = coronaPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.36, 0.68],
  });

  const dividerInterpolate = dividerScaleX.interpolate({
    inputRange: [0, 1],
    outputRange: [0.12, 1],
  });

  const shineTranslateX = progressShine.interpolate({
    inputRange: [0, 1],
    outputRange: [-160, 300],
  });

  return (
    <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
      {/* Глубокий тёмный фон */}
      <View style={styles.bgBase} />

      {/* Мягкие космические туманности */}
      <NebulaCloud
        x={-120}
        y={-110}
        size={420}
        color="rgba(255, 183, 3, 0.075)"
        delay={0}
        duration={5200}
        maxOpacity={0.16}
      />
      <NebulaCloud
        x={width - 300}
        y={height * 0.42}
        size={380}
        color="rgba(56, 189, 248, 0.055)"
        delay={900}
        duration={6000}
        maxOpacity={0.14}
      />
      <NebulaCloud
        x={width * 0.28}
        y={height - 320}
        size={360}
        color="rgba(251, 146, 60, 0.06)"
        delay={1600}
        duration={5600}
        maxOpacity={0.14}
      />

      {/* Звёздное небо */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {stars.map((st) => (
          <TwinkleStar
            key={st.id}
            x={st.x}
            y={st.y}
            size={st.size}
            delay={st.delay}
            duration={st.duration}
            minOpacity={st.minOpacity}
            maxOpacity={st.maxOpacity}
            color={st.color}
            glow={st.glow}
          />
        ))}
      </View>

      {/* Падающие метеоры */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {shootingStars.map((ss) => (
          <ShootingStar
            key={ss.id}
            startX={ss.startX}
            startY={ss.startY}
            travelX={ss.travelX}
            travelY={ss.travelY}
            delay={ss.delay}
            duration={ss.duration}
            angle={ss.angle}
            length={ss.length}
          />
        ))}
      </View>

      {/* Большое пульсирующее свечение в правом верхнем углу */}
      {raysVisible && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.topRightHalo,
            {
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />
      )}

      {/* 3 кольца вращающихся лучей */}
      {raysVisible && (
        <>
          <SolarRayRing
            count={28}
            longLength={168}
            shortLength={104}
            longThickness={5}
            shortThickness={3}
            colorLong="rgba(255, 183, 3, 0.24)"
            colorShort="rgba(251, 146, 60, 0.16)"
            rotation={primaryRotate}
            radiusOffset={82}
            opacity={raysOpacity as any}
          />

          <SolarRayRing
            count={18}
            longLength={134}
            shortLength={82}
            longThickness={3.5}
            shortThickness={2.5}
            colorLong="rgba(255, 224, 138, 0.18)"
            colorShort="rgba(255, 183, 3, 0.12)"
            rotation={secondaryRotate}
            radiusOffset={66}
            opacity={raysOpacity as any}
          />

          <SolarRayRing
            count={10}
            longLength={210}
            shortLength={150}
            longThickness={7}
            shortThickness={4}
            colorLong="rgba(251, 146, 60, 0.08)"
            colorShort="rgba(255, 209, 102, 0.06)"
            rotation={tertiaryRotate}
            radiusOffset={88}
            opacity={raysOpacity as any}
          />
        </>
      )}

      {/* Орбитальные искорки вокруг солнца */}
      {raysVisible && (
        <View pointerEvents="none" style={styles.orbitalRoot}>
          <OrbitalDot radius={96} dotSize={5} delay={200} duration={14000} color="#FFE08A" />
          <OrbitalDot radius={126} dotSize={4} delay={700} duration={18500} color="#FB923C" reverse />
          <OrbitalDot radius={154} dotSize={3} delay={1200} duration={23000} color="#FFD166" />
        </View>
      )}

      {/* Летящие золотые искры */}
      {raysVisible && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {embers.map((em) => (
            <GoldenEmber
              key={em.id}
              x={em.x}
              y={em.y}
              size={em.size}
              delay={em.delay}
              duration={em.duration}
              travelX={em.travelX}
              travelY={em.travelY}
              color={em.color}
            />
          ))}
        </View>
      )}

      {/* Многослойное золотое солнце */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sunWrap,
          {
            opacity: sunOpacity,
            transform: [
              { translateX: sunX },
              { translateY: sunY },
              { scale: sunScale },
              { scaleX: sunStretchX },
              { scaleY: sunStretchY },
            ],
          },
        ]}
      >
        {/* Внешний мягкий ореол */}
        <View style={styles.sunAuraOuter} />
        <View style={styles.sunAuraMiddle} />
        <View style={styles.sunAuraInner} />

        {/* Пульсирующая корона */}
        <Animated.View
          style={[
            styles.sunCoronaRing,
            {
              opacity: coronaOpacity,
              transform: [{ scale: coronaScale }],
            },
          ]}
        />

        {/* Основные слои солнца */}
        <View style={styles.sunOuter}>
          <View style={styles.sunMiddle}>
            <View style={styles.sunInner}>
              <View style={styles.sunCore} />
              <View style={styles.sunSpecular} />
            </View>
          </View>
        </View>
      </Animated.View>

      {/* Чистое название по центру — без лишних надписей */}
      {titleVisible && (
        <View pointerEvents="none" style={styles.centerOverlay}>
          <Animated.View
            style={[
              styles.centerContent,
              {
                opacity: titleOpacity,
                transform: [
                  { translateY: titleTranslateY },
                  { scale: titleScale },
                ],
              },
            ]}
          >
            <Text style={styles.titleText}>🎬 PulseBox</Text>

            <Animated.View
              style={[
                styles.goldDivider,
                {
                  transform: [{ scaleX: dividerInterpolate }],
                },
              ]}
            />

            {/* Тонкая энергетическая полоска загрузки без текста */}
            <View style={styles.progressTrack}>
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    transform: [{ scaleX: progressFill }],
                  },
                ]}
              />
              <Animated.View
                style={[
                  styles.progressShine,
                  {
                    transform: [{ translateX: shineTranslateX }],
                  },
                ]}
              />
            </View>
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
}

// ============================================================
// СТИЛИ ЗАСТАВКИ
// ============================================================
const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#070A12',
    overflow: 'hidden',
    zIndex: 50,
  },

  bgBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#070A12',
  },

  nebula: {
    position: 'absolute',
  },

  // --- Звёзды ---
  star: {
    position: 'absolute',
  },

  starGlow: {
    shadowColor: '#FFD166',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },

  // --- Метеоры ---
  shootingStar: {
    position: 'absolute',
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 240, 190, 0.85)',
    shadowColor: '#FFE08A',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
  },

  // --- Искры ---
  ember: {
    position: 'absolute',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 8,
  },

  // --- Лучи ---
  topRightHalo: {
    position: 'absolute',
    top: -130,
    right: -130,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(251, 146, 60, 0.26)',
  },

  rayRing: {
    position: 'absolute',
    top: -190,
    right: -190,
    width: 460,
    height: 460,
    alignItems: 'center',
    justifyContent: 'center',
  },

  rayItem: {
    position: 'absolute',
  },

  // --- Орбитальные точки ---
  orbitalRoot: {
    position: 'absolute',
    top: -60,
    right: -60,
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },

  orbitalWrap: {
    position: 'absolute',
  },

  orbitalDot: {
    position: 'absolute',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 8,
    elevation: 6,
  },

  // --- Солнце ---
  sunWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sunAuraOuter: {
    position: 'absolute',
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: 'rgba(251, 146, 60, 0.08)',
  },

  sunAuraMiddle: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
  },

  sunAuraInner: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(255, 209, 102, 0.22)',
  },

  sunCoronaRing: {
    position: 'absolute',
    width: 98,
    height: 98,
    borderRadius: 49,
    borderWidth: 3,
    borderColor: 'rgba(255, 209, 102, 0.55)',
    backgroundColor: 'rgba(255, 183, 3, 0.10)',
  },

  sunOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FB923C',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 24,
    elevation: 16,
  },

  sunMiddle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFB703',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sunInner: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFD166',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sunCore: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFF3B0',
  },

  sunSpecular: {
    position: 'absolute',
    top: 4,
    left: 6,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },

  // --- Центральный заголовок и полоска ---
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },

  centerContent: {
    alignItems: 'center',
  },

  titleText: {
    color: '#FFFFFF',
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: 0.6,
    textShadowColor: 'rgba(255, 183, 3, 0.38)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 18,
  },

  goldDivider: {
    marginTop: 14,
    width: 136,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FFB703',
  },

  progressTrack: {
    marginTop: 26,
    width: 184,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#243255',
  },

  progressFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFB703',
    borderRadius: 3,
  },

  progressShine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 90,
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
  },
});
