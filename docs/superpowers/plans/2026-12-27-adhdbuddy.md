# ADHDBuddy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static, no-login localStorage web app that fights task paralysis by showing one absurdly tiny step at a time, with an optional focus timer and paste-based task import.

**Architecture:** Plain HTML + CSS + vanilla JS, no build step, no dependencies. Single `index.html`, `style.css`, `app.js`. `app.js` keeps clear internal seams (Store, Parser, StuckFlow, Timer, Views) so each unit is testable through a small interface. Deploy by dropping the folder into Netlify.

**Tech Stack:** HTML5, CSS3 (custom properties, `prefers-color-scheme`), vanilla ES2020 JS, localStorage, File API for export/import. No frameworks.

**Spec:** `docs/superpowers/specs/2026-12-27-adhdbuddy-design.md`

## Global Constraints

- No frameworks, no build step, no npm dependencies. Files: `index.html`, `style.css`, `app.js` only.
- All persistence in `localStorage` under a single versioned key: `adhdbuddy:v1`.
- Data model version `1` with shape `{ version, tasks, favorites, nagItems, settings }`.
- Paste parser must be lenient and never throw on malformed input.
- Mobile-first, works on desktop; dark mode default, respects `prefers-color-scheme`.
- Stuck screen shows exactly ONE step; no percentages, no full list visible.
- No accounts, no sync, no built-in AI button, no backend (v1 non-goals).
- Celebrations toggleable in settings (default on); timer optional, never forced.

## Review Focus

Input classes / failure modes the spec implies but no single task fully exercises:

1. **Paste with no `Task:` line** — first non-empty line becomes the name; remaining lines are steps. Must not misfire or drop the first step.
2. **Paste with mixed bullet styles** (`-`, `*`, `1.`, `)`, `•`) — all stripped; a line that is only a bullet is not a step.
3. **Empty / whitespace-only paste** — parser returns `{ taskName: "", steps: [] }`, preview shows "nothing to import", save disabled.
4. **Corrupt or wrong-version localStorage** — app boots clean with an empty store instead of crashing or showing garbage.
5. **Export → restore round trip** — a backup file restores byte-for-equal task/step content and settings; version mismatch is rejected with a message, not silent data loss.

Each line is pinned by a test in the owning task below.

---

### Task 1: Project scaffold + static shell

**Files:**
- Create: `index.html`
- Create: `style.css`
- Create: `app.js`

**Interfaces:**
- Produces: `index.html` loads `style.css` and `app.js`; `app.js` defines a global `App` namespace object (empty at first). All later tasks fill in the namespace.

- [ ] **Step 1: Create `index.html`** with the document shell: `<!doctype html>`, `<meta charset>`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<title>ADHDBuddy</title>`, link to `style.css`, `<script src="app.js" defer></script>`, and a single `<main id="app"></main>` mount point.

- [ ] **Step 2: Create `style.css`** with a CSS reset-ish base, CSS custom properties for colors in a dark-first palette plus a `@media (prefers-color-scheme: light)` override, and a mobile-first body style (system font stack, large base font-size ≥16px, no max-width).

- [ ] **Step 3: Create `app.js`** containing only `const App = {};` and nothing else.

- [ ] **Step 4: Verify it loads.** Open `index.html` in a browser (or serve the folder). Expected: blank page, no console errors, `App` defined in console.

- [ ] **Step 5: Commit**

```bash
git add index.html style.css app.js
git commit -m "feat: scaffold static shell"
```

---

### Task 2: Store module (localStorage persistence)

**Files:**
- Modify: `app.js`

**Interfaces:**
- Consumes: nothing (first logic task).
- Produces: `App.Store` with:
  - `App.Store.load() → store` (returns default empty store if missing/corrupt)
  - `App.Store.save(store) → void`
  - `App.Store.defaultStore() → store` (fresh `{version:1, tasks:[], favorites:[], nagItems:[], settings:{celebrations:true, defaultTimerMinutes:5}}`)
  - `App.Store.clear() → void`
  - Internal key constant `"adhdbuddy:v1"`.

- [ ] **Step 1: Implement `App.Store`** in `app.js`. `load()` reads the key, `JSON.parse`s it; on any error (missing key, bad JSON, missing `version`) it returns `defaultStore()` and does not throw. `save()` stringifies and writes.

- [ ] **Step 2: Verify corrupt-data boot (Review Focus #4).** In the browser console: `localStorage.setItem("adhdbuddy:v1","{{{not json")` then reload. Expected: no crash, `App.Store.load()` returns the default empty store.

- [ ] **Step 3: Verify round trip.** Console: `App.Store.save({...App.Store.defaultStore(), tasks:[{id:"t1",name:"x",steps:["a"],createdAt:0,favorite:false,avgMinutesDone:null}]}); App.Store.load()` Expected: the saved task comes back.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: add Store module with corrupt-data fallback"
```

---

### Task 3: Parser module (paste → task) + tests

**Files:**
- Modify: `app.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `App.Parser` with:
  - `App.Parser.parse(text) → { taskName: string, steps: string[] }`
  - `App.Parser.isBackup(obj) → boolean` (true if `obj.version === 1` and has `tasks` array)
  - `App.Parser.serialize(store) → string` (JSON) and `App.Parser.parseBackup(text) → store|null` (null if invalid/version mismatch)

- [ ] **Step 1: Implement `parse`** per spec rules: first non-empty line starting with `Task:` (case-insensitive) is the name (rest of line after the colon, trimmed); otherwise the first non-empty line is the name. Remaining non-empty lines become steps after stripping leading `-`, `*`, `•`, or `\d+[.)]` and trimming. Empty result → `{ taskName: "", steps: [] }`. Never throws.

- [ ] **Step 2: Write inline tests.** Add a function `App.runTests()` (and call it when `location.search` includes `test`) that asserts, at minimum:
  - No `Task:` line → first line is name, rest are steps. (Review Focus #1)
  - Mixed bullets `- a`, `* b`, `1. c`, `) d`, `• e` all strip to `a,b,c,d,e`. (Review Focus #2)
  - A line that is only a bullet (`-`) yields no step.
  - Empty/whitespace paste → `{ taskName:"", steps:[] }`. (Review Focus #3)
  - `parseBackup` returns null on version mismatch or non-object JSON. (Review Focus #5)
  Each test logs PASS/FAIL.

- [ ] **Step 3: Run tests.** Open `index.html?test` (or call `App.runTests()` in console). Expected: all PASS, zero FAIL.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: paste parser + backup (de)serialization with tests"
```

---

### Task 4: View router + Home screen

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.Store`, DOM mount `#app`.
- Produces: `App.Router.go(viewName, params)` and `App.Views.home()`; `App.Router` swaps `#app` content. Views register as `App.Views.<name>(params)`.

- [ ] **Step 1: Implement `App.Router`** — a tiny map of view name → render fn, `go(name, params)` clears `#app` and renders. Default view `home`.

- [ ] **Step 2: Implement `App.Views.home()`** — renders the big primary button **"I'm stuck — pick one thing"** (calls `App.Router.go('picker')`), a favorites section (one-tap → `App.Router.go('stuck',{id})`), a compact all-tasks list, and secondary links to `add`, `import`, `settings`. Empty-state copy when there are no tasks.

- [ ] **Step 3: Style Home** — large tap targets (≥48px), clear primary CTA, high contrast, dark-first using the Task 1 tokens.

- [ ] **Step 4: Verify.** Load in browser. Expected: Home renders, buttons navigate, empty state shows with no tasks.

- [ ] **Step 5: Commit**

```bash
git add app.js style.css
git commit -m "feat: router + Home screen"
```

---

### Task 5: Task picker + Add task

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.Store`, `App.Parser.parse`, `App.Router`.
- Produces: `App.Views.picker()`, `App.Views.add()`. Adding a task pushes `{id,name,steps,createdAt,favorite:false,avgMinutesDone:null}` via `App.Store`.

- [ ] **Step 1: Implement `picker`** — favorites first, then all tasks; tapping a task calls `App.Router.go('stuck',{id})`. No bulk actions.

- [ ] **Step 2: Implement `add`** — name input + steps textarea (one per line). On save: run `App.Parser.parse` over the steps field (or build directly from name+steps), create the task, `App.Store.save`, return to `home`. Use the same lenient parser so paste and manual add share logic.

- [ ] **Step 3: Verify.** Add a task, confirm it appears on Home and in picker; reload confirms persistence.

- [ ] **Step 4: Commit**

```bash
git add app.js style.css
git commit -m "feat: task picker + add task"
```

---

### Task 6: StuckFlow (state machine) — pure logic

**Files:**
- Modify: `app.js`

**Interfaces:**
- Consumes: nothing (pure).
- Produces: `App.StuckFlow` with:
  - `App.StuckFlow.start(task) → flow` where `flow` has `currentIndex`, `isFinished`
  - `flow.next()` → advances; returns the current step or `null` when finished
  - `flow.skip()` → same as next (advances without marking done)
  - `flow.doneCount` → number of steps advanced
  - `flow.total` → task.steps.length
  - Handles empty steps: `start` with zero steps yields `isFinished === true` immediately.

- [ ] **Step 1: Implement `StuckFlow`** as above. Pure — no DOM, no storage, no timers.

- [ ] **Step 2: Add tests to `App.runTests()`** — a 3-step task: `next()` three times reaches finished (`null`); `skip()` also advances; empty task finishes immediately.

- [ ] **Step 3: Run tests.** Expected: new StuckFlow tests PASS.

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "feat: StuckFlow state machine + tests"
```

---

### Task 7: Stuck screen UI + Timer

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.StuckFlow`, `App.Store`, `App.Router`, settings (`defaultTimerMinutes`, `celebrations`).
- Produces: `App.Views.stuck({id})`, `App.Timer` with `App.Timer.start(minutes, onTick, onFinish)` and `App.Timer.stop()`.

- [ ] **Step 1: Implement `App.Timer`** — `setInterval`-based countdown; `start` calls `onTick(secondsLeft)` each second and `onFinish()` at zero; `stop()` clears it. Isolated, no DOM.

- [ ] **Step 2: Implement `stuck` view** — instantiate `StuckFlow` from the task; render ONE step large and centered; dot-trail progress (filled = doneCount, no percentages); buttons **Done** (`flow.next()`), **Skip** (`flow.skip()`), and **Timer** (toggles a countdown using `defaultTimerMinutes`). On finish: show gentle "you finished it" celebration if `settings.celebrations`, then `App.Router.go('home')`.

- [ ] **Step 3: Style the stuck screen** — ruthlessly minimal: one step, big text, three controls, dot trail. No list, no percentages, no clutter.

- [ ] **Step 4: Verify.** Enter stuck flow: Done advances, Skip advances, Timer counts down and stops, finishing returns home with/without celebration per setting.

- [ ] **Step 5: Commit**

```bash
git add app.js style.css
git commit -m "feat: stuck screen + optional timer"
```

---

### Task 8: Import screen (paste + file)

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.Parser.parse`, `App.Parser.parseBackup`, `App.Store`, `App.Router`.
- Produces: `App.Views.import()` — two modes: (a) paste task text → live preview → save as task; (b) choose/paste a backup JSON → `parseBackup` → replace store (confirm prompt).

- [ ] **Step 1: Implement paste-task mode** — textarea with live preview (name + parsed steps list) updated on input; Save creates the task via `App.Store`. Preview shows "nothing to import" and disables Save for empty input (Review Focus #3).

- [ ] **Step 2: Implement backup-restore mode** — file picker + textarea; on valid backup, `confirm("Replace all current data?")` then `App.Store.save(parsed)`; on invalid/version-mismatch, show a message and do nothing (Review Focus #5).

- [ ] **Step 3: Verify.** Import a multi-step paste (preview correct, task saved); import a valid backup (replaces data); import garbage (error message, data untouched).

- [ ] **Step 4: Commit**

```bash
git add app.js style.css
git commit -m "feat: import screen (paste + backup restore)"
```

---

### Task 9: Settings + Export

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.Store`, `App.Parser.serialize`, `App.Router`.
- Produces: `App.Views.settings()` — toggles for celebrations, default timer minutes, theme (auto/light/dark); **Export** downloads `adhdbuddy-backup-<date>.json`; **Clear all** with type-to-confirm.

- [ ] **Step 1: Implement settings controls** — each writes to `store.settings` (or theme) and `App.Store.save`; theme applies a class/attr that `style.css` reads.

- [ ] **Step 2: Implement Export** — build filename `adhdbuddy-backup-` + ISO date + `.json`, create a Blob from `App.Parser.serialize(store)`, trigger download via a temporary anchor.

- [ ] **Step 3: Implement Clear all** — requires typing `DELETE` (or similar) to enable the button; then `App.Store.clear()` and return home.

- [ ] **Step 4: Verify (Review Focus #5 round trip).** Add tasks → Export → Clear all → Import the backup → tasks and settings restored identically.

- [ ] **Step 5: Commit**

```bash
git add app.js style.css
git commit -m "feat: settings, export, clear-all"
```

---

### Task 10: Favorite toggle + polish pass

**Files:**
- Modify: `app.js`
- Modify: `style.css`

**Interfaces:**
- Consumes: `App.Store`, existing views.
- Produces: favorite toggle on tasks (updates `task.favorite`), reflected on Home and picker (favorites first).

- [ ] **Step 1: Add favorite toggle** — a star/heart on each task row; toggling updates the store and re-renders.

- [ ] **Step 2: Polish pass** — check large tap targets, focus outlines (no `div`-as-button: use real `<button>`), no layout jump, readable at large text size, dark + light.

- [ ] **Step 3: Full manual checklist** — add → import → stuck flow (done/skip/finish) → favorite → export → restore → settings → clear-all. Run `App.runTests()` once more: all PASS.

- [ ] **Step 4: Commit**

```bash
git add app.js style.css
git commit -m "feat: favorites + polish pass"
```

---

### Task 11: Netlify deploy

**Files:**
- Create: `netlify.toml` (optional, publish dir only)

**Interfaces:**
- Consumes: the finished static app.
- Produces: a live URL.

- [ ] **Step 1: (Optional) Add `netlify.toml`** with `publish = "."` if the repo root should be the site.

- [ ] **Step 2: Deploy** — drag the folder into Netlify (or connect the GitHub repo and set publish dir). Expected: the app loads at the Netlify URL.

- [ ] **Step 3: Smoke test on the live URL** — add a task, run the stuck flow, export a backup. Confirm it works hosted (localStorage is per-origin).

- [ ] **Step 4: Commit**

```bash
git add netlify.toml
git commit -m "chore: netlify publish config"
git push
```