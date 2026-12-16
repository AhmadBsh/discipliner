export interface ScoreInput {
  prayersDone: number;
  tasksPlanned: number;
  tasksDone: number;
  habitsTotal: number;
  habitsDone: number;
}

/**
 * Discipline score 0-100: prayers 50, tasks 30, habits 20.
 * A part with nothing in it today is left out and the rest scaled up.
 */
export function disciplineScore(s: ScoreInput): number {
  const parts: [number, number][] = [[50, s.prayersDone / 5]];
  if (s.tasksPlanned > 0) parts.push([30, Math.min(1, s.tasksDone / s.tasksPlanned)]);
  if (s.habitsTotal > 0) parts.push([20, Math.min(1, s.habitsDone / s.habitsTotal)]);
  const w = parts.reduce((a, [x]) => a + x, 0);
  return Math.round(parts.reduce((a, [x, v]) => a + x * v, 0) * (100 / w));
}
