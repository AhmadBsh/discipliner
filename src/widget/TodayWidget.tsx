import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { TodayState } from '../data/today';
import { leftText, nextText, nowText, viewAt } from '../domain/liveStatus';
import { AREAS } from '../domain/types';
import { ALPHA, DEFAULT_WIDGET, type WidgetPrefs } from './prefs';

type Hex = `#${string}`;
const C = {
  light: { bg: '#f7f4ef', ink: '#14201f', mute: '#5d6967', accent: '#0f4c4a' },
  dark: { bg: '#121a19', ink: '#eef2f0', mute: '#9aa8a5', accent: '#7fd1c7' },
};
const PRAY: Hex = '#f59e0b';

interface Size {
  width: number;
  height: number;
}

type Action = { clickAction: string; clickActionData?: Record<string, unknown> };

/** Three lines: Now, Next, and the time left for the next prayer. */
function Body({ s, mode, size }: { s: TodayState; mode: 'light' | 'dark'; size: Size }) {
  const p: WidgetPrefs = { ...DEFAULT_WIDGET, ...s.settings.widget };
  const c = C[mode];
  const bg = (c.bg + ALPHA[p.style]) as Hex;
  const ink = c.ink as Hex;
  const mute = c.mute as Hex;
  const accent = c.accent as Hex;
  const v = viewAt(s.now, s.times, s.slots, s.prayed);
  const left = leftText(s.now, v.prayer);

  // one row only: plain lines, too small to tick safely, so a tap opens the app
  if (size.height < 100) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ height: 'match_parent', width: 'match_parent', backgroundColor: bg, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 4, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget text={`Now: ${nowText(v)}`} maxLines={1} truncate="END" style={{ fontSize: 13, fontWeight: '700', color: ink }} />
        <TextWidget text={`Next: ${nextText(v)}`} maxLines={1} truncate="END" style={{ fontSize: 11, color: mute }} />
        <TextWidget text={left} maxLines={1} truncate="END" style={{ fontSize: 11, fontWeight: '700', color: accent }} />
      </FlexWidget>
    );
  }

  const big = size.height >= 190;
  const tick = (id: number): Action => ({ clickAction: 'TOGGLE_TASK', clickActionData: { id } });
  const line = (label: string, text: string, main: boolean, ring: Hex | null, action: Action) => (
    <FlexWidget {...action} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', paddingVertical: big ? 6 : 2 }}>
      {ring ? <FlexWidget style={{ width: big ? 22 : 16, height: big ? 22 : 16, borderRadius: big ? 11 : 8, borderWidth: 2, borderColor: ring, marginRight: 8 }} /> : null}
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        {big ? <TextWidget text={label} style={{ fontSize: 12, color: mute }} /> : null}
        <TextWidget
          text={big ? text : `${label}: ${text}`}
          maxLines={1}
          truncate="END"
          style={{ fontSize: main ? (big ? 20 : 16) : big ? 16 : 13, fontWeight: main ? '700' : '500', color: main || big ? ink : mute }}
        />
      </FlexWidget>
    </FlexWidget>
  );

  const open: Action = { clickAction: 'OPEN_APP' };
  const n = v.now;
  const nowLine =
    n.kind === 'task'
      ? line('Now', nowText(v), true, AREAS[n.slot.task.area].color as Hex, tick(n.slot.task.id))
      : n.kind === 'prayer'
        ? line('Now', nowText(v), true, PRAY, { clickAction: 'TOGGLE_PRAYER', clickActionData: { prayer: n.key } })
        : line('Now', nowText(v), true, null, open);
  const nextLine = v.next ? line('Next', nextText(v), false, AREAS[v.next.task.area].color as Hex, tick(v.next.task.id)) : line('Next', nextText(v), false, null, open);

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: bg, borderRadius: 22, paddingHorizontal: 14, paddingVertical: big ? 14 : 8, flexDirection: 'column', justifyContent: 'center' }}>
      {nowLine}
      {nextLine}
      <FlexWidget clickAction="OPEN_APP" style={{ width: 'match_parent', paddingVertical: big ? 8 : 2 }}>
        <TextWidget text={left} maxLines={1} truncate="END" style={{ fontSize: big ? 18 : 14, fontWeight: '700', color: accent }} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderToday(s: TodayState, size: Size = { width: 320, height: 260 }) {
  const forced = s.settings.theme;
  if (forced) return <Body s={s} mode={forced} size={size} />;
  return { light: <Body s={s} mode="light" size={size} />, dark: <Body s={s} mode="dark" size={size} /> };
}
