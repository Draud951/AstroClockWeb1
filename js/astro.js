// The astronomy, like the desktop app's astroclock/astro.py.
// The desktop app uses ephem and astral (Python); here the Astronomy Engine
// library does the same job (vendor/astronomy.browser.min.js, MIT licence).
// Time zones come from the browser itself (Intl).

const A = globalThis.Astronomy;

// ------------------------------------------------------------ time zones
const formatters = new Map();
function formatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", weekday: "short",
      year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    });
    formatters.set(tz, f);
  }
  return f;
}

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// The wall-clock time of an instant (a JS Date) in a time zone.
// tz = undefined -> this device's own zone.
export function wall(date, tz) {
  if (!tz) {
    return {
      year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(),
      hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds(),
      ms: date.getMilliseconds(), weekday: date.getDay(),
    };
  }
  const p = {};
  for (const part of formatter(tz).formatToParts(date)) p[part.type] = part.value;
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour % 24, minute: +p.minute, second: +p.second,
    ms: date.getMilliseconds(), weekday: WEEKDAYS[p.weekday],
  };
}

// minutes ahead of UTC at that instant
export function utcOffsetMinutes(date, tz) {
  const w = wall(date, tz);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

export function utcOffsetText(tz, date = new Date()) {
  const m = utcOffsetMinutes(date, tz);
  const sign = m < 0 ? "−" : "+";
  const a = Math.abs(m);
  return "UTC" + sign + Math.floor(a / 60) + (a % 60 ? ":" + String(a % 60).padStart(2, "0") : "");
}

// The instant of 00:00 on a calendar day in a time zone
export function zonedMidnight(year, month, day, tz) {
  const guess = Date.UTC(year, month - 1, day);
  let t = guess - utcOffsetMinutes(new Date(guess), tz) * 60000;
  t = guess - utcOffsetMinutes(new Date(t), tz) * 60000;
  return new Date(t);
}

export function isValidZone(tz) {
  try { formatter(tz); return true; } catch { return false; }
}

export function deviceZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

// ------------------------------------------------------------ moon
const PHASE_NAMES = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous",
                     "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];

function phaseName(age, lunation) {
  const points = [0, 0.25, 0.5, 0.75, 1.0];
  for (let i = 0; i < points.length; i++) {
    if (Math.abs(age - points[i] * lunation) <= 1.0) return PHASE_NAMES[(i * 2) % 8];
  }
  return PHASE_NAMES[Math.floor(age / lunation * 4) * 2 + 1];
}

const DAY = 86400000;
const newMoonAfter = (date) => A.SearchMoonPhase(0, date, 40).date;

// {ageDays, fraction (0 = new ... 1 = next new), illumination (%), phaseName}
export function moonInfo(moment) {
  // the last new moon before `moment`
  let prev = newMoonAfter(new Date(moment.getTime() - 32 * DAY));
  for (;;) {
    const after = newMoonAfter(new Date(prev.getTime() + DAY));
    if (after > moment) {
      const age = (moment - prev) / DAY;
      const lunation = (after - prev) / DAY;
      const illumination = A.Illumination(A.Body.Moon, moment).phase_fraction * 100;
      return { ageDays: age, fraction: age / lunation, illumination,
               phaseName: phaseName(age, lunation), previousNew: prev, nextNew: after };
    }
    prev = after;
  }
}

// ------------------------------------------------------------ sun
// Sunrise and sunset on a calendar day at a place: JS Dates, or null when
// the sun does not rise / set that day (polar day or night).
export function sunTimes(location, year, month, day) {
  const observer = new A.Observer(location.lat, location.lon, 0);
  const start = zonedMidnight(year, month, day, location.tz);
  const end = zonedMidnight(...nextDay(year, month, day), location.tz);
  const limit = (end - start) / DAY;
  const find = (direction) => {
    const t = A.SearchRiseSet(A.Body.Sun, observer, direction, start, limit);
    return t ? t.date : null;
  };
  return { sunrise: find(+1), sunset: find(-1) };
}

function nextDay(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day + 1));
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
}
