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
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Tasks and reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function hasPermission(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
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
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: n.channel },
      });
    }
  } catch (e) {
    console.warn('reschedule failed', e);
  } finally {
    running = false;
  }
}
