"""
Update the web app from the desktop project.

Run it after you change the dial, a hand, design.py or the Moon images in
the desktop project (..\\AstroClock), and before you publish:

    ..\\AstroClock\\.venv\\Scripts\\python.exe tools\\update_web.py

What it does:
  1. copies dial.svg and the hands (hands\\*.svg) from the desktop project
  2. makes web-sized pictures: the steel texture (dial_finish.webp) and the
     59 Moon images (moon\\phase_00.webp ...)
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
import xml.etree.ElementTree as ET
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent           # ...\AstroClockWeb
DESKTOP = WEB.parent / "AstroClock"                    # ...\AstroClock
_paths = [a for a in sys.argv[1:] if not a.startswith("--")]
if _paths:                                             # another folder given
    DESKTOP = Path(_paths[0]).resolve()

TEXTURE_SIZE = 2400       # pixels; the app shrinks it to the screen size
MOON_SIZE = 320           # pixels; the Moon is shown 100 pt wide on a 600 pt dial

SVG_NS = "{http://www.w3.org/2000/svg}"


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


def svg_box_and_pivot(path: Path):
    """viewBox and the centre of the circle named "Pivot" (like svg_info.py)."""
    root = ET.parse(path).getroot()
    vb = [float(v) for v in root.get("viewBox").replace(",", " ").split()]
    pivot = None
    for el in root.iter():
        name = (el.get("data-name") or el.get("id") or "").strip().lower()
        if name == "pivot" and el.tag in (SVG_NS + "circle", SVG_NS + "ellipse"):
            pivot = [float(el.get("cx", 0)), float(el.get("cy", 0))]
            break
    return vb, pivot


def copy_svg(src: Path, dst: Path, size_from_viewbox=False):
    """Copy an SVG.  The dial gets width/height, which browsers need to draw
    an SVG picture onto a canvas."""
    text = src.read_text(encoding="utf-8")
    if size_from_viewbox and not re.search(r"<svg[^>]*\swidth=", text):
        vb, _ = svg_box_and_pivot(src)
        text = text.replace("<svg ", f'<svg width="{vb[2]:g}" height="{vb[3]:g}" ', 1)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text, encoding="utf-8")


# ------------------------------------------------------------ steps
def step_artwork(D):
    from PIL import Image

    assets = DESKTOP / "assets"
    say("1. Artwork")
    copy_svg(assets / D["DIAL_FILE"], WEB / "assets" / "dial" / "dial.svg", size_from_viewbox=True)
    say("   dial.svg")

    parts = {}
    hands_out = WEB / "assets" / "hands"
    if hands_out.exists():
        shutil.rmtree(hands_out)
    for name, (file, centre) in D["PARTS"].items():
        src = assets / file
        vb, pivot = svg_box_and_pivot(src)
        if pivot is None:
            sys.exit(f"No circle named 'Pivot' in {src}")
        copy_svg(src, WEB / "assets" / file)
        parts[name] = {"file": "assets/" + file, "centre": list(centre),
                       "viewBox": vb, "pivot": pivot}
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
    frames = sorted((assets / D["MOON_IMAGE_FOLDER"]).glob("phase_*.png"))
    for f in frames:
        im = Image.open(f).convert("RGBA").resize((MOON_SIZE, MOON_SIZE), Image.LANCZOS)
        im.save(moon_out / (f.stem + ".webp"), "WEBP", quality=88, method=6)
    (moon_out / "CREDIT.txt").write_text(
        "Moon images: NASA's Scientific Visualization Studio,\n"
        "\"Moon Phase and Libration, 2026\" - https://svs.gsfc.nasa.gov/5587/\n"
        "Made smaller for the web by tools/update_web.py.\n", encoding="utf-8")
    say(f"   {len(frames)} Moon images")
    return parts, finish, len(frames)


def step_design_js(D, parts, finish, moon_frames):
    say("3. js/design.js")
    keys = ["ARTBOARD_WIDTH", "ARTBOARD_HEIGHT",
            "YEAR_CENTRE", "YEAR_ZERO_DATE", "YEAR_ZERO_DEG", "YEAR_DAYS_ON_RING",
            "CLOCK_CENTRE", "CLOCK_ZERO_DEG",
            "SUN_CENTRE", "SUN_NOON_DEG", "BLADE_MEETING_DEG", "BLADE_WIDTH_DEG",
            "BLADES_PER_SIDE", "BLADE_OVERLAP_DEG",
            "MOON_CENTRE", "NEW_MOON_DEG", "MOON_IMAGE_CENTRE", "MOON_IMAGE_DIAMETER",
            "WEEK_CENTRE", "SUNDAY_DEG",
            "WINDOW_BACKGROUND", "PANEL_LABEL_COLOUR", "PANEL_VALUE_COLOUR",
            "PANEL_DATE_PICKED_COLOUR", "PANEL_RULE_COLOUR",
            "HAND_SHADOW", "HAND_SHADOW_PARTS", "STACK"]
    design = {k: D[k] for k in keys if k in D}
    design["DIAL_FILE"] = "assets/dial/dial.svg"
    design["FINISH_FILE"] = finish
    design["MOON_FRAMES"] = moon_frames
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

    # your own places from astro.py (EXTRA_CITIES)
    astro = (DESKTOP / "astroclock" / "astro.py").read_text(encoding="utf-8")
    for name, lat, lon, tz in re.findall(
            r'Location\("([^"]+)",\s*([-\d.]+),\s*([-\d.]+),\s*"([^"]+)"\)', astro):
        if name not in [c[0] for c in cities]:
            cities.append([name, float(lat), float(lon), tz])
    cities.sort(key=lambda c: c[0])
    text = ("// Made by tools/update_web.py: [name, latitude, longitude, time zone]\n"
            "export const CITIES = [\n" +
            ",\n".join(json.dumps(c, ensure_ascii=False) for c in cities) + "\n];\n")
    (WEB / "js" / "cities.js").write_text(text, encoding="utf-8")
    say(f"   {len(cities)} cities")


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
        parts, finish, frames = step_artwork(D)
        step_design_js(D, parts, finish, frames)
        step_cities_js()
    step_stamp_sw()
    say("\nDone.  Test it (README step 3), then commit and push to publish.")


if __name__ == "__main__":
    main()
