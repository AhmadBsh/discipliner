/** Background alpha for each widget style. */
export const ALPHA = { solid: 'ff', soft: 'cc', clear: '66' } as const;

export interface WidgetPrefs {
  prayer: boolean;
  score: boolean;
  tasks: boolean;
  style: keyof typeof ALPHA;
}
export const DEFAULT_WIDGET: WidgetPrefs = { prayer: true, score: true, tasks: true, style: 'solid' };
