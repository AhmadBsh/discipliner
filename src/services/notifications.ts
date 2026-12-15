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
      const t = r.trigger as { value?: number; date?: number | string } | null;
      const ms = typeof t?.value === 'number' ? t.value : t?.date != null ? new Date(t.date).getTime() : NaN;
      return { title: r.content.title ?? '', at: new Date(ms) };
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

export async function reschedule() {
  if (running) return rescheduleSoon(1000);
  running = true;
  try {
    if (!(await hasPermission())) return;
    await ensureChannels();
    const now = new Date();
    const st = readToday(now);
    const days = Array.from({ length: DAYS_AHEAD }, (_, i) => (i === 0 ? st.times : prayerTimes(addDays(now, i))));
    const list = buildSchedule({
      now,
      days,
      settings: st.settings.noti,
      todaySlots: st.slots,
      prayedToday: st.prayed,
      habitsOpen: st.habits.filter((h) => !h.done).length,
      orgName: (id) => orgName(st.orgs, id),
    });
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const n of list) {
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
