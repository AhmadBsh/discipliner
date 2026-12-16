import { changed, db, getSettings, setSetting } from '../data/db';
import { parseDay } from '../domain/dates';
import { blockAt, prayerTimes } from '../domain/prayer';

/**
 * Two-way sync with the Claude connector (server/). The phone pushes rows changed since the last
 * sync (and deletions), the server answers with everything newer than our last revision.
 * Conflicts: the newest change wins (updated_at).
 */

interface TaskWire {
  uid: string; title: string; area: string; org_uid: string | null; priority: number; minutes: number; due: string | null;
  plan_date: string | null; block: string | null; start_min: number | null; remind: number; done_at: string | null;
  created_at: string; updated_at: number; deleted?: number;
}
interface OrgWire { uid: string; area: string; name: string; updated_at: number; deleted?: number }

/** Accepts the link with or without a trailing /mcp or /sync. */
export function baseUrl(link: string): string {
  return link.trim().replace(/\/+$/, '').replace(/\/(mcp|sync)$/, '');
}

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export function syncSoon(delay = 2000) {
  if (!getSettings().syncUrl) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delay);
}

/** Runs one sync; overlapping calls are merged into one follow-up run. Never throws. */
export function syncNow(timeoutMs = 15000): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await once(timeoutMs);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function once(timeoutMs: number) {
  const st = getSettings();
  if (!st.syncUrl) return;
  const d = db();
  const orgs = d.getAllSync<OrgWire & { dirty: number }>('SELECT uid, area, name, updated_at FROM orgs WHERE dirty = 1');
  const tasks = d.getAllSync<TaskWire>(
    `SELECT t.uid, t.title, t.area, o.uid AS org_uid, t.priority, t.minutes, t.due, t.plan_date, t.block, t.start_min, t.remind,
            t.done_at, t.created_at, t.updated_at FROM tasks t LEFT JOIN orgs o ON o.id = t.org_id WHERE t.dirty = 1`,
  );
  const tomb = d.getAllSync<{ kind: string; uid: string; at: number }>('SELECT kind, uid, at FROM tombstones');
  for (const t of tomb) {
    if (t.kind === 'org') orgs.push({ uid: t.uid, area: 'work', name: '', updated_at: t.at, deleted: 1, dirty: 1 });
    else tasks.push({ uid: t.uid, title: '', area: 'pers', org_uid: null, priority: 2, minutes: 30, due: null, plan_date: null, block: null, start_min: null, remind: 0, done_at: null, created_at: '', updated_at: t.at, deleted: 1 });
  }

  const ctl = new AbortController();
  const kill = setTimeout(() => ctl.abort(), timeoutMs);
  let res: { rev: number; orgs: OrgWire[]; tasks: TaskWire[] };
  try {
    const r = await fetch(baseUrl(st.syncUrl) + '/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rev: st.syncRev, orgs: orgs.map(({ dirty, ...o }) => ({ ...o, deleted: o.deleted ?? 0 })), tasks: tasks.map((t) => ({ ...t, deleted: t.deleted ?? 0 })) }),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(r.status === 404 ? 'Link not recognised. Check the connector link.' : `Server error ${r.status}`);
    res = await r.json();
  } catch (e) {
    const msg = (e as Error).name === 'AbortError' ? 'No answer from the connector' : (e as Error).message || 'No internet';
    setSetting('syncStatus', { at: new Date().toISOString(), ok: false, msg }, true);
    return;
  } finally {
    clearTimeout(kill);
  }

  let touched = false;
  d.withTransactionSync(() => {
    // what we sent is now on the server: clear flags unless it changed again meanwhile
    for (const o of orgs) if (!o.deleted) d.runSync('UPDATE orgs SET dirty = 0 WHERE uid = ? AND updated_at = ?', o.uid, o.updated_at);
    for (const t of tasks) if (!t.deleted) d.runSync('UPDATE tasks SET dirty = 0 WHERE uid = ? AND updated_at = ?', t.uid, t.updated_at);
    for (const t of tomb) d.runSync('DELETE FROM tombstones WHERE kind = ? AND uid = ? AND at = ?', t.kind, t.uid, t.at);

    d.runSync('UPDATE sync_flag SET applying = 1');
    try {
      for (const o of res.orgs) touched = applyOrg(o) || touched;
      for (const t of res.tasks) touched = applyTask(t) || touched;
    } finally {
      d.runSync('UPDATE sync_flag SET applying = 0');
    }
  });
  if (res.rev !== st.syncRev) setSetting('syncRev', res.rev, true);
  // polled every few seconds while open, so only note success when something changed or a minute passed
  const last = st.syncStatus;
  if (!last || !last.ok || touched || Date.now() - new Date(last.at).getTime() > 60_000)
    setSetting('syncStatus', { at: new Date().toISOString(), ok: true }, true);
  if (touched) changed();
}

/** null = not here yet, false = ours is the same or newer, else the local row to overwrite. */
function newer(table: 'tasks' | 'orgs', uid: string, at: number): { id: number } | null | false {
  const cur = db().getFirstSync<{ id: number; updated_at: number }>(`SELECT id, updated_at FROM ${table} WHERE uid = ?`, uid);
  if (!cur) return null;
  return cur.updated_at >= at ? false : { id: cur.id };
}

function applyOrg(o: OrgWire): boolean {
  const d = db();
  const cur = newer('orgs', o.uid, o.updated_at);
  if (cur === false) return false;
  if (o.deleted) {
    if (!cur) return false;
    d.runSync('UPDATE tasks SET org_id = NULL WHERE org_id = ?', cur.id);
    d.runSync('DELETE FROM orgs WHERE id = ?', cur.id);
    return true;
  }
  if (cur) d.runSync('UPDATE orgs SET area = ?, name = ?, updated_at = ?, dirty = 0 WHERE id = ?', o.area, o.name, o.updated_at, cur.id);
  else d.runSync('INSERT INTO orgs (area, name, uid, updated_at, dirty) VALUES (?, ?, ?, ?, 0)', o.area, o.name, o.uid, o.updated_at);
  return true;
}

function applyTask(t: TaskWire): boolean {
  const d = db();
  const cur = newer('tasks', t.uid, t.updated_at);
  if (cur === false) return false;
  if (t.deleted) {
    if (!cur) return false;
    d.runSync('DELETE FROM tasks WHERE id = ?', cur.id);
    return true;
  }
  const orgId = t.org_uid ? d.getFirstSync<{ id: number }>('SELECT id FROM orgs WHERE uid = ?', t.org_uid)?.id ?? null : null;
  const block = t.block ?? (t.plan_date && t.start_min != null ? blockAt(prayerTimes(parseDay(t.plan_date)), t.start_min) : null);
  const vals = [t.title, t.area, orgId, t.priority, t.minutes, t.due, t.plan_date, block, t.start_min, t.remind, t.done_at, t.updated_at] as const;
  if (cur)
    d.runSync('UPDATE tasks SET title=?, area=?, org_id=?, priority=?, minutes=?, due=?, plan_date=?, block=?, start_min=?, remind=?, done_at=?, updated_at=?, dirty=0 WHERE id=?', ...vals, cur.id);
  else
    d.runSync(
      'INSERT INTO tasks (title, area, org_id, priority, minutes, due, plan_date, block, start_min, remind, done_at, updated_at, uid, created_at, dirty) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)',
      ...vals, t.uid, t.created_at || new Date().toISOString(),
    );
  return true;
}
