import test from "node:test";
import assert from "node:assert/strict";
import { DARK_CLASS, STORAGE_KEY, mountThemeToggle } from "../src/core.mjs";

class FakeClassList {
  constructor() {
    this.set = new Set();
    this.onMutate = null;
  }
  add(...tokens) {
    let changed = false;
    for (const t of tokens) {
      if (t && !this.set.has(t)) {
        this.set.add(t);
        changed = true;
      }
    }
    if (changed && this.onMutate) this.onMutate();
  }
  remove(...tokens) {
    let changed = false;
    for (const t of tokens) {
      if (this.set.delete(t)) changed = true;
    }
    if (changed && this.onMutate) this.onMutate();
  }
  toggle(token, force) {
    if (force === undefined) {
      if (this.set.has(token)) {
        this.remove(token);
        return false;
      }
      this.add(token);
      return true;
    }
    if (force) {
      this.add(token);
      return true;
    }
    this.remove(token);
    return false;
  }
  contains(token) {
    return this.set.has(token);
  }
  toString() {
    return [...this.set].join(" ");
  }
}

class FakeElement {
  constructor(tagName, ownerDocument, ns = null) {
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = ns;
    this.ownerDocument = ownerDocument;
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.textContent = "";
    this.listeners = new Map();
    this.classList = new FakeClassList();
    this.classList.onMutate = () => ownerDocument._notifyObservers(this, "attributes", "class");
  }
  get id() {
    return this.attributes.get("id") || "";
  }
  set id(val) {
    this.setAttribute("id", val);
  }
  get className() {
    return this.classList.toString();
  }
  set className(val) {
    this.classList.set = new Set(String(val).split(/\s+/).filter(Boolean));
    this.ownerDocument._notifyObservers(this, "attributes", "class");
  }
  get nextElementSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.children.indexOf(this);
    return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
  }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument.documentElement) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  setAttribute(name, value) {
    if (name === "class") {
      this.className = value;
      return;
    }
    this.attributes.set(name, String(value));
    this.ownerDocument._notifyObservers(this, "attributes", name);
  }
  getAttribute(name) {
    if (name === "class") return this.className;
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  hasAttribute(name) {
    return this.attributes.has(name);
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    this.ownerDocument._notifyObservers(this, "childList", null);
    return child;
  }
  insertBefore(child, refNode) {
    if (!refNode) return this.appendChild(child);
    const idx = this.children.indexOf(refNode);
    if (idx === -1) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.splice(idx, 0, child);
    this.ownerDocument._notifyObservers(this, "childList", null);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parentNode = null;
      this.ownerDocument._notifyObservers(this, "childList", null);
    }
    return child;
  }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  click() {
    for (const fn of this.listeners.get("click") || []) {
      fn({ currentTarget: this, target: this, preventDefault() {} });
    }
  }
  matches(selector) {
    return matchSimple(this, selector);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (matchSelector(child, selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
}

function matchSimple(el, part) {
  let rem = part.trim();
  if (!rem) return false;
  const tagMatch = rem.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rem = rem.slice(tagMatch[0].length);
  }
  const attrRegex = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
  for (const m of rem.matchAll(attrRegex)) {
    const [, attr, expected] = m;
    if (expected === undefined) {
      if (!el.hasAttribute(attr)) return false;
    } else if (el.getAttribute(attr) !== expected) {
      return false;
    }
  }
  rem = rem.replace(attrRegex, "");
  for (const m of rem.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    if (el.id !== m[1]) return false;
  }
  for (const m of rem.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!el.classList.contains(m[1])) return false;
  }
  return true;
}

function matchSelector(el, selector) {
  const parts = selector.trim().split(/\s+/);
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentNode;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && !matchSimple(cur, parts[i])) cur = cur.parentNode;
    if (!cur) return false;
    cur = cur.parentNode;
  }
  return true;
}

function createFakeEnv({
  readyState = "complete",
  hasBody = true,
  colorSchemeMeta = "light dark",
  lang = "tr",
  initialStorage = {},
  systemDark = false,
  pageId = null,
} = {}) {
  const observers = [];
  const docListeners = new Map();
  const doc = {
    readyState,
    _observers: observers,
    _notifyObservers(target, type, attributeName) {
      for (const obs of observers) {
        if (!obs.active) continue;
        if (type === "attributes" && obs.opts.attributes && obs.target === target) {
          if (!obs.opts.attributeFilter || obs.opts.attributeFilter.includes(attributeName)) {
            obs.cb([{ type, target, attributeName }]);
          }
        }
        if (type === "childList" && obs.opts.childList) {
          let cur = target;
          while (cur) {
            if (cur === obs.target) {
              obs.cb([{ type, target }]);
              break;
            }
            cur = obs.opts.subtree ? cur.parentNode : null;
          }
        }
      }
    },
    createElement(tag) {
      return new FakeElement(tag, doc);
    },
    createElementNS(ns, tag) {
      return new FakeElement(tag, doc, ns);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDOMContentLoaded() {
      doc.readyState = "interactive";
      if (!doc.body) {
        doc.body = doc.createElement("body");
        if (pageId) doc.body.setAttribute("data-page-id", pageId);
        doc.documentElement.appendChild(doc.body);
      }
      for (const fn of [...(docListeners.get("DOMContentLoaded") || [])]) fn({});
    },
  };

  doc.documentElement = new FakeElement("html", doc);
  doc.documentElement.setAttribute("lang", lang);
  doc.head = doc.createElement("head");
  doc.documentElement.appendChild(doc.head);

  if (colorSchemeMeta !== null) {
    const meta = doc.createElement("meta");
    meta.setAttribute("name", "color-scheme");
    meta.setAttribute("content", colorSchemeMeta);
    doc.head.appendChild(meta);
  }

  doc.body = null;
  if (hasBody) {
    doc.body = doc.createElement("body");
    if (pageId) doc.body.setAttribute("data-page-id", pageId);
    doc.documentElement.appendChild(doc.body);
  }

  const store = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
  };

  const mqListeners = new Set();
  const mediaQuery = {
    matches: systemDark,
    addEventListener(type, fn) {
      if (type === "change") mqListeners.add(fn);
    },
    removeEventListener(type, fn) {
      if (type === "change") mqListeners.delete(fn);
    },
    setMatches(next) {
      this.matches = next;
      for (const fn of [...mqListeners]) fn({ matches: next });
    },
  };

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.active = false;
      this.target = null;
      this.opts = {};
      observers.push(this);
    }
    observe(target, opts) {
      this.target = target;
      this.opts = opts;
      this.active = true;
    }
    disconnect() {
      this.active = false;
    }
  }

  return {
    document: doc,
    localStorage,
    matchMedia: () => mediaQuery,
    MutationObserver: FakeMutationObserver,
    mediaQuery,
    store,
  };
}

test("applies dark class immediately during head load and mounts button on DOMContentLoaded", () => {
  const env = createFakeEnv({
    readyState: "loading",
    hasBody: false,
    initialStorage: { [STORAGE_KEY]: "dark" },
    systemDark: false,
  });

  const handle = mountThemeToggle(env);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), true);
  assert.equal(env.document.querySelector("[data-kc-theme-toggle]"), null);

  env.document.dispatchDOMContentLoaded();
  const btn = env.document.querySelector("[data-kc-theme-toggle]");
  assert.ok(btn);
  assert.equal(btn.classList.contains("kc-theme-toggle--floating"), true);
  handle.destroy();
});

test("mounts floating button on login page even when a locale container is present", () => {
  const env = createFakeEnv({ systemDark: false });
  const header = env.document.createElement("div");
  header.className = "pf-v5-c-login__main-header-utilities";
  env.document.body.appendChild(header);

  const handle = mountThemeToggle(env);
  const btn = env.document.querySelector("[data-kc-theme-toggle]");
  assert.ok(btn);
  assert.equal(btn.parentNode, env.document.body);
  assert.equal(btn.classList.contains("kc-theme-toggle--floating"), true);
  handle.destroy();
});

test("repositions masthead toggle before .pf-m-align-right when it mounts asynchronously after toolbar", () => {
  const env = createFakeEnv({ pageId: "account", systemDark: false });
  const handle = mountThemeToggle(env);

  const masthead = env.document.createElement("header");
  masthead.className = "pf-v5-c-masthead";
  const section = env.document.createElement("div");
  section.className = "pf-v5-c-toolbar__content-section";
  const leftGroup = env.document.createElement("div");
  leftGroup.className = "pf-v5-c-toolbar__group";
  section.appendChild(leftGroup);
  masthead.appendChild(section);
  env.document.body.appendChild(masthead);

  const btn = env.document.querySelector("[data-kc-theme-toggle]");
  assert.ok(btn);
  assert.equal(section.children[section.children.length - 1], btn);

  const userMenu = env.document.createElement("div");
  userMenu.className = "pf-v5-c-toolbar__item pf-m-align-right";
  section.appendChild(userMenu);

  assert.equal(btn.nextElementSibling, userMenu);
  assert.equal(env.document.querySelectorAll("[data-kc-theme-toggle]").length, 1);
  handle.destroy();
});

test("survives throwing env.localStorage getter and cycles modes in memory", () => {
  const env = createFakeEnv({ systemDark: false });
  Object.defineProperty(env, "localStorage", {
    get() {
      throw new DOMException("blocked", "SecurityError");
    },
  });

  const handle = mountThemeToggle(env);
  const btn = env.document.querySelector("[data-kc-theme-toggle]");
  assert.ok(btn);
  assert.equal(handle.getMode(), "system");

  btn.click();
  assert.equal(handle.getMode(), "light");
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), false);

  btn.click();
  assert.equal(handle.getMode(), "dark");
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), true);

  btn.click();
  assert.equal(handle.getMode(), "system");
  handle.destroy();
});

test("mounts once into Account/Admin masthead when React renders asynchronously and survives rerender", () => {
  const env = createFakeEnv({ pageId: "account", systemDark: false });
  const handle = mountThemeToggle(env);
  assert.equal(env.document.querySelector("[data-kc-theme-toggle]"), null);

  const mountMasthead = () => {
    const masthead = env.document.createElement("header");
    masthead.className = "pf-v5-c-masthead";
    const section = env.document.createElement("div");
    section.className = "pf-v5-c-toolbar__content-section";
    const leftGroup = env.document.createElement("div");
    leftGroup.className = "pf-v5-c-toolbar__group";
    const userMenu = env.document.createElement("div");
    userMenu.className = "pf-v5-c-toolbar__item pf-m-align-right";
    section.appendChild(leftGroup);
    section.appendChild(userMenu);
    masthead.appendChild(section);
    env.document.body.appendChild(masthead);
    return { masthead, section, leftGroup, userMenu };
  };

  const first = mountMasthead();
  const toggles1 = env.document.querySelectorAll("[data-kc-theme-toggle]");
  assert.equal(toggles1.length, 1);
  assert.equal(toggles1[0].classList.contains("kc-theme-toggle--masthead"), true);
  assert.equal(first.section.children.indexOf(toggles1[0]), first.section.children.indexOf(first.userMenu) - 1);

  first.masthead.remove();
  mountMasthead();
  const toggles2 = env.document.querySelectorAll("[data-kc-theme-toggle]");
  assert.equal(toggles2.length, 1);
  handle.destroy();
});

test("locks manual light/dark against external pf-v5-theme-dark mutations and follows OS in system mode", () => {
  const env = createFakeEnv({ systemDark: false });
  const handle = mountThemeToggle(env);
  const btn = env.document.querySelector("[data-kc-theme-toggle]");
  assert.ok(btn);

  assert.equal(handle.getMode(), "system");
  env.mediaQuery.setMatches(true);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), true);

  btn.click();
  assert.equal(handle.getMode(), "light");
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), false);

  env.document.documentElement.classList.add(DARK_CLASS);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), false);

  btn.click();
  assert.equal(handle.getMode(), "dark");
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), true);

  env.document.documentElement.classList.remove(DARK_CLASS);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), true);

  btn.click();
  assert.equal(handle.getMode(), "system");
  env.mediaQuery.setMatches(false);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), false);
  handle.destroy();
});

test("does nothing when realm darkMode is disabled in color-scheme meta", () => {
  const env = createFakeEnv({
    colorSchemeMeta: "light",
    initialStorage: { [STORAGE_KEY]: "dark" },
    systemDark: true,
  });

  const handle = mountThemeToggle(env);
  assert.equal(env.document.documentElement.classList.contains(DARK_CLASS), false);
  assert.equal(env.document.querySelector("[data-kc-theme-toggle]"), null);
  handle.destroy();
});
