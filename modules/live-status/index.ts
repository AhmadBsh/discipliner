import { requireOptionalNativeModule } from 'expo';

interface LiveStatusNative {
  schedule(times: number[], titles: string[], bodies: string[]): void;
  show(title: string, body: string): void;
  clear(): void;
  refreshWidgets(): void;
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
  schedule: (items: { at: Date; title?: string; body?: string }[]) =>
    native && safe(() => native.schedule(items.map((i) => i.at.getTime()), items.map((i) => i.title ?? ''), items.map((i) => i.body ?? ''))),
  show: (title: string, body: string) => native && safe(() => native.show(title, body)),
  clear: () => native && safe(() => native.clear()),
  refreshWidgets: () => native && safe(() => native.refreshWidgets()),
};
