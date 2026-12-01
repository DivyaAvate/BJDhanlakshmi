/**
 * Global Indian Standard Time (IST) Utility
 * Asia/Kolkata (UTC+05:30)
 *
 * Provides authoritative, immutable timezone conversions, calendar-day boundary
 * calculations, SQL half-open interval generators, and display formatters.
 *
 * Designed to run consistently in Node.js (backend) and browser (frontend).
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

export interface ISTCalendarParts {
  year: number;
  month: number; // 1 - 12
  day: number;   // 1 - 31
  hour: number;  // 0 - 23
  minute: number;// 0 - 59
  second: number;// 0 - 59
}

export interface DateFilterResult {
  sql: string;
  params: string[];
  error?: string;
  startDate?: string;
  endDate?: string;
  nextDayDate?: string;
}

/**
 * Returns calendar date and time parts in Asia/Kolkata for a given instant.
 */
export function getISTCalendarParts(date: Date = new Date()): ISTCalendarParts {
  const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });

  const parts: Record<string, number> = {};
  formatter.formatToParts(d).forEach(p => {
    if (p.type !== 'literal') {
      parts[p.type] = parseInt(p.value, 10);
    }
  });

  return {
    year: parts.year || d.getUTCFullYear(),
    month: parts.month || 1,
    day: parts.day || 1,
    hour: (parts.hour === 24 ? 0 : parts.hour) || 0,
    minute: parts.minute || 0,
    second: parts.second || 0
  };
}

/**
 * Formats integer parts into a strict YYYY-MM-DD string.
 */
export function formatYMD(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Computes the calendar date YYYY-MM-DD of the following day.
 * Safely handles month rolls, leap days, and year transitions without timezone drift.
 */
export function getNextDayYMD(ymdStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return ymdStr;
  const [y, m, d] = ymdStr.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return formatYMD(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

/**
 * Computes the calendar date YYYY-MM-DD of the previous day.
 */
export function getPreviousDayYMD(ymdStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return ymdStr;
  const [y, m, d] = ymdStr.split('-').map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return formatYMD(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate());
}

/**
 * Adds or subtracts N days to a YYYY-MM-DD calendar date string.
 */
export function addDaysYMD(ymdStr: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return ymdStr;
  const [y, m, d] = ymdStr.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + days));
  return formatYMD(target.getUTCFullYear(), target.getUTCMonth() + 1, target.getUTCDate());
}

/**
 * Adds or subtracts N years to a YYYY-MM-DD calendar date string, safely handling leap years.
 */
export function addYearsYMD(ymdStr: string, years: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return ymdStr;
  const [y, m, d] = ymdStr.split('-').map(Number);
  let newD = d;
  if (m === 2 && d === 29) {
    const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
    if (!isLeap(y + years)) {
      newD = 28;
    }
  }
  return formatYMD(y + years, m, newD);
}

/**
 * Returns today's date in IST plus N years as YYYY-MM-DD.
 */
export function getExpiryDateIST(years: number = 1): string {
  return addYearsYMD(getTodayIST(), years);
}

/**
 * Returns today's calendar date string (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIST(): string {
  const parts = getISTCalendarParts();
  return formatYMD(parts.year, parts.month, parts.day);
}

/**
 * Returns yesterday's calendar date string (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getYesterdayIST(): string {
  return getPreviousDayYMD(getTodayIST());
}

/**
 * Returns tomorrow's calendar date string (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTomorrowIST(): string {
  return getNextDayYMD(getTodayIST());
}

/**
 * Safely parses any date input (ISO string, SQL string, Date, millisecond timestamp)
 * into a valid Date instant.
 * - Date-only strings ('YYYY-MM-DD') are pinned to 12:00 PM IST (noon) to guarantee
 *   the calendar date remains unambiguous regardless of UTC shifts.
 * - SQL strings ('YYYY-MM-DD HH:mm:ss') without an offset are treated as IST wall-clock time.
 */
export function parseToISTDate(input: unknown): Date | null {
  if (input === null || input === undefined || input === '') return null;

  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input;
  }

  if (typeof input === 'number') {
    const d = new Date(input);
    return isNaN(d.getTime()) ? null : d;
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;

    // Date-only YYYY-MM-DD: pin to 12:00:00 IST (06:30:00 UTC)
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d, 6, 30, 0));
    }

    // SQL format YYYY-MM-DD HH:mm:ss without timezone offset
    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}/.test(trimmed)) {
      const isoWithOffset = trimmed.replace(' ', 'T') + '+05:30';
      const d = new Date(isoWithOffset);
      if (!isNaN(d.getTime())) return d;
    }

    // Standard ISO string with Z or offset
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) return d;
  }

  return null;
}

/**
 * Formats any date input into a readable date string in Asia/Kolkata (e.g., '08 Oct 2026').
 */
export function formatISTDate(
  input: unknown,
  options: {
    day?: 'numeric' | '2-digit';
    month?: 'numeric' | '2-digit' | 'short' | 'long';
    year?: 'numeric' | '2-digit';
    fallback?: string;
  } = {}
): string {
  const d = parseToISTDate(input);
  if (!d) return options.fallback || '—';

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: options.day || '2-digit',
    month: options.month || 'short',
    year: options.year || 'numeric'
  }).format(d);
}

/**
 * Formats any date input into a readable date and time string in Asia/Kolkata
 * (e.g., '08 Oct 2026, 07:48 pm').
 */
export function formatISTDateTime(
  input: unknown,
  options: {
    day?: 'numeric' | '2-digit';
    month?: 'numeric' | '2-digit' | 'short' | 'long';
    year?: 'numeric' | '2-digit';
    hour?: 'numeric' | '2-digit';
    minute?: 'numeric' | '2-digit';
    second?: 'numeric' | '2-digit';
    hour12?: boolean;
    fallback?: string;
  } = {}
): string {
  const d = parseToISTDate(input);
  if (!d) return options.fallback || '—';

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: options.day || '2-digit',
    month: options.month || 'short',
    year: options.year || 'numeric',
    hour: options.hour || '2-digit',
    minute: options.minute || '2-digit',
    second: options.second || undefined,
    hour12: options.hour12 !== undefined ? options.hour12 : true
  }).format(d);
}

/**
 * Formats any date input strictly into YYYY-MM-DD in Asia/Kolkata.
 * Used for CSV exports, form defaults, and API query parameters.
 */
export function formatISTDateOnly(input: unknown): string {
  const d = parseToISTDate(input);
  if (!d) return '';

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(d);
}

/**
 * Formats any date input into a time string in Asia/Kolkata (e.g., '07:48 pm').
 */
export function formatISTTimeOnly(
  input: unknown,
  options: {
    hour?: 'numeric' | '2-digit';
    minute?: 'numeric' | '2-digit';
    second?: 'numeric' | '2-digit';
    hour12?: boolean;
    fallback?: string;
  } = {}
): string {
  const d = parseToISTDate(input);
  if (!d) return options.fallback || '—';

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: options.hour || '2-digit',
    minute: options.minute || '2-digit',
    second: options.second || undefined,
    hour12: options.hour12 !== undefined ? options.hour12 : true
  }).format(d);
}

/**
 * Computes exact boundaries for standard named date ranges in Asia/Kolkata.
 * Returns start timestamp string ('YYYY-MM-DD 00:00:00') and half-open next-day start ('YYYY-MM-DD 00:00:00').
 */
export function getNamedRangeBoundaries(range: string): { startStr: string; nextStr: string; error?: string } {
  const today = getTodayIST();
  const parts = getISTCalendarParts();

  switch (range.toLowerCase().trim()) {
    case 'today': {
      const next = getNextDayYMD(today);
      return { startStr: `${today} 00:00:00`, nextStr: `${next} 00:00:00` };
    }
    case 'tomorrow': {
      const tomorrow = getTomorrowIST();
      const next = getNextDayYMD(tomorrow);
      return { startStr: `${tomorrow} 00:00:00`, nextStr: `${next} 00:00:00` };
    }
    case 'yesterday': {
      const yesterday = getYesterdayIST();
      return { startStr: `${yesterday} 00:00:00`, nextStr: `${today} 00:00:00` };
    }
    case 'last_7_days': {
      const startDay = addDaysYMD(today, -6); // 7 full calendar days including today
      const next = getNextDayYMD(today);
      return { startStr: `${startDay} 00:00:00`, nextStr: `${next} 00:00:00` };
    }
    case 'last_30_days': {
      const startDay = addDaysYMD(today, -29); // 30 full calendar days including today
      const next = getNextDayYMD(today);
      return { startStr: `${startDay} 00:00:00`, nextStr: `${next} 00:00:00` };
    }
    case 'this_month': {
      const startDay = `${parts.year}-${String(parts.month).padStart(2, '0')}-01`;
      let nextMonthYear = parts.year;
      let nextMonth = parts.month + 1;
      if (nextMonth > 12) {
        nextMonth = 1;
        nextMonthYear += 1;
      }
      const nextDay = `${nextMonthYear}-${String(nextMonth).padStart(2, '0')}-01`;
      return { startStr: `${startDay} 00:00:00`, nextStr: `${nextDay} 00:00:00` };
    }
    case 'previous_month': {
      let prevMonthYear = parts.year;
      let prevMonth = parts.month - 1;
      if (prevMonth < 1) {
        prevMonth = 12;
        prevMonthYear -= 1;
      }
      const startDay = `${prevMonthYear}-${String(prevMonth).padStart(2, '0')}-01`;
      const nextDay = `${parts.year}-${String(parts.month).padStart(2, '0')}-01`;
      return { startStr: `${startDay} 00:00:00`, nextStr: `${nextDay} 00:00:00` };
    }
    default:
      return {
        startStr: '',
        nextStr: '',
        error: `Invalid date range '${range}'. Allowed ranges: today, tomorrow, yesterday, last_7_days, last_30_days, this_month, previous_month.`
      };
  }
}

/**
 * Universal backend SQL date filter builder.
 * Produces strictly parameterized half-open intervals:
 * `AND ${column} >= ? AND ${column} < ?`
 *
 * Guaranteed properties:
 * 1. Half-open intervals: covers 00:00:00.000 through 23:59:59.999 without millisecond clipping.
 * 2. Interprets all input calendar dates as Asia/Kolkata dates.
 * 3. Supports named ranges ('today', 'yesterday', 'last_7_days', etc.) and custom ranges.
 * 4. Parameterized: no raw string concatenation in SQL.
 */
export function buildISTDateFilter(query: any, column: string): DateFilterResult {
  if (!query) return { sql: '', params: [] };

  const { range, date_filter, date_preset, start_date, end_date, startDate, endDate, date, from, to, from_date, to_date } = query;
  const rawStart = (start_date || startDate || from || from_date || date || '').toString().trim();
  const rawEnd = (end_date || endDate || to || to_date || date || '').toString().trim();

  const presetCandidate = (range || date_filter || date_preset || '').toString().trim();
  const rawRange = (!['all', 'custom', 'custom_range'].includes(presetCandidate.toLowerCase())) ? presetCandidate : '';

  // 1. Named Range
  if (rawRange) {
    const boundaries = getNamedRangeBoundaries(rawRange);
    if (boundaries.error) {
      return { sql: '', params: [], error: boundaries.error };
    }
    return {
      sql: ` AND ${column} >= ? AND ${column} < ?`,
      params: [boundaries.startStr, boundaries.nextStr],
      startDate: boundaries.startStr,
      endDate: boundaries.nextStr,
      nextDayDate: boundaries.nextStr
    };
  }

  // 2. Custom Date Range (start_date / startDate, end_date / endDate)
  const dateRegex = /^\d{4}-\d{2}-\d{2}/;

  if (rawStart || rawEnd) {
    if (rawStart && rawEnd) {
      const startDateOnly = rawStart.slice(0, 10);
      const endDateOnly = rawEnd.slice(0, 10);

      if (!dateRegex.test(startDateOnly) || !dateRegex.test(endDateOnly)) {
        return { sql: '', params: [], error: "Invalid date format. Expected YYYY-MM-DD." };
      }

      if (startDateOnly > endDateOnly) {
        return { sql: '', params: [], error: "startDate cannot be after endDate." };
      }

      const startStr = `${startDateOnly} 00:00:00`;
      const nextDayStr = `${getNextDayYMD(endDateOnly)} 00:00:00`;

      return {
        sql: ` AND ${column} >= ? AND ${column} < ?`,
        params: [startStr, nextDayStr],
        startDate: startStr,
        endDate: nextDayStr,
        nextDayDate: nextDayStr
      };
    } else if (rawStart) {
      const startDateOnly = rawStart.slice(0, 10);
      if (!dateRegex.test(startDateOnly)) {
        return { sql: '', params: [], error: "Invalid startDate format. Expected YYYY-MM-DD." };
      }
      const startStr = `${startDateOnly} 00:00:00`;
      return {
        sql: ` AND ${column} >= ?`,
        params: [startStr],
        startDate: startStr
      };
    } else if (rawEnd) {
      const endDateOnly = rawEnd.slice(0, 10);
      if (!dateRegex.test(endDateOnly)) {
        return { sql: '', params: [], error: "Invalid endDate format. Expected YYYY-MM-DD." };
      }
      const nextDayStr = `${getNextDayYMD(endDateOnly)} 00:00:00`;
      return {
        sql: ` AND ${column} < ?`,
        params: [nextDayStr],
        endDate: nextDayStr,
        nextDayDate: nextDayStr
      };
    }
  }

  if (presetCandidate.toLowerCase() === 'custom' && !rawStart) {
    return { sql: '', params: [], error: 'Please select a custom date.' };
  }
  if (presetCandidate.toLowerCase() === 'custom_range' && (!rawStart || !rawEnd)) {
    return { sql: '', params: [], error: 'Please select both From Date and To Date.' };
  }

  return { sql: '', params: [] };
}
