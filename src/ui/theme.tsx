import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import { setSetting } from '../data/db';
import { reduceMotion } from './motion';

export const palettes = {
  light: { bg: '#f7f4ef', card: '#ffffff', ink: '#14201f', mute: '#5d6967', line: '#e4ded5', teal: '#0f4c4a', strip: '#1f2a29' },
  dark: { bg: '#121a19', card: '#1b2524', ink: '#eef2f0', mute: '#9aa8a5', line: '#26312f', teal: '#5fc4b8', strip: '#1f2a29' },
};
export const accent = { coral: '#e4572e', ok: '#22a55a', now: '#f59e0b', late: '#e5484d', gold: '#f2b134' };
export type Palette = typeof palettes.light;

interface Ctx {
  c: Palette;
  dark: boolean;
  /** Switch theme; with an origin (window x/y of the sun/moon button) the new colour spreads out from it. */
  toggle: (origin?: { x: number; y: number }) => void;
}
const ThemeCtx = createContext<Ctx>({ c: palettes.light, dark: false, toggle: () => {} });

export function ThemeProvider({ forced, children }: { forced: 'light' | 'dark' | null; children: React.ReactNode }) {
  const sys = useColorScheme();
  const dark = forced ? forced === 'dark' : sys === 'dark';
  const { width, height } = useWindowDimensions();
  const [wipe, setWipe] = useState<{ x: number; y: number; r: number; color: string } | null>(null);
  const scale = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);

  const toggle = useCallback(
    (origin?: { x: number; y: number }) => {
      const next = dark ? 'light' : 'dark';
      if (!origin || reduceMotion()) return setSetting('theme', next);
      if (busy.current) return;
      busy.current = true;
      const r = Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y)) + 8;
      setWipe({ ...origin, r, color: palettes[next].bg });
      scale.setValue(0.01);
      fade.setValue(1);
      // 1) the new background grows out of the button, 2) the theme flips under it, 3) it fades to show the new look.
      Animated.timing(scale, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => {
        setSetting('theme', next);
        setTimeout(() => {
          Animated.timing(fade, { toValue: 0, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
            setWipe(null);
            busy.current = false;
          });
        }, 60);
      });
    },
    [dark, width, height, scale, fade],
  );

  const value = useMemo<Ctx>(() => ({ c: dark ? palettes.dark : palettes.light, dark, toggle }), [dark, toggle]);
  return (
    <ThemeCtx.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {wipe ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
            <Animated.View
              style={{
                position: 'absolute',
                left: wipe.x - wipe.r,
                top: wipe.y - wipe.r,
                width: wipe.r * 2,
                height: wipe.r * 2,
                borderRadius: wipe.r,
                backgroundColor: wipe.color,
                opacity: fade,
                transform: [{ scale }],
              }}
            />
          </View>
        ) : null}
      </View>
    </ThemeCtx.Provider>
  );
}
export const useTheme = () => useContext(ThemeCtx);
