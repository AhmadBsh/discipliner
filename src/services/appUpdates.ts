import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Updates from 'expo-updates';

/** Where updates live: the same Worker as the Claude connector (see server/src/updates.ts). */
const UPDATES_BASE = 'https://discipliner-connector.ahmadbsh.workers.dev/updates';

export interface ApkInfo {
  versionCode: number;
  versionName: string;
  size: number;
  notes?: string;
}

/** Downloads a new JS version if there is one. True = ready, applied by restartWithUpdate() or the next launch. */
export async function fetchJsUpdate(): Promise<boolean> {
  if (__DEV__ || !Updates.isEnabled) return false;
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return false;
    const got = await Updates.fetchUpdateAsync();
    return got.isNew;
  } catch {
    return false;
  }
}

export function restartWithUpdate() {
  void Updates.reloadAsync();
}

/** A newer full APK (Android-level change), or null. */
export async function checkApk(): Promise<ApkInfo | null> {
  try {
    const r = await fetch(`${UPDATES_BASE}/apk.json`, { headers: { 'cache-control': 'no-cache' } });
    const info = (await r.json()) as ApkInfo | null;
    const mine = Number(Application.nativeBuildVersion ?? 0);
    return info && info.versionCode > mine ? info : null;
  } catch {
    return null;
  }
}

/** Downloads the APK and opens Android's installer (first time, Android asks to allow installs from Discipliner). */
export async function installApk(onProgress: (fraction: number) => void): Promise<void> {
  const target = `${FileSystem.cacheDirectory}Discipliner-update.apk`;
  await FileSystem.deleteAsync(target, { idempotent: true });
  const dl = FileSystem.createDownloadResumable(`${UPDATES_BASE}/discipliner.apk`, target, {}, (p) => {
    if (p.totalBytesExpectedToWrite > 0) onProgress(p.totalBytesWritten / p.totalBytesExpectedToWrite);
  });
  const res = await dl.downloadAsync();
  if (!res || res.status !== 200) throw new Error('Download failed');
  const uri = await FileSystem.getContentUriAsync(res.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri,
    flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    type: 'application/vnd.android.package-archive',
  });
}

export const appVersionLabel = () => `${Application.nativeApplicationVersion ?? '?'} (${Application.nativeBuildVersion ?? '?'})${Updates.updateId ? ' · update ' + Updates.updateId.slice(0, 8) : ''}`;
