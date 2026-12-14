import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");

test("build script outputs IIFE JS, CSS, and valid drop-in Keycloak theme JAR", () => {
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build.mjs"), "--version", "0.1.0"], {
    cwd: ROOT,
    stdio: "pipe",
  });

  const jsPath = path.join(ROOT, "dist/theme-toggle.js");
  const cssPath = path.join(ROOT, "dist/theme-toggle.css");
  const jarPath = path.join(ROOT, "dist/keycloak-theme-toggle-0.1.0.jar");

  assert.equal(fs.existsSync(jsPath), true);
  assert.equal(fs.existsSync(cssPath), true);
  assert.equal(fs.existsSync(jarPath), true);

  const cssCode = fs.readFileSync(cssPath, "utf8");
  assert.match(cssCode, /:root\[data-kc-color-mode\]\s*\{[^}]*color-scheme:\s*light;/);
  assert.match(cssCode, /:root\[data-kc-color-mode\]\.pf-v5-theme-dark\s*\{[^}]*color-scheme:\s*dark;/);

  const jsCode = fs.readFileSync(jsPath, "utf8");
  assert.doesNotMatch(jsCode, /^\s*(export|import)\s+/m);
  assert.doesNotThrow(() => new vm.Script(jsCode, { filename: "theme-toggle.js" }));

  const jarList = execFileSync("jar", ["tf", jarPath], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);

  for (const required of [
    "META-INF/keycloak-themes.json",
    "theme/theme-toggle/common/resources/js/theme-toggle.js",
    "theme/theme-toggle/common/resources/css/theme-toggle.css",
    "theme/theme-toggle/login/theme.properties",
    "theme/theme-toggle/account/theme.properties",
    "theme/theme-toggle/admin/theme.properties",
  ]) {
    assert.ok(jarList.includes(required), `Missing ${required} in JAR`);
  }
});
