(() => {
  "use strict";

  const html = document.documentElement;
  const base = html.dataset.siteBase || "";
  const lang = html.lang === "fr" ? "fr" : "en";
  const messages = window.ljMessages[lang];
  const routes = new Set(window.ljFrenchRoutes);

  function t(key, values = {}) {
    if (!Object.hasOwn(messages, key)) {
      console.warn(`Missing Latin Josephus message (${lang}): ${key}`);
      return `[${key}]`;
    }
    return messages[key].replace(/\{(\w+)\}/g, (token, name) => (
      Object.hasOwn(values, name) ? String(values[name]) : token
    ));
  }

  function editorial(collection, value) {
    const translations = collection === "search" ? window.ljSearchUiFr : window.ljReaderNotesFr?.[collection];
    return lang === "fr" && translations && Object.hasOwn(translations, value) ? translations[value] : value;
  }

  function url(input, target = lang) {
    const result = new URL(input, window.location.href);
    if (result.origin !== window.location.origin) return result;
    const pathname = result.pathname;
    if (base && !pathname.startsWith(base + "/")) return result;
    const sitePath = pathname.slice(base.length);
    const route = sitePath.startsWith("/fr/") ? sitePath.slice(3) : sitePath;
    if (routes.has(route)) {
      result.pathname = base + (target === "fr" ? "/fr" : "") + route;
    }
    return result;
  }

  // These existing controls are local to the view and have no URL parameter.
  const viewControls = [
    ["english-pane-select", "checked"], ["greek-pane-select", "checked"],
    ["highlight-annotations", "checked"], ["ms-filter-query", "value"],
    ["ms-filter-work", "value"], ["ms-filter-online", "value"]
  ];
  const stateKey = "lj-language-view";

  function rememberControls(target) {
    try {
      const settings = {};
      for (const [id, field] of viewControls) {
        const control = document.getElementById(id);
        if (control && !control.disabled) settings[id] = control[field];
      }
      sessionStorage.setItem(stateKey, JSON.stringify({target, settings}));
    } catch {
      // The link and its URL still work with storage disabled.
    }
  }

  function restoreControls() {
    try {
      const state = JSON.parse(sessionStorage.getItem(stateKey));
      if (state?.target !== window.location.href) return;
      sessionStorage.removeItem(stateKey);
      for (const [id, field] of viewControls) {
        const control = document.getElementById(id);
        if (control && typeof state.settings[id] === typeof control[field]) control[field] = state.settings[id];
      }
    } catch {
      // The selected reading view can be reconstructed from its URL.
    }
  }

  window.ljLocale = Object.freeze({lang, t, editorial, url});

  document.addEventListener("DOMContentLoaded", () => {
    restoreControls();
    const link = document.querySelector("[data-language-switch]");
    if (!link) return;

    const update = () => {
      const target = new URL(link.href);
      // Take only the state from the current view, including any opaque parameters.
      target.search = window.location.search;
      target.hash = window.location.hash;
      link.href = target.href;
    };

    update();
    for (const event of ["pointerenter", "pointerdown", "focus", "contextmenu"]) {
      link.addEventListener(event, update);
    }
    link.addEventListener("click", () => {
      update();
      rememberControls(link.href);
    });
    window.addEventListener("pageshow", update);
    window.addEventListener("popstate", update);
    window.addEventListener("hashchange", update);
    window.navigation?.addEventListener("currententrychange", update);
  }, {once: true});
})();
