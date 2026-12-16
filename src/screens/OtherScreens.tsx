import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { addDays, dayKey, fmtTime } from '../domain/dates';
import { prayerStatus, prayerTimes } from '../domain/prayer';
import type { AreaKey, Org, Task } from '../domain/types';
import { AREA_KEYS, AREAS, ORG_WORD, PRAYERS } from '../domain/types';
import { focusByArea, prayerHistory, scores, setSetting, toggleTask } from '../data/db';
import type { TodayState } from '../data/today';
import { Btn, Check, Chip, Label, Sheet, ToggleRow } from '../ui/kit';
import type { PrayerKey } from '../domain/types';
import { accent, useTheme } from '../ui/theme';
import { usePrayerTick } from '../ui/usePrayerTick';
import { STATUS_COLOR, StatusTag } from './TodayScreen';

function Title({ sub, title, right }: { sub: string; title: string; right?: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.mute, fontSize: 14 }}>{sub}</Text>
        <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800' }}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

// ---------- Areas ----------
export function AreasScreen({ s, open, setOpen, onEdit, onOrg }: { s: TodayState; open: AreaKey | null; setOpen: (a: AreaKey | null) => void; onEdit: (id: number) => void; onOrg: (area: AreaKey, org: Org | null) => void }) {
  const { c } = useTheme();
  const tasksOf = (k: AreaKey) => s.tasks.filter((t) => t.area === k);
  const Row = ({ t }: { t: Task }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 10, marginTop: 8 }}>
      <Check size={34} on={!!t.doneAt} color={AREAS[t.area].color} onPress={() => toggleTask(t.id)} label={`Done: ${t.title}`} />
      <Pressable style={{ flex: 1, marginLeft: 10 }} onPress={() => onEdit(t.id)}>
        <Text style={{ color: t.doneAt ? c.mute : c.ink, fontSize: 15, textDecorationLine: t.doneAt ? 'line-through' : 'none' }}>{t.title}</Text>
        <Text style={{ color: c.mute, fontSize: 13 }}>
          {t.planDate === s.day && t.block ? `Today, after ${PRAYERS.find((p) => p.key === t.block)!.name}` : 'Not planned yet'}
          {t.startMin != null ? ` · ${fmtTime(t.startMin)}` : ''}
        </Text>
      </Pressable>
    </View>
  );

  if (open) {
    const a = AREAS[open];
    const ts = tasksOf(open);
    const word = ORG_WORD[open];
    const orgs = s.orgs.filter((o) => o.area === open);
    return (
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
        <Pressable onPress={() => setOpen(null)} hitSlop={8} style={{ paddingVertical: 8 }}>
          <Text style={{ color: c.teal, fontWeight: '700' }}>‹ Areas</Text>
        </Pressable>
        <Text style={{ color: a.color, fontSize: 30, fontWeight: '800' }}>{a.name}</Text>
        <Text style={{ color: c.mute }}>{ts.filter((t) => t.doneAt).length} of {ts.length} done today</Text>
        {word ? (
          <>
            {orgs.map((o) => {
              const ot = ts.filter((t) => t.orgId === o.id);
              return (
                <View key={o.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20 }}>
                    <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', flex: 1 }}>
                      {o.name} <Text style={{ color: c.mute, fontSize: 13, fontWeight: '400' }}>· {ot.filter((t) => t.doneAt).length} of {ot.length} done</Text>
                    </Text>
                    <Pressable onPress={() => onOrg(open, o)} hitSlop={8} style={{ padding: 8 }}>
                      <Text style={{ color: c.teal, fontWeight: '700' }}>Edit</Text>
                    </Pressable>
                  </View>
                  {ot.length ? ot.map((t) => <Row key={t.id} t={t} />) : <Text style={{ color: c.mute, marginTop: 4 }}>No tasks for {o.name} yet.</Text>}
                </View>
              );
            })}
            {ts.some((t) => t.orgId == null) ? (
              <>
                <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 20 }}>No {word.one}</Text>
                {ts.filter((t) => t.orgId == null).map((t) => <Row key={t.id} t={t} />)}
              </>
            ) : null}
            <Btn title={`+ Add ${word.one}`} onPress={() => onOrg(open, null)} style={{ marginTop: 16 }} />
          </>
        ) : ts.length ? (
          ts.map((t) => <Row key={t.id} t={t} />)
        ) : (
          <Text style={{ color: c.mute, marginTop: 14 }}>Nothing here yet. Tap + to add a task.</Text>
        )}
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
      <Title sub="Everything in your life, by area" title="Areas" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {AREA_KEYS.map((k) => {
          const a = AREAS[k];
          const ts = tasksOf(k);
          const dn = ts.filter((t) => t.doneAt).length;
          const word = ORG_WORD[k];
          const n = s.orgs.filter((o) => o.area === k).length;
          return (
            <Pressable key={k} onPress={() => setOpen(k)} style={{ width: '48.5%', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 14, marginTop: 10, minHeight: 120, justifyContent: 'space-between' }}>
              <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>{a.icon}</Text>
              </View>
              <View>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16, marginTop: 10 }}>{a.name}</Text>
                <Text style={{ color: c.mute, fontSize: 13 }}>
                  {word ? `${n} ${n === 1 ? word.one : word.many} · ` : ''}
                  {dn} of {ts.length} done
                </Text>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: c.line, marginTop: 8, overflow: 'hidden' }}>
                  <View style={{ height: 6, width: `${ts.length ? (dn / ts.length) * 100 : 0}%`, backgroundColor: a.color }} />
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

// ---------- Prayers ----------
function PrayerReminderSheet({ k, onClose, s }: { k: PrayerKey | null; onClose: () => void; s: TodayState }) {
  const { c } = useTheme();
  const n = s.settings.noti;
  const p = PRAYERS.find((x) => x.key === k);
  const setMin = (field: 'beforeMin' | 'endMin', v: number | null) => {
    if (!k) return;
    const patch: any = { ...n, [field]: { ...n[field], [k]: v } };
    // picking a time turns that kind of reminder back on
    if (v != null) patch[field === 'beforeMin' ? 'prayerBefore' : 'prayerEnding'] = true;
    setSetting('noti', patch);
  };
  const ends = k === 'fajr' ? 'sunrise' : k === 'isha' ? 'Fajr' : PRAYERS[PRAYERS.findIndex((x) => x.key === k) + 1]?.name;
  const Row = ({ field, opts }: { field: 'beforeMin' | 'endMin'; opts: number[] }) => {
    const cur = k ? (n[field][k] ?? null) : null;
    const on = field === 'beforeMin' ? n.prayerBefore : n.prayerEnding;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label="Off" on={!on || cur == null} onPress={() => setMin(field, null)} />
        {opts.map((m) => (
          <Chip key={m} label={m < 60 ? `${m} min` : `${m / 60} h`} on={on && cur === m} onPress={() => setMin(field, m)} />
        ))}
      </View>
    );
  };
  return (
    <Sheet visible={!!k} onClose={onClose} title={`${p?.name ?? ''} reminders`}>
      <Label>Before the adhan</Label>
      <Row field="beforeMin" opts={[5, 10, 15, 20, 30]} />
      <Label>Before its time ends, if I haven't ticked it</Label>
      <Text style={{ color: c.mute, fontSize: 13, marginBottom: 6 }}>{p?.name} ends when {ends} comes in.</Text>
      <Row field="endMin" opts={[10, 15, 20, 30, 45, 60]} />
      <Btn title="Done" kind="primary" onPress={onClose} style={{ marginTop: 16 }} />
    </Sheet>
  );
}

export function PrayersScreen({ s }: { s: TodayState }) {
  const { c } = useTheme();
  const [remK, setRemK] = useState<PrayerKey | null>(null);
  const n = s.settings.noti;
  const remText = (k: PrayerKey) => {
    const b = n.prayerBefore ? n.beforeMin[k] : null;
    const e = n.prayerEnding ? n.endMin[k] : null;
    const parts = [b ? `${b} min before` : null, e ? `${e} min before it ends` : null].filter(Boolean);
    return parts.length ? parts.join(' · ') : 'No reminders';
  };
  const tick = usePrayerTick();
  const days = Array.from({ length: 7 }, (_, i) => addDays(s.dayDate, i - 6));
  const keys = days.map((d) => dayKey(d));
  const hist = prayerHistory(keys);
  const rows = [{ key: 'fajr', name: 'Fajr' }, { key: 'sunrise', name: 'Sunrise' }, ...PRAYERS.slice(1)] as const;
  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
      <Title sub="Damascus prayer times" title="Prayers" />
      {rows.map((p) => {
        const isSun = p.key === 'sunrise';
        const st = isSun ? null : s.status[p.key];
        return (
          <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderWidth: st === 'now' ? 2 : 1, borderColor: st === 'now' ? accent.now : st === 'late' ? accent.late : c.line, borderRadius: 16, padding: 12, marginTop: 8 }}>
            {isSun ? (
              <View style={{ width: 40, alignItems: 'center' }}>
                <Ionicons name="sunny-outline" size={22} color={c.mute} />
              </View>
            ) : (
              <Check on={!!s.prayed[p.key]} color={st === 'now' ? accent.now : st === 'late' ? accent.late : undefined} onPress={() => tick(p.key)} label={`Mark ${p.name} prayed`} />
            )}
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }}>{p.name}</Text>
                {st ? <StatusTag st={st} /> : null}
              </View>
              {!isSun ? <Text style={{ color: c.mute, fontSize: 12, marginTop: 2 }}>{remText(p.key as PrayerKey)}</Text> : null}
            </View>
            <Text style={{ color: c.ink, fontSize: 20, fontWeight: '700' }}>{fmtTime(s.times[p.key])}</Text>
            {!isSun ? (
              <Pressable onPress={() => setRemK(p.key as PrayerKey)} accessibilityLabel={`${p.name} reminders`} hitSlop={6} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 6 }}>
                <Ionicons name="notifications-outline" size={20} color={c.teal} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <ToggleRow title="Show a hadith when I tick a prayer" detail="A short popup at the top for 3 seconds" value={s.settings.hadithPopup} onChange={(v) => setSetting('hadithPopup', v)} />

      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22, marginBottom: 6 }}>Last 7 days</Text>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 70 }} />
        {days.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.mute, fontSize: 12 }}>{i === 6 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'narrow' })}</Text>
        ))}
      </View>
      {PRAYERS.map((p) => (
        <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
          <Text style={{ width: 70, color: c.mute, fontSize: 13 }}>{p.name}</Text>
          {days.map((d, i) => {
            const st = prayerStatus(i === 6 ? s.times : prayerTimes(d), p.key, !!hist[keys[i]][p.key], s.now);
            return (
              <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: st === 'soon' ? c.line : STATUS_COLOR[st] }} />
              </View>
            );
          })}
        </View>
      ))}
      <Text style={{ color: c.mute, fontSize: 13, marginTop: 14 }}>Green is prayed, orange is its time now, red is missed. Tap a bell to set that prayer's reminders.</Text>
      <PrayerReminderSheet k={remK} onClose={() => setRemK(null)} s={s} />
    </ScrollView>
  );
}

// ---------- Review ----------
export function ReviewScreen({ s }: { s: TodayState }) {
  const { c } = useTheme();
  const days = Array.from({ length: 7 }, (_, i) => addDays(s.dayDate, i - 6));
  const keys = days.map((d) => dayKey(d));
  const sc = scores(keys);
  sc[s.day] = s.score;
  const vals = keys.map((k) => sc[k]);
  const have = vals.filter((v): v is number => v != null);
  const avg = have.length ? Math.round(have.reduce((a, b) => a + b, 0) / have.length) : 0;
  // streak of days with all five prayed, counting back from yesterday (today counts once all five are in)
  const [streak] = useState(() => {
    let n = 0;
    for (let i = 0; i < 365; i++) {
      const k = dayKey(addDays(s.dayDate, -i));
      const h = prayerHistory([k])[k];
      const all = PRAYERS.every((p) => h[p.key]);
      if (all) n++;
      else if (i > 0) break;
    }
    return n;
  });
  const focus = focusByArea(keys[0]);
  const maxF = Math.max(1, ...AREA_KEYS.map((k) => focus[k] ?? 0));
  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
      <Title sub="Your last 7 days" title="Review" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[[String(avg), 'Average score'], [`${streak} day${streak === 1 ? '' : 's'}`, 'All five prayers streak']].map(([v, l]) => (
          <View key={l} style={{ flex: 1, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 18, padding: 14 }}>
            <Text style={{ color: c.ink, fontSize: 28, fontWeight: '800' }}>{v}</Text>
            <Text style={{ color: c.mute, fontSize: 13 }}>{l}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22, marginBottom: 8 }}>Score by day</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 160, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 18, padding: 12, gap: 8 }}>
        {vals.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            <Text style={{ color: c.mute, fontSize: 12 }}>{v ?? '–'}</Text>
            <View style={{ width: '80%', maxWidth: 30, height: `${(v ?? 0) * 0.75}%`, backgroundColor: i === 6 ? accent.coral : c.teal, opacity: i === 6 ? 1 : 0.5, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, marginTop: 4 }} />
            <Text style={{ color: c.mute, fontSize: 12, marginTop: 4 }}>{i === 6 ? 'Today' : days[i].toLocaleDateString('en-GB', { weekday: 'short' })}</Text>
          </View>
        ))}
      </View>
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22 }}>Focus time by area</Text>
      {AREA_KEYS.map((k) => {
        const m = focus[k] ?? 0;
        return (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <Text style={{ width: 100, color: c.ink, fontWeight: '600' }}>{AREAS[k].name}</Text>
            <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: c.line, overflow: 'hidden' }}>
              <View style={{ height: 12, width: `${(m / maxF) * 100}%`, backgroundColor: AREAS[k].color }} />
            </View>
            <Text style={{ width: 56, textAlign: 'right', color: c.mute }}>{Math.round(m / 6) / 10} h</Text>
          </View>
        );
      })}
      <Text style={{ color: c.mute, fontSize: 13, marginTop: 14 }}>Focus time comes from the focus timer on a task.</Text>
    </ScrollView>
  );
}
