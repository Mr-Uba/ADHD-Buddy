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