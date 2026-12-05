/** Strict parsers for user input (server side). Return null when the value is not usable. */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** YYYY-MM-DD that is a real calendar date (rejects 2026-02-31). */
export function parseISODate(value: string): string | null {
  if (!ISO_DATE.test(value)) return null;
  const d = new Date(value + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return null;
  return value;
}

/**
 * Money amount typed by a person. Accepts "1234.5", "1234,50", "1.234,56" (Turkish)
 * and "1,234.56" (English): the last "." or "," is the decimal separator when it is
 * followed by 1–2 digits; other separators are thousands separators.
 */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/\s|₺|TL|TRY|\$|€|£/gi, "");
  if (!s) return null;
  if (!/^[\d.,]+$/.test(s)) return null;
  const m = s.match(/^(.*?)[.,](\d{1,2})$/);
  const intPart = (m ? m[1] : s).replace(/[.,]/g, "");
  const dec = m ? m[2] : "";
  if (!/^\d+$/.test(intPart)) return null;
  const n = Number(dec ? `${intPart}.${dec}` : intPart);
  return Number.isFinite(n) ? n : null;
}

export function isUUID(value: string): boolean {
  return UUID.test(value);
}
