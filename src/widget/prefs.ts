/** Background alpha for each widget style. */
export const ALPHA = { solid: 'ff', soft: 'cc', clear: '66' } as const;

export interface WidgetPrefs {
  style: keyof typeof ALPHA;
}
export const DEFAULT_WIDGET: WidgetPrefs = { style: 'solid' };
