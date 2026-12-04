document.addEventListener("DOMContentLoaded", () => {
  const {t, lang, editorial} = window.ljLocale;
  const siteBase = document.documentElement.dataset.siteBase || "";
  const displayLanguage = language => t("ui_" + language.toLowerCase());
  const languageTags = {Latin: "la", English: "en", Greek: "grc", French: "fr", Italian: "it"};
  // DOM Elements
  const annotationsList = document.getElementById("annotations-list");
  const annotationsPanel = document.getElementById("reader-annotations");
  const annotationApi = window.ManuscriptAnnotations;
  const annotationLanguage = document.documentElement.lang?.startsWith("fr") ? "fr" : "en";
  const annotationLabels = annotationApi?.labels[annotationLanguage];
  const annotationScript = document.querySelector('script[src*="/assets/js/renderTei.js"]');
  let annotationCitationLoad;
  const loadAnnotationCitations = () => annotationCitationLoad ||= annotationApi && annotationScript
    ? fetch(new URL("../data/alignment-citations.json", annotationScript.src)).then(response => {
      if (!response.ok) throw new Error("Annotation citation lookup unavailable");
      return response.json();
    }).then(data => annotationApi.setCitationData(data)).catch(error => console.warn(error.message))
    : Promise.resolve();
  let dehAnnotationLoad;
  const loadDEHAnnotations = () => dehAnnotationLoad ||= annotationApi && annotationScript
    ? fetch(new URL("../data/deh-annotations/annotations.json", annotationScript.src)).then(response => {
      if (!response.ok) throw new Error("DEH manuscript annotations unavailable");
      return response.json();
    }).then(data => { annotationApi.setDEHAnnotationData(data); return true; })
      .catch(error => { console.warn(error.message); return false; })
    : Promise.resolve(false);
  const setAnnotationsExpanded = expanded => {
    document.getElementById("collapse-annotations")?.classList.toggle("show", expanded);
    const button = document.querySelector("#annotations-header button");
    button?.setAttribute("aria-expanded", String(expanded));
    button?.classList.toggle("collapsed", !expanded);
  };
  document.querySelector("#annotations-header button")?.addEventListener("click", () =>
    setAnnotationsExpanded(document.querySelector("#annotations-header button").getAttribute("aria-expanded") !== "true"));
  if (annotationsPanel && window.ResizeObserver) new ResizeObserver(() => {
    document.documentElement.style.setProperty("--annotation-panel-space", `${annotationsPanel.hidden ? 0 : annotationsPanel.getBoundingClientRect().height + 16}px`);
    scheduleReaderStepFit();
  }).observe(annotationsPanel);
  const bookLabel = document.getElementById("book-label");
  const bookSelectForm = document.querySelector("#book-select form");
  const bookSelectMenu = document.getElementById("book-selector");
  const bookTitle = document.getElementById("book-title");
  const chapterLabel = document.getElementById("chapter-label");
  const chapterSelectForm = document.querySelector("#chapter-select form");
  const chapterSelectMenu = document.getElementById("chapter-selector");
  const englishPane = document.getElementById("english");
  const englishPaneCheckbox = document.getElementById("english-pane-select");
  const lodgeNotesRow = document.getElementById("lodge-notes-select");
  const lodgeNotesCheckbox = document.getElementById("lodge-notes-visible");
  const frenchPane = document.getElementById("french");
  const frenchPaneCheckbox = document.getElementById("french-pane-select");
  const greekPane = document.getElementById("greek");
  const greekPaneCheckbox = document.getElementById("greek-pane-select");
  const highlightCheckbox = document.getElementById("highlight-annotations");
  const ussaniPagesCheckbox = document.getElementById("ussani-page-numbers");
  const ussaniPageSelectMenu = document.getElementById("ussani-page-selector");
  const pollardSelectMenu = document.getElementById("pollard-selector");
  const pollardControl = document.getElementById("pollard-level");
  const pollardHeader = document.getElementById("pollard-header");
  let pollardIndex, pollardModule;
  const pollardRequests = new Map();
  if (ussaniPagesCheckbox) {
    try {
      const saved = localStorage.getItem("deh-ussani-page-numbers");
      if (saved !== null) ussaniPagesCheckbox.checked = saved === "1";
    } catch (_) { /* Page labels also work without browser storage. */ }
  }
  const italianPane = document.getElementById("italian");
  const italianPaneCheckbox = document.getElementById("italian-pane-select");
  const latinPane = document.getElementById("latin");
  const latinPaneCheckbox = document.getElementById("latin-pane-select");
  const sectionLabel = document.getElementById("section-label");
  const sectionSelectForm = document.querySelector("#section-select form");
  const sectionSelectMenu = document.getElementById("section-selector");
  const nieseSelectForm = document.querySelector("#niese-select form");
  const nieseSelectMenu = document.getElementById("niese-selector");
  const subchapterSelectForm = document.querySelector("#subchapter-select form");
  const subchapterSelectMenu = document.getElementById("subchapter-selector");
  const bambergSelectForm = document.querySelector("#bamberg-select form");
  const bambergSelectMenu = document.getElementById("bamberg-selector");
  const bambergPrevious = document.getElementById("bamberg-previous");
  const bambergNext = document.getElementById("bamberg-next");
  const niesePrevious = document.getElementById("niese-previous");
  const nieseNext = document.getElementById("niese-next");
  const viewingLevelSelectMenu = document.getElementById("level-select");
  const readerFrame = document.getElementById("reader-frame");
  const readerPrevious = document.getElementById("reader-previous");
  const readerNext = document.getElementById("reader-next");
  const readerStepStatus = document.getElementById("reader-step-status");
  const citeViewButton = document.getElementById("cite-view");
  let readerHasCitation = false;
  let readerLoading = true;
  let readerStops = [];

  const sourceSelectMenus = {
    Latin: document.getElementById("latin-source-selector"),
    English: document.getElementById("english-source-selector"),
    Greek: document.getElementById("greek-source-selector"),
    French: document.getElementById("french-source-selector"),
    Italian: document.getElementById("italian-source-selector")
  };

  const tei = new CETEI();
  // Bust stale browser copies of XML across page reloads while keeping
  // a stable URL for repeated requests during this page session.
  const teiCacheToken = Date.now().toString();

  // CETEI's default scroll persistence is appropriate for full-page loads,
  // but this application converts TEI dynamically during navigation.
  // Disable it here so each conversion does not restore a stale page position.
  window.removeEventListener("beforeunload", CETEI.savePosition);
  window.removeEventListener("ceteiceanload", CETEI.restorePosition);

  const WORKS = {
    "/antiquities/": {
      title: "Antiquities",
      slug: "antiquities",
      urlPreferences: {lodgeNotes: {stateKey: "lodgeNotesVisible", defaultValue: true, offValue: "0"}},
      bookCount: 20,
      idPrefix: "book",
      paddedBookId: true,
      traditionalStructure: "assets/xml/antiquities/structure.xml",
      alignment: {
        language: "Latin",
        source: "bamberg78"
      },
      languages: {
        Latin: {
          defaultSource: "bamberg78",
          sources: {
            bamberg78: {
              label: "Bamberg 78",
              directory: "Latin"
            }
          }
        },
        English: {
          defaultSource: "whiston",
          sources: {
            whiston: {
              label: "Whiston",
              directory: "English",
              exactNieseBooks: ["preface", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
            },
            lodge1602: {
              label: "Lodge (1602)",
              directory: "English/Lodge1602",
              availableBookKeys: ["preface", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"],
              exactNieseBooks: ["preface", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
              nativeTCP: true,
              metadataDirectory: "assets/data/lodge1602-antiquities"
            }
          }
        },
        Greek: {
          defaultSource: "niese",
          sources: {
            niese: {
              label: "Niese",
              directory: "Greek"
            }
          }
        }
      },
      preface: {
        label: t("ui_proem"),
        value: "preface",
        filename: "preface",
        idPrefix: "preface"
      },
      // Books IX–XIV preserve reliable Josephus chapter numbers in the
      // visible <num> labels even where the recovered div2 wrappers are
      // incomplete or misnumbered.  For these books, chapter navigation is
      // reconstructed from those canonical citation labels without altering
      // the TEI files.
      citationDerivedChapterBooks: [9, 10, 11, 12, 13, 14],
      // Books XVI and XIX preserve complete chapter sequences, but some chapter
      // starts fall inside existing paragraph/alignment units. Editorial
      // <milestone unit="chapter" n="…"/> markers in each language layer
      // record those boundaries without splitting or renumbering the stable
      // paragraph IDs.
      milestoneChapterBooks: [15, 16, 17, 18, 19, 20],
      nieseBooks: [1, 2, 3, 4, 5, 6, 7],
      nieseIdentityBooks: {
        preface: "assets/xml/antiquities/niese/preface.json",
        8: "assets/xml/antiquities/niese/book-08.json",
        9: "assets/xml/antiquities/niese/book-09.json",
        10: "assets/xml/antiquities/niese/book-10.json",
        11: "assets/xml/antiquities/niese/book-11.json",
        12: "assets/xml/antiquities/niese/book-12.json",
        13: "assets/xml/antiquities/niese/book-13.json",
        14: "assets/xml/antiquities/niese/book-14.json",
        15: "assets/xml/antiquities/niese/book-15.json",
        16: "assets/xml/antiquities/niese/book-16.json",
        17: "assets/xml/antiquities/niese/book-17.json",
        18: "assets/xml/antiquities/niese/book-18.json",
        19: "assets/xml/antiquities/niese/book-19.json",
        20: "assets/xml/antiquities/niese/book-20.json"
      },
      nieseRanges: {
        1: [27, 346],
        2: [1, 349],
        3: [1, 322],
        4: [1, 331],
        5: [1, 362],
        6: [1, 378],
        7: [1, 394]
      }
    },
    "/bellum-judaicum/": {
      title: "Bellum Judaicum",
      slug: "bellum",
      urlPreferences: {lodgeNotes: {stateKey: "lodgeNotesVisible", defaultValue: true, offValue: "0"}},
      bookCount: 7,
      chapterLabels: {"0": "Preface"},
      idPrefix: "bellum",
      paddedBookId: false,
      alignment: {
        language: "Latin",
        source: "cardwell"
      },
      languages: {
        Latin: {
          defaultSource: "cardwell",
          sources: {
            cardwell: {
              label: "Cardwell (1837)",
              directory: "Latin"
            }
          }
        },
        English: {
          defaultSource: "whiston",
          sources: {
            whiston: {
              label: "Whiston",
              directory: "English"
            },
            lodge1602: {
              label: "Lodge (1602)",
              directory: "English/Lodge1602"
            }
          }
        },
        Greek: {
          defaultSource: "current",
          sources: {
            current: {
              label: "Niese",
              directory: "Greek"
            }
          }
        }
      },
      nieseBooks: [1, 2, 3, 4, 5, 6, 7]
    },
    "/contra-apionem/": {
      title: "Contra Apionem",
      slug: "contra-apionem",
      urlPreferences: {lodgeNotes: {stateKey: "lodgeNotesVisible", defaultValue: true, offValue: "0"}},
      bookCount: 2,
      idPrefix: "apion",
      paddedBookId: false,
      alignment: {
        language: "Latin",
        source: "boysen"
      },
      languages: {
        Latin: {
          defaultSource: "boysen",
          sources: {
            boysen: {
              label: "Boysen (1898)",
              directory: "Latin",
              usesCanonicalIds: true
            }
          }
        },
        English: {
          defaultSource: "whiston",
          sources: {
            whiston: {
              label: "Whiston",
              directory: "English",
              usesCanonicalIds: true
            },
            lodge1602: {
              label: "Lodge (1602)", directory: "English/Lodge1602",
              availableBookKeys: ["1", "2"], nativeTCP: true,
              metadataDirectory: "assets/data/lodge1602-contra-apionem"
            }
          }
        },
        Greek: {
          defaultSource: "niese",
          sources: {
            niese: {
              label: "Niese (1889)",
              directory: "Greek",
              usesCanonicalIds: true
            }
          }
        }
      },
      milestoneChapterBooks: [1, 2],
      includeMilestoneChapterZero: false,
      sectionMilestoneUnit: "niese"
    },
    "/deh/": {
      title: "De Excidio Hierosolymitano",
      slug: "deh",
      bookCount: 5,
      availableBooks: [1, 2, 3, 4, 5],
      idPrefix: "deh",
      paddedBookId: false,
      alignment: {
        language: "Latin",
        source: "ussani"
      },
      languages: {
        French: {
          defaultSource: "millet1556",
          sources: {millet1556: {label: "Millet 1556", nativeMillet: true}}
        },
        Italian: {
          defaultSource: "lauro1544",
          sources: {lauro1544: {label: "Lauro 1544", nativeLauro: true}}
        },
        Latin: {
          defaultSource: "ussani",
          sources: {
            ussani: {
              label: "Ussani (1932)",
              directory: "Latin",
              availableBooks: [1, 2, 3, 4, 5],
              usesCanonicalIds: true
            }
          }
        },
        English: {
          defaultSource: "pollard",
          sources: {
            pollard: {
              label: "Pollard v1.2",
              directory: "English",
              availableBooks: [1, 2, 3, 4, 5]
            }
          }
        }
      },
      chapterLabels: {
        "0": t("deh_prologue")
      },
      sectionLabelSource: "num",
      urlUnitScope: "chapter"
    }
  };

  const readerPath = document.getElementById("pane-container")?.dataset.readerPath || window.location.pathname;
  const activeWork = WORKS[readerPath];
  // General site pages have no reader data contract or reader controls.
  if (!activeWork || !bookTitle || !bookSelectMenu) return;
  const usesCardwellSubchapters = activeWork.slug === "bellum";

  const languagePanes = {
    Latin: latinPane,
    English: englishPane,
    Greek: greekPane,
    French: frenchPane,
    Italian: italianPane
  };

  const languagePaneCheckboxes = {
    Latin: latinPaneCheckbox,
    English: englishPaneCheckbox,
    Greek: greekPaneCheckbox,
    French: frenchPaneCheckbox,
    Italian: italianPaneCheckbox
  };

  let annotatedParagraphs;
  let fullData = {};
  let viewData = {};
  let canonicalFullData;
  let canonicalViewData;
  let ussaniOpeningPage = null;
  let ussaniBookPages = [];
  let cardwellLocations = [];
  let invalidNieseRequest = null;
  let unsupportedNieseBook = null;

  const initialSources = Object.fromEntries(
    Object.entries(activeWork.languages).map(([language, config]) => [
      language,
      config.defaultSource
    ])
  );

  let state = {
    bookNum: activeWork.preface ? activeWork.preface.value : "01",
    chapterNum: null,
    subchapterNum: null,
    bambergId: null,
    sectionNum: null,
    nieseNum: null,
    viewingLevel: 'book-level',
    ussaniPage: null,
    pollardNum: null,
    lodgeNotesVisible: true,
    sources: initialSources
  };

  const hasPollard = () => pollardControl && Number(state.bookNum) >= 1 && Number(state.bookNum) <= 5;
  const isPollardView = () => hasPollard() && state.viewingLevel === "pollard-level";
  const pollardPrologue = () => Number(state.bookNum) === 1 && state.chapterNum === "0";
  const pollardSections = () => pollardIndex?.book === Number(state.bookNum)
    ? (pollardPrologue() ? pollardIndex.prologue : pollardIndex.sections) : [];
  const pollardSection = () => isPollardView() ? pollardSections()[state.pollardNum - 1] : null;
  const loadPollardIndex = (book) => {
    if (!pollardRequests.has(book)) {
      pollardRequests.set(book, (async () => {
      pollardModule ??= await import(`${siteBase}/assets/js/dehPollard.js?v=20261203-pollard-starts-bilingual`);
        return pollardModule.loadBook(book);
      })().catch(error => {
        pollardRequests.delete(book);
        throw error;
      }));
    }
    return pollardRequests.get(book);
  };
  const loadPollardStarts = async () => {
    if (!hasPollard() || isPollardView()) return null;
    const book = Number(state.bookNum);
    try {
      const {loadStarts, decorateTei} = await import(`${siteBase}/assets/js/dehPollardMarkers.js?v=20261203-pollard-labels`);
      return {starts: await loadStarts(book), decorateTei};
    } catch (error) {
      console.warn(error.message);
      return null;
    }
  };


  // Source paratext is registered independently of every navigation hierarchy.
  let contentsRegistryRequest;
  let contentsRegistry = [];
  const loadContentsRegistry = async () => {
    if (!contentsRegistryRequest) contentsRegistryRequest = (async () => {
      const response = await fetch(`${siteBase}/assets/xml/source-contents.xml?v=${teiCacheToken}`);
      if (!response.ok) throw new Error("The source contents index could not be loaded.");
      const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
      if (xml.querySelector("parsererror")) throw new Error("Invalid source contents index.");
      contentsRegistry = [...xml.getElementsByTagNameNS("http://www.tei-c.org/ns/1.0", "fs")]
        .filter(fs => fs.getAttribute("type") === "source-contents")
        .map(fs => Object.fromEntries([...fs.children].map(f => [f.getAttribute("name"),
          f.firstElementChild.localName === "vColl"
            ? [...f.firstElementChild.children].map(v => v.textContent) : f.firstElementChild.textContent])));
    })();
    await contentsRegistryRequest;
  };
  const bookContents = () => contentsRegistry.filter(row => row.status === "VERIFIED"
    && row.work === activeWork.slug && Number(row.book) === Number(state.bookNum));
  const hasSourceContents = () => Boolean(lodgeMetadata?.source_contents && usesLodgeNative()) || bookContents().some(row =>
    sourceAvailableForBook(row.language, row.witness));
  const clearContentsLocation = () => {
    state.chapterNum = null; state.subchapterNum = null; state.bambergId = null;
    state.nieseNum = null; state.sectionNum = null; pendingUrlUnit = null;
    state.ussaniPage = null;
    state.pollardNum = null;
  };
  const contentsView = async language => {
    const wrapper = document.createElement("section");
    wrapper.className = "source-contents";
    if (language === "English" && usesLodgeNative() && lodgeMetadata.source_contents) {
      const contents = fullData.English?.querySelector(`[id="${lodgeMetadata.source_contents.production_id}"]`);
      if (!contents) return structuralUnavailable(language, t("reader_lodge_contents_missing"));
      wrapper.appendChild(contents.cloneNode(true)); return wrapper;
    }
    const row = bookContents().find(row => row.language === language && row.witness === state.sources[language]);
    if (!row) {
      const notice = document.createElement("p"); notice.setAttribute("role", "status");
      notice.textContent = t("reader_contents_missing");
      wrapper.appendChild(notice); return wrapper;
    }
    const heading = document.createElement("h4"); heading.textContent = t("ui_contents");
    wrapper.appendChild(heading);
    if (row.note) { const note = document.createElement("p"); note.className = "source-contents-note";
      note.textContent = row.note; wrapper.appendChild(note); }
    let contents;
    // Preserve paratext verbatim: default note/list decoration may duplicate source text.
    await tei.getHTML5(`${siteBase}/${row.path}?v=${teiCacheToken}`, data => { contents = data; },
      node => node.setAttribute("data-processed", ""));
    for (const selector of row.selectors) {
      const matches = contents?.querySelectorAll(selector);
      if (!matches?.length) throw new Error(`Registered source contents unavailable: ${row.path}`);
      matches.forEach(node => wrapper.appendChild(node.cloneNode(true)));
    }
    // Contents are source evidence, without inferred navigation targets.
    wrapper.querySelectorAll("a").forEach(link => link.replaceWith(...link.childNodes));
    return wrapper;
  };

  // Antiquities explicitly opts into certified, source-qualified structure.
  // Other works keep their existing adapters and URL semantics.
  const usesTraditionalStructure = () => Boolean(activeWork.traditionalStructure);
  let traditionalRegistry = null;
  let alignmentRangeRegistry = [];
  let bambergRegistry = [];
  let boundaryRegistry = [];
  let traditionalRegistryRequest = null;
  const loadTraditionalRegistry = async () => {
    if (!usesTraditionalStructure()) return;
    if (!traditionalRegistryRequest) {
      traditionalRegistryRequest = (async () => {
        const response = await fetch(`${siteBase}/${activeWork.traditionalStructure}?v=${teiCacheToken}`);
        if (!response.ok) throw new Error("The Chapter/Subchapter registry could not be loaded.");
        const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
        if (xml.querySelector("parsererror")) throw new Error("Invalid structural registry XML.");
        const valueOf = value => value.localName === "fs" ? fields(value)
          : value.localName === "vColl" ? [...value.children].map(valueOf) : value.textContent;
        const fields = fs => Object.fromEntries([...fs.children].map(f =>
          [f.getAttribute("name"), valueOf(f.firstElementChild)]));
        const items = [...xml.getElementsByTagNameNS("http://www.tei-c.org/ns/1.0", "item")];
        const records = type => items.filter(item => item.parentElement.getAttribute("type") === type)
          .map(item => ({id: item.getAttributeNS("http://www.w3.org/XML/1998/namespace", "id"),
            ...fields([...item.children].find(el => el.localName === "fs"))}));
        traditionalRegistry = records("traditional-boundaries");
        alignmentRangeRegistry = records("alignment-ranges");
        bambergRegistry = records("bamberg-boundaries");
        boundaryRegistry = [...traditionalRegistry, ...bambergRegistry];
      })();
    }
    await traditionalRegistryRequest;
  };
  const traditionalRows = (scheme, chapter = null) => (traditionalRegistry || []).filter(row =>
    row.scheme === scheme
    && (isPreface() ? row.context === "Proem" : row.context !== "Proem" && Number(row.book) === Number(state.bookNum))
    && (chapter === null || row.chapter === String(chapter))
  );
  const traditionalSelection = () => state.viewingLevel === "subchapter-level"
    ? traditionalRows("subchapter", isPreface() ? "" : state.chapterNum)
      .find(row => row.subchapter === String(state.subchapterNum))
    : traditionalRows("chapter").find(row => row.chapter === String(state.chapterNum));
  // Manuscript identity and source order are registry data, independent of labels/citations.
  const bambergRows = () => bambergRegistry.filter(row => !isPreface() && Number(row.book) === Number(state.bookNum));
  const bambergSelection = () => bambergRows().find(row => row.id === state.bambergId);
  const selectAvailableBambergDivision = () => {
    state.bambergId = bambergRows()[0]?.id || null;
    if (!state.bambergId) state.viewingLevel = "book-level";
  };
  const selectAvailableTraditionalSubchapter = () => {
    const rows = traditionalRows("subchapter", isPreface() ? "" : state.chapterNum);
    state.subchapterNum = rows[0]?.subchapter || null;
    if (!state.subchapterNum) state.viewingLevel = isPreface() ? "book-level" : "chapter-level";
  };
  const structuralUnavailable = (language, reason, {showSubstitutionNotice = true} = {}) => {
    const notice = document.createElement("div");
    notice.className = "alert alert-secondary structural-unavailable";
    notice.setAttribute("role", "status");
    notice.lang = lang;
    notice.textContent = t("reader_structural_notice", {language: displayLanguage(language), reason});
    if (showSubstitutionNotice) notice.append(" ", t("reader_no_substitution"));
    return notice;
  };
  const traditionalPoint = (data, locator) => {
    if (!locator || locator.available !== "true") return null;
    let node = data.querySelector(`[id="${locator.target}"]`);
    if (!node) return null;
    if (locator.kind === "niese-milestone") {
      node = node.querySelector(`tei-milestone[unit="niese"][n="${locator.n}"]`);
      if (!node) return null;
    }
    if (locator.kind === "element-edge") {
      for (const step of locator.edge.split("/")) {
        const match = step.match(/^([\w-]+)\[(\d+)\]$/);
        if (!match) return null;
        // Certified citation additions must not shift registered structural ordinals.
        const milestoneUnits = nieseIdentityRegistry()?.structuralMilestoneUnits;
        node = [...node.children].filter(child => child.localName === `tei-${match[1]}`
          && (match[1] !== "milestone" || !milestoneUnits
            || milestoneUnits.includes(child.getAttribute("unit"))))[Number(match[2]) - 1];
        if (!node) return null;
      }
    }
    return {node, paragraph: node.closest("tei-p"), kind: locator.kind};
  };
  // Display boundaries can include a heading/label before the independent citation/text point.
  const traditionalRangePoint = (data, locator) => traditionalPoint(data, locator?.["boundary-start"] || locator);
  // Independent witness spans may be assembled in registered canonical order.
  // The resolver knows no book, chapter, source-number correction or transposition case.
  const traditionalRangeView = (language, data, record) => {
    if (!record) return structuralUnavailable(language, t("reader_structural_select"));
    const endRecord = record.end === "BOOK_END" ? null : boundaryRegistry.find(row => row.id === record.end);
    const endLocator = record.endLocator || endRecord?.[language];
    const spans = record[language]?.spans || [{start: record[language], end: endLocator || {kind: "book-end"}}];
    const wrapper = document.createElement("tei-div");
    wrapper.setAttribute("type", record.scheme);
    wrapper.dataset.structuralIdentity = record.id;
    if (record["verification-status"]) wrapper.dataset.verificationStatus = record["verification-status"];
    if (record["canonical-niese"]) wrapper.dataset.canonicalNiese = record["canonical-niese"];
    for (const [index, span] of spans.entries()) {
      const start = traditionalRangePoint(data, span.start);
      if (!start) return structuralUnavailable(language, t("reader_structural_no_start"));
      const end = span.end?.kind === "book-end" ? null : traditionalRangePoint(data, span.end);
      if (span.end?.kind !== "book-end" && !end)
        return structuralUnavailable(language, t("reader_structural_no_end"));
      const range = document.createRange();
      if (start.kind === "paragraph") range.setStart(start.node, 0);
      else if (start.kind === "paragraph-end") range.setStart(start.node, start.node.childNodes.length);
      else range.setStartBefore(start.node);
      if (end) {
        if (end.kind === "paragraph") range.setEnd(end.node, 0);
        else if (end.kind === "paragraph-end") range.setEnd(end.node, end.node.childNodes.length);
        else range.setEndBefore(end.node);
      } else {
        const body = data.querySelector("tei-body") || data;
        range.setEnd(body, body.childNodes.length);
      }
      if (range.collapsed)
        return structuralUnavailable(language, t("reader_structural_empty"));
      const fragment = spans.length === 1 ? wrapper : document.createElement("tei-div");
      if (spans.length > 1) {
        fragment.setAttribute("type", "physical-fragment");
        fragment.dataset.fragmentOrdinal = String(index + 1);
        fragment.dataset.sourceStart = span.start.target;
        fragment.dataset.sourceEnd = span.end.target || "book-end";
        fragment.dataset.sourceDescription = span.label || "";
      }
      if (span.occurrence) fragment.dataset.sourceOccurrence = span.occurrence;
      if (span.role) fragment.dataset.sourceRole = span.role;
      if (span.continuationRank) fragment.dataset.continuationRank = String(span.continuationRank);
      if (start.paragraph && (!end || start.paragraph === end.paragraph) && range.commonAncestorContainer === start.paragraph) {
        const shell = start.paragraph.cloneNode(false);
        shell.appendChild(range.cloneContents()); fragment.appendChild(shell);
      } else fragment.appendChild(range.cloneContents());
      if (span.role === "interpolation") {
        const label = document.createElement("p");
        label.className = "niese-source-passage-label";
        label.textContent = span.sourceLabel || span.label || "Interpolated source passage";
        fragment.prepend(label);
      }
      // Discard only the artificial empty shell at an exclusive paragraph endpoint.
      if (end?.kind === "paragraph") fragment.querySelectorAll("tei-p").forEach(p => {
        if (p.id === end.node.id && !p.textContent && !p.children.length) p.remove();
      });
      if (spans.length > 1) wrapper.appendChild(fragment);
    }
    // A source paragraph can supply several fragments. Retain its stable identity
    // as provenance on every clone without emitting duplicate DOM IDs.
    const seen = new Set();
    wrapper.querySelectorAll("[id]").forEach(node => {
      if (seen.has(node.id)) {node.dataset.sourceId = node.id; node.removeAttribute("id");}
      else seen.add(node.id);
    });
    return wrapper;
  };
  const updateTraditionalNotice = () => {
    document.getElementById("traditional-reader-notice")?.remove();
    if (!usesTraditionalStructure() || !["chapter-level", "subchapter-level"].includes(state.viewingLevel)) return;
    const explanation = traditionalSelection()?.["reader-note"];
    const panes = document.getElementById("pane-container");
    if (!explanation || !panes) return;
    const notice = document.createElement("aside");
    notice.id = "traditional-reader-notice";
    notice.className = "alert alert-secondary";
    notice.dataset.structuralNotice = "true";
    const text = document.createElement("p"); text.textContent = explanation;
    const url = new URL(window.location.href);
    ["chapter", "subchapter", "niese", "unit", "num"].forEach(key => url.searchParams.delete(key));
    const link = document.createElement("a"); link.href = url.href; link.textContent = t("reader_contents_order");
    if (Object.values(traditionalSelection()).some(value => value?.["presentation-note"])) {
      const title = document.createElement("strong");
      title.textContent = t("reader_fragment_order");
      notice.appendChild(title);
    }
    notice.append(text, link); (readerFrame || panes).before(notice);
  };
  const antiquitiesUnitView = (language, data) => {
    const canonicalId = `latin-${currentIdBase()}-num${state.sectionNum}`;
    const canonical = canonicalFullData?.querySelector(`[id="${canonicalId}"]`);
    if (!canonical) return structuralUnavailable(language, t("reader_alignment_no_target"));
    if (language === activeWork.alignment.language) return canonical;
    const binding = alignmentRangeRegistry.find(row => row["canonical-target"] === canonicalId && row.language === language);
    if (binding) return traditionalRangeView(language, data, {
      id: binding.id, scheme: "alignment-unit", [language]: binding.start,
      end: "BOOK_END", endLocator: binding.end
    });
    const exactId = canonicalId.replace(/^latin-/, `${language.toLowerCase()}-`);
    const paragraphs = [...data.querySelectorAll("tei-p")].filter(p =>
      normalizedSameAsTargets(p).includes(canonicalId) || p.id === exactId
    );
    if (!paragraphs.length) return structuralUnavailable(language, t("reader_alignment_no_text"));
    const wrapper = document.createElement("tei-div");
    paragraphs.forEach(p => wrapper.appendChild(p.cloneNode(true)));
    return wrapper;
  };
  // Public URLs serialize the frozen source row, never a manuscript label.
  const bambergIdentityFromUrl = value => {
    const row = /^(?:0*)([1-9]\d*)$/.exec(value || "");
    return row ? `B78-table1-row${row[1].padStart(3, "0")}` : value;
  };
  const bambergUrlValue = identity => {
    const row = /^B78-table1-row0*([1-9]\d*)$/.exec(identity || "");
    return row ? row[1] : identity;
  };
  const readTraditionalUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const rawBook = params.get("book");
    const bookNum = rawBook === "preface" ? "preface"
      : /^[1-9]\d*$/.test(rawBook || "") && Number(rawBook) <= activeWork.bookCount
        ? String(Number(rawBook)).padStart(2, "0") : defaultBookNum();
    const positive = key => /^[1-9]\d*$/.test(params.get(key) || "") ? String(Number(params.get(key))) : null;
    const sourceSelections = Object.fromEntries(Object.keys(activeWork.languages).flatMap(language => {
      const source = params.get(language.toLowerCase());
      return sourceAvailableForBook(language, source, bookNum) ? [[language, source]] : [];
    }));
    const rawUnit = params.get("unit") || params.get("num");
    return {bookNum, chapterNum: bookNum === "preface" ? null : positive("chapter"),
      subchapterNum: positive("subchapter"), unitNum: /^[1-9]\d*[a-z]*$/.test(rawUnit || "") ? rawUnit : null,
      // Retain explicit malformed requests so they receive a notice, not unrelated text.
      nieseNum: supportsNieseBook(bookNum) && params.has("niese")
        ? (positive("niese") ?? params.get("niese")) : null,
      invalidNieseBook: params.has("niese") && rawBook !== null && rawBook !== "preface"
        && !(/^[1-9]\d*$/.test(rawBook) && Number(rawBook) <= activeWork.bookCount) ? rawBook : null,
      bambergId: bambergIdentityFromUrl(params.get("bamberg")),
      sourceSelections, lodgeNotesVisible: params.get("lodgeNotes") !== "0", hasLocationParams: params.size > 0};
  };
  const applyTraditionalUrl = () => {
    const location = readTraditionalUrl();
    unsupportedNieseBook = location.invalidNieseBook;
    Object.assign(state, {bookNum: location.bookNum, chapterNum: location.chapterNum,
      subchapterNum: location.subchapterNum, sectionNum: location.unitNum, nieseNum: location.nieseNum, bambergId: location.bambergId,
      sources: {...initialSources, ...location.sourceSelections}, lodgeNotesVisible: location.lodgeNotesVisible});
    if (state.bambergId !== null) {
      state.viewingLevel = "bamberg-level"; state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null; state.nieseNum = null;
    } else if (state.nieseNum !== null) {
      state.viewingLevel = "niese-level"; state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null;
    } else if (state.sectionNum) {
      state.viewingLevel = "section-level"; state.chapterNum = null; state.subchapterNum = null;
    } else if (state.subchapterNum) state.viewingLevel = "subchapter-level";
    else state.viewingLevel = state.chapterNum ? "chapter-level" : "book-level";
    return location.hasLocationParams;
  };
  const syncTraditionalUrl = mode => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("view") === "contents") url.searchParams.delete("view");
    ["book", "chapter", "subchapter", "bamberg", "unit", "num", "niese"].forEach(key => url.searchParams.delete(key));
    url.searchParams.set("book", isPreface() ? "preface" : String(Number(state.bookNum)));
    if (["chapter-level", "subchapter-level"].includes(state.viewingLevel) && state.chapterNum)
      url.searchParams.set("chapter", state.chapterNum);
    if (state.viewingLevel === "subchapter-level" && state.subchapterNum) url.searchParams.set("subchapter", state.subchapterNum);
    if (state.viewingLevel === "bamberg-level" && state.bambergId !== null) url.searchParams.set("bamberg", bambergUrlValue(state.bambergId));
    if (state.viewingLevel === "section-level" && state.sectionNum) url.searchParams.set("unit", state.sectionNum);
    if (state.viewingLevel === "niese-level" && state.nieseNum) url.searchParams.set("niese", state.nieseNum);
    Object.entries(activeWork.languages).forEach(([language, config]) => {
      const key = language.toLowerCase(), source = state.sources[language];
      if (source && source !== config.defaultSource) url.searchParams.set(key, source);
      else url.searchParams.delete(key);
    });
    Object.entries(activeWork.urlPreferences || {}).forEach(([key, preference]) => {
      if (state[preference.stateKey] === preference.defaultValue) url.searchParams.delete(key);
      else url.searchParams.set(key, preference.offValue);
    });
    if (url.href !== window.location.href) window.history[mode === "push" ? "pushState" : "replaceState"]({}, "", url);
  };

  const sourceAvailableForBook = (
    language,
    sourceKey,
    bookNum = state.bookNum
  ) => {
    const source = activeWork.languages[language]?.sources[sourceKey];
    if (!source) return false;
    if (source.availableBookKeys) {
      const key = /^\d+$/.test(String(bookNum)) ? String(Number(bookNum)) : String(bookNum);
      return source.availableBookKeys.includes(key);
    }

    if (
      !source.availableBooks
      || !/^\d+$/.test(String(bookNum))
    ) return true;

    return source.availableBooks.includes(parseInt(bookNum, 10));
  };

  const availableSourceEntries = (
    language,
    bookNum = state.bookNum
  ) => (
    Object.entries(activeWork.languages[language]?.sources || {})
      .filter(([sourceKey]) =>
        sourceAvailableForBook(language, sourceKey, bookNum)
      )
  );

  const normalizeSourcesForBook = () => {
    Object.entries(activeWork.languages).forEach(([language, config]) => {
      const current = state.sources[language];

      if (sourceAvailableForBook(language, current)) return;

      const available = availableSourceEntries(language);

      state.sources[language] = sourceAvailableForBook(
        language,
        config.defaultSource
      )
        ? config.defaultSource
        : (available[0]?.[0] || null);
    });
  };

  const defaultBookNum = () => (
    activeWork.preface ? activeWork.preface.value : "01"
  );

  let pendingUrlUnit = null;

  const usesChapterLocalUrlUnits = () => (
    activeWork.urlUnitScope === "chapter"
  );

  // Standalone source views keep their own registry key and citation extent.
  const nieseBookKey = book => /^\d+$/.test(String(book)) ? Number(book) : book;
  const supportsNieseBook = book => Boolean(
    activeWork.nieseBooks?.includes(nieseBookKey(book))
    || activeWork.nieseIdentityBooks?.[nieseBookKey(book)]
  );
  const supportsNieseSections = () => supportsNieseBook(state.bookNum);
  const nieseIdentityRegistries = new Map();
  const nieseIdentityRegistry = () => nieseIdentityRegistries.get(nieseBookKey(state.bookNum)) || null;
  const loadNieseIdentityRegistry = async () => {
    const book = nieseBookKey(state.bookNum), path = activeWork.nieseIdentityBooks?.[book];
    if (!path || nieseIdentityRegistries.has(book)) return;
    const response = await fetch(`${siteBase}/${path}?v=${teiCacheToken}`);
    if (!response.ok) throw new Error("The Niese identity registry could not be loaded.");
    const registry = await response.json();
    const [first, last] = registry.range || [];
    if (registry.schema !== 1 || registry.book !== book || !Number.isInteger(first)
      || !Number.isInteger(last) || registry.sections?.length !== last - first + 1
      || registry.sections.some((section, index) => section.number !== first + index))
      throw new Error("Invalid Niese identity registry.");
    nieseIdentityRegistries.set(book, registry);
  };

  const sectionLevelUsesNiese = () => (
    activeWork.slug === "contra-apionem"
  );

  const hasAlignmentUnitLevel = usesTraditionalStructure() || usesCardwellSubchapters;

  const citationLocationFromLabel = (label) => {
    const match = String(label || "").match(
      /^\[[^.]+\.(\d+)\.(\d+)\]$/
    );

    if (!match) return null;

    return {
      chapterNum: String(parseInt(match[1], 10)),
      unitNum: String(parseInt(match[2], 10))
    };
  };

  const readNavigationFromUrl = () => {
    if (usesTraditionalStructure()) return readTraditionalUrl();
    const params = new URLSearchParams(window.location.search);

    const sourceParamKeys = Object.keys(activeWork.languages).map(
      language => language.toLowerCase()
    );

    const hasLocationParams = [
      "book",
      "chapter",
      ...(usesCardwellSubchapters ? ["subchapter"] : []),
      "unit",
      "num",
      "niese",
      ...(activeWork.slug === "deh" ? ["ussaniPage", "pollard"] : []),
      ...(["bellum", "contra-apionem"].includes(activeWork.slug) ? ["lodgeNotes"] : []),
      ...sourceParamKeys
    ].some(key => params.has(key));

    let bookNum = defaultBookNum();
    let explicitBookInvalid = false;

    if (params.has("book")) {
      const rawBook = params.get("book");
      const parsedBook = /^\d+$/.test(rawBook || "")
        ? parseInt(rawBook, 10)
        : NaN;

      const available = (
        Number.isInteger(parsedBook)
        && parsedBook >= 1
        && parsedBook <= activeWork.bookCount
        && (
          !activeWork.availableBooks
          || activeWork.availableBooks.includes(parsedBook)
        )
      );

      if (available) {
        bookNum = String(parsedBook).padStart(2, "0");
      } else {
        explicitBookInvalid = true;
      }
    }

    let chapterNum = null;
    let subchapterNum = null;
    let unitNum = null;
    let explicitNum = null;
    let nieseNum = null;
    const sourceSelections = {};

    if (!explicitBookInvalid) {
      const rawChapter = params.get("chapter");
      if (/^\d+$/.test(rawChapter || "")) {
        chapterNum = String(parseInt(rawChapter, 10));
      }

      const rawSubchapter = params.get("subchapter");
      if (usesCardwellSubchapters && /^[1-9]\d*$/.test(rawSubchapter || "")) {
        subchapterNum = String(parseInt(rawSubchapter, 10));
      }

      const rawUnit = params.get("unit");
      if (/^[1-9]\d*$/.test(rawUnit || "")) {
        unitNum = String(parseInt(rawUnit, 10));
      }

      const rawNum = params.get("num");
      if (/^[1-9]\d*$/.test(rawNum || "")) {
        explicitNum = String(parseInt(rawNum, 10));
      }

      const rawNiese = params.get("niese");
      if (
        /^[1-9]\d*$/.test(rawNiese || "")
        && (
          sectionLevelUsesNiese()
          || supportsNieseBook(bookNum)
        )
      ) {
        nieseNum = String(parseInt(rawNiese, 10));
      }

      Object.entries(activeWork.languages).forEach(([language, config]) => {
        const paramKey = language.toLowerCase();

        if (!params.has(paramKey)) return;

        const requestedSource = params.get(paramKey);

        if (
          requestedSource
          && config.sources[requestedSource]
          && sourceAvailableForBook(
            language,
            requestedSource,
            bookNum
          )
        ) {
          sourceSelections[language] = requestedSource;
        }
      });
    }

    return {
      bookNum,
      chapterNum,
      subchapterNum,
      unitNum,
      explicitNum,
      nieseNum,
      sourceSelections,
      ussaniPage: activeWork.slug === "deh" && !explicitBookInvalid ? params.get("ussaniPage") : null,
      pollardNum: pollardControl && !explicitBookInvalid
        && /^[1-9]\d*$/.test(params.get("pollard") ?? "") ? Number(params.get("pollard")) : null,
      lodgeNotesVisible: !["bellum", "contra-apionem"].includes(activeWork.slug) || params.get("lodgeNotes") !== "0",
      hasLocationParams
    };
  };

  const applyNavigationLocation = () => {
    if (usesTraditionalStructure()) return applyTraditionalUrl();
    const location = readNavigationFromUrl();

    state.bookNum = location.bookNum;
    state.chapterNum = location.chapterNum;
    state.subchapterNum = null;
    state.sectionNum = null;
    state.nieseNum = null;

    state.sources = { ...initialSources };
    state.lodgeNotesVisible = location.lodgeNotesVisible;

    Object.entries(location.sourceSelections || {}).forEach(
      ([language, sourceKey]) => {
        state.sources[language] = sourceKey;
      }
    );

    normalizeSourcesForBook();
    pendingUrlUnit = null;
    state.ussaniPage = location.ussaniPage;
    state.pollardNum = location.pollardNum;

    if (state.pollardNum !== null) {
      state.ussaniPage = null;
      state.viewingLevel = "pollard-level";
      return true;
    }

    if (state.ussaniPage !== null && activeWork.slug === "deh") {
      clearContentsLocation();
      state.ussaniPage = location.ussaniPage;
      state.chapterNum = null;
      state.viewingLevel = "book-level";
      if (ussaniPagesCheckbox) ussaniPagesCheckbox.checked = true;
      return true;
    }

    if (location.nieseNum && sectionLevelUsesNiese()) {
      state.sectionNum = location.nieseNum;
      state.nieseNum = null;
      state.viewingLevel = "section-level";
    } else if (location.nieseNum && supportsNieseSections()) {
      state.nieseNum = location.nieseNum;
      state.chapterNum = null;
      state.sectionNum = null;
      state.viewingLevel = "niese-level";
    } else if (location.subchapterNum) {
      state.subchapterNum = location.subchapterNum;
      state.viewingLevel = "subchapter-level";
    } else {
      if (location.explicitNum) {
        // Explicit compatibility route to the stable global num.
        state.sectionNum = location.explicitNum;
      } else if (location.unitNum) {
        if (
          usesChapterLocalUrlUnits()
          && state.chapterNum !== null
        ) {
          // Resolve the human-facing chapter-local unit after
          // canonical XML and the section menu have been loaded.
          pendingUrlUnit = location.unitNum;
        } else if (!usesChapterLocalUrlUnits()) {
          state.sectionNum = location.unitNum;
        }
      }

      if (state.sectionNum || pendingUrlUnit) {
        state.viewingLevel = "section-level";
      } else if (state.chapterNum !== null) {
        state.viewingLevel = "chapter-level";
      } else {
        state.viewingLevel = "book-level";
      }
    }

    return location.hasLocationParams;
  };

  const syncNavigationLocation = (mode = "replace") => {
    if (usesTraditionalStructure()) return syncTraditionalUrl(mode);
    const url = new URL(window.location.href);

    if (url.searchParams.get("view") === "contents") url.searchParams.delete("view");
    const numericBook = /^\d+$/.test(String(state.bookNum))
      ? String(parseInt(state.bookNum, 10))
      : String(state.bookNum);

    url.searchParams.set("book", numericBook);

    if (
      state.viewingLevel !== "book-level"
      && state.viewingLevel !== "niese-level"
      && state.chapterNum !== null
      && state.chapterNum !== ""
    ) {
      url.searchParams.set("chapter", String(state.chapterNum));
    } else {
      url.searchParams.delete("chapter");
    }

    if (
      state.viewingLevel === "section-level"
      && state.sectionNum
      && !sectionLevelUsesNiese()
    ) {
      let urlUnit = String(state.sectionNum);

      if (usesChapterLocalUrlUnits()) {
        const location = citationLocationFromLabel(
          sectionDisplayLabel(state.sectionNum)
        );

        if (
          location
          && state.chapterNum !== null
          && String(parseInt(location.chapterNum, 10))
            === String(parseInt(state.chapterNum, 10))
        ) {
          urlUnit = location.unitNum;
        }
      }

      url.searchParams.set("unit", urlUnit);
    } else {
      url.searchParams.delete("unit");
    }

    if (
      sectionLevelUsesNiese()
      && state.viewingLevel === "section-level"
      && state.sectionNum
    ) {
      url.searchParams.set("niese", String(state.sectionNum));
    } else if (
      state.viewingLevel === "niese-level"
      && state.nieseNum
      && supportsNieseSections()
    ) {
      url.searchParams.set("niese", String(state.nieseNum));
    } else {
      url.searchParams.delete("niese");
    }

    // num= is accepted as a compatibility input but never emitted
    // by canonical URLs.
    url.searchParams.delete("num");

    // The DEH translation panes own their URL parameters, including whether they are open.
    const readerSources = Object.entries(activeWork.languages).filter(([language]) =>
      activeWork.slug !== "deh" || (language !== "French" && language !== "Italian"));
    readerSources.forEach(([language, config]) => {
      const paramKey = language.toLowerCase();
      const selectedSource = state.sources[language];

      if (
        selectedSource
        && selectedSource !== config.defaultSource
      ) {
        url.searchParams.set(paramKey, selectedSource);
      } else {
        url.searchParams.delete(paramKey);
      }
    });

    // Canonicalize parameter order for readable, stable scholarly URLs:
    // book -> chapter -> subchapter/unit -> niese -> source selections -> Lodge notes.
    const knownParams = new Set([
      "book",
      "chapter",
      ...(usesCardwellSubchapters ? ["subchapter"] : []),
      "unit",
      "num",
      "niese",
      ...(activeWork.slug === "deh" ? ["ussaniPage", "pollard"] : []),
      ...(["bellum", "contra-apionem"].includes(activeWork.slug) ? ["lodgeNotes"] : []),
      ...readerSources.map(([language]) => language.toLowerCase())
    ]);

    const extras = [...url.searchParams.entries()].filter(
      ([key]) => !knownParams.has(key)
    );

    const orderedParams = new URLSearchParams();

    orderedParams.set("book", numericBook);
    if (pollardSection()) {
      if (pollardPrologue()) orderedParams.set("chapter", "0");
      orderedParams.set("pollard", state.pollardNum);
    }
    if (activeWork.slug === "deh" && state.ussaniPage !== null) {
      orderedParams.set("ussaniPage", state.ussaniPage);
    }

    if (
      state.viewingLevel !== "book-level"
      && state.viewingLevel !== "niese-level"
      && state.viewingLevel !== "pollard-level"
      && state.chapterNum !== null
      && state.chapterNum !== ""
    ) {
      orderedParams.set("chapter", String(state.chapterNum));
    }

    if (usesCardwellSubchapters && state.viewingLevel === "subchapter-level" && state.subchapterNum) {
      orderedParams.set("subchapter", state.subchapterNum);
    }

    if (
      state.viewingLevel === "section-level"
      && state.sectionNum
      && !sectionLevelUsesNiese()
    ) {
      let urlUnit = String(state.sectionNum);

      if (usesChapterLocalUrlUnits()) {
        const location = citationLocationFromLabel(
          sectionDisplayLabel(state.sectionNum)
        );

        if (
          location
          && state.chapterNum !== null
          && String(parseInt(location.chapterNum, 10))
            === String(parseInt(state.chapterNum, 10))
        ) {
          urlUnit = location.unitNum;
        }
      }

      orderedParams.set("unit", urlUnit);
    }

    if (
      sectionLevelUsesNiese()
      && state.viewingLevel === "section-level"
      && state.sectionNum
    ) {
      orderedParams.set("niese", String(state.sectionNum));
    } else if (
      state.viewingLevel === "niese-level"
      && state.nieseNum
      && supportsNieseSections()
    ) {
      orderedParams.set("niese", String(state.nieseNum));
    }

    readerSources.forEach(([language, config]) => {
      const selectedSource = state.sources[language];

      if (
        selectedSource
        && selectedSource !== config.defaultSource
      ) {
        orderedParams.set(
          language.toLowerCase(),
          selectedSource
        );
      }
    });

    if (["bellum", "contra-apionem"].includes(activeWork.slug) && !state.lodgeNotesVisible) {
      orderedParams.set("lodgeNotes", "0");
    }

    extras.forEach(([key, value]) => {
      orderedParams.append(key, value);
    });

    url.search = orderedParams.toString();

    if (url.href === window.location.href) return;

    if (mode === "push") {
      window.history.pushState({}, "", url);
    } else {
      window.history.replaceState({}, "", url);
    }
  };

  const applyNavigationFromUrl = () => {
    const requested = applyNavigationLocation();
    if (new URLSearchParams(window.location.search).get("view") === "contents") {
      clearContentsLocation(); state.viewingLevel = "contents-level"; return true;
    }
    return requested;
  };
  const syncUrlFromState = (mode = "replace") => {
    if (invalidNieseRequest) return; // Keep the typed unsupported URL and history intact.
    if (state.viewingLevel !== "contents-level") return syncNavigationLocation(mode);
    const url = new URL(window.location.href);
    ["chapter", "subchapter", "bamberg", "niese", "unit", "num", "pollard"].forEach(key => url.searchParams.delete(key));
    url.searchParams.set("book", isPreface() ? "preface" : String(Number(state.bookNum)));
    url.searchParams.set("view", "contents");
    Object.entries(activeWork.languages).forEach(([language, config]) => {
      const key = language.toLowerCase(), source = state.sources[language];
      if (source && source !== config.defaultSource) url.searchParams.set(key, source);
      else url.searchParams.delete(key);
    });
    Object.entries(activeWork.urlPreferences || {}).forEach(([key, preference]) => {
      if (state[preference.stateKey] === preference.defaultValue) url.searchParams.delete(key);
      else url.searchParams.set(key, preference.offValue);
    });
    if (url.href !== window.location.href) window.history[mode === "push" ? "pushState" : "replaceState"]({}, "", url);
  };

  const isPreface = () => (
    activeWork.preface && state.bookNum === activeWork.preface.value
  );

  const currentFilename = () => (
    isPreface() ? activeWork.preface.filename : `book-${state.bookNum}`
  );

  const currentIdBase = () => {
    if (isPreface()) return activeWork.preface.idPrefix;

    const formattedNum = activeWork.paddedBookId
      ? state.bookNum
      : parseInt(state.bookNum);

    return `${activeWork.idPrefix}${formattedNum}`;
  };

  const currentBookLabel = () => (
    (isPreface() && nieseIdentityRegistry()?.label ? t("reader_aj_proem_extent") : nieseIdentityRegistry()?.label) ||
    (isPreface() ? activeWork.preface.label : t("reader_book_number",{number:state.bookNum}))
  );

  const chapterDisplayLabel = (chapterNum = state.chapterNum) => {
    if (
      chapterNum === null
      || chapterNum === undefined
      || chapterNum === ""
    ) return "";

    return activeWork.chapterLabels?.[String(chapterNum)]
      || t("reader_chapter_number",{number:chapterNum});
  };

  const canonicalParagraphForSection = (sectionNum) => {
    if (!sectionNum) return null;

    const paragraphId = `latin-${currentIdBase()}-num${sectionNum}`;

    const inFullData = canonicalFullData?.querySelector(
      `[id="${paragraphId}"]`
    );
    if (inFullData) return inFullData;

    if (canonicalViewData?.id === paragraphId) {
      return canonicalViewData;
    }

    return document.getElementById(paragraphId);
  };

  const sectionDisplayLabel = (sectionNum = state.sectionNum) => {
    if (!sectionNum) return "";

    if (activeWork.sectionLabelSource === "num") {
      const paragraph = canonicalParagraphForSection(sectionNum);
      const numElement = paragraph?.querySelector("tei-num");
      const visibleLabel = numElement?.innerText?.trim();

      if (visibleLabel) return visibleLabel;
    }

    return t(hasAlignmentUnitLevel ? "reader_alignment_number" : "reader_section_number",{number:sectionNum});
  };

  const sourceConfig = (language, sourceKey = state.sources[language]) => (
    activeWork.languages[language]?.sources[sourceKey]
  );

  const displayedSourceUsesCanonicalIds = (language) => {
    const source = sourceConfig(language);

    return (
      (
        language === activeWork.alignment.language
        && state.sources[language] === activeWork.alignment.source
      )
      || source?.usesCanonicalIds === true
    );
  };

  const sourceUrl = (language, sourceKey, filename) => {
    const source = sourceConfig(language, sourceKey);

    if (!source) {
      throw new Error(
        `Unknown source "${sourceKey}" for ${language} in ${activeWork.title}`
      );
    }

    return `${siteBase}/assets/xml/${activeWork.slug}/${source.directory}/${filename}.xml?v=${teiCacheToken}`;
  };

  const fetchTei = async (language, sourceKey, filename) => {
    // Millet keeps native French divisions and a separately verified offset
    // adapter. Its opt-in pane loads book-scoped JSON through milletReader.
    if (sourceConfig(language, sourceKey)?.nativeMillet || sourceConfig(language, sourceKey)?.nativeLauro) return null;
    let result;

    // Native TCP elements already carry their source text. Bypass default
    // note/list decoration for this opt-in source only; it duplicates notes.
    await tei.getHTML5(sourceUrl(language, sourceKey, filename), data => {
      result = data;
    }, sourceConfig(language, sourceKey)?.nativeTCP
      ? node => node.setAttribute("data-processed", "") : undefined);

    return result;
  };

  // Versioned source adapter: identities are shared; witness availability and
  // printed chapters are source-specific. The sealed 7A sidecar supplies covers.
  let lodgeMetadata = null;
  const lodgeMetadataRequests = new Map();
  const usesLodgeNative = () => sourceConfig("English")?.nativeTCP === true;
  const loadLodgeMetadata = async () => {
    lodgeMetadata = null;
    if (!usesLodgeNative()) return;
    const key = isPreface() ? "preface" : String(Number(state.bookNum));
    if (!lodgeMetadataRequests.has(key)) lodgeMetadataRequests.set(key, (async () => {
      const config = sourceConfig("English");
      const filename = key === "preface" ? "preface" : `book-${key.padStart(2, "0")}`;
      const response = await fetch(`${siteBase}/${config.metadataDirectory}/${filename}.json?v=${teiCacheToken}`);
      if (!response.ok) throw new Error("Lodge source metadata could not be loaded.");
      const metadata = await response.json();
      if (metadata.schema_version !== 1 || metadata.source !== "lodge1602"
        || metadata.book_key !== key
        || metadata.sections.length !== metadata.availability.identity_range[1] - metadata.availability.identity_range[0] + 1
        || metadata.sections.some((section, index) => Number(section.niese) !== metadata.availability.identity_range[0] + index))
        throw new Error("Unsupported Lodge source metadata.");
      return metadata;
    })());
    lodgeMetadata = await lodgeMetadataRequests.get(key);
  };
  const lodgeBook = data => data?.querySelector(`[id="${lodgeMetadata.production_xml.book_wrapper_id}"]`);
  const approvedLodgeAbsence = (first, absence, section) => {
    if (!absence || !section) return false;
    const approvedTCP = lodgeMetadata.book_key === "10" && first === 238 ? 1970937
        : lodgeMetadata.book_key === "14" && first >= 218 && first <= 223 ? 2738736
        : lodgeMetadata.book_key === "14" && first >= 229 && first <= 264 ? 2741178 : null;
    const documentary = lodgeMetadata.book_key === "14";
    return !(approvedTCP === null
        || (documentary && (absence.absence_treatment !== "DOCUMENTARY_COLLECTION_ABRIDGED"
          || absence.group_adjudication_id !== (first <= 223 ? "COLLECTIVE-XIV-218-223" : "COLLECTIVE-XIV-229-264")))
        || absence.classification !== "NO_SEPARATE_COUNTERPART" || absence.editorial_status !== "HUMAN_APPROVED"
        || absence.original_TCP_start_byte !== approvedTCP || absence.original_TCP_end_exclusive !== approvedTCP
        || section.literal_character_extent !== 0 || section.active_editorial_status !== "HUMAN_APPROVED");
  };
  const lodgeNieseRange = (data, first, exclusiveEnd, exact = false) => {
    const book = lodgeBook(data);
    const starts = englishNieseStartEntries(data);
    const start = starts.find(entry => entry.number === first)?.node;
    const last = lodgeMetadata.availability.identity_range[1];
    const end = exclusiveEnd <= last ? starts.find(entry => entry.number === exclusiveEnd)?.node : null;
    if (!book || !start || (exclusiveEnd <= last && !end))
      return structuralUnavailable("English", t("reader_lodge_boundary_missing"));
    const absence = lodgeMetadata.availability.whole_section_absences.find(row => row.niese === first);
    if (exact && exclusiveEnd === first + 1 && absence) {
      const section = lodgeMetadata.sections.find(row => row.niese === first);
      const documentary = lodgeMetadata.book_key === "14";
      if (!approvedLodgeAbsence(first, absence, section)) throw new Error("Unauthorized empty Lodge interval.");
      const wrapper = document.createElement("tei-div2");
      wrapper.setAttribute("type", "niese-section"); wrapper.setAttribute("n", String(first));
      wrapper.dataset.nieseStart = String(first); wrapper.dataset.nieseEndExclusive = String(exclusiveEnd);
      wrapper.dataset.englishSegmentation = "exact";
      const notice = document.createElement("p"); notice.className = "niese-correspondence-note";
      notice.style.color = "var(--lj-brand-ink)";
      notice.lang = lang;
      notice.textContent = documentary
        ? t("reader_lodge_documentary_omission")
        : t("reader_lodge_no_counterpart");
      wrapper.append(makeGeneratedNieseLabel(first), notice); return wrapper;
    }
    const selected = lodgeMetadata.sections.filter(row => row.niese >= first && row.niese < exclusiveEnd);
    if (!exact && selected.length === exclusiveEnd - first && selected.every(row => row.literal_character_extent === 0)) {
      const groups = new Map();
      for (const section of selected) {
        const absence = lodgeMetadata.availability.whole_section_absences.find(row => row.niese === section.niese);
        if (!approvedLodgeAbsence(section.niese, absence, section)) throw new Error("Unauthorized empty Lodge context.");
        groups.set(absence.group_adjudication_id || absence.identity, absence);
      }
      const wrapper = document.createElement("tei-div2"); wrapper.setAttribute("type", "lodge-niese-context");
      wrapper.dataset.nieseStart = String(first); wrapper.dataset.nieseEndExclusive = String(exclusiveEnd);
      wrapper.dataset.englishSegmentation = "containing-context";
      for (const absence of groups.values()) {
        const notice = document.createElement("p"); notice.className = "niese-correspondence-note";
        notice.style.color = "var(--lj-brand-ink)"; notice.lang = lang;
        notice.textContent = t(lodgeMetadata.book_key === "14" ? "reader_lodge_documentary_omission" : "reader_lodge_no_counterpart");
        wrapper.appendChild(notice);
      }
      return wrapper;
    }
    const range = document.createRange(); range.setStartAfter(start);
    if (end) range.setEndBefore(end); else range.setEnd(book, book.childNodes.length);
    let content = range.cloneContents();
    // Preserve the ancestors omitted by Range when both cuts share an inline
    // element or paragraph. No source character or source node is rewritten.
    let ancestor = range.commonAncestorContainer;
    if (ancestor.nodeType !== Node.ELEMENT_NODE) ancestor = ancestor.parentElement;
    while (ancestor && ancestor !== book) {
      const shell = ancestor.cloneNode(false); shell.appendChild(content); content = shell;
      ancestor = ancestor.parentElement;
    }
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", exact ? "niese-section" : "lodge-niese-context");
    wrapper.setAttribute("n", String(first));
    wrapper.dataset.nieseStart = String(first); wrapper.dataset.nieseEndExclusive = String(exclusiveEnd);
    wrapper.dataset.englishSegmentation = exact ? "exact" : "containing-context";
    wrapper.appendChild(content);
    const label = makeGeneratedNieseLabel(first);
    label.dataset.dehParallelSections = String(first);
    // Keep the display citation in the opening source paragraph, as in Latin.
    const firstParagraph = wrapper.querySelector("tei-p");
    (firstParagraph || wrapper).prepend(label);
    if (exact && first === lodgeMetadata.availability.identity_range[0]
      && lodgeMetadata.pre_first_identity_context.notes.length) {
      const context = document.createElement("aside"); context.className = "lodge-source-context";
      const title = document.createElement("p"); title.lang = lang;
      title.textContent = t("reader_lodge_source_note", {number: first});
      context.appendChild(title);
      for (const note of lodgeMetadata.pre_first_identity_context.notes) {
        const node = data.querySelector(`[id="${note}"]`);
        if (node) context.appendChild(node.cloneNode(true));
      }
      wrapper.prepend(context);
    }
    return wrapper;
  };
  const lodgeSelectView = data => {
    if (activeWork.slug === "contra-apionem") {
      if (state.viewingLevel === "section-level" && state.sectionNum)
        return lodgeNieseRange(data, Number(state.sectionNum), Number(state.sectionNum) + 1, true);
      if (state.viewingLevel === "chapter-level" && state.chapterNum) {
        const cover = lodgeMetadata.project_navigation_covers.find(row => row.chapter === Number(state.chapterNum));
        if (!cover) return structuralUnavailable("English", t("reader_lodge_chapter_missing"));
        const view = lodgeNieseRange(data, cover.start_niese, cover.end_niese_exclusive);
        const note = document.createElement("p"); note.className = "niese-context-note";
        note.lang = lang;
        note.textContent = t("reader_lodge_chapter_context", {first: cover.start_niese, last: cover.end_niese_exclusive - 1});
        view.prepend(note); return view;
      }
      return lodgeBook(data);
    }
    if (state.viewingLevel === "niese-level" && state.nieseNum)
      return antiquitiesNieseView("English", data, state.nieseNum);
    if (["chapter-level", "subchapter-level", "bamberg-level"].includes(state.viewingLevel)) {
      const record = state.viewingLevel === "bamberg-level" ? bambergSelection() : traditionalSelection();
      const cover = lodgeMetadata.project_navigation_covers.find(row => row.project_boundary_id === record?.id);
      if (!cover) return structuralUnavailable("English", t("reader_lodge_division_missing"));
      const view = lodgeNieseRange(data, cover.start_niese, cover.end_niese_exclusive);
      const note = document.createElement("p"); note.className = "niese-context-note";
      note.lang = lang;
      note.textContent = t("reader_lodge_division_context", {first: cover.start_niese, last: cover.end_niese_exclusive - 1});
      view.prepend(note); return view;
    }
    if (state.viewingLevel === "section-level" && state.sectionNum) {
      const unit = canonicalFullData?.querySelector(`[id="latin-${currentIdBase()}-num${state.sectionNum}"]`);
      if (!unit) return structuralUnavailable("English", t("reader_alignment_no_canonical"));
      const unitRange = document.createRange(); unitRange.selectNodeContents(unit);
      const entries = canonicalNieseStartEntries().filter(entry => entry.node);
      const points = entries.map(entry => {
        const point = document.createRange();
        if (entry.kind === "paragraph") point.setStartBefore(entry.node); else point.setStartAfter(entry.node);
        point.collapse(true); return point;
      });
      const unitStart = unitRange.cloneRange(); unitStart.collapse(true);
      const unitEnd = unitRange.cloneRange(); unitEnd.collapse(false);
      const numbers = entries.filter((entry, index) =>
        points[index].compareBoundaryPoints(Range.START_TO_START, unitEnd) < 0
        && (!points[index + 1] || points[index + 1].compareBoundaryPoints(Range.START_TO_START, unitStart) > 0)
      ).map(entry => entry.number);
      if (!numbers.length) return structuralUnavailable("English", t("reader_alignment_no_niese"));
      const view = lodgeNieseRange(data, Math.min(...numbers), Math.max(...numbers) + 1);
      const note = document.createElement("p"); note.className = "niese-context-note";
      note.textContent = t("reader_lodge_alignment");
      view.prepend(note); return view;
    }
    return lodgeBook(data);
  };
  const addLodgeSourceControls = () => {
    if (!usesLodgeNative() || !lodgeMetadata.native_chapters.length || invalidNieseRequest || state.viewingLevel !== "book-level") return;
    const controls = document.createElement("nav"); controls.className = "lodge-source-controls";
    controls.setAttribute("aria-label", t("reader_lodge_printed"));
    const label = document.createElement("label"); label.textContent = t("reader_lodge_chapter"); label.htmlFor = "lodge-native-chapter";
    const select = document.createElement("select"); select.id = "lodge-native-chapter";
    select.add(new Option(t("reader_lodge_select_chapter"), ""));
    for (const chapter of lodgeMetadata.native_chapters) select.add(new Option(chapter.source_label.replace(/\s+/g, " ").trim(), chapter.anchor_id));
    select.addEventListener("change", () => { if (select.value) document.getElementById(select.value)?.scrollIntoView({block:"start"}); });
    controls.append(label, select); englishPane.insertBefore(controls, englishPane.querySelector("tei-div1"));
  };

  const usesCitationDerivedChapters = () => (
    activeWork.citationDerivedChapterBooks?.includes(parseInt(state.bookNum))
  );

  const usesMilestoneChapters = () => (
    activeWork.milestoneChapterBooks?.includes(parseInt(state.bookNum))
  );

  const milestoneChapterMarkers = (data) => (
    data
      ? [...data.querySelectorAll('tei-milestone[unit="chapter"][n]')]
      : []
  );

  const milestoneChapterNumbers = () => {
    const chapters = milestoneChapterMarkers(canonicalFullData)
      .map(marker => parseInt(marker.getAttribute("n")))
      .filter(Number.isInteger);

    const includeZero = activeWork.includeMilestoneChapterZero !== false;
    return [
      ...(includeZero ? [0] : []),
      ...[...new Set(chapters)].sort((a, b) => a - b)
    ];
  };

  const milestoneChapterView = (
    language,
    data,
    chapterNum,
    forceCanonical = false
  ) => {
    if (!data || chapterNum === null || chapterNum === undefined || chapterNum === "") {
      return data;
    }

    if (
      !forceCanonical
      && !displayedSourceUsesCanonicalIds(language)
    ) {
      return alignedChapterView(language, data, chapterNum);
    }

    if (String(chapterNum) === "0") {
      const idBase = currentIdBase();
      const usesCanonicalIds = forceCanonical || displayedSourceUsesCanonicalIds(language);
      const selector = usesCanonicalIds
        ? `[id="latin-${idBase}-chapter0"]`
        : `[sameAs*="latin-${idBase}-chapter0"]`;
      return data.querySelector(selector);
    }

    const wantedChapter = parseInt(chapterNum);
    const markers = milestoneChapterMarkers(data);
    const startIndex = markers.findIndex(
      marker => parseInt(marker.getAttribute("n")) === wantedChapter
    );

    if (startIndex === -1) return null;

    const startMarker = markers[startIndex];
    const nextMarker = markers[startIndex + 1] || null;
    const body = startMarker.closest("tei-body") || data.querySelector("tei-body") || data;
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "chapter");
    wrapper.setAttribute("n", String(wantedChapter));
    wrapper.dataset.syntheticChapter = "milestone-derived";

    const startParagraph = startMarker.closest("tei-p");
    const endParagraph = nextMarker?.closest("tei-p") || null;

    if (startParagraph && nextMarker && endParagraph === startParagraph) {
      // When both chapter boundaries fall inside the same aligned paragraph,
      // Range.cloneContents() returns only the paragraph's children because
      // the paragraph itself is the common ancestor. Preserve a shallow copy
      // of that paragraph so its stable xml:id / sameAs anchor remains
      // available to the section selector and section-level view.
      const paragraphWrapper = startParagraph.cloneNode(false);
      const paragraphRange = document.createRange();
      paragraphRange.setStartAfter(startMarker);
      paragraphRange.setEndBefore(nextMarker);
      paragraphWrapper.appendChild(paragraphRange.cloneContents());
      wrapper.appendChild(paragraphWrapper);
    } else {
      const range = document.createRange();
      range.setStartAfter(startMarker);

      if (nextMarker) {
        range.setEndBefore(nextMarker);
      } else {
        range.setEnd(body, body.childNodes.length);
      }

      wrapper.appendChild(range.cloneContents());
    }

    // DOM Range may preserve empty partial ancestors at the end boundary.
    // They are harmless, but removing completely empty paragraph shells keeps
    // section menus and rendered chapter views deterministic.
    wrapper.querySelectorAll("tei-p").forEach(paragraph => {
      if (
        !paragraph.textContent.trim()
        && paragraph.querySelectorAll("*").length === 0
      ) {
        paragraph.remove();
      }
    });

    return wrapper.textContent.trim() || wrapper.querySelector("tei-p, tei-div2, tei-head")
      ? wrapper
      : null;
  };

  // Contra Apionem has five Niese section starts inside printed words.
  // Preserve those zero-width anchors rather than splitting or duplicating text.
  const workLanguageIdPrefix = (language) => (
    activeWork.slug === "contra-apionem"
      ? String(language).toLowerCase()
      : "latin"
  );

  const milestoneAwareSectionAnchors = (language, data) => {
    if (!data || !activeWork.sectionMilestoneUnit) return [];

    const prefix = `${workLanguageIdPrefix(language)}-${currentIdBase()}-num`;

    return [...data.querySelectorAll(`[id^="${prefix}"]`)]
      .filter(el => (
        el.matches("tei-p")
        || (
          el.matches("tei-milestone")
          && el.getAttribute("unit") === activeWork.sectionMilestoneUnit
        )
      ));
  };

  const milestoneAwareSectionView = (language, data, sectionNum) => {
    if (!data || !sectionNum) return null;

    const wantedId = `${workLanguageIdPrefix(language)}-${currentIdBase()}-num${sectionNum}`;
    const anchors = milestoneAwareSectionAnchors(language, data);
    const startIndex = anchors.findIndex(anchor => anchor.id === wantedId);
    if (startIndex === -1) return null;

    const start = anchors[startIndex];
    const next = anchors[startIndex + 1] || null;

    // Ordinary paragraph-bounded section.
    if (start.matches("tei-p") && (!next || next.matches("tei-p"))) {
      return start.cloneNode(true);
    }

    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "section");
    wrapper.setAttribute("n", String(sectionNum));
    wrapper.dataset.syntheticSection = "milestone-derived";

    const startParagraph = start.closest("tei-p");
    const endParagraph = next?.closest("tei-p") || null;

    // Paragraph start to an internal boundary.
    if (start.matches("tei-p") && next && endParagraph === start) {
      const paragraphWrapper = start.cloneNode(false);
      const range = document.createRange();
      range.setStart(start, 0);
      range.setEndBefore(next);
      paragraphWrapper.appendChild(range.cloneContents());
      wrapper.appendChild(paragraphWrapper);
      return wrapper;
    }

    // Internal boundary to the end of its paragraph or to another internal
    // boundary in that same paragraph.
    if (start.matches("tei-milestone") && startParagraph) {
      const paragraphWrapper = startParagraph.cloneNode(false);
      const range = document.createRange();
      range.setStartAfter(start);

      if (next && endParagraph === startParagraph) {
        range.setEndBefore(next);
      } else {
        range.setEnd(startParagraph, startParagraph.childNodes.length);
      }

      paragraphWrapper.appendChild(range.cloneContents());
      wrapper.appendChild(paragraphWrapper);
      return wrapper;
    }

    return start.cloneNode(true);
  };

  const milestoneSectionView = (
    language,
    data,
    chapterNum,
    sectionNum,
    forceCanonical = false
  ) => {
    if (!sectionNum) return null;

    if (
      !forceCanonical
      && !displayedSourceUsesCanonicalIds(language)
    ) {
      return alignedSectionView(language, data, sectionNum);
    }

    const chapter = milestoneChapterView(
      language,
      data,
      chapterNum,
      forceCanonical
    );
    if (!chapter) return null;

    if (activeWork.sectionMilestoneUnit) {
      // Contra Apionem's Niese sections are independent citation units and may
      // cross an edition's chapter boundary (Boysen XVI begins inside II.156).
      // Once a section is selected, show the complete Niese section in every
      // pane. The selected chapter may filter the section menu, but must not
      // truncate the section text itself.
      return milestoneAwareSectionView(language, data, sectionNum);
    }

    const paragraphId = `latin-${currentIdBase()}-num${sectionNum}`;
    const usesCanonicalIds = forceCanonical || displayedSourceUsesCanonicalIds(language);
    const selector = usesCanonicalIds
      ? `[id="${paragraphId}"]`
      : `[sameAs*="${paragraphId}"]`;

    return chapter.querySelector(selector);
  };

  const romanToInt = (roman) => {
    if (!roman || !/^[IVXLCDM]+$/i.test(roman)) return null;

    const values = {
      I: 1,
      V: 5,
      X: 10,
      L: 50,
      C: 100,
      D: 500,
      M: 1000
    };

    let total = 0;
    let previous = 0;

    roman.toUpperCase().split("").reverse().forEach(character => {
      const value = values[character];

      if (value < previous) {
        total -= value;
      } else {
        total += value;
        previous = value;
      }
    });

    return total;
  };

  const chapterFromCitationLabel = (paragraph) => {
    const label = paragraph?.querySelector("tei-num")?.innerText?.trim();
    const match = label?.match(/^\[\s*([IVXLCDM]+)\./i);

    return match ? romanToInt(match[1]) : null;
  };

  const canonicalParagraphChapterMap = () => {
    const chapterMap = new Map();
    if (!canonicalFullData) return chapterMap;

    const paragraphPrefix = `latin-${currentIdBase()}-num`;
    const paragraphs = [...canonicalFullData.querySelectorAll("tei-p")]
      .filter(paragraph => paragraph.id?.startsWith(paragraphPrefix));
    const labelledChapters = paragraphs.map(chapterFromCitationLabel);

    paragraphs.forEach((paragraph, index) => {
      const labelledChapter = labelledChapters[index];

      if (labelledChapter !== null) {
        if (!chapterMap.has(paragraph.id)) {
          chapterMap.set(paragraph.id, labelledChapter);
        }
        return;
      }

      let previousChapter = null;
      for (let i = index - 1; i >= 0; i -= 1) {
        if (labelledChapters[i] !== null) {
          previousChapter = labelledChapters[i];
          break;
        }
      }

      let nextChapter = null;
      for (let i = index + 1; i < labelledChapters.length; i += 1) {
        if (labelledChapters[i] !== null) {
          nextChapter = labelledChapters[i];
          break;
        }
      }

      let inferredChapter = previousChapter;
      const paragraphText = paragraph.innerText?.trim() || "";

      // Antiquities IX has one explicit placeholder for the Bamberg lacuna
      // 51–109.  It lies between IV.ii.47 and VI.ii.110 and therefore stands
      // for the otherwise absent chapter V material (as well as lost VI.i).
      // Assign the placeholder to the single missing chapter so Chapter V can
      // be represented honestly as a lacuna rather than disappearing from the
      // menu.  No textual content is invented or split.
      if (
        /lacuna/i.test(paragraphText)
        && previousChapter !== null
        && nextChapter !== null
        && nextChapter === previousChapter + 2
      ) {
        inferredChapter = previousChapter + 1;
      }

      if (inferredChapter !== null && !chapterMap.has(paragraph.id)) {
        chapterMap.set(paragraph.id, inferredChapter);
      }
    });

    return chapterMap;
  };

  const normalizedSameAsTargets = (element) => {
    const sameAs = element?.getAttribute("sameAs") || "";

    return [...new Set(
      sameAs
        .split(/\s+/)
        .map(target => target.trim())
        .filter(Boolean)
        .map(target => target.includes("#")
          ? target.slice(target.lastIndexOf("#") + 1)
          : target
        )
        .filter(Boolean)
    )];
  };

  const canonicalParagraphTargetIds = (language, paragraph) => {
    if (!paragraph) return [];

    const paragraphPrefix = `latin-${currentIdBase()}-num`;

    if (displayedSourceUsesCanonicalIds(language)) {
      return paragraph.id?.startsWith(paragraphPrefix)
        ? [paragraph.id]
        : [];
    }

    const directTargets = normalizedSameAsTargets(paragraph)
      .filter(target => target.startsWith(paragraphPrefix));

    if (directTargets.length) return directTargets;

    // Legacy read-time fallback: language-layer IDs sometimes mirror the
    // canonical Latin ID even where sameAs is absent or malformed.
    const ownId = paragraph.id || "";
    const separator = ownId.indexOf("-");

    if (separator !== -1) {
      const mirroredTarget = `latin-${ownId.slice(separator + 1)}`;

      if (mirroredTarget.startsWith(paragraphPrefix)) {
        return [mirroredTarget];
      }
    }

    // Final legacy fallback: some recovered translations have no xml:id but
    // retain the canonical numeric unit in their visible <num>.
    const visibleNum = paragraph.querySelector("tei-num")?.innerText?.trim();
    const numMatch = visibleNum?.match(/^\[\s*(\d+[a-z]?)\s*\]/i);

    if (numMatch) {
      return [
        `latin-${currentIdBase()}-num${numMatch[1]}`
      ];
    }

    return [];
  };

  const alignedParagraphsForCanonicalId = (
    language,
    data,
    canonicalId
  ) => {
    if (!data || !canonicalId) return [];

    return [...data.querySelectorAll("tei-p")]
      .filter(paragraph =>
        canonicalParagraphTargetIds(language, paragraph)
          .includes(canonicalId)
      );
  };

  const wrapAlignedParagraphs = (
    paragraphs,
    kind,
    value
  ) => {
    if (!paragraphs.length) return null;

    if (paragraphs.length === 1) {
      return paragraphs[0].cloneNode(true);
    }

    const wrapper = document.createElement("tei-div2");
    wrapper.dataset.alignedView = kind;
    wrapper.setAttribute("n", String(value));

    paragraphs.forEach(paragraph => {
      wrapper.appendChild(paragraph.cloneNode(true));
    });

    return wrapper;
  };

  const canonicalChapterScope = (chapterNum) => {
    if (!canonicalFullData) return null;

    const language = activeWork.alignment.language;
    const idBase = currentIdBase();

    if (usesMilestoneChapters()) {
      return milestoneChapterView(
        language,
        canonicalFullData,
        chapterNum,
        true
      );
    }

    if (usesCitationDerivedChapters()) {
      return citationDerivedCanonicalChapterView(
        canonicalFullData,
        chapterNum
      );
    }

    return canonicalFullData.querySelector(
      `[id="latin-${idBase}-chapter${chapterNum}"]`
    );
  };

  const canonicalParagraphIdsForChapter = (chapterNum) => {
    const scope = canonicalChapterScope(chapterNum);
    if (!scope) return new Set();

    const prefix = `latin-${currentIdBase()}-num`;

    return new Set(
      [...scope.querySelectorAll("tei-p")]
        .map(paragraph => paragraph.id)
        .filter(id => id?.startsWith(prefix))
    );
  };

  const alignedChapterView = (
    language,
    data,
    chapterNum
  ) => {
    if (
      !data
      || chapterNum === null
      || chapterNum === undefined
      || chapterNum === ""
    ) {
      return data;
    }

    const canonicalIds = canonicalParagraphIdsForChapter(chapterNum);
    if (!canonicalIds.size) return null;

    const paragraphs = [...data.querySelectorAll("tei-p")]
      .filter(paragraph => {
        const targets = canonicalParagraphTargetIds(
          language,
          paragraph
        );

        return targets.some(target => canonicalIds.has(target));
      });

    if (!paragraphs.length) return null;

    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "chapter");
    wrapper.setAttribute("n", String(chapterNum));
    wrapper.dataset.syntheticChapter = "alignment-derived";

    paragraphs.forEach(paragraph => {
      wrapper.appendChild(paragraph.cloneNode(true));
    });

    return wrapper;
  };

  const alignedSectionView = (
    language,
    data,
    sectionNum
  ) => {
    if (!data || !sectionNum) return null;

    const canonicalId =
      `latin-${currentIdBase()}-num${sectionNum}`;

    const paragraphs = alignedParagraphsForCanonicalId(
      language,
      data,
      canonicalId
    );

    return wrapAlignedParagraphs(
      paragraphs,
      "section",
      sectionNum
    );
  };

  const latinNieseStartEntries = (data = canonicalFullData) => {
    if (!data || !supportsNieseSections()) return [];

    const prefix = `latin-${currentIdBase()}-num`;
    const entries = [];

    data.querySelectorAll("tei-p").forEach(paragraph => {
      if (!paragraph.id?.startsWith(prefix)) return;

      const rawNumber = paragraph.id.slice(prefix.length);
      if (!/^[1-9]\d*$/.test(rawNumber)) return;

      const number = parseInt(rawNumber, 10);
      const inheritedLabelPattern = new RegExp(
        `^\\s*\\[\\s*${number}\\s*\\]`
      );

      // Stable alignment IDs do not intrinsically establish Niese identity.
      // A legacy paragraph-start Niese anchor is accepted only when its
      // inherited visible [N] apparatus independently confirms that number.
      if (!inheritedLabelPattern.test(paragraph.textContent || "")) return;

      entries.push({
        number,
        kind: "paragraph",
        node: paragraph
      });
    });

    data.querySelectorAll('tei-milestone[unit="niese"][n]').forEach(marker => {
      const rawNumber = marker.getAttribute("n");
      if (!/^[1-9]\d*$/.test(rawNumber || "")) return;

      entries.push({
        number: parseInt(rawNumber, 10),
        kind: "milestone",
        node: marker
      });
    });

    entries.sort((a, b) => {
      if (a.node === b.node) return 0;

      const position = a.node.compareDocumentPosition(b.node);
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

    return entries;
  };

  const nieseEntry = (nieseNum, data = canonicalFullData) => (
    latinNieseStartEntries(data).find(
      entry => entry.number === parseInt(nieseNum, 10)
    ) || null
  );

  const makeGeneratedNieseLabel = (nieseNum) => {
    const label = document.createElement("tei-num");
    label.classList.add("niese-generated");
    label.textContent = `[${parseInt(nieseNum, 10)}]`;
    return label;
  };

  const latinNieseView = (data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;

    const wanted = parseInt(nieseNum, 10);
    const entries = latinNieseStartEntries(data);
    const index = entries.findIndex(entry => entry.number === wanted);
    if (index === -1) return null;

    const start = entries[index];
    const end = entries[index + 1] || null;
    const book = start.node.closest("tei-div1") || data.querySelector("tei-div1") || data;
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "niese-section");
    wrapper.setAttribute("n", String(wanted));
    wrapper.dataset.syntheticSection = "niese-derived";

    const startParagraph = start.kind === "paragraph"
      ? start.node
      : start.node.closest("tei-p");
    const endParagraph = end
      ? (end.kind === "paragraph" ? end.node : end.node.closest("tei-p"))
      : null;

    if (
      startParagraph
      && end
      && endParagraph === startParagraph
    ) {
      const paragraphWrapper = startParagraph.cloneNode(false);
      const range = document.createRange();

      if (start.kind === "paragraph") {
        range.setStart(startParagraph, 0);
      } else {
        range.setStartAfter(start.node);
      }

      range.setEndBefore(end.node);
      paragraphWrapper.appendChild(range.cloneContents());
      wrapper.appendChild(paragraphWrapper);
    } else {
      const range = document.createRange();

      if (start.kind === "paragraph") {
        range.setStartBefore(start.node);
      } else {
        range.setStartAfter(start.node);
      }

      if (end) {
        range.setEndBefore(end.node);
      } else {
        range.setEnd(book, book.childNodes.length);
      }

      wrapper.appendChild(range.cloneContents());
    }

    wrapper.querySelectorAll("tei-p").forEach(paragraph => {
      if (
        !paragraph.textContent.trim()
        && !paragraph.querySelector("tei-milestone, tei-num")
      ) {
        paragraph.remove();
      }
    });

    if (start.kind === "milestone") {
      const firstParagraph = wrapper.querySelector("tei-p");
      if (firstParagraph) {
        firstParagraph.insertBefore(
          makeGeneratedNieseLabel(wanted),
          firstParagraph.firstChild
        );
      }
    }

    return wrapper;
  };


  const bellumGreekRangeView = (data, scope) => {
    if (!data || !scope || !canonicalFullData) return null;

    const prefix = `latin-${currentIdBase()}-num`;
    const paragraphs = scope.matches?.("tei-p")
      ? [scope]
      : [...scope.querySelectorAll("tei-p")]
        .filter(paragraph => paragraph.id?.startsWith(prefix));
    if (!paragraphs.length) return null;

    // Use the original canonical nodes: a copied fragment has no position in
    // the full Latin book. Cardwell IDs locate ranges, never Niese identities.
    const rangeStart = document.createRange();
    rangeStart.setStartBefore(paragraphs[0]);
    rangeStart.collapse(true);
    const rangeEnd = document.createRange();
    rangeEnd.setStartAfter(paragraphs[paragraphs.length - 1]);
    rangeEnd.collapse(true);

    const entries = latinNieseStartEntries(canonicalFullData);
    const boundaries = entries.map(entry => {
      const boundary = document.createRange();
      if (entry.kind === "paragraph") boundary.setStartBefore(entry.node);
      else boundary.setStartAfter(entry.node);
      boundary.collapse(true);
      return boundary;
    });
    const numbers = new Set();

    entries.forEach((entry, index) => {
      const start = boundaries[index];
      const end = boundaries[index + 1];
      // [Niese start, next start) overlaps [Cardwell start, Cardwell end).
      // Include the citation already running at a coarse-unit boundary.
      if (
        start.compareBoundaryPoints(Range.START_TO_START, rangeEnd) < 0
        && (!end || end.compareBoundaryPoints(Range.START_TO_START, rangeStart) > 0)
      ) {
        numbers.add(entry.number);
      }
    });

    const greekParagraphs = [...data.querySelectorAll("tei-p[n]")]
      .filter(paragraph => numbers.has(Number(paragraph.getAttribute("n"))));
    return wrapAlignedParagraphs(
      greekParagraphs,
      scope.matches?.("tei-p") ? "section" : "chapter",
      scope.getAttribute("n") || state.sectionNum || state.chapterNum
    );
  };

  const greekNieseView = (data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;

    const id = `greek-${currentIdBase()}-num${parseInt(nieseNum, 10)}`;
    return data.querySelector(`[id="${id}"]`);
  };

  const englishNieseStartEntries = (data) => {
    if (!data || (!supportsNieseSections() && !usesLodgeNative())) return [];
    const entries = [];
    data.querySelectorAll('tei-milestone[unit="niese"][n]').forEach(marker => {
      const rawNumber = marker.getAttribute("n");
      if (!/^[1-9]\d*$/.test(rawNumber || "")) return;
      entries.push({ number: parseInt(rawNumber, 10), kind: "milestone", node: marker });
    });
    entries.sort((a, b) => {
      if (a.node === b.node) return 0;
      const position = a.node.compareDocumentPosition(b.node);
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    return entries;
  };

  const englishNieseView = (data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;
    const wanted = parseInt(nieseNum, 10);
    const entries = englishNieseStartEntries(data);
    const index = entries.findIndex(entry => entry.number === wanted);
    if (index === -1) return null;

    const start = entries[index];
    const end = entries[index + 1] || null;
    const book = start.node.closest("tei-div1") || data.querySelector("tei-div1") || data;
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "niese-section");
    wrapper.setAttribute("n", String(wanted));
    wrapper.dataset.syntheticSection = "niese-derived";

    const startParagraph = start.node.closest("tei-p");
    const endParagraph = end ? end.node.closest("tei-p") : null;

    if (startParagraph && end && endParagraph === startParagraph) {
      const paragraphWrapper = startParagraph.cloneNode(false);
      const range = document.createRange();
      range.setStartAfter(start.node);
      range.setEndBefore(end.node);
      let content = range.cloneContents();
      if (activeWork.slug === "antiquities") {
        // Range clones only children of its common ancestor. Retain an inline
        // ancestor (e.g. italic text) when both boundaries fall inside it.
        let ancestor = range.commonAncestorContainer;
        if (ancestor.nodeType !== Node.ELEMENT_NODE) ancestor = ancestor.parentElement;
        while (ancestor && ancestor !== startParagraph) {
          const shell = ancestor.cloneNode(false);
          shell.appendChild(content); content = shell;
          ancestor = ancestor.parentElement;
        }
      }
      paragraphWrapper.appendChild(content);
      wrapper.appendChild(paragraphWrapper);
    } else {
      const range = document.createRange();
      range.setStartAfter(start.node);
      if (end) range.setEndBefore(end.node);
      else range.setEnd(book, book.childNodes.length);
      wrapper.appendChild(range.cloneContents());
    }

    if (activeWork.slug === "antiquities") {
      // Inherited paragraph citations are contextual labels. The selected
      // milestone supplies the single exact citation without changing XML.
      wrapper.querySelectorAll("tei-num").forEach(label => label.remove());
      wrapper.dataset.englishSegmentation = "exact";
    }

    wrapper.querySelectorAll("tei-p").forEach(paragraph => {
      const lodgeOmission = activeWork.slug === "bellum"
        && state.sources.English === "lodge1602"
        && paragraph.querySelector('tei-gap[reason="omitted"][unit="niese-section"]');
      if (lodgeOmission) return;
      if (!paragraph.textContent.trim() && !paragraph.querySelector("tei-milestone, tei-num")) paragraph.remove();
    });

    const firstParagraph = wrapper.querySelector("tei-p");
    if (firstParagraph) {
      let labelContainer = firstParagraph;
      if (activeWork.slug === "bellum" && state.sources.English === "lodge1602") {
        const textWalker = document.createTreeWalker(firstParagraph, NodeFilter.SHOW_TEXT, {
          acceptNode: node => node.data.trim() && !node.parentElement.closest("tei-note, [data-original]")
            ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        });
        const firstText = textWalker.nextNode();
        // Keep the citation with the opening TCP block, including through inline wrappers.
        const firstBlock = firstText?.parentElement.closest(`tei-seg:is(
          [type="tcp-p"], [type="tcp-head"], [type="tcp-byline"],
          [type="tcp-argument"], [type="tcp-list"], [type="tcp-item"], [type="tcp-trailer"]
        )`);
        if (firstBlock && firstParagraph.contains(firstBlock)) labelContainer = firstBlock;
      }
      labelContainer.insertBefore(makeGeneratedNieseLabel(wanted), labelContainer.firstChild);
    }
    return wrapper;
  };

  const antiquitiesNieseLabelNumber = (num) => {
    const label = num?.textContent?.trim() || "";
    const numbers = label.match(/\d+/g);
    if (!numbers?.length) return null;

    const number = parseInt(numbers[numbers.length - 1], 10);
    return Number.isInteger(number) ? number : null;
  };

  const antiquitiesNieseRange = () => (
    nieseIdentityRegistry()?.range || activeWork.nieseRanges?.[parseInt(state.bookNum, 10)] || null
  );

  const antiquitiesNieseStartEntries = (language, data) => {
    if (
      !data
      || activeWork.slug !== "antiquities"
      || !supportsNieseSections()
    ) {
      return [];
    }

    const range = antiquitiesNieseRange();
    if (!range || range.length !== 2) return [];

    const [first, last] = range;
    const entries = [];
    const declared = nieseIdentityRegistry()?.sections.filter(section => section[language]?.start) || [];

    // Explicit fragment records distinguish logical identities from physical starts.
    // Their ends and continuation ranks never depend on numeric or witness order.
    const explicit = nieseIdentityRegistry()?.sections.filter(section => section[language]?.spans);
    if (explicit?.length) {
      explicit.forEach(section => section[language].spans.forEach(span => {
        if (span.role === "interpolation") return;
        const point = traditionalRangePoint(data, span.start);
        if (point) entries.push({number: section.number, ...point,
          occurrence: span.occurrence, continuationRank: span.continuationRank});
      }));
      return entries.sort((a, b) => a.node === b.node ? 0
        : a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    }

    data.querySelectorAll("tei-num").forEach(num => {
      // Header folio numbers and apparatus numbers are not narrative citations.
      if (!num.closest("tei-body") || !num.closest("tei-p[id]")
        || num.closest("tei-note, tei-app, tei-rdg")) return;
      if (language === "Latin" && nieseIdentityRegistry()?.suppressedLatinLabels.some(rule =>
        rule.paragraph === num.closest("tei-p")?.id && rule.label === num.textContent.trim())) return;
      const number = antiquitiesNieseLabelNumber(num);
      if (!Number.isInteger(number) || number < first || number > last
        || declared.some(section => section.number === number)) return;

      entries.push({
        number,
        kind: "num",
        node: num
      });
    });

    if (language === "Latin") {
      data.querySelectorAll('tei-milestone[unit="niese"][n]').forEach(marker => {
        // Certified milestones can locate an anonymous transmitted paragraph.
        if (!marker.closest("tei-body") || !marker.closest("tei-p")
          || marker.closest("tei-note, tei-app, tei-rdg")) return;
        const rawNumber = marker.getAttribute("n");
        if (!/^[1-9]\d*$/.test(rawNumber || "")) return;

        const number = parseInt(rawNumber, 10);
        if (number < first || number > last) return;

        entries.push({
          number,
          kind: "milestone",
          node: marker
        });
      });
    }

    declared.forEach(section => {
      const point = traditionalPoint(data, section[language].start);
      if (point) entries.push({number: section.number, kind: "physical", node: point.node, physicalKind: point.kind});
    });

    entries.sort((a, b) => {
      if (a.node === b.node) return 0;

      const position = a.node.compareDocumentPosition(b.node);
      return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    return entries;
  };

  const antiquitiesNieseFragmentView = (language, data, numbers) => {
    const registry = nieseIdentityRegistry();
    const identities = [...new Set(numbers.map(Number))].sort((a, b) => a - b)
      .map(number => registry?.sections.find(section => section.number === number));
    if (!identities.length) return null;
    if (identities.every(identity => identity?.[language]?.contextTargets)) {
      const targets = [...new Set(identities.flatMap(identity => identity[language].contextTargets))];
      const paragraphs = targets.map(id => data.querySelector(`[id="${id}"]`)).filter(Boolean);
      const wrapper = wrapAlignedParagraphs(paragraphs, "niese-context", identities.map(identity => identity.number).join(" "));
      const note = document.createElement("p");
      note.className = "niese-context-note";
      note.textContent = t("reader_aj_context", {language: displayLanguage(language)});
      wrapper.prepend(note);
      return wrapper;
    }
    if (identities.some(identity => !identity?.[language]?.spans)) return null;
    const seen = new Set(), spans = [];
    identities.forEach(identity => [...identity[language].spans].sort((a, b) =>
      (a.attachmentBeforeRank ?? a.continuationRank ?? 0) - (b.attachmentBeforeRank ?? b.continuationRank ?? 0)
      || Number(b.attachmentBeforeRank != null) - Number(a.attachmentBeforeRank != null)
    ).forEach(span => {
      if (span.occurrence && seen.has(span.occurrence)) return;
      if (span.occurrence) seen.add(span.occurrence);
      spans.push(span);
    }));
    let wrapper = traditionalRangeView(language, data, {
      id: `niese-${state.bookNum}-${identities.map(identity => identity.number).join("-")}`,
      scheme: "niese-section", [language]: {spans}
    });
    // Unranked source-qualified intervals retain their certified single-identity
    // wrapper and citation label, including starts at inherited chapter anchors.
    // Ranked/attached physical occurrences continue through the shared fragment view.
    if (identities.length === 1 && spans.every(span => !span.occurrence
      && span.continuationRank == null && span.attachmentBeforeRank == null)) {
      const range = wrapper;
      wrapper = document.createElement("tei-div2");
      wrapper.setAttribute("type", "niese-section");
      wrapper.append(...range.childNodes);
      const start = traditionalRangePoint(data, spans[0].start);
      const paragraph = wrapper.querySelector("tei-p");
      if (paragraph && start?.node.getAttribute("unit") !== "niese")
        paragraph.insertBefore(makeGeneratedNieseLabel(identities[0].number), paragraph.firstChild);
    }
    wrapper.setAttribute("n", identities.map(identity => identity.number).join(" "));
    wrapper.dataset.syntheticSection = "niese-derived";
    const notes = [...new Set(identities.map(identity => identity[language].note).filter(Boolean))];
    notes.forEach(text => {
      const note = document.createElement("p");
      note.className = "alert alert-secondary niese-correspondence-note";
      note.setAttribute("role", "note"); note.lang = lang;
      note.textContent = editorial("niese", text);
      wrapper.prepend(note);
    });
    if (spans.length > 1 && identities.some(identity => identity[language].fragmentNotice)) {
      const notice = document.createElement("aside");
      notice.className = "alert alert-secondary niese-correspondence-note";
      notice.setAttribute("role", "note");
      const text = document.createElement("p");
      text.textContent = [...new Set(identities.map(identity => identity[language].fragmentNotice).filter(Boolean))]
        .map(note => editorial("niese", note)).join(" ");
      const url = new URL(window.location.href);
      ["chapter", "subchapter", "niese", "unit", "num"].forEach(key => url.searchParams.delete(key));
      const link = document.createElement("a"); link.href = url.href;
      link.textContent = t("reader_contents_order");
      notice.lang = lang;
      notice.append(text, link); wrapper.prepend(notice);
    }
    return wrapper;
  };

  const antiquitiesNieseExactView = (language, data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;

    const wanted = parseInt(nieseNum, 10);
    const identity = nieseIdentityRegistry()?.sections.find(section => section.number === wanted);
    if (identity?.[language]?.available === false) {
      const wrapper = document.createElement("tei-div2");
      wrapper.setAttribute("type", "niese-section"); wrapper.setAttribute("n", String(wanted));
      wrapper.dataset.syntheticSection = "niese-derived";
      wrapper.appendChild(structuralUnavailable(language,
        editorial("niese", identity[language].note) || t("reader_source_section_unavailable"),
        {showSubstitutionNotice: identity[language].showSubstitutionNotice}));
      return wrapper;
    }
    if (identity?.[language]?.spans) {
      return antiquitiesNieseFragmentView(language, data, [wanted]);
    }
    const entries = antiquitiesNieseStartEntries(language, data);
    const index = entries.findIndex(entry => entry.number === wanted);
    if (index === -1) return null;

    const start = entries[index];
    // An explicit narrative end can precede a preserved book subscription.
    const terminal = language === "Latin"
      ? data.querySelector('tei-milestone[unit="niese-end"]') : null;
    // A source-qualified exclusive end can leave intervening source-only text
    // in containing views without assigning it to an adjacent citation.
    const endTarget = identity?.[language]?.endTarget;
    const registeredEnd = endTarget ? data.querySelector(`[id="${endTarget}"]`) : null;
    if (endTarget && !registeredEnd) throw new Error("The registered Niese end has no current target.");
    const end = registeredEnd ? {node: registeredEnd, kind: "end"}
      : entries[index + 1] || (terminal ? {node: terminal, kind: "end"} : null);
    const book = start.node.closest("tei-div1") || data.querySelector("tei-div1") || data;
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "niese-section");
    wrapper.setAttribute("n", String(wanted));
    wrapper.dataset.syntheticSection = "niese-derived";

    const startParagraph = start.node.closest("tei-p");
    const endParagraph = end ? end.node.closest("tei-p") : null;

    // A leading milestone can follow a preserved, non-executable citation
    // label in the next paragraph. Do not display that label-only prefix as
    // the tail of the preceding Niese section. Keep any narrative or other
    // markup before the milestone, and leave the source paragraph untouched.
    let endNode = end?.node;
    if (end?.kind === "milestone" && endParagraph
      && endParagraph !== startParagraph) {
      const prefixRange = document.createRange();
      prefixRange.setStart(endParagraph, 0);
      prefixRange.setEndBefore(end.node);
      const prefix = prefixRange.cloneContents();
      const labels = [...prefix.querySelectorAll("tei-num")];
      labels.forEach(label => label.remove());
      if (labels.length && !prefix.textContent.trim() && !prefix.querySelector("*")) {
        endNode = endParagraph;
      }
    }

    const setRangeStart = range => {
      if (start.kind === "physical" && start.physicalKind === "paragraph") {
        range.setStart(start.node, 0);
      } else if (start.kind === "num" || start.kind === "physical") {
        range.setStartBefore(start.node);
      } else {
        range.setStartAfter(start.node);
      }
    };

    if (startParagraph && end && endParagraph === startParagraph) {
      const paragraphWrapper = startParagraph.cloneNode(false);
      const range = document.createRange();
      setRangeStart(range);
      if (end.kind === "physical" && end.physicalKind === "paragraph") range.setEnd(end.node, 0);
      else range.setEndBefore(end.node);
      paragraphWrapper.appendChild(range.cloneContents());
      wrapper.appendChild(paragraphWrapper);
    } else {
      const range = document.createRange();
      setRangeStart(range);

      if (end) {
        if (end.kind === "physical" && end.physicalKind === "paragraph") range.setEnd(end.node, 0);
        else range.setEndBefore(endNode);
      } else {
        range.setEnd(book, book.childNodes.length);
      }

      wrapper.appendChild(range.cloneContents());
    }

    const excludedParagraphs = nieseIdentityRegistry()?.excludedNarrativeParagraphs?.[language] || [];
    wrapper.querySelectorAll("tei-p").forEach(paragraph => {
      if (
        excludedParagraphs.includes(paragraph.id)
        || (!paragraph.textContent.trim()
        && !paragraph.querySelector(
          'tei-num, tei-milestone, tei-gap[reason="omitted"]'
        ))
      ) {
        paragraph.remove();
      }
    });

    if (start.kind === "milestone" || start.kind === "physical") {
      const firstParagraph = wrapper.querySelector("tei-p");
      if (firstParagraph) {
        firstParagraph.insertBefore(
          makeGeneratedNieseLabel(wanted),
          firstParagraph.firstChild
        );
      }
    }

    let noteText = identity?.[language]?.note;
    if (language === "Latin" && nieseBookKey(state.bookNum) === 7
      && wanted >= 68 && wanted <= 99) {
      const gap = wrapper.querySelector('tei-gap[reason="omitted"]');
      if (wanted === 68 || gap) {
        noteText = t("reader_aj_book_seven_lacuna");
        // Replace the older labels in the display copy, keeping the paragraph IDs for annotations.
        const placeholder = gap?.previousSibling;
        if (placeholder?.nodeType === Node.TEXT_NODE && placeholder.textContent.trim() === "Omitted in Bamberg MS") {
          placeholder.remove();
        }
        gap?.remove();
      }
    }
    if (noteText) {
      const note = document.createElement("p");
      note.className = "alert alert-secondary niese-correspondence-note";
      note.setAttribute("role", "note"); note.lang = lang;
      note.textContent = editorial("niese", noteText);
      wrapper.insertBefore(note, wrapper.firstChild);
    }
    return wrapper;
  };

  const antiquitiesNieseContextView = (language, data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;

    const combined = Array.isArray(nieseNum);
    const numbers = combined
      ? [...new Set(nieseNum.map(Number))].sort((a, b) => a - b)
      : [Number(nieseNum)];
    if (combined && (!numbers.length || numbers.some(number =>
      !Number.isInteger(number) || number < 1))) return null;
    const identities = numbers.map(number =>
      nieseIdentityRegistry()?.sections.find(section => section.number === number));
    if (!combined && identities[0]?.[language]?.available === false) {
      return antiquitiesNieseExactView(language, data, nieseNum);
    }

    // Contexts shared by several identities remain separate source paragraphs,
    // each cloned once; this does not create exact English Niese segmentation.
    const paragraphs = [...new Set(numbers.flatMap((number, index) => {
      const identity = identities[index];
      if (identity?.[language]?.available === false) return [];
      const start = antiquitiesNieseStartEntries(
        activeWork.alignment.language,
        canonicalFullData
      ).find(entry => entry.number === number);
      const canonicalParagraph = start?.node?.closest("tei-p") || null;
      const canonicalId = canonicalParagraph?.id || identity?.contextTarget || null;
      let context = identity?.[language]?.contextTargets
        ? [...new Set(identity[language].contextTargets)].map(id => data.querySelector(`[id="${id}"]`)).filter(Boolean)
        : canonicalId
        ? alignedParagraphsForCanonicalId(language, data, canonicalId)
        : [];

      // Legacy opening IDs can omit "1" while a witness explicitly targets it.
      // Recover this first paragraph's unique context also at its interior
      // milestones; never alias exact starts or an existing canonical paragraph.
      if (!identity?.[language]?.contextTargets && !context.length &&
          canonicalId === `latin-${currentIdBase()}-num` &&
          canonicalParagraph === canonicalFullData.querySelector(`tei-p[id^="${canonicalId}"]`) &&
          !canonicalFullData.querySelector(`[id="${canonicalId}1"]`)) {
        const openingContext = [...data.querySelectorAll("tei-p")].filter(paragraph => {
          const targets = normalizedSameAsTargets(paragraph);
          return targets.length === 1 && targets[0] === `${canonicalId}1`;
        });
        if (openingContext.length === 1) context = openingContext;
      }
      return context;
    }))];
    const value = numbers.join(" ");
    const wrapper = paragraphs.length
      ? wrapAlignedParagraphs(paragraphs, "niese-context", value)
      : document.createElement("tei-div2");
    wrapper.setAttribute("type", "niese-context");
    wrapper.setAttribute("n", value);

    const note = document.createElement("p");
    note.classList.add("niese-context-note");
    note.textContent =
      t("reader_aj_context", {language: displayLanguage(language)});
    wrapper.insertBefore(note, wrapper.firstChild);
    if (combined) identities.forEach((identity, index) => {
      if (identity?.[language]?.available === false) {
        wrapper.appendChild(antiquitiesNieseExactView(language, data, numbers[index]));
      }
    });
    return wrapper;
  };

  const antiquitiesNieseView = (language, data, nieseNum) => {
    if (language === "English" && usesLodgeNative()) {
      return lodgeNieseRange(data, Number(nieseNum), Number(nieseNum) + 1, true);
    }
    if (language === "English" && sourceConfig(language)?.exactNieseBooks?.includes(nieseBookKey(state.bookNum))) {
      const identity = nieseIdentityRegistry()?.sections.find(section => section.number === Number(nieseNum));
      if (identity?.English?.available === false) return antiquitiesNieseExactView(language, data, nieseNum);
      // English follows its own physical milestones, including Book XI's
      // transposition; Latin/Greek fragment and context records do not bind it.
      const view = englishNieseView(data, nieseNum);
      if (!view) return structuralUnavailable(language, t("reader_english_milestone_missing"));
      if (identity?.English?.note) {
        const notice = document.createElement("p");
        notice.className = "alert alert-secondary niese-correspondence-note";
        notice.setAttribute("role", "note"); notice.lang = lang;
        notice.textContent = editorial("niese", identity.English.note);
        view.prepend(notice);
      }
      return view;
    }
    if (language === "Latin" || language === "Greek") {
      return antiquitiesNieseExactView(language, data, nieseNum);
    }

    return antiquitiesNieseContextView(language, data, nieseNum);
  };

  const bellumNieseView = (language, data, nieseNum) => {
    if (!data || !nieseNum || !supportsNieseSections()) return null;

    if (language === "Latin") {
      return latinNieseView(data, nieseNum);
    }

    if (language === "Greek") {
      return greekNieseView(data, nieseNum);
    }

    if (language === "English") {
      return englishNieseView(data, nieseNum);
    }

    return null;
  };

  const canonicalNieseStartEntries = () => {
    if (activeWork.slug === "antiquities") {
      const entries = antiquitiesNieseStartEntries(
        activeWork.alignment.language,
        canonicalFullData
      );
      const registry = nieseIdentityRegistry();
      const range = antiquitiesNieseRange();
      const numbers = registry ? registry.sections.map(section => section.number)
        : range ? Array.from({length: range[1] - range[0] + 1}, (_, i) => range[0] + i) : [];
      // A shared Niese identity can be available in another witness across a Bamberg gap.
      const starts = new Map();
      for (const entry of entries) {
        if (!starts.has(entry.number)) starts.set(entry.number, entry);
      }
      return numbers.length ? numbers.map(number => starts.get(number) || {number, kind: "unavailable"}) : entries;
    }

    return latinNieseStartEntries(canonicalFullData);
  };

  const nieseView = (language, data, nieseNum) => {
    if (activeWork.slug === "antiquities") {
      return antiquitiesNieseView(language, data, nieseNum);
    }

    return bellumNieseView(language, data, nieseNum);
  };

  const markJosephusParallelStarts = (language, data) => {
    if (!data) return;

    let entries;
    if (language === "English") {
      entries = englishNieseStartEntries(data);
    } else if (activeWork.slug === "antiquities") {
      entries = antiquitiesNieseStartEntries(language, data);
    } else if (language === "Latin") {
      entries = latinNieseStartEntries(data);
    } else {
      const prefix = `greek-${currentIdBase()}-num`;
      entries = [...data.querySelectorAll(`tei-p[id^="${prefix}"]`)]
        .map(node => ({node, number: Number(node.id.slice(prefix.length))}));
    }

    // Carry certified starts into display fragments without adding text or changing boundaries.
    for (const {number, node} of entries) {
      if (!Number.isSafeInteger(number) || number < 1 || !node.closest("tei-body")
        || node.closest("tei-note, tei-app, tei-rdg, [data-original]")) continue;
      const numbers = node.dataset.dehParallelSections;
      node.dataset.dehParallelSections = numbers ? `${numbers} ${number}` : String(number);
    }
  };

  const antiquitiesBookNumberingDisplayCopy = (language, data) => {
    const auditedWhistonBook = String(state.bookNum) === "preface"
      || [1, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].includes(Number(state.bookNum));
    if (!data || activeWork.slug !== "antiquities"
      || state.viewingLevel !== "book-level"
      || !((language === "Latin" && ["16", "18", "19"].includes(String(state.bookNum))
          && state.sources.Latin === "bamberg78")
        || (language === "English" && auditedWhistonBook && state.sources.English === "whiston"))) return data;

    // Book view can share its tree with the navigation and boundary resolvers.
    // Add or hide labels only on the final display copy, after view selection.
    const display = data.cloneNode(true);
    const nextContentNode = node => {
      while (node && (node.nodeType === Node.COMMENT_NODE
        || (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()))) node = node.nextSibling;
      return node;
    };

    if (language === "Latin") {
      // These six audited starts are anchors or structural element edges,
      // rather than explicit Niese milestones. Resolve all points before
      // inserting display labels, so registered ordinals cannot move.
      const inlineNumbers = {16: [356, 368], 18: [2, 4, 6, 27]}[state.bookNum] || [];
      const inlineStarts = (nieseIdentityRegistry()?.sections || [])
        .filter(section => inlineNumbers.includes(section.number) && section.Latin && section.Latin.available !== false)
        .map(section => {
          const start = section.Latin.start
            || (section.Latin.spans?.length === 1 ? section.Latin.spans[0].start : null);
          return {section, node: ["anchor", "element-edge"].includes(start?.kind)
            ? traditionalPoint(display, start)?.node : null};
        });
      (nieseIdentityRegistry()?.sections || []).forEach(section => {
        const start = section.Latin?.start;
        if (section.Latin?.available === false || start?.kind !== "paragraph") return;
        const paragraph = traditionalPoint(display, start)?.node;
        if (!paragraph?.matches("tei-p") || !paragraph.closest("tei-body")
          || paragraph.closest("tei-note, tei-app, tei-rdg, [data-original], tei-teiheader")) return;
        const first = nextContentNode(paragraph.firstChild);
        const label = `[${section.number}]`;
        if (!first?.hidden && ((first?.matches?.("tei-num") && first.textContent.trim() === label)
          || (first?.matches?.('tei-milestone[unit="niese"]')
            && first.getAttribute("n") === String(section.number)))) return;
        const generated = makeGeneratedNieseLabel(section.number);
        if (section.Latin.note) {
          generated.lang = lang;
          generated.title = editorial("niese", section.Latin.note);
        }
        paragraph.insertBefore(generated, paragraph.firstChild);
      });
      inlineStarts.forEach(({section, node}) => {
        if (!node?.closest("tei-p") || !node.closest("tei-body")
          || node.closest("tei-note, tei-app, tei-rdg, [data-original], tei-teiheader")) return;
        let previous = node.previousSibling;
        while (previous && (previous.nodeType === Node.COMMENT_NODE
          || (previous.nodeType === Node.TEXT_NODE && !previous.textContent.trim()))) previous = previous.previousSibling;
        if (node.matches('tei-milestone[unit="niese"]') && node.getAttribute("n") === String(section.number)) return;
        if (previous?.matches?.("tei-num") && !previous.hidden
          && previous.textContent.trim() === `[${section.number}]`) return;
        if (previous?.matches?.('tei-milestone[unit="niese"]') && !previous.hidden
          && previous.getAttribute("n") === String(section.number)) return;
        const generated = makeGeneratedNieseLabel(section.number);
        if (section.Latin.note) {
          generated.lang = lang;
          generated.title = editorial("niese", section.Latin.note);
        }
        node.before(generated);
      });
    } else {
      const nextCitationNode = node => {
        node = nextContentNode(node);
        // Empty structural anchors have no displayed text. Keep the anchor,
        // but allow an otherwise adjacent matching citation across it.
        while (node?.matches?.('tei-anchor[type="traditional-boundary"], tei-anchor[type="bamberg-boundary"]')
          && !node.textContent.trim()) node = nextContentNode(node.nextSibling);
        return node;
      };
      display.querySelectorAll("tei-p > tei-num").forEach(label => {
        if (!label.closest("tei-body")
          || label.closest("tei-note, tei-app, tei-rdg, [data-original], tei-teiheader")) return;
        const match = label.textContent.trim().match(/^\[([1-9]\d*)\]$/);
        const marker = nextCitationNode(label.nextSibling);
        if (match && marker?.matches?.('tei-milestone[unit="niese"]')
          && marker.getAttribute("n") === match[1]) label.hidden = true;

        // Retain the richer inherited citation in I and the Proem, hiding
        // only an equivalent short marker at the same physical boundary.
        if ((Number(state.bookNum) === 1 || String(state.bookNum) === "preface") && !label.hidden) {
          const compound = label.textContent.trim().match(/^\[(?:[IVXLCDMivxlcdm]+\.)+([1-9]\d*)\]$/);
          let shortMarker = marker;
          // Proem 5 has a single intervening full stop, which stays in place.
          if (String(state.bookNum) === "preface" && label.parentElement.id === "english-preface-num5"
            && label.textContent.trim() === "[ii.5]" && marker?.nodeType === Node.TEXT_NODE
            && marker.textContent.trim() === ".") shortMarker = nextCitationNode(marker.nextSibling);
          if (compound && shortMarker?.matches?.('tei-milestone[unit="niese"]')
            && shortMarker.getAttribute("n") === compound[1]) shortMarker.hidden = true;
        }
      });

      if (String(state.bookNum) === "12") {
        // Two audited inherited labels repeat a certified number away from
        // its milestone. Check their actual context instead of deduplicating
        // arbitrary equal numbers across paragraphs or intervening prose.
        const letter = display.querySelector('[id="english-book12-num148"]');
        const letterLabel = nextContentNode(letter?.firstChild);
        const introduction = nextContentNode(letterLabel?.nextSibling);
        const letterStart = nextContentNode(introduction?.nextSibling);
        if (letterLabel?.matches?.("tei-num") && letterLabel.textContent.trim() === "[148]"
          && !letterLabel.closest("tei-note, tei-app, tei-rdg, [data-original], tei-teiheader")
          && introduction?.nodeType === Node.TEXT_NODE && introduction.textContent.trim() === "The epistle was this:"
          && letterStart?.matches?.('tei-milestone[unit="niese"][n="148"]')) letterLabel.hidden = true;

        const continuation = display.querySelector('[id="english-book12-num225"]');
        const continuationLabel = nextContentNode(continuation?.firstChild);
        const priorStart = display.querySelector('[id="english-book12-num223"] > tei-milestone[unit="niese"][n="226"]');
        if (continuationLabel?.matches?.("tei-num") && continuationLabel.textContent.trim() === "[226]"
          && !continuationLabel.closest("tei-note, tei-app, tei-rdg, [data-original], tei-teiheader")
          && priorStart && (priorStart.compareDocumentPosition(continuationLabel) & Node.DOCUMENT_POSITION_FOLLOWING)
          && continuation.querySelector('tei-milestone[unit="niese"][n="227"]')) continuationLabel.hidden = true;
      }
    }
    return display;
  };

  const decorateNieseMarkers = (language, data) => {
    if (!data || !supportsNieseSections()) return;

    if (language === "Latin" || language === "English") {
      data.querySelectorAll('tei-milestone[unit="niese"][n]').forEach(marker => {
        const rawNumber = marker.getAttribute("n");
        if (!/^[1-9]\d*$/.test(rawNumber || "")) return;

        marker.classList.add("niese-marker");
        marker.textContent = `[${parseInt(rawNumber, 10)}]`;
        const note = language === "English" && usesLodgeNative() ? null
          : nieseIdentityRegistry()?.sections.find(section => section.number === Number(rawNumber))?.[language]?.note;
        if (note) {
          marker.lang = lang;
          marker.title = editorial("niese", note);
        }
      });
      return;
    }

    if (activeWork.slug === "bellum" && language === "Greek") {
      const prefix = `greek-${currentIdBase()}-num`;
      const paragraphs = [
        ...(data.matches?.("tei-p") ? [data] : []),
        ...data.querySelectorAll("tei-p")
      ];

      paragraphs.forEach(paragraph => {
        if (!paragraph.id?.startsWith(prefix)) return;
        if (paragraph.querySelector(":scope > tei-num.niese-generated")) return;

        const rawNumber = paragraph.getAttribute("n")
          || paragraph.id.slice(prefix.length);
        if (!/^[1-9]\d*$/.test(rawNumber || "")) return;

        paragraph.insertBefore(
          makeGeneratedNieseLabel(rawNumber),
          paragraph.firstChild
        );
      });
    }
  };

  const decorateContraApionemSectionMarkers = (language, data) => {
    if (!data || activeWork.slug !== "contra-apionem") return;

    const prefix = `${String(language).toLowerCase()}-${currentIdBase()}-num`;
    const paragraphs = [
      ...(data.matches?.("tei-p") ? [data] : []),
      ...data.querySelectorAll("tei-p")
    ];

    paragraphs.forEach(paragraph => {
      if (!paragraph.id?.startsWith(prefix)) return;
      if (paragraph.querySelector(":scope > tei-num.niese-generated")) return;

      const rawNumber = paragraph.getAttribute("n")
        || paragraph.id.slice(prefix.length);
      if (!/^[1-9]\d*$/.test(rawNumber || "")) return;

      paragraph.insertBefore(
        makeGeneratedNieseLabel(rawNumber),
        paragraph.firstChild
      );
    });

    // Five Latin starts lie inside words rather than at paragraph starts.
    if (language === "Latin") {
      data.querySelectorAll('tei-milestone[unit="niese"][n]').forEach(marker => {
        const rawNumber = marker.getAttribute("n");
        if (!/^[1-9]\d*$/.test(rawNumber || "")) return;
        marker.hidden = false;
        marker.classList.add("niese-marker");
        marker.textContent = `[${parseInt(rawNumber, 10)}]`;
      });
    }
  };

  const citationDerivedChapterView = (language, data, chapterNum) => {
    if (!data || chapterNum === null || chapterNum === undefined || chapterNum === "") {
      return data;
    }

    if (displayedSourceUsesCanonicalIds(language)) {
      if (String(chapterNum) === "0") {
        const idBase = currentIdBase();

        return data.querySelector(
          `[id="latin-${idBase}-chapter0"]`
        );
      }

      return citationDerivedCanonicalChapterView(
        data,
        chapterNum
      );
    }

    return alignedChapterView(language, data, chapterNum);
  };

  const citationDerivedChapterNumbers = () => {
    const chapters = [...new Set(canonicalParagraphChapterMap().values())]
      .filter(Number.isInteger)
      .sort((a, b) => a - b);

    return [0, ...chapters];
  };

  const selectView = (language, data, idBase) => {
    if (!data) return null;
    const pollard = pollardSection();
    if (pollard && ["Latin", "English"].includes(language)) return pollardModule.textView(language, pollardIndex, pollard);
    if (language === "English" && usesLodgeNative()) return lodgeSelectView(data);
    if (usesTraditionalStructure()) {
      if (state.viewingLevel === "bamberg-level") {
        const record = bambergSelection();
        return record ? traditionalRangeView(language, data, record)
          : structuralUnavailable(language, t("reader_bamberg_division_missing"));
      }
      if (["chapter-level", "subchapter-level"].includes(state.viewingLevel))
        return traditionalRangeView(language, data, traditionalSelection());
      if (state.viewingLevel === "section-level" && state.sectionNum) return antiquitiesUnitView(language, data);
      if (state.viewingLevel === "section-level") return data;
    }

    const usesCanonicalIds = displayedSourceUsesCanonicalIds(language);

    if (
      activeWork.slug === "bellum"
      && language === "Greek"
      && ["chapter-level", "subchapter-level", "section-level"].includes(state.viewingLevel)
    ) {
      const scope = state.viewingLevel !== "chapter-level" && state.sectionNum
        ? canonicalFullData?.querySelector(
          `[id="latin-${idBase}-num${state.sectionNum}"]`
        )
        : (state.chapterNum ? canonicalChapterScope(state.chapterNum) : null);
      return scope ? bellumGreekRangeView(data, scope) : data;
    }

    switch(state.viewingLevel) {
      case "book-level":
        return data;
      case "niese-level":
        if (!state.nieseNum || !supportsNieseSections()) return data;
        return nieseView(language, data, state.nieseNum);
      case "chapter-level":
        if (!state.chapterNum) return data;

        if (usesMilestoneChapters()) {
          return milestoneChapterView(language, data, state.chapterNum);
        }

        if (usesCitationDerivedChapters()) {
          return citationDerivedChapterView(language, data, state.chapterNum);
        }

        if (!usesCanonicalIds) {
          return alignedChapterView(
            language,
            data,
            state.chapterNum
          );
        }

        return data.querySelector(
          `[id="latin-${idBase}-chapter${state.chapterNum}"]`
        );
      case "subchapter-level":
      case "section-level":
        if (state.sectionNum) {
          if (activeWork.sectionMilestoneUnit) {
            if (usesMilestoneChapters() && state.chapterNum) {
              return milestoneSectionView(
                language,
                data,
                state.chapterNum,
                state.sectionNum
              );
            }

            return milestoneAwareSectionView(
              language,
              data,
              state.sectionNum
            );
          }

          if (usesMilestoneChapters() && state.chapterNum) {
            return milestoneSectionView(
              language,
              data,
              state.chapterNum,
              state.sectionNum
            );
          }

          if (!usesCanonicalIds) {
            return alignedSectionView(
              language,
              data,
              state.sectionNum
            );
          }

          return data.querySelector(
            `[id="latin-${idBase}-num${state.sectionNum}"]`
          );
        }

        if (state.chapterNum) {
          if (usesMilestoneChapters()) {
            return milestoneChapterView(language, data, state.chapterNum);
          }

          if (usesCitationDerivedChapters()) {
            return citationDerivedChapterView(language, data, state.chapterNum);
          }

          if (!usesCanonicalIds) {
            return alignedChapterView(
              language,
              data,
              state.chapterNum
            );
          }

          return data.querySelector(
            `[id="latin-${idBase}-chapter${state.chapterNum}"]`
          );
        }

        return data;
      default:
        return data;
    }
  };

  const citationDerivedCanonicalChapterView = (data, chapterNum) => {
    if (!data || chapterNum === null || chapterNum === undefined || chapterNum === "") {
      return data;
    }

    if (String(chapterNum) === "0") {
      return data.querySelector(`[id="latin-${currentIdBase()}-chapter0"]`);
    }

    const wantedChapter = parseInt(chapterNum);
    const chapterMap = canonicalParagraphChapterMap();
    const wrapper = document.createElement("tei-div2");
    wrapper.setAttribute("type", "chapter");
    wrapper.setAttribute("n", String(wantedChapter));
    wrapper.dataset.syntheticChapter = "citation-derived";

    const seenIds = new Set();

    data.querySelectorAll("tei-p").forEach(paragraph => {
      if (!chapterMap.has(paragraph.id)) return;
      if (chapterMap.get(paragraph.id) !== wantedChapter) return;
      if (seenIds.has(paragraph.id)) return;

      seenIds.add(paragraph.id);
      wrapper.appendChild(paragraph.cloneNode(true));
    });

    return wrapper.childElementCount ? wrapper : null;
  };

  const selectCanonicalView = (data, idBase) => {
    if (!data) return null;
    if (usesTraditionalStructure()) return selectView(activeWork.alignment.language, data, idBase);

    switch(state.viewingLevel) {
      case "book-level":
        return data;
      case "niese-level":
        if (!state.nieseNum || !supportsNieseSections()) return data;
        return nieseView(activeWork.alignment.language, data, state.nieseNum);
      case "chapter-level":
        if (!state.chapterNum) return data;

        if (usesMilestoneChapters()) {
          return milestoneChapterView(
            activeWork.alignment.language,
            data,
            state.chapterNum,
            true
          );
        }

        if (usesCitationDerivedChapters()) {
          return citationDerivedCanonicalChapterView(data, state.chapterNum);
        }

        return data.querySelector(
          `[id*="latin-${idBase}-chapter${state.chapterNum}"]`
        );
      case "subchapter-level":
        return selectView(activeWork.alignment.language, data, idBase);
      case "section-level":
        if (state.sectionNum) {
          if (activeWork.sectionMilestoneUnit) {
            if (usesMilestoneChapters() && state.chapterNum) {
              return milestoneSectionView(
                activeWork.alignment.language,
                data,
                state.chapterNum,
                state.sectionNum,
                true
              );
            }

            return milestoneAwareSectionView(
              activeWork.alignment.language,
              data,
              state.sectionNum
            );
          }

          if (usesMilestoneChapters() && state.chapterNum) {
            return milestoneSectionView(
              activeWork.alignment.language,
              data,
              state.chapterNum,
              state.sectionNum,
              true
            );
          }

          return data.querySelector(`[id*="latin-${idBase}-num${state.sectionNum}"]`);
        }

        if (state.chapterNum) {
          if (usesMilestoneChapters()) {
            return milestoneChapterView(
              activeWork.alignment.language,
              data,
              state.chapterNum,
              true
            );
          }

          if (usesCitationDerivedChapters()) {
            return citationDerivedCanonicalChapterView(data, state.chapterNum);
          }

          return data.querySelector(
            `[id*="latin-${idBase}-chapter${state.chapterNum}"]`
          );
        }

        return data;
      default:
        return data;
    }
  };

  const updateLodgeNotesUI = () => {
    const isLodge = ["bellum", "antiquities", "contra-apionem"].includes(activeWork.slug)
      && state.sources.English === "lodge1602";
    if (englishPane) {
      if (usesLodgeNative()) englishPane.dataset.lodgeWork = activeWork.slug;
      else delete englishPane.dataset.lodgeWork;
    }

    if (lodgeNotesRow) {
      lodgeNotesRow.hidden = !isLodge;
      lodgeNotesRow.classList.toggle("hidden", !isLodge);
    }
    if (lodgeNotesCheckbox) lodgeNotesCheckbox.checked = state.lodgeNotesVisible;
    englishPane?.classList.toggle("lodge-notes-hidden", isLodge && !state.lodgeNotesVisible);
  };

  const updateLanguageUI = () => {
    Object.entries(languagePanes).forEach(([language, pane]) => {
      if (!pane) return;

      const configured = Boolean(
        activeWork.languages[language]
        && state.sources[language]
      );

      const checkbox = languagePaneCheckboxes[language];
      const checkboxWrapper = checkbox?.closest(".form-check");
      const sourceMenu = sourceSelectMenus[language];
      const sourceWrapper = sourceMenu?.closest(".source-select-row");

      if (checkboxWrapper) {
        checkboxWrapper.hidden = !configured;
        checkboxWrapper.classList.toggle("hidden", !configured);
      }

      if (!configured) {
        if (checkbox) checkbox.checked = false;

        pane.hidden = true;
        pane.classList.add("hidden");

        if (sourceWrapper) {
          sourceWrapper.hidden = true;
          sourceWrapper.classList.add("hidden");
        }

        return;
      }

      pane.hidden = false;
      for (const passage of pane.querySelectorAll("tei-text, tei-body, .pollard-text")) {
        passage.lang = languageTags[language];
      }

      if (checkbox && !checkbox.disabled) {
        pane.classList.toggle("hidden", !checkbox.checked);
      } else {
        pane.classList.remove("hidden");
      }

      const sources = availableSourceEntries(language);
      const selectedSource = activeWork.languages[language]
        ?.sources[state.sources[language]];
      const heading = pane.querySelector("h3");

      if (heading) {
        heading.innerText = selectedSource?.label
          ? t("reader_cited_source", {language: displayLanguage(language), source: selectedSource.label})
          : displayLanguage(language);
      }

      if (sourceMenu) {
        sourceMenu.options.length = 0;

        sources.forEach(([sourceKey, source]) => {
          sourceMenu.add(
            new Option(
              source.label,
              sourceKey,
              sourceKey === state.sources[language],
              sourceKey === state.sources[language]
            )
          );
        });

        const showSelector = sources.length > 1;

        if (sourceWrapper) {
          sourceWrapper.hidden = !showSelector;
          sourceWrapper.classList.toggle(
            "hidden",
            !showSelector
          );
        }
      }
    });
    updateLodgeNotesUI();
  };

  const updateNavigationForms = () => {
    const nieseAvailable = supportsNieseSections();
    const showChapter = (
      state.viewingLevel !== "book-level"
      && state.viewingLevel !== "niese-level"
      && state.viewingLevel !== "bamberg-level"
      && state.viewingLevel !== "pollard-level"
      && !isPreface()
    );
    const showSection = state.viewingLevel === "section-level";
    const bambergControl = document.getElementById("bamberg-level");
    const bambergAvailable = usesTraditionalStructure() && bambergRows().length > 0;
    if (bambergControl) bambergControl.disabled = !bambergAvailable;
    if (bambergSelectMenu) bambergSelectMenu.disabled = !bambergAvailable;
    bambergSelectForm?.classList.toggle("hidden", !bambergAvailable || state.viewingLevel !== "bamberg-level");
    const supportsSubchapters = usesTraditionalStructure() || usesCardwellSubchapters;
    subchapterSelectForm?.classList.toggle("hidden", !supportsSubchapters || state.viewingLevel !== "subchapter-level");
    const subchapterControl = document.getElementById("subchapter-level");
    if (subchapterControl) {
      subchapterControl.closest(".form-check").hidden = !supportsSubchapters;
      if (supportsSubchapters) {
        const available = usesCardwellSubchapters ? cardwellLocations.length > 0
          : traditionalRows("subchapter", isPreface() ? "" : state.chapterNum).length > 0;
        subchapterControl.disabled = !available;
        if (subchapterSelectMenu) subchapterSelectMenu.disabled = !available;
      }
    }
    const showNiese = state.viewingLevel === "niese-level" && nieseAvailable;

    const sectionIsNiese = sectionLevelUsesNiese();

    const sectionSelectorLabel = sectionSelectForm.querySelector(
      'label[for="section-selector"]'
    );
    if (sectionSelectorLabel) {
      sectionSelectorLabel.textContent = sectionIsNiese
        ? t("reader_select_niese")
        : (hasAlignmentUnitLevel ? t("reader_select_alignment") : t("reader_select_sub_chapter"));
    }

    const sectionLevelControl = document.getElementById("section-level");
    const sectionLevelLabel = sectionLevelControl
      ?.closest(".form-check")
      ?.querySelector('label[for="section-level"]');

    if (sectionLevelLabel) {
      sectionLevelLabel.textContent = sectionIsNiese
        ? t("ui_niese")
        : (hasAlignmentUnitLevel ? t("ui_alignment_unit") : t("ui_subchapter"));
    }

    chapterSelectForm.classList.toggle("hidden", !(hasSourceContents() || showChapter) || (hasAlignmentUnitLevel && showSection));
    sectionSelectForm.classList.toggle("hidden", !showSection);
    if (nieseSelectForm) nieseSelectForm.classList.toggle("hidden", !showNiese);

    const nieseLevelControl = document.getElementById("niese-level");
    const nieseLevelWrapper = nieseLevelControl?.closest(".form-check");
    if (nieseLevelControl) nieseLevelControl.disabled = !nieseAvailable;
    if (nieseLevelWrapper) {
      nieseLevelWrapper.hidden = !nieseAvailable;
      nieseLevelWrapper.classList.toggle("hidden", !nieseAvailable);
    }
    if (pollardControl) {
      pollardControl.closest(".pollard-option").hidden = !hasPollard();
      pollardSelectMenu.hidden = !isPollardView();
      if (isPollardView() && pollardIndex?.book === Number(state.bookNum)
        && pollardSelectMenu.dataset.book !== state.bookNum) {
        const options = pollardIndex.sections.map(s => new Option(s.n, s.n));
        if (pollardIndex.prologue.length) {
          const prologue = document.createElement("optgroup");
          prologue.label = t("deh_prologue");
          prologue.append(...pollardIndex.prologue.map(s => new Option("Prol. §" + s.n, "prologue-" + s.n)));
          const book = document.createElement("optgroup");
          book.label = t("reader_book_number",{number:"I"});
          book.append(...options);
          pollardSelectMenu.replaceChildren(prologue, book);
        } else {
          pollardSelectMenu.replaceChildren(...options);
        }
        pollardSelectMenu.dataset.book = state.bookNum;
      }
      pollardSelectMenu.value = pollardPrologue() && isPollardView()
        ? "prologue-" + state.pollardNum : state.pollardNum ?? "";
    }
  };

  const syncNavigationControls = () => {
    bookSelectMenu.value = state.bookNum;
    chapterSelectMenu.value = state.viewingLevel === "contents-level" ? "contents" : state.chapterNum ?? "";
    sectionSelectMenu.value = state.sectionNum ?? "";
    if (subchapterSelectMenu) subchapterSelectMenu.value = state.subchapterNum ?? "";
    if (nieseSelectMenu) nieseSelectMenu.value = state.nieseNum ?? "";
    if (bambergSelectMenu) bambergSelectMenu.value = state.bambergId ?? "";
    const divisions = bambergRows(), index = divisions.findIndex(row => row.id === state.bambergId);
    if (bambergPrevious) bambergPrevious.disabled = index <= 0;
    if (bambergNext) bambergNext.disabled = index < 0 || index >= divisions.length - 1;
    const citations = sectionLevelUsesNiese()
      ? [...sectionSelectMenu.options].filter(option => option.value).map(option => ({number: Number(option.value)}))
      : canonicalNieseStartEntries();
    const citationIndex = citations.findIndex(entry => entry.number === Number(sectionLevelUsesNiese() ? state.sectionNum : state.nieseNum));
    if (niesePrevious) niesePrevious.disabled = citationIndex <= 0;
    if (nieseNext) nieseNext.disabled = citationIndex < 0 || citationIndex >= citations.length - 1;

    const pageSelected = activeWork.slug === "deh" && state.viewingLevel === "book-level" && state.ussaniPage !== null;
    if (ussaniPageSelectMenu) ussaniPageSelectMenu.hidden = !pageSelected;
    const levelControl = document.getElementById(pageSelected ? "ussani-page-level" : state.viewingLevel);
    if (state.viewingLevel === "contents-level") viewingLevelSelectMenu.querySelectorAll("input[type=radio]").forEach(control => { control.checked = false; });
    if (levelControl) levelControl.checked = true;
  };

  const menuHasValue = (menu, value) => (
    [...menu.options].some(option => option.value === String(value))
  );

  const normalizeNavigationState = () => {
    if (usesTraditionalStructure() || state.viewingLevel === "contents-level") return false;
    let changed = false;

    if (
      state.viewingLevel === "niese-level"
      && !supportsNieseSections()
    ) {
      state.nieseNum = null;
      state.viewingLevel = "book-level";
      changed = true;
    }

    if (
      state.chapterNum !== null
      && state.chapterNum !== ""
      && !menuHasValue(chapterSelectMenu, state.chapterNum)
    ) {
      state.chapterNum = null;
      state.sectionNum = null;
      state.viewingLevel = "book-level";
      changed = true;
    }

    if (
      state.viewingLevel === "section-level"
      && state.sectionNum
      && !menuHasValue(sectionSelectMenu, state.sectionNum)
    ) {
      state.sectionNum = null;
      state.viewingLevel = state.chapterNum !== null
        ? "chapter-level"
        : "book-level";
      changed = true;
    }

    if (
      state.viewingLevel === "niese-level"
      && state.nieseNum
      && (
        !nieseSelectMenu
        || !menuHasValue(nieseSelectMenu, state.nieseNum)
      )
    ) {
      state.nieseNum = null;
      state.viewingLevel = "book-level";
      changed = true;
    }

    return changed;
  };

  const setBookSelectOptions = () => {
    let optionList = bookSelectMenu.options;
    optionList.length = 0;

    let options = [...Array(activeWork.bookCount).keys()].map(num => {
      const bookNumber = num + 1;
      const available = (
        !activeWork.availableBooks
        || activeWork.availableBooks.includes(bookNumber)
      );

      return {
        "text": bookNumber.toLocaleString(),
        "value": bookNumber.toLocaleString().padStart(2, "0"),
        "disabled": !available
      };
    });

    if (activeWork.preface) {
      options.unshift({
        "text": activeWork.preface.label,
        "value": activeWork.preface.value
      });
    }

    const selectedOption = options.find(option => option.value === state.bookNum);
    if (selectedOption) selectedOption.selected = true;

    options.forEach(option => {
      const optionElement = new Option(
        option.text,
        option.value,
        Boolean(option.selected),
        Boolean(option.selected)
      );

      optionElement.disabled = Boolean(option.disabled);
      optionList.add(optionElement);
    });
  };

  const prepareCardwellNavigation = idBase => {
    const prefix = `latin-${idBase}-num`;
    // The printed numbering restarts at each chapter. Both levels resolve
    // to the same stable unit ID for the text panes and annotation anchors.
    cardwellLocations = [...canonicalFullData.querySelectorAll('tei-div2[type="chapter"]')].flatMap(chapter =>
      [...chapter.querySelectorAll(`tei-p[id^="${prefix}"]`)].map((paragraph, index) => ({
        chapterNum: chapter.getAttribute("n"),
        subchapterNum: String(index + 1),
        sectionNum: paragraph.id.slice(prefix.length)
      }))
    );
    const chapterNum = state.chapterNum || cardwellLocations[0]?.chapterNum;
    if (state.viewingLevel === "subchapter-level") {
      const location = cardwellLocations.find(entry => entry.chapterNum === chapterNum
        && (!state.subchapterNum || entry.subchapterNum === state.subchapterNum));
      if (location) Object.assign(state, location);
      else {
        state.subchapterNum = null;
        state.sectionNum = null;
        state.viewingLevel = state.chapterNum ? "chapter-level" : "book-level";
      }
    } else if (state.viewingLevel === "section-level") {
      if (!state.sectionNum) {
        state.sectionNum = cardwellLocations.find(entry => entry.chapterNum === chapterNum)?.sectionNum ?? null;
      } else if (state.chapterNum && cardwellLocations.some(entry =>
        entry.sectionNum === state.sectionNum && entry.chapterNum !== state.chapterNum)) {
        state.chapterNum = null;
      }
    } else if (state.viewingLevel === "chapter-level" && !state.chapterNum) {
      state.chapterNum = chapterNum ?? null;
    } else if (state.viewingLevel === "niese-level" && !state.nieseNum) {
      const first = canonicalNieseStartEntries()[0];
      state.nieseNum = first ? String(first.number) : null;
    }
  };

  const fetchData = async () => {
    normalizeSourcesForBook();
    if (isPollardView()) {
      const status = document.getElementById("pollard-status");
      status.textContent = "";
      try {
        pollardIndex = await loadPollardIndex(Number(state.bookNum));
        const section = pollardSection();
        const label = pollardPrologue() ? "The Prologue" : "Book " + pollardModule.bookLabel(pollardIndex.book);
        if (!section) throw new Error(label + " has Pollard sections §1–" + pollardSections().length + ".");
        const unit = pollardIndex.units[section.parts[0].i];
        state.chapterNum = String(unit.c);
        state.sectionNum = String(unit.ordinal);
      } catch (error) {
        state.viewingLevel = "book-level";
        state.pollardNum = state.chapterNum = state.sectionNum = null;
        status.textContent = error.message;
      }
    }
    await loadLodgeMetadata();
    await loadTraditionalRegistry();
    await loadContentsRegistry();
    await loadNieseIdentityRegistry();
    if (state.viewingLevel === "contents-level" && !hasSourceContents()) state.viewingLevel = "book-level";
    const filename = currentFilename();
    const idBase = currentIdBase();

    normalizeSourcesForBook();

    fullData = {};
    viewData = {};

    for (const language of Object.keys(activeWork.languages)) {
      const sourceKey = state.sources[language];

      if (!sourceKey) {
        fullData[language] = null;
        continue;
      }

      fullData[language] = await fetchTei(
        language,
        sourceKey,
        filename
      );
    }

    const canonicalLanguage = activeWork.alignment.language;
    const canonicalSource = activeWork.alignment.source;

    if (
      state.sources[canonicalLanguage] === canonicalSource
      && fullData[canonicalLanguage]
    ) {
      canonicalFullData = fullData[canonicalLanguage];
    } else {
      canonicalFullData = await fetchTei(
        canonicalLanguage,
        canonicalSource,
        filename
      );
    }

    if (usesCardwellSubchapters) prepareCardwellNavigation(idBase);

    // Capture page context before rendering moves source nodes into the panes.
    // Books II–IV inherit their first printed page from the preceding book.
    ussaniBookPages = [];
    if (activeWork.slug === "deh" && fullData.Latin) {
      const first = ussaniPageAtStart(fullData.Latin);
      const last = Number([...fullData.Latin.querySelectorAll("tei-body tei-pb[n]")].at(-1)?.getAttribute("n"));
      if (first && last >= first) {
        ussaniBookPages = Array.from({length: last - first + 1}, (_, index) => first + index);
      }
    }

    invalidNieseRequest = null;
    if (activeWork.slug === "antiquities" && state.viewingLevel === "niese-level") {
      const entries = canonicalNieseStartEntries();
      if (unsupportedNieseBook !== null || !/^[1-9]\d*$/.test(String(state.nieseNum))
        || !Number.isSafeInteger(Number(state.nieseNum))
        || !entries.some(entry => entry.number === Number(state.nieseNum))) {
        invalidNieseRequest = {number: state.nieseNum, book: unsupportedNieseBook,
          first: entries[0]?.number, last: entries.at(-1)?.number};
      }
    }
    if (["bellum", "antiquities"].includes(activeWork.slug) && !isPreface()
      && !["niese-level", "contents-level"].includes(state.viewingLevel)) {
      Object.entries(fullData).forEach(([language, data]) => markJosephusParallelStarts(language, data));
    }

    const pollard = pollardSection();
    if (pollard) {
      canonicalViewData = document.createElement("div");
      for (const q of pollard.parts) {
        const id = pollardIndex.units[q.i].id;
        const paragraph = canonicalFullData.querySelector(`tei-p[id="${id}"]`);
        if (paragraph) canonicalViewData.append(paragraph.cloneNode(true));
      }
    } else {
      canonicalViewData = invalidNieseRequest ? null : selectCanonicalView(canonicalFullData, idBase);
    }

    Object.entries(fullData).forEach(([language, data]) => {
      viewData[language] = invalidNieseRequest ? null : selectView(language, data, idBase);
    });

    if (state.viewingLevel === "contents-level") {
      for (const language of Object.keys(activeWork.languages)) viewData[language] = await contentsView(language);
    }
    setChapterSelectOptions();
    setSubchapterSelectOptions();
    setBambergOptions();
    setSectionSelectOptions();
    setNieseSelectOptions();
    // Rendering moves canonical nodes into the visible panes. Capture their
    // ordered locations first, while the complete source tree is still intact.
    readerStops = buildReadingStops();
  };

  const addContraApionemTransmissionNotice = () => {
    greekPane?.querySelectorAll(".contra-apionem-lacuna-notice").forEach(el => el.remove());

    if (activeWork.slug !== "contra-apionem" || !greekPane) return;

    const greekView = viewData.Greek;
    if (!greekView) return;

    const selector = 'tei-p[type="latin-fallback"], tei-p[type="mixed-lacuna-edge"]';
    const containsFallback = (
      greekView.matches?.(selector)
      || greekView.querySelector?.(selector)
    );

    if (!containsFallback) return;

    // Suppress old-Latin fallback paragraphs in the Greek pane. The same text
    // is already available in the Boysen Latin pane; repeating it under a
    // "Greek: Niese" heading is misleading.
    greekPane.querySelectorAll('tei-p[type="latin-fallback"]').forEach(paragraph => {
      paragraph.hidden = true;
    });

    const notice = document.createElement("div");
    notice.className = "alert alert-secondary contra-apionem-lacuna-notice";
    notice.setAttribute("role", "note");
    const heading = document.createElement("strong");
    heading.textContent = t("reader_ca_greek_lacuna");
    notice.lang = lang;
    notice.append(heading, " ", t("reader_ca_greek_lacuna_detail"));
    greekPane.prepend(notice);
  };

  // Omission apparatus belongs to the rendered view, never the source text.
  const decorateOmittedGaps = (language, data) => {
    data.querySelectorAll('tei-gap[reason="omitted"]').forEach(gap => {
      if (gap.textContent.trim()) return;

      // Retain a source notice without adding a redundant editorial notice.
      const context = (gap.closest("tei-p") || gap.parentElement).cloneNode(true);
      context.querySelectorAll(".tei-omission-notice").forEach(notice => notice.remove());
      if (/\bomitted\s+(?:in|from)\b/i.test(context.textContent)) return;

      // Respect an established presentation, such as the Lodge CSS notice.
      const hasNotice = ["::before", "::after"].some(pseudo => {
        const content = window.getComputedStyle(gap, pseudo).content;
        return content && !["none", "normal", '""', "''"].includes(content);
      });
      if (hasNotice) return;

      const notice = document.createElement("span");
      notice.className = "tei-omission-notice";
      notice.setAttribute("role", "note");
      notice.lang = lang;
      notice.textContent = t("reader_witness_omission", {language: lang === "en" ? language : displayLanguage(language).toLowerCase()});
      gap.appendChild(notice);
    });
  };

  const renderInvalidNieseNotice = () => {
    document.getElementById("unsupported-niese-notice")?.remove();
    if (!invalidNieseRequest) return;
    const panes = document.getElementById("pane-container");
    const notice = document.createElement("aside");
    notice.id = "unsupported-niese-notice";
    notice.className = "alert alert-secondary";
    notice.setAttribute("role", "alert");
    const description = document.createElement("p");
    description.textContent = invalidNieseRequest.book !== null
      ? t("reader_aj_invalid_book", {book: invalidNieseRequest.book})
      : t("reader_aj_invalid_niese", {number: invalidNieseRequest.number, book: currentBookLabel(), first: invalidNieseRequest.first, last: invalidNieseRequest.last});
    notice.appendChild(description);
    const addLink = (book, number, label) => {
      const url = new URL(window.location.href);
      ["chapter", "subchapter", "bamberg", "unit", "num", "view", "niese"].forEach(key => url.searchParams.delete(key));
      url.searchParams.set("book", book); url.searchParams.set("niese", number);
      const link = document.createElement("a"); link.href = url.href; link.textContent = label;
      if (notice.childElementCount > 1) notice.append(" · ");
      notice.appendChild(link);
    };
    addLink("preface", "1", t("reader_aj_proem_link"));
    addLink("1", "27", t("reader_aj_book_one_link"));
    (readerFrame || panes).before(notice);
  };

  const ussaniPageAtStart = (data) => {
    const passage = data.querySelector("tei-body") || data;
    const text = document.createTreeWalker(passage, NodeFilter.SHOW_TEXT, node =>
      node.textContent.trim() && !node.parentElement?.closest("tei-num, [data-original]")
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
    ).nextNode();
    const breaks = fullData.Latin.querySelectorAll("tei-body tei-pb[n]");
    if (!text || !breaks.length) return null;

    // Books II–IV begin on the preceding page. Page numbers are consecutive
    // across the five source files, including where one printed page spans two books.
    let page = Number(breaks[0].getAttribute("n")) - 1;
    for (const marker of breaks) {
      if (!(marker.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
      page = Number(marker.getAttribute("n"));
    }
    return page;
  };

  const ussaniPageLink = (page) => {
    const link = document.createElement("a");
    link.className = "ussani-page-link";
    link.dataset.ussaniPage = String(page);
    link.href = `https://www.google.ca/books/edition/Hegesippi_qvi_dicitvr_historiae_libri_v/RWcwAAAAYAAJ?gbpv=1&pg=PA${page}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `[p. ${page}]`;
    link.setAttribute("aria-label", t("reader_ussani_google",{page}));
    return link;
  };

  const updateUssaniPages = () => {
    latinPane.querySelector(".ussani-opening-page")?.remove();
    latinPane.querySelectorAll(".ussani-page-link").forEach(link => {
      const parent = link.parentNode;
      link.remove();
      parent.normalize();
    });
    if (!ussaniPagesCheckbox.checked || !ussaniOpeningPage) return;

    const opening = document.createElement("p");
    opening.className = "ussani-opening-page";
    opening.appendChild(ussaniPageLink(ussaniOpeningPage));
    latinPane.querySelector("h3").after(opening);

    latinPane.querySelectorAll("tei-pb[n]").forEach(marker => {
      const page = Number(marker.getAttribute("n"));
      if (page <= ussaniOpeningPage) return;

      const link = ussaniPageLink(page);
      const continuation = marker.nextSibling;
      if (continuation?.nodeType !== Node.TEXT_NODE
        || !/[\p{L}\p{M}]$/u.test(marker.previousSibling?.textContent || "")
        || !/^\p{L}/u.test(continuation.data)) {
        marker.appendChild(link);
        return;
      }

      // As in the Froben reader, place the label after a word divided by the page break.
      const wordEnd = continuation.data.search(/\s/u);
      if (wordEnd < 0) continuation.after(link);
      else continuation.splitText(wordEnd).before(link);
    });
  };

  const selectUssaniPage = async page => {
    if (readerLoading || !ussaniBookPages.includes(Number(page))) return;
    if (ussaniPagesCheckbox) ussaniPagesCheckbox.checked = true;
    try {
      await setState(() => {
        clearContentsLocation();
        state.chapterNum = null;
        state.viewingLevel = "book-level";
        state.ussaniPage = String(page);
      });
    } catch (error) {
      const status = document.getElementById("ussani-page-status");
      if (status) status.textContent = t("reader_page_load_error");
      console.error(error);
    }
  };

  const updateUssaniPageNavigation = () => {
    if (!ussaniPageSelectMenu) return;
    ussaniPageSelectMenu.replaceChildren();
    ussaniBookPages.forEach(page => ussaniPageSelectMenu.add(new Option(String(page), String(page))));
    const requested = state.ussaniPage;
    const valid = requested !== null && /^[1-9]\d*$/.test(requested)
      && ussaniBookPages.includes(Number(requested));
    ussaniPageSelectMenu.value = valid ? requested : String(ussaniOpeningPage);
    const status = document.getElementById("ussani-page-status");
    status.textContent = "";
    if (requested !== null && !valid) {
      status.textContent = t("reader_ussani_range_error",{start:ussaniBookPages[0],end:ussaniBookPages.at(-1)});
    }
  };

  const scrollToUssaniPage = () => {
    if (activeWork.slug !== "deh" || state.ussaniPage === null
      || !/^[1-9]\d*$/.test(state.ussaniPage) || !ussaniBookPages.includes(Number(state.ussaniPage))) return;
    const target = [...latinPane.querySelectorAll(".ussani-page-link")]
      .find(link => link.dataset.ussaniPage === state.ussaniPage);
    if (!target) return;
    target.classList.add("ussani-selected-page");
    target.focus({preventScroll: true});
    target.scrollIntoView({block: "center", behavior: "instant"});
  };

  const renderUI = (pollardMarkers) => {
    const pollardStarts = !isPollardView() && pollardMarkers?.starts.book === Number(state.bookNum)
      ? pollardMarkers.starts : null;
    ussaniOpeningPage = null;
    // Clear panes if text already loaded.
    Object.values(languagePanes).forEach(pane => {
      if (!pane) return;

      [...pane.childNodes].forEach(node => {
        if (node.localName !== "h3") {
          pane.removeChild(node);
        }
      });
    });

    Object.entries(viewData).forEach(([language, sourceData]) => {
      const data = antiquitiesBookNumberingDisplayCopy(language, sourceData);
      const pane = languagePanes[language];

      if (pane && data) {
        // The canonical DEH source uses empty <unclear/> elements to encode
        // Ussani's printed crux (dagger). CETEI preserves the empty element
        // but has no visible default representation, so supply the publication
        // glyph in the site layer without changing the canonical XML.
        if (activeWork.slug === "deh" && language === "Latin") {
          data.querySelectorAll("tei-unclear:empty").forEach(marker => {
            marker.textContent = "†";
          });
          if (ussaniPagesCheckbox && state.sources.Latin === "ussani") {
            ussaniOpeningPage = pollardSection()?.p1 ?? ussaniPageAtStart(data);
          }
        }

        // Chapter milestones are editorial structure markers, not displayed
        // text.  Hide them explicitly in book-level views as well as in the
        // synthetic chapter fragments produced above.
        if (["antiquities", "contra-apionem"].includes(activeWork.slug)) {
          data.querySelectorAll('tei-milestone[unit="chapter"]').forEach(marker => {
            marker.hidden = true;
          });
        }

        if (usesTraditionalStructure()) data.querySelectorAll('tei-anchor[type="traditional-boundary"], tei-anchor[type="bamberg-boundary"]').forEach(marker => marker.hidden = true);
        decorateNieseMarkers(language, data);
        decorateContraApionemSectionMarkers(language, data);
        if (pollardStarts) pollardMarkers.decorateTei(data, pollardStarts[language.toLowerCase()]);
        pane.appendChild(data);
        decorateOmittedGaps(language, data);
      }
    });

    if (ussaniPagesCheckbox) updateUssaniPages();
    updateUssaniPageNavigation();
    renderInvalidNieseNotice();
    const related = invalidNieseRequest ? null : nieseIdentityRegistry()?.relatedPassage;
    if (related && (!state.nieseNum || Number(state.nieseNum) === nieseIdentityRegistry().range[1])) {
      const note = document.createElement("p");
      note.className = "niese-related-passage";
      const link = document.createElement("a");
      const url = new URL(window.location.href);
      ["chapter", "subchapter", "bamberg", "unit", "num", "view", "niese"].forEach(key => url.searchParams.delete(key));
      url.searchParams.set("book", related.book);
      if (related.niese) url.searchParams.set("niese", related.niese);
      link.href = url.href;
      link.textContent = related.label === "Begin Book I narrative at I.27" ? t("reader_aj_open_narrative") : related.label;
      note.appendChild(link); latinPane.appendChild(note);
    }

    bookLabel.innerText = currentBookLabel();
    chapterLabel.innerText = state.viewingLevel === "book-level" ? "" : chapterDisplayLabel();
    sectionLabel.innerText = (
      state.nieseNum
      && state.viewingLevel === "niese-level"
    )
      ? t("reader_niese_number",{number:parseInt(state.nieseNum, 10)})
      : (
        state.sectionNum
        && state.viewingLevel === "section-level"
      )
        ? (
          sectionLevelUsesNiese()
            ? t("reader_niese_number",{number:parseInt(state.sectionNum, 10)})
            : sectionDisplayLabel()
        )
        : "";

    if (state.viewingLevel === "subchapter-level")
      sectionLabel.innerText = state.subchapterNum ? t("reader_subchapter_number",{number:state.subchapterNum}) : "";
    if (usesTraditionalStructure() && state.viewingLevel === "bamberg-level")
      sectionLabel.innerText = bambergSelection() ? t("reader_bamberg_number",{number:bambergSelection().display}) : t("ui_bamberg");
    if (state.viewingLevel === "contents-level") { chapterLabel.innerText = t("ui_contents"); sectionLabel.innerText = ""; }
    const pollard = pollardSection();
    if (pollard) {
      bookLabel.innerText = pollardPrologue() ? t("deh_prologue") : t("reader_book_number",{number:pollardModule.bookLabel(pollardIndex.book)});
      chapterLabel.innerText = "";
      sectionLabel.innerText = pollardModule.reference(pollard);
    }
    if (pollardHeader && pollardModule) pollardModule.updateHeader(pollardHeader, pollardIndex, pollard);
    if (invalidNieseRequest) {
      if (invalidNieseRequest.book !== null) bookLabel.innerText = t("reader_unsupported_aj_book");
      sectionLabel.innerText = t("reader_unsupported_niese");
    }
    updateLanguageUI();
    addLodgeSourceControls();
    updateNavigationForms();
    addContraApionemTransmissionNotice();
    updateTraditionalNotice();
    syncNavigationControls();
    if (activeWork.slug === "bellum") {
      const idBase = currentIdBase();
      const section = state.viewingLevel === "niese-level" && canonicalViewData ? Number(state.nieseNum) : null;
      let target = "latin-" + idBase;
      if (section) {
        target = "niese-" + idBase + "-" + section;
      } else if (["section-level", "subchapter-level"].includes(state.viewingLevel) && state.sectionNum) {
        target += "-num" + state.sectionNum;
      } else if (state.viewingLevel === "chapter-level" && state.chapterNum !== null) {
        target += "-chapter" + state.chapterNum;
      }
      document.dispatchEvent(new CustomEvent("bellum-view-rendered", {
        detail: {
          book: Number(state.bookNum),
          section,
          level: state.viewingLevel,
          target,
          available: Boolean(viewData.Latin)
        }
      }));
    }
    if (activeWork.slug === "antiquities") {
      const book = isPreface() ? "preface" : String(Number(state.bookNum));
      const section = state.viewingLevel === "niese-level" && !invalidNieseRequest ? Number(state.nieseNum) : null;
      let target = null;
      switch (state.viewingLevel) {
        case "book-level": target = book; break;
        case "chapter-level":
        case "subchapter-level": target = traditionalSelection()?.id; break;
        case "section-level": target = state.sectionNum ? `latin-${currentIdBase()}-num${state.sectionNum}` : book; break;
        case "niese-level": target = `niese-${book}-${state.nieseNum}`; break;
      }
      document.dispatchEvent(new CustomEvent("antiquities-view-rendered", {
        detail: {book, section, target, level: state.viewingLevel, available: !invalidNieseRequest}
      }));
    }
    // Optional scholarly parallels live outside the textual alignment layer.
    if (activeWork.slug === "deh") {
      const detail = {
        book: parseInt(state.bookNum, 10),
        chapter: state.chapterNum,
        num: state.sectionNum,
        level: pollard ? "section-level" : state.viewingLevel
      };
      if (frenchPane) frenchPane.dataset.dehLocation = JSON.stringify(detail);
      if (pollard) detail.pollard = {section:pollard, units:pollard.parts.map(q => pollardIndex.units[q.i])};
      if (pollardStarts) detail.pollardStarts = pollardStarts;
      document.dispatchEvent(new CustomEvent("deh-view-rendered", {detail}));
    }
  };

  const displayedLatinTargets = paragraphId => [...latinPane.querySelectorAll("[id], [sameAs]")].filter(node =>
    node.id === paragraphId || (node.getAttribute("sameAs") || "").split(/\s+/).some(id => id.replace(/^#/, "") === paragraphId));
  const displayedLatinTarget = paragraphId => displayedLatinTargets(paragraphId)[0];

  const followAnnotationHash = () => {
    let id;
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
    if (!id) return;
    const annotation = document.getElementById(id);
    if (annotation && annotationsList.contains(annotation)) {
      setAnnotationsExpanded(true);
      const entry = annotation.matches("article") ? annotation : annotation.querySelector("article");
      entry?.focus({preventScroll: true}); entry?.scrollIntoView({block: "nearest"});
    } else {
      const targets = displayedLatinTargets(id);
      targets.forEach(target => target.classList.add("annotation-target"));
      const first = targets[0];
      if (first) { first.tabIndex = -1; first.focus({preventScroll: true}); first.scrollIntoView({block: "center"}); }
    }
  };
  window.addEventListener("hashchange", followAnnotationHash);

  const parseAnnotations = async () => {
    const dehAvailable = activeWork.slug !== "deh" || await loadDEHAnnotations();
    const annotations = [...canonicalFullData.getElementsByTagName("tei-app")];
    const supplements = annotationApi?.getSupplementalAnnotations(activeWork.slug, state.bookNum) || [];
    const dehRecords = activeWork.slug === "deh" && dehAvailable ? annotationApi.getDEHAnnotations(state.bookNum) : [];
    if (annotations.length || supplements.length || dehRecords.length) await loadAnnotationCitations();
    annotatedParagraphs = [];
    let htmlString = annotationApi?.legend(annotationLanguage, activeWork.slug) || "";
    let displayNumber = 1, readingCount = 0, supplementalCount = 0, dehCount = 0;
    const occurrences = new Map(), links = new Map();
    const witnesses = new Map([...canonicalFullData.getElementsByTagName("tei-witness")].map(w => [w.id, w.textContent]));
    const visibleNodes = [canonicalViewData, ...canonicalViewData.querySelectorAll("[id], [sameAs]")];
    const visibleIds = new Set(visibleNodes.flatMap(node => [node.id,
      ...(node.getAttribute("sameAs") || "").split(/\s+/).map(id => id.replace(/^#/, ""))]).filter(Boolean));
    const appendRecord = record => {
      const rendered = annotationApi?.renderAnnotation(record, {lang: annotationLanguage, startNumber: displayNumber});
      if (!rendered) return;
      htmlString += rendered.html; displayNumber += rendered.count;
      if (record.sourceConvention === "deh-csv-20261027") dehCount++;
      else if (record.editorialSupplementId) supplementalCount++; else readingCount++;
      // CSV locations cover whole chapters. A subsection view can offer a link
      // to its chapter's notes without asserting a narrower annotation location.
      const targetId = record.locationTargetId || record.alignmentUnitId;
      const visibleTarget = visibleIds.has(targetId) ? targetId
        : record.coveredAlignmentUnitIds?.find(id => visibleIds.has(id));
      if (visibleTarget && rendered.count) {
        links.set(visibleTarget, links.get(visibleTarget) || {anchor: rendered.interpreted.anchor, count: 0, chapter: record.locationGranularity === "chapter"});
        links.get(visibleTarget).count += rendered.count;
      }
    };
    const appendedSupplements = new Set();
    const appendSupplements = paragraphId => supplements.forEach(record => {
      if (record.alignmentUnitId !== paragraphId || !visibleIds.has(paragraphId)
          || appendedSupplements.has(record.editorialSupplementId)) return;
      appendRecord(record); appendedSupplements.add(record.editorialSupplementId);
    });
    annotations.forEach(anno => {
      const children = [...anno.children];
      const paragraphTag = children[0]?.getAttribute("source") || "";
      const paragraphId = paragraphTag.replace(/^#/, "");
      const citation = annotationApi?.resolveAlignmentCitation(activeWork.slug, paragraphId);
      const unlocated = citation?.verificationStatus !== "verified";
      children.slice(1).forEach(child => {
        const source = child.getAttribute("source") || "", siglum = source.replace(/^#/, "");
        const key = JSON.stringify([paragraphId, siglum]);
        const occurrence = (occurrences.get(key) || 0) + 1; occurrences.set(key, occurrence);
        // Unlocated records remain at source-book level; no passage is inferred.
        if (!visibleIds.has(paragraphId) && !(unlocated && state.viewingLevel === "book-level")) return;
        const record = {work: activeWork.slug, alignmentUnitId: paragraphId, siglum, occurrence,
          sourceBook: state.bookNum,
          originalId: child.id || anno.id || null, notation: child.textContent,
          originalAlignmentReference: children[0]?.getAttribute("source") || null,
          originalManuscriptReference: child.getAttribute("source"), witnessLabel: witnesses.get(siglum) || null};
        appendRecord(record);
      });
      appendSupplements(paragraphId);
    });
    supplements.forEach(record => appendSupplements(record.alignmentUnitId));
    dehRecords.forEach(record => {
      if (visibleIds.has(record.locationTargetId) || record.coveredAlignmentUnitIds.some(id => visibleIds.has(id))) appendRecord(record);
    });
    if (!dehAvailable) htmlString = `<p role="status">${annotationLanguage === "fr" ? 'Les annotations manuscrites n’ont pas pu être chargées. Rechargez la page pour réessayer.' : 'Manuscript annotations could not be loaded. Reload the page to try again.'}</p>`;
    annotationsList.innerHTML = htmlString;
    annotationsList.dataset.readingCount = String(readingCount);
    annotationsList.dataset.supplementalReadingCount = String(supplementalCount);
    annotationsList.dataset.dehReadingCount = String(dehCount);
    annotationsList.dataset.annotationCount = String(displayNumber - 1);
    const hasAnnotations = readingCount + supplementalCount + dehCount > 0;
    if (annotationsPanel) annotationsPanel.hidden = !hasAnnotations && dehAvailable;
    document.documentElement.classList.toggle("has-manuscript-annotations", hasAnnotations);
    const heading = document.querySelector("#annotations-header button");
    if (heading && annotationLabels) heading.textContent = annotationLabels.heading;
    const highlightWrapper = highlightCheckbox?.closest(".form-check");
    if (highlightWrapper) highlightWrapper.hidden = !hasAnnotations;
    if (!hasAnnotations && highlightCheckbox) highlightCheckbox.checked = false;
    latinPane.querySelectorAll(".text-annotations").forEach(node => node.remove());
    annotatedParagraphs = [...links.keys()];
    links.forEach(({anchor, count, chapter}, paragraphId) => {
      const targets = displayedLatinTargets(paragraphId);
      targets.forEach(target => target.classList.toggle("highlight", !!highlightCheckbox?.checked));
      const target = targets.at(-1);
      if (target) {
        const link = document.createElement("a"); link.className = "text-annotations";
        link.href = `#${encodeURIComponent(anchor)}`; link.lang = annotationLanguage;
        link.textContent = `${count} ${count === 1 ? "annotation" : annotationLabels.annotations}${chapter ? annotationLanguage === "fr" ? ' pour ce chapitre' : ' for this chapter' : ''}`;
        link.addEventListener("click", () => { setAnnotationsExpanded(true); });
        target.appendChild(link);
      }
    });
    annotationsList.querySelectorAll(".annotation-passage").forEach(link => {
      const targetUrl = new URL(link.href);
      // Keep deployments below a base path and current source preferences.
      const current = new URL(window.location.href);
      targetUrl.pathname = current.pathname;
      for (const [key, value] of current.searchParams) {
        if (!["book", "chapter", "unit", "num", "niese", "view", "subchapter", "bamberg"].includes(key)) targetUrl.searchParams.set(key, value);
      }
      link.href = targetUrl.href;
      link.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        if (state.viewingLevel === "book-level" && displayedLatinTarget(link.dataset.unit)) {
          event.preventDefault();
          history.pushState(null, "", `#${encodeURIComponent(link.dataset.unit)}`);
          followAnnotationHash();
        }
      });
    });
    followAnnotationHash();
  };

  const setBambergOptions = () => {
    if (!bambergSelectMenu || !usesTraditionalStructure()) return;
    bambergSelectMenu.options.length = 0;
    bambergRows().forEach(row => bambergSelectMenu.add(new Option(row.display, row.id)));
  };
  const setSubchapterSelectOptions = () => {
    if (!subchapterSelectMenu || (!usesTraditionalStructure() && !usesCardwellSubchapters)) return;
    subchapterSelectMenu.options.length = 0;
    subchapterSelectMenu.add(new Option("", ""));
    if (usesCardwellSubchapters) {
      cardwellLocations.filter(entry => entry.chapterNum === state.chapterNum)
        .forEach(entry => subchapterSelectMenu.add(new Option(entry.subchapterNum, entry.subchapterNum)));
      return;
    }
    traditionalRows("subchapter", isPreface() ? "" : (state.chapterNum || ""))
      .forEach(row => subchapterSelectMenu.add(new Option(row.display, row.subchapter)));
  };
  const setChapterNavigationOptions = () => {
    if (usesTraditionalStructure()) {
      chapterSelectMenu.options.length = 0;
      chapterSelectMenu.add(new Option("", ""));
      traditionalRows("chapter").forEach(row => chapterSelectMenu.add(new Option(row.display, row.chapter)));
      return;
    }
    if (state.viewingLevel === "book-level" && !hasSourceContents()) return;

    let latinChapters = [];

    if (usesMilestoneChapters()) {
      latinChapters = milestoneChapterNumbers();
    } else if (usesCitationDerivedChapters()) {
      latinChapters = citationDerivedChapterNumbers();
    } else {
      canonicalFullData.querySelectorAll("tei-div2").forEach(el => {
        // Null checking for chapters that are missing IDs.
        if (el.id.split("-")[2]) {
          const chapterNumber = parseInt(
            el.id.split("-")[2].replace("chapter","")
          );
          latinChapters.push(chapterNumber);
        }
      });
    }

    let optionList = chapterSelectMenu.options;
    optionList.length = 0;

    let options = latinChapters.map(num => ({
      "text": activeWork.chapterLabels?.[String(num)] || (num).toLocaleString(),
      "value": (num).toLocaleString()
    }));

    options.unshift({
      "text": '',
      "value": ''
    });

    options.forEach(option =>
      optionList.add(
        new Option(option.text, option.value, option.selected)
      )
    );
  };

  const setChapterSelectOptions = () => {
    setChapterNavigationOptions();
    [...chapterSelectMenu.options].filter(option => option.value === "contents").forEach(option => option.remove());
    if (hasSourceContents()) chapterSelectMenu.add(new Option(t("ui_contents"), "contents"), 0);
  };

  const setSectionSelectOptions = () => {
    if (usesTraditionalStructure()) {
      sectionSelectMenu.options.length = 0;
      sectionSelectMenu.add(new Option("", ""));
      const prefix = `latin-${currentIdBase()}-num`;
      canonicalFullData.querySelectorAll("tei-p[id]").forEach(p => {
        if (!p.id.startsWith(prefix)) return;
        const suffix = p.id.slice(prefix.length);
        if (suffix) sectionSelectMenu.add(new Option(suffix, suffix));
      });
      return;
    }
    if (state.viewingLevel !== "section-level") return;
    if (usesCardwellSubchapters) {
      sectionSelectMenu.options.length = 0;
      cardwellLocations.forEach(({sectionNum}) => sectionSelectMenu.add(new Option(sectionNum, sectionNum)));
      return;
    }
    if (activeWork.sectionMilestoneUnit) {
      // Section navigation is global by default. If a Boysen chapter has
      // already been selected, narrow the menu to that chapter; otherwise
      // expose every Niese section in the current book.
      const hasChapter = (
        state.chapterNum !== null
        && state.chapterNum !== ""
        && String(state.chapterNum) !== "0"
      );

      const scope = hasChapter
        ? (
          milestoneChapterView(
            activeWork.alignment.language,
            canonicalFullData,
            state.chapterNum,
            true
          ) || canonicalFullData
        )
        : canonicalFullData;

      const prefix = `latin-${currentIdBase()}-num`;
      const seen = new Set();
      const sections = [...scope.querySelectorAll(`[id^="${prefix}"]`)]
        .filter(el => (
          el.matches("tei-p")
          || (
            el.matches("tei-milestone")
            && el.getAttribute("unit") === activeWork.sectionMilestoneUnit
          )
        ))
        .map(el => {
          const sectionNumber = parseInt(
            el.id.split("-")[2]?.replace("num", "")
          );
          return {
            number: sectionNumber,
            label: sectionNumber.toLocaleString()
          };
        })
        .filter(section => (
          Number.isInteger(section.number)
          && !seen.has(section.number)
          && seen.add(section.number)
        ));

      const optionList = sectionSelectMenu.options;
      optionList.length = 0;
      optionList.add(new Option("", ""));
      sections.forEach(section => (
        optionList.add(new Option(section.label, String(section.number)))
      ));
      return;
    }


    let sections = [];
    let sectionParagraphs = [];

    if (
      usesMilestoneChapters()
      && state.chapterNum !== null
      && state.chapterNum !== ""
      && String(state.chapterNum) !== "0"
    ) {
      const chapterScope = milestoneChapterView(
        activeWork.alignment.language,
        canonicalFullData,
        state.chapterNum,
        true
      );

      if (chapterScope) {
        const seenIds = new Set();
        chapterScope.querySelectorAll("tei-p").forEach(paragraph => {
          if (!paragraph.id || seenIds.has(paragraph.id)) return;
          seenIds.add(paragraph.id);
          sectionParagraphs.push(paragraph);
        });
      }
    } else if (
      usesCitationDerivedChapters()
      && state.chapterNum !== null
      && state.chapterNum !== ""
      && String(state.chapterNum) !== "0"
    ) {
      const wantedChapter = parseInt(state.chapterNum);
      const chapterMap = canonicalParagraphChapterMap();
      const seenIds = new Set();

      canonicalFullData.querySelectorAll("tei-p").forEach(paragraph => {
        if (chapterMap.get(paragraph.id) !== wantedChapter) return;
        if (seenIds.has(paragraph.id)) return;

        seenIds.add(paragraph.id);
        sectionParagraphs.push(paragraph);
      });
    } else {
      let sectionScope = canonicalFullData;

      if (state.chapterNum !== null && state.chapterNum !== "") {
        const chapterId = `latin-${currentIdBase()}-chapter${state.chapterNum}`;
        const chapter = canonicalFullData.querySelector(`[id="${chapterId}"]`);

        if (chapter) sectionScope = chapter;
      }

      sectionParagraphs = [...sectionScope.getElementsByTagName("tei-p")];
    }

    sectionParagraphs.forEach(el => {
      const sectionNumber = parseInt(
        el?.id?.split("-")[2]?.replace("num","")
      );

      if (!sectionNumber) return;

      let label = sectionNumber.toLocaleString();

      if (activeWork.sectionLabelSource === "num") {
        const visibleLabel = el.querySelector("tei-num")?.innerText?.trim();
        if (visibleLabel) label = visibleLabel;
      }

      sections.push({
        number: sectionNumber,
        label
      });
    });

    let optionList = sectionSelectMenu.options;
    optionList.length = 0;

    let options = sections.map(section => ({
      "text": section.label,
      "value": section.number.toLocaleString()
    }));

    options.unshift({
      "text": '',
      "value": ''
    });

    options.forEach(option =>
      optionList.add(
        new Option(option.text, option.value, option.selected)
      )
    );
  };

  const setNieseSelectOptions = () => {
    if (!nieseSelectMenu) return;

    const optionList = nieseSelectMenu.options;
    optionList.length = 0;

    if (!supportsNieseSections()) return;

    const entries = canonicalNieseStartEntries();
    const seen = new Set();

    optionList.add(new Option("", ""));

    entries.forEach(entry => {
      if (seen.has(entry.number)) return;
      seen.add(entry.number);

      optionList.add(
        new Option(
          entry.number.toLocaleString(),
          entry.number.toLocaleString()
        )
      );
    });
  };

  const resolvePendingUrlUnit = () => {
    if (!pendingUrlUnit || !usesChapterLocalUrlUnits()) return false;

    const wantedChapter = state.chapterNum === null
      ? null
      : String(parseInt(state.chapterNum, 10));

    const wantedUnit = String(parseInt(pendingUrlUnit, 10));

    const options = [...sectionSelectMenu.options].filter(
      option => option.value !== ""
    );

    // Canonical interpretation: chapter-local citation unit.
    let match = options.find(option => {
      const location = citationLocationFromLabel(option.text);

      return (
        location
        && location.chapterNum === wantedChapter
        && location.unitNum === wantedUnit
      );
    });

    // Compatibility with the global-num unit links created during
    // development before chapter-local DEH URLs were adopted.
    if (!match) {
      match = options.find(option => option.value === wantedUnit);
    }

    pendingUrlUnit = null;

    if (!match) {
      state.sectionNum = null;
      state.viewingLevel = state.chapterNum !== null
        ? "chapter-level"
        : "book-level";
      return false;
    }

    state.sectionNum = match.value;
    return true;
  };

  // Traverse real source/registry entries, never chapter-number arithmetic.
  // Section menus can be narrowed to a chapter; reading forward still crosses
  // that boundary, using the canonical book's complete sequence of units.
  const buildReadingStops = () => {
    const options = menu => [...(menu?.options || [])]
      .filter(option => option.value && option.value !== "contents" && !option.disabled);
    switch (state.viewingLevel) {
      case "pollard-level": return pollardSections().map(s => ({pollardNum: s.n, chapterNum: state.chapterNum}));
      case "book-level": return [{bookNum: state.bookNum}];
      case "chapter-level":
        return options(chapterSelectMenu).map(option => ({chapterNum: option.value}));
      case "subchapter-level":
        if (usesCardwellSubchapters) return cardwellLocations;
        return traditionalRows("subchapter").map(row => ({chapterNum: row.chapter || null, subchapterNum: row.subchapter}));
      case "bamberg-level":
        return bambergRows().map(row => ({bambergId: row.id}));
      case "niese-level":
        return canonicalNieseStartEntries().map(entry => ({nieseNum: String(entry.number)}));
      case "section-level": {
        if (usesCardwellSubchapters) return cardwellLocations.map(({sectionNum}) => ({sectionNum}));
        const prefix = `latin-${currentIdBase()}-num`;
        const nodes = [...(canonicalFullData?.querySelectorAll("tei-p[id], tei-milestone[id]") || [])]
          .filter(node => node.id.startsWith(prefix) && (node.matches("tei-p")
            || node.getAttribute("unit") === activeWork.sectionMilestoneUnit));
        const chapters = new Map();
        if (!usesTraditionalStructure() && !sectionLevelUsesNiese()) {
          options(chapterSelectMenu).forEach(option => {
            canonicalParagraphIdsForChapter(option.value).forEach(id => chapters.set(id, option.value));
          });
        }
        const seen = new Set();
        return nodes.filter(node => !seen.has(node.id) && seen.add(node.id)).map(node => ({
          sectionNum: node.id.slice(prefix.length), chapterNum: chapters.get(node.id) ?? null
        }));
      }
      default: return [];
    }
  };

  const readingStops = () => readerStops;

  const readingStopIndex = stops => stops.findIndex(stop => Object.entries(stop)
    .every(([key, value]) => (key === "chapterNum" && state.viewingLevel === "section-level")
      || String(state[key] ?? "") === String(value ?? "")));

  const readingBooks = () => [...bookSelectMenu.options].filter(option => {
    if (!option.value || option.disabled) return false;
    if (isPollardView()) return option.value === state.bookNum;
    const scheme = {"chapter-level": "chapter", "subchapter-level": "subchapter", "bamberg-level": "bamberg"}[state.viewingLevel];
    if (!usesTraditionalStructure() || !scheme) return true;
    const rows = scheme === "bamberg" ? bambergRegistry : traditionalRegistry;
    return rows.some(row => (scheme === "bamberg" || row.scheme === scheme)
      && (option.value === activeWork.preface?.value ? row.context === "Proem"
        : row.context !== "Proem" && Number(row.book) === Number(option.value)));
  }).map(option => option.value);

  const readingUnitLabel = () => ({
    "book-level": "book", "chapter-level": "chapter", "subchapter-level": "subchapter",
    "bamberg-level": "Bamberg division", "niese-level": "Niese section",
    "pollard-level": "Pollard section",
    "section-level": sectionLevelUsesNiese() ? "Niese section" : hasAlignmentUnitLevel ? "alignment unit" : "sub-chapter"
  })[state.viewingLevel] || "passage";

  const citationReference = () => {
    const pollard = pollardSection();
    if (pollard) return pollardModule.citation(pollardIndex, pollard);
    const book = isPreface() ? "1" : String(Number(state.bookNum));
    const bookName = isPreface() ? t("ui_proem") : t("reader_book_number", {number: book});
    const niese = state.viewingLevel === "niese-level" ? state.nieseNum
      : sectionLevelUsesNiese() && state.viewingLevel === "section-level" ? state.sectionNum : null;
    if (niese) return book + "." + niese;
    if (activeWork.slug === "deh" && state.viewingLevel === "section-level") {
      return sectionDisplayLabel().replace(/^\[(.*)\]$/, "$1");
    }
    if (activeWork.slug === "deh" && state.chapterNum === "0") return t("reader_prologue");
    return [bookName, chapterLabel.textContent, sectionLabel.textContent].filter(Boolean).join(", ");
  };

  const citationCredits = {
    bamberg78: [t("citation_bamberg"), t("citation_bamberg_credit")],
    cardwell: [t("parallel_cardwell"), t("citation_cardwell_credit")],
    boysen: [t("citation_boysen"), t("citation_boysen_credit")],
    ussani: [t("parallel_ussani"), t("citation_ussani_credit")],
    froben: [t("parallel_froben"), t("citation_froben_credit")],
    whiston: [t("citation_whiston"), t("citation_whiston_credit")],
    lodge1602: [t("citation_lodge"), t("citation_lodge_credit")],
    pollard: [t("parallel_pollard"), t("citation_pollard_credit")],
    millet1556: [t("citation_millet"), t("citation_millet_credit")],
    lauro1544: [t("citation_lauro"), t("citation_lauro_credit")],
    niese: [t("parallel_niese"), t("citation_niese_credit")]
  };
  const citationCredit = source => source === "millet1556" && frenchPane?.dataset.milletEdition === "modernised"
    ? [t("citation_millet_modern"), t("citation_millet_modern_credit")]
    : citationCredits[source];

  // These editions can display a printed division or folio independently of
  // the main reader's location. Use the active controls in that case.
  const nativeCitationReference = source => {
    if (source === "froben" && activeWork.slug === "bellum") {
      return document.getElementById("froben")?.dataset.citationReference || null;
    }
    const prefix = {froben: "froben", millet1556: "millet", lauro1544: "lauro"}[source];
    if (!prefix) return null;
    const book = isPreface() ? t("ui_proem") : t("reader_book_number", {number: Number(state.bookNum)});
    const option = suffix => document.getElementById(prefix + "-" + suffix)?.selectedOptions[0]?.textContent;
    const mode = document.getElementById(prefix + "-view")?.value;
    switch (mode) {
      case "page":
      case "chapter":
      case "division":
        return [book, option(mode)].filter(Boolean).join(", ");
      case "preliminary": return t("citation_prelim");
      case "book":
      case "source": return book;
      case "running": {
        const aligned = document.getElementById(prefix + "-ussani");
        if (aligned?.value) return option("ussani");
        const unit = new URLSearchParams(window.location.search).get("froben-unit");
        if (prefix === "froben" && unit) return [book, t("froben_bamberg_unit", {number: unit.split("-num").at(-1)})].join(", ");
        return null;
      }
      default: return null;
    }
  };

  const initReaderCitation = () => {
    if (!citeViewButton) return;
    const dialog = document.getElementById("reader-citation");
    const select = document.getElementById("reader-citation-source");
    const text = document.getElementById("reader-citation-text");
    const status = document.getElementById("reader-citation-status");
    const update = () => {
      const source = select.value;
      const title = document.createElement("cite");
      title.textContent = activeWork.slug === "deh" ? "De excidio Hierosolymitano" : activeWork.title;
      const author = activeWork.slug === "deh" ? "" :
        (["bamberg78", "cardwell", "boysen", "froben"].includes(source)
          ? t("citation_author_latin") : t("citation_author"));
      const usesPollard = pollardSection() &&
        (!["millet1556", "lauro1544"].includes(source) || document.querySelector(`.pollard-translation[data-source="${source}"]`));
      const reference = usesPollard ? citationReference() : nativeCitationReference(source) || citationReference();
      const url = new URL(window.location.href);
      if (!url.searchParams.has("book")) url.searchParams.set("book", isPreface() ? "preface" : String(Number(state.bookNum)));
      const link = document.createElement("a");
      link.textContent = link.href = url.href;
      text.replaceChildren(author, title, ", " + reference + ", " + citationCredit(source)[1] + ", ", link);
      status.textContent = "";
    };
    citeViewButton.addEventListener("click", () => {
      const visible = pane => pane && !pane.hidden && !pane.classList.contains("hidden");
      const sources = [
        viewData.Latin && state.sources.Latin,
        visible(document.getElementById("froben")) && document.getElementById("froben-view") && "froben",
        visible(englishPane) && viewData.English && state.sources.English,
        visible(greekPane) && viewData.Greek && !viewData.Greek.matches('tei-p[type="latin-fallback"]') && "niese",
        visible(frenchPane) && document.getElementById("millet-view") && state.sources.French,
        visible(italianPane) && document.getElementById("lauro-view") && state.sources.Italian
      ].filter(source => citationCredit(source));
      select.replaceChildren(...sources.map(source => new Option(citationCredit(source)[0], source)));
      if (!select.value) return;
      update();
      dialog.showModal();
    });
    select.addEventListener("change", update);
    document.getElementById("reader-citation-copy").addEventListener("click", async () => {
      try {
        if (typeof ClipboardItem !== "function" || !navigator.clipboard?.write) throw new Error();
        await navigator.clipboard.write([new ClipboardItem({
          "text/plain": new Blob([text.textContent], {type: "text/plain"}),
          "text/html": new Blob([text.innerHTML], {type: "text/html"})
        })]);
      } catch {
        try {
          await navigator.clipboard.writeText(text.textContent);
        } catch {
          const range = document.createRange();
          range.selectNodeContents(text);
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(range);
          status.textContent = t("reader_citation_selected");
          return;
        }
      }
      status.textContent = t("reader_citation_copied");
    });
  };

  // The annotation drawer changes the usable viewport. Size the sticky rails
  // from their actual position so even an expanded drawer cannot cover them.
  let readerStepFitPending = false;
  const scheduleReaderStepFit = () => {
    if (readerStepFitPending || !readerFrame) return;
    readerStepFitPending = true;
    requestAnimationFrame(() => {
      readerStepFitPending = false;
      const bottom = annotationsPanel && !annotationsPanel.hidden
        ? Math.min(window.innerHeight, annotationsPanel.getBoundingClientRect().top) : window.innerHeight;
      [readerPrevious, readerNext].forEach(button => {
        if (!button) return;
        const space = bottom - button.getBoundingClientRect().top - 12;
        button.style.setProperty("--reader-step-space", `${Math.max(44, space)}px`);
        button.style.visibility = space < 44 ? "hidden" : "";
      });
    });
  };

  const updateReaderSteps = () => {
    if (citeViewButton) citeViewButton.disabled = readerLoading || !readerHasCitation;
    if (pollardSelectMenu) pollardSelectMenu.disabled = readerLoading;
    if (!readerFrame || !readerPrevious || !readerNext) return;
    scheduleReaderStepFit();
    readerFrame.setAttribute("aria-busy", String(readerLoading));
    const hidden = state.viewingLevel === "contents-level" || Boolean(invalidNieseRequest);
    readerFrame.classList.toggle("reader-no-steps", hidden);
    if (readerLoading || hidden) {
      readerPrevious.disabled = readerNext.disabled = true;
      return;
    }
    const stops = readingStops(), index = readingStopIndex(stops);
    const books = readingBooks(), bookIndex = books.indexOf(state.bookNum);
    [[readerPrevious, -1, "Previous"], [readerNext, 1, "Next"]].forEach(([button, direction, label]) => {
      const withinBook = index < 0 ? stops.length > 0 : Boolean(stops[index + direction]);
      const acrossBook = bookIndex >= 0 && Boolean(books[bookIndex + direction]);
      button.disabled = !withinBook && !acrossBook;
      const name = lang === "fr" ? t(direction < 0 ? "reader_previous" : "reader_next") : `${label} ${readingUnitLabel()}`;
      button.setAttribute("aria-label", name);
      button.title = button.disabled ? (lang === "fr" ? t(direction < 0 ? "reader_cannot_go_back" : "reader_cannot_go_forward") : `No ${label.toLowerCase()} ${readingUnitLabel()}`) : name;
    });
  };

  const applyReadingStop = stop => {
    state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null;
    state.nieseNum = null; state.bambergId = null;
    Object.assign(state, stop);
  };

  const advanceReading = async direction => {
    const button = direction < 0 ? readerPrevious : readerNext;
    if (!button || button.disabled || readerLoading) return;
    const previousState = {...state, sources: {...state.sources}};
    const level = state.viewingLevel;
    const stops = readingStops(), index = readingStopIndex(stops);
    const next = index < 0 ? (direction > 0 ? stops[0] : stops.at(-1)) : stops[index + direction];
    const books = readingBooks(), nextBook = books[books.indexOf(state.bookNum) + direction];
    if (!next && !nextBook) return;
    if (readerStepStatus) readerStepStatus.textContent = "";
    try {
      await setState(async () => {
        if (next) applyReadingStop(next);
        else {
          applyReadingStop({bookNum: nextBook});
          // Load the next book's own registry and canonical text before choosing
          // its first/last unit. No intermediate location is put in history.
          if (level !== "book-level") {
            await fetchData();
            const nextStops = readingStops();
            const target = direction > 0 ? nextStops[0] : nextStops.at(-1);
            if (!target) throw new Error("This book has no readable units at the selected level.");
            applyReadingStop(target);
          }
        }
      });
      // A new passage begins at its heading, including when the preceding book
      // was long. Retain keyboard focus on the same outer control.
      readerFrame.scrollIntoView({block: "start", behavior: "instant"});
      if (!button.disabled) button.focus({preventScroll: true});
      if (readerStepStatus) readerStepStatus.textContent = [bookLabel.innerText, chapterLabel.innerText, sectionLabel.innerText].filter(Boolean).join(", ");
    } catch (error) {
      Object.assign(state, previousState);
      try { await reload(); } catch (restoreError) { console.error(restoreError); }
      if (readerStepStatus) readerStepStatus.textContent = t("reader_passage_load_error");
      console.error(error);
    }
  };

  const reload = async () => {
    readerHasCitation = false;
    readerLoading = true;
    updateReaderSteps();
    try {
      await fetchData();

      if (resolvePendingUrlUnit()) {
        await fetchData();
      }

      if (normalizeNavigationState()) {
        await fetchData();
      }

      renderUI(await loadPollardStarts());
      readerHasCitation = !invalidNieseRequest && Boolean(viewData.Latin || viewData.English || viewData.Greek);
      if (invalidNieseRequest || state.viewingLevel === "contents-level") {
        annotatedParagraphs = [];
        annotationsList.replaceChildren();
        if (annotationsPanel) annotationsPanel.hidden = true;
        const highlightWrapper = highlightCheckbox?.closest(".form-check");
        if (highlightWrapper) highlightWrapper.hidden = true;
      }
      else await parseAnnotations();
      scrollToUssaniPage();
    } finally {
      readerLoading = false;
      updateReaderSteps();
    }
  };

  const setState = async (callback) => {
    unsupportedNieseBook = null; // An explicit reader control selects its real book.
    readerLoading = true;
    updateReaderSteps();
    try {
      if (activeWork.slug === "deh") state.ussaniPage = null;
      await callback();
      await reload();
      syncUrlFromState("push");
    } finally {
      readerLoading = false;
      updateReaderSteps();
    }
  };

  const setCardwellViewingLevel = nextLevel => {
    let sectionNum = state.sectionNum;
    if (state.viewingLevel === "niese-level" && state.nieseNum) {
      const start = nieseEntry(state.nieseNum);
      const prefix = `latin-${currentIdBase()}-num`;
      sectionNum = start?.node.closest(`tei-p[id^="${prefix}"]`)?.id.slice(prefix.length) || null;
    }
    const location = cardwellLocations.find(entry => entry.sectionNum === sectionNum)
      || cardwellLocations.find(entry => entry.chapterNum === state.chapterNum)
      || cardwellLocations[0];
    const niese = nextLevel === "niese-level" ? latinNieseStartEntries(latinPane)[0]?.number : null;
    Object.assign(state, {
      viewingLevel: nextLevel,
      chapterNum: ["chapter-level", "subchapter-level"].includes(nextLevel) ? location?.chapterNum ?? null : null,
      subchapterNum: nextLevel === "subchapter-level" ? location?.subchapterNum ?? null : null,
      sectionNum: nextLevel === "section-level" ? location?.sectionNum ?? null : null,
      nieseNum: niese ? String(niese) : null
    });
  };

  // Add event listeners.
  const addEventListeners = () => {
    initReaderCitation();
    pollardSelectMenu?.addEventListener("change", () => setState(() => {
      const value = pollardSelectMenu.value;
      const prologue = value.startsWith("prologue-");
      state.pollardNum = Number(prologue ? value.slice("prologue-".length) : value);
      state.chapterNum = prologue ? "0" : null;
      state.sectionNum = null;
    }));
    window.addEventListener("scroll", scheduleReaderStepFit, {passive: true});
    window.addEventListener("resize", scheduleReaderStepFit);
    readerPrevious?.addEventListener("click", () => advanceReading(-1));
    readerNext?.addEventListener("click", () => advanceReading(1));
    bookSelectMenu.addEventListener("change", (event) => {
      bookLabel.innerText = (activeWork.preface && event.target.value === activeWork.preface.value)
        ? activeWork.preface.label
        : `Book ${parseInt(event.target.value)}`;

      setState(() => {
        const keepContents = state.viewingLevel === "contents-level";
        if (isPollardView()) {
          state.bookNum = event.target.value;
          state.chapterNum = state.sectionNum = null;
          state.pollardNum = 1;
          return;
        }
        state.pollardNum = null;
        state.bookNum = event.target.value;
        if (keepContents) { clearContentsLocation(); return; }
        if (usesTraditionalStructure()) {
          if (state.viewingLevel === "bamberg-level") selectAvailableBambergDivision();
          else { state.bambergId = null; state.viewingLevel = "book-level"; }
        }
        state.chapterNum = null;
        state.subchapterNum = null;
        state.sectionNum = null;
        state.nieseNum = null;
      });
    });

    chapterSelectMenu.addEventListener("change", (event) => {
      if (event.target.value === "contents") {
        setState(() => { clearContentsLocation(); state.viewingLevel = "contents-level"; }); return;
      }
      chapterLabel.innerText = chapterDisplayLabel(event.target.value);

      setState(() => {
        if (state.viewingLevel === "contents-level") state.viewingLevel = "chapter-level";
        state.chapterNum = event.target.value;
        if (usesTraditionalStructure()) {
          state.bambergId = null;
          state.subchapterNum = null;
          state.viewingLevel = state.chapterNum ? (state.viewingLevel === "subchapter-level" ? "subchapter-level" : "chapter-level") : "book-level";
          if (state.viewingLevel === "subchapter-level") selectAvailableTraditionalSubchapter();
        } else if (usesCardwellSubchapters) {
          state.subchapterNum = null;
          if (!state.chapterNum) state.viewingLevel = "book-level";
        }
        state.sectionNum = null;
        state.nieseNum = null;
      });
    });

    sectionSelectMenu.addEventListener("change", (event) => {
      sectionLabel.innerText = sectionDisplayLabel(event.target.value);
      setState(() => {
        state.sectionNum = event.target.value;
        if (hasAlignmentUnitLevel) { state.bambergId = null; state.viewingLevel = "section-level"; state.chapterNum = null; state.subchapterNum = null; }
        state.nieseNum = null;
      });
    });

    subchapterSelectMenu?.addEventListener("change", event => {
      if (!usesTraditionalStructure() && !usesCardwellSubchapters) return;
      setState(() => {
        state.bambergId = null;
        state.subchapterNum = event.target.value || null;
        state.viewingLevel = state.subchapterNum ? "subchapter-level" : (isPreface() ? "book-level" : "chapter-level");
        state.sectionNum = null; state.nieseNum = null;
      });
    });
    if (nieseSelectMenu) {
      nieseSelectMenu.addEventListener("change", (event) => {
        setState(() => {
          state.nieseNum = event.target.value || null;
          if (usesTraditionalStructure()) { state.bambergId = null; state.subchapterNum = null; state.viewingLevel = "niese-level"; }
          if (usesCardwellSubchapters && !state.nieseNum) state.viewingLevel = "book-level";
          state.chapterNum = null;
          state.sectionNum = null;
        });
      });
    }

    const selectBamberg = identity => setState(() => {
      state.bambergId = identity; state.viewingLevel = "bamberg-level";
      state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null; state.nieseNum = null;
    });
    bambergSelectMenu?.addEventListener("change", event => selectBamberg(event.target.value));
    const advanceBamberg = direction => {
      const rows = bambergRows(), index = rows.findIndex(row => row.id === state.bambergId);
      const next = rows[index + direction];
      if (index >= 0 && next) selectBamberg(next.id);
    };
    bambergPrevious?.addEventListener("click", () => advanceBamberg(-1));
    bambergNext?.addEventListener("click", () => advanceBamberg(1));
    const advanceNiese = direction => {
      if (sectionLevelUsesNiese()) {
        const entries = [...sectionSelectMenu.options].filter(option => option.value);
        const index = entries.findIndex(option => option.value === String(state.sectionNum));
        if (index >= 0 && entries[index + direction]) setState(() => {
          state.sectionNum = entries[index + direction].value; state.viewingLevel = "section-level";
        });
        return;
      }
      const entries = canonicalNieseStartEntries(), index = entries.findIndex(entry => entry.number === Number(state.nieseNum));
      const next = entries[index + direction];
      if (index >= 0 && next) setState(() => {
        state.nieseNum = String(next.number); state.viewingLevel = "niese-level";
        state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null; state.bambergId = null;
      });
    };
    niesePrevious?.addEventListener("click", () => advanceNiese(-1));
    nieseNext?.addEventListener("click", () => advanceNiese(1));
    viewingLevelSelectMenu.addEventListener("change", (event) => {
      if (!event.target.matches("input[type=radio]")) return;
      setState(async () => {
        const nextLevel = event.target.value;
        if (nextLevel === "pollard-level" && hasPollard()) {
          const status = document.getElementById("pollard-status");
          try {
            pollardIndex = await loadPollardIndex(Number(state.bookNum));
            const section = pollardSections().find(s => s.parts.some(q => {
              const unit = pollardIndex.units[q.i];
              return state.sectionNum ? unit.ordinal === Number(state.sectionNum)
                : state.chapterNum ? unit.c === Number(state.chapterNum) : false;
            }));
            state.pollardNum = section?.n ?? 1;
            state.viewingLevel = "pollard-level";
          } catch (error) {
            status.textContent = error.message;
          }
          return;
        }
        state.pollardNum = null;
        if (activeWork.slug === "deh" && nextLevel === "ussani-page-level") {
          const page = ussaniOpeningPage || ussaniBookPages[0];
          clearContentsLocation();
          state.viewingLevel = "book-level";
          state.ussaniPage = String(page);
          if (ussaniPagesCheckbox) ussaniPagesCheckbox.checked = true;
          return;
        }
        if (usesCardwellSubchapters) {
          setCardwellViewingLevel(nextLevel);
          return;
        }
        const lodgeContext = usesLodgeNative()
          ? Number(state.nieseNum || viewData.English?.dataset.nieseStart) || null : null;
        if (usesTraditionalStructure()) {
          // Retain this source's citation when changing structural modes. Covers
          // are explicitly containing contexts, not native chapter equivalence.
          if (lodgeContext && nextLevel !== "book-level") {
            const scheme = {"chapter-level":"chapter", "subchapter-level":"subchapter", "bamberg-level":"bamberg"}[nextLevel];
            const cover = lodgeMetadata.project_navigation_covers.find(row => row.scheme === scheme
              && row.start_niese <= lodgeContext && lodgeContext < row.end_niese_exclusive);
            const record = boundaryRegistry.find(row => row.id === cover?.project_boundary_id);
            state.viewingLevel = nextLevel;
            state.chapterNum = record?.chapter || null; state.subchapterNum = record?.subchapter || null;
            state.bambergId = nextLevel === "bamberg-level" ? record?.id || null : null;
            state.sectionNum = null; state.nieseNum = null;
            if (nextLevel === "niese-level") state.nieseNum = String(lodgeContext);
            else if (nextLevel === "section-level") {
              const entry = canonicalNieseStartEntries().find(row => row.number === lodgeContext);
              const paragraph = entry?.node?.closest("tei-p");
              const prefix = `latin-${currentIdBase()}-num`;
              state.sectionNum = paragraph?.id?.startsWith(prefix) ? paragraph.id.slice(prefix.length) : null;
            }
            if (nextLevel === "niese-level" || (nextLevel === "section-level" && state.sectionNum) || record) return;
          }
          state.viewingLevel = nextLevel;
          if (nextLevel === "bamberg-level") {
            state.chapterNum = null; state.subchapterNum = null; state.sectionNum = null; state.nieseNum = null;
            if (!bambergSelection()) selectAvailableBambergDivision();
            return;
          }
          state.bambergId = null;
          if (["chapter-level", "subchapter-level"].includes(nextLevel)) {
            state.sectionNum = null; state.nieseNum = null;
            if (!isPreface() && !state.chapterNum) state.chapterNum = traditionalRows("chapter")[0]?.chapter || null;
            state.subchapterNum = null;
            if (nextLevel === "subchapter-level") selectAvailableTraditionalSubchapter();
            if (isPreface() && nextLevel === "chapter-level") state.viewingLevel = "book-level";
          } else {
            state.chapterNum = null; state.subchapterNum = null;
            if (nextLevel !== "section-level") state.sectionNum = null;
            else if (!state.sectionNum) state.sectionNum = [...sectionSelectMenu.options].find(option => option.value)?.value || null;
            if (nextLevel !== "niese-level") state.nieseNum = null;
            else if (!state.nieseNum) state.nieseNum = String(canonicalNieseStartEntries()[0]?.number || "") || null;
          }
          return;
        }
        state.viewingLevel = nextLevel;

        if (nextLevel === "niese-level") {
          state.chapterNum = null;
          state.sectionNum = null;
        } else {
          state.nieseNum = null;
        }
      });
    });

    Object.entries(languagePaneCheckboxes).forEach(([language, checkbox]) => {
      const pane = languagePanes[language];

      if (
        !activeWork.languages[language]
        || !checkbox
        || !pane
        || checkbox.disabled
      ) return;

      checkbox.addEventListener("change", () => {
        pane.classList.toggle("hidden", !checkbox.checked);
      });
    });

    Object.entries(sourceSelectMenus).forEach(([language, menu]) => {
      if (!activeWork.languages[language] || !menu) return;

      menu.addEventListener("change", (event) => {
        const sourceKey = event.target.value;

        if (!sourceAvailableForBook(language, sourceKey)) return;

        setState(() => {
          state.sources[language] = sourceKey;
        });
      });
    });

    lodgeNotesCheckbox?.addEventListener("change", () => {
      if (!["bellum", "antiquities", "contra-apionem"].includes(activeWork.slug) || state.sources.English !== "lodge1602") return;
      state.lodgeNotesVisible = lodgeNotesCheckbox.checked;
      updateLodgeNotesUI();
      syncUrlFromState("push");
    });

    ussaniPageSelectMenu?.addEventListener("change", () => selectUssaniPage(ussaniPageSelectMenu.value));

    ussaniPagesCheckbox?.addEventListener("change", () => {
      try { localStorage.setItem("deh-ussani-page-numbers", ussaniPagesCheckbox.checked ? "1" : "0"); }
      catch (_) { /* Storage is optional. */ }
      updateUssaniPages();
    });

    highlightCheckbox.addEventListener("change", () => {
      annotatedParagraphs.forEach(paragraphId => {
        displayedLatinTargets(paragraphId).forEach(target => target.classList.toggle("highlight", highlightCheckbox.checked));
      });
    });
  };

  bookTitle.innerText = activeWork.slug === "antiquities" ? t("parallel_aj") : activeWork.title;

  const initialLocationRequested = applyNavigationFromUrl();

  updateLanguageUI();
  setBookSelectOptions();
  addEventListeners();

  if (activeWork.slug === "deh") document.addEventListener("deh-select-canonical", event => {
    const c = event.detail;
    if (!c || !Number.isInteger(c.book) || c.book < 1 || c.book > 5
      || !Number.isInteger(c.ordinal) || c.ordinal < 1 || !/^\d+$/.test(String(c.chapter))) return;
    setState(() => {
      state.bookNum = String(c.book).padStart(2, "0");
      state.chapterNum = String(c.chapter); state.sectionNum = String(c.ordinal);
      state.nieseNum = null; state.pollardNum = null; state.viewingLevel = "section-level";
    });
  });

  window.addEventListener("popstate", async () => {
    const locationRequested = applyNavigationFromUrl();
    setBookSelectOptions();
    await reload();

    if (locationRequested) {
      syncUrlFromState("replace");
    }
  });

  reload().then(() => {
    if (initialLocationRequested) {
      syncUrlFromState("replace");
    }
  });
});

// var timer;
//
// $(window).scroll(function() {
//   if(timer) {
//     window.clearTimeout(timer);
//   }
//
//   timer = window.setTimeout(function() {
//     // actual callback
//     console.log( "Firing!" );
//   }, 100);
// });
