import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { NOTI_LABELS, type NotiKind } from '../domain/notifyPlan';
import { addHabit, removeHabit, setSetting } from '../data/db';
import type { TodayState } from '../data/today';
import { appVersionLabel } from '../services/appUpdates';
import { baseUrl, syncNow } from '../services/sync';
import { askExactAlarms, askPermission, exactAlarmsOk, hasPermission, reschedule, sendTest, upcoming } from '../services/notifications';
import { Btn, Chip, Field, Label, Sheet, ToggleRow, usePop } from '../ui/kit';
import { DEFAULT_WIDGET, type WidgetPrefs } from '../widget/prefs';
import { useTheme } from '../ui/theme';
import { fmtTime } from '../domain/dates';

const BEDTIMES = [22 * 60, 22 * 60 + 30, 23 * 60, 23 * 60 + 30, 24 * 60, 24 * 60 + 30];
const REVIEWS = [21 * 60, 21 * 60 + 30, 22 * 60, 22 * 60 + 30, 23 * 60];

export function SettingsSheet({ open, onClose, s }: { open: boolean; onClose: () => void; s: TodayState }) {
  const { c } = useTheme();
  const { toast } = usePop();
  const [perm, setPerm] = useState<boolean | null>(null);
  const [habit, setHabit] = useState('');
  const [link, setLink] = useState('');
  const [exact, setExact] = useState<boolean | null>(null);
  const [next, setNext] = useState<{ title: string; at: Date }[]>([]);
  const refreshDiag = () => {
    exactAlarmsOk().then(setExact).catch(() => setExact(null));
    upcoming().then(setNext).catch(() => setNext([]));
  };
  useEffect(() => {
    if (open) {
      hasPermission().then(setPerm).catch(() => setPerm(false));
      refreshDiag();
    }
  }, [open]);
  const noti = s.settings.noti;
  const w = { ...DEFAULT_WIDGET, ...s.settings.widget };
  const setW = (patch: Partial<WidgetPrefs>) => setSetting('widget', { ...w, ...patch });
  const set = (k: NotiKind, v: boolean) => setSetting('noti', { ...noti, [k]: v });
  const Pick = ({ list, value, onPick }: { list: number[]; value: number; onPick: (m: number) => void }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {list.map((m) => (
        <Btn key={m} title={fmtTime(m)} kind={m === value ? 'primary' : 'plain'} onPress={() => onPick(m)} style={{ marginRight: 8, marginBottom: 8, minHeight: 40 }} />
      ))}
    </View>
  );
  return (
    <Sheet visible={open} onClose={onClose} title="Widget and notifications">
      <Label>Home screen widget</Label>
      <Text style={{ color: c.ink }}>
        Long-press an empty spot on your home screen, tap Widgets, find Discipliner and drag "Discipliner today" onto the screen. Long-press it to resize: as small as one row (next prayer only) or big enough for the full task list. Tap a task to tick it, or tap the orange bar to mark the current prayer prayed.
      </Text>
      <ToggleRow title="Show prayer times and dots" value={w.prayer} onChange={(v) => setW({ prayer: v })} />
      <ToggleRow title="Show score" value={w.score} onChange={(v) => setW({ score: v })} />
      <ToggleRow title="Show tasks" detail="When the widget is tall enough" value={w.tasks} onChange={(v) => setW({ tasks: v })} />
      <Label>Background</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {([['solid', 'Solid'], ['soft', 'Slightly see-through'], ['clear', 'See-through']] as [WidgetPrefs['style'], string][]).map(([k, l]) => (
          <Chip key={k} label={l} on={w.style === k} onPress={() => setW({ style: k })} />
        ))}
      </View>
      <Label>Claude connector</Label>
      {s.settings.syncUrl ? (
        <View>
          <Text style={{ color: c.ink, fontSize: 14 }}>
            Connected. Claude can read and change your tasks from any chat.
          </Text>
          <Text style={{ color: s.settings.syncStatus && !s.settings.syncStatus.ok ? '#e5484d' : c.mute, fontSize: 13, marginTop: 4 }}>
            {s.settings.syncStatus
              ? (s.settings.syncStatus.ok ? 'Last synced ' : 'Last try failed ') + fmtTime(new Date(s.settings.syncStatus.at)) + (s.settings.syncStatus.msg ? ` · ${s.settings.syncStatus.msg}` : '')
              : 'Not synced yet'}
          </Text>
          <View style={{ flexDirection: 'row', marginTop: 8 }}>
            <Btn title="Sync now" onPress={async () => { await syncNow(); toast('Synced'); }} style={{ flex: 1, marginRight: 8 }} />
            <Btn title="Disconnect" kind="danger" onPress={() => { setSetting('syncUrl', null); setSetting('syncRev', 0, true); }} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View>
          <Text style={{ color: c.mute, fontSize: 13 }}>Paste your connector link so Claude chats can add and organise your tasks.</Text>
          <Field label="Connector link" value={link} onChangeText={setLink} placeholder="https://…workers.dev/…" autoCapitalize="none" autoCorrect={false} />
          <Btn
            title="Connect"
            kind="primary"
            style={{ marginTop: 8 }}
            onPress={async () => {
              if (!/^https:\/\/\S+\/\S{24,}/.test(link.trim())) return toast('That link looks incomplete');
              setSetting('syncUrl', baseUrl(link));
              setSetting('syncRev', 0, true);
              setLink('');
              await syncNow();
              toast('Connected');
            }}
          />
        </View>
      )}
      <Label>Sticky notification</Label>
      <ToggleRow
        title="Show Now and next in the notification bar"
        detail="A quiet notification that stays at the top with your current task, what's next, the next prayer and your score. It updates on time even when the app is closed."
        value={s.settings.liveStatus}
        onChange={(v) => setSetting('liveStatus', v)}
      />
      <Label>Notifications</Label>
      {perm === false ? (
        <View>
          <Text style={{ color: c.ink, marginBottom: 8 }}>Notifications are off for Discipliner. Turn them on so reminders can reach you.</Text>
          <Btn title="Turn on notifications" kind="primary" onPress={async () => { const ok = await askPermission(); setPerm(ok); if (ok) { await reschedule(); toast('Notifications on'); } else Linking.openSettings(); }} />
        </View>
      ) : null}
      {perm && exact === false ? (
        <View style={{ marginTop: 6 }}>
          <Text style={{ color: '#e5484d', marginBottom: 8, fontWeight: '600' }}>Exact timing is off, so Android may deliver reminders late. Turn on "Alarms and reminders" for Discipliner.</Text>
          <Btn title="Allow on-time reminders" kind="primary" onPress={async () => { await askExactAlarms(); await reschedule(); refreshDiag(); }} />
        </View>
      ) : null}
      {perm ? (
        <View style={{ marginTop: 8 }}>
          <Text style={{ color: c.mute, fontSize: 13 }}>
            {next.length ? 'Next: ' + next.map((n) => `${n.title} at ${fmtTime(n.at)}`).join(' · ') : 'No reminders scheduled yet.'}
          </Text>
          <Btn title="Send a test notification in 10 seconds" onPress={async () => { await sendTest(10); toast('Test coming in 10 seconds'); }} style={{ marginTop: 8 }} />
        </View>
      ) : null}
      {(Object.keys(NOTI_LABELS) as NotiKind[]).map((k) => (
        <ToggleRow key={k} title={NOTI_LABELS[k].title} detail={NOTI_LABELS[k].detail} value={noti[k]} onChange={(v) => set(k, v)} />
      ))}
      <Label>Evening review time</Label>
      <Pick list={REVIEWS} value={noti.reviewMin} onPick={(m) => setSetting('noti', { ...noti, reviewMin: m })} />
      <Label>Bedtime (end of the Isha block)</Label>
      <Pick list={BEDTIMES} value={s.settings.bedtimeMin} onPick={(m) => setSetting('bedtimeMin', m)} />
      <Label>Daily habits</Label>
      {s.habits.map((h) => (
        <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
          <Text style={{ color: c.ink, flex: 1, fontSize: 15 }}>{h.title}</Text>
          <Btn title="Remove" onPress={() => removeHabit(h.id)} style={{ minHeight: 38 }} />
        </View>
      ))}
      <Field label="New habit" value={habit} onChangeText={setHabit} placeholder="e.g. Read 10 pages" onSubmitEditing={() => { if (habit.trim()) { addHabit(habit); setHabit(''); } }} />
      <Btn title="Add habit" onPress={() => { if (habit.trim()) { addHabit(habit); setHabit(''); } }} style={{ marginTop: 8 }} />
      <Btn title="Done" kind="primary" onPress={onClose} style={{ marginTop: 18 }} />
      <Text style={{ color: c.mute, fontSize: 12, marginTop: 18, textAlign: 'center' }}>Discipliner {appVersionLabel()}</Text>
    </Sheet>
  );
}
