const pane = document.getElementById("commentary");
const toggle = document.getElementById("commentary-pane-select");
const notes = document.getElementById("bellum-commentary-notes");
const status = document.getElementById("bellum-commentary-status");
const reader = document.getElementById("pane-container");
const englishSelect = document.getElementById("english-source-selector");

const labels = document.documentElement.lang === "fr" ? {
  loading: "Chargement des notes de Thackeray…",
  error: "Impossible de charger les notes de Thackeray.",
  empty: "Aucune note de Thackeray pour le passage affiché.",
  choose: "Choisissez un passage pour afficher les notes de Thackeray.",
  pendingReview: "Pour certaines notes, le renvoi à Niese ou les mots soulignés restent à vérifier.",
  provisional: "provisoire",
  approximate: "Rattachement approximatif aux sections de Niese",
  open: "Ouvrir la note de Thackeray sur « {phrase} »",
  passage: "Ouvrir la note de Thackeray pour ce passage",
  alignment: "Correspondance proposée pour cette expression",
} : {
  loading: "Loading Thackeray’s notes…",
  error: "Thackeray’s notes could not be loaded.",
  empty: "Thackeray has no note on this passage.",
  choose: "Choose a passage to see Thackeray’s notes.",
  pendingReview: "Some notes here have provisional Niese references or wording.",
  provisional: "provisional",
  approximate: "Approximate placement in the Niese sections",
  open: "Open Thackeray’s note on “{phrase}”",
  passage: "Open Thackeray’s note for this passage",
  alignment: "Proposed wording match",
};

const excluded = [
  "tei-teiheader", "tei-note", "tei-app", "tei-rdg", "tei-num", "tei-head",
  "tei-milestone", "tei-pb", "tei-anchor", "[data-original]", "[hidden]",
  ".text-annotations", ".josephus-parallel-inline", ".niese-related-passage",
].join(",");

let view;
let pending;
let revision = 0;
let visibleNotes = [];
let selectedNote = null;

const noteMarkers = ".bellum-note-mark, .bellum-loeb-callout, .bellum-original-referent, .bellum-passage-mark";

function loadNotes() {
  const embedded = document.getElementById("bellum-commentary-data");
  pending ||= (embedded
    ? Promise.resolve().then(() => JSON.parse(embedded.textContent))
    : fetch(pane.dataset.notesUrl).then(response => {
      if (!response.ok) throw new Error("Commentary unavailable");
      return response.json();
    })).catch(error => {
    pending = null;
    throw error;
  });
  return pending;
}

function changeUrl(update, mode = "replaceState") {
  const url = new URL(location.href);
  if (url.protocol === "file:" || url.protocol === "blob:") return;
  update(url.searchParams);
  if (url.href !== location.href) history[mode](history.state, "", url);
}

function clearMarks() {
  const parents = new Set();
  for (const mark of reader.querySelectorAll(".bellum-note-mark")) {
    parents.add(mark.parentNode);
    mark.replaceWith(...mark.childNodes);
  }
  parents.forEach(parent => parent.normalize());
  for (const mark of reader.querySelectorAll(".bellum-passage-mark")) mark.remove();
  for (const callout of reader.querySelectorAll(".bellum-loeb-callout, .bellum-original-referent")) {
    callout.classList.remove("bellum-note-selected");
  }
}

function sectionsIn(textPane, initialSection) {
  const sections = new Map();
  let section = initialSection;
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!section) return;
      if (!sections.has(section)) sections.set(section, []);
      sections.get(section).push(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const boundary = node.dataset.dehParallelSections?.split(" ")[0];
    if (boundary) section = Number(boundary);
    if (!node.matches(excluded)) node.childNodes.forEach(visit);
  }
  textPane.childNodes.forEach(node => {
    if (node.nodeName !== "H3") visit(node);
  });
  return sections;
}

function findQuote(text, quote) {
  const escape = /[.*+?^$\u007b\u007d()|[\]\\]/g;
  const pattern = quote.trim().split(/\s+/u)
    .map(word => word.replace(escape, "\\$&")).join("\\s+");
  const matches = [...text.matchAll(new RegExp("(?<![\\p{L}\\p{M}\\p{N}])" + pattern + "(?![\\p{L}\\p{M}\\p{N}])", "giu"))];
  if (matches.length === 1) {
    return { start: matches[0].index, end: matches[0].index + matches[0][0].length };
  }
  return null;
}

function noteIds(mark) {
  return mark.dataset.bellumNotes?.split(" ") || [mark.dataset.bellumNote];
}

function createNoteMarker(ids, kind, phrase, keyboard = true) {
  const inline = kind === "bellum-note-mark";
  const mark = document.createElement(inline ? "span" : "button");
  mark.className = kind;
  mark.dataset.bellumNote = ids[0];
  if (ids.length > 1) mark.dataset.bellumNotes = ids.join(" ");
  if (keyboard) {
    if (inline) {
      mark.setAttribute("role", "button");
      mark.tabIndex = 0;
    } else {
      mark.type = "button";
    }
    mark.setAttribute("aria-controls", "commentary");
    mark.setAttribute("aria-label", phrase ? labels.open.replace("{phrase}", phrase) : labels.passage);
  }
  return mark;
}

function markSection(textNodes, entries, edition) {
  if (!textNodes?.length) return;
  let text = "";
  const positions = textNodes.map(node => {
    const start = text.length;
    text += node.data;
    return { node, start, end: text.length };
  });

  const ranges = [];
  const passageNotes = [];
  for (const entry of entries) {
    const quote = entry.anchors[edition];
    const match = quote ? findQuote(text, quote) : null;
    if (match) ranges.push({ ...match, entry });
    else passageNotes.push(entry);
  }

  const first = positions.find(part => part.node.data.trim())?.node;
  if (first && passageNotes.length) {
    const buttons = passageNotes.map(entry => {
      const button = createNoteMarker([entry.id], "bellum-passage-mark");
      button.textContent = entry.letter;
      button.title = labels.passage + " · Loeb p. " + entry.page + ", n. " + entry.letter;
      button.setAttribute("aria-label", button.title);
      return button;
    });
    first.replaceWith(...buttons, first);
  }

  // Split overlapping highlights at their boundaries so both notes remain clickable.
  // Applying marks from right to left preserves offsets in the original nodes.
  const cuts = [...new Set(ranges.flatMap(range => [range.start, range.end]))].sort((a, b) => b - a);
  for (let i = 0; i < cuts.length - 1; i++) {
    const range = { start: cuts[i + 1], end: cuts[i] };
    const relevant = ranges.filter(hit => hit.start <= range.start && hit.end >= range.end);
    if (!relevant.length) continue;
    const ids = [...new Set(relevant.map(hit => hit.entry.id))];
    const quote = text.slice(range.start, range.end);
    const parts = positions.filter(part => part.end > range.start && part.start < range.end);
    parts.forEach((part, index) => {
      const start = Math.max(part.start, range.start) - part.start;
      const end = Math.min(part.end, range.end) - part.start;
      const fragment = part.node.splitText(start);
      fragment.splitText(end - start);
      const mark = createNoteMarker(ids, "bellum-note-mark", quote, index === 0);
      if (relevant.some(hit => hit.entry.precision !== "checked")) mark.title = labels.alignment;
      fragment.replaceWith(mark);
      mark.append(fragment);
    });
  }
}

function selectNote(id, fromText = false) {
  const item = notes.querySelector('details[data-bellum-note="' + id + '"]');
  if (!item) return;
  for (const mark of reader.querySelectorAll(noteMarkers)) {
    mark.classList.toggle("bellum-note-selected", noteIds(mark).includes(id));
  }
  if (fromText) {
    item.open = true;
    item.scrollIntoView({ block: "nearest" });
    item.querySelector("summary").focus({ preventScroll: true });
  }
}

function noteCard(entry, source) {
  const card = document.createElement("details");
  card.className = "bellum-commentary-note";
  card.dataset.bellumNote = entry.id;
  const summary = document.createElement("summary");
  const span = entry.endSection ? entry.section + "–" + entry.endSection : entry.section;
  const reference = entry.book + "." + span;
  if (entry.precision === "checked") {
    const lemma = document.createElement("span");
    lemma.textContent = " · " + entry.lemma;
    lemma.lang = "en";
    summary.append(reference, lemma);
  } else {
    summary.textContent = reference + " (" + labels.provisional + ") · Loeb p. " + entry.page + ", n. " + entry.letter;
  }
  if (entry.endSection && entry.precision !== "checked") summary.title = labels.approximate;
  const body = document.createElement("p");
  body.lang = "en";
  body.textContent = entry.text;
  const citation = document.createElement("p");
  citation.className = "bellum-commentary-citation";
  const link = document.createElement("a");
  link.href = source.scan + "/page/" + entry.page + "/mode/1up";
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "H. St. J. Thackeray, vol. " + source.volume + ", p. " + entry.page + ", n. " + entry.letter;
  citation.append(link);
  card.append(summary, body, citation);
  return card;
}

function intersectsSection(entry, sections) {
  for (let section = entry.section; section <= (entry.endSection ?? entry.section); section++) {
    if (sections.has(section)) return true;
  }
  return Object.values(entry.anchorSections ?? {}).some(section => sections.has(section))
    || Object.values(entry.additionalAnchors ?? {}).some(anchors =>
      anchors.some(anchor => sections.has(anchor.section)));
}

function entriesBySection(entries, edition, sectionText) {
  const indexed = new Map();
  function add(section, entry) {
    if (!indexed.has(section)) indexed.set(section, []);
    indexed.get(section).push(entry);
  }
  for (const entry of entries) {
    const exact = entry.anchorSections?.[edition] ?? entry.section;
    const available = [exact, entry.section];
    for (let n = entry.section + 1; n <= (entry.endSection ?? entry.section); n++) available.push(n);
    const section = available.find(number => sectionText.has(number));
    const additional = (entry.additionalAnchors?.[edition] ?? [])
      .filter(anchor => sectionText.has(anchor.section));
    if (section && (section === exact || !additional.some(anchor => anchor.section === section))) {
      add(section, section === exact ? entry : { ...entry, anchors: {} });
    }
    for (const { section, quote } of additional) {
      add(section, { ...entry, anchors: { [edition]: quote } });
    }
  }
  return indexed;
}

async function refresh() {
  const version = ++revision;
  pane.hidden = !toggle.checked;
  pane.classList.toggle("hidden", pane.hidden);
  reader.classList.toggle("bellum-commentary-inactive", pane.hidden);
  clearMarks();
  notes.replaceChildren();
  visibleNotes = [];
  status.textContent = "";
  if (pane.hidden || !view) return;
  if (!view.available || view.level === "contents-level") {
    status.textContent = labels.choose;
    return;
  }

  status.textContent = labels.loading;
  try {
    const data = await loadNotes();
    if (version !== revision) return;
    const editions = [
      ["cardwell", "latin"], ["niese", "greek"],
    ];
    const english = document.getElementById("english");
    const loebText = englishSelect.value === "thackeray";
    if (!loebText) editions.push([englishSelect.value === "lodge1602" ? "lodge" : "whiston", "english"]);
    const indexed = editions.map(([edition, id]) =>
      [edition, sectionsIn(document.getElementById(id), view.section)]);
    const sections = new Set(indexed.flatMap(([, entries]) => [...entries.keys()]));
    if (view.section) sections.add(view.section);
    const callouts = !loebText || english.hidden ? new Set() : new Set(
      [...english.querySelectorAll(".bellum-loeb-callout, .bellum-original-referent")].flatMap(noteIds));
    visibleNotes = data.notes.filter(entry => entry.book === view.book
      && (intersectsSection(entry, sections) || callouts.has(entry.id)));
    status.textContent = visibleNotes.length
      ? (visibleNotes.some(entry => entry.precision !== "checked") ? labels.pendingReview : "")
      : labels.empty;

    const source = data.sources[view.book <= 3 ? "203" : "210"];
    for (const entry of visibleNotes) {
      const card = noteCard(entry, source);
      card.open = (Boolean(view.section) && intersectsSection(entry, sections))
        || visibleNotes.length === 1 || entry.id === selectedNote;
      notes.append(card);
    }
    for (const [edition, sectionText] of indexed) {
      for (const [section, entries] of entriesBySection(visibleNotes, edition, sectionText)) {
        markSection(sectionText.get(section), entries, edition);
      }
    }
    if (visibleNotes.some(entry => entry.id === selectedNote)) selectNote(selectedNote);
  } catch (error) {
    if (version !== revision) return;
    status.textContent = labels.error;
    console.error(error);
  }
}

function readToggle() {
  const params = new URLSearchParams(location.search);
  toggle.checked = params.get("commentary") === "1";
  selectedNote = params.get("note");
}

function activateInlineNote(event) {
  const { key, target } = event;
  if ((key !== "Enter" && key !== " ") || !target.matches('.bellum-note-mark[role="button"]')) return;
  event.preventDefault();
  const activation = key === " " ? "keyup" : "keydown";
  if (event.type === activation && !event.repeat) target.click();
}

reader.addEventListener("keydown", activateInlineNote);
reader.addEventListener("keyup", activateInlineNote);

reader.addEventListener("click", async event => {
  const mark = event.target.closest(noteMarkers);
  const summary = event.target.closest(".bellum-commentary-note > summary");
  const selected = mark || summary?.parentElement;
  if (!selected) return;
  const id = selected.dataset.bellumNote;
  selectedNote = id;
  if (!toggle.checked && mark) {
    toggle.checked = true;
    changeUrl(params => {
      params.set("commentary", "1");
      params.set("note", id);
    }, "pushState");
    await refresh();
  } else {
    changeUrl(params => params.set("note", id));
  }
  if (mark) {
    for (const other of noteIds(mark).slice(1)) {
      const item = notes.querySelector('details[data-bellum-note="' + other + '"]');
      if (item) item.open = true;
    }
  }
  selectNote(id, Boolean(mark));
});

toggle.addEventListener("change", () => {
  changeUrl(params => {
    if (toggle.checked) params.set("commentary", "1");
    else {
      params.delete("commentary");
      params.delete("note");
    }
  }, "pushState");
  if (!toggle.checked) selectedNote = null;
  refresh();
});

document.addEventListener("bellum-view-rendered", event => {
  view = event.detail;
  refresh();
});

window.addEventListener("popstate", () => {
  readToggle();
  refresh();
});

readToggle();
