/**
 * Sprint helpers for Linways version names like "Sprint123 - Nov30 - Dec05" (no year in the name; some are unpadded,
 * "Dec1 - Dec6"). Redmine stores only the sprint's END date (`due_date`, with the year); the start exists only in the
 * name. With a due date the range is exact; without one, old sprints stay open and a past year's "Dec1 - Dec6" also
 * matches today's day/month, so the newest id wins.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Sprint123 - Nov30 - Dec05" → "Nov30 - Dec05" ('' when the name carries no dates). */
export function sprintDates(name: string): string {
  return name.split(' - ').slice(1).join(' - ').trim().replace(/\s+/g, ' ');
}

/** "Sprint123 - Nov30 - Dec05" → "Sprint123". */
export function sprintShortName(name: string): string {
  return name.split(' - ')[0]!.trim().replace(/\s+/g, ' ');
}

function monthDay(s: string): [number, number] | null {
  const m = /^([A-Za-z]{3})[A-Za-z]*\s*(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.toLowerCase()) + 1;
  const day = Number(m[2]);
  return month > 0 && day >= 1 && day <= 31 ? [month, day] : null;
}

const dayNumber = (y: number, m: number, d: number): number => Math.floor(Date.UTC(y, m - 1, d) / 86400000);

/** Day range of a sprint: end = `due_date` when set (the year comes with it), start from the name just before it. */
function range(name: string, dueDate: string | null | undefined, today: [number, number, number]): [number, number] | null {
  const parts = name.split(' - ').slice(1);
  if (parts.length < 2) return null;
  const a = monthDay(parts[0]!);
  const b = monthDay(parts[1]!);
  if (!a || !b) return null;
  const due = dueDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate) : null;
  if (due) {
    const end = dayNumber(Number(due[1]), Number(due[2]), Number(due[3]));
    for (const y of [Number(due[1]), Number(due[1]) - 1]) {
      const start = dayNumber(y, a[0], a[1]);
      if (start <= end && end - start <= 45) return [start, end];
    }
    return null;
  }
  const t = dayNumber(...today);
  for (const y of [today[0] - 1, today[0], today[0] + 1]) {
    const start = dayNumber(y, a[0], a[1]);
    const end = dayNumber(b[0] < a[0] ? y + 1 : y, b[0], b[1]);
    if (start <= t && t <= end) return [start, end];
  }
  return null;
}

/** Today's civil date in a zone `offsetMinutes` east of UTC (India = 330). */
export function todayIn(nowMs: number, offsetMinutes: number): [number, number, number] {
  const d = new Date(nowMs + offsetMinutes * 60000);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

/** The open sprint whose dates contain `today`; ties go to the newest id. */
export function currentSprint<T extends { id: number; name: string; status: string; due_date?: string | null }>(
  versions: T[],
  today: [number, number, number],
): T | undefined {
  const t = dayNumber(...today);
  return versions
    .filter(v => {
      const r = v.status === 'open' ? range(v.name, v.due_date, today) : null;
      return r !== null && r[0] <= t && t <= r[1];
    })
    .sort((x, y) => y.id - x.id)[0];
}
