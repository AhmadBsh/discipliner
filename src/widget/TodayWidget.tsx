import React from 'react';
import { FlexWidget, ListWidget, TextWidget } from 'react-native-android-widget';
import { fmtIn, fmtTime } from '../domain/dates';
import type { TodayState } from '../data/today';
import { orgName } from '../data/today';
import { AREAS, PRAYERS } from '../domain/types';

type Hex = `#${string}`;
const C = {
  light: { bg: '#f7f4ef', card: '#ffffff', ink: '#14201f', mute: '#5d6967' },
  dark: { bg: '#121a19', card: '#1b2524', ink: '#eef2f0', mute: '#9aa8a5' },
};
const STATUS: Record<string, Hex> = { ok: '#22a55a', now: '#f59e0b', late: '#e5484d', soon: '#00000000' };
import { ALPHA, DEFAULT_WIDGET, type WidgetPrefs } from './prefs';

interface Size {
  width: number;
  height: number;
}

function Body({ s, mode, size }: { s: TodayState; mode: 'light' | 'dark'; size: Size }) {
  const p: WidgetPrefs = { ...DEFAULT_WIDGET, ...s.settings.widget };
  const c = C[mode];
  const bg = (c.bg + ALPHA[p.style]) as Hex;
  const card = (c.card + (p.style === 'clear' ? '99' : 'ff')) as Hex;
  const ink = c.ink as Hex;
  const mute = c.mute as Hex;
  const narrow = size.width < 200;
  const tiny = size.height < 100; // one row only
  const short = size.height < 190; // no list, just the next task
  const np = s.nextPrayer;
  const mins = (np.at.getTime() - s.now.getTime()) / 60000;
  const open = s.slots.filter((x) => !x.task.doneAt);
  const due = PRAYERS.find((k) => s.status[k.key] === 'now');
  const showTasks = p.tasks && !tiny;

  const header = (
    <FlexWidget clickAction="OPEN_APP" style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {p.prayer ? (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={`${np.name} ${fmtTime(np.at)}`} style={{ fontSize: narrow ? 13 : 15, fontWeight: '700', color: ink }} />
          <TextWidget text={`in ${fmtIn(mins)}`} style={{ fontSize: 12, color: mute }} />
        </FlexWidget>
      ) : (
        <TextWidget text="Today" style={{ fontSize: 15, fontWeight: '700', color: ink }} />
      )}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        {p.prayer && !(narrow && p.score)
          ? PRAYERS.map((k) => (
              <FlexWidget
                key={k.key}
                style={{ width: 10, height: 10, borderRadius: 5, marginLeft: 4, backgroundColor: STATUS[s.status[k.key]], borderWidth: 1, borderColor: s.status[k.key] === 'soon' ? mute : STATUS[s.status[k.key]] }}
              />
            ))
          : null}
        {p.score ? (
          <FlexWidget style={{ marginLeft: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: '#e4572e', alignItems: 'center', justifyContent: 'center' }}>
            <TextWidget text={String(s.score)} style={{ fontSize: 14, fontWeight: '800', color: '#ffffff' }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );

  const dueBar =
    p.prayer && due && !tiny ? (
      <FlexWidget clickAction="TOGGLE_PRAYER" clickActionData={{ prayer: due.key }} style={{ width: 'match_parent', marginTop: 6, backgroundColor: '#f59e0b', borderRadius: 12, padding: 6, alignItems: 'center' }}>
        <TextWidget text={narrow ? `Prayed ${due.name}` : `Tap when you've prayed ${due.name}`} style={{ fontSize: 13, fontWeight: '700', color: '#3a2300' }} />
      </FlexWidget>
    ) : null;

  const row = (x: (typeof open)[number]) => {
    const org = orgName(s.orgs, x.task.orgId);
    const isNow = s.current?.task.id === x.task.id;
    return (
      <FlexWidget
        key={x.task.id}
        clickAction="TOGGLE_TASK"
        clickActionData={{ id: x.task.id }}
        style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', backgroundColor: card, borderRadius: 12, padding: 7, marginBottom: 5, borderWidth: isNow ? 2 : 0, borderColor: '#e4572e' }}
      >
        <FlexWidget style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: AREAS[x.task.area].color as Hex, marginRight: 8 }} />
        <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
          <TextWidget text={x.task.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontWeight: '600', color: ink }} />
          <TextWidget text={`${isNow ? 'Now · ' : ''}${fmtTime(x.start)}${narrow ? '' : ` · ${AREAS[x.task.area].name}${org ? ' · ' + org : ''}`}`} maxLines={1} truncate="END" style={{ fontSize: 11, color: mute }} />
        </FlexWidget>
      </FlexWidget>
    );
  };

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: bg, borderRadius: 22, padding: tiny ? 8 : 12, flexDirection: 'column', justifyContent: tiny ? 'center' : 'flex-start' }}>
      {p.prayer || p.score || !showTasks ? header : null}
      {dueBar}
      {showTasks ? (
        short ? (
          open[0] ? (
            <FlexWidget style={{ width: 'match_parent', marginTop: 6 }}>{row(open[0])}</FlexWidget>
          ) : (
            <TextWidget text="All done for today" style={{ fontSize: 12, color: mute, marginTop: 6 }} />
          )
        ) : (
          <>
            <TextWidget text={open.length ? `Today · ${s.slots.length - open.length} of ${s.slots.length} done` : s.slots.length ? 'All tasks done today' : 'Nothing planned yet'} style={{ fontSize: 12, color: mute, marginTop: 8, marginBottom: 4 }} />
            <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>{open.slice(0, 12).map(row)}</ListWidget>
          </>
        )
      ) : null}
    </FlexWidget>
  );
}

export function renderToday(s: TodayState, size: Size = { width: 320, height: 260 }) {
  const forced = s.settings.theme;
  if (forced) return <Body s={s} mode={forced} size={size} />;
  return { light: <Body s={s} mode="light" size={size} />, dark: <Body s={s} mode="dark" size={size} /> };
}
