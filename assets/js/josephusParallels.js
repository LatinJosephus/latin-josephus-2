import {loadPublishedConcordance} from "./dehParallelsCore.js?v=20261127-bell-parallels";
import {dehComparisonUrl, josephusParallelBooks, frobenSources} from "./dehParallelLinks.js?v=20261128-froben-parallels";

const sourcesByWork = {
  BJ: {latin: ["ussani", "cardwell"], english: ["pollard", "whiston"], greek: ["ussani", "niese"]},
  AJ: {latin: ["ussani", "aj_latin"], english: ["pollard", "aj_whiston"], greek: ["ussani", "aj_niese"]}
};
const nonNarrative = "tei-teiheader, tei-note, tei-app, tei-rdg, tei-back, .structural-unavailable, [data-original]";

const inlineLocations = (pane, section) => {
  // Section view already knows the exact reference, including a section starting mid-paragraph.
  if (section !== null) {
    const paragraph = [...pane.querySelectorAll("tei-p")].findLast(node =>
      !node.hidden && !node.closest(nonNarrative) && node.textContent.trim());
    return paragraph ? [[paragraph, [section]]] : [];
  }

  const locations = new Map();
  for (const marker of pane.querySelectorAll("[data-deh-parallel-sections]")) {
    const paragraph = marker.closest("tei-p");
    if (!paragraph || paragraph.hidden || marker.closest(nonNarrative)) continue;
    if (!locations.has(paragraph)) locations.set(paragraph, new Set());
    const sections = locations.get(paragraph);
    marker.dataset.dehParallelSections.split(" ").forEach(number => sections.add(Number(number)));
  }
  return locations;
};

const reader = document.getElementById("pane-container");
if (reader?.dataset.work) {
  const {work, dehUrl, alignmentUrl} = reader.dataset;
  const dehBase = new URL(dehUrl, window.location.href);
  const t = window.ljLocale.t;
  const workName = t(work === "AJ" ? "parallel_aj" : "parallel_bj");
  let books, pending, view;

  function comparisonLinks(book, section, dehSource, source, label = "") {
    const matches = books.get(book)?.get(section);
    if (!matches) return [];

    return [...matches.values()].map(({record, supplementary, possibleAllusion}) => {
      const link = document.createElement("a");
      const reference = `${book}.${section}`;
      const destination = `DEH${matches.size > 1 ? ` ${record.deh.citation}` : ""}`;
      const qualifier = possibleAllusion ? t("josephus_possible_allusion") : supplementary ? t("josephus_supplementary") : "";
      link.className = "deh-parallel-link josephus-parallel-link";
      link.href = dehComparisonUrl(dehBase, record, {work, source, dehSource, reference});
      link.textContent = t("josephus_compare", {reference: label ? ` ${label}` : "", destination, qualifier});
      link.setAttribute("aria-label", t("josephus_compare_aria", {work: workName, reference, citation: record.deh.citation, qualifier}));
      return link;
    });
  }

  function addFrobenLinks() {
    const reading = reader.querySelector("#froben:not([hidden]) #froben-source");
    if (!books || !reading || reading.querySelector("[data-froben-deh-links]")) return;

    const pattern = work === "AJ" ? /^niese-(\d+)-(\d+)$/ : /^niese-bellum(\d+)-(\d+)$/;
    const linksFor = (id, exact) => {
      const match = pattern.exec(id);
      if (!match) return [];
      const book = Number(match[1]), section = Number(match[2]);
      return comparisonLinks(book, section, "ussani", frobenSources[work], exact ? "" : `${book}.${section}`);
    };

    const exact = reading.dataset.frobenNiese;
    const ids = new Set([...reading.querySelectorAll("[data-froben-niese]")].map(node => node.dataset.frobenNiese));
    const links = exact ? linksFor(exact, true) : [...ids].flatMap(id => linksFor(id, false));
    if (!links.length) return;

    const group = document.createElement(exact ? "div" : "details");
    group.dataset.frobenDehLinks = "";
    group.lang = window.ljLocale.lang;
    if (exact) {
      group.append(...links);
      reading.append(group);
    } else {
      const title = document.createElement("summary");
      title.textContent = t("josephus_deh_parallels");
      const list = document.createElement("ul");
      for (const link of links) {
        const item = document.createElement("li");
        item.append(link);
        list.append(item);
      }
      group.append(title, list);
      reading.prepend(group);
    }
  }

  const updateLinks = () => {
    reader.querySelectorAll(".josephus-parallel-link").forEach(link => {
      if (!link.closest("#froben-source")) link.remove();
    });
    const book = Number(view.book);
    const sections = books.get(book);
    if (!view.available || view.level === "contents-level" || !sections) return;

    const exact = view.level === "niese-level";
    const selection = exact ? view.section : null;
    if (exact && !sections.has(selection)) return;

    for (const [language, [dehSource, source]] of Object.entries(sourcesByWork[work])) {
      const pane = reader.querySelector(`#${language}`);
      if (!pane) continue;

      for (const [paragraph, numbers] of inlineLocations(pane, selection)) {
        const links = [...numbers].flatMap(section => comparisonLinks(book, section, dehSource, source, exact ? "" : `§${section}`));
        if (links.length) paragraph.after(...links);
      }
    }
  };

  document.addEventListener("froben-view-rendered", addFrobenLinks);
  const viewEvent = work === "AJ" ? "antiquities-view-rendered" : "bellum-view-rendered";
  document.addEventListener(viewEvent, event => {
    // The rendered view may precede the corresponding URL update.
    view = event.detail;
    if (books) {
      updateLinks();
    } else if (!pending && view.available && view.level !== "contents-level" && Number(view.book) > 0) {
      pending = loadPublishedConcordance(alignmentUrl).then(data => {
        books = josephusParallelBooks(data, work);
        updateLinks();
        addFrobenLinks();
      }).catch(error => {
        console.warn("Could not load DEH parallels.", error);
      }).finally(() => { pending = null; });
    }
  });
}
