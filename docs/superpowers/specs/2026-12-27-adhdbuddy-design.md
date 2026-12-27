# ADHDBuddy — Design Spec

Date: 2026-12-27
Status: Approved by user, pending final review
Target: Personal use, hosted on Netlify (static, no backend)

## Concept

A single-page, no-login, localStorage web app that fights task paralysis by
shrinking tasks to **one absurdly tiny step at a time**, with an optional focus
timer and (phase 2) a light reminder layer for the forgetting problem.

Core principle: the app never shows the user more than the next single step.
Deciding *what* is next is not work — the app does that.

## Locked decisions (from brainstorming)

| Decision | Choice |
|---|---|
| Primary problem | Task paralysis (A), then time blindness (B), forgetting (C) |
| Breaking-through mechanic | Task shrunk absurdly small ("put ONE fork in the sink") |
| Storage | localStorage + export/backup button |
| Step authorship | User generates steps with external AI (ChatGPT etc.), imports by paste. **No built-in AI button.** |
| Display | One step visible at a time |
| Stuck-screen actions | Done + optional timer + light celebration (settings toggle) |

## Architecture

Plain **HTML + CSS + vanilla JS**. No framework, no build step, no npm deps.

Files:
```
index.html
style.css
app.js
```

Deploy: drag the folder into Netlify (or `netlify deploy`). Zero config.
Offline-capable after first load (no service worker in v1 — static files only).
Mobile-first layout; usable on desktop. Dark mode by default, respects
`prefers-color-scheme`. High contrast, large tap targets, no visual clutter.

### Module boundaries (in app.js)

Even as one file, the code keeps clear internal seams so units stay testable
and swappable:

- **Store** — all localStorage access. Versioned key (`adhdbuddy:v1`), schema
  `{ version, tasks, favorites, nagItems, settings }`. Read/write/export only.
  Never touches DOM.
- **Parser** — pure functions: `parsePaste(text) → { taskName, steps[] }` and
  `serializeExport(store) / restoreImport(file)`. The one piece with real
  logic; gets inline tests.
- **StuckFlow** — UI state machine: current task → current step index →
  done/skip/finish. Knows nothing about storage or timers; calls callbacks.
- **Timer** — optional 5-min countdown (customizable), emits `finish`. Isolated.
- **Views** — thin render functions per screen; read from Store, send events to
  handlers.

### Data model

```jsonc
{
  "version": 1,
  "tasks": [{
    "id": "t_abc",
    "name": "Clean kitchen",
    "steps": ["Put one fork in the sink", "Wipe one counter"],
    "createdAt": 1690000000000,
    "favorite": false,
    "avgMinutesDone": null   // phase 2: actual vs estimate
  }],
  "nagItems": [{             // phase 2
    "id": "n_xyz", "label": "Meds", "intervalHours": 24
  }],
  "settings": {
    "celebrations": true,
    "defaultTimerMinutes": 5
  }
}
```

### Paste-import format

Lenient, forgiving:

```
Task: Clean kitchen
- Put one fork in the sink
Put one plate in the sink
- Wipe one counter
```

Rules:
- First non-empty line starting with `Task:` (case-insensitive) = task name;
  otherwise first line becomes the name.
- Subsequent non-empty lines = steps. Leading `-`, `*`, `1.`, `)`, or bullets
  are stripped.
- Blank lines ignored. Live preview shown before saving.
- Malformed input never errors — it does its best and shows the preview so the
  user can fix before committing.

### Export / backup

- One button downloads `adhdbuddy-backup-<date>.json` (full store).
- Import accepts that file (or paste of its JSON), validates `version`,
  merges-or-replaces (replace with confirm prompt in v1).

## Screens / UX flow

### 1. Home (default)
- Big primary button: **"I'm stuck — pick one thing"** (leads to task picker).
- Below: favorites (one-tap → straight into their steps) and a compact list of
  all tasks.
- Small secondary links: Add task, Import, Settings.

### 2. Task picker
- The tool refuses to be a scrolling doom-list: shows favorites first, then
  tasks. Tapping one enters the stuck flow immediately.
- No bulk actions here. Keep it a door, not a warehouse.

### 3. Stuck screen (the core)
- ONE step, large text, centered. Nothing else except:
  - **Done** — advance to next step; at the end, show a gentle "you finished it"
    celebration (if enabled) and return home.
  - **Skip** — advance without completing; no guilt copy, no "are you sure".
  - **Timer** (optional) — reveals a 5-min (configurable) countdown only when
    tapped. Never forced.
- Progress: a subtle dot trail (filled dots = steps done), never percentages.
- The step list itself stays hidden behind the current step.

### 4. Add task
- Single-line input for name + textarea for steps (one per line). Same parser.

### 5. Import
- Textarea for paste (or file picker for a backup JSON). Live preview, then save.

### 6. Settings
- Toggle celebrations on/off, default timer minutes, theme (auto/light/dark),
  Export button, Import (restore) button, clear-all (with type-to-confirm).

## Phase 2 (same app, added only after core works)

- **Time blindness:** per-task memory of actual time spent vs. estimate;
  gentle "you usually take ~20 min, not 5" hints on the task.
- **Forgetting (nag list):** recurring items (meds, chores) with a daily tick
  and optional browser notifications. Deliberately the smallest surface so it
  never becomes another chore.

## Explicit non-goals (v1)

No accounts, no sync, no built-in AI button, no social features, no streaks,
no calendar integration, no backend. Added only after the core proves useful.

## Testing

- **Parser & export/import:** unit tests (inline, a tiny `runTests()` callable
  from console or a `?test` flag) — the one real-logic unit.
- **Manual checklist per screen:** add → import → stuck flow (done/skip/finish)
  → favorite → export → restore → settings toggles → clear-all.
- **Cross-check:** mobile viewport + desktop, light + dark, large text.

## Risks / notes

- localStorage can be cleared by the user or by browser cleanup — the export
  button is the safety net; surface it in Settings, not hidden.
- Paste format must be forgiving; the preview is the guard against bad imports.
- Keep the stuck screen ruthlessly minimal — every added control risks
  re-introducing the overwhelm the app exists to remove.