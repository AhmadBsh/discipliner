import { useEffect, useState } from 'react';
import { onChange } from '../data/db';
import { readToday, type TodayState } from '../data/today';
import { animateNextLayout } from './motion';

/** Today's state, refreshed on every data change and once a minute. */
export function useToday(): TodayState {
  const [s, set] = useState(() => readToday());
  useEffect(() => {
    const refresh = () => set(readToday());
    const off = onChange(() => {
      animateNextLayout();
      refresh();
    });
    const iv = setInterval(refresh, 30_000);
    return () => {
      off();
      clearInterval(iv);
    };
  }, []);
  return s;
}
