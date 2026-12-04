(() => {
  const root = document.getElementById('ljm-manuscripts');
  if (!root) return;

  const form = root.querySelector('.ljm-filters');
  const { query, work, online } = form.elements;
  const {lang, t} = window.ljLocale;
  const translations = root.querySelector("#manuscript-catalogue-fr")
    || document.getElementById("manuscript-catalogue-fr");

  if (lang === "fr" && translations) {
    const {dates, labels, places, paragraphs, phrases} = JSON.parse(translations.textContent);
    const notes = new Map(paragraphs);
    const lookup = (index, value) => Object.hasOwn(index, value) ? index[value] : value;

    function translateText(text, cataloguePhrases = phrases) {
      const value = text.trim();
      const label = lookup(labels, value);
      if (label !== value) return text.replace(value, label);
      return cataloguePhrases.reduce((result, [english, french]) => result.replaceAll(english, french), text)
        .replace(/\b(\d+) leaves\b/g, "$1 feuillets");
    }

    function translateNodes(element) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement.closest(".ljm-ms-id, [lang='la']")) node.data = translateText(node.data);
      }
    }

    function translateNote(paragraph) {
      const key = paragraph.textContent.replace(/\s+/g, " ").trim();
      const translation = notes.get(key);
      if (!translation) {
        if (key.startsWith("Other shelfmarks or catalogue numbers:")) translateNodes(paragraph);
        else paragraph.lang = "en";
        return;
      }
      const links = [...paragraph.querySelectorAll("a")];
      const template = document.createElement("template");
      template.innerHTML = translation;
      const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
      const references = [];
      while (walker.nextNode()) {
        if (/\{ref\d+\}/.test(walker.currentNode.data)) references.push(walker.currentNode);
      }
      for (const node of references) {
        const text = node.data.split(/(\{ref\d+\})/);
        node.replaceWith(...text.map(part => {
          const index = /^\{ref(\d+)\}$/.exec(part);
          if (!index) return part;
          const link = links[Number(index[1]) - 1];
          if (link) translateNodes(link);
          return link || part;
        }));
      }
      paragraph.replaceChildren(template.content);
    }

    for (const row of root.querySelectorAll("tbody tr")) {
      const name = row.querySelector(".ljm-name")?.firstChild;
      if (name?.nodeType === Node.TEXT_NODE) {
        name.data = name.data.replace(/^([^,]+),/, (prefix, city) => lookup(places, city) + ",");
      }
      const date = row.cells[2];
      const localizedDate = lookup(dates, date.textContent.trim());
      if (localizedDate !== date.textContent.trim()) date.textContent = localizedDate;
      const repository = row.querySelector(".ljm-repository");
      if (repository) translateNodes(repository);
      for (const cell of [row.cells[1], row.cells[3], row.cells[4], row.cells[5]]) translateNodes(cell);
      for (const annotation of row.querySelectorAll(".ljm-notes li, .ljm-status")) translateNodes(annotation);
      for (const paragraph of row.querySelectorAll(".ljm-notes p")) translateNote(paragraph);
      for (const element of row.querySelectorAll("[title]:not(.ljm-ms-id)")) element.title = translateText(element.title);
    }
  }
  const groups = [...root.querySelectorAll('.ljm-record-group')];
  const counter = root.querySelector('.ljm-result-count');
  const empty = root.querySelector('.ljm-empty');
  const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const entries = [...root.querySelectorAll('tbody tr')].map(row => {
    const code = row.querySelector('.ljm-ms-id')?.textContent || '';
    return { row, searchText: fold(row.dataset.search + " " + code + (lang === "fr" ? " " + row.querySelector(".ljm-name").textContent + " " + row.cells[2].textContent : "")) };
  });

  function filter() {
    const terms = fold(query.value).trim().split(/\s+/).filter(Boolean);
    for (const { row, searchText } of entries) {
      const data = row.dataset;
      const matchesText = terms.every(term => searchText.includes(term));
      const matchesWork = !work.value || data.work.split(' ').includes(work.value);
      const matchesOnline = !online.value ||
        (online.value === 'none' ? data.linked === '0' : data[online.value] === '1');
      row.hidden = !(matchesText && matchesWork && matchesOnline);
    }

    const [main, related] = groups.map(group => {
      const count = group.querySelectorAll('tbody tr:not([hidden])').length;
      group.hidden = count === 0;
      return count;
    });
    const mainLabel = t(main === 1 ? "ms_count_one" : "ms_count_many", {count: main});
    const relatedLabel = t(related === 1 ? "ms_count_epitome_one" : "ms_count_epitome_many", {count: related});
    counter.textContent = mainLabel + " · " + relatedLabel;
    empty.hidden = main + related !== 0;
  }

  function revealLinkedRow() {
    const target = document.getElementById(location.hash.slice(1));
    const row = target?.closest('tbody tr[data-search]');
    if (!row || !root.contains(row) || !row.hidden) return;

    form.reset();
    filter();
    target.scrollIntoView({ block: 'start' });
  }

  query.addEventListener('input', filter);
  work.addEventListener('change', filter);
  online.addEventListener('change', filter);
  form.addEventListener('reset', () => setTimeout(filter, 0));
  window.addEventListener('hashchange', revealLinkedRow);
  document.addEventListener('DOMContentLoaded', () => {
    filter();
    revealLinkedRow();
  }, {once: true});
})();
