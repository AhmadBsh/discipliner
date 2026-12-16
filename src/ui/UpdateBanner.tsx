import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { checkApk, fetchJsUpdate, installApk, restartWithUpdate, type ApkInfo } from '../services/appUpdates';
import { accent } from './theme';

/** A slim bar at the top when a new version is ready: "Restart" for app updates, "Install" for full APKs. */
export function UpdateBanner() {
  const [jsReady, setJsReady] = useState(false);
  const [apk, setApk] = useState<ApkInfo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const check = async () => {
      setApk(await checkApk());
      if (await fetchJsUpdate()) setJsReady(true);
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void check());
    return () => sub.remove();
  }, []);

  if (!apk && !jsReady) return null;
  const isApk = !!apk;
  const label = isApk
    ? progress != null
      ? `Downloading update… ${Math.round(progress * 100)}%`
      : err || `Discipliner ${apk!.versionName} is ready${apk!.notes ? ': ' + apk!.notes : ''}`
    : 'A new version is ready';
  const action = isApk ? (progress != null ? '' : 'Install') : 'Restart';
  const onPress = async () => {
    if (!isApk) return restartWithUpdate();
    if (progress != null) return;
    setErr('');
    setProgress(0);
    try {
      await installApk(setProgress);
    } catch {
      setErr("Couldn't download the update. Tap to try again.");
    } finally {
      setProgress(null);
    }
  };
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ backgroundColor: accent.coral, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10 }}>
      <Ionicons name={isApk ? 'download-outline' : 'sparkles-outline'} size={18} color="#fff" />
      <Text style={{ color: '#fff', fontWeight: '700', flex: 1, marginLeft: 8 }} numberOfLines={2}>{label}</Text>
      {action ? (
        <View style={{ backgroundColor: 'rgba(255,255,255,.25)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>{action}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
