export const STORAGE_KEY = "kc-color-mode";
export const DARK_CLASS = "pf-v5-theme-dark";
export const MODES = ["system", "light", "dark"];

const SVG_NS = "http://www.w3.org/2000/svg";

const LABELS = {
  tr: {
    system: "Sistem",
    light: "Açık",
    dark: "Koyu",
    ariaTemplate: "Tema modu: {mode}",
  },
  en: {
    system: "System",
    light: "Light",
    dark: "Dark",
    ariaTemplate: "Theme mode: {mode}",
  },
};

export function isDarkModeSupported(doc) {
  const meta = doc?.querySelector?.('meta[name="color-scheme"]');
  if (!meta) return true;
  const content = meta.getAttribute("content") || "";
  return /\bdark\b/i.test(content);
}

function getStorage(env) {
  try {
    return env?.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readMode(storage) {
  try {
    const val = storage?.getItem?.(STORAGE_KEY);
    return MODES.includes(val) ? val : "system";
  } catch {
    return "system";
  }
}

export function writeMode(storage, mode) {
  try {
    if (!storage) return;
    if (mode === "system") {
      storage.removeItem?.(STORAGE_KEY);
    } else if (MODES.includes(mode)) {
      storage.setItem?.(STORAGE_KEY, mode);
    }
  } catch {
    // Storage access can throw SecurityError in restricted browsing contexts.
  }
}

export function nextMode(mode) {
  const idx = MODES.indexOf(mode);
  if (idx === -1) return "system";
  return MODES[(idx + 1) % MODES.length];
}

export function resolveIsDark(mode, systemPrefersDark) {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return Boolean(systemPrefersDark);
}

export function getLabels(lang) {
  const normalized = String(lang || "").toLowerCase();
  if (normalized === "tr" || normalized.startsWith("tr-")) {
    return LABELS.tr;
  }
  return LABELS.en;
}

function buildIcon(doc, mode) {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "kc-theme-toggle__icon");

  const add = (tag, attrs) => {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  };

  if (mode === "light") {
    add("circle", { cx: "12", cy: "12", r: "4" });
    add("path", { d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" });
  } else if (mode === "dark") {
    add("path", { d: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" });
  } else {
    add("rect", { x: "3", y: "4", width: "18", height: "12", rx: "2" });
    add("path", { d: "M8 20h8M12 16v4" });
  }

  return svg;
}

function updateButton(doc, btn, mode, labels) {
  const modeLabel = labels[mode] || labels.system;
  const aria = labels.ariaTemplate.replace("{mode}", modeLabel);
  btn.setAttribute("aria-label", aria);
  btn.setAttribute("title", aria);
  btn.setAttribute("data-mode", mode);

  while (btn.children.length > 0) {
    btn.removeChild(btn.children[0]);
  }
  btn.appendChild(buildIcon(doc, mode));
  const span = doc.createElement("span");
  span.setAttribute("class", "kc-theme-toggle__label");
  span.textContent = modeLabel;
  btn.appendChild(span);
}

export function mountThemeToggle(env) {
  const doc = env?.document;
  if (!doc || !doc.documentElement || !isDarkModeSupported(doc)) {
    return {
      getMode: () => "system",
      setMode: () => {},
      destroy: () => {},
    };
  }

  const mq =
    typeof env.matchMedia === "function"
      ? env.matchMedia("(prefers-color-scheme: dark)")
      : null;
  const Observer = env.MutationObserver;
  const labels = getLabels(doc.documentElement.getAttribute("lang"));

  let mode = readMode(getStorage(env));
  let applying = false;
  let mounting = false;
  let button = null;
  let classObserver = null;
  let bodyObserver = null;
  let destroyed = false;

  const applyClass = () => {
    applying = true;
    try {
      const dark = resolveIsDark(mode, Boolean(mq?.matches));
      doc.documentElement.classList.toggle(DARK_CLASS, dark);
      doc.documentElement.setAttribute("data-kc-color-mode", mode);
    } finally {
      applying = false;
    }
  };

  const setMode = (next) => {
    if (!MODES.includes(next)) next = "system";
    mode = next;
    writeMode(getStorage(env), mode);
    applyClass();
    if (button) updateButton(doc, button, mode, labels);
  };

  const createButton = () => {
    const btn = doc.createElement("button");
    btn.setAttribute("type", "button");
    btn.setAttribute("data-kc-theme-toggle", "");
    btn.setAttribute("class", "kc-theme-toggle");
    btn.addEventListener("click", () => setMode(nextMode(mode)));
    updateButton(doc, btn, mode, labels);
    return btn;
  };

  const isConsolePage = () => {
    const pageId = doc.body?.getAttribute?.("data-page-id");
    return pageId === "account" || pageId === "admin";
  };

  const removeForeignToggles = () => {
    for (const el of doc.querySelectorAll("[data-kc-theme-toggle]")) {
      if (el !== button) el.remove();
    }
  };

  const findAlignRight = (section) =>
    Array.from(section.children).find(
      (el) => el !== button && el.classList?.contains?.("pf-m-align-right"),
    ) || null;

  const ensureMounted = () => {
    if (destroyed || mounting || !doc.body) return;
    mounting = true;
    try {
      if (isConsolePage()) {
        if (
          button &&
          button.isConnected &&
          button.parentNode?.classList?.contains?.("pf-v5-c-toolbar__content-section")
        ) {
          const alignRight = findAlignRight(button.parentNode);
          if (alignRight ? button.nextElementSibling === alignRight : button.nextElementSibling === null) {
            return;
          }
        }

        const section = doc.querySelector(
          ".pf-v5-c-masthead .pf-v5-c-toolbar__content-section",
        );
        if (!section) return;
        if (!button) button = createButton();
        removeForeignToggles();
        button.classList.remove("kc-theme-toggle--floating");
        button.classList.add("kc-theme-toggle--masthead");
        const alignRight = findAlignRight(section);
        if (alignRight) {
          section.insertBefore(button, alignRight);
        } else {
          section.appendChild(button);
        }
        return;
      }

      if (button && button.isConnected && button.parentNode === doc.body) {
        return;
      }
      if (!button) button = createButton();
      removeForeignToggles();
      button.classList.remove("kc-theme-toggle--masthead");
      button.classList.add("kc-theme-toggle--floating");
      doc.body.appendChild(button);
    } finally {
      mounting = false;
    }
  };

  const startBodyObserver = () => {
    if (!Observer || !doc.body || bodyObserver) return;
    bodyObserver = new Observer(() => ensureMounted());
    bodyObserver.observe(doc.body, { childList: true, subtree: true });
  };

  const onReady = () => {
    ensureMounted();
    if (isConsolePage()) startBodyObserver();
  };

  const onSystemChange = () => {
    if (mode === "system") applyClass();
  };

  applyClass();

  if (Observer) {
    // Keycloak's inline matchMedia listener rewrites pf-v5-theme-dark on OS changes.
    classObserver = new Observer(() => {
      if (applying || mode === "system") return;
      const expected = resolveIsDark(mode, Boolean(mq?.matches));
      if (doc.documentElement.classList.contains(DARK_CLASS) !== expected) {
        applyClass();
      }
    });
    classObserver.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  mq?.addEventListener?.("change", onSystemChange);

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }

  return {
    getMode: () => mode,
    setMode,
    destroy: () => {
      destroyed = true;
      classObserver?.disconnect?.();
      bodyObserver?.disconnect?.();
      mq?.removeEventListener?.("change", onSystemChange);
      doc.removeEventListener?.("DOMContentLoaded", onReady);
      button?.remove?.();
      button = null;
    },
  };
}
