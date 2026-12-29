// The months in which a recipe can be prepared (recipes.available_months): month numbers
// 1-12 in ascending order. An empty list means all year, which is the default.

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** E.g. "Jun". */
export const shortName = (month: number) => MONTH_NAMES[month - 1].slice(0, 3);

export type Season = "winter" | "spring" | "summer" | "autumn";

export const SEASONS: { id: Season; label: string; months: number[] }[] = [
  { id: "spring", label: "Spring", months: [3, 4, 5] },
  { id: "summer", label: "Summer", months: [6, 7, 8] },
  { id: "autumn", label: "Autumn", months: [9, 10, 11] },
  { id: "winter", label: "Winter", months: [12, 1, 2] },
];

export function seasonOf(month: number): Season {
  return SEASONS.find((s) => s.months.includes(month))!.id;
}

/** Sorted and without duplicates; all twelve months become "all year". */
export function normalizeMonths(months: number[]): number[] {
  const unique = [...new Set(months)].sort((a, b) => a - b);
  return unique.length === 12 ? [] : unique;
}

/** Months from a request body, or null if they are not valid. */
export function parseMonths(input: unknown): number[] | null {
  if (!Array.isArray(input)) return null;
  if (!input.every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) return null;
  return normalizeMonths(input);
}

export function isAvailableIn(months: number[], month: number): boolean {
  return months.length === 0 || months.includes(month);
}

/**
 * The current month in Poland. A fixed time zone, so that the server (UTC on Vercel) and
 * the browser agree.
 */
export function currentMonth(now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Europe/Warsaw" }).format(now),
  );
}

/** E.g. "Jun–Oct", "Sep–Feb" or "May, Sep–Oct". */
export function formatMonths(months: number[]): string {
  if (months.length === 0 || months.length === 12) return "All year";
  const has = (month: number) => months.includes(month);
  const next = (month: number) => (month % 12) + 1;
  const previous = (month: number) => (month === 1 ? 12 : month - 1);

  return normalizeMonths(months)
    .filter((month) => !has(previous(month))) // where a run of months starts
    .map((start) => {
      let end = start;
      while (has(next(end))) end = next(end);
      return start === end ? shortName(start) : `${shortName(start)}–${shortName(end)}`;
    })
    .join(", ");
}

/**
 * The first month of the period the recipe is in now or, out of season, of its next one.
 * `months` must not be empty.
 */
export function periodStart(months: number[], month: number): number {
  if (!months.includes(month)) return months.find((m) => m > month) ?? months[0];
  const previous = (m: number) => (m === 1 ? 12 : m - 1);
  let start = month;
  while (months.includes(previous(start)) && previous(start) !== month) start = previous(start);
  return start;
}

/** "Available now", or when the recipe is available again: "Back in June". */
export function availabilityStatus(months: number[], month: number): string {
  if (isAvailableIn(months, month)) return "Available now";
  return `Back in ${MONTH_NAMES[periodStart(months, month) - 1]}`;
}
