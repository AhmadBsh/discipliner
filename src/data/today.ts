import { addDays, dayKey } from '../domain/dates';
import { blocks, dayMinutes, nextPrayer, prayerDay, prayerStatus, prayerTimes, windowEnd, type Block, type DayTimes } from '../domain/prayer';
import { layoutDay, nowAndNext, type Slot } from '../domain/schedule';
import { disciplineScore } from '../domain/score';
import type { Habit, Org, PrayerKey, PrayerStatus, Task } from '../domain/types';
import { PRAYERS } from '../domain/types';
import { getSettings, listHabits, listOrgs, listTasks, prayedOn, saveScore, type Settings } from './db';

export interface TodayState {
  now: Date;
  /** The prayer day (Fajr to next Fajr), as YYYY-MM-DD. */
  day: string;
  /** Midnight that starts the prayer day. */
  dayDate: Date;
  /** Minutes since dayDate; above 1440 after midnight, before Fajr. */
  nowMin: number;
  /** Next day's Fajr, when Isha's time ends. */
  nextFajr: Date;
  times: DayTimes;
  blocks: Block[];
  tasks: Task[];
  slots: Slot[];
  /** Open tasks not planned for today (new or carried over). */
  unplanned: Task[];
  current?: Slot;
  next?: Slot;
  nextPrayer: ReturnType<typeof nextPrayer>;
  prayed: Partial<Record<PrayerKey, boolean>>;
  status: Record<PrayerKey, PrayerStatus>;
  habits: (Habit & { done: boolean })[];
  orgs: Org[];
  score: number;
  settings: Settings;
}

/** Everything the Today screen and the widget show, read fresh from the database. */
export function readToday(now = new Date()): TodayState {
  const dayDate = prayerDay(now);
  const day = dayKey(dayDate);
  const settings = getSettings();
  const times = prayerTimes(dayDate);
  const nextFajr = prayerTimes(addDays(dayDate, 1)).fajr;
  const nowMin = dayMinutes(now, dayDate);
  const bl = blocks(times, settings.bedtimeMin);
  const tasks = listTasks(day);
  const planned = tasks.filter((t) => t.planDate === day && t.block);
  const slots = layoutDay(planned, bl);
  const { current, next } = nowAndNext(slots, nowMin);
  const prayed = prayedOn(day);
  const status = {} as Record<PrayerKey, PrayerStatus>;
  for (const p of PRAYERS) status[p.key] = prayerStatus(times, p.key, !!prayed[p.key], now, nextFajr);
  const habits = listHabits();
  const score = disciplineScore({
    prayersDone: Object.values(prayed).filter(Boolean).length,
    tasksPlanned: planned.length,
    tasksDone: planned.filter((t) => t.doneAt).length,
    habitsTotal: habits.length,
    habitsDone: habits.filter((h) => h.done).length,
  });
  saveScore(day, score);
  return {
    now, day, dayDate, nowMin, nextFajr, times, blocks: bl, tasks, slots,
    unplanned: tasks.filter((t) => !t.doneAt && !(t.planDate === day && t.block)),
    current, next, nextPrayer: nextPrayer(now), prayed, status, habits, orgs: listOrgs(), score, settings,
  };
}

export function orgName(orgs: Org[], id: number | null): string | null {
  return id == null ? null : orgs.find((o) => o.id === id)?.name ?? null;
}
