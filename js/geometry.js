// From values to hand angles - the same formulas as the desktop app's
// astroclock/dial_geometry.py (and the Moon crescent rule).
//
// Every function returns a clock angle in degrees: 0 = 12 o'clock
// (straight up), increasing CLOCKWISE.  SVG's rotate() turns the same way.
//
// "w" is a wall-clock time: {year, month, day, hour, minute, second, ms, weekday}
// (month 1-12, weekday 0 = Sunday), made by wall() in astro.js.

import { D } from "./design.js";

const mod360 = (a) => ((a % 360) + 360) % 360;

// ------------------------------------------------------------ main clock
export function hourAngle(w) {             // 30 deg per hour, smooth
  return mod360(D.CLOCK_ZERO_DEG + ((w.hour % 12) + w.minute / 60 + w.second / 3600) * 30);
}

export function minuteAngle(w) {           // 6 deg per minute, smooth
  return mod360(D.CLOCK_ZERO_DEG + (w.minute + w.second / 60 + w.ms / 60000) * 6);
}

export function secondAngle(w, sweep = true) {   // 6 deg per second
  const s = w.second + (sweep ? w.ms / 1000 : 0);
  return mod360(D.CLOCK_ZERO_DEG + s * 6);
}

export function zoneAngle(w) {             // 24-hour ring: 15 deg per hour
  return mod360(D.CLOCK_ZERO_DEG + (w.hour + w.minute / 60 + w.second / 3600) * 15);
}

// ------------------------------------------------------------ year ring
const YEAR_STEP_DEG = 360 / D.YEAR_DAYS_ON_RING;

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// 1 Jan = 0, 29 Feb = 59, 1 Mar = 60 (in a common year 59 is skipped)
export function yearDayIndex(year, month, day) {
  let index = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000);
  if (!isLeap(year) && month >= 3) index += 1;
  return index;
}

const YEAR_ZERO_INDEX = yearDayIndex(2024, D.YEAR_ZERO_DATE[0], D.YEAR_ZERO_DATE[1]);

export function dateAngle(w) {             // jumps one step at midnight
  return mod360(D.YEAR_ZERO_DEG + (yearDayIndex(w.year, w.month, w.day) - YEAR_ZERO_INDEX) * YEAR_STEP_DEG);
}

// ------------------------------------------------------------ date dial
export function monthDayAngle(w) {         // 1 at DATE_DAY1_DEG ... 31 at DATE_DAY31_DEG; back to 1 each month
  return mod360(D.DATE_DAY1_DEG + (w.day - 1) * (D.DATE_DAY31_DEG - D.DATE_DAY1_DEG) / 30);
}

// ------------------------------------------------------------ week
export function weekAngle(w) {             // WEEK_FIRST_DAY at WEEK_FIRST_DEG ... the last day at WEEK_LAST_DEG
  const monday0 = (w.weekday + 6) % 7;     // Monday = 0 ... Sunday = 6
  const index = (monday0 - D.WEEK_FIRST_DAY + 7) % 7;
  return mod360(D.WEEK_FIRST_DEG + index * (D.WEEK_LAST_DEG - D.WEEK_FIRST_DEG) / 6);
}

// ------------------------------------------------------------ sunrise / sunset blades
const SIDE_MIN_DEG = D.BLADE_WIDTH_DEG;                       // all blades stacked
const SIDE_MAX_DEG = D.BLADE_WIDTH_DEG * D.BLADES_PER_SIDE;   // all side by side

export function sunDialAngle(w) {          // time of day on the 24-hour sun scale
  const h = w.hour + w.minute / 60 + w.second / 3600;
  return mod360(D.SUN_NOON_DEG + (h - 12) * 15);
}

function side(span) {
  if (span > 270) return SIDE_MIN_DEG;     // the event lies past the meeting line
  return Math.min(Math.max(span, SIDE_MIN_DEG), SIDE_MAX_DEG);
}

// sunrise / sunset: wall times in the location's zone, or null (polar day/night)
export function bladeAngles(sunrise, sunset) {
  const m = D.BLADE_MEETING_DEG, n = D.BLADES_PER_SIDE, ov = D.BLADE_OVERLAP_DEG;
  const setSide = sunset ? side(mod360(m - sunDialAngle(sunset))) : SIDE_MIN_DEG;
  const riseSide = sunrise ? side(mod360(sunDialAngle(sunrise) - m)) : SIDE_MIN_DEG;
  const angles = {};
  for (let i = 1; i <= n; i++) {
    const step = (i - 1) / (n - 1);        // 0 for blade 1 ... 1 for blade 5
    angles["set" + i] = mod360(m - setSide + step * (setSide + ov - D.BLADE_WIDTH_DEG));
    angles["rise" + i] = mod360(m + riseSide - step * (riseSide + ov - D.BLADE_WIDTH_DEG));
  }
  return angles;
}

// ------------------------------------------------------------ moon
export function moonAngle(fraction) {      // Moon hand: one turn per lunation; new moon at NEW_MOON_DEG
  return mod360(D.NEW_MOON_DEG + fraction * 360);
}

// The bright crescents of the Moon picture (1 = right ... 8 = left), e.g. [1, 2, 3]:
// waxing 1, 1-2 ... 1-8 (full), waning 2-8 ... 8, then none.
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
export function litCrescents(fraction, count = D.MOON_CRESCENTS) {
  if (fraction <= 0.5) {
    return range(1, Math.min(count, Math.floor(fraction / 0.5 * count + 0.5)));
  }
  const dark = Math.min(count, Math.floor((fraction - 0.5) / 0.5 * count + 0.5));
  return range(dark + 1, count);
}
