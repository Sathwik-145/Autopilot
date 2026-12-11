// Time-zone aware "next run" calculation for daily/weekly automations. No dependencies.

// Milliseconds the zone is ahead of UTC at a given instant.
export function tzOffset(ms, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUTC - Math.floor(ms / 1000) * 1000;
}

// The UTC instant of a wall-clock time in a zone.
export function zonedTime(y, m, d, h, min, tz) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - tzOffset(guess, tz);
  t = guess - tzOffset(t, tz); // second pass settles DST edges
  return t;
}

function localDate(ms, tz) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const [y, m, d] = f.format(new Date(ms)).split("-").map(Number);
  return { y, m, d };
}

/**
 * Next run strictly after `from`.
 * runTime "HH:MM", days = weekdays allowed (0 = Sunday), tz = IANA zone.
 */
export function nextRun(runTime, tz, days, from = new Date()) {
  const [h, min] = String(runTime || "09:00").split(":").map(Number);
  const allowed = Array.isArray(days) && days.length ? days : [0, 1, 2, 3, 4, 5, 6];
  let zone = tz || "UTC";
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch { zone = "UTC"; }
  const fromMs = +from;
  for (let i = 0; i <= 8; i++) {
    const { y, m, d } = localDate(fromMs + i * 86400000, zone);
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (!allowed.includes(weekday)) continue;
    const t = zonedTime(y, m, d, h || 0, min || 0, zone);
    if (t > fromMs) return new Date(t);
  }
  return new Date(fromMs + 86400000);
}
