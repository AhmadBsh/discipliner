import React from 'react';
import { FlexWidget, ListWidget, TextWidget } from 'react-native-android-widget';
import { fmtIn, fmtTime } from '../domain/dates';
import type { TodayState } from '../data/today';
import { orgName } from '../data/today';
import { AREAS, PRAYERS } from '../domain/types';

type Hex = `#${string}`;
const C = {
  light: { bg: '#f7f4ef' as Hex, card: '#ffffff' as Hex, ink: '#14201f' as Hex, mute: '#5d6967' as Hex, line: '#e4ded5' as Hex },
  dark: { bg: '#121a19' as Hex, card: '#1b2524' as Hex, ink: '#eef2f0' as Hex, mute: '#9aa8a5' as Hex, line: '#26312f' as Hex },
};
const STATUS: Record<string, Hex> = { ok: '#22a55a', now: '#f59e0b', late: '#e5484d', soon: '#00000000' };

function Body({ s, mode }: { s: TodayState; mode: 'light' | 'dark' }) {
  const c = C[mode];
  const np = s.nextPrayer;
  const mins = (np.at.getTime() - s.now.getTime()) / 60000;
  const items = s.slots.filter((x) => !x.task.doneAt).slice(0, 8);
  const done = s.slots.filter((x) => x.task.doneAt).length;
  // The prayer whose time is in now and not ticked, so it can be ticked from the widget.
  const due = PRAYERS.find((p) => s.status[p.key] === 'now');
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 22, padding: 12, flexDirection: 'column' }}>
      <FlexWidget clickAction="OPEN_APP" style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={`${np.name} ${fmtTime(np.at)}`} style={{ fontSize: 15, fontWeight: '700', color: c.ink }} />
          <TextWidget text={`in ${fmtIn(mins)}`} style={{ fontSize: 12, color: c.mute }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          {PRAYERS.map((p) => (
            <FlexWidget
              key={p.key}
              style={{ width: 10, height: 10, borderRadius: 5, marginLeft: 4, backgroundColor: STATUS[s.status[p.key]], borderWidth: 1, borderColor: s.status[p.key] === 'soon' ? c.mute : STATUS[s.status[p.key]] }}
            />
          ))}
          <FlexWidget style={{ marginLeft: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: '#e4572e', alignItems: 'center', justifyContent: 'center' }}>
            <TextWidget text={String(s.score)} style={{ fontSize: 15, fontWeight: '800', color: '#ffffff' }} />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
      {due ? (
        <FlexWidget
          clickAction="TOGGLE_PRAYER"
          clickActionData={{ prayer: due.key }}
          style={{ width: 'match_parent', marginTop: 8, backgroundColor: '#f59e0b', borderRadius: 12, padding: 8, alignItems: 'center' }}
        >
          <TextWidget text={`Tap when you've prayed ${due.name}`} style={{ fontSize: 13, fontWeight: '700', color: '#3a2300' }} />
        </FlexWidget>
      ) : null}
      <TextWidget
        text={items.length ? `Today · ${done} of ${s.slots.length} done` : s.slots.length ? 'All tasks done today' : 'Nothing planned yet'}
        style={{ fontSize: 12, color: c.mute, marginTop: 8, marginBottom: 4 }}
      />
      <ListWidget style={{ height: 'match_parent', width: 'match_parent' }}>
        {items.map((x) => {
          const org = orgName(s.orgs, x.task.orgId);
          const isNow = s.current?.task.id === x.task.id;
          return (
            <FlexWidget
              key={x.task.id}
              clickAction="TOGGLE_TASK"
              clickActionData={{ id: x.task.id }}
              style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 12, padding: 8, marginBottom: 6, borderWidth: isNow ? 2 : 0, borderColor: '#e4572e' }}
            >
              <FlexWidget style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: AREAS[x.task.area].color as Hex, marginRight: 8 }} />
              <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
                <TextWidget text={x.task.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontWeight: '600', color: c.ink }} />
                <TextWidget
                  text={`${isNow ? 'Now · ' : ''}${fmtTime(x.start)} · ${AREAS[x.task.area].name}${org ? ' · ' + org : ''}`}
                  maxLines={1}
                  truncate="END"
                  style={{ fontSize: 11, color: c.mute }}
                />
              </FlexWidget>
            </FlexWidget>
          );
        })}
      </ListWidget>
    </FlexWidget>
  );
}


export function renderToday(s: TodayState) {
  const forced = s.settings.theme;
  if (forced) return <Body s={s} mode={forced} />;
  return { light: <Body s={s} mode="light" />, dark: <Body s={s} mode="dark" /> };
}
