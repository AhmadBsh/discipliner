import { blockFor, hhmm, nowWall, parseHHMM, prayerList, resolveDay, todayKey } from './time';

export type Area = 'work' | 'study' | 'free' | 'pers' | 'fian';
export const AREA_IN: Record<string, Area> = { work: 'work', study: 'study', freelance: 'free', personal: 'pers', '2ta': 'fian' };
export const AREA_OUT: Record<Area, string> = { work: 'work', study: 'study', free: 'freelance', pers: 'personal', fian: '2ta' };
const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export interface TaskRow {
  uid: string; title: string; area: Area; org_uid: string | null; priority: number; minutes: number; due: string | null;
  plan_date: string | null; block: string | null; start_min: number | null; remind: number; done_at: string | null;
  created_at: string; updated_at: number; deleted: number; rev: number;
}
export interface OrgRow { uid: string; area: Area; name: string; updated_at: number; deleted: number; rev: number }

const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

async function nextRev(db: D1Database): Promise<number> {
  const r = await db.prepare("UPDATE meta SET v = v + 1 WHERE k = 'rev' RETURNING v").first<{ v: number }>();
  return r?.v ?? Date.now();
}

// ---------- rows written by either side (last write wins) ----------
const TASK_COLS = ['uid', 'title', 'area', 'org_uid', 'priority', 'minutes', 'due', 'plan_date', 'block', 'start_min', 'remind', 'done_at', 'created_at', 'updated_at', 'deleted', 'rev'] as const;
const ORG_COLS = ['uid', 'area', 'name', 'updated_at', 'deleted', 'rev'] as const;

function upsert(db: D1Database, table: 'tasks' | 'orgs', cols: readonly string[], row: Record<string, unknown>) {
  const set = cols.filter((c) => c !== 'uid').map((c) => `${c} = excluded.${c}`).join(', ');
  return db
    .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(uid) DO UPDATE SET ${set} WHERE excluded.updated_at >= ${table}.updated_at`)
    .bind(...cols.map((c) => (row[c] === undefined ? null : row[c])));
}

/** Phone ⇄ server sync: apply the phone's changes, return everything newer than the phone's last revision. */
export async function sync(db: D1Database, body: { rev?: number; tasks?: TaskRow[]; orgs?: OrgRow[] }) {
  const since = Number(body.rev) || 0;
  const cap = Date.now() + 60_000; // a phone clock set in the future must not win every conflict forever
  const incoming = [...(body.orgs ?? []).map((o) => ['orgs', o] as const), ...(body.tasks ?? []).map((t) => ['tasks', t] as const)];
  if (incoming.length) {
    const rev = await nextRev(db);
    await db.batch(
      incoming.map(([table, r]) => upsert(db, table, table === 'tasks' ? TASK_COLS : ORG_COLS, { ...r, updated_at: Math.min(Number(r.updated_at) || 0, cap), rev })),
    );
  }
  const orgs = (await db.prepare('SELECT * FROM orgs WHERE rev > ?').bind(since).all<OrgRow>()).results;
  const tasks = (await db.prepare('SELECT * FROM tasks WHERE rev > ?').bind(since).all<TaskRow>()).results;
  const top = await db.prepare("SELECT v FROM meta WHERE k = 'rev'").first<{ v: number }>();
  return { rev: top?.v ?? since, orgs, tasks };
}

// ---------- helpers for Claude's tools ----------
async function orgs(db: D1Database) {
  return (await db.prepare('SELECT * FROM orgs WHERE deleted = 0 ORDER BY name').all<OrgRow>()).results;
}

function area(a: unknown): Area {
  const k = AREA_IN[String(a ?? '').toLowerCase()];
  if (!k) throw new Error(`area must be one of: ${Object.keys(AREA_IN).join(', ')}`);
  return k;
}

async function findOrMakeOrg(db: D1Database, ar: Area, name: string | null | undefined, rev: number): Promise<string | null> {
  if (!name || !name.trim()) return null;
  if (ar !== 'work' && ar !== 'free') return null;
  const all = await orgs(db);
  const hit = all.find((o) => o.area === ar && o.name.toLowerCase() === name.trim().toLowerCase());
  if (hit) return hit.uid;
  const o: OrgRow = { uid: uid(), area: ar, name: name.trim(), updated_at: Date.now(), deleted: 0, rev };
  await upsert(db, 'orgs', ORG_COLS, o as unknown as Record<string, unknown>).run();
  return o.uid;
}

function describe(t: TaskRow, orgName: (u: string | null) => string | null) {
  const org = orgName(t.org_uid);
  return {
    id: t.uid,
    title: t.title,
    area: AREA_OUT[t.area] ?? t.area,
    ...(org ? { [t.area === 'work' ? 'company' : 'client']: org } : {}),
    day: t.plan_date,
    start: t.start_min != null ? hhmm(t.start_min) : null,
    after_prayer: t.block,
    minutes: t.minutes,
    priority: t.priority,
    reminder: !!t.remind,
    due: t.due,
    done: !!t.done_at,
  };
}

export async function getDay(db: D1Database, dayIn?: string) {
  const day = resolveDay(dayIn ?? 'today')!;
  const os = await orgs(db);
  const name = (u: string | null) => os.find((o) => o.uid === u)?.name ?? null;
  const rows = (await db.prepare('SELECT * FROM tasks WHERE deleted = 0 AND (plan_date = ? OR done_at IS NULL) ORDER BY start_min IS NULL, start_min, priority').bind(day).all<TaskRow>()).results;
  const wall = nowWall();
  return {
    day,
    now: `${todayKey()} ${hhmm(wall.getHours() * 60 + wall.getMinutes())} (Damascus)`,
    prayer_times: prayerList(day),
    companies: os.filter((o) => o.area === 'work').map((o) => o.name),
    clients: os.filter((o) => o.area === 'free').map((o) => o.name),
    planned_for_day: rows.filter((t) => t.plan_date === day).map((t) => describe(t, name)),
    other_open_tasks: rows.filter((t) => t.plan_date !== day).map((t) => describe(t, name)),
  };
}

export interface TaskArgs {
  title?: string; area?: string; company_or_client?: string | null; day?: string | null; start?: string | null;
  after_prayer?: string | null; minutes?: number; priority?: number; reminder?: boolean; due?: string | null; done?: boolean;
}

function placement(day: string | null, start: number | null, after: string | null | undefined): { plan_date: string | null; block: string | null } {
  if (after && !(PRAYER_KEYS as readonly string[]).includes(after)) throw new Error(`after_prayer must be one of ${PRAYER_KEYS.join(', ')}`);
  if (start != null) {
    const d = day ?? todayKey();
    return { plan_date: d, block: after ?? blockFor(d, start) };
  }
  if (after) return { plan_date: day ?? todayKey(), block: after };
  return { plan_date: day, block: null };
}

export async function addTasks(db: D1Database, list: TaskArgs[]) {
  if (!Array.isArray(list) || !list.length) throw new Error('tasks must be a non-empty list');
  const rev = await nextRev(db);
  const made: string[] = [];
  for (const a of list) {
    if (!a.title?.trim()) throw new Error('Every task needs a title');
    const ar = area(a.area ?? 'personal');
    const start = a.start ? parseHHMM(a.start) : null;
    const row: TaskRow = {
      uid: uid(), title: a.title.trim(), area: ar, org_uid: await findOrMakeOrg(db, ar, a.company_or_client, rev),
      priority: clamp(a.priority ?? 2, 1, 3), minutes: clamp(a.minutes ?? 30, 5, 720), due: resolveDay(a.due),
      ...placement(resolveDay(a.day), start, a.after_prayer), start_min: start, remind: a.reminder === false ? 0 : 1,
      done_at: null, created_at: new Date().toISOString(), updated_at: Date.now(), deleted: 0, rev,
    };
    await upsert(db, 'tasks', TASK_COLS, row as unknown as Record<string, unknown>).run();
    made.push(`${row.uid}: ${row.title}${row.plan_date ? ` (${row.plan_date}${start != null ? ' ' + hhmm(start) : ''})` : ''}`);
  }
  return { added: made, note: 'Tasks reach the phone the next time Discipliner syncs (when it is opened, and at each widget refresh).' };
}

export async function updateTask(db: D1Database, id: string, a: TaskArgs) {
  const cur = await db.prepare('SELECT * FROM tasks WHERE uid = ? AND deleted = 0').bind(id).first<TaskRow>();
  if (!cur) throw new Error(`No task with id ${id}. Call get_day to see ids.`);
  const rev = await nextRev(db);
  const n: TaskRow = { ...cur, rev, updated_at: Date.now() };
  if (a.title !== undefined) n.title = String(a.title).trim() || cur.title;
  if (a.area !== undefined) n.area = area(a.area);
  if (a.company_or_client !== undefined) n.org_uid = await findOrMakeOrg(db, n.area, a.company_or_client, rev);
  if (a.minutes !== undefined) n.minutes = clamp(a.minutes, 5, 720);
  if (a.priority !== undefined) n.priority = clamp(a.priority, 1, 3);
  if (a.reminder !== undefined) n.remind = a.reminder ? 1 : 0;
  if (a.due !== undefined) n.due = resolveDay(a.due);
  if (a.done !== undefined) n.done_at = a.done ? cur.done_at ?? new Date().toISOString() : null;
  if (a.day !== undefined || a.start !== undefined || a.after_prayer !== undefined) {
    const start = a.start === undefined ? cur.start_min : a.start ? parseHHMM(a.start) : null;
    const day = a.day === undefined ? cur.plan_date : resolveDay(a.day);
    const after = a.after_prayer === undefined ? (a.start !== undefined || a.day !== undefined ? null : cur.block) : a.after_prayer;
    Object.assign(n, placement(day, start, after), { start_min: start });
  }
  await upsert(db, 'tasks', TASK_COLS, n as unknown as Record<string, unknown>).run();
  return { updated: describe(n, () => null) };
}

export async function deleteTask(db: D1Database, id: string) {
  const rev = await nextRev(db);
  const r = await db.prepare('UPDATE tasks SET deleted = 1, updated_at = ?, rev = ? WHERE uid = ? AND deleted = 0').bind(Date.now(), rev, id).run();
  if (!r.meta.changes) throw new Error(`No task with id ${id}`);
  return { deleted: id };
}

export async function manageOrg(db: D1Database, a: { action: string; area: string; name: string; new_name?: string }) {
  const ar = area(a.area);
  if (ar !== 'work' && ar !== 'freelance' as never && ar !== 'free') throw new Error('Only work (companies) and freelance (clients) have organisations');
  const rev = await nextRev(db);
  const hit = (await orgs(db)).find((o) => o.area === ar && o.name.toLowerCase() === a.name.trim().toLowerCase());
  if (a.action === 'add') {
    if (hit) return { exists: hit.name };
    await findOrMakeOrg(db, ar, a.name, rev);
    return { added: a.name.trim() };
  }
  if (!hit) throw new Error(`No ${ar === 'work' ? 'company' : 'client'} called ${a.name}`);
  if (a.action === 'rename') {
    if (!a.new_name?.trim()) throw new Error('new_name is required to rename');
    await db.prepare('UPDATE orgs SET name = ?, updated_at = ?, rev = ? WHERE uid = ?').bind(a.new_name.trim(), Date.now(), rev, hit.uid).run();
    return { renamed: `${hit.name} → ${a.new_name.trim()}` };
  }
  throw new Error('action must be add or rename');
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(n) || lo)));
