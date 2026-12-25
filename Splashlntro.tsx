// SplashIntro.tsx
// Красивая анимированная заставка при запуске / входе в PulseBox
// Работает и на телефоне (Android/iOS), и в браузере (GitHub Pages)

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';

type SplashIntroProps = {
  // true, когда проверка сессии Supabase уже завершилась
  isReady: boolean;
  // вызывается, когда заставка полностью растаяла
  onComplete: () => void;
};

// ============================================================
// ВСПОМОГАТЕЛЬНЫЕ КОМПОНЕНТЫ
// ============================================================

// Мерцающая звезда на фоне
function Star({
  x,
  y,
  size,
  delay,
  duration,
  minOpacity,
  maxOpacity,
  color,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  minOpacity: number;
  maxOpacity: number;
  color: string;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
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
    anim.start();
    return () => anim.stop();
  }, [delay, duration, pulse]);

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [minOpacity, maxOpacity],
  });

  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.25],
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
      ]}
    />
  );
}

// Искра / уголёк, летящая возле солнца
function EmberParticle({
  x,
  y,
  size,
  delay,
  duration,
  travelX,
  travelY,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  travelX: number;
  travelY: number;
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
    inputRange: [0, 0.25, 0.75, 1],
    outputRange: [0, 0.85, 0.55, 0],
  });

  const scale = anim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.4, 1.1, 0.3],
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
          opacity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    />
  );
}

// Вращающееся кольцо лучей в правом верхнем углу
function RayRing({
  count,
  baseLength,
  alternateLength,
  thickness,
  colorPrimary,
  colorSecondary,
  rotation,
  radiusOffset,
}: {
  count: number;
  baseLength: number;
  alternateLength: number;
  thickness: number;
  colorPrimary: string;
  colorSecondary: string;
  rotation: Animated.AnimatedInterpolation<string>;
  radiusOffset: number;
}) {
  const rays = useMemo(() => Array.from({ length: count }), [count]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.rayRing,
        {
          transform: [{ rotate: rotation }],
        },
      ]}
    >
      {rays.map((_, index) => {
        const isEven = index % 2 === 0;
        const angle = index * (360 / count);
        const height = isEven ? baseLength : alternateLength;
        const backgroundColor = isEven ? colorPrimary : colorSecondary;
        const width = isEven ? thickness : Math.max(2, thickness - 1.5);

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
// ОСНОВНОЙ КОМПОНЕНТ ЗАСТАВКИ
// ============================================================
export default function SplashIntro({ isReady, onComplete }: SplashIntroProps) {
  const { width, height } = useWindowDimensions();

  // --- Состояния этапов ---
  const [raysActive, setRaysActive] = useState(false);
  const [centerVisible, setCenterVisible] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [statusText, setStatusText] = useState('Запуск студии...');

  // --- Значения анимаций ---
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const bgGlowOpacity = useRef(new Animated.Value(0)).current;

  // Позиция солнца
  const sunX = useRef(new Animated.Value(24)).current;
  const sunY = useRef(new Animated.Value(height - 140)).current;
  const sunScale = useRef(new Animated.Value(0.65)).current;
  const sunStretchX = useRef(new Animated.Value(1)).current;
  const sunStretchY = useRef(new Animated.Value(1)).current;
  const sunIntroOpacity = useRef(new Animated.Value(0)).current;

  // Вращение лучей и пульсация свечения
  const rayRotatePrimary = useRef(new Animated.Value(0)).current;
  const rayRotateSecondary = useRef(new Animated.Value(0)).current;
  const haloPulse = useRef(new Animated.Value(0)).current;
  const coronaPulse = useRef(new Animated.Value(0)).current;

  // Появление центрального логотипа
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoTranslateY = useRef(new Animated.Value(28)).current;
  const logoScale = useRef(new Animated.Value(0.92)).current;
  const lineWidthAnim = useRef(new Animated.Value(0)).current;

  // Полоска загрузки
  const progressSlide = useRef(new Animated.Value(0)).current;
  const progressFill = useRef(new Animated.Value(0.15)).current;
  const dotsPulse = useRef(new Animated.Value(0)).current;

  // Таймеры
  const skipTimerRef = useRef<any>(null);
  const isMountedRef = useRef(true);
  const finishedRef = useRef(false);

  // --- Звёзды (детерминированные, чтобы не дёргались при ререндере) ---
  const stars = useMemo(() => {
    const items = [];
    const total = 26;
    for (let i = 0; i < total; i++) {
      // Псевдослучайные, но стабильные координаты
      const nx = ((i * 37 + 13) % 100) / 100;
      const ny = ((i * 53 + 29) % 100) / 100;
      const size = 2 + (i % 3);
      const duration = 1500 + (i % 5) * 420;
      const delay = (i % 6) * 260;
      const minOpacity = 0.18 + (i % 3) * 0.08;
      const maxOpacity = 0.55 + (i % 4) * 0.1;
      const color =
        i % 4 === 0
          ? '#FFE08A'
          : i % 4 === 1
          ? '#BAE6FD'
          : i % 4 === 2
          ? '#FFFFFF'
          : '#FFB703';

      items.push({
        id: i,
        x: nx * width,
        y: ny * height,
        size,
        duration,
        delay,
        minOpacity,
        maxOpacity,
        color,
      });
    }
    return items;
  }, [width, height]);

  // --- Искры возле финального солнца ---
  const embers = useMemo(() => {
    return [
      { id: 1, x: width - 70, y: 20, size: 5, delay: 0, duration: 2100, tx: -45, ty: 95 },
      { id: 2, x: width - 40, y: 45, size: 4, delay: 400, duration: 2400, tx: -75, ty: 130 },
      { id: 3, x: width - 95, y: 15, size: 6, delay: 750, duration: 1900, tx: -30, ty: 140 },
      { id: 4, x: width - 25, y: 75, size: 4, delay: 1050, duration: 2300, tx: -85, ty: 85 },
      { id: 5, x: width - 110, y: 55, size: 3, delay: 1350, duration: 2600, tx: -55, ty: 165 },
      { id: 6, x: width - 55, y: 10, size: 5, delay: 1650, duration: 2050, tx: -65, ty: 110 },
    ];
  }, [width]);

  // --- Функция плавного завершения и закрытия заставки ---
  function finishSplash() {
    if (finishedRef.current) return;
    finishedRef.current = true;

    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      if (isMountedRef.current) {
        onComplete();
      }
    });
  }

  // --- Основной сценарий анимации ---
  useEffect(() => {
    isMountedRef.current = true;
    finishedRef.current = false;

    const left = 24;
    const right = Math.max(left + 60, width - 96);
    const top = 78;
    const bottom = Math.max(top + 60, height - 150);

    // Появление солнца
    Animated.timing(sunIntroOpacity, {
      toValue: 1,
      duration: 480,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    Animated.timing(bgGlowOpacity, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    // Появление кнопки "Пропустить" через 1.4 сек
    skipTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) setCanSkip(true);
    }, 1400);

    // Один плавный перелёт по дуге с лёгким растяжением
    const glideArc = (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      duration: number
    ) => {
      const midX = (fromX + toX) / 2 + (toY > fromY ? 16 : -16);
      const midY = (fromY + toY) / 2 - 22;
      const half = duration / 2;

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
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(sunY, {
            toValue: midY,
            duration: half,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunY, {
            toValue: toY,
            duration: half,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        // Лёгкое пружинистое изменение размера в полёте
        Animated.sequence([
          Animated.timing(sunStretchX, {
            toValue: 1.12,
            duration: half * 0.6,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchX, {
            toValue: 0.96,
            duration: half * 0.8,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchX, {
            toValue: 1,
            duration: half * 0.6,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.timing(sunStretchY, {
            toValue: 0.9,
            duration: half * 0.6,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchY, {
            toValue: 1.08,
            duration: half * 0.8,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchY, {
            toValue: 1,
            duration: half * 0.6,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]);
    };

    const sequenceSteps: Animated.CompositeAnimation[] = [
      // Стартуем чуть снизу и плавно въезжаем в нижний левый угол
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: left,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: bottom,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.back(1.2)),
          useNativeDriver: false,
        }),
      ]),

      // Пауза-вдох в нижнем левом углу
      Animated.delay(180),

      // Нижний левый -> Верхний левый
      glideArc(left, bottom, left, top, 820),

      // Верхний левый -> Верхний правый
      glideArc(left, top, right, top, 800),

      // Верхний правый -> Нижний правый
      glideArc(right, top, right, bottom, 820),

      // Нижний правый -> Нижний левый
      glideArc(right, bottom, left, bottom, 800),

      // Финальный плавный подъём в правый верхний угол (наполовину за экран)
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: width - 44,
          duration: 1150,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: -30,
          duration: 1150,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1.28,
          duration: 1150,
          easing: Easing.out(Easing.back(1.3)),
          useNativeDriver: false,
        }),
      ]),
    ];

    const masterSequence = Animated.sequence(sequenceSteps);

    masterSequence.start(() => {
      if (!isMountedRef.current) return;

      // Включаем лучи, искры и пульсацию
      setRaysActive(true);
      setCenterVisible(true);
      setStatusText('Готовим эфир...');

      // Вращение основного кольца лучей
      Animated.loop(
        Animated.timing(rayRotatePrimary, {
          toValue: 1,
          duration: 24000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      // Вращение второго, более тонкого кольца в обратную сторону
      Animated.loop(
        Animated.timing(rayRotateSecondary, {
          toValue: -1,
          duration: 36000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      // Пульсация большого ореола
      Animated.loop(
        Animated.sequence([
          Animated.timing(haloPulse, {
            toValue: 1,
            duration: 2200,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(haloPulse, {
            toValue: 0,
            duration: 2200,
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
            duration: 1500,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(coronaPulse, {
            toValue: 0,
            duration: 1500,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
        ])
      ).start();

      // Появление логотипа и подзаголовка
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(logoTranslateY, {
          toValue: 0,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.back(1.1)),
          useNativeDriver: false,
        }),
        Animated.timing(lineWidthAnim, {
          toValue: 1,
          duration: 850,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    });

    // Бесконечное скольжение блика по полоске загрузки
    Animated.loop(
      Animated.timing(progressSlide, {
        toValue: 1,
        duration: 1450,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      })
    ).start();

    // Пульсация точек "Готовим эфир..."
    Animated.loop(
      Animated.sequence([
        Animated.timing(dotsPulse, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(dotsPulse, {
          toValue: 0,
          duration: 600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ])
    ).start();

    return () => {
      isMountedRef.current = false;
      if (skipTimerRef.current) clearTimeout(skipTimerRef.current);
    };
  }, [width, height]);

  // --- Реакция на готовность сессии Supabase ---
  useEffect(() => {
    // Даём заставке хотя бы ~2.6 сек, чтобы лучи и логотип успели красиво раскрыться
    const minDisplayTime = 2600;

    const startTime = Date.now();

    function tryFinish() {
      if (finishedRef.current) return;
      const elapsed = Date.now() - startTime;

      if (elapsed < minDisplayTime) {
        const wait = minDisplayTime - elapsed;
        setTimeout(() => {
          if (!isMountedRef.current || finishedRef.current) return;
          setStatusText('Добро пожаловать!');
          Animated.timing(progressFill, {
            toValue: 1,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }).start(() => {
            setTimeout(finishSplash, 320);
          });
        }, wait);
      } else {
        setStatusText('Добро пожаловать!');
        Animated.timing(progressFill, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start(() => {
          setTimeout(finishSplash, 320);
        });
      }
    }

    if (isReady) {
      tryFinish();
    }
  }, [isReady]);

  // --- Интерполяции ---
  const rayPrimaryRotate = rayRotatePrimary.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const raySecondaryRotate = rayRotateSecondary.interpolate({
    inputRange: [-1, 0],
    outputRange: ['-360deg', '0deg'],
  });

  const haloScale = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.16],
  });

  const haloOpacity = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.24, 0.48],
  });

  const coronaScale = coronaPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.08],
  });

  const coronaOpacity = coronaPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.7],
  });

  const lineScaleX = lineWidthAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.1, 1],
  });

  const slideTranslateX = progressSlide.interpolate({
    inputRange: [0, 1],
    outputRange: [-140, 260],
  });

  const dotsOpacity1 = dotsPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 1],
  });

  const dotsOpacity2 = dotsPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.3],
  });

  const centerTranslateY = logoTranslateY;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: containerOpacity,
        },
      ]}
    >
      {/* Глубокий космический фон с двумя мягкими пятнами */}
      <View style={styles.bgBase} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.bgGlowTopRight,
          {
            opacity: bgGlowOpacity,
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.bgGlowBottomLeft,
          {
            opacity: bgGlowOpacity,
          },
        ]}
      />

      {/* Звёздное небо */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {stars.map((st) => (
          <Star
            key={st.id}
            x={st.x}
            y={st.y}
            size={st.size}
            delay={st.delay}
            duration={st.duration}
            minOpacity={st.minOpacity}
            maxOpacity={st.maxOpacity}
            color={st.color}
          />
        ))}
      </View>

      {/* Большое пульсирующее свечение в правом верхнем углу */}
      {raysActive && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.haloOrb,
            {
              opacity: haloOpacity,
              transform: [{ scale: haloScale }],
            },
          ]}
        />
      )}

      {/* Основное кольцо лучей */}
      {raysActive && (
        <RayRing
          count={24}
          baseLength={148}
          alternateLength={96}
          thickness={5}
          colorPrimary="rgba(255, 183, 3, 0.22)"
          colorSecondary="rgba(251, 146, 60, 0.16)"
          rotation={rayPrimaryRotate}
          radiusOffset={78}
        />
      )}

      {/* Второе тонкое кольцо лучей (контр-вращение) */}
      {raysActive && (
        <RayRing
          count={16}
          baseLength={118}
          alternateLength={74}
          thickness={3}
          colorPrimary="rgba(255, 224, 138, 0.16)"
          colorSecondary="rgba(255, 183, 3, 0.12)"
          rotation={raySecondaryRotate}
          radiusOffset={64}
        />
      )}

      {/* Летящие искры / угольки */}
      {raysActive && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {embers.map((em) => (
            <EmberParticle
              key={em.id}
              x={em.x}
              y={em.y}
              size={em.size}
              delay={em.delay}
              duration={em.duration}
              travelX={em.tx}
              travelY={em.ty}
            />
          ))}
        </View>
      )}

      {/* Само многослойное золотое солнце */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.sunWrap,
          {
            opacity: sunIntroOpacity,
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
        <View style={styles.sunAuraOuter} />
        <View style={styles.sunAuraMiddle} />
        <Animated.View
          style={[
            styles.sunCoronaRing,
            {
              opacity: coronaOpacity,
              transform: [{ scale: coronaScale }],
            },
          ]}
        />
        <View style={styles.sunOuter}>
          <View style={styles.sunMiddle}>
            <View style={styles.sunInner}>
              <View style={styles.sunCore} />
              {/* Блик сверху-слева для объёма */}
              <View style={styles.sunSpecular} />
            </View>
          </View>
        </View>
      </Animated.View>

      {/* Центральный блок: логотип, подпись, полоска загрузки */}
      {centerVisible && (
        <View pointerEvents="box-none" style={styles.centerOverlay}>
          <Animated.View
            style={[
              styles.centerContent,
              {
                opacity: logoOpacity,
                transform: [
                  { translateY: centerTranslateY },
                  { scale: logoScale },
                ],
              },
            ]}
          >
            <View style={styles.brandBadge}>
              <View style={styles.brandDot} />
              <Text style={styles.brandBadgeText}>PULSEBOX STUDIO</Text>
            </View>

            <View style={styles.titleRow}>
              <Text style={styles.clapperEmoji}>🎬</Text>
              <Text style={styles.brandTitle}>PulseBox</Text>
            </View>

            <Animated.View
              style={[
                styles.goldDivider,
                {
                  transform: [{ scaleX: lineScaleX }],
                },
              ]}
            />

            <Text style={styles.brandSubtitle}>Твой личный видео-эфир</Text>

            <View style={styles.featureChipsRow}>
              <View style={styles.featureChip}>
                <Text style={styles.featureChipText}>▶ Эфиры по расписанию</Text>
              </View>
              <View style={styles.featureChip}>
                <Text style={styles.featureChipText}>⏸ Пауза с места</Text>
              </View>
            </View>

            {/* Статус загрузки + полоска прогресса */}
            <View style={styles.loaderBox}>
              <View style={styles.loaderTextRow}>
                <Text style={styles.loaderText}>{statusText}</Text>
                <View style={styles.dotsRow}>
                  <Animated.View
                    style={[styles.loaderDot, { opacity: dotsOpacity1 }]}
                  />
                  <Animated.View
                    style={[styles.loaderDot, { opacity: dotsOpacity2 }]}
                  />
                  <Animated.View
                    style={[styles.loaderDot, { opacity: dotsOpacity1 }]}
                  />
                </View>
              </View>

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
                      transform: [{ translateX: slideTranslateX }],
                    },
                  ]}
                />
              </View>
            </View>
          </Animated.View>
        </View>
      )}

      {/* Кнопка "Пропустить" */}
      {canSkip && (
        <TouchableOpacity
          style={styles.skipButton}
          activeOpacity={0.75}
          onPress={finishSplash}
        >
          <Text style={styles.skipButtonText}>Пропустить →</Text>
        </TouchableOpacity>
      )}

      {/* Низняя декоративная подпись */}
      <View pointerEvents="none" style={styles.footerNote}>
        <Text style={styles.footerNoteText}>
          Сделано для личных трансляций • PulseBox
        </Text>
      </View>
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
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },

  bgBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#070A12',
  },

  bgGlowTopRight: {
    position: 'absolute',
    top: -180,
    right: -180,
    width: 460,
    height: 460,
    borderRadius: 230,
    backgroundColor: 'rgba(255, 183, 3, 0.08)',
  },

  bgGlowBottomLeft: {
    position: 'absolute',
    bottom: -200,
    left: -180,
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
  },

  star: {
    position: 'absolute',
  },

  // --- Солнце ---
  sunWrap: {
    position: 'absolute',
    width: 86,
    height: 86,
    alignItems: 'center',
    justifyContent: 'center',
    top: 0,
    left: 0,
  },

  sunAuraOuter: {
    position: 'absolute',
    width: 172,
    height: 172,
    borderRadius: 86,
    backgroundColor: 'rgba(251, 146, 60, 0.10)',
  },

  sunAuraMiddle: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: 'rgba(255, 183, 3, 0.18)',
  },

  sunCoronaRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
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
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFD166',
    alignItems: 'center',
    justifyContent: 'center',
  },

  sunCore: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFF3B0',
  },

  sunSpecular: {
    position: 'absolute',
    top: 5,
    left: 7,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },

  // --- Лучи ---
  haloOrb: {
    position: 'absolute',
    top: -110,
    right: -110,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(251, 146, 60, 0.28)',
  },

  rayRing: {
    position: 'absolute',
    top: -170,
    right: -170,
    width: 400,
    height: 400,
    alignItems: 'center',
    justifyContent: 'center',
  },

  rayItem: {
    position: 'absolute',
  },

  // --- Искры ---
  ember: {
    position: 'absolute',
    backgroundColor: '#FFD166',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 6,
  },

  // --- Центральный контент ---
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },

  centerContent: {
    alignItems: 'center',
    maxWidth: 440,
    width: '100%',
  },

  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 183, 3, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 183, 3, 0.42)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    marginBottom: 20,
  },

  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFB703',
    marginRight: 8,
  },

  brandBadgeText: {
    color: '#FFD166',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  clapperEmoji: {
    fontSize: 38,
    marginRight: 10,
  },

  brandTitle: {
    fontSize: 46,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.6,
    textShadowColor: 'rgba(255, 183, 3, 0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 16,
  },

  goldDivider: {
    width: 150,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FFB703',
    marginTop: 12,
    marginBottom: 14,
  },

  brandSubtitle: {
    fontSize: 17,
    color: '#CBD5E1',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 18,
  },

  featureChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 28,
  },

  featureChip: {
    backgroundColor: '#12192B',
    borderWidth: 1,
    borderColor: '#243255',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },

  featureChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },

  // --- Загрузка ---
  loaderBox: {
    width: '100%',
    maxWidth: 300,
    alignItems: 'center',
  },

  loaderTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },

  loaderText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
  },

  dotsRow: {
    flexDirection: 'row',
    marginLeft: 6,
    alignItems: 'center',
    gap: 4,
  },

  loaderDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFB703',
  },

  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: 4,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#243255',
  },

  progressFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFB703',
    borderRadius: 4,
  },

  progressShine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 90,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },

  // --- Кнопка пропуска ---
  skipButton: {
    position: 'absolute',
    top: 46,
    right: 18,
    backgroundColor: 'rgba(18, 25, 43, 0.85)',
    borderWidth: 1,
    borderColor: '#243255',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },

  skipButtonText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },

  // --- Нижняя подпись ---
  footerNote: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    alignItems: 'center',
  },

  footerNoteText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
});
