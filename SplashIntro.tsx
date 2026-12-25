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
// Капля, которая отрывается от солнца и падает вниз
// ============================================================
function FallingGoldenDrop({
  startX,
  startY,
  delay,
  duration,
  fallDistance,
  size,
}: {
  startX: number;
  startY: number;
  delay: number;
  duration: number;
  fallDistance: number;
  size: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.in(Easing.quad),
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

  const translateY = anim.interpolate({
    inputRange: [0, 0.12, 0.85, 1],
    outputRange: [0, 4, fallDistance * 0.78, fallDistance],
  });

  const opacity = anim.interpolate({
    inputRange: [0, 0.08, 0.75, 1],
    outputRange: [0, 1, 0.85, 0],
  });

  const scaleY = anim.interpolate({
    inputRange: [0, 0.15, 0.55, 0.9, 1],
    outputRange: [0.4, 1.25, 1.55, 1.1, 0.5],
  });

  const scaleX = anim.interpolate({
    inputRange: [0, 0.15, 0.55, 0.9, 1],
    outputRange: [0.4, 0.9, 0.75, 0.85, 0.4],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.dropWrap,
        {
          left: startX,
          top: startY,
          opacity,
          transform: [{ translateY }, { scaleX }, { scaleY }],
        },
      ]}
    >
      <View
        style={[
          styles.dropBody,
          {
            width: size,
            height: size * 1.45,
            borderRadius: size * 0.75,
          },
        ]}
      >
        <View style={styles.dropHighlight} />
      </View>
    </Animated.View>
  );
}

// ============================================================
// Кольцо лучей
// ============================================================
function RayRing({
  count,
  longLen,
  shortLen,
  longW,
  shortW,
  colorLong,
  colorShort,
  rotation,
  radiusOffset,
}: {
  count: number;
  longLen: number;
  shortLen: number;
  longW: number;
  shortW: number;
  colorLong: string;
  colorShort: string;
  rotation: any;
  radiusOffset: number;
}) {
  const rays = useMemo(() => Array.from({ length: count }), [count]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.rayRing,
        { transform: [{ rotate: rotation }] },
      ]}
    >
      {rays.map((_, i) => {
        const isLong = i % 2 === 0;
        const angle = i * (360 / count);
        const height = isLong ? longLen : shortLen;
        const width = isLong ? longW : shortW;
        return (
          <View
            key={i}
            style={[
              styles.rayItem,
              {
                width,
                height,
                backgroundColor: isLong ? colorLong : colorShort,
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
// Мерцающая звезда на фоне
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
  }, [pulse, delay, duration]);

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [minOpacity, maxOpacity],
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
        },
      ]}
    />
  );
}

// ============================================================
// Главный компонент заставки
// ============================================================
export default function SplashIntro({ isReady, onComplete }: SplashIntroProps) {
  const { width, height } = useWindowDimensions();

  const [raysOn, setRaysOn] = useState(false);
  const [dripsOn, setDripsOn] = useState(false);
  const [titleOn, setTitleOn] = useState(false);

  const screenOpacity = useRef(new Animated.Value(1)).current;

  // Солнце
  const sunX = useRef(new Animated.Value(24)).current;
  const sunY = useRef(new Animated.Value(height - 140)).current;
  const sunScale = useRef(new Animated.Value(0.82)).current;
  const sunStretchX = useRef(new Animated.Value(1)).current;
  const sunStretchY = useRef(new Animated.Value(1)).current;
  const sunOpacity = useRef(new Animated.Value(0)).current;

  // Жидкий блик/капля на нижней кромке солнца
  const bottomDropScaleY = useRef(new Animated.Value(0.4)).current;
  const bottomDropOpacity = useRef(new Animated.Value(0.85)).current;

  // Лучи и свечение
  const raysOpacity = useRef(new Animated.Value(0)).current;
  const rotateA = useRef(new Animated.Value(0)).current;
  const rotateB = useRef(new Animated.Value(0)).current;
  const rotateC = useRef(new Animated.Value(0)).current;
  const haloPulse = useRef(new Animated.Value(0)).current;

  // Заголовок
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(16)).current;
  const lineScaleX = useRef(new Animated.Value(0)).current;

  const startedRef = useRef(false);
  const finishedRef = useRef(false);
  const mountedRef = useRef(true);
  const startTimeRef = useRef(Date.now());

  // Звёзды
  const stars = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 36; i++) {
      const nx = ((i * 43 + 19) % 100) / 100;
      const ny = ((i * 61 + 29) % 100) / 100;
      const layer = i % 3;
      arr.push({
        id: i,
        x: nx * width,
        y: ny * height,
        size: layer === 0 ? 2 : layer === 1 ? 3 : 4,
        delay: (i % 6) * 300,
        duration: layer === 0 ? 2200 : layer === 1 ? 1800 : 1400,
        minOpacity: layer === 0 ? 0.18 : 0.3,
        maxOpacity: layer === 0 ? 0.45 : 0.85,
        color: layer === 2 ? '#FFE08A' : i % 2 === 0 ? '#BAE6FD' : '#FFFFFF',
      });
    }
    return arr;
  }, [width, height]);

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;

    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      if (mountedRef.current) onComplete();
    });
  }

  useEffect(() => {
    mountedRef.current = true;
    startTimeRef.current = Date.now();
    if (startedRef.current) return;
    startedRef.current = true;

    const sunSize = 92;
    const leftX = 24;
    const rightX = Math.max(leftX + 80, width - sunSize - 24);
    const topY = 82;
    const bottomY = Math.max(topY + 80, height - sunSize - 140);

    Animated.timing(sunOpacity, {
      toValue: 1,
      duration: 480,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    const moveTo = (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      duration: number
    ) => {
      const half = duration / 2;
      const midX = (fromX + toX) / 2;
      const midY = Math.min(fromY, toY) - 20;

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
        // Лёгкое сжатие/растяжение как у жидкого шарика
        Animated.sequence([
          Animated.timing(sunStretchX, {
            toValue: 1.08,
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
            toValue: 0.94,
            duration: half * 0.6,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(sunStretchY, {
            toValue: 1.06,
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

    const path = Animated.sequence([
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: leftX,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: bottomY,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1,
          duration: 450,
          easing: Easing.out(Easing.back(1.1)),
          useNativeDriver: false,
        }),
      ]),
      Animated.delay(200),
      moveTo(leftX, bottomY, leftX, topY, 1350),
      moveTo(leftX, topY, rightX, topY, 1350),
      moveTo(rightX, topY, rightX, bottomY, 1350),
      moveTo(rightX, bottomY, leftX, bottomY, 1350),
      // Финальный уход наполовину за экран в правый верхний угол
      Animated.parallel([
        Animated.timing(sunX, {
          toValue: width - 46,
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunY, {
          toValue: -34,
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(sunScale, {
          toValue: 1.18,
          duration: 1500,
          easing: Easing.out(Easing.back(1.15)),
          useNativeDriver: false,
        }),
      ]),
    ]);

    path.start(() => {
      if (!mountedRef.current) return;

      setRaysOn(true);
      setDripsOn(true);
      setTitleOn(true);

      Animated.timing(raysOpacity, {
        toValue: 1,
        duration: 800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();

      Animated.loop(
        Animated.timing(rotateA, {
          toValue: 1,
          duration: 42000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.timing(rotateB, {
          toValue: -1,
          duration: 58000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.timing(rotateC, {
          toValue: 1,
          duration: 76000,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      ).start();

      Animated.loop(
        Animated.sequence([
          Animated.timing(haloPulse, {
            toValue: 1,
            duration: 3000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(haloPulse, {
            toValue: 0,
            duration: 3000,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
        ])
      ).start();

      // Живая капля на нижней кромке солнца (растягивается и втягивается)
      Animated.loop(
        Animated.sequence([
          Animated.timing(bottomDropScaleY, {
            toValue: 1.5,
            duration: 900,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(bottomDropScaleY, {
            toValue: 0.45,
            duration: 650,
            easing: Easing.in(Easing.quad),
            useNativeDriver: false,
          }),
        ])
      ).start();

      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: 800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(lineScaleX, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    });

    return () => {
      mountedRef.current = false;
    };
  }, [width, height]);

  useEffect(() => {
    if (!isReady || finishedRef.current) return;

    const minMs = 6800; // даём красиво пройти всему пути + каплям
    const elapsed = Date.now() - startTimeRef.current;
    const wait = Math.max(0, minMs - elapsed);

    const t = setTimeout(() => {
      if (!mountedRef.current || finishedRef.current) return;
      finish();
    }, wait);

    return () => clearTimeout(t);
  }, [isReady]);

  const rotA = rotateA.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const rotB = rotateB.interpolate({
    inputRange: [-1, 0],
    outputRange: ['-360deg', '0deg'],
  });
  const rotC = rotateC.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const haloScale = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.12],
  });
  const haloOpacity = haloPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.24, 0.44],
  });
  const lineInterp = lineScaleX.interpolate({
    inputRange: [0, 1],
    outputRange: [0.1, 1],
  });

  // Координаты падающих капель (падают из-под солнца в правом верхнем углу)
  const dropBaseX = width - 46 + 38;
  const dropBaseY = -34 + 84;

  return (
    <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
      <View style={styles.bg} />

      {/* Звёзды */}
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
          />
        ))}
      </View>

      {/* Свечение в правом верхнем углу */}
      {raysOn && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.topHalo,
            { opacity: haloOpacity, transform: [{ scale: haloScale }] },
          ]}
        />
      )}

      {/* Лучи */}
      {raysOn && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 1 }]}>
          <Animated.View style={{ opacity: raysOpacity }}>
            <RayRing
              count={26}
              longLen={162}
              shortLen={100}
              longW={5}
              shortW={3}
              colorLong="rgba(255, 196, 0, 0.24)"
              colorShort="rgba(251, 146, 60, 0.16)"
              rotation={rotA}
              radiusOffset={84}
            />
            <RayRing
              count={16}
              longLen={128}
              shortLen={78}
              longW={3.5}
              shortW={2.5}
              colorLong="rgba(255, 224, 138, 0.18)"
              colorShort="rgba(255, 183, 3, 0.12)"
              rotation={rotB}
              radiusOffset={66}
            />
            <RayRing
              count={10}
              longLen={205}
              shortLen={148}
              longW={7}
              shortW={4}
              colorLong="rgba(251, 146, 60, 0.08)"
              colorShort="rgba(255, 209, 102, 0.06)"
              rotation={rotC}
              radiusOffset={90}
            />
          </Animated.View>
        </View>
      )}

      {/* Падающие золотые капли */}
      {dripsOn && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <FallingGoldenDrop
            startX={dropBaseX}
            startY={dropBaseY}
            delay={0}
            duration={2100}
            fallDistance={height * 0.85}
            size={10}
          />
          <FallingGoldenDrop
            startX={dropBaseX - 14}
            startY={dropBaseY - 4}
            delay={650}
            duration={2400}
            fallDistance={height * 0.9}
            size={8}
          />
          <FallingGoldenDrop
            startX={dropBaseX + 8}
            startY={dropBaseY}
            delay={1250}
            duration={2250}
            fallDistance={height * 0.82}
            size={9}
          />
          <FallingGoldenDrop
            startX={dropBaseX - 6}
            startY={dropBaseY + 4}
            delay={1850}
            duration={2500}
            fallDistance={height * 0.88}
            size={7}
          />
          <FallingGoldenDrop
            startX={dropBaseX - 20}
            startY={dropBaseY}
            delay={2450}
            duration={2300}
            fallDistance={height * 0.86}
            size={8}
          />
          <FallingGoldenDrop
            startX={dropBaseX + 2}
            startY={dropBaseY + 2}
            delay={3050}
            duration={2450}
            fallDistance={height * 0.92}
            size={9}
          />
        </View>
      )}

      {/* Объёмное солнце */}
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
        {/* Внешние ауры */}
        <View style={styles.auraOuter} />
        <View style={styles.auraMiddle} />
        <View style={styles.auraInner} />

        {/* Основной шар */}
        <View style={styles.sunSphere}>
          {/* Внутренние слои объёма */}
          <View style={styles.sunShadeBottom} />
          <View style={styles.sunShadeRight} />
          <View style={styles.sunLightTopLeft} />
          <View style={styles.sunLightCore} />

          {/* Глянцевый блик */}
          <View style={styles.glossOval} />
          <View style={styles.glossDot} />

          {/* Отражённый тёплый свет снизу-справа */}
          <View style={styles.bounceLight} />

          {/* Тёмная тонкая кромка */}
          <View style={styles.sphereRim} />
        </View>

        {/* Жидкая капля-нарост снизу солнца */}
        {raysOn && (
          <Animated.View
            style={[
              styles.bottomDropWrap,
              {
                opacity: bottomDropOpacity,
                transform: [{ scaleY: bottomDropScaleY }],
              },
            ]}
          >
            <View style={styles.bottomDropBody}>
              <View style={styles.dropHighlight} />
            </View>
          </Animated.View>
        )}
      </Animated.View>

      {/* Только чистое название */}
      {titleOn && (
        <View pointerEvents="none" style={styles.centerBox}>
          <Animated.View
            style={{
              opacity: titleOpacity,
              transform: [{ translateY: titleTranslateY }],
              alignItems: 'center',
            }}
          >
            <Text style={styles.title}>🎬 PulseBox</Text>
            <Animated.View
              style={[styles.goldLine, { transform: [{ scaleX: lineInterp }] }]}
            />
          </Animated.View>
        </View>
      )}
    </Animated.View>
  );
}

// ============================================================
// СТИЛИ
// ============================================================
const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#070A12',
    overflow: 'hidden',
    zIndex: 50,
  },
  bg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#070A12',
  },

  star: {
    position: 'absolute',
  },

  topHalo: {
    position: 'absolute',
    top: -140,
    right: -140,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(255, 183, 3, 0.24)',
  },

  rayRing: {
    position: 'absolute',
    top: -200,
    right: -200,
    width: 480,
    height: 480,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rayItem: {
    position: 'absolute',
  },

  // --- Солнце ---
  sunWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },

  auraOuter: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(251, 146, 60, 0.08)',
  },
  auraMiddle: {
    position: 'absolute',
    width: 158,
    height: 158,
    borderRadius: 79,
    backgroundColor: 'rgba(255, 183, 3, 0.14)',
  },
  auraInner: {
    position: 'absolute',
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: 'rgba(255, 209, 102, 0.22)',
  },

  sunSphere: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#FFC300',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 26,
    elevation: 18,
  },

  sunShadeBottom: {
    position: 'absolute',
    bottom: -12,
    width: 92,
    height: 64,
    borderRadius: 46,
    backgroundColor: 'rgba(234, 88, 12, 0.36)',
  },
  sunShadeRight: {
    position: 'absolute',
    right: -14,
    width: 54,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(217, 119, 6, 0.24)',
  },
  sunLightTopLeft: {
    position: 'absolute',
    top: 6,
    left: 8,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFDD55',
  },
  sunLightCore: {
    position: 'absolute',
    top: 12,
    left: 14,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFF099',
  },

  glossOval: {
    position: 'absolute',
    top: 12,
    left: 15,
    width: 34,
    height: 19,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    transform: [{ rotate: '-24deg' }],
  },
  glossDot: {
    position: 'absolute',
    top: 10,
    left: 13,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#FFFFFF',
    opacity: 0.95,
  },
  bounceLight: {
    position: 'absolute',
    bottom: 12,
    right: 15,
    width: 16,
    height: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 245, 180, 0.55)',
    transform: [{ rotate: '25deg' }],
  },
  sphereRim: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2.5,
    borderColor: 'rgba(180, 83, 9, 0.28)',
  },

  // Капля на нижней кромке солнца
  bottomDropWrap: {
    position: 'absolute',
    bottom: -10,
    alignItems: 'center',
    justifyContent: 'center',
    transformOrigin: 'top center',
  },
  bottomDropBody: {
    width: 15,
    height: 21,
    borderRadius: 10,
    backgroundColor: '#FFB703',
    borderWidth: 1,
    borderColor: 'rgba(234, 88, 12, 0.35)',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 8,
  },

  // Летящие вниз капли
  dropWrap: {
    position: 'absolute',
  },
  dropBody: {
    backgroundColor: '#FFC61A',
    borderWidth: 1,
    borderColor: 'rgba(251, 146, 60, 0.55)',
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 8,
    elevation: 7,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  dropHighlight: {
    width: 3.5,
    height: 6,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
    marginLeft: 2,
  },

  // Заголовок
  centerBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(255, 183, 3, 0.38)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 18,
  },
  goldLine: {
    marginTop: 14,
    width: 134,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FFB703',
  },
});
