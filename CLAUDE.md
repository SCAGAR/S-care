# Glow Quest (S-care)

A personal skincare + hair-routine tracker, built as an installable PWA. One user, used daily on an Android phone (Chrome, installed to the home screen). Hosted on GitHub Pages from this repo's `main` branch, root folder:

**Live URL:** https://scagar.github.io/S-care/

This repo is **public**. Never commit personal details, photos, or anything private. User photos live only on the device and never touch this repo.

## Stack and constraints

- Plain HTML, CSS and vanilla JavaScript. **No framework, no build step, no npm dependencies.** Keep it that way unless the user asks.
- Everything is static files served by GitHub Pages. No server, no backend, no accounts.
- Mobile-first: design for a ~412 px wide phone screen first. Must work offline once installed.
- All paths are **relative** (the site lives under `/S-care/`, not the domain root). Never use leading `/` in asset paths.
- Icons sit in the repo root (`icon-192.png`, `icon-512.png`, `maskable-512.png`), not in an `icons/` folder. `index.html`, `manifest.webmanifest` and `sw.js` all reference them at root.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App shell: 4 view sections, bottom tab bar, camera sheet, photo viewer, past-photo importer, confirm modal |
| `app.js` | All logic: schedule/plan, rendering for each tab, confetti, toasts, IndexedDB photos, camera, importer, ZIP export |
| `styles.css` | Monochrome theme (see Design) |
| `sw.js` | Service worker: caches the app shell; network-first for app files, cache-first for Google Fonts |
| `manifest.webmanifest` | PWA manifest (name, colors, icons, `start_url: ./`, `scope: ./`) |

`2026-12-04-release.txt` and `Screenshot_20261204_161437_Chrome.jpg` were uploaded by accident and are not part of the app. They can be deleted if the user agrees.

## Release rule (important)

**Every time any app file changes, bump `VERSION` in `sw.js`** (currently `gq-v6`; next is `gq-v7`). Without the bump, installed copies keep serving the old cached files. After deploying, the user may need to close and reopen the app twice.

Deploy = commit and push to `main`. GitHub Pages rebuilds in ~1–2 minutes.

## Tabs

- **Today**: progress ring, "This week" timeline tip, Morning and Night checklists. Tapping a task toggles it; finishing a section or the whole day triggers confetti + a toast message. Prev/next day buttons.
- **Calendar**: 8-week grid starting from Day 1's week, paged with ‹ ›. Each day shows shape-coded dots (see Design). Tapping a day opens it in Today. Perfect days get a dot marker.
- **Photos**: photo-day prompt (every 28 days from Day 1), guided 4-angle camera session (front, left, right, crown) with a "ghost" overlay of the previous photo of that angle, past-photo importer (reads EXIF date), before/after slider, per-angle photo rows, tap a photo to edit its date/angle or delete it, ZIP backup export (Web Share API first, download fallback).
- **Progress**: stats, consistency heatmap, "The road ahead" timeline, product kit list, Settings (Day 1 date, ramp-up extension).

## Data (all on-device)

localStorage:
- `gq.start`: Day 1 date, `YYYY-MM-DD` (default `2026-12-01`)
- `gq.done`: JSON map `{ "YYYY-MM-DD": ["taskId", ...] }` of ticked tasks
- `gq.ext`: integer 0–8, extra weeks of the 2-on/1-off Differin phase (default 1)
- `gq.breaks`: JSON array `[{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" }]` (inclusive) of Differin breaks, edited in Settings
- `gq.mig6`: one-time migration flag (v6 seeded a Dec 28–31 break and set `gq.ext` to at least 2)

IndexedDB: database `glowquest` v1, store `photos` (keyPath `id`, index `angle`). Record: `{ id, date: 'YYYY-MM-DD', angle: 'front'|'left'|'right'|'crown', ts: number, blob: Blob (JPEG, max 1600 px) }`.

**Never change these keys or the record shape without a migration.** The user's photos and history live there and cannot be recovered if lost.

## The routine (source of truth is `plan(date)` in app.js)

Day index `d` = days since Day 1 (0-based). Weekday `wd`: 0 = Mon … 6 = Sun.

Differin (adapalene) nights, `isRet(d, wd)`:
- Saturday (`wd === 5`) is always a rest night.
- Inside a break (`breakState(date).kind === 'break'`): no Differin.
- For 7 days after a break ends (`'reramp'`): every other night, starting the first day after.
- Weeks 1–2 (`d < 14`): every other night (`d % 2 === 0`).
- 2 on / 1 off from `d = 14` until `fullStartDay() = 28 + ext * 7`: Differin unless `(d - 14) % 3 === 2`.
- After that: every night except Saturday.

Morning (every day): water rinse (Saturday: Melano CC enzyme wash instead) → Melano CC vitamin C serum → Torriden serum (optional) → Anua lotion → Biore UV Aqua Rich sunscreen. Photo-day task every 28 days.

Under-eye rule (permanent): vitamin C and Differin stay a finger-width from the eyes; Curél (or Vaseline) goes under the eyes.

Night (every day): shower (Mon/Wed/Fri: Nizoral ketoconazole shampoo, leave on 3–5 min; other days regular shampoo) + Curél foaming face wash → Cetaphil body lotion → Sunday only: scalp derma-stamp (1.0 mm) → Differin (pea-size, dry face) **or** Torriden toner + serum on non-Differin nights → Curél cream → pimple patch if needed → pills (as labeled in the app).

Weekly timeline tips live in `TIMELINE` (keyed by week). `tlWeek()` shifts tips when the ramp-up is extended. Content focus is **even skin tone** (fading brown spots and post-acne marks), not acne.

If the user changes the routine, update `plan()`, the kit list in `renderProgress()`, and any affected timeline text together.

## Design

Sleek, minimal, monochrome. The user explicitly rejected the earlier colorful/purple look.
- Black background (`#0A0A0A`), white text, grays only. No accent colors, no gradients, no emojis in the UI.
- Font: Inter (Google Fonts), with system sans fallback.
- Line icons (inline SVG) in the tab bar.
- Calendar dots are told apart by **shape**, not color: Differin ● filled white, no-Differin ○ outline, Nizoral ■ gray square, exfoliate □ outline square, derma-stamp ◆, photos ○ white ring.
- Motion: subtle (small check pop, white/gray confetti). Respect `prefers-reduced-motion`.
- Tone of copy: short, calm, encouraging ("Perfect day. 100%.").

## Testing

No test suite. To check changes:
1. `node --check app.js` for syntax.
2. Serve locally (`python3 -m http.server`) and load in a mobile-size headless browser (e.g. Playwright, 412×900). Click through all four tabs and watch the console for errors.
3. For camera features, launch Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
4. `window.__gq` exposes `plan`, `isRet`, `makeZip`, `crc32` for quick checks in the console.

## Things the app deliberately does not do

- No push notifications (would need a server). Reminders, if wanted, go in the phone's calendar.
- No cloud sync or uploads. Photos stay on the device; the ZIP export is the backup.
- No medical advice beyond the user's established routine. Routine changes come from the user.
