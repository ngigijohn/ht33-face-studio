# HT33 Face Studio

Design custom watch faces for the **HT33** smartwatch (FitCloudPro / Bluetrum 568X, 360×360 round) and
export them as `.bin` files the watch can install.

Face Studio is an installable web app. It runs entirely in your browser: nothing you design is uploaded.

## Features

- **Elements:** digital time (stacked, 7-segment, curved), dates, weekday strip, steps, heart rate,
  calories, distance, battery, temperature, milliseconds, progress rings and bars, ticks and numerals,
  shapes, SVG paths, icons, images and animated GIFs.
- **Hands with real motion:** smooth or ticking (with spring / bounce feel), retrograde arcs that fly back,
  gauge hands driven by sensor data that can snap to set points, custom hand images. Sub-dials are groups
  built from the same parts, so every piece stays editable.
- **Paint:** solid colours and linear / radial / conic gradients with any number of stops, including
  gradients that follow a ring's arc.
- **Animation:** spin, sway, pulse, breathe, blink, float, drift, orbit, shake, flip, colour cycle and
  marquee, stackable per layer; animated code-rain and other moving background patterns.
- **KWGT-style logic:** `$formulas$` in any text, formulas on any number / colour / switch, "show only
  when" rules, global variables, groups with clipping, multi-select, align and distribute, copy style.
- **Watch export:** writes the HT33 "GUI dial" format directly. Time, date, data numbers, weekday / month
  / AM-PM labels and hour / minute / second hands run live on the watch; rings and bars become progress
  frames; GIFs and animations become looping frame strips; everything else is flattened into the
  background. The export dialog shows the face decoded from the exported bytes.
- Custom fonts, reference overlay for tracing existing faces, RGB565 banding preview, undo history,
  autosave, offline use.

## Use it

Open the hosted app and choose **Install app**, or open `editor/face-studio.html` straight from disk in
Chrome or Edge. Design a face, then **Watch file (.bin) → Download**. Install the `.bin` on the watch with
an app that can push dial files to FitCloudPro watches (for example the Face Lab Android app built from the
vendor SDK sample).

## Development

```
python tools/devserver.py      # serves editor/ on http://127.0.0.1:8765 without caching
python tools/build_pwa.py      # after any change in editor/: icons + offline file list (bumps the app version)
python tools/fetch_fonts.py    # re-download the bundled Google Fonts
```

`editor/` is plain HTML, CSS and JavaScript with no build step and no dependencies.

## The face file format

`tools/` contains Python tools for the dial format, worked out from the vendor SDK and checked against
318 official HT33 faces:

- `ht33bin.py` reads a `.bin` (header, controls, image table, digit fonts).
- `par.py` encodes / decodes Bluetrum PAR images (rows or 31×31 tiles for rotating hands).
- `ht33writer.py` writes `.bin` files; it reproduces official faces byte-for-byte.
- `dump_face.py` saves a contact sheet of every image in a face.
- `render_face.py` draws a face the way the watch does.
- `make_probe.py` builds a diagnostic face that shows which data each control slot is wired to.

Quick reference: 1024-byte `TOPSTEP` header (file size at 0x0C, CRC-16/0x8005 of everything after
0x400 at 0x10), then a `TBUI` block with a control table (32 bytes each), an image index (12 bytes each),
digit fonts (ASCII → image id), and 4-byte-aligned images. Control types confirmed on hardware so far:
background `0/0`, hands `1/6·7·8`, time and date digits `2/x`, data numbers `3/x`, image lists `4/x`,
battery progress `5/0`, animation strips `7/0`, preview `6/1`.

Not affiliated with the watch maker. Use at your own risk; keep an official face handy to switch back.
