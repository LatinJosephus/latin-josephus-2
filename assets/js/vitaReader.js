(() => {
  "use strict";

  const root = document.querySelector("[data-vita-reader]");
  if (!root) return;

  const query = selector => root.querySelector(selector);
  const labels = JSON.parse(query("[data-vita-labels]").textContent);
  const status = query("[data-vita-status]");
  const controls = query("[data-vita-controls]");
  const settings = query("[data-vita-settings]");
  const frame = query("[data-vita-frame]");
  const location = query("[data-vita-location]");
  const nieseSelect = query("#vita-niese");
  const breaks = query("#vita-word-breaks");
  const showGreek = query("#vita-show-greek");
  const referenceEditions = query("[data-vita-reference-editions]");
  const latinEditions = query("[data-vita-latin-editions]");
  const modeButtons = [...root.querySelectorAll("[data-vita-mode]")];
  const sectionButtons = [...root.querySelectorAll("[data-vita-section-step]")];

  function el(tag, text = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, label, run) {
    const node = el("button", text);
    node.type = "button";
    node.setAttribute("aria-label", label);
    node.addEventListener("click", run);
    return node;
  }

  function link(text, href, title) {
    const node = el("a", text);
    node.href = href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    if (title) node.title = title;
    return node;
  }

  function panel(title, language, lang, parent) {
    const container = el("article", "", "pane vita-panel");
    const heading = el("h3", `${language} · ${title}`);
    const provenance = el("div", "", "vita-provenance");
    const passage = el("p", "", "vita-passage");
    passage.lang = lang;
    container.append(heading, provenance, passage);
    parent.append(container);
    return {container, provenance, passage};
  }

  function start(data) {
    const sections = new Map(data.sections.map(section => [section.niese, section]));
    const editionKeys = ["tilmann", "gelenius"];
    const editions = {};
    const state = {mode: "sections", section: 1, greek: true, breaks: false, pages: {}};
    const english = panel("William Whiston", labels.english, "en", referenceEditions);
    const greek = panel("Benedikt Niese", labels.greek, "grc", referenceEditions);
    greek.provenance.append("1890 · ", link("Perseus Digital Library", data.greekSource.source));

    function readAddress() {
      const params = new URLSearchParams(window.location.search);
      const section = Number(params.get("niese"));
      state.section = sections.has(section) ? section : 1;
      state.mode = editionKeys.some(key => params.has(key)) ? "pages" : "sections";
      state.greek = params.get("greek") !== "0";
      state.breaks = params.get("breaks") === "1";
      const selected = sections.get(state.section);
      for (const key of editionKeys) {
        const edition = editions[key];
        const page = Number(params.get(key));
        state.pages[key] = edition.pages.has(page) ? page : (selected[key]?.pages[0] ?? edition.source.first);
      }
    }

    function writeAddress() {
      const url = new URL(window.location.href);
      url.searchParams.set("niese", state.section);
      for (const key of editionKeys) {
        if (state.mode === "pages") url.searchParams.set(key, state.pages[key]);
        else url.searchParams.delete(key);
      }
      if (state.breaks && state.mode === "pages") url.searchParams.set("breaks", "1");
      else url.searchParams.delete("breaks");
      if (state.greek) url.searchParams.delete("greek");
      else url.searchParams.set("greek", "0");
      if (window.location.href !== url.href) window.history.replaceState(null, "", url);
    }

    function changePage(key, number) {
      if (!editions[key].pages.has(number)) return;
      state.pages[key] = number;
      render();
    }

    function makeLatinEdition(key) {
      const edition = data.editions[key];
      const {source} = edition;
      const card = panel(source.name, labels.latin, "la", latinEditions);
      card.container.dataset.vitaEdition = key;
      const imprint = el("div", source.imprint, "vita-provenance");
      const picker = el("div", "", "vita-toolbar");
      const select = el("select");
      select.id = `vita-page-${key}`;
      for (const page of edition.pages) select.add(new Option(String(page.page), String(page.page)));
      select.addEventListener("change", () => changePage(key, Number(select.value)));
      const label = el("label", labels.printed_page);
      label.htmlFor = select.id;
      const previous = button(labels.previous, `${source.name} · ${labels.previous}`, () => changePage(key, state.pages[key] - 1));
      const next = button(labels.next, `${source.name} · ${labels.next}`, () => changePage(key, state.pages[key] + 1));
      picker.append(previous, label, select, next);
      card.provenance.before(imprint, picker);
      const notes = el("ul", "", "vita-reading-notes");
      notes.setAttribute("aria-label", labels.notes);
      card.container.append(notes);
      return {...card, source, picker, select, previous, next, notes,
              pages: new Map(edition.pages.map(page => [page.page, page]))};
    }

    function showNotes(card, pages, passage) {
      const items = [];
      const alignmentNote = labels.alignment_notes?.[passage?.alignmentNote];
      if (alignmentNote) items.push(el("li", alignmentNote));
      for (const page of pages) {
        for (const note of page.readingNotes ?? []) {
          if (passage && !passage.text.includes(note.reading)) continue;
          const item = el("li");
          const lemma = el("i", note.reading);
          lemma.lang = "la";
          const gloss = labels.reading_notes?.[note.note] ?? note.note;
          item.append(lemma, `. ${gloss}`);
          items.push(item);
        }
      }
      card.notes.replaceChildren(...items);
      card.notes.hidden = items.length === 0;
    }

    function renderLatin(card, key, selected, inSection) {
      const passage = selected[key];
      card.container.hidden = inSection && !passage;
      if (card.container.hidden) return;
      const page = card.pages.get(state.pages[key]);
      card.picker.hidden = inSection;
      card.select.value = String(page.page);
      card.previous.disabled = page.page === card.source.first;
      card.next.disabled = page.page === card.source.last;
      let scanPages;
      if (inSection) {
        card.passage.textContent = passage.text;
        scanPages = passage.pages.map(number => card.pages.get(number));
      } else {
        card.passage.textContent = state.breaks ? page.text : page.readingText;
        scanPages = [page];
        if (!state.breaks && page.joinedWithPage) scanPages.push(card.pages.get(page.joinedWithPage));
      }
      card.provenance.replaceChildren(`${labels.scans} · `);
      for (const [index, scanPage] of scanPages.entries()) {
        if (index) card.provenance.append(", ");
        const title = `${card.source.name} · ${labels.printed_page} ${scanPage.page} · ${labels.pdf_page} ${scanPage.pdfPage}`;
        card.provenance.append(link(`p. ${scanPage.page}`, scanPage.scan, title));
      }
      showNotes(card, scanPages, inSection ? passage : null);
    }

    function render() {
      const inSection = state.mode === "sections";
      const selected = sections.get(state.section);
      if (location) location.textContent = inSection ? `${labels.section} ${state.section}` : labels.pages;
      frame?.classList.toggle("reader-no-steps", !inSection);
      for (const control of modeButtons) control.setAttribute("aria-pressed", control.dataset.vitaMode === state.mode);
      query("[data-vita-section-controls]").hidden = !inSection;
      query("[data-vita-page-controls]").hidden = inSection;
      status.textContent = inSection ? labels.latin_section_coverage : labels.latin_page_coverage;

      nieseSelect.value = String(state.section);
      breaks.checked = state.breaks;
      showGreek.checked = state.greek;
      for (const control of sectionButtons) {
        control.disabled = !sections.has(state.section + Number(control.dataset.vitaSectionStep));
      }
      referenceEditions.hidden = !inSection;
      referenceEditions.classList.toggle("vita-single-edition", !state.greek);
      greek.container.hidden = !state.greek;
      if (inSection) {
        english.passage.textContent = selected.whiston.text;
        english.provenance.replaceChildren(`${labels.whiston_chapter} ${selected.whiston.whistonChapter} · `,
                                           link("Lexundria", selected.whiston.source));
        greek.passage.textContent = selected.greek;
      }
      latinEditions.hidden = inSection && !editionKeys.some(key => selected[key]);
      for (const key of editionKeys) renderLatin(editions[key], key, selected, inSection);
      writeAddress();
    }

    for (const number of sections.keys()) nieseSelect.add(new Option(`§${number}`, String(number)));
    for (const key of editionKeys) editions[key] = makeLatinEdition(key);
    for (const control of modeButtons) {
      control.addEventListener("click", () => {
        if (control.dataset.vitaMode === "pages" && state.mode === "sections") {
          const selected = sections.get(state.section);
          for (const key of editionKeys) {
            if (selected[key]) state.pages[key] = selected[key].pages[0];
          }
        }
        state.mode = control.dataset.vitaMode;
        render();
      });
    }
    for (const control of sectionButtons) {
      control.addEventListener("click", () => {
        state.section += Number(control.dataset.vitaSectionStep);
        render();
      });
    }
    nieseSelect.addEventListener("change", () => { state.section = Number(nieseSelect.value); render(); });
    breaks.addEventListener("change", () => { state.breaks = breaks.checked; render(); });
    showGreek.addEventListener("change", () => { state.greek = showGreek.checked; render(); });
    window.addEventListener("popstate", () => { readAddress(); render(); });
    readAddress();
    render();
    if (settings) {
      settings.disabled = false;
      settings.addEventListener("click", () => {
        const open = controls.hidden;
        controls.hidden = !open;
        settings.classList.toggle("collapsed", !open);
        settings.setAttribute("aria-expanded", String(open));
      });
      frame.hidden = false;
    } else {
      controls.hidden = false;
    }
  }

  fetch(root.dataset.source)
    .then(response => {
      if (!response.ok) throw new Error(`Vita data request returned ${response.status}`);
      return response.json();
    })
    .then(start)
    .catch(error => {
      status.textContent = labels.unavailable;
      console.error("Could not load the Vita reader.", error);
    });
})();
