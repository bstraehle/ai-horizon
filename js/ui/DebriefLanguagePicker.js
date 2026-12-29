import { LocalStorageAdapter } from "../adapters/LocalStorageAdapter.js";
import {
  DEBRIEF_LANGUAGES,
  debriefLanguageName,
  languageOf,
  resolveDebriefLocale,
  saveDebriefLanguage,
  storedDebriefLanguage,
} from "../managers/DebriefLanguage.js";

/**
 * DebriefLanguagePicker – the "Debrief: …" links on the start and leaderboard screens.
 *
 * Each `.debrief-language` link shows the current choice ("Debrief: Auto (English)", or
 * "Debrief: Español" once picked) and toggles a row of options right after it: Auto plus every
 * language of managers/DebriefLanguage.js, each named in its own language (with its `lang`). Picking
 * one stores it on this device, relabels every picker, closes the row and returns focus to the
 * link. Escape or a press outside closes the row too; outside presses are watched on `window` in
 * the capture phase, before the overlays' focus locks (which listen on `document`) swallow them.
 * Opening a row scrolls it into view; on short screens it is a single sideways-scrolling strip
 * (style.css), since the overlays disable vertical touch scrolling.
 *
 * Links (not buttons or a `<select>`) for the same reason as the Sound and Share controls: the
 * overlays' focus locks only let links take focus besides their primary button. Space activates
 * them like buttons and does not reach the game's own key handling.
 *
 * @param {Document} [doc]
 * @param {{ storage?: LocalStorageAdapter, navigator?: { languages?: readonly string[], language?: string }|null }} [opts]
 *   Test seams; default to localStorage and `navigator`.
 * @returns {() => void} Teardown that removes the listeners and the option rows.
 */
export function initDebriefLanguagePickers(doc = document, opts = {}) {
  const storage = opts.storage || new LocalStorageAdapter();
  const win = doc.defaultView;
  const nav = opts.navigator !== undefined ? opts.navigator : win ? win.navigator : null;
  const toggles = /** @type {HTMLElement[]} */ (
    Array.from(doc.querySelectorAll(".debrief-language"))
  );
  const choices = [
    { code: "auto", name: "Auto" },
    ...DEBRIEF_LANGUAGES.map((l) => ({ code: l.code, name: l.name })),
  ];

  /** @type {{ toggle: HTMLElement, menu: HTMLElement, options: HTMLElement[] }[]} */
  const pickers = toggles.map((toggle, i) => {
    const menu = doc.createElement("span");
    menu.className = "language-menu";
    menu.id = `debriefLanguageMenu${i + 1}`;
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", "Debrief language");
    menu.hidden = true;
    const options = choices.map(({ code, name }) => {
      const a = doc.createElement("a");
      a.className = "action-link language-option";
      a.href = "#";
      a.setAttribute("role", "button");
      a.tabIndex = 0;
      a.dataset.lang = code;
      if (code !== "auto") a.lang = code;
      a.textContent = name;
      menu.appendChild(a);
      return a;
    });
    toggle.setAttribute("aria-controls", menu.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.after(menu);
    return { toggle, menu, options };
  });

  const autoName = () => debriefLanguageName(languageOf(resolveDebriefLocale("auto", nav)));
  const render = () => {
    const choice = storedDebriefLanguage(storage);
    const label =
      choice === "auto"
        ? `Debrief: Auto (${autoName()})`
        : `Debrief: ${debriefLanguageName(choice)}`;
    for (const { toggle, options } of pickers) {
      toggle.textContent = label;
      for (const a of options) {
        const code = a.dataset.lang;
        a.setAttribute("aria-pressed", String(code === choice));
        if (code === "auto") a.textContent = `Auto (${autoName()})`;
      }
    }
  };

  /** @param {{ toggle: HTMLElement, menu: HTMLElement }} p @param {boolean} open */
  const setOpen = (p, open) => {
    p.menu.hidden = !open;
    p.toggle.setAttribute("aria-expanded", String(open));
  };
  const closeAll = () => {
    for (const p of pickers) setOpen(p, false);
  };
  /** @param {HTMLElement} el */
  const focus = (el) => {
    try {
      el.focus({ preventScroll: true });
    } catch {
      /* focus optional */
    }
  };

  /** @param {Event} e */
  const onToggle = (e) => {
    e.preventDefault();
    const p = pickers.find((x) => x.toggle === e.currentTarget);
    if (!p) return;
    const open = p.menu.hidden;
    closeAll();
    setOpen(p, open);
    if (open) {
      try {
        p.menu.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch {
        /* scrolling optional */
      }
    }
  };
  /** @param {Event} e */
  const onOption = (e) => {
    e.preventDefault();
    const a = /** @type {HTMLElement} */ (e.currentTarget);
    const p = pickers.find((x) => x.options.includes(a));
    saveDebriefLanguage(/** @type {any} */ (a.dataset.lang), storage);
    render();
    closeAll();
    if (p) focus(p.toggle);
  };
  /** @param {KeyboardEvent} e */
  const onKey = (e) => {
    const el = /** @type {HTMLElement} */ (e.currentTarget);
    if (e.key === "Escape") {
      const p = pickers.find((x) => x.toggle === el || x.options.includes(el));
      if (!p || p.menu.hidden) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(p, false);
      focus(p.toggle);
      return;
    }
    if (e.key !== " " && e.code !== "Space") return;
    e.preventDefault();
    e.stopPropagation();
    el.click();
  };
  /** @param {Event} e */
  const onOutside = (e) => {
    const target = /** @type {Node|null} */ (e.target);
    if (pickers.some((p) => p.toggle.contains(target) || p.menu.contains(target))) return;
    closeAll();
  };

  for (const p of pickers) {
    p.toggle.addEventListener("click", onToggle);
    p.toggle.addEventListener("keydown", onKey);
    for (const a of p.options) {
      a.addEventListener("click", onOption);
      a.addEventListener("keydown", onKey);
    }
  }
  if (win) {
    win.addEventListener("pointerdown", onOutside, true);
    win.addEventListener("click", onOutside, true);
  }
  render();

  return () => {
    for (const p of pickers) {
      p.toggle.removeEventListener("click", onToggle);
      p.toggle.removeEventListener("keydown", onKey);
      p.toggle.removeAttribute("aria-controls");
      p.toggle.removeAttribute("aria-expanded");
      p.menu.remove();
    }
    if (win) {
      win.removeEventListener("pointerdown", onOutside, true);
      win.removeEventListener("click", onOutside, true);
    }
  };
}
