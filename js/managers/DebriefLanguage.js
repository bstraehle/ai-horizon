import { CONFIG } from "../constants.js";
import { LocalStorageAdapter } from "../adapters/LocalStorageAdapter.js";

/**
 * DebriefLanguage – which language the mission debrief speaks.
 *
 * The player picks it on the start and leaderboard screens (ui/DebriefLanguagePicker.js): Auto
 * (the default) or one of {@link DEBRIEF_LANGUAGES}, remembered on this device under
 * `CONFIG.DEBRIEF_LANGUAGE.STORAGE_KEY`. {@link debriefLocale} turns the choice into the BCP 47
 * tag the run summary carries as `device.locale`, which the debrief labels, the game-over
 * headline and the analysis Lambda (text and voice) all read.
 *
 * - Auto: the first of the browser's preferred languages (`navigator.languages`, which in the
 *   Play app is Chrome's language list) that the debrief supports, else English.
 * - A picked language keeps the device's regional variant when the browser lists one, even after
 *   the bare code (Español with ["es", "es-MX"] gives "es-MX", so the voice keeps its accent),
 *   else the first listed tag of that language, else the bare code ("es").
 */

/** @typedef {"auto"|"en"|"es"|"de"|"fr"|"it"|"nl"|"pl"|"pt"|"ko"} DebriefLanguageChoice */

/**
 * The debrief's languages (those of DEBRIEF_LABELS in adapters/AIAnalysisAdapter.js), each named
 * in its own language for the picker. English first, as the fallback.
 * @type {ReadonlyArray<{ code: Exclude<DebriefLanguageChoice, "auto">, name: string }>}
 */
export const DEBRIEF_LANGUAGES = Object.freeze([
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "it", name: "Italiano" },
  { code: "nl", name: "Nederlands" },
  { code: "pl", name: "Polski" },
  { code: "pt", name: "Português" },
  { code: "ko", name: "한국어" },
]);

/** @type {Set<string>} */
const CODES = new Set(DEBRIEF_LANGUAGES.map((l) => l.code));

/**
 * ISO 639-1 language of a BCP 47 tag ("es-MX" → "es", "pt_BR" → "pt"); "" when not a string.
 * @param {unknown} tag
 * @returns {string}
 */
export const languageOf = (tag) =>
  typeof tag === "string" ? tag.trim().split(/[-_]/)[0].toLowerCase() : "";

/**
 * Whether `choice` is a valid stored choice: "auto" or a supported language code.
 * @param {unknown} choice
 * @returns {choice is DebriefLanguageChoice}
 */
export const isDebriefLanguageChoice = (choice) =>
  choice === "auto" || (typeof choice === "string" && CODES.has(choice));

/**
 * The picker's name for a language code ("es" → "Español"); English for unknown codes.
 * @param {string} code
 * @returns {string}
 */
export function debriefLanguageName(code) {
  const hit = DEBRIEF_LANGUAGES.find((l) => l.code === code);
  return hit ? hit.name : DEBRIEF_LANGUAGES[0].name;
}

/**
 * The browser's preferred languages in order (`navigator.languages`, else `navigator.language`).
 * @param {{ languages?: readonly string[], language?: string }|null|undefined} nav
 * @returns {string[]}
 */
export function preferredLanguages(nav) {
  if (!nav) return [];
  const list = Array.isArray(nav.languages) ? nav.languages : [];
  const tags = list.length ? list : nav.language ? [nav.language] : [];
  return tags.filter((t) => typeof t === "string" && t.trim() !== "").map((t) => t.trim());
}

/**
 * BCP 47 tag for the debrief: see the module header for how Auto and a picked language resolve.
 * @param {unknown} choice Stored choice; anything invalid counts as Auto.
 * @param {{ languages?: readonly string[], language?: string }|null|undefined} nav
 * @returns {string} e.g. "es-MX", "de", "en"
 */
export function resolveDebriefLocale(choice, nav) {
  const tags = preferredLanguages(nav);
  if (isDebriefLanguageChoice(choice) && choice !== "auto") {
    const same = tags.filter((t) => languageOf(t) === choice);
    return same.find((t) => /[-_]/.test(t)) || same[0] || choice;
  }
  return tags.find((t) => CODES.has(languageOf(t))) || "en";
}

/**
 * The stored choice; "auto" when none (or an invalid value) is stored.
 * @param {LocalStorageAdapter} [storage]
 * @returns {DebriefLanguageChoice}
 */
export function storedDebriefLanguage(storage = new LocalStorageAdapter()) {
  const value = storage.getJSON(CONFIG.DEBRIEF_LANGUAGE.STORAGE_KEY, "auto");
  return isDebriefLanguageChoice(value) ? value : "auto";
}

/**
 * Remember the choice on this device; invalid values are ignored.
 * @param {DebriefLanguageChoice} choice
 * @param {LocalStorageAdapter} [storage]
 * @returns {boolean} Whether it was stored.
 */
export function saveDebriefLanguage(choice, storage = new LocalStorageAdapter()) {
  if (!isDebriefLanguageChoice(choice)) return false;
  return storage.setJSON(CONFIG.DEBRIEF_LANGUAGE.STORAGE_KEY, choice);
}

/**
 * The debrief's BCP 47 tag on this device: the stored choice resolved against the browser's
 * languages. Used for the run summary's `device.locale`.
 * @param {{ storage?: LocalStorageAdapter, navigator?: { languages?: readonly string[], language?: string }|null }} [opts]
 * @returns {string}
 */
export function debriefLocale(opts = {}) {
  const nav =
    opts.navigator !== undefined
      ? opts.navigator
      : typeof navigator !== "undefined"
        ? navigator
        : null;
  return resolveDebriefLocale(storedDebriefLanguage(opts.storage), nav);
}
