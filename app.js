"use strict";

const App = {};

// ---- Store: all localStorage access. Never touches DOM. ----
App.Store = (function () {
  const KEY = "adhdbuddy:v1";

  function defaultStore() {
    return {
      version: 1,
      tasks: [],
      favorites: [],
      nagItems: [],
      settings: {
        celebrations: true,
        defaultTimerMinutes: 5,
        theme: "auto",
      },
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tasks)) {
        return defaultStore();
      }
      // Fill in missing settings keys for forward compatibility.
      const def = defaultStore();
      parsed.settings = Object.assign({}, def.settings, parsed.settings);
      return parsed;
    } catch (e) {
      return defaultStore();
    }
  }

  function save(store) {
    localStorage.setItem(KEY, JSON.stringify(store));
  }

  function clear() {
    localStorage.removeItem(KEY);
  }

  return { load, save, clear, defaultStore };
})();

// ---- Parser: pure functions. Never throws. ----
App.Parser = (function () {
  const TASK_PREFIX = /^\s*task\s*:\s*/i;
  const BULLET = /^(\s*[-*•]\s*|\s*\d*\s*[.)]\s*)/;

  function parse(text) {
    try {
      const lines = String(text || "").split(/\r?\n/);
      let taskName = "";
      const steps = [];
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (!taskName) {
          const m = line.match(TASK_PREFIX);
          if (m) {
            const rest = line.slice(m[0].length).trim();
            // "Task:" with nothing after it -> name stays empty, this line
            // is not a step.
            if (rest) taskName = rest;
          } else {
            taskName = line;
          }
          continue;
        }
        const stripped = line.replace(BULLET, "").trim();
        if (stripped) steps.push(stripped);
      }
      return { taskName, steps };
    } catch (e) {
      return { taskName: "", steps: [] };
    }
  }

  function isBackup(obj) {
    return (
      obj !== null &&
      typeof obj === "object" &&
      obj.version === 1 &&
      Array.isArray(obj.tasks)
    );
  }

  function serialize(store) {
    return JSON.stringify(store, null, 2);
  }

  function parseBackup(text) {
    try {
      const obj = JSON.parse(text);
      return isBackup(obj) ? obj : null;
    } catch (e) {
      return null;
    }
  }

  return { parse, isBackup, serialize, parseBackup };
})();

// ---- Tests: run with ?test or App.runTests() ----
App.runTests = function () {
  let pass = 0,
    fail = 0;
  function check(name, cond) {
    if (cond) {
      pass++;
      console.log("PASS", name);
    } else {
      fail++;
      console.log("FAIL", name);
    }
  }
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Review Focus #1: no Task: line
  check(
    "first line becomes name, rest are steps",
    eq(App.Parser.parse("Clean kitchen\n- one fork\none plate"), {
      taskName: "Clean kitchen",
      steps: ["one fork", "one plate"],
    })
  );

  // Task: prefix (case-insensitive)
  check(
    "Task: prefix stripped",
    eq(App.Parser.parse("Task: Dishes\n- one fork"), {
      taskName: "Dishes",
      steps: ["one fork"],
    })
  );

  // Review Focus #2: mixed bullets
  check(
    "mixed bullets strip",
    eq(App.Parser.parse("T\n- a\n* b\n1. c\n) d\n• e"), {
      taskName: "T",
      steps: ["a", "b", "c", "d", "e"],
    })
  );

  // Bullet-only line yields no step
  check(
    "bullet-only line ignored",
    eq(App.Parser.parse("T\n-\na"), { taskName: "T", steps: ["a"] })
  );

  // Review Focus #3: empty paste
  check(
    "empty paste",
    eq(App.Parser.parse("   \n\n"), { taskName: "", steps: [] })
  );

  // Review Focus #5: backup validation
  check("valid backup", App.Parser.isBackup(App.Store.defaultStore()));
  check(
    "wrong version rejected",
    App.Parser.parseBackup(JSON.stringify({ version: 2, tasks: [] })) === null
  );
  check("garbage rejected", App.Parser.parseBackup("not json") === null);

  console.log(`\n${pass} passed, ${fail} failed`);
  return fail === 0;
};

// ---- Router ----
App.Router = (function () {
  const views = {};

  function go(name, params) {
    const view = views[name];
    if (!view) {
      console.error("Unknown view:", name);
      return;
    }
    const app = document.getElementById("app");
    app.textContent = "";
    view(app, params || {});
  }

  function register(name, fn) {
    views[name] = fn;
  }

  return { go, register };
})();

// ---- Small DOM helpers ----
App.el = function (tag, props, children) {
  const node = document.createElement(tag);
  Object.assign(node, props || {});
  for (const child of [].concat(children || [])) {
    if (child == null) continue;
    node.append(child);
  }
  return node;
};

App.btn = function (label, cls, onclick) {
  const b = App.el("button", { type: "button", textContent: label });
  if (cls) b.className = cls;
  if (onclick) b.addEventListener("click", onclick);
  return b;
};
// ---- Home view ----
App.Views = {};

App.Views.home = function (app) {
  const store = App.Store.load();

  const stuckBtn = App.btn("I'm stuck — pick one thing", "primary big", () =>
    App.Router.go("picker")
  );

  const main = App.el("div", { className: "stack" }, [stuckBtn]);

  const favorites = store.tasks.filter((t) => t.favorite);
  if (favorites.length) {
    main.append(App.el("h2", { textContent: "Favorites" }));
    for (const t of favorites) main.append(App.taskRow(t));
  }

  main.append(App.el("h2", { textContent: "All tasks" }));
  if (store.tasks.length === 0) {
    main.append(
      App.el("p", {
        className: "muted",
        textContent:
          "No tasks yet. Add one, or paste a list of tiny steps from an AI assistant.",
      })
    );
  } else {
    for (const t of store.tasks) main.append(App.taskRow(t));
  }

  const nav = App.el(
    "nav",
    { className: "nav" },
    [
      App.btn("Add task", "link", () => App.Router.go("add")),
      App.btn("Import", "link", () => App.Router.go("import")),
      App.btn("Settings", "link", () => App.Router.go("settings")),
    ]
  );

  app.append(main, nav);
};

App.Router.register("home", App.Views.home);

// ---- Task helpers ----
App.newTask = function (name, steps) {
  return {
    id: "t_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name,
    steps: steps,
    createdAt: Date.now(),
    favorite: false,
    avgMinutesDone: null,
  };
};

// Task row: name button + favorite star. Used by Home and picker.
App.taskRow = function (t) {
  const open = App.btn(t.name, "task-row", () =>
    App.Router.go("stuck", { id: t.id })
  );
  const star = App.btn(t.favorite ? "★" : "☆", "star", () => {
    const store = App.Store.load();
    const found = store.tasks.find((x) => x.id === t.id);
    if (found) {
      found.favorite = !found.favorite;
      App.Store.save(store);
      App.Router.go("home");
    }
  });
  star.setAttribute("aria-label", t.favorite ? "Unfavorite" : "Favorite");
  return App.el("div", { className: "row" }, [open, star]);
};

// ---- Task picker ----
App.Views.picker = function (app) {
  const store = App.Store.load();
  const favs = store.tasks.filter((t) => t.favorite);
  const rest = store.tasks.filter((t) => !t.favorite);

  const main = App.el("div", { className: "stack" });

  if (store.tasks.length === 0) {
    main.append(
      App.el("p", {
        className: "muted",
        textContent: "Nothing to pick from yet. Add a task first.",
      }),
      App.btn("Add task", "primary", () => App.Router.go("add"))
    );
  } else {
    if (favs.length) {
      main.append(App.el("h2", { textContent: "Favorites" }));
      for (const t of favs) main.append(App.taskRow(t));
      main.append(App.el("h2", { textContent: "Other tasks" }));
      for (const t of rest) main.append(App.taskRow(t));
    } else {
      for (const t of store.tasks) main.append(App.taskRow(t));
    }
  }

  main.append(
    App.btn("Back", "link", () => App.Router.go("home")),
  );

  app.append(main);
};

App.Router.register("picker", App.Views.picker);

// ---- Add task ----
App.Views.add = function (app) {
  const nameInput = App.el("input", {
    type: "text",
    placeholder: "Task name (e.g. Clean kitchen)",
  });
  const stepsInput = App.el("textarea", {
    placeholder: "One tiny step per line, e.g.\n- Put one fork in the sink\n- Wipe one counter",
  });

  const saveBtn = App.btn("Save task", "primary", () => {
    const parsed = App.Parser.parse(
      nameInput.value.trim() + "\n" + stepsInput.value
    );
    const name = nameInput.value.trim() || parsed.taskName;
    const steps = parsed.steps;
    if (!name || steps.length === 0) {
      status.textContent = "Need at least a name and one step.";
      return;
    }
    const store = App.Store.load();
    store.tasks.push(App.newTask(name, steps));
    App.Store.save(store);
    App.Router.go("home");
  });

  const status = App.el("p", { className: "muted" });

  const main = App.el("div", { className: "stack" }, [
    App.el("h1", { textContent: "Add task" }),
    nameInput,
    stepsInput,
    saveBtn,
    status,
    App.btn("Back", "link", () => App.Router.go("home")),
  ]);

  app.append(main);
};

App.Router.register("add", App.Views.add);

// ---- StuckFlow: pure state machine. No DOM, no storage, no timers. ----
App.StuckFlow = (function () {
  function start(task) {
    const steps = (task && task.steps) || [];
    const flow = {
      task: task,
      currentIndex: 0,
      doneCount: 0,
      total: steps.length,
      isFinished: steps.length === 0,
    };

    flow.next = function () {
      if (flow.isFinished) return null;
      flow.currentIndex++;
      flow.doneCount++;
      if (flow.currentIndex >= flow.total) {
        flow.isFinished = true;
        return null;
      }
      return flow.task.steps[flow.currentIndex];
    };

    flow.skip = flow.next; // advances without distinguishing done/skip

    return flow;
  }

  return { start };
})();

// ---- StuckFlow tests (added to runTests) ----
(function () {
  const outer = App.runTests;
  App.runTests = function () {
    const ok = outer();
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let pass = 0,
      fail = 0;
    const check = (name, cond) => {
      if (cond) pass++;
      else {
        fail++;
        console.log("FAIL", name);
      }
    };

    const task = { steps: ["a", "b", "c"] };
    const f = App.StuckFlow.start(task);
    check("3-step not finished", f.isFinished === false);
    check("first next returns b", f.next() === "b");
    check("second next returns c", f.next() === "c");
    check("third next finishes", f.next() === null);
    check("isFinished true", f.isFinished === true);
    check("doneCount tracked", f.doneCount === 3);

    const g = App.StuckFlow.start(task);
    check("skip advances", g.skip() === "b" && g.skip() === "c");
    check("skip finishes", g.skip() === null);

    const e = App.StuckFlow.start({ steps: [] });
    check("empty task finishes immediately", e.isFinished === true);

    console.log(`StuckFlow: ${pass} passed, ${fail} failed`);
    return ok && fail === 0;
  };
})();

// ---- Timer: isolated, no DOM ----
App.Timer = (function () {
  let interval = null;

  function start(minutes, onTick, onFinish) {
    stop();
    let left = Math.round(minutes * 60);
    if (onTick) onTick(left);
    interval = setInterval(() => {
      left--;
      if (onTick) onTick(left);
      if (left <= 0) {
        stop();
        if (onFinish) onFinish();
      }
    }, 1000);
  }

  function stop() {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
  }

  return { start, stop };
})();

// ---- Stuck screen (the core) ----
App.Views.stuck = function (app, params) {
  const store = App.Store.load();
  const task = store.tasks.find((t) => t.id === params.id);
  if (!task) {
    app.append(
      App.el("p", { className: "muted", textContent: "Task not found." }),
      App.btn("Back", "link", () => App.Router.go("home"))
    );
    return;
  }

  const flow = App.StuckFlow.start(task);
  const settings = store.settings;

  const stepText = App.el("p", { className: "step-text" });
  const dots = App.el("div", { className: "dots" });
  const timerText = App.el("p", { className: "timer muted" });

  // Dot trail: one dot per step, filled = doneCount.
  function renderDots() {
    dots.textContent = "";
    for (let i = 0; i < flow.total; i++) {
      dots.append(
        App.el("span", {
          className: "dot" + (i < flow.doneCount ? " filled" : ""),
        })
      );
    }
  }

  function renderStep() {
    const step = flow.isFinished ? null : task.steps[flow.currentIndex];
    if (flow.isFinished) {
      finish();
      return;
    }
    stepText.textContent = step;
    renderDots();
  }

  function finish() {
    App.Timer.stop();
    if (settings.celebrations) {
      app.textContent = "";
      const done = App.el("div", { className: "stack done-screen" }, [
        App.el("p", { className: "celebration", textContent: "🎉" }),
        App.el("h1", { textContent: "You finished it." }),
        App.el("p", {
          className: "muted",
          textContent: task.name + " — done. That's real.",
        }),
        App.btn("Back home", "primary", () => App.Router.go("home")),
      ]);
      app.append(done);
    } else {
      App.Router.go("home");
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  const doneBtn = App.btn("Done", "primary big", () => flow.next());
  const skipBtn = App.btn("Skip", "", () => flow.skip());

  let timerOn = false;
  const timerBtn = App.btn("Timer", "", () => {
    if (timerOn) {
      App.Timer.stop();
      timerOn = false;
      timerText.textContent = "";
      timerBtn.textContent = "Timer";
    } else {
      timerOn = true;
      timerBtn.textContent = "Stop timer";
      App.Timer.start(
        settings.defaultTimerMinutes,
        (left) => {
          timerText.textContent = formatTime(left);
        },
        () => {
          timerOn = false;
          timerBtn.textContent = "Timer";
          timerText.textContent = "Time's up.";
        }
      );
    }
  });

  doneBtn.addEventListener("click", renderStep);
  skipBtn.addEventListener("click", renderStep);

  const controls = App.el(
    "div",
    { className: "controls" },
    [doneBtn, skipBtn, timerBtn]
  );

  const main = App.el("div", { className: "stack stuck-screen" }, [
    stepText,
    dots,
    timerText,
    controls,
    App.btn("Back", "link", () => {
      App.Timer.stop();
      App.Router.go("home");
    }),
  ]);

  app.append(main);
  renderStep();
};

App.Router.register("stuck", App.Views.stuck);

// ---- Boot ----
if (typeof document !== "undefined") {
  if (typeof location !== "undefined" && location.search.includes("test")) {
    App.runTests();
  } else {
    const stored = App.Store.load();
    if (stored.settings.theme && stored.settings.theme !== "auto") {
      document.documentElement.dataset.theme = stored.settings.theme;
    }
    App.Router.go("home");
  }
}

// ---- Import view ----
App.Views["import"] = function (app) {
  const main = App.el("div", { className: "stack" });
  main.append(App.el("h1", { textContent: "Import" }));

  // --- Mode 1: paste task text ---
  const pasteArea = App.el("textarea", {
    placeholder:
      "Task: Clean kitchen\n- Put one fork in the sink\n- Wipe one counter",
  });
  const preview = App.el("p", { className: "muted" });

  const saveImport = App.btn("Save task", "primary", () => {
    const parsed = App.Parser.parse(pasteArea.value);
    if (!parsed.taskName || parsed.steps.length === 0) return;
    const store = App.Store.load();
    store.tasks.push(App.newTask(parsed.taskName, parsed.steps));
    App.Store.save(store);
    App.Router.go("home");
  });

  pasteArea.addEventListener("input", () => {
    const parsed = App.Parser.parse(pasteArea.value);
    if (!pasteArea.value.trim()) {
      preview.textContent = "Nothing to import yet.";
      saveImport.disabled = true;
    } else if (!parsed.taskName || parsed.steps.length === 0) {
      preview.textContent =
        "Couldn't read a task name + steps from that. Check the format: first line is the task, then one step per line.";
      saveImport.disabled = true;
    } else {
      preview.textContent =
        parsed.taskName + " — " + parsed.steps.length + " step(s): " +
        parsed.steps.join(" · ");
      saveImport.disabled = false;
    }
  });
  saveImport.disabled = true;

  main.append(
    App.el("h2", { textContent: "Paste a task" }),
    pasteArea,
    preview,
    saveImport
  );

  // --- Mode 2: restore a backup ---
  const fileInput = App.el("input", { type: "file", accept: ".json" });
  const backupArea = App.el("textarea", {
    placeholder: "…or paste backup JSON here",
  });
  const backupStatus = App.el("p", { className: "muted" });

  function tryRestore(text) {
    const parsed = App.Parser.parseBackup(text);
    if (!parsed) {
      backupStatus.textContent =
        "That doesn't look like an ADHDBuddy backup (or it's from a newer version). Nothing changed.";
      return;
    }
    if (
      !confirm(
        "Replace ALL current data with this backup? This cannot be undone."
      )
    )
      return;
    App.Store.save(parsed);
    backupStatus.textContent = "Backup restored.";
    App.Router.go("home");
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => tryRestore(String(reader.result));
    reader.readAsText(file);
  });

  backupArea.addEventListener("change", () => tryRestore(backupArea.value));

  main.append(
    App.el("h2", { textContent: "Restore a backup" }),
    fileInput,
    backupArea,
    backupStatus,
    App.btn("Back", "link", () => App.Router.go("home"))
  );

  app.append(main);
};

App.Router.register("import", App.Views["import"]);

// ---- Settings view ----
App.Views.settings = function (app) {
  const store = App.Store.load();
  const main = App.el("div", { className: "stack" });
  main.append(App.el("h1", { textContent: "Settings" }));

  function persist() {
    App.Store.save(store);
  }

  // Celebrations toggle
  const celebCheck = App.el("input", {
    type: "checkbox",
    checked: store.settings.celebrations,
  });
  celebCheck.addEventListener("change", () => {
    store.settings.celebrations = celebCheck.checked;
    persist();
  });
  main.append(
    App.el(
      "label",
      { className: "setting-row" },
      [celebCheck, App.el("span", { textContent: "Celebrations" })]
    )
  );

  // Default timer minutes
  const timerSelect = App.el("select");
  for (const m of [2, 5, 10, 15, 25]) {
    const opt = App.el("option", {
      value: String(m),
      textContent: m + " min",
    });
    if (m === store.settings.defaultTimerMinutes) opt.selected = true;
    timerSelect.append(opt);
  }
  timerSelect.addEventListener("change", () => {
    store.settings.defaultTimerMinutes = Number(timerSelect.value);
    persist();
  });
  main.append(
    App.el(
      "label",
      { className: "setting-row" },
      [App.el("span", { textContent: "Timer length" }), timerSelect]
    )
  );

  // Theme
  const themeSelect = App.el("select");
  for (const t of ["auto", "light", "dark"]) {
    const opt = App.el("option", { value: t, textContent: t });
    if (t === (store.settings.theme || "auto")) opt.selected = true;
    themeSelect.append(opt);
  }
  themeSelect.addEventListener("change", () => {
    store.settings.theme = themeSelect.value;
    persist();
    if (themeSelect.value === "auto") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = themeSelect.value;
    }
  });
  main.append(
    App.el(
      "label",
      { className: "setting-row" },
      [App.el("span", { textContent: "Theme" }), themeSelect]
    )
  );

  // Export
  const exportBtn = App.btn("Export backup", "primary", () => {
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([App.Parser.serialize(App.Store.load())], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = App.el("a", { href: url, download: "adhdbuddy-backup-" + date + ".json" });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
  main.append(exportBtn);

  main.append(
    App.btn("Import / restore", "link", () => App.Router.go("import"))
  );

  // Clear all (type-to-confirm)
  const confirmInput = App.el("input", {
    type: "text",
    placeholder: "Type DELETE to confirm",
  });
  const clearBtn = App.btn("Clear all data", "", () => {
    App.Store.clear();
    App.Router.go("home");
  });
  clearBtn.disabled = true;
  clearBtn.style.color = "var(--danger)";
  confirmInput.addEventListener("input", () => {
    clearBtn.disabled = confirmInput.value.trim() !== "DELETE";
  });
  main.append(
    App.el("h2", { textContent: "Danger zone" }),
    confirmInput,
    clearBtn
  );

  main.append(App.btn("Back", "link", () => App.Router.go("home")));
  app.append(main);
};

App.Router.register("settings", App.Views.settings);
