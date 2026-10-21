// Turns the date formats the job sources give us into real Date objects.

/**
 * Google Jobs (via SerpApi) reports posting time as text like "3 days ago",
 * "5 hours ago", "1 week ago", "30+ days ago". Converts that to a Date.
 * Returns null when the text isn't something we recognise, so we never
 * invent a date.
 */
function parseRelativeDate(text, now = new Date()) {
  if (!text || typeof text !== "string") return null;
  const t = text.toLowerCase().trim();

  if (/just posted|just now|today/.test(t)) return new Date(now);
  if (/yesterday/.test(t)) return new Date(now.getTime() - 86400000);

  const m = t.match(/(\d+)\+?\s*(minute|hour|day|week|month)s?\s*ago/);
  if (!m) return null;

  const n = parseInt(m[1], 10);
  const unitMs = {
    minute: 60 * 1000,
    hour: 3600 * 1000,
    day: 86400 * 1000,
    week: 7 * 86400 * 1000,
    month: 30 * 86400 * 1000,
  }[m[2]];
  return new Date(now.getTime() - n * unitMs);
}

/** Safely converts an ISO string or epoch-milliseconds number to a Date. */
function toDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

module.exports = { parseRelativeDate, toDate };
