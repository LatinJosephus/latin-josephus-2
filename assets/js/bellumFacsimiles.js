(() => {
  const toggle = document.getElementById("facsimiles-pane-select");
  const panel = document.getElementById("antiquities-facsimiles") || document.getElementById("bellum-facsimiles");
  if (!toggle || !panel) return;
  const {lang, t, editorial} = window.ljLocale;
  const caption = value => editorial("facsimiles", value);
  const work = panel.dataset.work ?? "bellum";
  const workCode = work === "antiquities" ? "AJ" : "BJ";
  const reference = document.getElementById(panel.id + "-reference");
  const status = document.getElementById(panel.id + "-status");
  const witnesses = document.getElementById(panel.id + "-witnesses");
  const option = "facsimiles";

  let passage;
  let catalogue;
  let renderVersion = 0;
  const lineMaps = new Map();
  const catalogueURL = new URL(panel.dataset.catalogueUrl, window.location.href);
  const manuscriptsURL = new URL(panel.dataset.manuscriptsUrl, window.location.href);

  const compare = (a, b) => a[0] - b[0] || a[1] - b[1];

  function loadCatalogue() {
    if (!catalogue) {
      catalogue = fetch(catalogueURL)
        .then(response => {
          if (!response.ok) throw new Error("Facsimile catalogue request failed");
          return response.json();
        })
        .then(data => {
          if (data.schemaVersion !== 2 || !Array.isArray(data.witnesses)) {
            throw new Error("Unsupported facsimile catalogue");
          }
          return data.witnesses;
        })
        .catch(error => {
          catalogue = null;
          throw error;
        });
    }
    return catalogue;
  }

  function setStatus(message = "") {
    status.textContent = message;
    status.hidden = !message;
  }

  async function loadPassage(witness, position, mapBook) {
    const path = witness.lineMaps?.[mapBook] ?? witness.lineMap;
    if (!path) return null;
    const mapURL = new URL(path, catalogueURL);
    const version = catalogueURL.searchParams.get("v");
    if (version && !mapURL.searchParams.has("v")) mapURL.searchParams.set("v", version);
    const url = mapURL.href;
    if (!lineMaps.has(url)) {
      lineMaps.set(url, fetch(url).then(async response => {
        if (!response.ok) throw new Error("Passage map request failed");
        const map = await response.json();
        if (map.schemaVersion !== 1 || !map.sections || !map.imageDirectory || !map.width || !map.height) {
          throw new Error("Unsupported passage map");
        }
        return {...map, images: new URL(map.imageDirectory, url)};
      }).catch(() => {
        lineMaps.delete(url);
        return null;
      }));
    }
    const map = await lineMaps.get(url);
    if (!map && witness.lineMaps) throw new Error("Passage map request failed");
    const key = position.join(".");
    const omission = map?.omissions?.[key];
    if (omission) return {map, omission};
    const parts = map?.sections[key];
    return parts?.length ? {map, parts} : null;
  }

  const locatorUnit = witness => witness.folioUnit === "page" ? "page" : "folio";
  const locatorPrefix = witness => witness.folioUnit === "page" ? "p. " : "f. ";
  const columnBox = (map, part) => part.columnBox ?? map.columnBoxes?.[part.scan]?.[part.column];

  // A page-sized box with no column locator represents folio context.
  const isFolioContext = (map, part) => {
    const [x, y, width, height] = part.box ?? [];
    return !part.column && x === 0 && y === 0 && width === map.width && height === map.height;
  };

  function openPassage(witness, position, excerpt, folios) {
    const dialog = document.createElement("dialog");
    dialog.className = "facsimile-passage";
    dialog.setAttribute("aria-labelledby", "facsimile-passage-heading");
    const heading = document.createElement("h2");
    heading.id = "facsimile-passage-heading";
    heading.textContent = witness.label + " · " + workCode + " " + position.join(".");
    const header = document.createElement("header");
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = t("ui_close");
    close.addEventListener("click", () => dialog.close());
    header.append(heading, close);
    dialog.append(header);

    const controller = new AbortController();
    const imageURLs = [];
    const {map, parts} = excerpt;
    const regions = parts.flatMap(part => [
      part,
      ...(part.otherRegions || []).map(region => ({...part, lines: undefined, highlight: undefined, image: undefined, ...region})),
    ]);
    for (const part of regions) {
      const folio = folios.find(record => record.label === part.folio);
      if (!folio) continue;
      const section = document.createElement("section");
      const locator = document.createElement("h3");
      locator.textContent = locatorPrefix(witness) + part.folio + part.column;
      if (part.lines) {
        const [start, end] = part.lines;
        locator.textContent += start === end ? t("facsimile_one_line", {number: start}) : t("facsimile_line_range", {start, end});
      }
      section.append(locator);

      if (part.note) {
        const note = document.createElement("p");
        note.textContent = caption(part.note);
        section.append(note);
      }
      const folioContext = isFolioContext(map, part);
      const box = part.box || columnBox(map, part);
      if (box) {
        const [x, y, width, height] = box;
        if (!part.box) {
          const note = document.createElement("p");
          note.textContent = part.inferred ? t("facsimile_column_estimated") : t("facsimile_column_view");
          section.append(note);
        }
        const frame = document.createElement("div");
        frame.className = "facsimile-crop";
        const scanSize = map.scanSizes?.[part.scan];
        const cropWidth = scanSize ? width * scanSize[0] / map.width : width;
        const cropHeight = scanSize ? height * scanSize[1] / map.height : height;
        frame.style.aspectRatio = cropWidth + "/" + cropHeight;
        const image = document.createElement("img");
        const imageLabel = folioContext ? "facsimile_scan_of" : part.box ? "facsimile_passage_on" : "facsimile_column_on";
        image.alt = t(imageLabel, {locator: locator.textContent});
        const status = document.createElement("p");
        status.textContent = t("facsimile_loading_image");
        const details = document.createElement("details");
        const contextLabel = document.createElement("summary");
        contextLabel.textContent = t(`facsimile_${part.box ? "passage" : "column"}_context_${locatorUnit(witness)}`);
        const context = document.createElement("div");
        context.className = "facsimile-folio-context";
        const fullImage = document.createElement("img");
        fullImage.alt = t(part.box ? "facsimile_scan_marked_passage" : "facsimile_scan_marked_column", {locator: locatorPrefix(witness) + part.folio});
        const marked = document.createElement("span");
        marked.className = "facsimile-crop-outline";
        marked.setAttribute("aria-hidden", "true");
        marked.style.left = 100 * x / map.width + "%";
        marked.style.top = 100 * y / map.height + "%";
        marked.style.width = 100 * width / map.width + "%";
        marked.style.height = 100 * height / map.height + "%";
        context.append(fullImage, marked);
        details.append(contextLabel, context);
        details.hidden = true;
        const unavailable = () => {
          frame.hidden = true;
          details.hidden = true;
          status.hidden = false;
          status.textContent = folioContext ? t("facsimile_folio_image_unavailable") : t("facsimile_passage_image_unavailable");
        };
        image.addEventListener("load", () => {
          status.hidden = true;
          frame.hidden = false;
          details.hidden = folioContext;
        }, {once: true});
        frame.hidden = true;
        frame.append(image);
        for (const [left, top, w, h] of part.highlight || []) {
          const outline = document.createElement("span");
          outline.className = "facsimile-crop-outline";
          outline.setAttribute("aria-hidden", "true");
          outline.style.left = 100 * (left - x) / width + "%";
          outline.style.top = 100 * (top - y) / height + "%";
          outline.style.width = 100 * w / width + "%";
          outline.style.height = 100 * h / height + "%";
          frame.append(outline);
        }
        section.append(status, frame);
        if (!folioContext) section.append(details);
        const extension = map.scanExtension === "jpg" ? ".jpg" : ".webp";
        const service = map.iiif?.services?.[part.scan];
        const localFallback = service && map.iiif.localFallback;
        const scanURL = service && !localFallback ? new URL(service + "/full/" + map.iiif.pageSize + "/0/default.jpg") :
          new URL(String(part.scan).padStart(4, "0") + extension, map.images);
        let passageImage = part.image;
        if (service && !passageImage) {
          const region = [x / map.width, y / map.height, width / map.width, height / map.height]
            .map(fraction => (100 * fraction).toFixed(4)).join(",");
          passageImage = service + "/pct:" + region + "/" + map.iiif.regionSize + "/0/default.jpg";
        }
        const showScanCrop = () => {
          frame.style.aspectRatio = localFallback ? width + "/" + height : cropWidth + "/" + cropHeight;
          image.style.width = 100 * map.width / width + "%";
          image.style.left = -100 * x / width + "%";
          image.style.top = -100 * y / height + "%";
          if (service || scanURL.origin !== window.location.origin) {
            image.src = scanURL.href;
            if (!service) fullImage.src = scanURL.href;
            return;
          }
          fetch(scanURL, {signal: controller.signal}).then(response => {
            if (!response.ok) throw new Error("Scan request failed");
            return response.blob();
          }).then(blob => {
            if (controller.signal.aborted) return;
            const objectURL = URL.createObjectURL(blob);
            imageURLs.push(objectURL);
            image.src = objectURL;
            fullImage.src = objectURL;
          }).catch(() => {
            if (!controller.signal.aborted) unavailable();
          });
        };
        let usingPassageImage = Boolean(passageImage);
        let fallbackTimer;
        const cancelFallback = () => clearTimeout(fallbackTimer);
        const fallBackToScan = () => {
          if (!usingPassageImage || controller.signal.aborted) return;
          usingPassageImage = false;
          cancelFallback();
          showScanCrop();
        };
        image.addEventListener("error", () => {
          if (usingPassageImage) {
            fallBackToScan();
          } else {
            unavailable();
          }
        });
        if (usingPassageImage) {
          image.style.width = "100%";
          if (part.imageSize) frame.style.aspectRatio = part.imageSize.join("/");
          image.style.left = "0";
          image.style.top = "0";
          if (localFallback) {
            fallbackTimer = setTimeout(fallBackToScan, 5000);
            image.addEventListener("load", cancelFallback, {once: true});
            controller.signal.addEventListener("abort", cancelFallback, {once: true});
          }
          image.src = new URL(passageImage, map.images).href;
          details.addEventListener("toggle", () => {
            if (details.open && !fullImage.getAttribute("src")) fullImage.src = scanURL.href;
          });
          fullImage.addEventListener("error", () => {
            fullImage.removeAttribute("src");
            fullImage.alt = t("facsimile_full_scan_unavailable");
          });
        } else {
          showScanCrop();
        }
      } else {
        const status = document.createElement("p");
        status.textContent = t("facsimile_column_location");
        section.append(status);
      }
      const fullFolio = document.createElement("a");
      fullFolio.href = folio.url;
      fullFolio.target = "_blank";
      fullFolio.rel = "noopener";
      fullFolio.textContent = t(`facsimile_open_${locatorUnit(witness)}`);
      section.append(fullFolio);
      dialog.append(section);
    }

    if (witness.digitisation) {
      const source = document.createElement("p");
      source.className = "facsimile-image-credit";
      const record = document.createElement("a");
      record.href = witness.digitisation.url;
      record.textContent = witness.digitisation.credit || witness.shelfmark;
      if (witness.digitisation.urn) record.title = witness.digitisation.urn;
      source.append(t("facsimile_images_from"), record);
      if (witness.digitisation.rightsUrl && witness.digitisation.rightsLabel) {
        const rights = document.createElement("a");
        rights.href = witness.digitisation.rightsUrl;
        const right = witness.digitisation.rightsLabel;
        rights.textContent = right === "Public domain" ? t("facsimile_public_domain")
          : right === "ÖNB reuse terms" ? t("facsimile_onb_rights") : right;
        source.append(" · ", rights);
      }
      dialog.append(source);
    }

    dialog.addEventListener("close", () => {
      controller.abort();
      imageURLs.forEach(url => URL.revokeObjectURL(url));
      dialog.remove();
    }, {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  function appendFacsimileLink(links, url, text, description) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = text;
    link.setAttribute("aria-label", t("facsimile_external", {description}));
    item.append(link);
    links.append(item);
  }

  function groupLabel(label) {
    if (lang !== "fr") return label;
    return label
      .replace(/^L-M family /, "Famille L-M ")
      .replace(/^Lukas family /, "Famille Lukas ")
      .replace(/^Lukas independent witness /, "Témoin indépendant selon Lukas ")
      .replace("Not classed by Lukas", "Non classé par Lukas")
      .replace("AJ 6 sample", "sondage AJ 6")
      .replace("AJ 13 names", "noms en AJ 13");
  }

  function groupCitation(citation) {
    if (lang !== "fr") return citation;
    return citation
      .replace("and names at", "et noms en")
      .replace("Names in AJ", "Noms en AJ")
      .replace("Antiquities, Books", "Antiquités, livres")
      .replace("AJ 13 collation", "collation d’AJ 13")
      .replace("classification based on", "classement d’après")
      .replace("Latin Josephus manuscript catalogue", "Catalogue des manuscrits de Latin Josephus")
      .replace(/\band\b/g, "et");
  }

  function linkedPassageLabel(label) {
    if (lang !== "fr") return label;
    const match = /^Monti (crop|capitula) (.+)$/.exec(label);
    return match ? t("facsimile_monti_" + match[1], {locator: match[2]}) : label;
  }

  function renderWitness(witness, folios, position, excerpt, linkedPassages = []) {
    const entry = document.createElement("li");
    const label = document.createElement("h3");
    label.className = "facsimile-witness-name";
    const record = document.createElement("a");
    record.href = new URL("#" + witness.id, manuscriptsURL).href;
    record.textContent = witness.label;
    record.title = witness.shelfmark;
    label.append(record);
    const classification = witness.families?.find(group => !group.passages ||
      group.passages.some(([book, first, last]) => book === position[0] && first <= position[1] && position[1] <= last));
    const levensonMartin = classification ?? (witness.levensonMartinFamily ? {
      label: "L-M family " + witness.levensonMartinFamily,
      citation: "Levenson–Martin (2016), fig. 21.1 · BJ 6.193–213 and names at 6.237–238",
    } : null);
    for (const group of [levensonMartin, witness.lukasFamily]) {
      if (!group) continue;
      const family = document.createElement("span");
      family.className = "facsimile-witness-family";
      family.textContent = groupLabel(group.label);
      family.title = groupCitation(group.citation);
      if (classification || witness.lukasFamily) family.style.whiteSpace = "normal";
      label.append(" ", family);
    }

    entry.append(label);
    if (!folios.length && !linkedPassages.length) {
      const note = document.createElement("p");
      note.textContent = t("facsimile_unmapped");
      entry.append(note);
      return entry;
    }

    const links = document.createElement("ul");
    links.className = "facsimile-folios";
    const passageLinks = new Map();
    for (const passage of linkedPassages) {
      if (passage.note) {
        const note = document.createElement("p");
        note.textContent = caption(passage.note);
        entry.append(note);
      }
      for (const {url, label} of passage.links) passageLinks.set(url, linkedPassageLabel(label));
    }
    for (const [url, label] of passageLinks) {
      appendFacsimileLink(links, url, label, witness.label + ", " + label);
    }
    for (const folio of folios) {
      const columns = folio.columnLabels.filter(Boolean);
      const description = witness.label + ", " + t(`facsimile_${locatorUnit(witness)}_name`) + " " + folio.label;
      appendFacsimileLink(links, folio.url, locatorPrefix(witness) + folio.label + columns.join("–"),
        columns.length ? description + ", " + t(columns.length === 1 ? "facsimile_column_name" : "facsimile_columns_name", {locator: columns.join(t("facsimile_column_join"))}) : description
      );
    }
    if (excerpt?.omission) {
      const note = document.createElement("p");
      note.textContent = caption(excerpt.omission.label || "Passage omitted.") + " " + caption(excerpt.omission.note);
      entry.append(note);
    }
    if (excerpt?.parts?.some(part => part.inferred)) {
      const note = document.createElement("p");
      note.textContent = t("facsimile_column_neighbor");
      entry.append(note);
    }
    const hasPassage = excerpt?.parts?.some(part => part.box && !isFolioContext(excerpt.map, part));
    const hasColumn = excerpt?.parts?.some(part => columnBox(excerpt.map, part));
    const hasFolioContext = excerpt?.parts?.some(part => isFolioContext(excerpt.map, part));
    if (hasPassage || hasColumn || hasFolioContext) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "facsimile-show-passage";
      button.setAttribute("aria-haspopup", "dialog");
      const name = hasPassage ? t("facsimile_view_crop") :
        hasColumn ? t("facsimile_show_column") : t(`facsimile_show_${locatorUnit(witness)}_context`);
      button.setAttribute("aria-label", witness.label + ", " + name.toLowerCase());
      button.textContent = name;
      button.addEventListener("click", () => openPassage(witness, position, excerpt, folios));
      entry.append(button);
    }
    entry.append(links);
    return entry;
  }

  async function render() {
    const version = ++renderVersion;
    const enabled = new URLSearchParams(window.location.search).get(option) === "1";
    toggle.checked = enabled;
    panel.hidden = !enabled;
    panel.parentElement.classList.toggle("has-facsimiles", enabled);
    if (!enabled) return;

    const section = passage?.section;
    const hasSection = Number.isInteger(section) && section > 0;
    reference.hidden = !hasSection;
    reference.textContent = hasSection ? workCode + " " + passage.book + "." + section : "";
    witnesses.replaceChildren();
    if (!hasSection) {
      setStatus(passage ? t("facsimile_choose_niese") : t("facsimile_loading_passage"));
      return;
    }

    setStatus(t("facsimile_loading_links"));
    const position = [passage.book, section];
    const mapBook = passage.mapBook ?? passage.book;
    try {
      const records = await loadCatalogue();
      const rendered = await Promise.all(records.map(async witness => {
        const excerpt = await loadPassage(witness, position, mapBook);
        const linkedPassages = witness.passageLinks?.[mapBook]?.filter(link => link.start <= section && section <= link.end);
        const folios = (witness.folios ?? []).flatMap(folio => {
          if (excerpt?.omission) {
            return folio.label === excerpt.omission.folio ?
              [{...folio, columnLabels: [excerpt.omission.column]}] : [];
          }
          const parts = excerpt?.parts?.filter(part => part.folio === folio.label) ?? [];
          const columnLabels = folio.columns
            ? folio.columns
                .filter(column => compare(column.start, position) <= 0 && compare(position, column.end) <= 0)
                .filter(column => !excerpt || parts.some(part => part.column === column.label))
                .map(column => column.label)
            : [...new Set(parts.map(part => part.column))];
          return columnLabels.length ? [{...folio, columnLabels}] : [];
        });
        const mappedBook = work === "antiquities" && witness.lineMaps?.[mapBook];
        if (!folios.length && !mappedBook && !linkedPassages?.length) return null;
        return renderWitness(witness, folios, position, excerpt, linkedPassages);
      }));
      if (version !== renderVersion) return;
      witnesses.append(...rendered.filter(Boolean));
      setStatus(witnesses.childElementCount ? "" : t("facsimile_no_folios"));
    } catch {
      if (version === renderVersion) setStatus(t("facsimile_links_failed"));
    }
  }

  toggle.addEventListener("change", () => {
    const url = new URL(window.location.href);
    if (toggle.checked) url.searchParams.set(option, "1");
    else url.searchParams.delete(option);
    window.history.replaceState(window.history.state, "", url);
    render();
  });
  document.addEventListener(work + "-view-rendered", event => {
    const detail = event.detail;
    passage = work === "antiquities"
      ? { ...detail, book: detail.book === "preface" ? 1 : Number(detail.book), mapBook: detail.book }
      : detail;
    render();
  });
  window.addEventListener("popstate", () => {
    passage = null;
    render();
  });
  render();
})();
