/**
 * Sprint helpers for Linways version names like "Sprint123 - Nov30 - Dec05" (no year in the name; some are unpadded,
 * "Dec1 - Dec6"). Old sprints stay open, so a past year's "Dec1 - Dec6" also matches today's day/month: the newest
 * id wins.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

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

/** True when `today` (y, m, d) falls inside the sprint named "SprintN - Mon d - Mon d", in whichever year fits. */
function containsToday(name: string, today: [number, number, number]): boolean {
  const parts = name.split(' - ').slice(1);
  if (parts.length < 2) return false;
  const a = monthDay(parts[0]!);
  const b = monthDay(parts[1]!);
  if (!a || !b) return false;
  const t = dayNumber(...today);
  for (const y of [today[0] - 1, today[0], today[0] + 1]) {
    const start = dayNumber(y, a[0], a[1]);
    const end = dayNumber(b[0] < a[0] ? y + 1 : y, b[0], b[1]);
    if (start <= t && t <= end) return true;
  }
  return false;
}

/** Today's civil date in a zone `offsetMinutes` east of UTC (India = 330). */
export function todayIn(nowMs: number, offsetMinutes: number): [number, number, number] {
  const d = new Date(nowMs + offsetMinutes * 60000);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}

/** The open sprint whose dates contain `today`; ties go to the newest id. */
export function currentSprint<T extends { id: number; name: string; status: string }>(
  versions: T[],
  today: [number, number, number],
): T | undefined {
  return versions
    .filter(v => v.status === 'open' && containsToday(v.name, today))
    .sort((x, y) => y.id - x.id)[0];
}
