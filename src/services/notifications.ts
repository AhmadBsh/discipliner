import { refreshLive } from './liveStatus';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { addDays } from '../domain/dates';
import { buildSchedule } from '../domain/notifyPlan';
import { prayerTimes } from '../domain/prayer';
import { readToday, orgName } from '../data/today';

const DAYS_AHEAD = 7;

export function setupNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

export async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('prayers', {
    name: 'Prayers',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 300, 200, 300],
    lightColor: '#22a55a',
  });
  // Android never raises a channel's importance after creation, so the old quiet channel is replaced.
  await Notifications.deleteNotificationChannelAsync('reminders').catch(() => {});
  await Notifications.setNotificationChannelAsync(REMINDERS, {
    name: 'Tasks and reminders',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250],
  });
}

const REMINDERS = 'reminders-high';
const channelFor = (c: string) => (c === 'reminders' ? REMINDERS : c);

export async function hasPermission(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

/** Android 12+ only delivers on time with exact alarms; without them reminders can come many minutes late. */
export async function exactAlarmsOk(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}
export async function askExactAlarms(): Promise<boolean> {
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** A test notification a few seconds from now, on the same path as real reminders. */
export async function sendTest(seconds = 10) {
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    identifier: 'test',
    content: { title: 'Discipliner test', body: 'Reminders are working.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + seconds * 1000), channelId: REMINDERS },
  });
}

/** The next few scheduled reminders, soonest first. */
export async function upcoming(n = 3): Promise<{ title: string; at: Date }[]> {
  const list = await Notifications.getAllScheduledNotificationsAsync();
  return list
    .map((r) => {
      return { title: r.content.title ?? '', at: new Date(triggerMs(r.trigger)) };
    })
    .filter((x) => !isNaN(x.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, n);
}

export async function askPermission(): Promise<boolean> {
  const p = await Notifications.requestPermissionsAsync();
  return p.granted;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

/** Rebuild every scheduled notification from current data. Debounced. */
export function rescheduleSoon(delay = 600) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void reschedule();
  }, delay);
}

const sig = (title: string | null | undefined, body: string | null | undefined, at: number) => `${title ?? ''}|${body ?? ''}|${Math.round(at / 1000)}`;
const triggerMs = (t: unknown): number => {
  const x = t as { value?: number; date?: number | string } | null;
  return typeof x?.value === 'number' ? x.value : x?.date != null ? new Date(x.date).getTime() : NaN;
};

export async function reschedule() {
  if (running) return rescheduleSoon(1000);
  running = true;
  try {
    const now = new Date();
    const st = readToday(now);
    refreshLive(st); // widget refresh points work even without notification permission
    if (!(await hasPermission())) return;
    await ensureChannels();
    const days = Array.from({ length: DAYS_AHEAD }, (_, i) => (i === 0 ? st.times : prayerTimes(addDays(st.dayDate, i))));
    const list = buildSchedule({
      now,
      days,
      settings: st.settings.noti,
      todaySlots: st.slots,
      prayedToday: st.prayed,
      habitsOpen: st.habits.filter((h) => !h.done).length,
      orgName: (id) => orgName(st.orgs, id),
    });
    // Only touch what changed: a full cancel-and-reschedule of ~50 alarms made widget taps feel stuck.
    const have = new Map<string, string>();
    for (const r of await Notifications.getAllScheduledNotificationsAsync()) have.set(r.identifier, sig(r.content.title, r.content.body, triggerMs(r.trigger)));
    const want = new Set(list.map((n) => n.key));
    for (const id of have.keys()) if (!want.has(id) && id !== 'test') await Notifications.cancelScheduledNotificationAsync(id);
    for (const n of list) {
      if (have.get(n.key) === sig(n.title, n.body, n.at.getTime())) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: n.key,
        content: { title: n.title, body: n.body, data: { kind: n.kind } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: channelFor(n.channel) },
      });
    }
  } catch (e) {
    console.warn('reschedule failed', e);
  } finally {
    running = false;
  }
}
