// @ts-check
import { describe, it, expect, beforeEach } from "vitest";
import { JSDOM } from "jsdom";
import { LocalStorageAdapter } from "../js/adapters/LocalStorageAdapter.js";
import { DEBRIEF_LABELS } from "../js/adapters/AIAnalysisAdapter.js";
import { CONFIG } from "../js/constants.js";
import {
  DEBRIEF_LANGUAGES,
  debriefLocale,
  resolveDebriefLocale,
  saveDebriefLanguage,
  storedDebriefLanguage,
} from "../js/managers/DebriefLanguage.js";
import { initDebriefLanguagePickers } from "../js/ui/DebriefLanguagePicker.js";

/** In-memory Web Storage stand-in. */
function memoryStorage() {
  /** @type {Map<string, string>} */
  const map = new Map();
  return new LocalStorageAdapter({
    storage: /** @type {Storage} */ (
      /** @type {unknown} */ ({
        getItem: (/** @type {string} */ k) => (map.has(k) ? map.get(k) : null),
        setItem: (/** @type {string} */ k, /** @type {string} */ v) => map.set(k, String(v)),
        removeItem: (/** @type {string} */ k) => map.delete(k),
      })
    ),
  });
}

/** @param {string[]} languages */
const nav = (...languages) => ({ languages, language: languages[0] });

describe("DebriefLanguage", () => {
  it("offers exactly the languages the debrief has labels for", () => {
    expect(DEBRIEF_LANGUAGES.map((l) => l.code).sort()).toEqual(Object.keys(DEBRIEF_LABELS).sort());
  });

  it("Auto picks the first supported of the browser's languages, else English", () => {
    expect(resolveDebriefLocale("auto", nav("es-MX", "en-US"))).toBe("es-MX");
    expect(resolveDebriefLocale("auto", nav("ja-JP", "de-AT"))).toBe("de-AT");
    expect(resolveDebriefLocale("auto", nav("en"))).toBe("en");
    expect(resolveDebriefLocale("auto", nav("ja-JP", "zh-CN"))).toBe("en");
    expect(resolveDebriefLocale("auto", { language: "fr-CA" })).toBe("fr-CA");
    expect(resolveDebriefLocale("auto", null)).toBe("en");
  });

  it("a picked language keeps the device's regional variant when listed", () => {
    expect(resolveDebriefLocale("es", nav("en-US", "es-MX"))).toBe("es-MX");
    expect(resolveDebriefLocale("es", nav("en-US"))).toBe("es");
    expect(resolveDebriefLocale("es", nav("es", "es-MX"))).toBe("es-MX");
    expect(resolveDebriefLocale("es", nav("es", "en-US"))).toBe("es");
    expect(resolveDebriefLocale("pt", nav("pt_BR"))).toBe("pt_BR");
    expect(resolveDebriefLocale("ko", null)).toBe("ko");
  });

  it("treats invalid choices as Auto", () => {
    expect(resolveDebriefLocale("xx", nav("es-MX"))).toBe("es-MX");
    expect(resolveDebriefLocale(undefined, nav("de-DE"))).toBe("de-DE");
  });

  it("stores the choice per device and defaults to Auto", () => {
    const storage = memoryStorage();
    expect(storedDebriefLanguage(storage)).toBe("auto");
    expect(saveDebriefLanguage("es", storage)).toBe(true);
    expect(storedDebriefLanguage(storage)).toBe("es");
    expect(saveDebriefLanguage(/** @type {any} */ ("xx"), storage)).toBe(false);
    expect(storedDebriefLanguage(storage)).toBe("es");
    storage.setJSON(CONFIG.DEBRIEF_LANGUAGE.STORAGE_KEY, "klingon");
    expect(storedDebriefLanguage(storage)).toBe("auto");
  });

  it("debriefLocale resolves the stored choice against the browser's languages", () => {
    const storage = memoryStorage();
    expect(debriefLocale({ storage, navigator: nav("en-US", "es-MX") })).toBe("en-US");
    saveDebriefLanguage("es", storage);
    expect(debriefLocale({ storage, navigator: nav("en-US", "es-MX") })).toBe("es-MX");
  });
});

describe("initDebriefLanguagePickers", () => {
  /** @type {JSDOM} */
  let dom;
  /** @type {Document} */
  let doc;
  /** @type {LocalStorageAdapter} */
  let storage;

  beforeEach(() => {
    dom = new JSDOM(
      `<!doctype html><body>
        <div id="start"><a id="d1" class="debrief-language" href="#" role="button">Debrief: Auto</a></div>
        <div id="board"><a id="d2" class="debrief-language" href="#" role="button">Debrief: Auto</a></div>
        <p id="outside">outside</p>
      </body>`,
      { url: "http://localhost/" }
    );
    doc = dom.window.document;
    storage = memoryStorage();
  });

  const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id));
  const menuOf = (/** @type {string} */ id) =>
    /** @type {HTMLElement} */ (doc.getElementById(el(id).getAttribute("aria-controls") || ""));
  const option = (/** @type {string} */ id, /** @type {string} */ code) =>
    /** @type {HTMLElement} */ (menuOf(id).querySelector(`[data-lang="${code}"]`));
  /** @param {EventTarget} target @param {Record<string, any>} init */
  const key = (target, init) => {
    const e = new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
  };

  it("labels Auto with the language it resolves to", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("es-MX", "en-US") });
    expect(el("d1").textContent).toBe("Debrief: Auto (Español)");
    expect(el("d2").textContent).toBe("Debrief: Auto (Español)");
  });

  it("falls back to English when no browser language is supported", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("ja-JP") });
    expect(el("d1").textContent).toBe("Debrief: Auto (English)");
  });

  it("opens a row of options after the link with Auto and every language", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    const menu = menuOf("d1");
    expect(menu.hidden).toBe(true);
    expect(el("d1").nextElementSibling).toBe(menu);
    const click = new dom.window.MouseEvent("click", { bubbles: true, cancelable: true });
    el("d1").dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(false);
    expect(el("d1").getAttribute("aria-expanded")).toBe("true");
    const options = Array.from(menu.querySelectorAll("a.language-option"));
    expect(options.map((a) => a.textContent)).toEqual([
      "Auto (English)",
      ...DEBRIEF_LANGUAGES.map((l) => l.name),
    ]);
    expect(option("d1", "es").lang).toBe("es");
    expect(option("d1", "auto").getAttribute("aria-pressed")).toBe("true");
  });

  it("picking a language stores it, relabels every picker and closes the row", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US", "es-MX") });
    el("d1").click();
    option("d1", "de").click();
    expect(storedDebriefLanguage(storage)).toBe("de");
    expect(el("d1").textContent).toBe("Debrief: Deutsch");
    expect(el("d2").textContent).toBe("Debrief: Deutsch");
    expect(option("d2", "de").getAttribute("aria-pressed")).toBe("true");
    expect(option("d2", "auto").getAttribute("aria-pressed")).toBe("false");
    expect(menuOf("d1").hidden).toBe(true);
    expect(el("d1").getAttribute("aria-expanded")).toBe("false");
    expect(doc.activeElement).toBe(el("d1"));

    option("d1", "auto").click();
    expect(storedDebriefLanguage(storage)).toBe("auto");
    expect(el("d2").textContent).toBe("Debrief: Auto (English)");
  });

  it("shows a stored choice on start", () => {
    saveDebriefLanguage("ko", storage);
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    expect(el("d1").textContent).toBe("Debrief: 한국어");
  });

  it("Space activates links without reaching the game; Escape and outside clicks close", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    let reached = 0;
    dom.window.addEventListener("keydown", () => reached++);
    const space = key(el("d1"), { key: " ", code: "Space" });
    expect(space.defaultPrevented).toBe(true);
    expect(reached).toBe(0);
    expect(menuOf("d1").hidden).toBe(false);

    key(option("d1", "fr"), { key: "Escape" });
    expect(menuOf("d1").hidden).toBe(true);
    expect(doc.activeElement).toBe(el("d1"));
    expect(storedDebriefLanguage(storage)).toBe("auto");

    el("d2").click();
    expect(menuOf("d2").hidden).toBe(false);
    el("outside").click();
    expect(menuOf("d2").hidden).toBe(true);
  });

  it("closes on outside presses a focus lock swallows on document", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    el("d2").click();
    doc.addEventListener("click", (e) => e.stopImmediatePropagation(), true);
    el("outside").click();
    expect(menuOf("d2").hidden).toBe(true);
  });

  it("only one row is open at a time", () => {
    initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    el("d1").click();
    el("d2").click();
    expect(menuOf("d1").hidden).toBe(true);
    expect(menuOf("d2").hidden).toBe(false);
    el("d2").click();
    expect(menuOf("d2").hidden).toBe(true);
  });

  it("teardown removes the option rows and listeners", () => {
    const teardown = initDebriefLanguagePickers(doc, { storage, navigator: nav("en-US") });
    teardown();
    expect(doc.querySelectorAll(".language-menu").length).toBe(0);
    el("d1").click();
    expect(el("d1").getAttribute("aria-expanded")).toBe(null);
  });
});
