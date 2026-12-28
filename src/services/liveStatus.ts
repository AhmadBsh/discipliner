import { LiveStatus } from '../../modules/live-status';
import type { TodayState } from '../data/today';
import { statusPlan } from '../domain/liveStatus';

/**
 * Keep the widget and the sticky "Now and next" notification on time while the app is closed:
 * a native alarm at every change point (prayer starts and ends, task starts and ends, midnight)
 * redraws the widget and swaps in the status line worked out here for that moment. In between,
 * a once-a-minute tick (only while the phone is awake) keeps the time left to the next prayer right.
 */
export function refreshLive(st: TodayState) {
  const plan = statusPlan(st.now, st.times, st.slots, st.prayed);
  const on = st.settings.liveStatus;
  LiveStatus.schedule(plan.points.map((p) => (on ? p : { at: p.at })));
  if (on) LiveStatus.show(plan.current);
  else LiveStatus.clear();
}
