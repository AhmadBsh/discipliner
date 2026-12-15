import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Animated, Pressable, ScrollView, Text, View } from 'react-native';
import { fmtIn, fmtTime, minutesOf } from '../domain/dates';
import type { Slot } from '../domain/schedule';
import type { PrayerStatus, Task } from '../domain/types';
import { AREAS, PRAYERS } from '../domain/types';
import { toggleHabit, toggleTask, updateTask } from '../data/db';
import { orgName, type TodayState } from '../data/today';
import { Bell, Btn, Check, usePop } from '../ui/kit';
import { accent, useTheme } from '../ui/theme';
import { useCountUp, usePop as useScalePop, usePulse } from '../ui/motion';
import { usePrayerTick } from '../ui/usePrayerTick';

export const STATUS_COLOR: Record<PrayerStatus, string> = { ok: accent.ok, now: accent.now, late: accent.late, soon: 'transparent' };
export const STATUS_TAG: Record<PrayerStatus, string | null> = { ok: 'Prayed', now: 'Pray now', late: 'Missed', soon: null };

export function StatusTag({ st }: { st: PrayerStatus }) {
  const t = STATUS_TAG[st];
  if (!t) return null;
  return (
    <Text style={{ fontSize: 12, fontWeight: '700', color: st === 'now' ? '#3a2300' : '#fff', backgroundColor: STATUS_COLOR[st], borderRadius: 8, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 }}>
      {t}
    </Text>
  );
}

interface Props {
  s: TodayState;
  onEdit: (id: number) => void;
  onFocus: (t: Task) => void;
  onPlan: () => void;
  onSettings: () => void;
  onPrayers: () => void;
}

function ThemeBtn() {
  const { c, dark, toggle } = useTheme();
  const spin = useScalePop(dark ? 'dark' : 'light', 0.2);
  const rotate = spin.interpolate({ inputRange: [0.2, 1], outputRange: ['-140deg', '0deg'] });
  return (
    <Pressable
      onPress={(e) => toggle({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
      accessibilityLabel={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}
    >
      <Animated.View style={{ transform: [{ rotate }, { scale: spin }] }}>
        <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={22} color={dark ? accent.gold : c.ink} />
      </Animated.View>
    </Pressable>
  );
}

function ScoreRing({ score }: { score: number }) {
  const { c } = useTheme();
  const shown = useCountUp(score);
  const pop = useScalePop(score, 0.85);
  return (
    <Animated.View accessibilityLabel={`Discipline score ${score}`} style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 6, borderColor: accent.coral, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }] }}>
      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{shown}</Text>
    </Animated.View>
  );
}

function Dot({ st }: { st: PrayerStatus }) {
  const pulse = usePulse(st === 'now');
  const pop = useScalePop(st === 'ok', 0.3);
  return (
    <View style={{ width: 11, height: 11, marginLeft: 6, alignItems: 'center', justifyContent: 'center' }}>
      {st === 'now' ? (
        <Animated.View style={{ position: 'absolute', width: 11, height: 11, borderRadius: 6, backgroundColor: STATUS_COLOR.now, opacity: pulse.interpolate({ inputRange: [1, 1.45], outputRange: [0.6, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [1, 1.45], outputRange: [1, 2.2] }) }] }} />
      ) : null}
      <Animated.View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 1.5, borderColor: st === 'soon' ? 'rgba(255,255,255,.7)' : STATUS_COLOR[st], backgroundColor: STATUS_COLOR[st], transform: [{ scale: pop }] }} />
    </View>
  );
}

export function TodayScreen({ s, onEdit, onFocus, onPlan, onSettings, onPrayers }: Props) {
  const { c } = useTheme();
  const { toast } = usePop();
  const tick = usePrayerTick();
  const nowMin = minutesOf(s.now);
  const lbl = (t: Task) => AREAS[t.area].name + (orgName(s.orgs, t.orgId) ? ' · ' + orgName(s.orgs, t.orgId) : '');
  const bellToggle = (sl: Slot) => {
    updateTask(sl.task.id, { remind: !sl.task.remind });
    toast(!sl.task.remind ? `Reminder on for ${fmtTime(sl.start)}` : 'Reminder off');
  };
  const np = s.nextPrayer;
  const date = s.now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.mute, fontSize: 14 }}>{date}</Text>
          <Text style={{ color: c.ink, fontSize: 30, fontWeight: '800' }}>Today</Text>
          <Pressable onPress={onSettings} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: c.teal, fontWeight: '700', fontSize: 13, paddingVertical: 6 }}>Widget and notifications ›</Text>
          </Pressable>
        </View>
        <ThemeBtn />
        <ScoreRing score={s.score} />
      </View>

      {/* Slim prayer strip */}
      <Pressable onPress={onPrayers} accessibilityRole="button" accessibilityLabel="Open prayers" style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: c.strip, borderRadius: 16, paddingHorizontal: 14, minHeight: 52 }}>
        <Ionicons name="moon" size={18} color={accent.gold} />
        <Text style={{ color: '#fff', flex: 1, marginLeft: 10, fontSize: 15 }}>
          <Text style={{ fontWeight: '700' }}>{np.name} {fmtTime(np.at)}</Text>
          <Text style={{ opacity: 0.8, fontSize: 14 }}>  in {fmtIn((np.at.getTime() - s.now.getTime()) / 60000)}</Text>
        </Text>
        {PRAYERS.map((p) => (
          <Dot key={p.key} st={s.status[p.key]} />
        ))}
      </Pressable>

      {/* Currently / Up next */}
      <View style={{ marginTop: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 22, padding: 16 }}>
        <Text style={{ color: c.mute, fontSize: 13, fontWeight: '700' }}>Currently</Text>
        {s.current ? (
          <>
            <Pressable onPress={() => onEdit(s.current!.task.id)}>
              <Text style={{ color: c.ink, fontSize: 22, fontWeight: '800', marginTop: 2 }}>{s.current.task.title}</Text>
            </Pressable>
            <Text style={{ color: c.mute, fontSize: 14, marginTop: 2 }}>
              <Text style={{ color: AREAS[s.current.task.area].color, fontWeight: '700' }}>{lbl(s.current.task)}</Text> · {fmtTime(s.current.start)} to {fmtTime(s.current.end)} · {fmtIn(s.current.end - nowMin)} left
            </Text>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.line, marginTop: 10, overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${Math.min(100, ((nowMin - s.current.start) / (s.current.end - s.current.start)) * 100)}%`, backgroundColor: AREAS[s.current.task.area].color }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Btn title="Mark done" kind="primary" style={{ flex: 1 }} onPress={() => toggleTask(s.current!.task.id)} />
              <Btn title="Focus timer" style={{ flex: 1 }} onPress={() => onFocus(s.current!.task)} />
            </View>
          </>
        ) : (
          <>
            <Text style={{ color: c.ink, fontSize: 22, fontWeight: '800', marginTop: 2 }}>Free time</Text>
            <Text style={{ color: c.mute, fontSize: 14, marginTop: 2 }}>{s.next ? `Nothing planned until ${fmtTime(s.next.start)}.` : 'Nothing else planned today.'}</Text>
          </>
        )}
        {s.next ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, marginTop: 14, paddingTop: 12 }}>
            <Pressable style={{ flex: 1 }} onPress={() => onEdit(s.next!.task.id)}>
              <Text style={{ color: c.mute, fontSize: 13, fontWeight: '700' }}>Up next in {fmtIn(s.next.start - nowMin)}</Text>
              <Text style={{ color: c.ink, fontSize: 16, fontWeight: '700' }}>{s.next.task.title}</Text>
              <Text style={{ color: c.mute, fontSize: 13 }}>
                <Text style={{ color: AREAS[s.next.task.area].color, fontWeight: '700' }}>{lbl(s.next.task)}</Text> · starts {fmtTime(s.next.start)}
                {s.next.task.remind ? ' · reminder on' : ''}
              </Text>
            </Pressable>
            <Bell on={s.next.task.remind} onPress={() => bellToggle(s.next!)} label={`Reminder for ${s.next.task.title}`} />
          </View>
        ) : null}
      </View>

      <Btn title={s.unplanned.length ? `Suggest my plan (${s.unplanned.length} open task${s.unplanned.length > 1 ? 's' : ''})` : 'Suggest my plan'} onPress={onPlan} style={{ marginTop: 12 }} />

      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22 }}>Your day, between prayers</Text>
      {PRAYERS.map((p) => {
        const st = s.status[p.key];
        const ts = s.slots.filter((x) => x.task.block === p.key);
        return (
          <View key={p.key} style={{ marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 16, borderWidth: st === 'now' ? 2 : 1, borderColor: st === 'now' ? accent.now : st === 'late' ? accent.late : c.line, padding: 10 }}>
              <Check on={!!s.prayed[p.key]} color={st === 'now' ? accent.now : st === 'late' ? accent.late : undefined} onPress={() => tick(p.key)} label={`Mark ${p.name} prayed`} />
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12 }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16 }}>{p.name}</Text>
                <StatusTag st={st} />
              </View>
              <Text style={{ color: c.mute, fontSize: 14 }}>{fmtTime(s.times[p.key])}</Text>
            </View>
            {ts.map((x) => (
              <View key={x.task.id} style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 20, paddingLeft: 12, paddingVertical: 6, borderLeftWidth: 2, borderLeftColor: c.line, borderStyle: 'dashed' }}>
                <Check size={34} on={!!x.task.doneAt} color={AREAS[x.task.area].color} onPress={() => toggleTask(x.task.id)} label={`Done: ${x.task.title}`} />
                <Pressable style={{ flex: 1, marginLeft: 10 }} onPress={() => onEdit(x.task.id)}>
                  <Text style={{ color: AREAS[x.task.area].color, fontSize: 12, fontWeight: '600' }}>
                    {lbl(x.task)} <Text style={{ color: c.mute }}>· {fmtTime(x.start)}</Text>
                  </Text>
                  <Text style={{ color: x.task.doneAt ? c.mute : c.ink, fontSize: 15, textDecorationLine: x.task.doneAt ? 'line-through' : 'none' }}>{x.task.title}</Text>
                </Pressable>
                {!x.task.doneAt ? <Bell small on={x.task.remind} onPress={() => bellToggle(x)} label={`Reminder for ${x.task.title}`} /> : null}
              </View>
            ))}
          </View>
        );
      })}

      {s.unplanned.length ? (
        <>
          <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22 }}>Not planned yet</Text>
          {s.unplanned.map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 10, marginTop: 8 }}>
              <Check size={34} on={false} color={AREAS[t.area].color} onPress={() => toggleTask(t.id)} label={`Done: ${t.title}`} />
              <Pressable style={{ flex: 1, marginLeft: 10 }} onPress={() => onEdit(t.id)}>
                <Text style={{ color: AREAS[t.area].color, fontSize: 12, fontWeight: '600' }}>{lbl(t)}{t.planDate && t.planDate < s.day ? ' · carried over' : ''}</Text>
                <Text style={{ color: c.ink, fontSize: 15 }}>{t.title}</Text>
              </Pressable>
            </View>
          ))}
        </>
      ) : null}

      <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700', marginTop: 22 }}>Daily habits</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {s.habits.map((h) => (
          <Pressable key={h.id} onPress={() => toggleHabit(h.id)} accessibilityRole="checkbox" accessibilityState={{ checked: h.done }} style={{ width: '48.5%', flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 12, marginTop: 8, minHeight: 56 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: h.done ? AREAS.pers.color : c.line, backgroundColor: h.done ? AREAS.pers.color : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {h.done ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
            </View>
            <Text style={{ color: c.ink, fontWeight: '600', fontSize: 14, marginLeft: 10, flex: 1 }}>{h.title}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
