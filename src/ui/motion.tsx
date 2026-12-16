import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, type StyleProp, type ViewStyle } from 'react-native';

/** Follows the phone's "Remove animations" setting so motion can be skipped. */
let reduce = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce = v)).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (reduce = v));
export const reduceMotion = () => reduce;

/** Lists grow, shrink and reorder smoothly on the next render. */
export function animateNextLayout() {
  if (reduce) return;
  LayoutAnimation.configureNext({
    duration: 240,
    create: { type: 'easeInEaseOut', property: 'opacity' },
    update: { type: 'easeInEaseOut' },
    delete: { type: 'easeInEaseOut', property: 'opacity' },
  });
}

/** Fades and lifts its children in whenever `k` changes (used for tab switches). */
export function FadeIn({ k, children, style }: { k: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [k, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={[{ flex: 1, opacity: v, transform: [{ translateY }] }, style]}>{children}</Animated.View>;
}

/** A springy scale "pop" each time `trigger` changes to a truthy new value. */
export function usePop(trigger: unknown, from = 0.7) {
  const v = useRef(new Animated.Value(1)).current;
  const prev = useRef(trigger);
  useEffect(() => {
    if (prev.current === trigger) return;
    prev.current = trigger;
    if (reduce || !trigger) return;
    v.setValue(from);
    Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [trigger, v, from]);
  return v;
}

/** A gentle repeating pulse while `on` is true (for "pray now"). */
export function usePulse(on: boolean) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on || reduce) {
      v.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return v;
}

/** A short side-to-side wiggle each time `trigger` turns true (bell switched on). */
export function useWiggle(trigger: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  const prev = useRef(trigger);
  useEffect(() => {
    const was = prev.current;
    prev.current = trigger;
    if (!trigger || was || reduce) return;
    v.setValue(0);
    Animated.sequence(
      [1, -1, 0.7, -0.7, 0].map((x) => Animated.timing(v, { toValue: x, duration: 70, useNativeDriver: true })),
    ).start();
  }, [trigger, v]);
  return v.interpolate({ inputRange: [-1, 1], outputRange: ['-18deg', '18deg'] });
}

/** A number that counts smoothly to its new value. */
export function useCountUp(value: number, ms = 600) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || reduce) {
      from.current = value;
      setShown(value);
      return;
    }
    const v = new Animated.Value(0);
    const id = v.addListener(({ value: p }) => setShown(Math.round(start + (value - start) * p)));
    Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
      from.current = value;
      setShown(value);
    });
    return () => {
      v.stopAnimation();
      v.removeListener(id);
      from.current = value;
    };
  }, [value, ms]);
  return shown;
}
