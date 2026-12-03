const requests = new Map();
const editions = ["latin", "english", "millet", "modern", "lauro"];

export function loadStarts(book) {
  if (!requests.has(book)) {
    const key = String(book).padStart(2, "0");
    const url = new URL(`../data/deh-pollard-markers/book-${key}.json`, import.meta.url);
    url.search = new URL(import.meta.url).search;
    requests.set(book, (async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Pollard starts for Book ${book} are unavailable.`);
      const data = await response.json();
      if (data.schema !== 1 || data.book !== book || !editions.every(edition => data[edition])) {
        throw new Error(`Invalid Pollard starts for Book ${book}.`);
      }
      return data;
    })().catch(error => {
      requests.delete(book);
      throw error;
    }));
  }
  return requests.get(book);
}

// A checksum of the normalized TEI prose guards against stale offset maps.
export function textChecksum(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function markerElement([, numbers, prologue, qualification]) {
  const first = numbers[0];
  const last = numbers.at(-1);
  const range = numbers.length > 1 && last - first + 1 === numbers.length;
  const label = range ? `${first}–${last}` : numbers.join(", ");
  const name = `Pollard ${prologue ? "Prologue " : ""}${numbers.length === 1 ? "section" : "sections"} ${label}`;
  const marker = document.createElement("span");
  marker.className = "pollard-marker";
  marker.dataset.pollard = numbers.join(",");
  const sign = numbers.length === 1 ? "§" : "§§";
  marker.dataset.label = `${sign}${label}${prologue ? " (prol.)" : ""}`;
  if (prologue) marker.dataset.prologue = "";
  marker.setAttribute("role", "note");
  marker.setAttribute("aria-label", qualification ? `${name}, ${qualification}` : name);
  marker.title = qualification ? `${name} · ${qualification}` : name;
  return marker;
}

function insertMarker(node, offset, marker) {
  node.splitText(offset).before(markerElement(marker));
}

export function decorateTei(view, records) {
  if (!records) return;
  const paragraphs = view.matches?.("tei-p[id]") ? [view] : view.querySelectorAll("tei-p[id]");
  for (const paragraph of paragraphs) {
    const record = records[paragraph.id];
    if (!record) continue;
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT, node =>
      node.parentElement.closest("tei-num, tei-note, [data-original], .text-annotations")
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    const words = [];
    const positions = [];
    let node, offset = 0, space = false;
    while ((node = walker.nextNode())) {
      for (const match of node.data.matchAll(/\s+|\S+/gu)) {
        const text = match[0];
        if (/^\s/u.test(text)) {
          space = offset > 0;
          continue;
        }
        if (space) {
          words.push(" ");
          offset++;
          space = false;
        }
        positions.push({node, index: match.index, start: offset, end: offset + text.length});
        words.push(text);
        offset += text.length;
      }
    }
    if (textChecksum(words.join("")) !== record.checksum) continue;

    // Work backwards so splitting a text node preserves its earlier offsets.
    let word = positions.length - 1;
    for (let index = record.starts.length - 1; index >= 0; index--) {
      const marker = record.starts[index];
      const [start] = marker;
      while (word >= 0 && positions[word].start > start) word--;
      const target = positions[word];
      if (target && start < target.end) insertMarker(target.node, target.index + start - target.start, marker);
    }
  }
}

// The source panes express alignment coordinates in UTF-16 offsets into a
// source line or a modernised paragraph. Empty markers preserve textContent.
export function decorateText(node, start, markers) {
  if (!node || !markers) return;
  const end = start + node.length;
  for (let index = markers.length - 1; index >= 0; index--) {
    const marker = markers[index];
    const [offset] = marker;
    if (offset >= start && offset < end) insertMarker(node, offset - start, marker);
  }
}

export function decorateSourceLine(line, marks, outsideClass) {
  if (!marks) return;
  for (const atom of line.children) {
    if (atom.classList.contains(outsideClass)) continue;
    let offset = Number(atom.dataset.startUtf16);
    for (const part of [...atom.childNodes]) {
      const length = part.textContent.length;
      if (part.nodeType === Node.TEXT_NODE) decorateText(part, offset, marks);
      offset += length;
    }
  }
}
