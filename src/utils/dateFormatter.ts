/**
 * Date formatting and parsing utilities for HOPFAN.
 * Supports DD-MM-YYYY format across admin panel and public pages.
 */

/**
 * Parses date strings in DD-MM-YYYY, YYYY-MM-DD, or ISO strings into a Date object.
 */
export function parseAppDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // Match DD-MM-YYYY
  const ddmmyyyy = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (ddmmyyyy) {
    const [, day, month, year] = ddmmyyyy;
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    return isNaN(d.getTime()) ? null : d;
  }

  // Match DD/MM/YYYY
  const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    const [, day, month, year] = slashMatch;
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    return isNaN(d.getTime()) ? null : d;
  }

  // Match YYYY-MM-DD
  const yyyymmdd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (yyyymmdd) {
    const [, year, month, day] = yyyymmdd;
    const d = new Date(Number(year), Number(month) - 1, Number(day));
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Normalizes any date value (string or Date) into DD-MM-YYYY format.
 * Preserves custom 4-digit years (e.g. "2005") or text milestones (e.g. "Today").
 */
export function formatToDDMMYYYY(val?: string | Date | null): string {
  if (!val) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return "";
    // Already in DD-MM-YYYY
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) return trimmed;
    // 4-digit year e.g. "2005"
    if (/^\d{4}$/.test(trimmed)) return trimmed;

    // YYYY-MM-DD
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const [, y, m, d] = isoMatch;
      return `${d}-${m}-${y}`;
    }

    // DD/MM/YYYY
    const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (slashMatch) {
      const [, d, m, y] = slashMatch;
      return `${d}-${m}-${y}`;
    }
  }

  const parsed = val instanceof Date ? val : parseAppDate(val);
  if (!parsed || isNaN(parsed.getTime())) {
    return typeof val === "string" ? val.trim() : "";
  }

  const day = String(parsed.getDate()).padStart(2, "0");
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const year = parsed.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Formats a Date object into DD-MM-YYYY using local calendar day/month/year.
 */
export function formatDatePartsToDDMMYYYY(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Checks whether (day, month 1-12, year) represents a real calendar date without JS rollover.
 */
export function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return false;
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
}

/**
 * Strictly validates a DD-MM-YYYY string as a real calendar date.
 */
export function isValidDDMMYYYY(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const match = dateStr.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return false;
  const [, d, m, y] = match;
  return isValidCalendarDate(Number(d), Number(m), Number(y));
}

/**
 * Formats a date string for public reading (e.g. "20 September 2026").
 * Falls back to given fallback string or raw value if not a valid full date.
 */
export function formatDisplayDate(
  dateStr?: string | null,
  fallback = "Date to be confirmed"
): string {
  if (!dateStr || !dateStr.trim()) return fallback;
  const parsed = parseAppDate(dateStr);
  if (!parsed) return dateStr.trim();
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
