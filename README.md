# Astro Clock – web version

The same clock as the desktop app (`..\AstroClock`), made as a web page that
can be **installed like an app** on an Android phone and on Windows.
It shows the same dial, hands, Moon pictures and steel finish, and works
without internet once installed.

```
AstroClockWeb\
  index.html             the page: dial + info panel + menu and settings windows
  style.css              layout and colours (dial on top on a phone, beside the panel on wide screens)
  manifest.webmanifest   name, colours and icons for "Install app"
  sw.js                  service worker: keeps a copy of every file for offline use
  js\app.js              puts it together (= main_window.py + clock_view.py)
  js\geometry.js         the hand angles (= dial_geometry.py)
  js\astro.js            Moon, sunrise / sunset, time zones (= astro.py)
  js\design.js           MADE BY update_web.py from design.py - do not edit
  js\cities.js           MADE BY update_web.py - the city list
  assets\                MADE BY update_web.py - dial, hands, texture, Moon pictures
  icons\                 app icons
  vendor\astronomy.browser.min.js   Astronomy Engine (MIT licence)
  tools\update_web.py    copies everything over from the desktop project
  update_web.bat         double-click: runs update_web.py
  serve_local.bat        double-click: runs the web app on this PC for testing
```

Both batch files use the desktop project's Python (`..\AstroClock\.venv`),
so there is nothing new to install.

---

## Step 1 – Open the folder in PyCharm

**File → Open…** → `C:\Users\Eduard\PycharmProjects\AstroClockWeb` → *This Window*
or *New Window*.  PyCharm may ask for an interpreter; pick the one from
`..\AstroClock\.venv` (it is only used for `tools\update_web.py`).

## Step 2 – (only after design changes) update from the desktop project

Whenever you change the dial, a hand, `design.py` or the Moon picture in the
desktop project:

1. In the desktop project run `tools\make_finish.py` (dial) and
   `tools\make_crescents.py` (Moon) if `check_design.py` asks for them: the web
   app uses the same `dial.svg`, `dial_finish.png` and Moon pictures.
2. Double-click **`update_web.bat`** (or in PyCharm's terminal:
   `..\AstroClock\.venv\Scripts\python.exe tools\update_web.py`).

It copies the artwork, makes web-sized pictures, writes `js\design.js` and
`js\cities.js`, and gives `sw.js` a new version number.

> If you edit `app.js`, `style.css` or `index.html` yourself, run
> `update_web.bat` afterwards too (or `python tools\update_web.py --stamp-only`):
> the new version number is what makes installed copies download the change.

## Step 3 – Test it on this PC

Double-click **`serve_local.bat`**.  A black window opens (that is the little
web server) and the browser shows `http://localhost:8000`.

- Try the **⋮** button: Second Time Zone, Location, Show Date, Keep Screen On.
- Make the browser window narrow and wide: the panel moves under / beside the dial.
- To see the phone layout: **F12** → the phone/tablet icon (**Ctrl+Shift+M**).
- The page keeps an offline copy, so after a change press **Ctrl+F5**, or in
  F12 → *Application* → *Service workers* tick **Update on reload**.

Close the black window to stop the server.

> Double-clicking `index.html` itself does **not** work: browsers only run
> this kind of app from a web address (http://localhost or https://).

## Step 4 – Publish it free on GitHub Pages

Installing on the phone and the GPS button need an **https** address.
GitHub Pages gives one for free.

**Note:** with a free GitHub account the repository must be **public**, so
anyone could see the files, including your dial artwork.

One time:

1. In PyCharm: **VCS → Enable Version Control Integration… → Git** (if the
   folder is not a git repository yet), then **Commit** all files
   (**Ctrl+K**).
2. **Git → GitHub → Share Project on GitHub**: name `AstroClockWeb`,
   untick *Private*, **Share**.  (Log in to GitHub when PyCharm asks.)
3. On github.com open the repository → **Settings** → **Pages** →
   *Build and deployment*: Source **Deploy from a branch**, Branch **main**,
   folder **/ (root)** → **Save**.
4. After a minute or two the page is at
   `https://<your-github-name>.github.io/AstroClockWeb/`
   (the address is shown at the top of the Pages settings).

Every later change: Step 2 → Step 3 → **Commit** (**Ctrl+K**) → **Push**
(**Ctrl+Shift+K**).  GitHub publishes it within a few minutes.

## Step 5 – Install on the Android phone

1. Open the `https://….github.io/AstroClockWeb/` address in **Chrome**.
2. Chrome's **⋮** menu → **Add to Home screen** → **Install**
   (some phones say **Install app**).
3. The Astro Clock icon appears on the home screen; it opens full screen
   without the browser bar and works offline.

For sunrise/sunset at the phone's position: **⋮** → *Location* →
**Use My Location (GPS)** → allow location → **OK**.

**Keep Screen On** (in the ⋮ menu) stops the screen going dark while the
clock is open - nice when the phone stands on the desk.

Updates: after you push a change, the installed app picks it up the next
time it is opened (sometimes it needs to be closed and opened twice).

## Step 6 – Install on Windows (optional)

Open the same address in **Edge** or **Chrome** → the *Install* icon at the
right end of the address bar (or **⋮ → Install Astro Clock**, in Edge
**… → Apps → Install this site as an app**).  It gets its own window,
taskbar icon and Start menu entry.

---

## How it works (compared with the desktop app)

| | Desktop (PySide6) | Web |
|---|---|---|
| Dial artwork | `dial.svg` drawn at screen pixels, texture multiplied over it | the same, on a `<canvas>` (`paintDial` in `app.js`) |
| Moving parts | `QGraphicsSvgItem`, Pivot on the dial centre | `<image>` in an SVG, Pivot on the dial centre, `rotate()` |
| Hand shadows | `QGraphicsDropShadowEffect` | SVG drop-shadow filter, same `HAND_SHADOW` numbers |
| Angles | `dial_geometry.py` | `geometry.js` (line by line the same formulas) |
| Moon, sun | ephem, astral | Astronomy Engine (sunrise/sunset agree within ~15 s, Moon age within ~1 min) |
| Time zones | `zoneinfo` + `tzdata` | the browser's built-in time zones |
| Settings | Windows registry (QSettings) | the browser's storage (each phone/browser keeps its own) |

All numbers still come from the desktop project's `design.py`:
`update_web.py` copies them into `js\design.js`, so you only ever edit
`design.py`.

Credits: Moon picture – NASA's Scientific Visualization Studio
("Moon Phase and Libration, 2026", https://svs.gsfc.nasa.gov/5587/).
Astronomy Engine by Don Cross (MIT).  City list from astral (Apache 2.0).
