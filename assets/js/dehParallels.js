const t = (key, values) => window.ljLocale.t(key, values);

/* Isolated extension of reviewed DEH correspondences to both Josephus works. */
import {
  sources, romanBooks, bjTargets, componentCitation, publicationRecords,
  loadPublishedConcordance, createTextLoader, dehParagraphs, bellumIndex, bellumSection, namespaceIds
} from "./dehParallelsCore.js?v=20261127-bell-parallels";

import {ajSources, ajTargets, loadAjLayer, createAjTextLoader, ajSection} from "./dehAntiquitiesCore.js?v=20261127-bell-parallels";
import {dehReadingUrl, dehComparisonUrl, parallelReference, frobenSources} from "./dehParallelLinks.js?v=20261128-froben-parallels";
import {loadFrobenIndex, frobenSection} from "./dehFrobenParallels.js?v=20261128-froben-parallels";
const antiquitiesRomanBooks = [...romanBooks,"VIII","IX","X","XI","XII","XIII","XIV","XV","XVI","XVII","XVIII","XIX","XX"];
const bellKinds = {alternative_account: t("parallel_alt_account"), possible_allusion: t("parallel_allusion")};

function appendBellNote(component, ref) {
  if (!ref.bell) return;
  const {kind, pages, note} = ref.bell;
  const evidence = document.createElement("p");
  evidence.className = "parallel-editorial-note";
  evidence.textContent = (bellKinds[kind] || "") + "Bell (1977), " + pages + ". ";
  const commentary = document.createElement("span");
  commentary.lang = "en";
  commentary.textContent = note;
  evidence.append(commentary);
  component.append(evidence);
}

const initialize = () => {
  const panel = document.getElementById("deh-parallels");
  if (!panel) return;
  const reader = document.getElementById("reader-frame") || document.getElementById("pane-container");
  const settings = document.getElementById("display-settings");
  const bookMenu = document.getElementById("parallel-book");
  const chapterMenu = document.getElementById("parallel-chapter");
  const unitMenu = document.getElementById("parallel-unit");
  const dehMenu = document.getElementById("parallel-deh-source");
  const workMenu = document.getElementById("parallel-work");
  const froben = {language: "Latin", lang: "la"};
  const allSources = {...sources, ...ajSources, [frobenSources.BJ]: froben, [frobenSources.AJ]: froben};
  let concordance, ajPromise;
  const getAj = () => ajPromise ||= loadAjLayer(panel.dataset.ajAlignmentUrl,panel.dataset.ajAlignmentSha,concordance).then(layer => ({layer,load:createAjTextLoader(new URL(panel.dataset.xmlBase,window.location.href),layer)})).catch(e => {ajPromise=null;throw e;});
  const bjMenu = document.getElementById("parallel-bj-source");
  const returnLink = document.getElementById("parallel-return-josephus");
  const status = document.getElementById("parallel-status");
  const dehText = document.getElementById("parallel-deh-text");
  const bjText = document.getElementById("parallel-bj-text");
  const indexes = new WeakMap();
  let records = [], byId = new Map(), byCanonicalId = new Map();
  let navigation, loadText;
  let generation = 0;

  const comparisonUrl = (record, dehSource, source, work = bjTargets(record).length ? "BJ" : "AJ") => {
    const params = new URLSearchParams(window.location.search);
    const reference = (params.get("parallel-work") || "BJ") === work ? params.get("parallel-ref") : null;
    return dehComparisonUrl(window.location.href, record, {dehSource, source, work, reference});
  };
  const josephusReadingUrl = (work, source, book, section) => {
    const url = new URL(work === "AJ" ? panel.dataset.antiquitiesUrl : panel.dataset.bellumUrl, window.location.href);
    url.searchParams.set("book", book);
    url.searchParams.set("niese", section);
    if (source === frobenSources[work]) {
      url.searchParams.set("froben", "1");
    } else {
      // The ordinary Bellum reader retains its existing Greek source key.
      const readerSource = work === "AJ" ? ajSources[source].readerKey : source === "niese" ? "current" : source;
      url.searchParams.set(allSources[source].language.toLowerCase(), readerSource);
    }
    return url;
  };
  const fillMenu = (menu, options, selected) => {
    menu.replaceChildren(...options.map(([label, value]) => new Option(label, String(value))));
    menu.value = String(selected);
  };
  const selectRecord = record => {
    fillMenu(bookMenu, [...new Set(records.map(entry => entry.deh.book))]
      .map(book => [t("reader_book_number",{number:romanBooks[book]}), book]), record.deh.book);
    fillMenu(chapterMenu, [...new Set(records.filter(entry => entry.deh.book === record.deh.book)
      .map(entry => entry.deh.chapter))].map(chapter => [t("reader_chapter_number",{number:chapter}), chapter]), record.deh.chapter);
    fillMenu(unitMenu, records.filter(entry => entry.deh.book === record.deh.book && entry.deh.chapter === record.deh.chapter)
      .map(entry => [`DEH ${entry.deh.citation}`, entry.id]), record.id);
  };
  const renderComparison = async record => {
    const currentGeneration = ++generation;
    const dehSource = dehMenu.value, bjSource = bjMenu.value, work = workMenu.value;
    const isFroben = bjSource === frobenSources[work];
    const shareUrl = comparisonUrl(record, dehSource, bjSource, work);
    const reference = parallelReference(record, work, shareUrl.searchParams.get("parallel-ref"));
    dehText.replaceChildren();
    bjText.replaceChildren();
    dehText.lang = sources[dehSource].lang;
    bjText.lang = allSources[bjSource].lang;
    status.textContent = t("parallel_loading");
    document.getElementById("parallel-deh-title").textContent = `DEH ${record.deh.citation}`;
    document.getElementById("parallel-deh-identity").textContent = t("parallel_identity_" + dehSource);
    document.getElementById("parallel-bj-identity").textContent = t(isFroben ? "parallel_froben_identity" : "parallel_identity_" + bjSource);
    document.getElementById("parallel-close").href = dehReadingUrl(window.location.href, record);
    document.getElementById("parallel-share").href = shareUrl;
    if (returnLink) {
      returnLink.hidden = !reference;
      if (reference) {
        const books = work === "AJ" ? antiquitiesRomanBooks : romanBooks;
        returnLink.href = josephusReadingUrl(work, bjSource, reference.book, reference.section);
        returnLink.textContent = t("parallel_return_reference",{work:t(work === "AJ" ? "parallel_aj" : "parallel_bj"),citation:`${books[reference.book]}.${reference.section}`});
      }
    }
    const markReference = (fragment, book, section) => {
      if (reference?.book === book && reference.section === section) fragment.classList.add("parallel-reference-section");
      return fragment;
    };
    try {
      // Verify the selected canonical target before showing either source.
      const canonical = await loadText("ussani", record.deh.book);
      if (dehParagraphs(canonical, record, "ussani").length !== 1) throw new Error(`Canonical DEH ${record.deh.citation} is unavailable.`);
      const paragraphs = dehParagraphs(await loadText(dehSource, record.deh.book), record, dehSource);
      if (!paragraphs.length) throw new Error(`DEH ${record.deh.citation} is unavailable in this source.`);
      const fragment = document.createElement("div");
      paragraphs.forEach(paragraph => fragment.appendChild(paragraph.cloneNode(true)));
      if (dehSource === "ussani") fragment.querySelectorAll("tei-unclear:empty").forEach(marker => { marker.textContent = "†"; });
      const components = document.createElement("ol");
      components.className = "parallel-components";
      if (work === "AJ") {
        const aj = await getAj();
        const entry = aj.layer.records.find(r => r.id === record.id);
        if (!entry) throw new Error("No AJ correspondence recorded for this unit.");
        for (const [i,c] of entry.components.entries()) {
          const ref = c.frozen_target ?? c.target;
          const item = document.createElement("li");
          item.dataset.order = ref.order;
          item.dataset.book = ref.book;
          item.dataset.componentId = c.component_id;
          const heading=document.createElement("h4");heading.textContent=`AJ ${antiquitiesRomanBooks[ref.book]}.${ref.section_start}${ref.section_end!==ref.section_start?`–${ref.section_end}`:""}`;item.append(heading);
          appendBellNote(item, ref);
          if (c.display_note) {const note=document.createElement("p");note.className="parallel-editorial-note";note.textContent=c.display_note;note.lang="en";item.append(note);}
          for (const a of c.annotations) {const note=document.createElement("p");note.className="parallel-editorial-note";note.lang="en";note.textContent=`${a.raw_token} — ${a.interpretation} (${a.editorial_decision})`;item.append(note);}
          const data = isFroben ? await loadFrobenIndex(work, ref.book) : await aj.load(bjSource, ref.book);
          for (const section of c.sections[allSources[bjSource].language]) {
            const excerpt = isFroben ? frobenSection(data, work, ref.book, section.number) : ajSection(data, section);
            item.append(markReference(namespaceIds(excerpt, `parallel-aj-${i}-${section.number}`), ref.book, section.number));
          }
          const link = document.createElement("a");
          link.href = josephusReadingUrl(work, bjSource, ref.book, ref.section_start);
          link.textContent = t("parallel_open_aj",{citation:`${antiquitiesRomanBooks[ref.book]}.${ref.section_start}`});
          item.append(link);
          components.append(item);
        }
      }
      // Filter BJ without sorting, merging or deduplicating authoritative targets.
      for (const [componentIndex, ref] of (work === "BJ" ? bjTargets(record) : []).entries()) {
        const data = isFroben ? await loadFrobenIndex(work, ref.book) : await loadText(bjSource, ref.book);
        if (!isFroben && !indexes.has(data)) indexes.set(data, bellumIndex(data, bjSource, ref.book));
        const component = document.createElement("li");
        component.dataset.order = ref.order;
        component.dataset.book = ref.book;
        component.dataset.relationshipRole = ref.relationship_role;
        const heading = document.createElement("h4");
        heading.textContent = componentCitation(ref);
        component.appendChild(heading);
        appendBellNote(component, ref);
        if (ref.relationship_role === "supplementary_parallel") {
          const note = document.createElement("p");
          note.className = "parallel-editorial-note";
          note.textContent = t("parallel_supplementary");
          component.appendChild(note);
        }
        for (let section = ref.section_start; section <= ref.section_end; section += 1) {
          const excerpt = isFroben ? frobenSection(data, work, ref.book, section) : bellumSection(indexes.get(data), section);
          component.appendChild(markReference(namespaceIds(excerpt, `parallel-bj-${componentIndex}-${section}`), ref.book, section));
        }
        const link = document.createElement("a");
        link.href = josephusReadingUrl(work, bjSource, ref.book, ref.section_start);
        link.textContent = t("parallel_open_bj",{citation:`${romanBooks[ref.book]}.${ref.section_start}`});
        component.appendChild(link);
        components.appendChild(component);
      }
      if (generation !== currentGeneration) return;
      dehText.appendChild(namespaceIds(fragment, "parallel-deh"));
      bjText.appendChild(components);
      status.textContent = "";
    } catch (error) {
      if (generation !== currentGeneration) return;
      status.textContent = window.ljLocale.lang === "fr" ? t("parallel_failed_generic") : t("parallel_failed_read",{reason:error.message});
    }
  };
  const refresh = () => {
    document.querySelectorAll(".deh-parallel-link").forEach(link => link.remove());
    // One reader traversal instead of one scan for every concordance record.
    const canonicalIds = new Set([...document.querySelectorAll("#latin tei-p[id]")].map(paragraph => paragraph.id));
    document.querySelectorAll("#latin tei-p, #english tei-p").forEach(paragraph => {
      const targets = [paragraph.id, ...(paragraph.getAttribute("sameAs") || "").split(/\s+/).map(target => target.split("#").pop())];
      const record = targets.map(target => byCanonicalId.get(target)).find(Boolean);
      if (!record || !canonicalIds.has(record.deh.xml_id)) return;
      const link = document.createElement("a");
      link.className = "deh-parallel-link";
      link.href = comparisonUrl(record, paragraph.closest("#latin") ? "ussani" : "pollard");
      link.textContent = ajTargets(record).length ? (bjTargets(record).length ? t("parallel_with_josephus") : t("parallel_with_aj")) : t("parallel_with_bj");
      link.setAttribute("aria-label", t("parallel_comparison_label",{citation:record.deh.citation,work:t(ajTargets(record).length ? "parallel_josephus" : "parallel_bj")}));
      paragraph.after(link);
    });
    const params = new URLSearchParams(window.location.search);
    const record = byId.get(params.get("parallel"));
    const matches = record && canonicalIds.has(record.deh.xml_id) && navigation?.book === record.deh.book
      && Number(navigation.chapter) === record.deh.chapter
      && Number(navigation.num) === Number(record.deh.xml_id.match(/num(\d+)$/)?.[1])
      && navigation.level === "section-level";
    panel.hidden = !matches;
    reader.hidden = Boolean(matches);
    settings.hidden = Boolean(matches);
    if (!matches) {
      generation += 1;
      dehText.replaceChildren();
      bjText.replaceChildren();
      status.textContent = "";
      return;
    }
    selectRecord(record);
    dehMenu.value = ["pollard", "ussani"].includes(params.get("deh-source")) ? params.get("deh-source") : "pollard";
    const works=[...(bjTargets(record).length?["BJ"]:[]),...(ajTargets(record).length?["AJ"]:[])];
    fillMenu(workMenu,works.map(w=>[w==="BJ"?"Bellum Judaicum":"Antiquitates Judaicae",w]),works.includes(params.get("parallel-work"))?params.get("parallel-work"):works[0]);
    configureWitness(params);
    renderComparison(record);
  };
  const configureWitness = params => {
    const aj=workMenu.value==="AJ";
    document.getElementById("parallel-bj-title").textContent=aj?"Antiquitates Judaicae":"Bellum Judaicum";
    document.getElementById("parallel-josephus-source-label").textContent=aj?t("parallel_aj_source"):t("parallel_bellum_source");
    const frobenOption = [t("parallel_froben"), frobenSources[workMenu.value]];
    const options = aj
      ? [[t("parallel_niese"), "aj_niese"], [t("parallel_bamberg"), "aj_latin"], frobenOption, [t("parallel_whiston"), "aj_whiston"]]
      : [[t("parallel_niese"), "niese"], [t("parallel_cardwell"), "cardwell"], frobenOption, [t("parallel_whiston"), "whiston"]];
    const selectedFroben = Object.values(frobenSources).includes(bjMenu.value);
    const value = params ? params.get(aj ? "aj-source" : "bj-source") : selectedFroben ? frobenOption[1] : null;
    fillMenu(bjMenu, options, options.some(option => option[1] === value) ? value : aj ? "aj_whiston" : "whiston");
  };
  document.addEventListener("deh-view-rendered", event => { navigation = event.detail; refresh(); });
  const navigate = record => {
    if (record) window.location.assign(comparisonUrl(record, dehMenu.value, bjMenu.value, (workMenu.value === "AJ" && ajTargets(record).length) ? "AJ" : bjTargets(record).length ? "BJ" : "AJ"));
  };
  bookMenu.addEventListener("change", () => navigate(records.find(record => record.deh.book === Number(bookMenu.value))));
  chapterMenu.addEventListener("change", () => navigate(records.find(record => record.deh.book === Number(bookMenu.value)
    && record.deh.chapter === Number(chapterMenu.value))));
  unitMenu.addEventListener("change", () => navigate(byId.get(unitMenu.value)));
  workMenu.addEventListener("change", () => {configureWitness();const record=byId.get(unitMenu.value);window.history.pushState({},"",comparisonUrl(record,dehMenu.value,bjMenu.value,workMenu.value));renderComparison(record);});
  [dehMenu, bjMenu].forEach(menu => menu.addEventListener("change", () => {
    const record = byId.get(unitMenu.value);
    if (!record) return;
    window.history.pushState({}, "", comparisonUrl(record, dehMenu.value, bjMenu.value, (workMenu.value === "AJ" && ajTargets(record).length) ? "AJ" : bjTargets(record).length ? "BJ" : "AJ"));
    renderComparison(record);
  }));
  loadPublishedConcordance(panel.dataset.alignmentUrl).then(data => {
    publicationRecords(data);
    concordance=data;
    records = data.records.filter(r=>bjTargets(r).length || ajTargets(r).length);
    byId = new Map(records.map(record => [record.id, record]));
    byCanonicalId = new Map(records.map(record => [record.deh.xml_id, record]));
    loadText = createTextLoader(new URL(panel.dataset.xmlBase, window.location.href), data.canonical_xml_sha256);
    panel.dataset.reviewedRecords = data.records.length;
    panel.dataset.eligibleRecords = records.length;
    refresh();
  }).catch(error => {
    if (new URLSearchParams(window.location.search).has("parallel")) {
      panel.hidden = false;
      status.textContent = window.ljLocale.lang === "fr" ? t("parallel_failed_generic") : t("parallel_failed",{reason:error.message});
      const url = new URL(window.location.href);
      ["parallel", "deh-source", "bj-source", "parallel-work", "aj-source", "parallel-ref"].forEach(key => url.searchParams.delete(key));
      document.getElementById("parallel-close").href = url;
    }
  });
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize);
else initialize();
