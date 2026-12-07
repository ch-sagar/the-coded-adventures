/* Creates the Supabase client shared by every script on the page.
   Load order on each page: supabase-js, config.js, backend.js, then the rest.
   If config.js is still the placeholder, window.tcaClient stays null and the
   site falls back to read-only content with accounts switched off.
*/
(() => {
  "use strict";

  const cfg = window.TCA_SUPABASE || {};
  const isPlaceholder = (v) => !v || v.includes("YOUR-PROJECT") || v.includes("YOUR-ANON-KEY");
  const configured = Boolean(window.supabase) && !isPlaceholder(cfg.url) && !isPlaceholder(cfg.anonKey);

  window.tcaConfigured = configured;
  window.tcaClient = configured ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;

  if (!configured) {
    console.warn("The Coded Adventures: backend not configured. Set js/config.js.");
  }
})();
