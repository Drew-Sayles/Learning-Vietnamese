# Dịch · Vietnamese Translation Quiz

A mobile-friendly static web app that quizzes Drew on the Vietnamese phrases saved in his Google Translate export. The app ships with a bundled JSON dataset, so it loads instantly and needs no backend.

## What it does

- Multiple choice, type-the-answer, and pronunciation drills
- Quick 10 / 25 / 50-word tests, plus endless or custom session lengths
- Direction, phrase length, study pool, order, timer, hints, keyword, and context controls
- Timed sprints (3, 5, 10, 15, or custom minutes) with a personal best for each duration
- A daily review goal, with today's count and streak saved in the browser
- Context sentences and short paragraphs drawn from the live dataset, with template fallbacks and optional AI generation
- Pronunciation practice on every card: microphone recording, `vi-VN` speech recognition, playback, tone-aware scoring, and optional Whisper
- Growing vocabulary: add words, merge later `.xlsx` / `.csv` exports, export CSV/JSON, and track baseline/sync dates
- Progress, bookmarks, missed phrases, streaks, and session history in `localStorage` / IndexedDB
- Year in Words: annual highlights, a month-by-month chart, conquered words, and a JSON study backup you can restore on another device

The bundled baseline is **Dec 18, 2026** and contains **5,862** Vietnamese–English rows from the `Vietnamese` sheet. The single `Arabic → Vietnamese` row is skipped.

## Setup

```bash
npm install
npm run dev
```

Open the local Vite URL. For a production build:

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

The production files are written to `dist/` and can be hosted on any static host. `render.yaml` is included for a Render static site (`npm ci && npm run build`, publish `dist`).

## Dataset updates

1. Open **Add Word / Phrase · Dataset & Import**.
2. Add one pair, or paste lines such as `xin chào | hello`.
3. Or import a newer Google Translate `.xlsx` / `.csv`. The default is **Append & merge**, which adds only new Vietnamese–English pairs and keeps existing mastery, misses, and bookmarks.
4. Check **Last Synced** and the history log, then use that date as the cutoff the next time you sort Google Translate by date.
5. Export CSV or JSON anytime for a backup.

To rebuild the bundled JSON from `data/google_translate_saved.xlsx`:

```bash
python3 scripts/preprocess.py
```

## Keyboard shortcuts

- `1`–`4` choose a multiple-choice answer
- `Enter` submits a typed answer or advances after feedback
