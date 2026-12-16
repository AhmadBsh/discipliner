import { addDays, atMinutes, fmtTime } from './dates';
import { dayMinutes, nextPrayer, prayerStatus, prayerTimes, windowEnd, type DayTimes } from './prayer';
import { nowAndNext, type Slot } from './schedule';
import type { PrayerKey } from './types';
import { PRAYERS } from './types';

const midnightOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface StatusPoint {
  at: Date;
  title: string;
  body: string;
}

/** Moments today (and up to tomorrow's Fajr) when what the widget and status line show changes. */
export function changePoints(now: Date, times: DayTimes, slots: Slot[]): Date[] {
  const day = midnightOf(times.fajr);
  const tomorrow = prayerTimes(addDays(day, 1));
  // the prayer day ends at tomorrow's Fajr, which starts the next day
  const pts: Date[] = [times.fajr, times.sunrise, times.dhuhr, times.asr, times.maghrib, times.isha, tomorrow.fajr, tomorrow.sunrise];
  for (const s of slots) {
    if (s.task.doneAt) continue;
    pts.push(atMinutes(day, s.start), atMinutes(day, s.end));
  }
  const seen = new Set<number>();
  return pts
    .filter((d) => d.getTime() > now.getTime())
    .map((d) => new Date(Math.floor(d.getTime() / 60000) * 60000))
    .filter((d) => (seen.has(d.getTime()) ? false : (seen.add(d.getTime()), true)))
    .sort((a, b) => a.getTime() - b.getTime())
    .slice(0, 40);
}

/** The one-glance status line for a moment, assuming nothing else gets ticked before then. */
export function statusAt(at: Date, times: DayTimes, slots: Slot[], prayed: Partial<Record<PrayerKey, boolean>>, score: number): { title: string; body: string } {
  const day = midnightOf(times.fajr);
  const nextFajr = prayerTimes(addDays(day, 1)).fajr;
  const sameDay = at < nextFajr;
  const { current, next } = sameDay ? nowAndNext(slots, dayMinutes(at, day)) : {};
  const title = current ? `Now: ${current.task.title} · till ${fmtTime(current.end)}` : next ? 'Free time' : 'Nothing planned';
  const parts: string[] = [];
  const due = sameDay ? PRAYERS.find((p) => prayerStatus(times, p.key, !!prayed[p.key], at, nextFajr) === 'now') : undefined;
  if (due) parts.push(`Pray ${due.name} before ${fmtTime(windowEnd(times, due.key, nextFajr))}`);
  if (next) parts.push(`Next: ${next.task.title} at ${fmtTime(next.start)}`);
  const np = nextPrayer(at);
  parts.push(`${np.name} ${fmtTime(np.at)}`);
  parts.push(`Score ${score}`);
  return { title, body: parts.join(' · ') };
}

export function statusPlan(now: Date, times: DayTimes, slots: Slot[], prayed: Partial<Record<PrayerKey, boolean>>, score: number): { current: { title: string; body: string }; points: StatusPoint[] } {
  return {
    current: statusAt(now, times, slots, prayed, score),
    points: changePoints(now, times, slots).map((at) => ({ at, ...statusAt(at, times, slots, prayed, score) })),
  };
}
