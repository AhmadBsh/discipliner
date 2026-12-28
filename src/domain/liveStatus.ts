import { addDays, atMinutes, fmtTime } from './dates';
import { dayMinutes, nextPrayer, prayerStatus, prayerTimes, type DayTimes } from './prayer';
import { nowAndNext, type Slot } from './schedule';
import type { PrayerKey } from './types';
import { PRAYERS } from './types';

const midnightOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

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

/** What to do now, what comes after, and the prayer being counted down to. */
export interface NowView {
  now: { kind: 'task'; slot: Slot } | { kind: 'prayer'; key: PrayerKey; name: string } | { kind: 'free' };
  next?: Slot;
  prayer: { name: string; at: Date };
}

/** The view for a moment, assuming nothing else gets ticked before then. A task in progress wins over an unprayed prayer. */
export function viewAt(at: Date, times: DayTimes, slots: Slot[], prayed: Partial<Record<PrayerKey, boolean>>): NowView {
  const day = midnightOf(times.fajr);
  const tomorrow = prayerTimes(addDays(day, 1));
  const np = nextPrayer(at);
  const prayer = { name: np.name, at: np.at };
  if (at >= tomorrow.fajr) {
    // the next prayer day has begun: its tasks aren't loaded yet, but Fajr is due
    return { now: at < tomorrow.sunrise ? { kind: 'prayer', key: 'fajr', name: 'Fajr' } : { kind: 'free' }, prayer };
  }
  const { current, next } = nowAndNext(slots, dayMinutes(at, day));
  if (current) return { now: { kind: 'task', slot: current }, next, prayer };
  const due = PRAYERS.find((p) => prayerStatus(times, p.key, !!prayed[p.key], at, tomorrow.fajr) === 'now');
  return { now: due ? { kind: 'prayer', key: due.key, name: due.name } : { kind: 'free' }, next, prayer };
}

export function nowText(v: NowView): string {
  if (v.now.kind === 'task') return v.now.slot.task.title;
  return v.now.kind === 'prayer' ? `Pray ${v.now.name}` : 'Free time';
}

export function nextText(v: NowView): string {
  return v.next ? `${v.next.task.title} at ${fmtTime(v.next.start)}` : 'Nothing planned';
}

/** "1:30h left for Dhuhr", or "45 min left for Dhuhr" in the last hour. LiveStatus.kt has the same rule: keep them in step. */
export function leftText(at: Date, prayer: { name: string; at: Date }): string {
  const mins = Math.ceil((prayer.at.getTime() - at.getTime()) / 60000);
  if (mins <= 0) return `Time for ${prayer.name}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}h` : `${m} min`} left for ${prayer.name}`;
}

/** The sticky notification's text. Android adds the time left itself, so it stays right every minute. */
export interface StatusLine {
  title: string;
  next: string;
  /** Shorter next line for the collapsed notification, where the time left shares the row. */
  nextShort: string;
  prayer: string;
  prayerAt: Date;
}

const SHORT = 18;

export function statusAt(at: Date, times: DayTimes, slots: Slot[], prayed: Partial<Record<PrayerKey, boolean>>): StatusLine {
  const v = viewAt(at, times, slots, prayed);
  const t = v.next?.task.title ?? 'Nothing planned';
  return {
    title: `Now: ${nowText(v)}`,
    next: `Next: ${nextText(v)}`,
    nextShort: `Next: ${t.length > SHORT ? `${t.slice(0, SHORT - 1).trimEnd()}…` : t}`,
    prayer: v.prayer.name,
    prayerAt: v.prayer.at,
  };
}

export function statusPlan(now: Date, times: DayTimes, slots: Slot[], prayed: Partial<Record<PrayerKey, boolean>>): { current: StatusLine; points: (StatusLine & { at: Date })[] } {
  return {
    current: statusAt(now, times, slots, prayed),
    points: changePoints(now, times, slots).map((at) => ({ at, ...statusAt(at, times, slots, prayed) })),
  };
}
