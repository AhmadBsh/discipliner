export type AreaKey = 'work' | 'study' | 'free' | 'pers' | 'fian';
export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type Priority = 1 | 2 | 3; // 1 = high

export const AREAS: Record<AreaKey, { name: string; color: string; icon: string }> = {
  work: { name: 'Work', color: '#2f6fde', icon: 'W' },
  study: { name: 'Study', color: '#8a4fd8', icon: 'S' },
  free: { name: 'Freelancing', color: '#e08a12', icon: 'F' },
  pers: { name: 'Personal', color: '#1d9a6c', icon: 'P' },
  fian: { name: '2ta 🧸🧡', color: '#d6457a', icon: '🧸' },
};
export const AREA_KEYS = Object.keys(AREAS) as AreaKey[];

/** Areas whose tasks belong to an organisation (company or client). */
export const ORG_WORD: Partial<Record<AreaKey, { one: string; many: string }>> = {
  work: { one: 'company', many: 'companies' },
  free: { one: 'client', many: 'clients' },
};

export const PRAYERS: { key: PrayerKey; name: string }[] = [
  { key: 'fajr', name: 'Fajr' },
  { key: 'dhuhr', name: 'Dhuhr' },
  { key: 'asr', name: 'Asr' },
  { key: 'maghrib', name: 'Maghrib' },
  { key: 'isha', name: 'Isha' },
];

export interface Org {
  id: number;
  area: AreaKey;
  name: string;
}

export interface Task {
  id: number;
  title: string;
  area: AreaKey;
  orgId: number | null;
  priority: Priority;
  /** Planned length in minutes. */
  minutes: number;
  /** Due date YYYY-MM-DD, or null. */
  due: string | null;
  /** Day the task is planned for, YYYY-MM-DD, or null when unplanned. */
  planDate: string | null;
  /** Block (after which prayer) on planDate. */
  block: PrayerKey | null;
  /** Fixed start, minutes after local midnight, or null to flow in its block. */
  startMin: number | null;
  /** Reminder when the task starts. */
  remind: boolean;
  doneAt: string | null;
  createdAt: string;
}

export interface Habit {
  id: number;
  title: string;
}

export type PrayerStatus = 'ok' | 'now' | 'late' | 'soon';
