import * as SQLite from 'expo-sqlite';
import { prayerDayKey as dayKey } from '../domain/prayer';
import { DEFAULT_NOTI, type NotiSettings } from '../domain/notifyPlan';
import { DEFAULT_WIDGET, type WidgetPrefs } from '../widget/prefs';
import type { AreaKey, Habit, Org, PrayerKey, Priority, Task } from '../domain/types';

let _db: SQLite.SQLiteDatabase | null = null;

/** Opened lazily so the widget's background task and the app share one file. */
export function db(): SQLite.SQLiteDatabase {
  if (_db) return _db;
  _db = SQLite.openDatabaseSync('discipliner.db');
  migrate(_db);
  return _db;
}

function migrate(d: SQLite.SQLiteDatabase) {
  const v = d.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (v < 1) {
    d.execSync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS orgs (id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT NOT NULL, name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, area TEXT NOT NULL, org_id INTEGER,
        priority INTEGER NOT NULL DEFAULT 2, minutes INTEGER NOT NULL DEFAULT 30, due TEXT,
        plan_date TEXT, block TEXT, start_min INTEGER, remind INTEGER NOT NULL DEFAULT 1,
        done_at TEXT, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS habits (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS habit_log (habit_id INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY (habit_id, day));
      CREATE TABLE IF NOT EXISTS prayer_log (day TEXT NOT NULL, prayer TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (day, prayer));
      CREATE TABLE IF NOT EXISTS focus_log (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER, area TEXT NOT NULL, minutes REAL NOT NULL, day TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS daily_score (day TEXT PRIMARY KEY, score INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS tasks_plan ON tasks(plan_date);
    `);
    for (const t of ['Quran, 2 pages', 'Water, 8 cups', 'Sleep before midnight', 'Evening adhkar'])
      d.runSync('INSERT INTO habits (title) VALUES (?)', t);
    d.execSync('PRAGMA user_version = 1');
  }
  if (v < 2) {
    // Sync with the Claude connector: every task and org gets a stable uid, a change time and a dirty flag.
    // Triggers keep them current for all writes, except while the sync itself is applying server rows.
    const NOW = "CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)";
    d.execSync(`
      ALTER TABLE tasks ADD COLUMN uid TEXT;
      ALTER TABLE tasks ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE tasks ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE orgs ADD COLUMN uid TEXT;
      ALTER TABLE orgs ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE orgs ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
      UPDATE tasks SET uid = lower(hex(randomblob(8))), updated_at = ${NOW} WHERE uid IS NULL;
      UPDATE orgs SET uid = lower(hex(randomblob(8))), updated_at = ${NOW} WHERE uid IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS tasks_uid ON tasks(uid);
      CREATE UNIQUE INDEX IF NOT EXISTS orgs_uid ON orgs(uid);
      CREATE TABLE IF NOT EXISTS tombstones (kind TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, uid));
      CREATE TABLE IF NOT EXISTS sync_flag (applying INTEGER NOT NULL);
      INSERT INTO sync_flag (applying) VALUES (0);
      CREATE TRIGGER tasks_ins AFTER INSERT ON tasks WHEN (SELECT applying FROM sync_flag) = 0 BEGIN
        UPDATE tasks SET uid = COALESCE(NEW.uid, lower(hex(randomblob(8)))), updated_at = ${NOW}, dirty = 1 WHERE id = NEW.id; END;
      CREATE TRIGGER tasks_upd AFTER UPDATE OF title, area, org_id, priority, minutes, due, plan_date, block, start_min, remind, done_at ON tasks
        WHEN (SELECT applying FROM sync_flag) = 0 BEGIN UPDATE tasks SET updated_at = ${NOW}, dirty = 1 WHERE id = NEW.id; END;
      CREATE TRIGGER tasks_del AFTER DELETE ON tasks WHEN (SELECT applying FROM sync_flag) = 0 AND OLD.uid IS NOT NULL BEGIN
        INSERT OR REPLACE INTO tombstones (kind, uid, at) VALUES ('task', OLD.uid, ${NOW}); END;
      CREATE TRIGGER orgs_ins AFTER INSERT ON orgs WHEN (SELECT applying FROM sync_flag) = 0 BEGIN
        UPDATE orgs SET uid = COALESCE(NEW.uid, lower(hex(randomblob(8)))), updated_at = ${NOW}, dirty = 1 WHERE id = NEW.id; END;
      CREATE TRIGGER orgs_upd AFTER UPDATE OF area, name ON orgs WHEN (SELECT applying FROM sync_flag) = 0 BEGIN
        UPDATE orgs SET updated_at = ${NOW}, dirty = 1 WHERE id = NEW.id; END;
      CREATE TRIGGER orgs_del AFTER DELETE ON orgs WHEN (SELECT applying FROM sync_flag) = 0 AND OLD.uid IS NOT NULL BEGIN
        INSERT OR REPLACE INTO tombstones (kind, uid, at) VALUES ('org', OLD.uid, ${NOW}); END;
      PRAGMA user_version = 2;
    `);
  }
}

// ---------- change events ----------
type Listener = () => void;
const listeners = new Set<Listener>();
export function onChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
/** Tell every screen, the widget, alarms and the sync that data changed. */
export function changed() {
  listeners.forEach((f) => f());
}

// ---------- settings ----------
export interface Settings {
  theme: 'light' | 'dark' | null;
  noti: NotiSettings;
  bedtimeMin: number;
  hadithPopup: boolean;
  quoteCounters: Partial<Record<PrayerKey, number>>;
  widget: WidgetPrefs;
  /** Sticky "Now and next" notification. */
  liveStatus: boolean;
  /** Claude connector link (https://…/<secret>); null = not connected. */
  syncUrl: string | null;
  /** Last server revision pulled, and the last sync result for Settings. */
  syncRev: number;
  syncStatus: { at: string; ok: boolean; msg?: string } | null;
}
const DEFAULTS: Settings = { theme: null, noti: DEFAULT_NOTI, bedtimeMin: 23 * 60 + 30, hadithPopup: true, quoteCounters: {}, widget: DEFAULT_WIDGET, liveStatus: true, syncUrl: null, syncRev: 0, syncStatus: null };

export function getSettings(): Settings {
  const rows = db().getAllSync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: Settings = { ...DEFAULTS, noti: { ...DEFAULT_NOTI } };
  for (const r of rows) {
    try {
      const v = JSON.parse(r.value);
      if (r.key === 'noti') s.noti = { ...DEFAULT_NOTI, ...v, beforeMin: { ...DEFAULT_NOTI.beforeMin, ...v.beforeMin }, endMin: { ...DEFAULT_NOTI.endMin, ...v.endMin } };
      else if (r.key === 'widget') s.widget = { ...DEFAULT_WIDGET, ...v };
      else (s as any)[r.key] = v;
    } catch {}
  }
  return s;
}
export function setSetting<K extends keyof Settings>(key: K, value: Settings[K], silent = false) {
  db().runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, JSON.stringify(value));
  if (!silent) changed();
}

// ---------- orgs ----------
export function listOrgs(area?: AreaKey): Org[] {
  return area
    ? db().getAllSync<Org>('SELECT id, area, name FROM orgs WHERE area = ? ORDER BY name', area)
    : db().getAllSync<Org>('SELECT id, area, name FROM orgs ORDER BY name');
}
export function addOrg(area: AreaKey, name: string): number {
  const r = db().runSync('INSERT INTO orgs (area, name) VALUES (?, ?)', area, name.trim());
  changed();
  return Number(r.lastInsertRowId);
}
export function renameOrg(id: number, name: string) {
  db().runSync('UPDATE orgs SET name = ? WHERE id = ?', name.trim(), id);
  changed();
}
/** Deletes the company or client and its tasks. */
export function deleteOrg(id: number) {
  db().withTransactionSync(() => {
    db().runSync('DELETE FROM tasks WHERE org_id = ?', id);
    db().runSync('DELETE FROM orgs WHERE id = ?', id);
  });
  changed();
}

// ---------- tasks ----------
interface TaskRow {
  id: number; title: string; area: string; org_id: number | null; priority: number; minutes: number; due: string | null;
  plan_date: string | null; block: string | null; start_min: number | null; remind: number; done_at: string | null; created_at: string;
}
const toTask = (r: TaskRow): Task => ({
  id: r.id, title: r.title, area: r.area as AreaKey, orgId: r.org_id, priority: r.priority as Priority, minutes: r.minutes,
  due: r.due, planDate: r.plan_date, block: r.block as PrayerKey | null, startMin: r.start_min, remind: !!r.remind,
  doneAt: r.done_at, createdAt: r.created_at,
});

/** Tasks for a day plus every open task (unplanned or carried over). */
export function listTasks(today = dayKey()): Task[] {
  return db()
    .getAllSync<TaskRow>('SELECT * FROM tasks WHERE plan_date = ? OR done_at IS NULL ORDER BY id', today)
    .map(toTask);
}
export function getTask(id: number): Task | null {
  const r = db().getFirstSync<TaskRow>('SELECT * FROM tasks WHERE id = ?', id);
  return r ? toTask(r) : null;
}
export type TaskInput = Omit<Task, 'id' | 'createdAt' | 'doneAt'>;
export function addTask(t: TaskInput): number {
  const r = db().runSync(
    'INSERT INTO tasks (title, area, org_id, priority, minutes, due, plan_date, block, start_min, remind, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    t.title.trim(), t.area, t.orgId, t.priority, t.minutes, t.due, t.planDate, t.block, t.startMin, t.remind ? 1 : 0, new Date().toISOString(),
  );
  changed();
  return Number(r.lastInsertRowId);
}
export function updateTask(id: number, t: Partial<TaskInput>) {
  const cur = getTask(id);
  if (!cur) return;
  const n = { ...cur, ...t };
  db().runSync(
    'UPDATE tasks SET title=?, area=?, org_id=?, priority=?, minutes=?, due=?, plan_date=?, block=?, start_min=?, remind=? WHERE id=?',
    n.title.trim(), n.area, n.orgId, n.priority, n.minutes, n.due, n.planDate, n.block, n.startMin, n.remind ? 1 : 0, id,
  );
  changed();
}
export function deleteTask(id: number) {
  db().runSync('DELETE FROM tasks WHERE id = ?', id);
  changed();
}
export function toggleTask(id: number) {
  db().runSync("UPDATE tasks SET done_at = CASE WHEN done_at IS NULL THEN ? ELSE NULL END WHERE id = ?", new Date().toISOString(), id);
  changed();
}
export function applyPlan(today: string, assignments: { taskId: number; block: PrayerKey }[]) {
  db().withTransactionSync(() => {
    for (const a of assignments) db().runSync('UPDATE tasks SET plan_date = ?, block = ?, start_min = NULL WHERE id = ?', today, a.block, a.taskId);
  });
  changed();
}

// ---------- habits ----------
export function listHabits(): (Habit & { done: boolean })[] {
  return db()
    .getAllSync<{ id: number; title: string; done: number }>(
      'SELECT h.id, h.title, EXISTS(SELECT 1 FROM habit_log l WHERE l.habit_id = h.id AND l.day = ?) AS done FROM habits h WHERE h.active = 1 ORDER BY h.id',
      dayKey(),
    )
    .map((r) => ({ id: r.id, title: r.title, done: !!r.done }));
}
export function toggleHabit(id: number) {
  const day = dayKey();
  const r = db().runSync('DELETE FROM habit_log WHERE habit_id = ? AND day = ?', id, day);
  if (!r.changes) db().runSync('INSERT INTO habit_log (habit_id, day) VALUES (?, ?)', id, day);
  changed();
}
export function addHabit(title: string) {
  db().runSync('INSERT INTO habits (title) VALUES (?)', title.trim());
  changed();
}
export function removeHabit(id: number) {
  db().runSync('UPDATE habits SET active = 0 WHERE id = ?', id);
  changed();
}

// ---------- prayers ----------
export function prayedOn(day = dayKey()): Partial<Record<PrayerKey, boolean>> {
  const out: Partial<Record<PrayerKey, boolean>> = {};
  for (const r of db().getAllSync<{ prayer: string }>('SELECT prayer FROM prayer_log WHERE day = ?', day)) out[r.prayer as PrayerKey] = true;
  return out;
}
/** Returns true when the prayer is now marked prayed. */
export function togglePrayer(p: PrayerKey, day = dayKey()): boolean {
  const r = db().runSync('DELETE FROM prayer_log WHERE day = ? AND prayer = ?', day, p);
  let on = false;
  if (!r.changes) {
    db().runSync('INSERT INTO prayer_log (day, prayer, at) VALUES (?, ?, ?)', day, p, new Date().toISOString());
    on = true;
  }
  changed();
  return on;
}
export function prayerHistory(days: string[]): Record<string, Partial<Record<PrayerKey, boolean>>> {
  const out: Record<string, Partial<Record<PrayerKey, boolean>>> = {};
  for (const d of days) out[d] = prayedOn(d);
  return out;
}

// ---------- focus and scores ----------
export function logFocus(taskId: number | null, area: AreaKey, minutes: number) {
  if (minutes < 1) return;
  db().runSync('INSERT INTO focus_log (task_id, area, minutes, day) VALUES (?, ?, ?, ?)', taskId, area, minutes, dayKey());
  changed();
}
export function focusByArea(fromDay: string): Partial<Record<AreaKey, number>> {
  const out: Partial<Record<AreaKey, number>> = {};
  for (const r of db().getAllSync<{ area: string; m: number }>('SELECT area, SUM(minutes) AS m FROM focus_log WHERE day >= ? GROUP BY area', fromDay))
    out[r.area as AreaKey] = r.m;
  return out;
}
export function saveScore(day: string, score: number) {
  db().runSync('INSERT OR REPLACE INTO daily_score (day, score) VALUES (?, ?)', day, score);
}
export function scores(days: string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const d of days) out[d] = db().getFirstSync<{ score: number }>('SELECT score FROM daily_score WHERE day = ?', d)?.score ?? null;
  return out;
}
