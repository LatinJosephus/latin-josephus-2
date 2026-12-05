(() => {
  const t = (key, values) => window.ljLocale.t(key, values);
  const toggle = document.getElementById("facsimiles-pane-select");
  const panel = document.getElementById("deh-facsimiles");
  if (!toggle || !panel) return;

  const reference = document.getElementById("deh-facsimiles-reference");
  const status = document.getElementById("deh-facsimiles-status");
  const witnesses = document.getElementById("deh-facsimiles-witnesses");
  const catalogueURL = new URL(panel.dataset.catalogueUrl, location.href);
  const manuscriptsURL = new URL(panel.dataset.manuscriptsUrl, location.href);
  const bookLabels = ["Prologue", "I", "II", "III", "IV", "V"];
  const maps = new Map();
  let catalogue;
  let section;
  let rendered = false;
  let version = 0;
  let passageDialog;

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function localized(value) {
    if (value && typeof value === "object") return value[window.ljLocale.lang] || value.en;
    const translations = window.ljDehFacsimileNotesFr || {};
    return window.ljLocale.lang === "fr" && Object.hasOwn(translations, value) ? translations[value] : value;
  }

  function noteNode(text, className) {
    const translation = localized(text);
    const element = node("p", translation, className);
    if (window.ljLocale.lang === "fr" && (translation === text || text?.en && !text.fr)) {
      element.lang = "en";
    }
    return element;
  }

  function link(href, label) {
    const element = node("a", label);
    element.href = href;
    element.target = "_blank";
    element.rel = "noopener";
    return element;
  }

  function citation(selection) {
    return "DEH " + bookLabels[selection.b] + " §" + selection.n;
  }

  async function loadJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Facsimile data request failed");
    return response.json();
  }

  function loadCatalogue() {
    if (!catalogue) {
      catalogue = loadJSON(catalogueURL).then(data => {
        if (data.schemaVersion !== 2 || !Array.isArray(data.witnesses)) {
          throw new Error("Unsupported facsimile catalogue");
        }
        return data.witnesses;
      }).catch(error => {
        catalogue = undefined;
        throw error;
      });
    }
    return catalogue;
  }

  function loadBook(witness, book) {
    const path = witness.sectionMaps[book];
    if (!path) return Promise.resolve(null);
    const url = new URL(path, catalogueURL).href;
    if (!maps.has(url)) {
      maps.set(url, loadJSON(url).then(data => {
        if (data.schemaVersion !== 1 || data.book !== book || !data.sections) {
          throw new Error("Unsupported Pollard manuscript map");
        }
        return data;
      }).catch(error => {
        maps.delete(url);
        throw error;
      }));
    }
    return maps.get(url);
  }

  function setStatus(message = "") {
    status.textContent = message;
    status.hidden = !message;
  }

  function partLocator(witness, part) {
    return (witness.locatorUnit === "fragment" ? "Frg. " : "f. ") + part.folio;
  }

  function opening(witness, part) {
    if (part.digitisation) return part.digitisation.url;
    return part.view ? witness.digitisation.openingURL?.replace("{view}", part.view) : null;
  }

  function passageParts(record) {
    if (record.status === "omitted") return record.context ? [record.context] : [];
    if (record.status === "lacuna") return record.context || [];
    return record.parts || [];
  }

  const cropNotes = {
    bracketed: {
      en: "Passage boundaries are estimated from adjacent text.",
      fr: "Les limites du passage sont estimées d’après le texte voisin.",
    },
    context: {
      en: "The image shows the area around the estimated passage location.",
      fr: "L’image montre le contexte de l’emplacement estimé du passage.",
    },
  };

  function openPassage(witness, selection, record, opener) {
    if (passageDialog) passageDialog.close();
    const dialog = node("dialog", "", "facsimile-passage deh-facsimile-passage");
    passageDialog = dialog;
    dialog.setAttribute("aria-labelledby", "deh-facsimile-passage-heading");
    const heading = node("h2", witness.label + " · " + citation(selection));
    heading.id = "deh-facsimile-passage-heading";
    const close = node("button", t("ui_close"));
    close.type = "button";
    close.autofocus = true;
    close.addEventListener("click", () => dialog.close());
    const header = node("header");
    header.append(heading, close);
    dialog.append(header);
    if (record.note) dialog.append(noteNode(record.note, "deh-facsimile-note"));

    const omitted = record.status === "omitted";
    const lacuna = record.status === "lacuna";
    const sources = new Map();
    for (const part of passageParts(record)) {
      const folio = partLocator(witness, part);
      const item = node("section");
      item.append(node("h3", part.label ? folio + " · " + localized(part.label) : folio));
      if (part.note) item.append(noteNode(part.note, "deh-facsimile-note"));
      const cropNote = cropNotes[part.method];
      if (cropNote) item.append(noteNode(cropNote, "deh-facsimile-note"));
      const url = new URL(part.file, witness.imageDirectory);
      const image = node("img");
      image.alt = omitted ? t("deh_facsimile_alt_omission",{folio}) :
        lacuna ? t("deh_facsimile_alt_lacuna",{folio}) : t("deh_facsimile_alt_passage",{passage:citation(selection),folio});
      image.width = part.width;
      image.height = part.height;
      image.decoding = "async";
      const full = link(url, "");
      full.className = "deh-facsimile-image";
      full.title = t("facsimile_crop_full");
      full.append(image);
      const unavailable = node("p", t("facsimile_crop_unavailable"), "deh-facsimile-note");
      unavailable.hidden = true;
      unavailable.setAttribute("role", "status");
      image.addEventListener("error", () => {
        full.hidden = true;
        unavailable.hidden = false;
      }, {once: true});
      image.src = url.href;
      item.append(full, unavailable);
      const digitisation = part.digitisation || witness.digitisation;
      sources.set(digitisation.url, digitisation.credit);
      const source = opening(witness, part);
      if (source) item.append(link(source, localized(digitisation.openingLabel)));
      dialog.append(item);
    }
    for (const [url, name] of sources) {
      const credit = node("p", t("facsimile_credit"), "facsimile-image-credit");
      credit.append(link(window.ljLocale.url(url), name));
      dialog.append(credit);
    }
    dialog.addEventListener("close", () => {
      if (passageDialog === dialog) passageDialog = null;
      dialog.remove();
      if (opener.isConnected) opener.focus();
    }, {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  function renderWitness(witness, selection, record, loadFailed = false) {
    const entry = node("li");
    const label = node("h3", "", "facsimile-witness-name");
    const manuscript = node("a", witness.label);
    manuscript.href = new URL("#" + witness.id, manuscriptsURL).href;
    label.append(manuscript);
    entry.append(label);
    if (witness.note) entry.append(noteNode(witness.note, "deh-facsimile-note"));
    if (loadFailed) {
      entry.append(node("p", t("facsimile_load_error_witness"), "facsimiles-status"));
    } else if (record?.status === "missing-scan") {
      entry.append(noteNode(record.note, "facsimiles-status"));
    } else if (!record) {
      const end = witness.extent.end;
      const beyond = selection.b > end.book ||
        (selection.b === end.book && selection.n > end.section);
      const message = beyond && localized(witness.extent.trailing) || t("facsimile_no_crop_section");
      entry.append(node("p", message,
        "facsimiles-status"));
    } else {
      const caption = {
        omitted: t("facsimile_omitted"),
        partial: t("facsimile_partial"),
        lacuna: t("facsimile_lacuna"),
      }[record.status];
      if (caption) entry.append(node("p", caption, "facsimile-shelfmark"));
      const parts = passageParts(record);
      if (!parts.length) {
        if (record.note) entry.append(noteNode(record.note, "facsimiles-status"));
        return entry;
      }
      const actionKey = {
        omitted: "facsimile_view_omission",
        lacuna: "facsimile_view_lacuna",
      }[record.status];
      const action = actionKey ? t(actionKey) : parts.every(part => part.method === "context")
        ? t("facsimile_show_folio_context") : t("facsimile_view_crop");
      const button = node("button", action, "facsimile-show-passage");
      button.type = "button";
      button.setAttribute("aria-haspopup", "dialog");
      button.addEventListener("click", () => openPassage(witness, selection, record, button));
      entry.append(button);
      const folios = node("ul", "", "facsimile-folios");
      const seen = new Set();
      for (const part of parts) {
        const label = partLocator(witness, part) + (part.label ? " · " + localized(part.label) : "");
        if (seen.has(label)) continue;
        seen.add(label);
        const item = node("li");
        const source = opening(witness, part);
        item.append(source ? link(source, label) : node("span", label));
        folios.append(item);
      }
      entry.append(folios);
    }
    return entry;
  }

  async function render() {
    const time = ++version;
    const enabled = new URLSearchParams(location.search).get("facsimiles") === "1";
    toggle.checked = enabled;
    panel.hidden = !enabled;
    panel.parentElement.classList.toggle("has-facsimiles", enabled);
    if (!enabled) return;

    const selection = section;
    reference.hidden = !selection;
    reference.textContent = selection ? citation(selection) : "";
    witnesses.replaceChildren();
    if (!selection) {
      setStatus(rendered ? t("facsimile_choose_pollard") : t("facsimile_loading_passage"));
      return;
    }
    setStatus(t("facsimile_loading_links"));
    try {
      const records = await loadCatalogue();
      const results = await Promise.all(records.map(async witness => {
        try {
          const map = await loadBook(witness, selection.b);
          const record = map?.sections[selection.n];
          if (witness.onlyWhenMapped && !record) return null;
          return renderWitness(witness, selection, record);
        } catch {
          return renderWitness(witness, selection, null, true);
        }
      }));
      if (time !== version) return;
      witnesses.append(...results.filter(Boolean));
      setStatus();
    } catch {
      if (time === version) setStatus(t("facsimile_load_error"));
    }
  }

  toggle.addEventListener("change", () => {
    const url = new URL(location.href);
    if (toggle.checked) url.searchParams.set("facsimiles", "1");
    else url.searchParams.delete("facsimiles");
    history.replaceState(history.state, "", url);
    render();
  });
  document.addEventListener("deh-view-rendered", event => {
    const next = event.detail.pollard?.section;
    if (passageDialog && (next?.b !== section?.b || next?.n !== section?.n)) passageDialog.close();
    section = next;
    rendered = true;
    render();
  });
  window.addEventListener("popstate", () => {
    if (passageDialog) passageDialog.close();
    section = undefined;
    rendered = false;
    render();
  });
  render();
})();
