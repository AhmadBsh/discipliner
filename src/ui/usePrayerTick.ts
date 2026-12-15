import { getSettings, setSetting, togglePrayer } from '../data/db';
import { quoteFor } from '../domain/quotes';
import type { PrayerKey } from '../domain/types';
import { usePop } from './kit';

/** Tick or untick a prayer; when ticked, show that prayer's hadith popup unless switched off. */
export function usePrayerTick() {
  const { popup } = usePop();
  return (k: PrayerKey) => {
    const on = togglePrayer(k);
    const s = getSettings();
    if (on && s.hadithPopup) {
      const n = s.quoteCounters[k] ?? 0;
      popup(quoteFor(k, n), 3000);
      setSetting('quoteCounters', { ...s.quoteCounters, [k]: n + 1 }, true);
    }
  };
}
