// Astro Clock - web version.  Puts everything together, like the desktop
// app's main_window.py + clock_view.py:
//
//   1. the dial artwork (dial.svg) is painted on a canvas at exactly the
//      screen's pixels, and the steel texture is MULTIPLIED over it
//   2. every moving part is a picture in the SVG layer, placed so its
//      "Pivot" lands on its dial centre, and turned with rotate()
//   3. 25 times a second the hands are moved; once a minute the Moon and
//      sunrise/sunset are recalculated

import { D } from "./design.js";
import { CITIES, EXTRA_CITIES, ZONE_CITIES } from "./cities.js";
import * as geo from "./geometry.js";
import { wall, moonInfo, sunTimes, utcOffsetText, deviceZone, isValidZone } from "./astro.js";

const TICK_MS = 40;
const $ = (sel) => document.querySelector(sel);
const SVG = "http://www.w3.org/2000/svg";

// ================================================================ settings
// Saved in this browser (localStorage).  First start: Hadera and San Jose,
// like the desktop app.
const DEFAULTS = {
  zoneId: "America/Los_Angeles",
  zoneLabel: "San Jose",
  location: { name: "Hadera, Israel", lat: 32.434, lon: 34.9196, tz: "Asia/Jerusalem" },
  followDevice: true,      // sunrise/sunset for the place of this phone's time zone
  places: {},              // tz -> the place you chose for that zone
  keepAwake: false,
};
const STORE_KEY = "astroclock.settings";

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

const settings = loadSettings();
let overrideDate = null;             // null = live (today), else {year, month, day}
let astroKey = null, moon = null, sun = null, blades = {};

// ================================================================ colours
const root = document.documentElement.style;
root.setProperty("--bg", D.WINDOW_BACKGROUND);
root.setProperty("--label", D.PANEL_LABEL_COLOUR);
root.setProperty("--value", D.PANEL_VALUE_COLOUR);
root.setProperty("--picked", D.PANEL_DATE_PICKED_COLOUR);
root.setProperty("--rule", D.PANEL_RULE_COLOUR);

// ================================================================ dial artwork
const canvas = $("#dial");
const square = $("#dial-square");

// Show the round dial only, edge to edge: the part of the artboard within
// DIAL_RADIUS (+ DIAL_MARGIN) of YEAR_CENTRE, as in the desktop app.
const VIEW_R = D.DIAL_RADIUS ? D.DIAL_RADIUS + (D.DIAL_MARGIN || 0) : D.ARTBOARD_WIDTH / 2;
const VIEW = D.DIAL_RADIUS
  ? [D.YEAR_CENTRE[0] - VIEW_R, D.YEAR_CENTRE[1] - VIEW_R, 2 * VIEW_R, 2 * VIEW_R]
  : [0, 0, D.ARTBOARD_WIDTH, D.ARTBOARD_HEIGHT];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Cannot load " + src));
    img.src = src;
  });
}

const dialImage = loadImage(D.DIAL_FILE);
const textureImage = D.FINISH_FILE ? loadImage(D.FINISH_FILE).catch(() => null) : Promise.resolve(null);

let paintedSize = 0, paintTimer = null;

async function paintDial() {
  const css = square.getBoundingClientRect().width;
  const size = Math.max(1, Math.round(css * (window.devicePixelRatio || 1)));
  if (size === paintedSize) return;
  const [dial, texture] = await Promise.all([dialImage, textureImage]);

  const off = document.createElement("canvas");
  off.width = off.height = size;
  const g = off.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  const s = size / VIEW[2];                                  // pixels per point
  const x = -VIEW[0] * s, y = -VIEW[1] * s;                  // the whole artboard, shifted
  const w = D.ARTBOARD_WIDTH * s, h = D.ARTBOARD_HEIGHT * s;
  const full = [Math.round(w), Math.round(h)];
  g.drawImage(dial, x, y, w, h);                             // 1. vectors, sharp
  if (texture) {
    let tex = texture;
    try {                                                    // smooth shrink, no shimmer
      tex = await createImageBitmap(texture, { resizeWidth: full[0], resizeHeight: full[1], resizeQuality: "high" });
    } catch { /* older browsers: drawImage shrinks it */ }
    g.globalCompositeOperation = "multiply";                 // 2. steel over paper
    g.drawImage(tex, x, y, w, h);
    g.globalCompositeOperation = "destination-in";           // keep the dial's outline
    g.drawImage(dial, x, y, w, h);
  }
  canvas.width = canvas.height = size;
  canvas.getContext("2d").drawImage(off, 0, 0);
  paintedSize = size;
}

// ================================================================ moving parts
const svg = $("#parts");
svg.setAttribute("viewBox", VIEW.join(" "));
const defs = $("#shadow-defs");
const parts = {};                    // name -> <g> that turns
let moonImage = null;

function buildParts() {
  const shadowParts = new Set(D.HAND_SHADOW ? D.HAND_SHADOW_PARTS : []);
  for (const name of D.STACK) {
    if (name === "dial" || name === "moon_shadow") continue;
    if (name === "moon_image") {
      const r = D.MOON_IMAGE_DIAMETER / 2;
      const [cx, cy] = D.MOON_IMAGE_CENTRE;
      moonImage = document.createElementNS(SVG, "image");
      moonImage.setAttribute("x", cx - r);
      moonImage.setAttribute("y", cy - r);
      moonImage.setAttribute("width", 2 * r);
      moonImage.setAttribute("height", 2 * r);
      svg.appendChild(moonImage);
      continue;
    }
    const p = D.PARTS[name];
    const [vx, vy, vw, vh] = p.viewBox;
    const [px, py] = p.pivot;
    const [cx, cy] = p.centre;

    // outer <g>: the shadow (does not turn, so it always falls the same way)
    const outer = document.createElementNS(SVG, "g");
    // inner <g>: turns around the dial centre
    const turn = document.createElementNS(SVG, "g");
    const img = document.createElementNS(SVG, "image");
    img.setAttribute("href", p.file);
    img.setAttribute("x", cx - (px - vx));     // Pivot on the dial centre
    img.setAttribute("y", cy - (py - vy));
    img.setAttribute("width", vw);
    img.setAttribute("height", vh);
    turn.appendChild(img);
    outer.appendChild(turn);
    svg.appendChild(outer);
    parts[name] = { g: turn, angle: null };

    if (shadowParts.has(name)) {
      // the shadow region: a square round the centre that the part can reach
      const reach = Math.max(...[[vx, vy], [vx + vw, vy], [vx, vy + vh], [vx + vw, vy + vh]]
        .map(([x, y]) => Math.hypot(x - px, y - py))) + 12;
      const f = document.createElementNS(SVG, "filter");
      f.id = "shadow-" + name;
      f.setAttribute("filterUnits", "userSpaceOnUse");
      f.setAttribute("x", cx - reach);
      f.setAttribute("y", cy - reach);
      f.setAttribute("width", 2 * reach);
      f.setAttribute("height", 2 * reach);
      f.innerHTML = '<feDropShadow dx="0" dy="0" stdDeviation="1" flood-color="#000"/>';
      defs.appendChild(f);
      outer.setAttribute("filter", `url(#${f.id})`);
    }
  }
}

// HAND_SHADOW is in screen pixels (like the desktop app): convert to points
function updateShadows() {
  if (!D.HAND_SHADOW) return;
  const [blur, dx, dy, darkness] = D.HAND_SHADOW;
  const k = VIEW[2] / Math.max(1, square.getBoundingClientRect().width);   // points per pixel
  for (const s of defs.querySelectorAll("feDropShadow")) {
    s.setAttribute("dx", (dx * k).toFixed(3));
    s.setAttribute("dy", (dy * k).toFixed(3));
    s.setAttribute("stdDeviation", (blur / 2 * k).toFixed(3));
    s.setAttribute("flood-opacity", (darkness / 255).toFixed(3));
  }
}

function setAngles(angles) {
  for (const [name, value] of Object.entries(angles)) {
    const p = parts[name];
    if (!p) continue;
    const a = Math.round(value * 1000) / 1000;
    if (a === p.angle) continue;
    p.angle = a;
    const [cx, cy] = D.PARTS[name].centre;
    p.g.setAttribute("transform", `rotate(${a} ${cx} ${cy})`);
  }
}

// The Moon: new_moon as the background, the lit crescents added on top.
// The crescents are ADDED together first ("lighter"), so where two meet their
// soft edges make exactly one full pixel - no thin dark line between them.
const moonPictures = (() => {
  const files = ["new_moon", ...Array.from({ length: D.MOON_CRESCENTS }, (_, i) => `crescent_${i + 1}`)];
  return Promise.all(files.map((f) => loadImage(`assets/moon/${f}.webp`)))
    .then(([dark, ...crescents]) => ({ dark, crescents }));
})();

let moonKey = "";
async function setMoonImage(lit) {          // lit = e.g. [1, 2, 3]
  if (!moonImage) return;
  const key = lit.join(",");
  if (key === moonKey) return;
  moonKey = key;
  const { dark, crescents } = await moonPictures;
  const n = dark.naturalWidth;
  const bright = document.createElement("canvas");
  bright.width = bright.height = n;
  const b = bright.getContext("2d");
  b.globalCompositeOperation = "lighter";                 // 1. add the crescents
  for (const i of lit) b.drawImage(crescents[i - 1], 0, 0, n, n);
  const moon = document.createElement("canvas");
  moon.width = moon.height = n;
  const m = moon.getContext("2d");
  m.drawImage(dark, 0, 0, n, n);                          // 2. the dark Moon
  m.drawImage(bright, 0, 0);                              //    with the crescents on it
  if (key === moonKey) moonImage.setAttribute("href", moon.toDataURL("image/png"));
}

// ================================================================ the clock
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n) => String(n).padStart(2, "0");
const hhmm = (w) => `${two(w.hour)}:${two(w.minute)}`;

function tick() {
  const now = new Date();

  // the moment shown by the date hands: the picked date with the live time
  let moment = now;
  if (overrideDate) {
    moment = new Date(overrideDate.year, overrideDate.month - 1, overrideDate.day,
                      now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  }
  const local = wall(now);
  const mw = wall(moment);
  const loc = currentLocation();

  // Moon and Sun change slowly: recalculate once a minute
  const key = [mw.year, mw.month, mw.day, mw.hour, mw.minute, loc.name, loc.lat, loc.lon, loc.tz,
               settings.zoneId, settings.zoneLabel].join("|");
  if (key !== astroKey) {
    astroKey = key;
    moon = moonInfo(moment);
    const ld = wall(moment, loc.tz);
    sun = sunTimes(loc, ld.year, ld.month, ld.day);
    blades = geo.bladeAngles(sun.sunrise && wall(sun.sunrise, loc.tz),
                             sun.sunset && wall(sun.sunset, loc.tz));
    updateInfo(moment, mw);
  }

  const zoneTime = wall(moment, settings.zoneId);
  const moonA = geo.moonAngle(moon.fraction);
  setAngles({
    hour: geo.hourAngle(local),
    minute: geo.minuteAngle(local),
    second: geo.secondAngle(local, true),
    zone: geo.zoneAngle(zoneTime),
    year: geo.dateAngle(mw),
    date: geo.monthDayAngle(mw),
    week: geo.weekAngle(mw),
    moon_hand: moonA,
    ...blades,
  });
  setMoonImage(geo.litCrescents(moon.fraction));
}

// The sunrise/sunset place.  "Follow this device's time zone" on: the place of
// the zone the phone/computer is in now, so it is the same place as the time:
//   1. the place you chose for that zone   2. a city of yours in it (Hadera, San Jose)
//   3. the zone's main city (Asia/Tokyo -> Tokyo)   4. the saved location
function currentLocation() {
  return settings.followDevice ? placeForZone(deviceZone()) : settings.location;
}

function placeForZone(tz) {
  const chosen = settings.places?.[tz];
  if (chosen) return { ...chosen, tz };
  if (settings.location.tz === tz) return settings.location;
  const mine = EXTRA_CITIES.find((c) => c[3] === tz);
  if (mine) return { name: mine[0], lat: mine[1], lon: mine[2], tz };
  const main = ZONE_CITIES[tz];
  if (main) return { name: main[0], lat: main[1], lon: main[2], tz };
  return settings.location;
}

function updateInfo(moment, mw) {
  const loc = currentLocation();
  const title = $("#date-title");
  title.textContent = `Date ${two(mw.day)} ${MONTHS[mw.month - 1]} ${mw.year}`;
  title.classList.toggle("picked", !!overrideDate);
  const fmt = (d) => (d ? hhmm(wall(d, loc.tz)) : "—");
  const place = loc.name.split(",")[0];
  $("#sun-value").textContent = `${place}: sunrise ${fmt(sun.sunrise)}, sunset ${fmt(sun.sunset)}`;
  $("#zone-value").textContent = `${settings.zoneLabel} ${hhmm(wall(moment, settings.zoneId))}`;
  $("#moon-value").textContent =
    `${moon.ageDays.toFixed(1)} d, ${moon.phaseName.toLowerCase()} (${Math.round(moon.illumination)}%)`;
}

let last = 0;
function frame(t) {
  if (t - last >= TICK_MS - 2) {
    last = t;
    tick();
  }
  requestAnimationFrame(frame);
}

function refresh() {
  astroKey = null;
  tick();
}

// ================================================================ pick lists
// A search box over a list; tap an entry to choose it.
function pickList(dialog, items, onPick) {
  const input = dialog.querySelector(".search");
  const ul = dialog.querySelector(".pick-list");
  const MAX = 250;
  let chosen = null;

  function show() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = items.filter((it) => words.every((w) => it.search.includes(w)));
    ul.replaceChildren();
    for (const it of hits.slice(0, MAX)) {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.innerHTML = "<span></span><small></small>";
      li.firstChild.textContent = it.text;
      li.lastChild.textContent = it.note || "";
      li.setAttribute("aria-selected", it === chosen);
      li.addEventListener("click", () => {
        chosen = it;
        for (const x of ul.children) x.setAttribute("aria-selected", "false");
        li.setAttribute("aria-selected", "true");
        onPick?.(it);
      });
      ul.appendChild(li);
    }
    if (hits.length > MAX) {
      const li = document.createElement("li");
      li.className = "more";
      li.textContent = `… ${hits.length - MAX} more - type to narrow the list`;
      ul.appendChild(li);
    }
  }
  input.addEventListener("input", show);
  return {
    reset() { chosen = null; input.value = ""; show(); ul.scrollTop = 0; },
    get chosen() { return chosen; },
  };
}

function allZones() {
  let zones = [];
  try { zones = Intl.supportedValuesOf("timeZone"); } catch { /* old browser */ }
  return zones.filter((z) => z.includes("/") && !z.startsWith("Etc/"));
}

// ================================================================ dialogs
function setupDialogs() {
  const menu = $("#menu");
  $("#menu-button").addEventListener("click", () => menu.showModal());
  menu.querySelector(".close").addEventListener("click", () => menu.close());
  // tap outside a dialog closes it
  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", (e) => { if (e.target === d) d.close("cancel"); });
  }
  for (const b of menu.querySelectorAll("[data-open]")) {
    b.addEventListener("click", () => { menu.close(); openers[b.dataset.open](); });
  }
  $("#today-button").addEventListener("click", () => { overrideDate = null; menu.close(); refresh(); });

  // ---- second time zone
  const zoneDialog = $("#zone-dialog");
  const zoneItems = [
    ...CITIES.map(([name, , , tz]) => ({ text: name, tz, label: name.split(",")[0] })),
    ...allZones().map((z) => ({ text: z, tz: z, label: z.split("/").pop().replace(/_/g, " ") })),
  ].filter((it) => isValidZone(it.tz));
  for (const it of zoneItems) {
    it.note = utcOffsetText(it.tz);
    it.search = (it.text + " " + it.tz).toLowerCase();
  }
  const zonePicker = pickList(zoneDialog, zoneItems);
  zoneDialog.addEventListener("close", () => {
    const it = zonePicker.chosen;
    if (zoneDialog.returnValue === "ok" && it) {
      settings.zoneId = it.tz;
      settings.zoneLabel = it.label;
      saveSettings();
      refresh();
    }
  });

  // ---- location
  const locDialog = $("#location-dialog");
  const tzSelect = $("#loc-tz");
  const zones = [...new Set([...allZones(), ...CITIES.map((c) => c[3])])].sort();
  for (const z of zones) tzSelect.add(new Option(`${z.replace(/_/g, " ")}  (${utcOffsetText(z)})`, z));
  const fillForm = (l) => {
    $("#loc-name").value = l.name;
    $("#loc-lat").value = l.lat;
    $("#loc-lon").value = l.lon;
    if (![...tzSelect.options].some((o) => o.value === l.tz)) tzSelect.add(new Option(l.tz, l.tz));
    tzSelect.value = l.tz;
  };
  const cityItems = CITIES.map(([name, lat, lon, tz]) => ({
    text: name, note: utcOffsetText(tz), search: name.toLowerCase(), loc: { name, lat, lon, tz },
  }));
  const cityPicker = pickList(locDialog, cityItems, (it) => fillForm(it.loc));

  $("#gps-button").addEventListener("click", () => {
    const status = $("#gps-status");
    if (!navigator.geolocation) { status.textContent = "This browser has no GPS access."; return; }
    status.textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
      const near = nearestCity(lat, lon);
      const name = near && near.km < 30 ? `${near.name.split(",")[0]} (GPS)` : "My Location";
      fillForm({ name, lat, lon, tz: deviceZone() });
      status.textContent = `Found: ${lat}, ${lon}.  Press OK.`;
    }, (err) => {
      status.textContent = err.code === 1
        ? "Location permission was refused (allow it in the browser's site settings)."
        : "Could not get the location: " + err.message;
    }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
  });

  locDialog.addEventListener("close", () => {
    if (locDialog.returnValue !== "ok") return;
    const name = $("#loc-name").value.trim(), lat = parseFloat($("#loc-lat").value),
          lon = parseFloat($("#loc-lon").value), tz = tzSelect.value;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 ||
        Math.abs(lon) > 180 || !isValidZone(tz)) return;
    settings.location = { name, lat, lon, tz };
    settings.places = { ...(settings.places || {}), [tz]: { name, lat, lon } };
    // a place in another zone than the device's: show it, so stop following
    settings.followDevice = $("#loc-follow").checked && tz === deviceZone();
    saveSettings();
    refresh();
  });

  // ---- date
  const dateDialog = $("#date-dialog");
  dateDialog.addEventListener("close", () => {
    const v = $("#date-input").value;               // "2026-12-25"
    if (dateDialog.returnValue === "ok" && v) {
      const [year, month, day] = v.split("-").map(Number);
      overrideDate = { year, month, day };
      refresh();
    }
  });

  const openers = {
    "zone-dialog": () => { zonePicker.reset(); zoneDialog.showModal(); },
    "location-dialog": () => {
      cityPicker.reset();
      fillForm(currentLocation());
      $("#loc-follow").checked = settings.followDevice !== false;
      $("#loc-follow").onchange = (e) => { if (e.target.checked) fillForm(placeForZone(deviceZone())); };
      $("#loc-follow-zone").textContent = deviceZone().replace(/_/g, " ");
      $("#gps-status").textContent = "";
      locDialog.showModal();
    },
    "date-dialog": () => {
      const d = overrideDate || wall(new Date());
      $("#date-input").value = `${d.year}-${two(d.month)}-${two(d.day)}`;
      dateDialog.showModal();
    },
    "about-dialog": () => $("#about-dialog").showModal(),
  };

  // ---- keep screen on (handy when the phone stands on a desk as a clock)
  const awake = $("#keep-awake");
  awake.checked = settings.keepAwake;
  if (!("wakeLock" in navigator)) awake.closest("label").hidden = true;
  awake.addEventListener("change", () => {
    settings.keepAwake = awake.checked;
    saveSettings();
    applyWakeLock();
  });

  // ---- full screen
  const fs = $("#fullscreen-button");
  if (!document.documentElement.requestFullscreen) fs.hidden = true;
  fs.addEventListener("click", () => {
    menu.close();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => {
    fs.textContent = document.fullscreenElement ? "Leave Full Screen" : "Full Screen";
  });

  // ---- install (Chrome / Edge offer this once the app qualifies)
  let installEvent = null;
  const install = $("#install-button");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    install.hidden = false;
  });
  install.addEventListener("click", async () => {
    menu.close();
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    install.hidden = true;
  });
}

function nearestCity(lat, lon) {
  let best = null;
  const rad = Math.PI / 180;
  for (const [name, clat, clon] of CITIES) {
    const a = Math.sin((clat - lat) * rad / 2) ** 2 +
              Math.cos(lat * rad) * Math.cos(clat * rad) * Math.sin((clon - lon) * rad / 2) ** 2;
    const km = 12742 * Math.asin(Math.sqrt(a));
    if (!best || km < best.km) best = { name, km };
  }
  return best;
}

let wakeLock = null;
async function applyWakeLock() {
  try {
    if (settings.keepAwake && document.visibilityState === "visible") {
      if (!wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      }
    } else if (wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}

// ================================================================ start
buildParts();
setupDialogs();

const panel = $("#panel");
new ResizeObserver(() => {
  root.setProperty("--panel-h", panel.getBoundingClientRect().height + "px");
}).observe(panel);

new ResizeObserver(() => {
  updateShadows();
  // paint at once the first time, then once the size settles
  clearTimeout(paintTimer);
  paintTimer = setTimeout(paintDial, paintedSize ? 150 : 0);
}).observe(square);
window.matchMedia("(resolution: 1dppx)").addEventListener?.("change", () => paintDial());

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { refresh(); applyWakeLock(); }
});
applyWakeLock();

tick();
requestAnimationFrame(frame);

// offline copy + install (needs https or localhost)
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
