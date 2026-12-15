import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { setSetting } from '../data/db';

export const palettes = {
  light: { bg: '#f7f4ef', card: '#ffffff', ink: '#14201f', mute: '#5d6967', line: '#e4ded5', teal: '#0f4c4a', strip: '#1f2a29' },
  dark: { bg: '#121a19', card: '#1b2524', ink: '#eef2f0', mute: '#9aa8a5', line: '#26312f', teal: '#5fc4b8', strip: '#1f2a29' },
};
export const accent = { coral: '#e4572e', ok: '#22a55a', now: '#f59e0b', late: '#e5484d', gold: '#f2b134' };
export type Palette = typeof palettes.light;

interface Ctx {
  c: Palette;
  dark: boolean;
  toggle: () => void;
}
const ThemeCtx = createContext<Ctx>({ c: palettes.light, dark: false, toggle: () => {} });

export function ThemeProvider({ forced, children }: { forced: 'light' | 'dark' | null; children: React.ReactNode }) {
  const sys = useColorScheme();
  const dark = forced ? forced === 'dark' : sys === 'dark';
  const value = useMemo<Ctx>(
    () => ({ c: dark ? palettes.dark : palettes.light, dark, toggle: () => setSetting('theme', dark ? 'light' : 'dark') }),
    [dark],
  );
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);
