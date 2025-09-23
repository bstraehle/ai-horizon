// Separate file (no inline script) to satisfy existing CSP (script-src 'self').
// Adds Trusted Types compatibility because CSP includes: require-trusted-types-for 'script'
(() => {
  if (!("serviceWorker" in navigator)) return;

  // Prepare a Trusted Types policy if enforcement is active.
  /** @type {string | any} */
  let swUrl = "sw.js";
  try {
    const tt = /** @type {any} */ (window).trustedTypes;
    if (tt && typeof tt.createPolicy === "function") {
      // Idempotent creation: catch if policy name already exists.
      const policy = tt.createPolicy("aih-sw", {
        createScriptURL: (u) => u, // Pass-through: we only use static self-controlled URL.
      });
      swUrl = policy.createScriptURL("sw.js");
    }
  } catch (_) {
    /* ignore – fall back to plain string */
  }

  window.addEventListener("load", () => {
    try {
      // Some browsers expect a string; cast if necessary.
      navigator.serviceWorker.register(/** @type {any} */ (swUrl)).catch(() => {
        /* ignore registration errors */
      });
    } catch (_) {
      /* ignore */
    }
  });
})();
