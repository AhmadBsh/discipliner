import { atMinutes, fmtTime } from './dates';
import type { DayTimes } from './prayer';
import { windowEnd } from './prayer';
import type { Slot } from './schedule';
import type { PrayerKey } from './types';

/** Minutes before, or null for no reminder, per prayer. */
export type PerPrayer = Record<PrayerKey, number | null>;
const every = (v: number | null): PerPrayer => ({ fajr: v, dhuhr: v, asr: v, maghrib: v, isha: v });
import { AREAS, PRAYERS } from './types';

export type NotiKind =
  | 'prayerBefore'
  | 'prayerAdhan'
  | 'prayerEnding'
  | 'morningPlan'
  | 'taskStart'
  | 'habitNudge'
  | 'checkIn'
  | 'eveningReview';

export const NOTI_LABELS: Record<NotiKind, { title: string; detail: string }> = {
  prayerBefore: { title: 'Before each prayer', detail: 'Set the minutes per prayer on the Prayers screen' },
  prayerAdhan: { title: 'Prayer time', detail: 'When each prayer time starts' },
  prayerEnding: { title: 'Prayer time ending', detail: "Before a prayer you haven't ticked runs out; set per prayer on the Prayers screen" },
  morningPlan: { title: 'Morning plan', detail: "After Fajr: today's tasks and habits" },
  taskStart: { title: 'Task reminders', detail: 'When a task with its bell on starts' },
  habitNudge: { title: 'Habit nudges', detail: '2 PM and 8 PM if habits are still open' },
  checkIn: { title: 'Check in with 2ta 🧸🧡', detail: 'After Isha' },
  eveningReview: { title: 'Evening review', detail: 'Tick off the day and move the rest' },
};

export type NotiSettings = Record<NotiKind, boolean> & { reviewMin: number; beforeMin: PerPrayer; endMin: PerPrayer };

export const DEFAULT_NOTI: NotiSettings = {
  prayerBefore: true,
  prayerAdhan: true,
  prayerEnding: true,
  morningPlan: true,
  taskStart: true,
  habitNudge: true,
  checkIn: true,
  eveningReview: true,
  reviewMin: 22 * 60 + 30,
  beforeMin: every(15),
  endMin: every(20),
};

export interface PlannedNoti {
  key: string;
  kind: NotiKind;
  title: string;
  body: string;
  at: Date;
  /** Prayer alerts use the high-priority channel. */
  channel: 'prayers' | 'reminders';
}

export interface ScheduleInput {
  now: Date;
  /** Prayer times for today and the following days (today first). */
  days: DayTimes[];
  settings: NotiSettings;
  todaySlots: Slot[];
  prayedToday: Partial<Record<PrayerKey, boolean>>;
  habitsOpen: number;
  orgName: (id: number | null) => string | null;
}

export function buildSchedule(inp: ScheduleInput): PlannedNoti[] {
  const { now, days, settings: s } = inp;
  const out: PlannedNoti[] = [];
  const add = (n: PlannedNoti) => {
    if (n.at > now) out.push(n);
  };
  days.forEach((t, i) => {
    for (const p of PRAYERS) {
      const bm = (s.beforeMin ?? DEFAULT_NOTI.beforeMin)[p.key];
      if (s.prayerBefore && bm)
        add({ key: `pb-${i}-${p.key}`, kind: 'prayerBefore', title: `${p.name} in ${bm} minutes`, body: `${p.name} is at ${fmtTime(t[p.key])}.`, at: new Date(t[p.key].getTime() - bm * 60e3), channel: 'prayers' });
      if (s.prayerAdhan)
        add({ key: `pa-${i}-${p.key}`, kind: 'prayerAdhan', title: `It's time for ${p.name}`, body: 'Tap to open Discipliner and tick it.', at: t[p.key], channel: 'prayers' });
    }
    if (s.eveningReview)
      add({ key: `er-${i}`, kind: 'eveningReview', title: 'Evening review', body: 'Two minutes: tick off what got done and move the rest to tomorrow.', at: atMinutes(t.fajr, s.reviewMin), channel: 'reminders' });
  });

  const t = days[0];
  if (!t) return out;
  if (s.prayerEnding)
    for (const p of PRAYERS) {
      const em = (s.endMin ?? DEFAULT_NOTI.endMin)[p.key];
      if (inp.prayedToday[p.key] || !em) continue;
      const end = windowEnd(t, p.key, days[1]?.fajr);
      add({ key: `pe-${p.key}`, kind: 'prayerEnding', title: `${p.name} time ends in ${em} minutes`, body: `Pray ${p.name} before ${fmtTime(end)}.`, at: new Date(end.getTime() - em * 60e3), channel: 'prayers' });
    }
  const open = inp.todaySlots.filter((x) => !x.task.doneAt);
  if (s.morningPlan) {
    const first = open[0];
    add({
      key: 'mp',
      kind: 'morningPlan',
      title: `Today: ${open.length} task${open.length === 1 ? '' : 's'}`,
      body: first ? `First up: ${first.task.title} at ${fmtTime(first.start)}.` : 'Nothing planned yet. Open Discipliner to plan your day.',
      at: new Date(t.fajr.getTime() + 20 * 60e3),
      channel: 'reminders',
    });
  }
  if (s.taskStart)
    for (const x of open) {
      if (!x.task.remind) continue;
      const org = inp.orgName(x.task.orgId);
      add({
        key: `ts-${x.task.id}`,
        kind: 'taskStart',
        title: `Time to start: ${x.task.title}`,
        body: `${AREAS[x.task.area].name}${org ? ' · ' + org : ''} · until ${fmtTime(x.end)}`,
        at: atMinutes(t.fajr, x.start),
        channel: 'reminders',
      });
    }
  if (s.habitNudge && inp.habitsOpen > 0)
    for (const m of [14 * 60, 20 * 60])
      add({ key: `hn-${m}`, kind: 'habitNudge', title: `${inp.habitsOpen} habit${inp.habitsOpen === 1 ? '' : 's'} left today`, body: 'Keep the streak going.', at: atMinutes(t.fajr, m), channel: 'reminders' });
  if (s.checkIn)
    add({ key: 'ci', kind: 'checkIn', title: 'Check in with 2ta 🧸🧡', body: 'A quick call or message goes a long way.', at: new Date(t.isha.getTime() + 45 * 60e3), channel: 'reminders' });
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
