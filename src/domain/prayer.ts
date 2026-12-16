import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { addDays, dayKey, minutesOf } from './dates';
import type { PrayerKey, PrayerStatus } from './types';
import { PRAYERS } from './types';

export const DAMASCUS = { lat: 33.5138, lng: 36.2765 };

export interface DayTimes {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
}

/** Prayer times for the calendar day of `date`, Egyptian method, Shafi'i Asr. */
export function prayerTimes(date: Date, loc = DAMASCUS): DayTimes {
  const params = CalculationMethod.Egyptian();
  params.madhab = Madhab.Shafi;
  const t = new PrayerTimes(new Coordinates(loc.lat, loc.lng), date, params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

/** When the window of a prayer ends: Fajr at sunrise, Isha at next Fajr, others at the next prayer. */
export function windowEnd(times: DayTimes, key: PrayerKey, nextDayFajr?: Date): Date {
  switch (key) {
    case 'fajr':
      return times.sunrise;
    case 'dhuhr':
      return times.asr;
    case 'asr':
      return times.maghrib;
    case 'maghrib':
      return times.isha;
    case 'isha':
      return nextDayFajr ?? new Date(times.fajr.getTime() + 24 * 3600e3);
  }
}

/** ok = prayed, now = in its time and not prayed, late = window passed, soon = not started. */
export function prayerStatus(times: DayTimes, key: PrayerKey, prayed: boolean, now: Date, nextDayFajr?: Date): PrayerStatus {
  if (prayed) return 'ok';
  if (now < times[key]) return 'soon';
  return now < windowEnd(times, key, nextDayFajr) ? 'now' : 'late';
}

/**
 * The prayer day runs from Fajr to the next Fajr (Isha can be prayed until then).
 * Before Fajr it is still the previous day. Returns that day's midnight.
 */
export function prayerDay(now: Date = new Date(), loc = DAMASCUS): Date {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return now < prayerTimes(now, loc).fajr ? addDays(midnight, -1) : midnight;
}
export function prayerDayKey(now: Date = new Date()): string {
  return dayKey(prayerDay(now));
}
/** Minutes since the prayer day's midnight; after midnight it keeps counting past 1440. */
export function dayMinutes(now: Date, day: Date): number {
  return (now.getTime() - day.getTime()) / 60000;
}

export function nextPrayer(now: Date, loc = DAMASCUS): { key: PrayerKey; name: string; at: Date; tomorrow: boolean } {
  const t = prayerTimes(now, loc);
  for (const p of PRAYERS) if (t[p.key] > now) return { ...p, at: t[p.key], tomorrow: false };
  const tm = prayerTimes(addDays(now, 1), loc);
  return { key: 'fajr', name: 'Fajr', at: tm.fajr, tomorrow: true };
}

export interface Block {
  key: PrayerKey;
  /** Minutes after midnight. */
  start: number;
  end: number;
}

/** Gap after the adhan before tasks begin, for the prayer itself. */
export const PRAYER_GAP_MIN = 15;

/** Blocks between prayers; the Isha block ends at bedtime (minutes after midnight). */
export function blocks(times: DayTimes, bedtimeMin: number): Block[] {
  const m = (d: Date) => minutesOf(d);
  return [
    { key: 'fajr', start: m(times.fajr) + PRAYER_GAP_MIN, end: m(times.dhuhr) },
    { key: 'dhuhr', start: m(times.dhuhr) + PRAYER_GAP_MIN, end: m(times.asr) },
    { key: 'asr', start: m(times.asr) + PRAYER_GAP_MIN, end: m(times.maghrib) },
    { key: 'maghrib', start: m(times.maghrib) + PRAYER_GAP_MIN, end: m(times.isha) },
    { key: 'isha', start: m(times.isha) + PRAYER_GAP_MIN, end: Math.max(bedtimeMin, m(times.isha) + 60) },
  ];
}

/** The block a fixed time falls in. */
export function blockAt(times: DayTimes, minute: number): PrayerKey {
  let k: PrayerKey = 'fajr';
  for (const p of PRAYERS) if (minutesOf(times[p.key]) <= minute) k = p.key;
  return k;
}
