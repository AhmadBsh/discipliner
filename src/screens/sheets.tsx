import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { addDays, dayKey, fmtTime } from '../domain/dates';
import { suggestPlan } from '../domain/planner';
import { blockAt } from '../domain/prayer';
import type { AreaKey, Org, PrayerKey, Priority, Task } from '../domain/types';
import { AREA_KEYS, AREAS, ORG_WORD, PRAYERS } from '../domain/types';
import { addOrg, addTask, applyPlan, deleteOrg, deleteTask, getTask, logFocus, renameOrg, toggleTask, updateTask } from '../data/db';
import type { TodayState } from '../data/today';
import { Btn, Chip, DeleteBtn, Field, Label, Sheet, ToggleRow, usePop } from '../ui/kit';
import { useTheme } from '../ui/theme';
import { minutesOf } from '../domain/dates';

const LENGTHS = [15, 20, 30, 45, 60, 90, 120, 180];
const lenLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} h`);

/** Two quick rows: hour, then minutes. Tapping the chosen hour again clears the time. */
function TimeSlots({ value, onChange, s }: { value: number | null; onChange: (m: number | null) => void; s: TodayState }) {
  const { c } = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  const hours = Array.from({ length: 20 }, (_, i) => i + 5); // 5 AM .. midnight
  const cur = value != null ? Math.floor(value / 60) : null;
  const nowH = s.now.getHours();
  const W = 64;
  const label = (h: number) => (h === 24 ? '12 AM' : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`);
  return (
    <View>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={() => ref.current?.scrollTo({ x: Math.max(0, ((cur ?? nowH) - 5 - 1) * W), animated: false })}
      >
        <Chip label="No set time" on={value == null} onPress={() => onChange(null)} />
        {hours.map((h) => (
          <Chip key={h} label={label(h)} on={cur === h} onPress={() => onChange(cur === h ? null : h * 60 + (value != null ? value % 60 : 0))} />
        ))}
      </ScrollView>
      {value != null ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 2 }}>
            {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
              <Chip key={m} label={`:${String(m).padStart(2, '0')}`} on={value % 60 === m} onPress={() => onChange(Math.floor(value / 60) * 60 + m)} />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <Chip label="− 1 min" on={false} onPress={() => onChange(Math.max(0, value - 1))} />
            <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800', marginRight: 8, minWidth: 84, textAlign: 'center' }}>{fmtTime(value)}</Text>
            <Chip label="+ 1 min" on={false} onPress={() => onChange(Math.min(24 * 60 - 1, value + 1))} />
          </View>
          <Text style={{ color: c.mute, fontSize: 13 }}>
            Starts {fmtTime(value)} · after {PRAYERS.find((p) => p.key === blockAt(s.times, value))!.name}
          </Text>
        </>
      ) : null}
    </View>
  );
}

// ---------- add / edit task ----------
export function TaskSheet({ open, onClose, editId, defaultArea, s }: { open: boolean; onClose: () => void; editId: number | null; defaultArea?: AreaKey; s: TodayState }) {
  const { toast } = usePop();
  const editing = editId != null ? getTask(editId) : null;
  const [title, setTitle] = useState('');
  const [area, setArea] = useState<AreaKey>('work');
  const [orgId, setOrgId] = useState<number | null>(null);
  const [newOrg, setNewOrg] = useState('');
  const [priority, setPriority] = useState<Priority>(2);
  const [minutes, setMinutes] = useState(30);
  const [due, setDue] = useState<string | null>(null);
  const [block, setBlock] = useState<PrayerKey | 'auto'>('auto');
  const [startMin, setStartMin] = useState<number | null>(null);
  const [remind, setRemind] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    const t = editing;
    setTitle(t?.title ?? '');
    setArea(t?.area ?? defaultArea ?? 'work');
    setOrgId(t?.orgId ?? null);
    setNewOrg('');
    setPriority(t?.priority ?? 2);
    setMinutes(t?.minutes ?? 30);
    setDue(t?.due ?? null);
    setBlock(t && t.planDate === s.day && t.block ? t.block : 'auto');
    setStartMin(t?.startMin ?? null);
    setRemind(t?.remind ?? true);
    setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const orgs = s.orgs.filter((o) => o.area === area);
  const word = ORG_WORD[area];
  const today = s.day;
  const dueOpts: [string, string | null][] = [
    ['No due date', null],
    ['Today', today],
    ['Tomorrow', dayKey(addDays(s.now, 1))],
    ['In a week', dayKey(addDays(s.now, 7))],
  ];

  const save = () => {
    if (!title.trim()) return setErr('Give the task a name.');
    let oid = word ? orgId : null;
    if (word && newOrg.trim()) oid = addOrg(area, newOrg);
    let planDate: string | null = null;
    let b: PrayerKey | null = null;
    if (startMin != null) {
      planDate = today;
      b = blockAt(s.times, startMin);
    } else if (block !== 'auto') {
      planDate = today;
      b = block;
    }
    const data = { title, area, orgId: oid, priority, minutes, due, planDate, block: b, startMin, remind };
    if (editing) updateTask(editing.id, data);
    else addTask(data);
    toast(editing ? 'Task saved' : 'Task added');
    onClose();
  };

  return (
    <Sheet visible={open} onClose={onClose} title={editing ? 'Edit task' : 'New task'}>
      <Field label="What needs doing?" value={title} onChangeText={setTitle} placeholder="e.g. Fix APIs for the client" autoFocus={!editing} />
      <Label>Area</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {AREA_KEYS.map((k) => (
          <Chip key={k} label={AREAS[k].name} on={area === k} color={AREAS[k].color} onPress={() => { setArea(k); setOrgId(null); }} />
        ))}
      </View>
      {word ? (
        <>
          <Label>{area === 'work' ? 'Company' : 'Client'}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {orgs.map((o) => (
              <Chip key={o.id} label={o.name} on={orgId === o.id && !newOrg} color={AREAS[area].color} onPress={() => { setOrgId(o.id); setNewOrg(''); }} />
            ))}
          </View>
          <Field label={`Or a new ${word.one}`} value={newOrg} onChangeText={setNewOrg} placeholder="Name" />
        </>
      ) : null}
      <Label>When today</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label="Let the plan decide" on={block === 'auto'} onPress={() => setBlock('auto')} />
        {PRAYERS.map((p) => (
          <Chip key={p.key} label={`After ${p.name}`} on={block === p.key} onPress={() => setBlock(p.key)} />
        ))}
      </View>
      <Label>Start time</Label>
      <TimeSlots value={startMin} onChange={setStartMin} s={s} />
      <Label>How long</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {LENGTHS.map((m) => (
          <Chip key={m} label={lenLabel(m)} on={minutes === m} onPress={() => setMinutes(m)} />
        ))}
      </View>
      <Label>Priority</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {([[1, 'High'], [2, 'Normal'], [3, 'Low']] as [Priority, string][]).map(([p, l]) => (
          <Chip key={p} label={l} on={priority === p} onPress={() => setPriority(p)} />
        ))}
      </View>
      <Label>Due</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {dueOpts.map(([l, v]) => (
          <Chip key={l} label={l} on={due === v} onPress={() => setDue(v)} />
        ))}
      </View>
      <ToggleRow title="Remind me when it starts" value={remind} onChange={setRemind} />
      {err ? <Text style={{ color: '#e5484d', marginTop: 10, fontWeight: '600' }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <Btn title="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Btn title={editing ? 'Save' : 'Add'} kind="primary" onPress={save} style={{ flex: 1 }} />
      </View>
      {editing ? <DeleteBtn title="Delete task" onConfirm={() => { deleteTask(editing.id); toast('Task deleted'); onClose(); }} /> : null}
    </Sheet>
  );
}

// ---------- add / edit company or client ----------
export function OrgSheet({ open, onClose, area, org, s }: { open: boolean; onClose: () => void; area: AreaKey; org: Org | null; s: TodayState }) {
  const { toast } = usePop();
  const [name, setName] = useState('');
  useEffect(() => {
    if (open) setName(org?.name ?? '');
  }, [open, org]);
  const word = ORG_WORD[area] ?? { one: 'group', many: 'groups' };
  const count = org ? s.tasks.filter((t) => t.orgId === org.id).length : 0;
  return (
    <Sheet visible={open} onClose={onClose} title={org ? `Edit ${word.one}` : `New ${word.one}`}>
      <Field label={area === 'work' ? 'Company name' : 'Client name'} value={name} onChangeText={setName} autoFocus={!org} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <Btn title="Cancel" onPress={onClose} style={{ flex: 1 }} />
        <Btn
          title={org ? 'Save' : 'Add'}
          kind="primary"
          style={{ flex: 1 }}
          onPress={() => {
            if (!name.trim()) return;
            if (org) renameOrg(org.id, name);
            else addOrg(area, name);
            toast(org ? 'Saved' : `${name.trim()} added`);
            onClose();
          }}
        />
      </View>
      {org ? (
        <>
          <DeleteBtn title={`Delete ${word.one}`} onConfirm={() => { deleteOrg(org.id); toast(`${org.name} deleted`); onClose(); }} />
          <Text style={{ color: '#888', marginTop: 8, fontSize: 13 }}>{count ? `Its ${count} open or today's task${count > 1 ? 's' : ''} will be deleted too.` : 'It has no open tasks.'}</Text>
        </>
      ) : null}
    </Sheet>
  );
}

// ---------- suggest a plan ----------
export function PlanSheet({ open, onClose, s }: { open: boolean; onClose: () => void; s: TodayState }) {
  const { c } = useTheme();
  const { toast } = usePop();
  const r = open ? suggestPlan(s.tasks.filter((t) => !t.doneAt && !(t.planDate === s.day && t.block && t.startMin != null)), s.blocks, minutesOf(s.now), s.day) : null;
  const byId = new Map(s.tasks.map((t) => [t.id, t]));
  return (
    <Sheet visible={open} onClose={onClose} title="Suggested plan for today">
      {!r || (!r.assignments.length && !r.leftOver.length) ? (
        <Text style={{ color: c.mute, marginTop: 6 }}>No open tasks to plan. Add some with the + button.</Text>
      ) : (
        <>
          <Text style={{ color: c.mute, marginBottom: 8 }}>Most urgent first, each area in the part of the day that suits it, leaving some free time in every block.</Text>
          {PRAYERS.map((p) => {
            const list = r.assignments.filter((a) => a.block === p.key);
            if (!list.length) return null;
            const l = r.load[p.key];
            return (
              <View key={p.key} style={{ marginTop: 10 }}>
                <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>
                  After {p.name} <Text style={{ color: c.mute, fontWeight: '400', fontSize: 13 }}>· {Math.round(l.used / 6) / 10} h of {Math.round(l.capacity / 6) / 10} h</Text>
                </Text>
                {list.map((a) => {
                  const t = byId.get(a.taskId)!;
                  return (
                    <Text key={a.taskId} style={{ color: c.ink, marginTop: 4 }}>
                      <Text style={{ color: AREAS[t.area].color, fontWeight: '700' }}>●  </Text>
                      {t.title} <Text style={{ color: c.mute }}>· {lenLabel(t.minutes)}</Text>
                    </Text>
                  );
                })}
              </View>
            );
          })}
          {r.leftOver.length ? (
            <Text style={{ color: c.mute, marginTop: 12 }}>
              {r.leftOver.length} task{r.leftOver.length > 1 ? 's' : ''} didn't fit today: {r.leftOver.map((id) => byId.get(id)?.title).join(', ')}.
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            <Btn title="Cancel" onPress={onClose} style={{ flex: 1 }} />
            <Btn title="Use this plan" kind="primary" style={{ flex: 1 }} onPress={() => { applyPlan(s.day, r.assignments); toast('Plan applied'); onClose(); }} />
          </View>
        </>
      )}
    </Sheet>
  );
}

// ---------- focus timer ----------
export function FocusSheet({ open, onClose, task }: { open: boolean; onClose: () => void; task: Task | null }) {
  const { c } = useTheme();
  const { toast } = usePop();
  const [left, setLeft] = useState(25 * 60);
  const [run, setRun] = useState(true);
  const started = useRef(Date.now());
  const spent = useRef(0);
  useEffect(() => {
    if (!open) return;
    setLeft(25 * 60);
    setRun(true);
    spent.current = 0;
    started.current = Date.now();
  }, [open]);
  useEffect(() => {
    if (!open || !run) return;
    const iv = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(iv);
  }, [open, run]);
  const finish = (markDone: boolean) => {
    if (task) {
      logFocus(task.id, task.area, (25 * 60 - left) / 60);
      if (markDone && !task.doneAt) toggleTask(task.id);
    }
    if (markDone) toast('Nice. Task done');
    onClose();
  };
  return (
    <Sheet visible={open} onClose={() => finish(false)} title="Focus session">
      <Text style={{ color: c.mute }}>{task?.title}</Text>
      <Text style={{ color: c.ink, fontSize: 64, fontWeight: '800', textAlign: 'center', marginVertical: 16, fontVariant: ['tabular-nums'] }}>
        {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn title={run ? 'Pause' : 'Resume'} onPress={() => setRun(!run)} style={{ flex: 1 }} />
        <Btn title="Done" kind="primary" onPress={() => finish(true)} style={{ flex: 1 }} />
      </View>
      <Btn title="Stop" onPress={() => finish(false)} style={{ marginTop: 10 }} />
    </Sheet>
  );
}

export { fmtTime };
