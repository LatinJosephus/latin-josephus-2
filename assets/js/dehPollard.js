const t = (key, values) => window.ljLocale.t(key, values);

const labels = () => ({
  checked: t("pollard_checked"),
  whole: t("pollard_whole"),
  "checked-shared": t("pollard_checked_shared"),
  partial: t("pollard_partial"),
  omitted: t("pollard_omitted"),
  draft: t("pollard_draft"),
  "draft-shared": t("pollard_draft_shared"),
  shared: t("pollard_shared"),
  context: t("pollard_context")
});
const priority = ["context", "omitted", "partial", "draft-shared", "draft", "shared", "checked-shared", "checked", "whole"];
const sourceKeys = {millet: "millet1556", modern: "millet1556", lauro: "lauro1544"};

export async function loadBook(number) {
  const key = String(number).padStart(2, "0");
  const url = new URL("../data/deh-pollard/book-" + key + ".json?v=2", import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(t("pollard_load_error", {book: bookLabel(number)}));
  const book = await response.json();
  if (book.schema !== 2 || book.book !== number || !Array.isArray(book.units)
    || !Array.isArray(book.sections) || !book.sections.length || !Array.isArray(book.prologue)) {
    throw new Error(t("pollard_bad_index"));
  }
  return book;
}

export const bookLabel = number => ["Prol.", "I", "II", "III", "IV", "V"][number];
export const reference = section => "DEH " + bookLabel(section.b) + " §" + section.n;

export function citation(book, section) {
  const places = section.parts.map(part => book.units[part.i].ref);
  return bookLabel(section.b) + " §" + section.n + " (Ussani " + places.join(", ") + ")";
}

function element(name, text, className) {
  const result = document.createElement(name);
  if (text != null) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function latinPart(parent, unit, a, b) {
  const inline = element("span", null, "pollard-latin-part");
  inline.setAttribute("sameAs", "#" + unit.id);
  inline.dataset.sourceStart = a;
  inline.dataset.sourceEnd = b;
  const marks = unit.m.filter(([,lo,hi]) => hi>a && lo<b);
  const edges = [...new Set([a,b,...marks.flatMap(([,lo,hi]) => [Math.max(a,lo),Math.min(b,hi)])])].sort((x,y) => x-y);
  edges.slice(0,-1).forEach((lo,index) => {
    const hi = edges[index+1];
    let content = document.createTextNode(unit.t.slice(lo,hi));
    for (const [kind,start,end] of marks) {
      if (start>lo || end<hi) continue;
      const span = element("tei-" + kind);
      span.append(content);
      content = span;
    }
    inline.append(content);
  });
  parent.append(inline);
}

export function textView(language, book, section) {
  const view = element("div", null, "pollard-text");
  view.dataset.pollard = section.n;
  if (language === "Latin") {
    const paragraph = element("tei-p", null, "pollard-latin-text");
    section.parts.forEach((q,i) => {
      const unit = book.units[q.i];
      if (i) paragraph.append(" ");
      latinPart(paragraph,unit,q.a,q.b);
    });
    view.append(paragraph);
  } else {
    const scope = {
      checked: t("pollard_checked"),
      whole: t("pollard_whole"),
      aligned: t("pollard_correspondence"),
      shared: t("pollard_shared_english")
    };
    const label = element("p", scope[section.english] || scope.aligned, "pollard-correlation");
    label.dataset.extent = section.english;
    view.append(label);
    for (const q of section.parts) {
      const unit = book.units[q.i];
      const paragraph = element("tei-p", unit.e.slice(q.x,q.y).trim());
      paragraph.setAttribute("sameAs", "#" + unit.eid);
      view.append(paragraph);
    }
  }
  return view;
}

export function updateHeader(header, book, section) {
  header.hidden = !section;
  header.replaceChildren();
  if (!section) return;
  const row = element("p", null, "pollard-references");
  for (const part of section.parts) {
    const unit = book.units[part.i];
    const a = element("a", "Ussani " + unit.ref);
    const link = new URL(location.href);
    for (const key of ["pollard", "ussaniPage", "parallel", "parallel-work", "view"]) link.searchParams.delete(key);
    link.searchParams.set("book", book.book);
    link.searchParams.set("chapter",unit.c);
    link.searchParams.set("unit",unit.u);
    a.href = link.href;
    row.append(a);
  }
  const page = section.p1 === section.p2 ? "p. " + section.p1 : "pp. " + section.p1 + "–" + section.p2;
  const printed = element("span", "CSEL 66.1, " + page, "pollard-pages");
  const lines = section.l1 ? element("span", ", near line " + section.l1, "pollard-lines") : null;
  if (lines) printed.append(lines);
  row.append(printed);
  header.append(row);
}

export function translationReading(node, number) {
  const override = node.fine?.[number];
  if (override) return override;
  const [a,b,first,last,mode] = node.runs.find(([, ,start,end])=>start<=number && number<=end);
  return {ranges:[[a,b]],mode,with: mode!=="shared" || first===last ? [] :
    Array.from({length:last-first+1},(_,index)=>first+index).filter(n=>n!==number)};
}

function extent(units, edition, number) {
  const readings = units.map(unit => {
    const node = unit.translations[edition];
    return {unit,node,...translationReading(node,number)};
  });
  const modes = new Set(readings.map(r=>r.mode));
  if (modes.size>1 && modes.delete("omitted")) modes.add("partial");
  return {mode:priority.find(key=>modes.has(key)),readings};
}

export function sourceIntervals(node, start, end) {
  return node.src.flatMap(([a,z,id,x,,page]) => {
    const lo=Math.max(a,start), hi=Math.min(z,end);
    return lo<hi ? [{lo,hi,id,a:x+lo-a,b:x+hi-a,page}] : [];
  });
}

function uniqueStart(text, start, native, seen) {
  let position = start;
  for (const p of native) {
    if (text.slice(position,p.lo).trim()) break;
    const first = seen.find(s => s.id===p.id && s.a<=p.a && s.b>p.a);
    if (!first) break;
    position = p.lo + Math.min(p.b,first.b)-p.a;
    if (position<p.hi) break;
  }
  return position;
}

function printedSource(edition, number, fallback) {
  const url = new URL(fallback);
  if (number) url.searchParams.set(edition === "lauro" ? "lauro-page" : "millet-page", number);
  const link = element("a", "Printed source");
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function translationText(container, info, edition, section, context) {
  const badge = element("p", labels()[context ? "context" : info.mode], "pollard-correlation");
  badge.lang = "en";
  badge.dataset.extent = context ? "context" : info.mode;
  container.replaceChildren(badge);
  const seen = [];
  for (const read of info.readings) {
    const node = read.node;
    const ranges = context ? [[0,node.t.length]] : read.ranges;
    const piece = element("div", null, "pollard-translation-part");
    const detail = element("p", info.readings.length>1 ? "Ussani " + read.unit.ref + " · " : "", "pollard-source");
    const firstPage = ranges.length ? sourceIntervals(node,...ranges[0])[0]?.page : null;
    detail.append(printedSource(edition,firstPage,node.url));
    if (!context && read.with?.length) detail.append(t("pollard_shared_with", {references: read.with.map(n=>bookLabel(section.b)+" §"+n).join(", ")}));
    piece.append(detail);
    for (const [start,end] of ranges) {
      const native = sourceIntervals(node,start,end);
      const a = uniqueStart(node.t,start,native,seen);
      seen.push(...native);
      const text = node.t.slice(a,end).trim();
      if (text) {
        const paragraph = element("p",text,"pollard-translation-text");
        paragraph.lang = edition === "lauro" ? "it" : "fr";
        piece.append(paragraph);
      }
    }
    const note = !context && read.note ? read.note : context ? node.note : "";
    if (note) piece.append(element("p",note,"pollard-source"));
    if (piece.childElementCount>1 || !ranges.length) container.append(piece);
  }
}

export function translationView(edition, selection) {
  const {section,units} = selection;
  const info = extent(units,edition,section.n);
  const view = element("div", null, "pollard-translation");
  view.dataset.pollard = section.n;
  view.dataset.edition = edition;
  view.dataset.source = sourceKeys[edition];
  const text = element("div");
  const canExpand = info.readings.some(r => r.ranges.length!==1 ||
    r.ranges[0][0]!==0 || r.ranges[0][1]!==r.node.t.length);
  const contextButton = element("button", t("pollard_show_context"), "pollard-context");
  contextButton.type = "button";
  contextButton.setAttribute("aria-expanded","false");
  let context = false;
  contextButton.addEventListener("click", () => {
    context = !context;
    contextButton.textContent = context ? t("pollard_show_passage") : t("pollard_show_context");
    contextButton.setAttribute("aria-expanded",String(context));
    translationText(text,info,edition,section,context);
  });
  if (canExpand) view.append(contextButton);
  view.append(text);
  translationText(text,info,edition,section,context);
  return view;
}
