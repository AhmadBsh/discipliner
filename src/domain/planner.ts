import { parseDay } from './dates';
import type { Block } from './prayer';
import type { AreaKey, PrayerKey, Task } from './types';

/** Preferred blocks per area, best first. */
export const AREA_PREF: Record<AreaKey, PrayerKey[]> = {
  work: ['fajr', 'dhuhr', 'asr'],
  study: ['dhuhr', 'asr', 'fajr'],
  free: ['asr', 'maghrib', 'dhuhr'],
  pers: ['maghrib', 'fajr', 'isha'],
  fian: ['isha', 'maghrib'],
};

/** Share of a block's time we plan, leaving slack for life. */
export const UTILISATION = 0.8;

export interface PlanAssignment {
  taskId: number;
  block: PrayerKey;
}

export interface PlanResult {
  assignments: PlanAssignment[];
  /** Open tasks that did not fit today. */
  leftOver: number[];
  /** Minutes free and planned per block. */
  load: Record<PrayerKey, { capacity: number; used: number }>;
}

export function urgency(t: Task, today: string): number {
  let s = t.priority === 1 ? 30 : t.priority === 2 ? 20 : 10;
  if (t.due) {
    const days = Math.round((parseDay(t.due).getTime() - parseDay(today).getTime()) / 864e5);
    if (days < 0) s += 40;
    else if (days === 0) s += 30;
    else if (days === 1) s += 15;
    else if (days <= 3) s += 8;
  }
  return s;
}

/**
 * Suggest a plan for today: every open task that is not already pinned to
 * today gets the best block that still has room, most urgent first.
 * Tasks with a fixed time today are kept and use up their block's room.
 */
export function suggestPlan(tasks: Task[], blocks: Block[], nowMin: number, today: string): PlanResult {
  const load = {} as PlanResult['load'];
  for (const b of blocks) {
    const from = Math.max(b.start, nowMin);
    load[b.key] = { capacity: Math.max(0, Math.floor((b.end - from) * UTILISATION)), used: 0 };
  }
  const open = tasks.filter((t) => !t.doneAt);
  const pinned = open.filter((t) => t.planDate === today && t.startMin != null && t.block);
  for (const t of pinned) if (load[t.block as PrayerKey]) load[t.block as PrayerKey].used += t.minutes;

  const rest = open
    .filter((t) => !pinned.includes(t))
    .sort((a, b) => urgency(b, today) - urgency(a, today) || a.minutes - b.minutes || a.id - b.id);

  const order = blocks.map((b) => b.key);
  const assignments: PlanAssignment[] = [];
  const leftOver: number[] = [];
  for (const t of rest) {
    const prefs = AREA_PREF[t.area];
    const candidates = [...prefs, ...order.filter((k) => !prefs.includes(k))];
    const pick = candidates.find((k) => load[k] && load[k].capacity - load[k].used >= t.minutes);
    if (pick) {
      load[pick].used += t.minutes;
      assignments.push({ taskId: t.id, block: pick });
    } else leftOver.push(t.id);
  }
  return { assignments, leftOver, load };
}
