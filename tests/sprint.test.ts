import { describe, expect, it } from 'vitest';
import { currentSprint, sprintDates, sprintShortName, todayIn } from '../src/foundation/sprint';

const v = (id: number, name: string, status = 'open') => ({ id, name, status });

describe('sprint helpers', () => {
  it('short name is the text before the first " - "', () => {
    expect(sprintShortName('Sprint123 - Nov30 - Dec05')).toBe('Sprint123');
  });

  it('picks the sprint by date, not by name (two sprints can share a number)', () => {
    const vs = [v(1122, 'Sprint123 - Nov23 - Nov28'), v(1123, 'Sprint123 - Nov30 - Dec05'), v(1124, 'Sprint124 - Dec07 - Dec12'), v(9, 'Backlog')];
    expect(currentSprint(vs, [2026, 12, 2])?.id).toBe(1123);
    expect(currentSprint(vs, [2026, 12, 7])?.id).toBe(1124);
    expect(currentSprint(vs, [2026, 12, 12])?.id).toBe(1124);
    expect(currentSprint(vs, [2026, 12, 6])).toBeUndefined();
  });

  it('an old open sprint with the same day/month loses to the newest; closed ones are skipped', () => {
    expect(currentSprint([v(992, 'Sprint72 - Dec1 - Dec6'), v(1123, 'Sprint123 - Nov30 - Dec05')], [2026, 12, 2])?.id).toBe(1123);
    expect(currentSprint([v(1, 'Sprint1 - Dec01 - Dec05', 'closed')], [2026, 12, 2])).toBeUndefined();
  });

  it('a due date gives the year, so an old sprint with the same day/month is not current', () => {
    const d = (id: number, name: string, due_date: string) => ({ id, name, status: 'open', due_date });
    const old = d(992, 'Sprint72 - Dec1 - Dec6', '2025-12-06');
    expect(currentSprint([old], [2026, 12, 2])).toBeUndefined();
    expect(currentSprint([old], [2025, 12, 3])?.id).toBe(992);
    expect(currentSprint([old, d(1123, 'Sprint123 - Nov30 - Dec05', '2026-12-05')], [2026, 12, 2])?.id).toBe(1123);
    expect(sprintDates('Sprint123 - Nov30 - Dec05')).toBe('Nov30 - Dec05');
    expect(sprintDates('Backlog')).toBe('');
  });

  it('a sprint can straddle New Year', () => {
    const vs = [v(1, 'Sprint128 - Dec28 - Jan02')];
    expect(currentSprint(vs, [2026, 12, 30])?.id).toBe(1);
    expect(currentSprint(vs, [2027, 1, 1])?.id).toBe(1);
    expect(currentSprint(vs, [2027, 1, 3])).toBeUndefined();
  });

  it('today is the date in the configured zone', () => {
    const ms = Date.UTC(2026, 11, 1, 20, 0, 0); // 2026-12-01T20:00Z
    expect(todayIn(ms, 330)).toEqual([2026, 12, 2]);
    expect(todayIn(ms, 0)).toEqual([2026, 12, 1]);
  });
});
