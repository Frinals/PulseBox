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

export default function SplashIntro({ isReady, onComplete }: SplashIntroProps) {
  const { height } = useWindowDimensions();

  const dropY = useRef(new Animated.Value(-140)).current;
  const dropScaleX = useRef(new Animated.Value(1)).current;
  const dropScaleY = useRef(new Animated.Value(1)).current;
  const dropOpacity = useRef(new Animated.Value(1)).current;
  const containerOpacity = useRef(new Animated.Value(1)).current;

  const doneRef = useRef(false);
  const readyRef = useRef(isReady);
  readyRef.current = isReady;

  useEffect(() => {
    const floorY = height * 0.68;

    const singleDrop = () =>
      Animated.sequence([
        // Подготовка к падению сверху
        Animated.parallel([
          Animated.timing(dropY, {
            toValue: -110,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleX, {
            toValue: 0.92,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleY, {
            toValue: 1.12,
            duration: 0,
            useNativeDriver: false,
          }),
          Animated.timing(dropOpacity, {
            toValue: 1,
            duration: 0,
            useNativeDriver: false,
          }),
        ]),

        // Само падение с ускорением
        Animated.timing(dropY, {
          toValue: floorY,
          duration: 780,
          easing: Easing.in(Easing.quad),
          useNativeDriver: false,
        }),

        // Удар о низ: капля расплющивается и тает
        Animated.parallel([
          Animated.timing(dropScaleX, {
            toValue: 1.75,
            duration: 150,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(dropScaleY, {
            toValue: 0.25,
            duration: 150,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(dropOpacity, {
            toValue: 0,
            duration: 170,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
        ]),
      ]);

    const threeDrops = Animated.sequence([
      singleDrop(),
      singleDrop(),
      singleDrop(),
    ]);

    threeDrops.start(() => {
      // После 3-го падения плавно гасим заставку
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(() => {
        if (!doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
      });
    });

    // Страховка: если через 6 секунд что-то зависло — всё равно открываем приложение
    const safety = setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        onComplete();
      }
    }, 6000);

    return () => clearTimeout(safety);
  }, [height]);

  return (
    <Animated.View style={[styles.container, { opacity: containerOpacity }]}>
      <Animated.View
        style={[
          styles.drop,
          {
            opacity: dropOpacity,
            transform: [
              { translateY: dropY },
              { scaleX: dropScaleX },
              { scaleY: dropScaleY },
            ],
          },
        ]}
      >
        <View style={styles.dropBody}>
          <View style={styles.dropHighlight} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    alignItems: 'center',
    zIndex: 50,
    overflow: 'hidden',
  },

  drop: {
    position: 'absolute',
    top: 0,
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Форма капли: квадрат со скруглёнными углами, один угол острый,
  // повёрнут так, чтобы острый кончик смотрел вверх
  dropBody: {
    width: 44,
    height: 44,
    backgroundColor: '#FFC400',
    borderRadius: 22,
    borderTopRightRadius: 3,
    transform: [{ rotate: '-45deg' }],
    shadowColor: '#FFB703',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 18,
    elevation: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Белый блик для объёма
  dropHighlight: {
    width: 11,
    height: 15,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    transform: [{ rotate: '45deg' }, { translateX: -6 }, { translateY: -6 }],
  },
});
