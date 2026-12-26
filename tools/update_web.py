"""
Update the web app from the desktop project.

Run it after you change the dial, a hand, design.py or the Moon pictures in
the desktop project (..\\AstroClock), and before you publish.  In the desktop
project run tools\\make_finish.py and tools\\make_crescents.py first: this tool
copies what they made.

    ..\\AstroClock\\.venv\\Scripts\\python.exe tools\\update_web.py

What it does:
  1. copies dial.svg and the hands (hands\\*.svg) from the desktop project
  2. makes web-sized pictures: the steel texture (dial_finish.webp) and the
     Moon pictures (moon\\new_moon.webp, crescent_1.webp ... crescent_8.webp)
  3. writes js\\design.js  - the numbers from design.py + where each Pivot is
  4. writes js\\cities.js  - the city list (from the astral library)
  5. stamps sw.js with a new version, so installed copies on phones and
     computers download the new files the next time they are opened

It uses the desktop project's Python (.venv), which already has Pillow and astral.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent           # ...\AstroClockWeb
DESKTOP = WEB.parent / "AstroClock"                    # ...\AstroClock
_paths = [a for a in sys.argv[1:] if not a.startswith("--")]
if _paths:                                             # another folder given
    DESKTOP = Path(_paths[0]).resolve()

TEXTURE_SIZE = 2400       # pixels; the app shrinks it to the screen size
MOON_SIZE = 256           # pixels; the Moon is shown 52 pt wide on a 600 pt dial


def say(text):
    print(text, flush=True)


# ------------------------------------------------------------ design.py
def load_design():
    source = DESKTOP / "astroclock" / "design.py"
    if not source.exists():
        sys.exit(f"Cannot find {source}\nIs the desktop project next to this folder?")
    values = {}
    exec(compile(source.read_text(encoding="utf-8"), str(source), "exec"), values)
    return values


def desktop_svg_info():
    """The desktop project's svg_info.py: reads the viewBox and the Pivot
    (circle or path) and hides the Pivot - the same rules as the desktop app."""
    sys.path.insert(0, str(DESKTOP))
    from astroclock import svg_info
    return svg_info


def web_name(file: str) -> str:
    """'hands/Hour Hand.svg' -> 'hands/hour-hand.svg' (no spaces in web addresses)."""
    folder, _, name = file.rpartition("/")
    return (folder + "/" if folder else "") + re.sub(r"[^a-z0-9.]+", "-", name.lower()).strip("-")


# ------------------------------------------------------------ steps
def step_artwork(D):
    from PIL import Image
    info = desktop_svg_info()

    assets = DESKTOP / "assets"
    say("1. Artwork")
    dial = assets / D["DIAL_FILE"]
    if not dial.exists():
        sys.exit(f"Cannot find {dial}\nRun tools\\make_finish.py in the desktop project first.")
    (WEB / "assets" / "dial").mkdir(parents=True, exist_ok=True)
    shutil.copy(dial, WEB / "assets" / "dial" / "dial.svg")
    say("   dial.svg")

    parts = {}
    hands_out = WEB / "assets" / "hands"
    if hands_out.exists():
        shutil.rmtree(hands_out)
    hands_out.mkdir(parents=True)
    for name, (file, centre) in D["PARTS"].items():
        src = assets / file
        svg = info.read_svg_info(str(src))
        if svg.pivot is None:
            sys.exit(f"No circle named 'Pivot' in {src}")
        target = web_name(file)
        (WEB / "assets" / target).write_text(info.clean_svg(str(src)), encoding="utf-8")
        parts[name] = {"file": "assets/" + target, "centre": list(centre),
                       "viewBox": list(svg.view_box), "pivot": list(svg.pivot)}
    say(f"   {len(parts)} moving parts")

    say("2. Pictures")
    texture = assets / D["FINISH_FILE"]
    finish = None
    if D.get("FINISH_ENABLED") and texture.exists():
        im = Image.open(texture).convert("RGBA")
        im = im.resize((TEXTURE_SIZE, TEXTURE_SIZE), Image.LANCZOS)
        im.save(WEB / "assets" / "dial" / "dial_finish.webp", "WEBP", quality=92, method=6)
        finish = "assets/dial/dial_finish.webp"
        say("   dial_finish.webp")
    else:
        say("   (no steel texture: the dial is shown as drawn)")

    moon_out = WEB / "assets" / "moon"
    if moon_out.exists():
        shutil.rmtree(moon_out)
    moon_out.mkdir(parents=True)
    folder = assets / D["MOON_CRESCENT_FOLDER"]
    pictures = sorted(folder.glob("crescent_*.png")) + [folder / "new_moon.png"]
    if not pictures[-1].exists():
        sys.exit(f"No Moon pictures in {folder}\nRun tools\\make_crescents.py in the desktop project first.")
    for f in pictures:
        im = Image.open(f).convert("RGBA").resize((MOON_SIZE, MOON_SIZE), Image.LANCZOS)
        im.save(moon_out / (f.stem + ".webp"), "WEBP", quality=88, method=6)
    (moon_out / "CREDIT.txt").write_text(
        "Moon picture: NASA's Scientific Visualization Studio,\n"
        "\"Moon Phase and Libration, 2026\" - https://svs.gsfc.nasa.gov/5587/\n"
        "Cut into crescents by the desktop project's tools/make_crescents.py.\n", encoding="utf-8")
    say(f"   {len(pictures)} Moon pictures")
    return parts, finish


def step_design_js(D, parts, finish):
    say("3. js/design.js")
    keys = ["ARTBOARD_WIDTH", "ARTBOARD_HEIGHT", "DIAL_RADIUS", "DIAL_MARGIN",
            "YEAR_CENTRE", "YEAR_ZERO_DATE", "YEAR_ZERO_DEG", "YEAR_DAYS_ON_RING",
            "CLOCK_CENTRE", "CLOCK_ZERO_DEG",
            "DATE_CENTRE", "DATE_DAY1_DEG", "DATE_DAY31_DEG",
            "SUN_CENTRE", "SUN_NOON_DEG", "BLADE_MEETING_DEG", "BLADE_WIDTH_DEG",
            "BLADES_PER_SIDE", "BLADE_OVERLAP_DEG",
            "MOON_CENTRE", "NEW_MOON_DEG", "MOON_IMAGE_CENTRE", "MOON_IMAGE_DIAMETER",
            "MOON_CRESCENTS",
            "WEEK_CENTRE", "WEEK_FIRST_DAY", "WEEK_FIRST_DEG", "WEEK_LAST_DEG",
            "WINDOW_BACKGROUND", "PANEL_LABEL_COLOUR", "PANEL_VALUE_COLOUR",
            "PANEL_DATE_PICKED_COLOUR", "PANEL_RULE_COLOUR",
            "HAND_SHADOW", "HAND_SHADOW_PARTS", "STACK"]
    design = {k: D[k] for k in keys if k in D}
    design["DIAL_FILE"] = "assets/dial/dial.svg"
    design["FINISH_FILE"] = finish
    design["PARTS"] = parts
    text = ("// Made by tools/update_web.py from the desktop project's design.py.\n"
            "// Do not edit here: change design.py and run tools/update_web.py again.\n"
            "export const D = " + json.dumps(design, indent=1) + ";\n")
    (WEB / "js" / "design.js").write_text(text, encoding="utf-8")


def step_cities_js():
    say("4. js/cities.js")
    from zoneinfo import ZoneInfo
    from astral import geocoder

    cities = []
    for c in geocoder.all_locations(geocoder.database()):
        try:
            ZoneInfo(c.timezone)
        except Exception:
            continue
        cities.append([f"{c.name}, {c.region}", round(c.latitude, 4), round(c.longitude, 4), c.timezone])

    # your own places from astro.py (EXTRA_CITIES) and every zone's main city
    sys.path.insert(0, str(DESKTOP))
    from zoneinfo import available_timezones
    from astroclock.astro import EXTRA_CITIES, zone_city
    extra = [[c.name, c.latitude, c.longitude, c.timezone] for c in EXTRA_CITIES]
    for c in extra:
        if c[0] not in [x[0] for x in cities]:
            cities.append(c)
    cities.sort(key=lambda c: c[0])
    zones = {}
    for tz in sorted(available_timezones()):
        c = zone_city(tz)
        if c:
            zones[tz] = [c.name, c.latitude, c.longitude]
    text = ("// Made by tools/update_web.py\n"
            "// CITIES: [name, latitude, longitude, time zone]\n"
            "export const CITIES = [\n" +
            ",\n".join(json.dumps(c, ensure_ascii=False) for c in cities) + "\n];\n\n"
            "// Your own places (EXTRA_CITIES in the desktop project's astro.py)\n"
            "export const EXTRA_CITIES = " + json.dumps(extra, ensure_ascii=False) + ";\n\n"
            "// The main city of every time zone (from the time-zone database): tz -> [name, lat, lon]\n"
            "export const ZONE_CITIES = {\n" +
            ",\n".join(f"{json.dumps(z)}: {json.dumps(v, ensure_ascii=False)}" for z, v in zones.items()) +
            "\n};\n")
    (WEB / "js" / "cities.js").write_text(text, encoding="utf-8")
    say(f"   {len(cities)} cities, {len(zones)} time zones")


def step_stamp_sw():
    """List every file of the app in sw.js and give it a new version number
    (a fingerprint of all files), so phones fetch the new files."""
    say("5. sw.js version")
    skip_dirs = {"tools", ".git", ".idea", "__pycache__"}
    skip_files = {"sw.js", "README.md", ".gitignore"}
    files = []
    for p in sorted(WEB.rglob("*")):
        rel = p.relative_to(WEB)
        if p.is_dir() or rel.parts[0] in skip_dirs or p.name in skip_files:
            continue
        if p.suffix.lower() in (".txt", ".md", ".py", ".bat"):
            continue
        files.append(rel.as_posix())
    h = hashlib.sha1()
    for f in files:
        h.update(f.encode())
        h.update((WEB / f).read_bytes())
    version = h.hexdigest()[:10]

    sw = WEB / "sw.js"
    text = sw.read_text(encoding="utf-8")
    text = re.sub(r'const VERSION = "[^"]*";', f'const VERSION = "{version}";', text)
    listing = ",\n".join(f'  "./{f}"' for f in files)
    text = re.sub(r"const FILES = \[[\s\S]*?\];", "const FILES = [\n  \"./\",\n" + listing + "\n];", text)
    sw.write_text(text, encoding="utf-8")
    say(f"   version {version}, {len(files) + 1} files")


def main():
    say(f"Desktop project: {DESKTOP}")
    say(f"Web app:         {WEB}\n")
    if "--stamp-only" not in sys.argv:
        D = load_design()
        parts, finish = step_artwork(D)
        step_design_js(D, parts, finish)
        step_cities_js()
    step_stamp_sw()
    say("\nDone.  Test it (README step 3), then commit and push to publish.")


if __name__ == "__main__":
    main()
