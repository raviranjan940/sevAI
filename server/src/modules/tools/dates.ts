/** Start and end of a day given as "today", "tomorrow" or an ISO date. */
export function dayRange(day: string): [Date, Date] {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  if (day === 'tomorrow') base.setDate(base.getDate() + 1);
  else if (day && day !== 'today') {
    const parsed = new Date(day);
    if (!Number.isNaN(parsed.getTime())) {
      parsed.setHours(0, 0, 0, 0);
      return [parsed, new Date(parsed.getTime() + 86400_000)];
    }
  }
  return [base, new Date(base.getTime() + 86400_000)];
}
