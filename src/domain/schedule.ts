import type { Block } from './prayer';
import type { PrayerKey, Task } from './types';
import { PRAYERS } from './types';

export interface Slot {
  task: Task;
  /** Minutes after midnight. */
  start: number;
  end: number;
}

/**
 * Give each planned task a start and end. Tasks with a fixed start keep it;
 * the rest flow one after another from the start of their block, skipping
 * around fixed tasks.
 */
export function layoutDay(tasks: Task[], blocks: Block[]): Slot[] {
  const out: Slot[] = [];
  for (const p of PRAYERS) {
    const b = blocks.find((x) => x.key === p.key);
    if (!b) continue;
    const inBlock = tasks.filter((t) => t.block === p.key);
    const fixed = inBlock
      .filter((t) => t.startMin != null)
      .map((t) => ({ task: t, start: t.startMin as number, end: (t.startMin as number) + t.minutes }))
      .sort((a, b2) => a.start - b2.start);
    out.push(...fixed);
    let cur = b.start;
    const flow = inBlock.filter((t) => t.startMin == null).sort((a, b2) => a.id - b2.id);
    for (const t of flow) {
      // skip past any fixed task that would overlap
      for (const f of fixed) if (cur < f.end && cur + t.minutes > f.start) cur = Math.max(cur, f.end);
      out.push({ task: t, start: cur, end: cur + t.minutes });
      cur += t.minutes;
    }
  }
  return out.sort((a, b) => a.start - b.start || a.task.id - b.task.id);
}

export function nowAndNext(slots: Slot[], nowMin: number): { current?: Slot; next?: Slot } {
  const open = slots.filter((s) => !s.task.doneAt);
  const current = open.find((s) => s.start <= nowMin && s.end > nowMin);
  const next = open.find((s) => s.start > nowMin && s !== current);
  return { current, next };
}

export function blockOf(slots: Slot[], key: PrayerKey): Slot[] {
  return slots.filter((s) => s.task.block === key);
}
