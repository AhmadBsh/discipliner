import { addDays, dayKey, fmtTime, minutesOf, parseDay } from '../../src/domain/dates';
import { blockAt, prayerTimes, type DayTimes } from '../../src/domain/prayer';
import type { PrayerKey } from '../../src/domain/types';
import { PRAYERS } from '../../src/domain/types';

/** Damascus is UTC+3 all year (no DST since 2022). */
const OFFSET_MIN = 180;

/**
 * The app's date helpers read local time. Workers run in UTC, so we shift instants into a
 * "Damascus wall clock" Date whose local getters show Damascus time, whatever the host zone is.
 */
export const toWall = (d: Date) => new Date(d.getTime() + (OFFSET_MIN + d.getTimezoneOffset()) * 60000);

export function nowWall(): Date {
  return toWall(new Date());
}

/** The prayer day runs Fajr to next Fajr: before Fajr it is still yesterday. */
export function todayKey(): string {
  const wall = nowWall();
  const cal = dayKey(wall);
  return wall < wallTimes(cal).fajr ? dayKey(addDays(parseDay(cal), -1)) : cal;
}

/** "today" | "tomorrow" | "YYYY-MM-DD" → day key. */
export function resolveDay(day: string | null | undefined): string | null {
  if (day == null || day === '') return null;
  const d = day.trim().toLowerCase();
  if (d === 'today') return todayKey();
  if (d === 'tomorrow') return dayKey(addDays(parseDay(todayKey()), 1));
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  throw new Error(`Day must be "today", "tomorrow" or YYYY-MM-DD, got "${day}"`);
}

export function wallTimes(day: string): DayTimes {
  const t = prayerTimes(parseDay(day));
  return { fajr: toWall(t.fajr), sunrise: toWall(t.sunrise), dhuhr: toWall(t.dhuhr), asr: toWall(t.asr), maghrib: toWall(t.maghrib), isha: toWall(t.isha) };
}

export function prayerList(day: string): Record<string, string> {
  const t = wallTimes(day);
  const out: Record<string, string> = {};
  for (const p of PRAYERS) out[p.name] = hhmm(minutesOf(t[p.key]));
  out.Sunrise = hhmm(minutesOf(t.sunrise));
  return out;
}

export function blockFor(day: string, startMin: number): PrayerKey {
  return blockAt(wallTimes(day), startMin);
}

/** "9:30", "09:30", "17:05", "5pm", "5:30 pm" → minutes after midnight. */
export function parseHHMM(s: string): number {
  const m = s.trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) throw new Error(`Start time must look like 09:30 or 17:00, got "${s}"`);
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) throw new Error(`Not a valid time: "${s}"`);
  return h * 60 + min;
}

export const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`;
export const pretty = (min: number) => fmtTime(min);
