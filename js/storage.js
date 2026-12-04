(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.Storage = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const HISTORY_KEY = 'typora_test_history_v1';
  const SETTINGS_KEY = 'typora_settings_v1';
  const THEME_KEY = 'typora_theme_v1';
  const DESIGN_KEY = 'typora_design_v1';
  const ALLOWED_DURATIONS = [15, 30, 60, 120];
  const ALLOWED_DESIGNS = ['midnight', 'paper', 'ocean', 'forest', 'rose', 'violet'];

  function resolveStorage(customStorage) {
    if (customStorage) return customStorage;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function generateResultId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'test-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  }

  function toNonNegInt(val, fallback = 0) {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return fallback;
    return Math.round(num);
  }

  function normalizeResult(item) {
    if (!item || typeof item !== 'object') return null;

    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    if (!id) return null;

    const parsedDate = item.date ? new Date(item.date) : null;
    const date = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : new Date().toISOString();

    const duration = toNonNegInt(item.duration, 30);
    const correctWords = Array.isArray(item.correctWords)
      ? item.correctWords.filter((w) => typeof w === 'string')
      : [];

    const incorrectWords = Array.isArray(item.incorrectWords)
      ? item.incorrectWords
          .filter((entry) => entry && typeof entry === 'object')
          .map((entry) => ({
            expected: typeof entry.expected === 'string' ? entry.expected : '',
            entered: typeof entry.entered === 'string' ? entry.entered : ''
          }))
      : [];

    const wpmHistory = Array.isArray(item.wpmHistory)
      ? item.wpmHistory
          .filter((pt) => pt && typeof pt === 'object')
          .map((pt) => ({
            second: toNonNegInt(pt.second, 0),
            rawWpm: toNonNegInt(pt.rawWpm, 0),
            actualWpm: toNonNegInt(pt.actualWpm, 0)
          }))
      : [];

    return {
      id,
      date,
      duration,
      rawWpm: toNonNegInt(item.rawWpm, 0),
      actualWpm: toNonNegInt(item.actualWpm, 0),
      accuracy: Math.min(100, toNonNegInt(item.accuracy, 0)),
      correctChars: toNonNegInt(item.correctChars, 0),
      incorrectChars: toNonNegInt(item.incorrectChars, 0),
      correctWordCount: toNonNegInt(item.correctWordCount, correctWords.length),
      incorrectWordCount: toNonNegInt(item.incorrectWordCount, incorrectWords.length),
      correctWords,
      incorrectWords,
      punctuation: Boolean(item.punctuation),
      numbers: Boolean(item.numbers),
      wpmHistory
    };
  }

  function getResults(customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return [];

    try {
      const raw = store.getItem(HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      const valid = [];
      for (let i = 0; i < parsed.length; i++) {
        const normalized = normalizeResult(parsed[i]);
        if (normalized) valid.push(normalized);
      }

      // Ensure newest test first
      valid.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      return valid;
    } catch (_) {
      return [];
    }
  }

  function writeResults(results, customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return false;
    try {
      store.setItem(HISTORY_KEY, JSON.stringify(results));
      return true;
    } catch (_) {
      return false;
    }
  }

  function saveResult(result, customStorage) {
    const normalized = normalizeResult({
      ...result,
      id: result && result.id ? result.id : generateResultId(),
      date: result && result.date ? result.date : new Date().toISOString()
    });
    if (!normalized) return null;

    const existing = getResults(customStorage);
    const filtered = existing.filter((item) => item.id !== normalized.id);
    const updated = [normalized, ...filtered];
    writeResults(updated, customStorage);
    return normalized;
  }

  function deleteResult(id, customStorage) {
    if (!id) return getResults(customStorage);
    const existing = getResults(customStorage);
    const updated = existing.filter((item) => item.id !== id);
    writeResults(updated, customStorage);
    return updated;
  }

  function clearResults(customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return [];
    try {
      store.removeItem(HISTORY_KEY);
    } catch (_) {
      // Ignore storage removal errors
    }
    return [];
  }

  function loadSettings(customStorage) {
    const defaults = { duration: 30, punctuation: false, numbers: false };
    const store = resolveStorage(customStorage);
    if (!store) return defaults;

    try {
      const raw = store.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;

      const duration = ALLOWED_DURATIONS.includes(Number(parsed.duration))
        ? Number(parsed.duration)
        : defaults.duration;

      return {
        duration,
        punctuation: Boolean(parsed.punctuation),
        numbers: Boolean(parsed.numbers)
      };
    } catch (_) {
      return defaults;
    }
  }

  function saveSettings(settings, customStorage) {
    const store = resolveStorage(customStorage);
    if (!store || !settings || typeof settings !== 'object') return false;
    try {
      const duration = ALLOWED_DURATIONS.includes(Number(settings.duration))
        ? Number(settings.duration)
        : 30;
      store.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          duration,
          punctuation: Boolean(settings.punctuation),
          numbers: Boolean(settings.numbers)
        })
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadTheme(customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return 'dark';
    try {
      const theme = store.getItem(THEME_KEY);
      return theme === 'light' ? 'light' : 'dark';
    } catch (_) {
      return 'dark';
    }
  }

  function saveTheme(theme, customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return false;
    try {
      store.setItem(THEME_KEY, theme === 'light' ? 'light' : 'dark');
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadDesign(customStorage) {
    const store = resolveStorage(customStorage);
    if (!store) return 'midnight';
    try {
      const design = store.getItem(DESIGN_KEY);
      return ALLOWED_DESIGNS.includes(design) ? design : 'midnight';
    } catch (_) {
      return 'midnight';
    }
  }

  function saveDesign(design, customStorage) {
    const store = resolveStorage(customStorage);
    if (!store || !ALLOWED_DESIGNS.includes(design)) return false;
    try {
      store.setItem(DESIGN_KEY, design);
      return true;
    } catch (_) {
      return false;
    }
  }

  return {
    HISTORY_KEY,
    SETTINGS_KEY,
    THEME_KEY,
    DESIGN_KEY,
    ALLOWED_DURATIONS,
    generateResultId,
    getResults,
    saveResult,
    deleteResult,
    clearResults,
    loadSettings,
    saveSettings,
    loadTheme,
    saveTheme,
    loadDesign,
    saveDesign
  };
});
