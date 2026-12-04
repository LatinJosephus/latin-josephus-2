(function app() {
  "use strict";

  const t = window.ljLocale.t;

  const editions = [
    { siglum: "F", name: "Froben", year: 1524 },
    { siglum: "C", name: "Cardwell", year: 1837 },
    { siglum: "B", name: "Bader", year: 2019 }
  ];
  const types = {
    wording: t("comparison_wording_type"),
    presence: t("comparison_presence_type"),
    order: t("comparison_order_type"),
    spelling: t("comparison_spelling_type"),
    accent: t("comparison_accent_type"),
    division: t("comparison_division_type")
  };
  const byId = id => document.getElementById(id);
  const sections = JSON.parse(byId("collation-data").textContent);
  const variants = new Map();
  for (const section of sections) {
    section.variants.forEach((variant, index) => {
      variant.section = section;
      variant.number = index + 1;
      variant.id = `v${section.n}-${variant.number}`;
      variant.orth = variant.type === "spelling" || variant.type === "accent";
      variants.set(variant.id, variant);
    });
  }

  const comparison = byId("comparison");
  const dialog = byId("variant-dialog");
  const spelling = byId("spelling");
  const viewButtons = [...document.querySelectorAll("[data-view]")];
  const escape = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const visible = variant => spelling.checked || !variant.orth;
  const label = variant => `1.${variant.section.n}.${variant.number}`;
  const plural = number => t(number === 1 ? "comparison_variant" : "comparison_variants_count", {number});

  function readView() {
    const query = new URLSearchParams(location.search);
    spelling.checked = query.get("spelling") !== "0";
    return query.get("view") === "apparatus" ? "apparatus" : "synoptic";
  }

  let view = readView();

  function rememberView() {
    const url = new URL(location.href);
    if (view === "apparatus") url.searchParams.set("view", view);
    else url.searchParams.delete("view");
    if (!spelling.checked) url.searchParams.set("spelling", "0");
    else url.searchParams.delete("spelling");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }
  let selected = null;
  let origin = null;

  function witnessHeading({ siglum, name, year }) {
    return `<header class="witness-head"><span class="siglum" aria-hidden="true">${siglum}</span><h3>${name} <span class="year">${year}</span></h3></header>`;
  }

  function transcription(section, witness, active) {
    const text = section.text[witness];
    const marker = text.match(/^(?:\[\d+\]|<\d+>)/)?.[0] || "";
    let position = marker.length;
    let html = marker
      ? `<span class="niese${witness === 2 ? " bader" : ""}">${escape(marker)}</span>`
      : "";

    for (const variant of active) {
      const [start, end] = variant.spans[witness];
      const reading = text.slice(start, end);
      const gap = start === end;
      const description = t("comparison_variant_reading", {reading: reading || t("comparison_absent_reading"), number: label(variant), edition: editions[witness].name});
      html += escape(text.slice(position, start));
      html += `<span class="mark${variant.orth ? " orth" : ""}${gap ? " gap" : ""}" role="button" tabindex="0" aria-label="${escape(description)}" data-variant="${variant.id}" data-witness="${witness}"${witness === 0 ? ` id="${variant.id}"` : ""}>${escape(reading)}</span>`;
      position = end;
    }
    return html + escape(text.slice(position));
  }

  function readings(variant, withEditions = false) {
    return variant.spans.map(([start, end], witness) => {
      const text = variant.section.text[witness].slice(start, end);
      const edition = editions[witness];
      const heading = withEditions
        ? `<span class="dialog-edition">${edition.name} ${edition.year}</span>`
        : `<span class="sr-only">${edition.name} ${edition.year} </span>`;
      const content = text
        ? `<strong lang="la">${escape(text)}</strong>`
        : `<span class="absent"><span aria-hidden="true">∅&nbsp;</span>${t("comparison_absent")}</span>`;
      return `<div class="reading${variant.orth ? " orth" : ""}">${heading}${content}</div>`;
    }).join("");
  }

  function context(variant) {
    const text = variant.section.text[0];
    const [start, end] = variant.spans[0];
    const before = text.slice(0, start).trim().split(/\s+/).slice(-3).join(" ");
    const after = text.slice(end).trim().split(/\s+/).slice(0, 3).join(" ");
    return [before, "…", after].filter(Boolean).join(" ");
  }

  function apparatus(sectionVariants) {
    return `<div class="witnesses">${editions.map(witnessHeading).join("")}</div>` +
      sectionVariants.map(variant => `
        <div class="variant" id="${variant.id}" data-row="${variant.id}">
          <div class="variant-label">
            <button class="variant-button" data-variant="${variant.id}" type="button" aria-label="${escape(t("comparison_variant_button", {number: label(variant)}))}">${label(variant)}</button>
            <span class="variant-type">${types[variant.type]}</span>
            <span class="context" title="${escape(t("comparison_froben_context"))}" lang="la">${escape(context(variant))}</span>
          </div>
          <div class="readings">${readings(variant)}</div>
        </div>`).join("");
  }

  function render() {
    const count = [...variants.values()].filter(visible).length;
    byId("total").textContent = t("comparison_shown", {count: plural(count)});
    byId("spell-key").hidden = !spelling.checked;
    byId("hint").textContent = view === "synoptic"
      ? t("comparison_hint_text")
      : t("comparison_hint_apparatus");

    for (const button of viewButtons) {
      button.setAttribute("aria-pressed", button.dataset.view === view);
    }

    comparison.className = view;
    comparison.innerHTML = sections.map(section => {
      const active = section.variants.filter(visible);
      byId(`nav-${section.n}`).lastElementChild.textContent = plural(active.length);
      const body = view === "synoptic"
        ? `<div class="witnesses">${editions.map((edition, witness) => `
            <article class="witness">
              ${witnessHeading(edition)}
              <p class="transcription" data-edition="${edition.siglum}" lang="la">${transcription(section, witness, active)}</p>
            </article>`).join("")}</div>`
        : apparatus(active);
      return `<section class="section" id="s${section.n}" aria-labelledby="title-${section.n}">
        <div class="section-head">
          <h2 id="title-${section.n}"><span class="eyebrow">${t("comparison_section")}</span>1.${section.n}</h2>
          <span class="section-count">${plural(active.length)}</span>
        </div>${body}</section>`;
    }).join("");
    updateSelection();
    updateSectionNav();
  }

  function updateSelection() {
    for (const node of comparison.querySelectorAll("[data-variant], [data-row]")) {
      const active = (node.dataset.variant || node.dataset.row) === selected?.id;
      node.classList.toggle("selected", active);
    }
  }

  function updateSectionNav() {
    const target = location.hash.slice(1);
    const section = variants.get(target)?.section.n || target.match(/^s(14[89]|15[0-3])$/)?.[1];
    for (const link of byId("sections").querySelectorAll("a")) {
      if (link.dataset.section === String(section)) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function route(scroll = true) {
    const target = location.hash.slice(1);
    const variant = variants.get(target);
    selected = variant && visible(variant) ? variant : null;
    updateSelection();
    updateSectionNav();
    if (target === "method") byId("method").open = true;
    if (scroll) {
      const node = byId(target) || (variant && byId(`s${variant.section.n}`));
      scrollToTarget(node);
    }
  }

  function scrollToTarget(node) {
    if (node?.classList.contains("mark")) {
      node.scrollIntoView({ block: "center", inline: "nearest" });
    } else {
      node?.scrollIntoView({ block: "start", inline: "nearest" });
    }
  }

  function setVariant(variant) {
    selected = variant;
    history.replaceState(null, "", `#${variant.id}`);
    updateSelection();
    updateSectionNav();
  }

  function openVariant(variant, source) {
    if (!dialog.open) origin = source;
    setVariant(variant);
    const entries = [...variants.values()].filter(visible);
    const index = entries.indexOf(variant);
    byId("dialog-id").textContent = t("comparison_variant_number", {number: label(variant)});
    byId("dialog-title").textContent = types[variant.type];
    byId("dialog-context").textContent = context(variant);
    byId("dialog-readings").innerHTML = readings(variant, true);
    const noteKeys = {
      "Froben has this phrase after “ausus est” and again after “Fabius”.": "comparison_note_froben",
      "The space in Bader’s reading appears in the supplied transcription.": "comparison_note_bader",
      "The full phrase is grouped to show the position of “aedituos” alongside the wording changes.": "comparison_note_temple"
    };
    const noteKey = noteKeys[variant.note];
    byId("dialog-note").textContent = noteKey ? t(noteKey) : variant.note || "";
    byId("dialog-note").hidden = !variant.note;
    byId("locate").textContent = t("comparison_locate");
    for (const [id, adjacent] of [["previous", entries[index - 1]], ["next", entries[index + 1]]]) {
      const button = byId(id);
      button.disabled = !adjacent;
      button.dataset.variant = adjacent?.id || "";
    }
    if (!dialog.open) dialog.showModal();
    else if (document.activeElement?.disabled || document.activeElement === document.body) {
      byId("dialog-title").tabIndex = -1;
      byId("dialog-title").focus();
    }
  }

  byId("sections").innerHTML = sections.map(({ n }) =>
    `<a class="section-link" id="nav-${n}" data-section="${n}" href="#s${n}"><b>1.${n}</b><span></span></a>`
  ).join("");

  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      if (view === button.dataset.view) return;
      view = button.dataset.view;
      rememberView();
      render();
      if (location.hash !== "#method") route();
    });
  }

  spelling.addEventListener("change", () => {
    rememberView();
    if (selected && !visible(selected)) selected = null;
    render();
    byId("status").textContent = `${byId("total").textContent}.`;
  });

  comparison.addEventListener("click", event => {
    const trigger = event.target.closest("[data-variant]");
    if (trigger) openVariant(variants.get(trigger.dataset.variant), trigger);
  });
  comparison.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.classList.contains("mark")) {
      event.preventDefault();
      event.target.click();
    }
  });

  for (const id of ["previous", "next"]) {
    byId(id).addEventListener("click", event => openVariant(variants.get(event.currentTarget.dataset.variant)));
  }

  byId("close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  });
  byId("locate").addEventListener("click", () => {
    const witness = origin?.dataset.witness || "0";
    origin = null;
    dialog.close();
    view = "synoptic";
    rememberView();
    render();
    const mark = comparison.querySelector(`[data-variant="${selected.id}"][data-witness="${witness}"]`);
    scrollToTarget(mark);
    mark.focus({ preventScroll: true });
  });

  byId("print").addEventListener("click", () => window.print());
  byId("sections").addEventListener("click", event => {
    const anchor = event.target.closest("a");
    if (anchor?.hash === location.hash) route();
  });
  window.addEventListener("hashchange", () => route());
  window.addEventListener("popstate", () => {
    view = readView();
    render();
    route(false);
  });

  render();
  if (location.hash) requestAnimationFrame(() => route());
})();
