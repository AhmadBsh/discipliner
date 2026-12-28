import { requireOptionalNativeModule } from 'expo';

interface LiveStatusNative {
  schedule(times: number[], titles: string[], nexts: string[], shorts: string[], prayers: string[], prayerTimes: number[]): void;
  show(title: string, next: string, nextShort: string, prayer: string, prayerAt: number): void;
  clear(): void;
  refreshWidgets(): void;
  takeFullRefresh(): boolean;
}

export interface StatusText {
  title: string;
  next: string;
  nextShort: string;
  prayer: string;
  prayerAt: Date;
}

/** Native helper (Android): on-time widget refreshes and the sticky "Now and next" notification. Null in tests. */
const native = requireOptionalNativeModule<LiveStatusNative>('LiveStatus');

const safe = (f: () => void) => {
  try {
    f();
  } catch (e) {
    console.warn('live status', e);
  }
};

export const LiveStatus = {
  schedule: (items: ({ at: Date } & Partial<StatusText>)[]) =>
    native &&
    safe(() =>
      native.schedule(
        items.map((i) => i.at.getTime()),
        items.map((i) => i.title ?? ''),
        items.map((i) => i.next ?? ''),
        items.map((i) => i.nextShort ?? ''),
        items.map((i) => i.prayer ?? ''),
        items.map((i) => i.prayerAt?.getTime() ?? 0),
      ),
    ),
  show: (s: StatusText) => native && safe(() => native.show(s.title, s.next, s.nextShort, s.prayer, s.prayerAt.getTime())),
  clear: () => native && safe(() => native.clear()),
  refreshWidgets: () => native && safe(() => native.refreshWidgets()),
  /** False when a widget redraw is only the minute countdown, so the slower sync and alarm work can be skipped. */
  takeFullRefresh: (): boolean => {
    try {
      return native ? native.takeFullRefresh() : true;
    } catch {
      return true;
    }
  },
};
