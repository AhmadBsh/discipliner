import { dayKey, fmtIn, fmtTime, minutesOf } from '../dates';
import { suggestPlan, urgency } from '../planner';
import { blockAt, blocks, nextPrayer, prayerDay, prayerDayKey, prayerStatus, prayerTimes, windowEnd } from '../prayer';
import { layoutDay, nowAndNext } from '../schedule';
import { disciplineScore } from '../score';
import { buildSchedule, DEFAULT_NOTI } from '../notifyPlan';
import { quoteFor, QUOTES } from '../quotes';
import type { Task } from '../types';
import { changePoints, leftText, statusAt, viewAt } from '../liveStatus';

const day = new Date(2026, 11, 15, 12, 0);
const T = prayerTimes(day);
const B = blocks(T, 23 * 60 + 30);
let nid = 1;
const task = (p: Partial<Task>): Task => ({
  id: nid++, title: 't', area: 'work', orgId: null, priority: 2, minutes: 30, due: null,
  planDate: '2026-12-15', block: 'fajr', startMin: null, remind: true, doneAt: null, createdAt: '', ...p,
});

describe('prayer times (Damascus, 15 Dec 2026)', () => {
  test('are in a plausible order and range', () => {
    expect(fmtTime(T.fajr)).toMatch(/^5:\d\d AM$/);
    expect(fmtTime(T.dhuhr)).toMatch(/^12:\d\d PM$/);
    expect(T.fajr < T.sunrise && T.sunrise < T.dhuhr && T.dhuhr < T.asr && T.asr < T.maghrib && T.maghrib < T.isha).toBe(true);
  });
  test('status colours follow the windows', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
    expect(prayerStatus(T, 'dhuhr', false, at(10))).toBe('soon');
    expect(prayerStatus(T, 'dhuhr', false, at(13))).toBe('now');
    expect(prayerStatus(T, 'dhuhr', false, at(16))).toBe('late');
    expect(prayerStatus(T, 'dhuhr', true, at(16))).toBe('ok');
    expect(prayerStatus(T, 'fajr', false, at(8))).toBe('late'); // after sunrise
    expect(prayerStatus(T, 'isha', false, at(23, 50))).toBe('now');
  });
  test('next prayer rolls to tomorrow after Isha', () => {
    expect(nextPrayer(new Date(2026, 11, 15, 23, 0)).tomorrow).toBe(true);
    expect(nextPrayer(new Date(2026, 11, 15, 13, 0)).key).toBe('asr');
  });
  test('blockAt finds the block of a fixed time', () => {
    expect(blockAt(T, 17 * 60)).toBe('asr');
    expect(blockAt(T, 9 * 60)).toBe('fajr');
  });
});

describe('layout and now/next', () => {
  test('flowing tasks follow each other and skip fixed ones', () => {
    const a = task({ minutes: 30 });
    const fixed = task({ startMin: B[0].start + 30, minutes: 30 });
    const b = task({ minutes: 30 });
    const slots = layoutDay([a, fixed, b], B);
    const sa = slots.find((s) => s.task === a)!;
    const sb = slots.find((s) => s.task === b)!;
    expect(sa.start).toBe(B[0].start);
    expect(sb.start).toBeGreaterThanOrEqual(fixed.startMin! + 30);
    const nn = nowAndNext(slots, B[0].start + 5);
    expect(nn.current?.task).toBe(a);
  });
});

describe('suggestPlan', () => {
  test('puts urgent tasks first and respects area preferences and room', () => {
    const today = '2026-12-15';
    const urgent = task({ area: 'free', priority: 1, due: today, planDate: null, block: null, minutes: 60 });
    const study = task({ area: 'study', planDate: null, block: null, minutes: 60 });
    const huge = task({ area: 'work', planDate: null, block: null, minutes: 2000 });
    const r = suggestPlan([urgent, study, huge], B, 6 * 60, today);
    expect(r.assignments.find((x) => x.taskId === urgent.id)?.block).toBe('asr');
    expect(r.assignments.find((x) => x.taskId === study.id)?.block).toBe('dhuhr');
    expect(r.leftOver).toContain(huge.id);
    expect(urgency(urgent, today)).toBeGreaterThan(urgency(study, today));
  });
  test('ignores past time when the day is under way', () => {
    const r = suggestPlan([task({ planDate: null, block: null })], B, minutesOf(T.dhuhr) + 30, '2026-12-15');
    expect(r.load.fajr.capacity).toBe(0);
    expect(r.assignments[0].block).not.toBe('fajr');
  });
});

describe('score', () => {
  test('weights prayers 50, tasks 30, habits 20', () => {
    expect(disciplineScore({ prayersDone: 5, tasksPlanned: 4, tasksDone: 4, habitsTotal: 4, habitsDone: 4 })).toBe(100);
    expect(disciplineScore({ prayersDone: 5, tasksPlanned: 4, tasksDone: 0, habitsTotal: 4, habitsDone: 0 })).toBe(50);
    expect(disciplineScore({ prayersDone: 5, tasksPlanned: 0, tasksDone: 0, habitsTotal: 0, habitsDone: 0 })).toBe(100);
  });
});

describe('notifications', () => {
  test('schedules prayer, task and review alerts in the future only', () => {
    const now = new Date(2026, 11, 15, 6, 0);
    const days = [prayerTimes(now), prayerTimes(new Date(2026, 11, 16, 12))];
    const t1 = task({ title: 'Fix APIs', remind: true });
    const t2 = task({ title: 'Quiet', remind: false });
    const list = buildSchedule({ now, days, settings: DEFAULT_NOTI, todaySlots: layoutDay([t1, t2], B), prayedToday: {}, habitsOpen: 2, orgName: () => null });
    expect(list.every((n) => n.at > now)).toBe(true);
    expect(list.some((n) => n.title === 'Time to start: Fix APIs')).toBe(true);
    expect(list.some((n) => n.title.includes('Quiet'))).toBe(false);
    expect(list.filter((n) => n.kind === 'prayerAdhan').length).toBe(9) // today's Fajr already passed at 6:00;
    const off = buildSchedule({ now, days, settings: { ...DEFAULT_NOTI, prayerAdhan: false }, todaySlots: [], prayedToday: {}, habitsOpen: 0, orgName: () => null });
    expect(off.some((n) => n.kind === 'prayerAdhan')).toBe(false);
    const custom = buildSchedule({ now, days, settings: { ...DEFAULT_NOTI, endMin: { ...DEFAULT_NOTI.endMin, dhuhr: 30 } }, todaySlots: [], prayedToday: {}, habitsOpen: 0, orgName: () => null });
    const dh = custom.find((n) => n.key === 'pe-dhuhr')!;
    expect(days[0].asr.getTime() - dh.at.getTime()).toBe(30 * 60e3);
    const prayed = buildSchedule({ now, days, settings: DEFAULT_NOTI, todaySlots: [], prayedToday: { dhuhr: true }, habitsOpen: 0, orgName: () => null });
    expect(prayed.some((n) => n.key === 'pe-dhuhr')).toBe(false);
  });
});

describe('misc', () => {
  test('dates and quotes', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(fmtIn(125)).toBe('2 h 5 min');
    expect(quoteFor('fajr', 0)).toBe(QUOTES[5].ar);
    expect(quoteFor('fajr', 4)).toBe(QUOTES[5].ar);
  });
});

describe('live status', () => {
  const day = new Date(2026, 11, 16, 9, 0);
  const t = prayerTimes(day);
  const task = (id: number, title: string, startMin: number, minutes: number): any => ({ id, title, area: 'work', orgId: null, priority: 2, minutes, due: null, planDate: '2026-12-16', block: 'fajr', startMin, remind: true, doneAt: null, createdAt: 0 });
  const slots = [
    { task: task(1, 'Fix APIs', 9 * 60, 60), start: 9 * 60, end: 10 * 60 },
    { task: task(2, 'Client call', 11 * 60, 30), start: 11 * 60, end: 11 * 60 + 30 },
  ];
  it('shows now, next and the next prayer', () => {
    const s = statusAt(new Date(2026, 11, 16, 9, 30), t, slots, {});
    expect(s.title).toBe('Now: Fix APIs');
    expect(s.next).toBe('Next: Client call at 11:00 AM');
    expect(s.nextShort).toBe('Next: Client call');
    expect(s.prayer).toBe('Dhuhr');
    expect(s.prayerAt).toEqual(t.dhuhr);
  });
  it('says to pray when a prayer is due and no task is running, until it is ticked', () => {
    const at = new Date(t.dhuhr.getTime() + 5 * 60e3);
    expect(statusAt(at, t, slots, {}).title).toBe('Now: Pray Dhuhr');
    expect(statusAt(at, t, slots, { dhuhr: true })).toMatchObject({ title: 'Now: Free time', next: 'Next: Nothing planned' });
  });
  it('keeps a running task as Now even when a prayer is due', () => {
    const start = t.dhuhr.getHours() * 60 + t.dhuhr.getMinutes();
    const v = viewAt(new Date(t.dhuhr.getTime() + 5 * 60e3), t, [{ task: task(3, 'Lunch', start, 30), start, end: start + 30 }], {});
    expect(v.now.kind).toBe('task');
  });
  it('turns to Fajr when the next prayer day begins', () => {
    const fajr = prayerTimes(new Date(2026, 11, 17)).fajr;
    expect(statusAt(fajr, t, slots, {})).toMatchObject({ title: 'Now: Pray Fajr', prayer: 'Dhuhr' });
  });
  it('counts down to the prayer', () => {
    const p = { name: 'Dhuhr', at: new Date(2026, 11, 16, 12, 0) };
    const left = (h: number, m: number, sec = 0) => leftText(new Date(2026, 11, 16, h, m, sec), p);
    expect(left(10, 30)).toBe('1:30h left for Dhuhr');
    expect(left(10, 30, 1)).toBe('1:30h left for Dhuhr');
    expect(left(10, 55)).toBe('1:05h left for Dhuhr');
    expect(left(11, 0)).toBe('1:00h left for Dhuhr');
    expect(left(11, 15)).toBe('45 min left for Dhuhr');
    expect(left(11, 59, 30)).toBe('1 min left for Dhuhr');
    expect(left(12, 0)).toBe('Time for Dhuhr');
  });
  it('lists future change points in order without duplicates', () => {
    const pts = changePoints(new Date(2026, 11, 16, 9, 30), t, slots).map((d) => d.getTime());
    expect(pts).toEqual([...new Set(pts)].sort((a, b) => a - b));
    expect(pts).toContain(new Date(2026, 11, 16, 10, 0).getTime());
    expect(pts).toContain(new Date(2026, 11, 16, 11, 0).getTime());
    expect(pts).not.toContain(new Date(2026, 11, 16, 9, 0).getTime());
  });
});

describe('prayer day (Fajr to Fajr)', () => {
  it('stays on the previous day after midnight until Fajr', () => {
    const late = new Date(2026, 11, 17, 1, 30);
    expect(prayerDayKey(late)).toBe('2026-12-16');
    expect(prayerDay(late).getDate()).toBe(16);
    const t = prayerTimes(prayerDay(late));
    const nextFajr = prayerTimes(new Date(2026, 11, 17)).fajr;
    expect(prayerStatus(t, 'isha', false, late, nextFajr)).toBe('now');
    expect(windowEnd(t, 'isha', nextFajr)).toEqual(nextFajr);
  });
  it('starts the new day at Fajr', () => {
    const fajr = prayerTimes(new Date(2026, 11, 17)).fajr;
    expect(prayerDayKey(new Date(fajr.getTime() - 60e3))).toBe('2026-12-16');
    expect(prayerDayKey(new Date(fajr.getTime() + 60e3))).toBe('2026-12-17');
  });
});
