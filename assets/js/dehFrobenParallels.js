import {bookData, bellumData, element, indexText, sliceRows, appendReading} from "./frobenReader.js?v=20261128-froben-parallels";

const indexes = new Map();

export function loadFrobenIndex(work, book) {
  const key = work === "BJ" ? work : `AJ:${book}`;
  if (!indexes.has(key)) {
    const request = work === "BJ" ? bellumData() : bookData(String(book));
    indexes.set(key, request.then(data => indexText(data)).catch(error => {
      indexes.delete(key);
      throw error;
    }));
  }
  return indexes.get(key);
}

export function frobenSection(index, work, book, number) {
  const prefix = work === "BJ" ? "niese-bellum" : "niese-";
  const entry = index.byId.get(`${prefix}${book}-${number}`);
  const wrapper = element("tei-div2", undefined, {"data-niese-section": number});
  const label = element("tei-num", `[${number}] `, {class: "niese-generated"});
  wrapper.append(label);

  const fragments = (entry?.spans || []).map(span => sliceRows(index, span, false)).filter(parts => parts.length);
  if (!fragments.length) {
    wrapper.dataset.sourceAvailable = "false";
    wrapper.append(element("p", entry?.note || "Froben text is unavailable for this section.",
      {class: "structural-unavailable", role: "status", lang: "en"}));
    return wrapper;
  }

  const note = entry.note || (entry.status === "review" ? "The Froben alignment marks this section boundary for review." : "");
  if (note) wrapper.append(element("p", note, {class: "niese-correspondence-note", role: "note", lang: "en"}));
  const shown = new Set();
  const starts = new Map();
  for (const parts of fragments) appendReading(wrapper, parts, false, shown, undefined, [], starts);
  return wrapper;
}
