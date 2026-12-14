import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY,
  DARK_CLASS,
  MODES,
  isDarkModeSupported,
  readMode,
  writeMode,
  nextMode,
  resolveIsDark,
  getLabels,
} from "../src/core.mjs";

test("exports expected constants", () => {
  assert.equal(STORAGE_KEY, "kc-color-mode");
  assert.equal(DARK_CLASS, "pf-v5-theme-dark");
  assert.deepEqual(MODES, ["system", "light", "dark"]);
});

test("nextMode cycles system -> light -> dark -> system and resets unknown values", () => {
  assert.equal(nextMode("system"), "light");
  assert.equal(nextMode("light"), "dark");
  assert.equal(nextMode("dark"), "system");
  assert.equal(nextMode("unknown"), "system");
  assert.equal(nextMode(null), "system");
});

test("resolveIsDark respects explicit mode and falls back to system preference", () => {
  assert.equal(resolveIsDark("dark", false), true);
  assert.equal(resolveIsDark("dark", true), true);
  assert.equal(resolveIsDark("light", true), false);
  assert.equal(resolveIsDark("light", false), false);
  assert.equal(resolveIsDark("system", true), true);
  assert.equal(resolveIsDark("system", false), false);
});

test("readMode and writeMode handle valid, invalid, and throwing storage", () => {
  const store = new Map();
  const storage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };

  assert.equal(readMode(storage), "system");

  writeMode(storage, "dark");
  assert.equal(store.get(STORAGE_KEY), "dark");
  assert.equal(readMode(storage), "dark");

  writeMode(storage, "light");
  assert.equal(readMode(storage), "light");

  writeMode(storage, "system");
  assert.equal(store.has(STORAGE_KEY), false);
  assert.equal(readMode(storage), "system");

  store.set(STORAGE_KEY, "bogus");
  assert.equal(readMode(storage), "system");

  const blocked = {
    getItem() {
      throw new DOMException("blocked", "SecurityError");
    },
    setItem() {
      throw new DOMException("blocked", "SecurityError");
    },
    removeItem() {
      throw new DOMException("blocked", "SecurityError");
    },
  };
  assert.equal(readMode(blocked), "system");
  assert.doesNotThrow(() => writeMode(blocked, "dark"));
  assert.doesNotThrow(() => writeMode(blocked, "system"));
});

test("isDarkModeSupported inspects color-scheme meta tag", () => {
  const withMeta = (content) => ({
    querySelector(sel) {
      if (sel !== 'meta[name="color-scheme"]') return null;
      return content === null ? null : { getAttribute: (name) => (name === "content" ? content : null) };
    },
  });

  assert.equal(isDarkModeSupported(withMeta("light dark")), true);
  assert.equal(isDarkModeSupported(withMeta("dark light")), true);
  assert.equal(isDarkModeSupported(withMeta("light")), false);
  assert.equal(isDarkModeSupported(withMeta(null)), true);
});

test("getLabels returns Turkish labels for tr locales and English otherwise", () => {
  const tr = getLabels("tr");
  assert.equal(tr.system, "Sistem");
  assert.equal(tr.light, "Açık");
  assert.equal(tr.dark, "Koyu");
  assert.equal(getLabels("tr-TR").dark, "Koyu");

  const en = getLabels("en");
  assert.equal(en.system, "System");
  assert.equal(en.light, "Light");
  assert.equal(en.dark, "Dark");
  assert.equal(getLabels("de-DE").system, "System");
  assert.equal(getLabels("").light, "Light");
});
