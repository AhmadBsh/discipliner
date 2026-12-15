import { dayKey, minutesOf } from '../domain/dates';
import { blocks, nextPrayer, prayerStatus, prayerTimes, type Block, type DayTimes } from '../domain/prayer';
import { layoutDay, nowAndNext, type Slot } from '../domain/schedule';
import { disciplineScore } from '../domain/score';
import type { Habit, Org, PrayerKey, PrayerStatus, Task } from '../domain/types';
import { PRAYERS } from '../domain/types';
import { getSettings, listHabits, listOrgs, listTasks, prayedOn, saveScore, type Settings } from './db';

export interface TodayState {
  now: Date;
  day: string;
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
  const day = dayKey(now);
  const settings = getSettings();
  const times = prayerTimes(now);
  const bl = blocks(times, settings.bedtimeMin);
  const tasks = listTasks(day);
  const planned = tasks.filter((t) => t.planDate === day && t.block);
  const slots = layoutDay(planned, bl);
  const { current, next } = nowAndNext(slots, minutesOf(now));
  const prayed = prayedOn(day);
  const status = {} as Record<PrayerKey, PrayerStatus>;
  for (const p of PRAYERS) status[p.key] = prayerStatus(times, p.key, !!prayed[p.key], now);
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
    now, day, times, blocks: bl, tasks, slots,
    unplanned: tasks.filter((t) => !t.doneAt && !(t.planDate === day && t.block)),
    current, next, nextPrayer: nextPrayer(now), prayed, status, habits, orgs: listOrgs(), score, settings,
  };
}

export function orgName(orgs: Org[], id: number | null): string | null {
  return id == null ? null : orgs.find((o) => o.id === id)?.name ?? null;
}
