(() => {
  const reader = document.getElementById("weiss-reader");
  if (!reader) return;

  const byId = (id) => document.getElementById(id);
  const paneToggle = byId("weiss-pane-select");
  const fullReader = byId("weiss-full-reader");
  const options = byId("weiss-pane-options");
  const folioParam = paneToggle ? "weiss-folio" : "folio";
  const punctuationParam = "weiss-punctuation";
  const controls = reader.querySelector(".weiss-controls");
  const folioSelect = byId("weiss-folio");
  const bookSelect = byId("weiss-book");
  const punctuationSelect = byId("weiss-punctuation");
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
  const folioRequests = new Map();
  const nieseRequests = new Map();
  const punctuationRequests = new Map();
  const exactStatuses = new Set(["verified", "transposed", "parallel-partial"]);
  const punctuationMark = /^[.,;:!?·‧…“”‘’—–]$/u;
  const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  let folios = [];
  let indexRequest;
  let editionPin;
  let activeFolio = "";
  let activeReading = "";
  let activePunctuation = "";
  let hostView = null;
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

  function loadCached(cache, key, path) {
    if (!cache.has(key)) {
      cache.set(key, readJson(path).catch(error => {
        cache.delete(key);
        throw error;
      }));
    }
    return cache.get(key);
  }

  async function loadFolio(folio) {
    const data = await loadCached(folioRequests, folio, "folios/" + encodeURIComponent(folio) + ".json");
    if (data.folio !== folio) throw new Error("Folio mismatch");
    return data;
  }

  function checkEdition(data) {
    if (data.edition_sha256 && editionPin && data.edition_sha256 !== editionPin) {
      throw new Error("Weiss 22 Niese data do not match the transcription edition");
    }
    return data;
  }

  async function loadNieseBook(book) {
    const stem = book === "preface" ? "preface" : "book-" + book.padStart(2, "0");
    return checkEdition(await loadCached(nieseRequests, book, "niese/" + stem + ".json"));
  }

  function requestedPunctuation() {
    return new URLSearchParams(location.search).get(punctuationParam) === "manuscript" ? "manuscript" : "reading";
  }

  async function loadFolioPunctuation(folioData) {
    const { folio, lines } = folioData;
    const data = await loadCached(punctuationRequests, folio, "punctuation/" + encodeURIComponent(folio) + ".json");
    if (data.edition_sha256 !== editionPin || data.folio !== folio || !data.edits || Array.isArray(data.edits)
        || typeof data.edits !== "object") {
      throw new Error("Weiss 22 punctuation does not match " + folio);
    }
    const byLine = new Map(lines.map(line => [line.id, line]));
    for (const [id, edits] of Object.entries(data.edits)) {
      const line = byLine.get(id);
      if (!line || !Array.isArray(edits)) throw new Error("Invalid punctuation line " + folio + " " + id);
      const characters = Array.from(line.text);
      const offsets = new Set();
      for (const edit of edits) {
        if (!Array.isArray(edit) || edit.length !== 3) throw new Error("Invalid punctuation edit");
        const [offset, before, after] = edit;
        if (!Number.isInteger(offset) || characters[offset] !== before || typeof before !== "string"
            || typeof after !== "string" || before === after || !punctuationMark.test(before)
            || !punctuationMark.test(after) || offsets.has(offset)) {
          throw new Error("Invalid punctuation edit in " + folio + " " + id);
        }
        offsets.add(offset);
      }
    }
    return data.edits;
  }

  async function loadReadingPunctuation(groups, mode) {
    if (mode !== "reading") return null;
    try {
      const index = await loadCached(punctuationRequests, "index", "punctuation/index.json");
      if (!editionPin || index.edition_sha256 !== editionPin || !Array.isArray(index.folios)) {
        throw new Error("Weiss 22 punctuation index does not match the transcription edition");
      }
      const covered = new Set(index.folios);
      const foliosById = new Map(groups.map(({ data }) => [data.folio, data]));
      const edited = [...foliosById].filter(([folio]) => covered.has(folio));
      return new Map(await Promise.all(edited.map(async ([folio, data]) => [folio, await loadFolioPunctuation(data)])));
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  function nieseCitation(book, number) {
    return (book === "preface" ? "I" : roman[Number(book)]) + "." + number;
  }

  async function folioNieseStarts(data) {
    const index = checkEdition(await loadCached(nieseRequests, "index", "niese/index.json"));
    let starts = index.starts?.[data.folio] || [];
    if (!index.starts) {
      const books = await Promise.all((index.folios?.[data.folio] || []).map(book => loadNieseBook(String(book))));
      starts = books.flatMap(book => book.sections.flatMap(section => {
        if (section.status !== "verified" && section.status !== "transposed") return [];
        const start = section.spans?.[0]?.start;
        if (start?.[0] !== data.folio) return [];
        return [{ book: String(book.book), number: section.number, line: start[1], offset: start[2] }];
      }));
    }
    const byLine = new Map();
    for (const start of starts) {
      const book = String(start.book);
      const line = data.lines.find(line => line.id === start.line);
      if (!line || !Number.isInteger(start.offset) || start.offset < 0
          || start.offset > Array.from(line.text).length || !Number.isInteger(start.number)
          || (book !== "preface" && !openings.has(book))) continue;
      if (!byLine.has(start.line)) byLine.set(start.line, []);
      byLine.get(start.line).push({ offset: start.offset, label: nieseCitation(book, start.number) });
    }
    return byLine;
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

  function cropReading(node, start, end) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const characters = Array.from(text.data);
      const left = Math.max(start - offset, 0);
      const right = Math.min(end - offset, characters.length);
      text.data = left < right ? characters.slice(left, right).join("") : "";
      offset += characters.length;
    }
  }

  function markNieseStarts(node, markers) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    let offset = 0;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const glyphs = Array.from(text.data);
      if (!glyphs.length) continue;
      parts.push({ text, glyphs, start: offset, end: offset + glyphs.length });
      offset += glyphs.length;
    }
    const insertions = new Map();
    for (const { offset, label } of markers) {
      if (!insertions.has(offset)) insertions.set(offset, document.createDocumentFragment());
      const marker = element("span", "weiss-inline-niese");
      marker.dataset.number = "[" + label + "]";
      marker.setAttribute("role", "note");
      marker.setAttribute("aria-label", "Niese " + label);
      insertions.get(offset).append(marker);
    }
    // Insert back to front so later cuts cannot move an earlier UTF-16 position.
    for (const [offset, markers] of [...insertions].sort(([a], [b]) => b - a)) {
      const part = parts.find(part => part.start <= offset && offset < part.end);
      if (!part) {
        node.append(markers);
        continue;
      }
      const hidden = part.text.parentElement.closest("[hidden]");
      if (hidden && node.contains(hidden)) {
        hidden.before(markers);
      } else {
        const remainder = part.text.splitText(part.glyphs.slice(0, offset - part.start).join("").length);
        remainder.before(markers);
      }
    }
  }

  function applyReadingPunctuation(node, value, start, end, edits) {
    if (!edits?.length) return;
    const original = Array.from(value);
    const replacements = new Map();
    for (const [offset, , after] of edits) {
      if (offset < start || offset >= end) continue;
      replacements.set(offset, after);
      if (offset > start && original[offset - 1] === " " && /[.,;:!?]/u.test(after)) {
        replacements.set(offset - 1, "");
      }
    }
    if (!replacements.size) return;
    // Cropping, markup and inline Niese markers already use the original offsets.
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const protectedWriting = "[hidden], del, .weiss-raised, .weiss-written-addition, .weiss-uncertain, .weiss-correction";
    let offset = start;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const glyphs = Array.from(text.data);
      if (!text.parentElement.closest(protectedWriting)) {
        text.data = glyphs.map((glyph, index) => replacements.get(offset + index) ?? glyph).join("");
      }
      offset += glyphs.length;
    }
  }

  function editorAt(rows, lineIndex) {
    const editor = { open: "" };
    for (const line of rows.slice(0, lineIndex)) {
      for (const match of line.text.matchAll(/<(\/?)(add|del)>/gu)) {
        editor.open = match[1] ? "" : match[2];
      }
    }
    return editor;
  }

  function folioMarker(data) {
    const node = element(data.image_url ? "a" : "span", "weiss-folio-number", folioLabel(data.folio));
    if (data.image_url) {
      node.href = data.image_url;
      node.target = "_blank";
      node.rel = "noopener";
      node.setAttribute("aria-label", "Manuscript image of " + folioLabel(data.folio));
    }
    return node;
  }

  function readingGroups(sources, isExcerpt) {
    const duplicateIds = new Map();
    const apparatus = new Map();
    const labels = new Map();
    const groups = sources.map(group => {
      const ids = new Map();
      group.rows.forEach(row => {
        const base = lineId(isExcerpt ? group.data.folio + "-" + row.line.id : row.line.id);
        const occurrence = (duplicateIds.get(base) || 0) + 1;
        duplicateIds.set(base, occurrence);
        row.anchor = occurrence === 1 ? base : base + "-" + occurrence;
        ids.set(row.line.id, row.anchor);
        labels.set(row.anchor, row.line.number);
      });
      for (const note of group.data.notes) {
        const anchors = note.anchors.filter(anchor => ids.has(anchor)).map(anchor => ids.get(anchor));
        if (isExcerpt && !anchors.length) continue;
        if (!apparatus.has(note.id)) apparatus.set(note.id, { ...note, anchors: [] });
        apparatus.get(note.id).anchors.push(...anchors);
      }
      return group;
    });
    return { groups, notes: [...apparatus.values()], labels };
  }

  function renderLines(reading, citation, punctuation) {
    const linkedNotes = new Map();
    reading.notes.forEach((note, number) => {
      for (const anchor of note.anchors) {
        if (!linkedNotes.has(anchor)) linkedNotes.set(anchor, []);
        linkedNotes.get(anchor).push([note, number + 1]);
      }
    });

    const content = document.createDocumentFragment();
    for (const [partIndex, group] of reading.groups.entries()) {
      const part = element("div", citation ? "weiss-niese-fragment" : "");
      const folio = folioMarker(group.data);
      if (!options) part.append(folio);
      let block;
      let previousKind;
      let joiningPrevious = false;
      const edits = punctuation?.get(group.data.folio);
      const editor = editorAt(group.data.lines, group.rows[0].index);
      group.rows.forEach(({ line, anchor, start, end, length }, index) => {
        if (line.kind !== previousKind || line.kind === "addition") {
          block = element("div", "weiss-block weiss-" + line.kind);
          part.append(block);
        } else if (!joiningPrevious) {
          block.append(" ");
        }
        const next = group.rows[index + 1];
        const caseBreak = /\p{Ll}¬$/u.test(line.text) && /^\p{Lu}/u.test(next?.line.text ?? "");
        // The continuation MUS is capitalized in this one mixed-case rubric.
        const mixedCaseRubric = group.data.folio === "f214r" && line.id === "l002" && next?.line.id === "l003";
        const joinNext = line.kind !== "addition" && next?.line.kind === line.kind && next.start === 0
          && end === length && line.text.endsWith("¬") && /^\p{L}/u.test(next.line.text)
          && (!caseBreak || mixedCaseRubric)
          && !linkedNotes.has(anchor);
        const row = element("span", "weiss-line");
        row.id = anchor;
        if (line.number) {
          const marker = element("span", "weiss-line-number", line.number);
          marker.title = "Line " + line.number;
          row.append(marker);
        }
        const lineContent = element("span", "weiss-line-content");
        if (index === 0) {
          if (options) lineContent.append(folio);
          if (citation && partIndex === 0) {
            lineContent.append(element("span", "weiss-niese-number", "[" + citation + "]"));
          }
        }
        const text = element("span", "weiss-text");
        addTranscription(text, line.text, line.marks, joinNext, editor);
        if (start !== 0 || end !== length) cropReading(text, start, end);
        const markers = group.nieseStarts?.get(line.id);
        if (markers?.length) markNieseStarts(text, markers);
        applyReadingPunctuation(text, line.text, start, end, edits?.[line.id]);
        lineContent.append(text);

        if (linkedNotes.has(anchor)) {
          const links = element("sup", "weiss-note-links");
          for (const [note, number] of linkedNotes.get(anchor)) {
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
      content.append(part);
    }
    lines.replaceChildren(content);
  }

  function describeKind(kind) {
    return String(kind || "Note").replace(/[_-]+/g, " ").replace(/^\p{L}/u, (letter) => letter.toUpperCase());
  }

  function renderNotes(reading) {
    const content = document.createDocumentFragment();
    reading.notes.forEach((note, number) => {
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
        const number = reading.labels.get(anchor);
        entry.append(fragmentLink(anchor, number ? "Back to line " + number : "Back to text", "weiss-note-return"));
      }
      content.append(entry);
    });
    notes.replaceChildren(content);
    apparatus.hidden = reading.notes.length === 0;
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

  function fullReaderUrl(folio) {
    const url = new URL(reader.dataset.fullReader, location.href);
    if (folio) url.searchParams.set("folio", folio.replace(/^f/, ""));
    const mode = new URLSearchParams(location.search).get(punctuationParam);
    if (mode === "reading" || mode === "manuscript") url.searchParams.set(punctuationParam, mode);
    return url.href;
  }

  function requestedFolio() {
    const params = new URLSearchParams(location.search);
    const value = params.get(folioParam);
    if (paneToggle && value === null) return openings.get(hostBook()) || folios[0];
    const normalized = value?.startsWith("f") ? value : "f" + value;
    return folios.includes(normalized) ? normalized : folios[0];
  }

  function normalizeBook(book) {
    return book == null || book === "preface" ? "preface" : String(Number(book));
  }

  function hostBook() {
    return normalizeBook(hostView?.book ?? new URL(location.href).searchParams.get("book"));
  }

  function isFollowing() {
    return paneToggle && !new URL(location.href).searchParams.has(folioParam);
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
    setStep("weiss-previous", position < 0 ? null : folios[position - 1]);
    setStep("weiss-next", position < 0 ? null : folios[position + 1]);
  }

  function groupSlice(data, start, end) {
    function point(location, fallback) {
      if (!location) return fallback;
      const [, id, offset] = location;
      const index = data.lines.findIndex(line => line.id === id);
      if (index < 0 || !Number.isInteger(offset)
          || offset < 0 || offset > Array.from(data.lines[index].text).length) {
        throw new Error("Invalid Weiss 22 line boundary");
      }
      return [index, offset];
    }

    const [first, left] = point(start, [0, 0]);
    const [last, right] = point(end, [data.lines.length, 0]);
    if (first > last || (first === last && left > right)) {
      throw new Error("Reversed Weiss 22 line boundary");
    }
    const rows = [];
    for (let index = first; index <= last && index < data.lines.length; index += 1) {
      const line = data.lines[index];
      const length = Array.from(line.text).length;
      const from = index === first ? left : 0;
      const to = index === last ? right : length;
      if (from < to || (!start && !end)) {
        rows.push({ line, index, start: from, end: to, length });
      }
    }
    return { data, rows };
  }

  async function spanGroups(span) {
    const first = folios.indexOf(span.start?.[0]);
    const last = folios.indexOf(span.end?.[0]);
    if (first < 0 || last < first) throw new Error("Invalid Weiss 22 folio boundary");
    const data = await Promise.all(folios.slice(first, last + 1).map(loadFolio));
    const groups = data.map((folio, index) => groupSlice(folio,
      index === 0 ? span.start : null,
      index === data.length - 1 ? span.end : null));
    return groups.filter(group => group.rows.length);
  }

  function setLocation(data, follow) {
    activeFolio = data.folio;
    heading.textContent = folioLabel(activeFolio);
    if (data.image_url) image.href = data.image_url;
    else image.removeAttribute("href");
    image.hidden = !data.image_url;
    if (fullReader) fullReader.href = fullReaderUrl(activeFolio);
    folioSelect.value = follow ? "" : activeFolio;
    bookSelect.selectedIndex = 0;
    updateSteps(activeFolio);
  }

  function paintReading(groups, { key, follow, citation = "", message = "", mode, punctuation }) {
    const reading = readingGroups(groups, Boolean(citation));
    renderLines(reading, citation, punctuation);
    renderNotes(reading);
    setLocation(groups[0].data, follow);
    activeReading = key;
    activePunctuation = mode;
    sheet.hidden = false;
    status.textContent = message;
    if (mode === "reading") {
      if (message) status.append(" ");
      status.append(punctuation
        ? element("span", "weiss-punctuation-status", "Reading punctuation.")
        : "Reading punctuation could not load. Showing manuscript punctuation.");
    }
    revealFragment();
  }

  function showNotice(message, key = "") {
    activeReading = key;
    activePunctuation = requestedPunctuation();
    activeFolio = "";
    sheet.hidden = true;
    image.hidden = true;
    lines.replaceChildren();
    notes.replaceChildren();
    folioSelect.value = "";
    bookSelect.selectedIndex = 0;
    updateSteps(activeFolio);
    if (fullReader) fullReader.href = fullReaderUrl();
    status.textContent = message;
  }

  async function showFolio(folio, { push = false, fragment = "", follow = false } = {}) {
    const request = ++currentRequest;
    const key = (follow ? "opening:" : "folio:") + folio;
    const mode = requestedPunctuation();
    if (push && folioUrl(folio, fragment) !== location.href) {
      history.pushState(history.state, "", folioUrl(folio, fragment));
    }
    status.textContent = "Loading " + folioLabel(folio) + "…";
    try {
      const data = await loadFolio(folio);
      if (request !== currentRequest) return;
      const group = groupSlice(data, null, null);
      if (paneToggle) {
        try {
          group.nieseStarts = await folioNieseStarts(data);
        } catch (error) {
          // The folio transcription remains available if the separate citation data fail to load.
          console.error(error);
        }
      }
      if (request !== currentRequest) return;
      const punctuation = await loadReadingPunctuation([group], mode);
      if (request !== currentRequest) return;
      paintReading([group], {
        key, follow, mode, punctuation,
        message: follow ? "Select a Niese section in Antiquities to follow it here." : "",
      });
      if (!paneToggle) {
        document.title = folioLabel(folio) + " | Weiss. 22 | Latin Josephus";
        if (push && !location.hash) heading.focus({ preventScroll: true });
      }
    } catch (error) {
      if (request !== currentRequest) return;
      if (activeFolio) folioSelect.value = activeFolio;
      status.textContent = "Could not load " + folioLabel(folio) + ". Select the folio again to retry.";
      bookSelect.selectedIndex = 0;
      console.error(error);
    }
  }

  async function showNiese(book, number) {
    const request = ++currentRequest;
    const key = "niese:" + book + ":" + number;
    const citation = nieseCitation(book, number);
    const mode = requestedPunctuation();
    showNotice("Loading Niese " + citation + "…");
    try {
      const data = await loadNieseBook(book);
      if (request !== currentRequest) return;
      if (String(data.book) !== book || !Array.isArray(data.sections)) {
        throw new Error("Niese book mismatch");
      }
      const section = data.sections.find(entry => entry.number === number);
      if (!section || !exactStatuses.has(section.status) || !section.spans?.length) {
        const reason = section?.status === "unrepresented"
          ? "No corresponding Weiss 22 text is recorded for Niese " + citation + "."
          : "The Weiss 22 boundaries for Niese " + citation + " have not been verified.";
        showNotice([reason, section?.note, "Choose a folio to read the manuscript."].filter(Boolean).join(" "), key);
        return;
      }
      const groups = (await Promise.all(section.spans.map(spanGroups))).flat();
      if (request !== currentRequest) return;
      if (!groups.length) throw new Error("Empty verified Weiss 22 excerpt");
      const punctuation = await loadReadingPunctuation(groups, mode);
      if (request !== currentRequest) return;
      const message = section.note || (section.status === "parallel-partial"
        ? "Only part of this Niese section corresponds to the manuscript passage shown here." : "");
      paintReading(groups, { key, follow: true, citation, message, mode, punctuation });
    } catch (error) {
      if (request !== currentRequest) return;
      showNotice("Could not load the Weiss 22 reference for Niese " + citation + ". Choose a folio or reload to retry.");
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
      editionPin = index.edition_sha256;
      if (!folios.length) throw new Error("Empty folio index");
      for (const folio of folios) folioSelect.add(new Option(folioLabel(folio), folio));
      for (const book of index.books || []) {
        const label = "Book " + book.number + " · " + folioLabel(book.folio);
        openings.set(String(book.number), book.folio);
        bookSelect.add(new Option(label, JSON.stringify(book)));
      }
      reader.querySelector(".weiss-register").hidden = bookSelect.length === 1;
      controls.hidden = false;
      if (options) options.hidden = false;
    }).catch((error) => {
      indexRequest = null;
      throw error;
    });
    return indexRequest;
  }

  async function syncReader() {
    const request = ++currentRequest;
    const mode = requestedPunctuation();
    punctuationSelect.value = mode;
    if (paneToggle) {
      const enabled = new URLSearchParams(location.search).get("weiss") === "1";
      paneToggle.checked = enabled;
      reader.hidden = !enabled;
      reader.classList.toggle("hidden", !enabled);
      if (!enabled) {
        if (options) options.open = false;
        return;
      }
    }
    try {
      await prepareIndex();
      if (request !== currentRequest || reader.hidden) return;
      const follow = isFollowing();
      if (follow) {
        const book = hostBook();
        folioSelect.value = "";
        if (book !== "preface" && !openings.has(book)) {
          showNotice("Weiss 22 covers the Proem and Books I–XII. Choose a folio to read the manuscript.");
          return;
        }
        if (hostView?.level === "niese-level") {
          if (!hostView.available || !Number.isInteger(hostView.section)) {
            showNotice("Choose a valid Niese section in Antiquities or browse Weiss 22 by folio.");
          } else if (activeReading !== "niese:" + book + ":" + hostView.section || activePunctuation !== mode) {
            await showNiese(book, hostView.section);
          } else {
            updateSteps(activeFolio);
            revealFragment();
          }
          return;
        }
      }
      const folio = requestedFolio();
      if (activeReading !== (follow ? "opening:" : "folio:") + folio || activePunctuation !== mode) {
        await showFolio(folio, { follow });
      } else {
        folioSelect.value = follow ? "" : activeFolio;
        updateSteps(activeFolio);
        revealFragment();
      }
    } catch (error) {
      if (request !== currentRequest) return;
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

  folioSelect.addEventListener("change", () => {
    if (folioSelect.value) {
      void showFolio(folioSelect.value, { push: true });
    } else if (paneToggle) {
      const url = new URL(location.href);
      url.searchParams.delete(folioParam);
      if (weissFragment(url.hash)) url.hash = "";
      if (url.href !== location.href) history.pushState(history.state, "", url);
      void syncReader();
    }
  });
  bookSelect.addEventListener("change", () => {
    if (!bookSelect.value) return;
    const book = JSON.parse(bookSelect.value);
    if (options?.open) {
      options.open = false;
      options.querySelector("summary").focus({ preventScroll: true });
    }
    void showFolio(book.folio, { push: true, fragment: book.anchor ? lineId(book.anchor) : "" });
  });
  punctuationSelect.addEventListener("change", () => {
    const url = new URL(location.href);
    if (punctuationSelect.value === "manuscript") url.searchParams.set(punctuationParam, "manuscript");
    else url.searchParams.delete(punctuationParam);
    if (url.href !== location.href) history.pushState(history.state, "", url);
    void syncReader();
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
  if (options) {
    options.addEventListener("toggle", () => {
      if (options.open) controls.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    document.addEventListener("pointerdown", event => {
      if (options.open && !options.contains(event.target)) options.open = false;
    });
    options.addEventListener("keydown", event => {
      if (event.key !== "Escape" || event.defaultPrevented || !options.open) return;
      event.preventDefault();
      options.open = false;
      options.querySelector("summary").focus();
    });
  }
  if (paneToggle) {
    paneToggle.addEventListener("change", () => void choosePane(paneToggle.checked));
    document.addEventListener("antiquities-view-rendered", event => {
      hostView = event.detail;
      if (!reader.hidden) {
        if (isFollowing()) void syncReader();
        else if (activeFolio) updateSteps(activeFolio);
      }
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
  addEventListener("popstate", () => {
    if (hostView) {
      const url = new URL(location.href);
      const niese = url.searchParams.has("niese") ? Number(url.searchParams.get("niese")) : null;
      if (normalizeBook(url.searchParams.get("book")) !== normalizeBook(hostView.book)
          || niese !== hostView.section) hostView = null;
    }
    void syncReader();
  });
  void syncReader();
})();
