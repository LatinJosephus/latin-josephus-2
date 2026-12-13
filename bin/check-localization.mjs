import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { planBrowserRelease } from "./search/browser-release.mjs";

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const messages = Object.fromEntries(["en", "fr"].map(lang => [
  lang, JSON.parse(read("_data/i18n/" + lang + ".json"))
]));
const keys = Object.keys(messages.en).sort();
assert.deepEqual(keys, Object.keys(messages.fr).sort(), "Message keys differ between languages");
for (const key of keys) {
  assert(messages.fr[key].trim(), "Empty French message: " + key);
  const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  assert.deepEqual(placeholders(messages.en[key]), placeholders(messages.fr[key]), "Placeholders differ: " + key);
}

function files(directory) {
  return fs.readdirSync(path.join(root, directory), {withFileTypes: true}).flatMap(entry => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}

const pageMetadata = file => {
  const frontMatter = read(file).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || "";
  const field = key => frontMatter.match(new RegExp("^" + key + ": *([^\\r\\n]+)", "m"))?.[1].trim();
  return { file, route: field("permalink"), language: field("lang"), translationOf: field("translation_of") };
};

const pages = files("_pages").map(pageMetadata).filter(page => page.route);
const captions = JSON.parse(read("_data/deh-facsimile-notes-fr.json"));
const catalogue = JSON.parse(read("assets/data/deh-facsimiles.v2.json"));
function checkCaption(caption, file) {
  if (!caption) return;
  const french = typeof caption === "string" ? captions[caption] : caption.fr;
  assert(typeof french === "string" && french.trim(), file + " is missing a French caption for " + (caption.en ?? caption));
}
for (const witness of catalogue.witnesses) {
  checkCaption(witness.note, witness.id);
  checkCaption(witness.extent.trailing, witness.id);
  checkCaption(witness.digitisation.openingLabel, witness.id);
  for (const entry of Object.values(witness.sectionMaps)) {
    const file = "assets/data/" + entry.split("?")[0];
    const {sections} = JSON.parse(read(file));
    for (const record of Object.values(sections).filter(Boolean)) {
      checkCaption(record.note, file);
      const parts = record.parts || record.context || [];
      for (const part of Array.isArray(parts) ? parts : [parts]) {
        checkCaption(part.note, file);
        checkCaption(part.label, file);
      }
    }
  }
}

const readerNotes = JSON.parse(read("_data/reader-notes-fr.json"));
function requireReaderNote(collection, value, source) {
  if (value) assert(readerNotes[collection][value]?.trim(), source + ": missing French " + collection + " message " + value);
}
for (const work of ["antiquities", "bellum"]) {
  const source = "assets/data/" + work + "-facsimiles.v2.json";
  const {witnesses} = JSON.parse(read(source));
  for (const witness of witnesses) {
    for (const entry of Object.values(witness.passageLinks || {}).flat()) {
      requireReaderNote("facsimiles", entry.note, source);
    }
    const filenames = Object.values(witness.lineMaps || {});
    if (witness.lineMap) filenames.push(witness.lineMap);
    for (const filename of new Set(filenames)) {
      const file = "assets/data/" + filename.split("?")[0];
      const map = JSON.parse(read(file));
      for (const entry of Object.values(map.sections).filter(Boolean)) {
        const parts = Array.isArray(entry) ? entry : entry.parts || [entry];
        for (const part of parts) {
          requireReaderNote("facsimiles", part?.note, file);
          for (const region of part?.otherRegions || []) requireReaderNote("facsimiles", region.note, file);
        }
      }
      for (const omission of Object.values(map.omissions || {}).filter(Boolean)) {
        requireReaderNote("facsimiles", omission.label, file);
        requireReaderNote("facsimiles", omission.note, file);
      }
    }
  }
}
const weissIndex = JSON.parse(read("assets/data/weiss22/index.json"));
for (const {folio, note_count} of weissIndex.folios) {
  if (!note_count) continue;
  const source = "assets/data/weiss22/folios/" + folio + ".json";
  const {notes} = JSON.parse(read(source));
  for (const note of notes) {
    requireReaderNote("weissKinds", note.kind, source);
    requireReaderNote("weissNotes", note.note, source);
    for (const reading of note.readings || []) requireReaderNote("weissKinds", reading.kind, source);
  }
}
for (const file of files("assets/data/weiss22/niese").filter(file => /[\\/](?:preface|book-\d+)\.json$/.test(file))) {
  const {sections} = JSON.parse(read(file));
  for (const section of sections) requireReaderNote("weissNotes", section.note, file);
}
for (const file of files("assets/xml/antiquities/niese")) {
  if (!/[\\/](?:preface|book-\d+)\.json$/.test(file)) continue;
  for (const section of JSON.parse(read(file)).sections) {
    for (const language of ["Latin", "Greek", "English"]) {
      const passage = section[language];
      requireReaderNote("niese", passage?.note, file);
      requireReaderNote("niese", passage?.fragmentNotice, file);
    }
  }
}

const searchMessages = JSON.parse(read("_data/search-ui-fr.json"));
assert.equal(new Map(searchMessages).size, searchMessages.length, "Duplicate search translations");
for (const [english, french] of searchMessages) {
  const names = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  assert(french.trim(), "Missing French search message: " + english);
  assert.deepEqual(names(english), names(french), "Different search placeholders: " + english);
}
const searchRelease = planBrowserRelease(root, {catalogBytes: fs.readFileSync(path.join(root, "assets/search/catalog.json"))});
for (const name of [searchRelease.descriptor.entry, "browser-release.json"]) {
  assert.deepEqual(fs.readFileSync(path.join(root, "assets/search", name)), searchRelease.contents.get(name),
    "The search interface browser release is stale: " + name);
}
assert.equal(read("assets/search/app.mjs"), read("bin/search/app.mjs"), "Search runtime differs from its source");

const editorialReview = JSON.parse(read("_docs/bilingual-editorial-review.json"));
for (const [file, reviewedBlob] of Object.entries(editorialReview)) {
  const current = spawnSync("git", ["hash-object", "--path=" + file, "--", file], {encoding: "utf8", cwd: root});
  assert.equal(current.status, 0, current.stderr);
  if (current.stdout.trim() !== reviewedBlob) {
    console.warn(file + ": English editorial copy changed. Review the corresponding French page.");
  }
}

const french = pages.filter(page => page.language === "fr");
const englishRoutes = new Set(pages.filter(page => !page.language || page.language === "en").map(page => page.route));
const translations = new Set();
for (const page of french) {
  assert(englishRoutes.has(page.translationOf), "Missing English page for " + page.file);
  assert.equal(page.route, "/fr" + page.translationOf, "Unexpected French slug: " + page.file);
  assert(!translations.has(page.translationOf), "Duplicate translation: " + page.translationOf);
  translations.add(page.translationOf);
}
for (const route of ["/", "/deh/", "/antiquities/", "/bellum-judaicum/", "/contra-apionem/", "/antiquities/weiss-22/", "/search/", "/manuscripts/", "/library-catalogues/"]) {
  assert(translations.has(route), "Missing bilingual reader route: " + route);
}

if (process.argv.includes("--complete")) {
  assert.deepEqual([...translations].sort(), [...englishRoutes].sort(), "The French route inventory is incomplete");
}

for (const dir of ["_layouts", "_includes", "assets/js"]) {
  for (const file of files(dir).filter(file => /\.(html|js)$/.test(file) && !file.includes("distillpub"))) {
    const source = read(file);
    for (const match of source.matchAll(/\{\{\s*lj\.(\w+)|\bt\(["']([a-z][a-z0-9_]{2,})["']\s*(?=[,)])/g)) {
      const key = match[1] || match[2];
      if (!match[1] && !source.includes("ljLocale")) continue;
      assert(Object.hasOwn(messages.en, key), file + ": missing key " + key);
    }
  }
}

const location = new URL("https://www.latinjosephus.org/deh/?book=2&pollard=17&facsimiles=1&unknown=a%2Bb#anchor");
const switchLink = {
  href: "https://www.latinjosephus.org/fr/deh/",
  addEventListener(name, listener) { this[name] = listener; }
};
const window = { location, ljMessages: messages, ljFrenchRoutes: [...translations], addEventListener() {} };
const document = {
  documentElement: { lang: "en", dataset: {siteBase: ""} },
  querySelector() { return switchLink; },
  addEventListener(name, listener) { assert.equal(name,"DOMContentLoaded"); listener(); }
};
const state = new Map();
const sessionStorage = {
  getItem: key => state.get(key) || null,
  setItem: (key, value) => state.set(key, value),
  removeItem: key => state.delete(key)
};
let englishVisible = {disabled:false, checked:false};
document.getElementById = id => id === "english-pane-select" ? englishVisible : null;
const context = vm.createContext({ window, document, console, URL, sessionStorage });
vm.runInContext(read("assets/js/siteLocale.js"), context);
assert.equal(switchLink.href, "https://www.latinjosephus.org/fr/deh/" + location.search + location.hash);
const before = "?book=3&chapter=15&unit=4&parallel=deh-3-15-4&bj-source=froben";
location.search = before;
switchLink.click();
assert.equal(switchLink.href, "https://www.latinjosephus.org/fr/deh/" + before + "#anchor");
assert.equal(window.ljLocale.url(switchLink.href, "en").pathname, "/deh/");
assert.equal(window.ljLocale.url("https://example.org/deh/", "fr").href, "https://example.org/deh/");
assert.equal(window.ljLocale.url("/assets/xml/deh/Latin/book-03.xml", "fr").pathname, "/assets/xml/deh/Latin/book-03.xml");
assert.equal(window.ljLocale.t("reader_book_number",{number:"III"}), "Book III");
const frenchUrl = new URL(switchLink.href);
englishVisible = {disabled:false, checked:true};
window.location = frenchUrl;
document.documentElement.lang = "fr";
switchLink.href = frenchUrl.origin + "/deh/";
vm.runInContext(read("assets/js/siteLocale.js"), context);
assert.equal(englishVisible.checked, false);
assert.equal(window.ljLocale.t("reader_book_number",{number:"III"}), "Livre III");
assert.equal(state.size, 0);

if (process.env.LJ_BASELINE) {
  const changed = spawnSync("git", ["diff","--name-status","--no-renames",process.env.LJ_BASELINE,"HEAD","--",
    "texts","assets/xml","assets/data","_data/manuscript_ids.json","assets/search/data", ":(exclude)texts/latin-bellum-judaicum/comparison/index.html"], { encoding:"utf8" });
  assert.equal(changed.status,0,changed.stderr);
  const reviewedData = {
    "assets/data/bellum-thackeray.json": "e85be9509e07c92e6fbbeef0eb973fd16c152142",
    "assets/data/deh-facsimiles": "c98666b3be43610cf89185837f6037a7ecd93756",
    "assets/data/deh-facsimiles.v2.json": "13eac213efcd9daa7a2d05936e26a1a84711cc28",
    "assets/data/vita/reading.json": "5d35b1f2412691dd3cb709aa2ebda45645170c6a",
  };
  const changes = changed.stdout.trim().split(/\r?\n/).filter(Boolean);
  const unreviewedChanges = changes.filter(change => {
    const [, file] = change.split("\t");
    return !Object.keys(reviewedData).some(reviewed => file === reviewed || file.startsWith(reviewed + "/"));
  });
  assert.deepEqual(unreviewedChanges, [], "Changes to authoritative data require separate review");
  for (const [file, expected] of Object.entries(reviewedData)) {
    const revision = spawnSync("git", ["rev-parse", "--verify", "HEAD:" + file], {encoding:"utf8"});
    assert.equal(revision.status, 0, revision.stderr);
    assert.equal(revision.stdout.trim(), expected, file + " differs from the reviewed release");
  }
  const baselineComparison = spawnSync("git", ["show", process.env.LJ_BASELINE + ":texts/latin-bellum-judaicum/comparison/index.html"],
    {encoding: "utf8", maxBuffer: 5 * 1024 * 1024});
  const baselineManuscripts = spawnSync("git", ["show", process.env.LJ_BASELINE + ":_pages/manuscripts.html"],
    {encoding: "utf8", maxBuffer: 3 * 1024 * 1024});
  assert.equal(baselineManuscripts.status, 0, baselineManuscripts.stderr);
  const manuscriptRows = source => Array.from(source.matchAll(/<tr id="ljm-[A-Z][0-9]+"[^>]*>[\s\S]*?<\/tr>/g), record =>
    record[0].replaceAll("\r\n", "\n").replaceAll("{{ lj.ms_notes }}", "Notes and references"));
  const originalRows = manuscriptRows(baselineManuscripts.stdout);
  assert.equal(originalRows.length, 556);
  assert.deepEqual(manuscriptRows(read("_includes/manuscript-catalogue.html")), originalRows,
    "Bilingual catalogue changed the manuscript rows");
  assert.equal(baselineComparison.status, 0, baselineComparison.stderr);
  const collation = baselineComparison.stdout.match(/<script type="application\/json" id="collation-data">([\s\S]*?)<\/script>/)?.[1];
  assert.equal(read("_includes/bellum-comparison-data.json").trim(), collation?.trim(),
    "The comparison changed transcriptions, variant spans or source notes");
}

const siteIndex = process.argv.indexOf("--site");
if (siteIndex !== -1) {
  const built = process.argv[siteIndex + 1];
  const sitemap = fs.readFileSync(path.join(built,"sitemap.xml"), "utf8");
  for (const page of french) {
    for (const [language, route] of [["fr",page.route],["en",page.translationOf]]) {
      const html = fs.readFileSync(path.join(built, route, "index.html"), "utf8");
      assert.match(html, new RegExp('<html lang="' + language + '"'));
      assert(html.includes('rel="canonical" href="https://www.latinjosephus.org' + route + '"'), route + ": canonical");
      assert(html.includes('hreflang="fr" href="https://www.latinjosephus.org' + page.route + '"'), route + ": French alternate");
      assert(html.includes('hreflang="en" href="https://www.latinjosephus.org' + page.translationOf + '"'), route + ": English alternate");
      assert(html.includes("data-language-switch"), route + ": language selector");
      const origin = "https://www.latinjosephus.org";
      for (const [, href] of html.matchAll(/\shref="([^"]+)"/g)) {
        const url = new URL(href.replaceAll("&amp;", "&"), origin + route);
        if (url.origin !== origin || !url.pathname.startsWith("/fr/")) continue;
        assert(translations.has(url.pathname.slice(3)), route + ": missing localized link target " + url.pathname);
      }
      assert.equal((html.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g) || []).length,1,route + ": analytics count");
      assert(sitemap.includes("https://www.latinjosephus.org" + route + "</loc>"), route + ": sitemap entry");
    }
  }
}
console.log(keys.length + " bilingual messages and " + french.length + " French routes verified.");
