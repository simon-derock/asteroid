// Calendar dates as `YYYY-MM-DD`, the way the contract writes them.

export const FIRST_DATE = "1900-01-01";
export const LAST_DATE = "2099-12-31";

export interface DateParts {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  readonly day: number;
  /** 0 is Sunday. */
  readonly weekday: number;
}

/** Undefined when there is no such day or it is outside the supported range (TIME-003). */
export function isoDate(year: number, month: number, day: number): string | undefined {
  const at = new Date(Date.UTC(year, month - 1, day));
  const text = Number.isNaN(at.getTime()) ? "" : at.toISOString().slice(0, 10);
  const same = at.getUTCMonth() === month - 1 && at.getUTCDate() === day;
  return same && text >= FIRST_DATE && text <= LAST_DATE ? text : undefined;
}

export function partsOf(iso: string): DateParts {
  const at = new Date(`${iso}T00:00:00Z`);
  return {
    year: at.getUTCFullYear(),
    month: at.getUTCMonth() + 1,
    day: at.getUTCDate(),
    weekday: at.getUTCDay(),
  };
}

export function addDays(iso: string, days: number): string {
  const at = new Date(`${iso}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return clamp(at.toISOString().slice(0, 10));
}

/** The same day some months later, or the last day of that month when it is shorter. */
export function addMonths(iso: string, months: number): string {
  const { year, month, day } = partsOf(iso);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  const at = new Date(Date.UTC(year, month - 1 + months, Math.min(day, last)));
  return clamp(at.toISOString().slice(0, 10));
}

function clamp(iso: string): string {
  if (iso < FIRST_DATE) return FIRST_DATE;
  return iso > LAST_DATE ? LAST_DATE : iso;
}

/** The date and time on the wall at a place. For display only: the engine has its own zone rules. */
export function wallClock(at: number, zone: string): { date: string; hour: number; time: string } {
  const text = new Date(at).toLocaleString("sv-SE", { timeZone: zone });
  return { date: text.slice(0, 10), hour: Number(text.slice(11, 13)), time: text.slice(11, 16) };
}
