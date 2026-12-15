import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { readToday } from '../data/today';
import { renderToday } from './TodayWidget';
import { WIDGET_NAME } from './handler';

let t: ReturnType<typeof setTimeout> | null = null;
/** Redraw the home screen widget after the app changes data. */
export function updateWidgetSoon() {
  if (Platform.OS !== 'android') return;
  if (t) clearTimeout(t);
  t = setTimeout(() => {
    t = null;
    requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: (info) => renderToday(readToday(), info) }).catch(() => {});
  }, 300);
}
