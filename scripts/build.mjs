#!/usr/bin/env node
// Builds dist/theme-toggle.{js,css} and a drop-in Keycloak 26 theme JAR.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");

function parseVersion(argv) {
  const idx = argv.indexOf("--version");
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1].replace(/^v/, "");
  }
  return "0.1.0";
}

function stripExports(source) {
  return source.replace(/^export\s+(?=(?:const|let|var|function|class)\b)/gm, "");
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function createJar(stagingDir, jarPath) {
  try {
    execFileSync("jar", ["cf", jarPath, "-C", stagingDir, "."], { stdio: "pipe" });
    return;
  } catch (err) {
    if (err?.code !== "ENOENT") throw err;
  }
  execFileSync("zip", ["-rq", jarPath, "."], { cwd: stagingDir, stdio: "pipe" });
}

const version = parseVersion(process.argv.slice(2));
const distDir = path.join(ROOT, "dist");
fs.mkdirSync(distDir, { recursive: true });

const coreSource = fs.readFileSync(path.join(ROOT, "src/core.mjs"), "utf8");
const cssSource = fs.readFileSync(path.join(ROOT, "src/theme-toggle.css"), "utf8");

const banner = `/* keycloak-theme-toggle v${version} | GPL-3.0 | https://github.com/monobilisim/keycloak-theme-toggle */\n`;
const iife = `${banner}(() => {\n"use strict";\n${stripExports(coreSource).trimEnd()}\n\nmountThemeToggle(globalThis);\n})();\n`;

const outJs = path.join(distDir, "theme-toggle.js");
const outCss = path.join(distDir, "theme-toggle.css");
const outJar = path.join(distDir, `keycloak-theme-toggle-${version}.jar`);

fs.writeFileSync(outJs, iife, "utf8");
fs.writeFileSync(outCss, `${banner}${cssSource}`, "utf8");

const staging = fs.mkdtempSync(path.join(os.tmpdir(), "kc-theme-toggle-"));
try {
  copyDir(path.join(ROOT, "theme"), staging);
  const commonRes = path.join(staging, "theme/theme-toggle/common/resources");
  fs.mkdirSync(path.join(commonRes, "js"), { recursive: true });
  fs.mkdirSync(path.join(commonRes, "css"), { recursive: true });
  fs.copyFileSync(outJs, path.join(commonRes, "js/theme-toggle.js"));
  fs.copyFileSync(outCss, path.join(commonRes, "css/theme-toggle.css"));
  if (fs.existsSync(outJar)) fs.unlinkSync(outJar);
  createJar(staging, outJar);
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
