/* ============================================================
 * storage.js — localStorage persistence, month management,
 * JSON export / import. Exposed globally as window.VIPStore.
 * ============================================================
 * Data shape:
 * {
 *   version: 2,
 *   months: {
 *     "2026-08": {
 *       books: [ { id, name, region, budget, paused, notes[], redepRules[], signupLink } ],
 *       vips:  [ { id, name, priority, note,
 *                  assignments: { [bookId]: { amount, done, note } },
 *                  redeps: [ { bookId, amount, done } ],
 *                  signups: { [bookId]: 'none'|'link'|'signed' } } ]
 *     }
 *   }
 * }
 * v1 -> v2 migration adds signupLink + signups automatically.
 * ============================================================ */
(function (global) {
  'use strict';

  var KEY = 'vipTracker.v1';
  var _state = null;

  function uid() {
    return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function currentMonthKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function emptyMonth() {
    return { books: [], vips: [] };
  }

  function defaultState() {
    var s = { version: 2, months: {} };
    s.months[currentMonthKey()] = emptyMonth();
    return s;
  }

  /* Graceful v1 -> v2 migration: adds signup tracking fields. */
  function migrate(state) {
    if (!state.months) state.months = {};
    Object.keys(state.months).forEach(function (k) {
      var m = state.months[k];
      if (!m.books) m.books = [];
      if (!m.vips) m.vips = [];
      m.books.forEach(function (b) {
        if (typeof b.signupLink !== 'string') b.signupLink = '';
      });
      m.vips.forEach(function (v) {
        if (!v.signups || typeof v.signups !== 'object') v.signups = {};
        if (!v.assignments) v.assignments = {};
        if (!v.redeps) v.redeps = [];
      });
    });
    state.version = 2;
    return state;
  }

  function load() {
    if (_state) return _state;
    try {
      var raw = global.localStorage.getItem(KEY);
      _state = raw ? migrate(JSON.parse(raw)) : defaultState();
    } catch (e) {
      console.warn('VIPStore: failed to load, starting fresh.', e);
      _state = defaultState();
    }
    return _state;
  }

  function save() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(load()));
    } catch (e) {
      console.error('VIPStore: failed to save.', e);
    }
  }

  function getMonth(monthKey) {
    var s = load();
    if (!s.months[monthKey]) {
      s.months[monthKey] = emptyMonth();
      save();
    }
    return s.months[monthKey];
  }

  function listMonths() {
    return Object.keys(load().months).sort();
  }

  function replaceMonth(monthKey, data) {
    load().months[monthKey] = data;
    save();
  }

  /* ---------- Export / Import ---------- */

  function exportJSON() {
    return JSON.stringify(load(), null, 2);
  }

  /**
   * Import a backup. mode: "replace" (wipe everything) or "merge"
   * (imported months overwrite same-key months, others kept).
   */
  function importJSON(jsonText, mode) {
    var incoming = JSON.parse(jsonText); // throws on invalid JSON
    if (!incoming || typeof incoming !== 'object' || !incoming.months) {
      throw new Error('Not a valid VIP Tracker backup file (missing "months").');
    }
    var s = load();
    if (mode === 'replace') {
      _state = migrate({ version: 2, months: incoming.months });
    } else {
      Object.keys(incoming.months).forEach(function (k) {
        s.months[k] = incoming.months[k];
      });
      migrate(s);
    }
    save();
    return Object.keys(incoming.months);
  }

  var api = {
    uid: uid,
    load: load,
    save: save,
    getMonth: getMonth,
    listMonths: listMonths,
    replaceMonth: replaceMonth,
    emptyMonth: emptyMonth,
    currentMonthKey: currentMonthKey,
    exportJSON: exportJSON,
    importJSON: importJSON
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.VIPStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
