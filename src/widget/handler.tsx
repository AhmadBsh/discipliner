import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { togglePrayer, toggleTask } from '../data/db';
import { readToday } from '../data/today';
import { LiveStatus } from '../../modules/live-status';
import type { PrayerKey } from '../domain/types';
import { reschedule } from '../services/notifications';
import { syncNow } from '../services/sync';
import { renderToday } from './TodayWidget';

export const WIDGET_NAME = 'Today';

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetInfo.widgetName !== WIDGET_NAME) return;
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(renderToday(readToday(), props.widgetInfo));
      if (props.widgetAction === 'WIDGET_UPDATE' && LiveStatus.takeFullRefresh()) {
        // At every prayer/task change point and about every 30 min, not on the minute countdown: pull what Claude added, keep alerts fresh.
        await syncNow(10000);
        props.renderWidget(renderToday(readToday(), props.widgetInfo));
        await reschedule();
      }
      break;
    case 'WIDGET_CLICK': {
      const d = props.clickActionData ?? {};
      if (props.clickAction === 'TOGGLE_TASK' && typeof d.id === 'number') toggleTask(d.id);
      if (props.clickAction === 'TOGGLE_PRAYER' && typeof d.prayer === 'string') togglePrayer(d.prayer as PrayerKey);
      props.renderWidget(renderToday(readToday(), props.widgetInfo));
      await reschedule();
      await syncNow(10000);
      break;
    }
    default:
      break;
  }
}
