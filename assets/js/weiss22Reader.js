(() => {
  const reader = document.getElementById("weiss-reader");
  if (!reader) return;

  const byId = (id) => document.getElementById(id);
  const paneToggle = byId("weiss-pane-select");
  const fullReader = byId("weiss-full-reader");
  const folioParam = paneToggle ? "weiss-folio" : "folio";
  const controls = reader.querySelector(".weiss-controls");
  const folioSelect = byId("weiss-folio");
  const bookSelect = byId("weiss-book");
  const sheet = byId("weiss-sheet");
  const heading = byId("weiss-folio-heading");
  const image = byId("weiss-image");
  const lines = byId("weiss-lines");
  const apparatus = byId("weiss-apparatus");
  const notes = byId("weiss-notes");
  const status = byId("weiss-status");
  const numbering = [
    [byId("weiss-show-line-numbers"), "data-line-numbers"],
    [byId("weiss-show-folio-numbers"), "data-folio-numbers"],
  ];
  const source = new URL(reader.dataset.source, location.href);
  const folioLabel = (folio) => "f. " + folio.replace(/^f/, "");
  const noteId = (note) => "weiss-note-" + note.id;
  const lineId = (id) => paneToggle ? "weiss-line-" + id : id;
  const openings = new Map();
  let folios = [];
  let indexRequest;
  let activeFolio = "";
  let currentRequest = 0;

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function fragmentLink(id, label, className) {
    const link = element("a", className, label);
    link.href = "#" + encodeURIComponent(id);
    return link;
  }

  async function readJson(path) {
    const response = await fetch(new URL(path, source));
    if (!response.ok) throw new Error("Unable to load " + path);
    return response.json();
  }

  function addTranscription(parent, value, lineMarks = [], joinNext = false, editor = { open: "" }) {
    const styles = { uncertain: "Uncertain reading", correction: "Corrected letter" };
    const displayMarks = lineMarks.filter(({ kind }) => Object.hasOwn(styles, kind));
    const characters = displayMarks.length ? Array.from(value) : [];
    const ranges = displayMarks.map(({ kind, start, end }) => ({
      kind,
      start: characters.slice(0, start).join("").length,
      end: characters.slice(0, end).join("").length,
    }));

    function appendText(node, start, end) {
      let position = start;
      for (const range of ranges) {
        const from = Math.max(position, range.start);
        const to = Math.min(end, range.end);
        if (to <= from) continue;
        const marked = element("span", "weiss-" + range.kind, value.slice(from, to));
        marked.title = styles[range.kind];
        node.append(value.slice(position, from), marked);
        position = to;
      }
      node.append(value.slice(position, end));
    }

    function appendReading(node) {
      if (!editor.open) {
        parent.append(node);
        return;
      }
      const deletion = editor.open === "del";
      const wrapper = element(deletion ? "del" : "span", deletion ? "weiss-erasure" : "weiss-written-addition");
      wrapper.append(node);
      parent.append(wrapper);
    }

    function appendRange(start, end) {
      if (start === end) return;
      const text = document.createDocumentFragment();
      appendText(text, start, end);
      appendReading(text);
    }

    // These recorded delimiters can enclose writing across two manuscript lines.
    // Hide their literal syntax while keeping the sealed line text in the DOM.
    const marks = /<(\/?)(add|del)>|\\\[[^\n]*?\]\/|\[\[[^\n]*?\]\]/gu;
    let position = 0;
    for (const match of value.matchAll(marks)) {
      appendRange(position, match.index);
      position = match.index + match[0].length;
      if (match[2]) {
        const delimiter = element("span", "", match[0]);
        delimiter.hidden = true;
        parent.append(delimiter);
        editor.open = match[1] ? "" : match[2];
        continue;
      }
      const raised = match[0].startsWith("\\");
      const marked = element(raised ? "span" : "del", raised ? "weiss-raised" : "weiss-erasure");
      appendText(marked, match.index, position);
      appendReading(marked);
    }
    appendRange(position, joinNext ? value.length - 1 : value.length);
    if (joinNext) parent.append(element("span", "weiss-word-break", "¬"));
  }

  function renderLines(data) {
    const linkedNotes = new Map();
    data.notes.forEach((note, number) => {
      for (const anchor of note.anchors) {
        if (!linkedNotes.has(anchor)) linkedNotes.set(anchor, []);
        linkedNotes.get(anchor).push([note, number + 1]);
      }
    });

    const content = document.createDocumentFragment();
    content.append(element("div", "weiss-folio-number", folioLabel(data.folio)));
    let block;
    let previousKind;
    let joiningPrevious = false;
    const editor = { open: "" };
    data.lines.forEach((line, index) => {
      if (line.kind !== previousKind || line.kind === "addition") {
        block = element("div", "weiss-block weiss-" + line.kind);
        content.append(block);
      } else if (!joiningPrevious) {
        block.append(" ");
      }
      const next = data.lines[index + 1];
      const joinNext = line.kind !== "addition" && next?.kind === line.kind
        && line.text.endsWith("¬") && /^\p{L}/u.test(next.text) && !linkedNotes.has(line.id);
      const row = element("span", "weiss-line");
      row.id = lineId(line.id);
      if (line.number) {
        const marker = element("span", "weiss-line-number", line.number);
        marker.title = "Line " + line.number;
        row.append(marker);
      }
      const lineContent = element("span", "weiss-line-content");
      const text = element("span", "weiss-text");
      addTranscription(text, line.text, line.marks, joinNext, editor);
      lineContent.append(text);

      if (linkedNotes.has(line.id)) {
        const links = element("sup", "weiss-note-links");
        for (const [note, number] of linkedNotes.get(line.id)) {
          const link = fragmentLink(noteId(note), "[" + number + "]", "weiss-note-link");
          link.setAttribute("aria-label", "Manuscript annotation " + number);
          links.append(link);
        }
        lineContent.append(links);
      }
      row.append(lineContent);
      block.append(row);
      previousKind = line.kind;
      joiningPrevious = joinNext;
    });
    lines.replaceChildren(content);
  }

  function describeKind(kind) {
    return String(kind || "Note").replace(/[_-]+/g, " ").replace(/^\p{L}/u, (letter) => letter.toUpperCase());
  }

  function renderNotes(data) {
    const content = document.createDocumentFragment();
    const lineNumbers = new Map(data.lines.map((line) => [line.id, line.number]));
    data.notes.forEach((note, number) => {
      const entry = element("section", "weiss-note");
      entry.id = noteId(note);
      entry.append(element(paneToggle ? "h5" : "h3", "weiss-note-heading", (number + 1) + ". " + describeKind(note.kind)));

      const readings = note.readings?.length ? note.readings : [{ kind: note.kind, text: note.reading }];
      for (const value of readings) {
        if (!value.text) continue;
        if (readings.length > 1) entry.append(element("p", "weiss-note-label", describeKind(value.kind)));
        const reading = element("p", "weiss-note-reading");
        reading.lang = "la";
        addTranscription(reading, value.text, value.marks);
        entry.append(reading);
      }
      if (note.note) entry.append(element("p", "", note.note));

      for (const anchor of note.anchors) {
        const number = lineNumbers.get(anchor);
        entry.append(fragmentLink(lineId(anchor), number ? "Back to line " + number : "Back to text", "weiss-note-return"));
      }
      content.append(entry);
    });
    notes.replaceChildren(content);
    apparatus.hidden = data.notes.length === 0;
  }

  function weissFragment(hash) {
    return hash.startsWith("#weiss-line-") || hash.startsWith("#weiss-note-");
  }

  function folioUrl(folio, fragment = "") {
    const url = new URL(location.href);
    url.searchParams.set(folioParam, folio.replace(/^f/, ""));
    if (paneToggle) url.searchParams.set("weiss", "1");
    if (fragment || !paneToggle || weissFragment(url.hash)) url.hash = fragment;
    return url.href;
  }

  function requestedFolio() {
    const params = new URLSearchParams(location.search);
    const value = params.get(folioParam);
    if (paneToggle && value === null) return openings.get(String(Number(params.get("book")))) || folios[0];
    const normalized = value?.startsWith("f") ? value : "f" + value;
    return folios.includes(normalized) ? normalized : folios[0];
  }

  function revealFragment() {
    if (!location.hash) return;
    const target = byId(location.hash.slice(1));
    if (target && reader.contains(target)) target.scrollIntoView({ block: "center" });
  }

  function setStep(id, folio) {
    const link = byId(id);
    if (folio) {
      link.href = folioUrl(folio);
      link.removeAttribute("aria-disabled");
    } else {
      link.removeAttribute("href");
      link.setAttribute("aria-disabled", "true");
    }
  }

  function updateSteps(folio) {
    const position = folios.indexOf(folio);
    setStep("weiss-previous", folios[position - 1]);
    setStep("weiss-next", folios[position + 1]);
  }

  async function showFolio(folio, { push = false, fragment = "" } = {}) {
    const request = ++currentRequest;
    status.textContent = "Loading " + folioLabel(folio) + "…";
    try {
      const data = await readJson("folios/" + encodeURIComponent(folio) + ".json");
      if (request !== currentRequest) return;
      if (data.folio !== folio) throw new Error("Folio mismatch");

      renderLines(data);
      renderNotes(data);
      heading.textContent = folioLabel(folio);
      if (data.image_url) image.href = data.image_url;
      else image.removeAttribute("href");
      image.hidden = !data.image_url;
      if (fullReader) {
        const url = new URL(reader.dataset.fullReader, location.href);
        url.searchParams.set("folio", folio.replace(/^f/, ""));
        fullReader.href = url.href;
      }

      folioSelect.value = folio;
      bookSelect.selectedIndex = 0;
      if (push && folioUrl(folio, fragment) !== location.href) {
        history.pushState(null, "", folioUrl(folio, fragment));
      } else if (paneToggle && !new URLSearchParams(location.search).has(folioParam)) {
        const url = new URL(location.href);
        url.searchParams.set(folioParam, folio.replace(/^f/, ""));
        history.replaceState(history.state, "", url);
      }
      activeFolio = folio;
      updateSteps(folio);
      if (!paneToggle) document.title = folioLabel(folio) + " | Weiss. 22 | Latin Josephus";
      sheet.hidden = false;
      status.textContent = "";
      if (location.hash) revealFragment();
      else if (push && !paneToggle) heading.focus({ preventScroll: true });
    } catch (error) {
      if (request !== currentRequest) return;
      if (activeFolio) folioSelect.value = activeFolio;
      status.textContent = "Could not load " + folioLabel(folio) + ". Select the folio again to retry.";
      bookSelect.selectedIndex = 0;
      console.error(error);
    }
  }

  function activateStep(event) {
    const link = event.currentTarget;
    if (!link.hasAttribute("href")) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const direction = link.rel === "prev" ? -1 : 1;
    const target = folios[folios.indexOf(activeFolio) + direction];
    if (target) void showFolio(target, { push: true });
  }

  function prepareIndex() {
    if (indexRequest) return indexRequest;
    indexRequest = readJson("index.json").then((index) => {
      folios = index.folios.map((entry) => entry.folio);
      if (!folios.length) throw new Error("Empty folio index");
      for (const folio of folios) folioSelect.add(new Option(folioLabel(folio), folio));
      for (const book of index.books || []) {
        const label = "Book " + book.number + " · " + folioLabel(book.folio);
        openings.set(String(book.number), book.folio);
        bookSelect.add(new Option(label, JSON.stringify(book)));
      }
      reader.querySelector(".weiss-register").hidden = bookSelect.length === 1;
      controls.hidden = false;
    }).catch((error) => {
      indexRequest = null;
      throw error;
    });
    return indexRequest;
  }

  async function syncReader() {
    if (paneToggle) {
      const enabled = new URLSearchParams(location.search).get("weiss") === "1";
      paneToggle.checked = enabled;
      reader.hidden = !enabled;
      reader.classList.toggle("hidden", !enabled);
      if (!enabled) {
        currentRequest += 1;
        return;
      }
    }
    try {
      await prepareIndex();
      if (reader.hidden) return;
      const folio = requestedFolio();
      if (folio !== activeFolio) {
        await showFolio(folio);
      } else {
        currentRequest += 1;
        status.textContent = "";
        folioSelect.value = activeFolio;
        updateSteps(activeFolio);
        revealFragment();
      }
    } catch (error) {
      status.textContent = "Could not load the Weiss 22 folio index. Reload the page to retry.";
      console.error(error);
    }
  }

  function choosePane(enabled) {
    const url = new URL(location.href);
    if (enabled) {
      url.searchParams.set("weiss", "1");
    } else {
      url.searchParams.delete("weiss");
      if (weissFragment(url.hash)) url.hash = "";
    }
    if (url.href !== location.href) history.pushState(history.state, "", url);
    return syncReader();
  }

  folioSelect.addEventListener("change", () => void showFolio(folioSelect.value, { push: true }));
  bookSelect.addEventListener("change", () => {
    if (!bookSelect.value) return;
    const book = JSON.parse(bookSelect.value);
    void showFolio(book.folio, { push: true, fragment: book.anchor ? lineId(book.anchor) : "" });
  });
  byId("weiss-previous").addEventListener("click", activateStep);
  byId("weiss-next").addEventListener("click", activateStep);
  for (const [control, attribute] of numbering) {
    const key = "weiss22:" + control.id;
    try {
      control.checked = localStorage.getItem(key) === "true";
    } catch {
      control.checked = false;
    }
    reader.toggleAttribute(attribute, control.checked);
    control.addEventListener("change", () => {
      reader.toggleAttribute(attribute, control.checked);
      try {
        localStorage.setItem(key, String(control.checked));
      } catch {
        // Storage can be blocked while the controls still work for this page.
      }
    });
  }
  if (paneToggle) {
    paneToggle.addEventListener("change", () => void choosePane(paneToggle.checked));
    document.addEventListener("antiquities-view-rendered", () => {
      if (!reader.hidden && activeFolio) updateSteps(activeFolio);
    });
    byId("open-weiss-pane")?.addEventListener("click", async (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      await choosePane(true);
      if (!reader.hidden) {
        const paneHeading = byId("weiss-pane-heading");
        paneHeading.focus({ preventScroll: true });
        paneHeading.scrollIntoView({ block: "nearest" });
      }
    });
  }
  addEventListener("popstate", () => void syncReader());
  void syncReader();
})();
