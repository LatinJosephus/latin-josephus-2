const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = path.resolve(process.argv[2] || "_site");
const mime = {".js":"text/javascript", ".mjs":"text/javascript", ".html":"text/html",
  ".css":"text/css", ".json":"application/json", ".xml":"application/xml", ".svg":"image/svg+xml"};

function serverForDirectory(directory) {
  return http.createServer((request, response) => {
    const route = new URL(request.url, "http://localhost").pathname;
    const file = path.resolve(directory, "." + decodeURIComponent(route), ...(route.endsWith("/") ? ["index.html"] : []));
    if (!file.startsWith(directory + path.sep) || !fs.existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {"content-type": mime[path.extname(file)] || "application/octet-stream"});
    const stream = fs.createReadStream(file);
    stream.on("error", () => response.end());
    stream.pipe(response);
  });
}


async function assertReaderLanguageSwitch(page, origin, route, query, beforeSwitch, afterSwitch) {
  const response = await page.goto(origin + route + query);
  assert(response.ok(), route);
  await beforeSwitch();
  const before = new URL(page.url());
  await page.locator('[data-language-switch="fr"]').click();
  await page.waitForURL(url => url.pathname === "/fr" + route);
  const after = new URL(page.url());
  assert.equal(after.search, before.search);
  assert.equal(after.hash, before.hash);
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
  await afterSwitch();
}

async function otherReaders(page, origin) {
  const latin = page.locator("#latin tei-p").first();
  const passage = node => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll(".text-annotations, .tei-omission-notice").forEach(element => element.remove());
    return copy.textContent.trim();
  };
  let source;
  await assertReaderLanguageSwitch(page, origin, "/bellum-judaicum/",
    "?book=3&niese=344&english=lodge1602&froben=1&froben-pages=1&facsimiles=1#reader-frame",
    async () => {
      await latin.waitFor();
      await page.locator("#froben[data-froben-ready]").waitFor();
      source = await latin.evaluate(passage);
    },
    async () => {
      await latin.waitFor();
      assert.equal(await latin.evaluate(passage), source);
      await page.locator("#froben[data-froben-ready]").waitFor();
      assert.equal(await page.locator("#froben-settings > summary").textContent(), "Réglages");
      const parallel = page.locator("#latin .josephus-parallel-link").first();
      await parallel.waitFor();
      assert.equal(new URL(await parallel.getAttribute("href"), origin).pathname, "/fr/deh/");
      assert.match(await parallel.textContent(), /^Comparer/);
    });

  await page.goto(origin + "/bellum-judaicum/?book=5&niese=204&commentary=1");
  const noteId = "thackeray-210-263-b";
  const phrase = page.locator('#latin .bellum-note-mark[data-bellum-note="' + noteId + '"]');
  await phrase.waitFor();
  assert.equal(await phrase.evaluate(node => getComputedStyle(node).display), "inline",
    "Thackeray note phrases must wrap as inline text");
  assert.equal(await phrase.getAttribute("role"), "button");
  const summary = page.locator('#commentary details[data-bellum-note="' + noteId + '"] > summary');
  for (const key of ["Space", "Enter"]) {
    await phrase.press(key);
    assert(await summary.evaluate(element => document.activeElement === element), "The note did not receive focus");
    assert.equal(new URL(page.url()).searchParams.get("note"), noteId);
  }

  await assertReaderLanguageSwitch(page, origin, "/antiquities/",
    "?book=13&niese=69&facsimiles=1#reader-frame",
    async () => {
      await latin.waitFor();
      source = await latin.evaluate(passage);
    },
    async () => {
      await latin.waitFor();
      assert.equal(await latin.evaluate(passage), source);
      const context = page.locator("#antiquities-facsimiles .facsimile-show-passage").first();
      await context.waitFor();
      assert.match(await context.textContent(), /^(Voir|Afficher)/);
      await context.click();
      const dialog = page.locator("dialog.facsimile-passage[open]");
      await dialog.waitFor();
      assert.equal(await dialog.getByRole("button", {name: "Fermer"}).count(), 1);
      await page.keyboard.press("Escape");
    });

  await page.goto(origin + "/fr/antiquities/?book=1&niese=27&weiss=1&froben=1");
  await page.locator("#weiss-reader .weiss-text").first().waitFor();
  await page.locator("#froben[data-froben-ready]").waitFor();
  const weiss = page.locator("#weiss-full-reader");
  assert.equal(new URL(await weiss.getAttribute("href"), origin).pathname, "/fr/antiquities/weiss-22/");
  assert.equal(await weiss.textContent(), "Lecteur intégral de Weiss 22");
  await assertReaderLanguageSwitch(page, origin, "/antiquities/weiss-22/",
    "?folio=3v&weiss-punctuation=reading#l022",
    async () => {
      const line = page.locator("#l022 .weiss-text");
      await line.waitFor();
      source = await line.textContent();
    },
    async () => {
      const line = page.locator("#l022 .weiss-text");
      await line.waitFor();
      assert.equal(await line.textContent(), source);
      assert.equal(await page.locator(".weiss-punctuation-status").textContent(), "Ponctuation de lecture.");
      assert.equal(await page.locator(".weiss-register label").textContent(), "Tables des chapitres");
      assert.equal(new URL(await page.locator(".weiss-back a").getAttribute("href"), origin).pathname, "/fr/antiquities/");
    });

  await assertReaderLanguageSwitch(page, origin, "/contra-apionem/",
    "?book=2&niese=51&english=lodge1602#reader-frame",
    async () => {
      await latin.waitFor();
      source = await latin.evaluate(passage);
    },
    async () => {
      await latin.waitFor();
      assert.equal(await latin.evaluate(passage), source);
      const lacuna = page.locator(".contra-apionem-lacuna-notice");
      await lacuna.waitFor();
      assert.match(await lacuna.textContent(), /^Lacune du texte grec/);
    });
}


async function searchChecks(page, origin) {
  const lines = page.locator("#results .concordance-line");
  const first = page.locator("#results .result-title a").first();
  const searchLink = "?q=%22sacerdos+ex+Hierosolymis%22&work=bellum-latin-cardwell" +
    "&book=bellum-latin-cardwell%3A1&fold=1&view=concordance#results";
  let source;
  let englishDestination;
  await assertReaderLanguageSwitch(page, origin, "/search/", searchLink,
    async () => {
      await lines.first().waitFor();
      source = await lines.allTextContents();
      englishDestination = new URL(await first.getAttribute("href"), origin);
    },
    async () => {
      await lines.first().waitFor();
      assert.deepEqual(await lines.allTextContents(), source);
      assert.equal(await page.locator("#search-title").textContent(), "Rechercher dans Latin Josephus");
      assert.match(await page.locator("#status").textContent(), /concordance/);
      const destination = new URL(await first.getAttribute("href"), origin);
      assert.equal(destination.pathname, "/fr" + englishDestination.pathname);
      assert.equal(destination.search, englishDestination.search);
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.locator("#download-results").click(),
      ]);
      const csv = fs.readFileSync(await download.path(), "utf8");
      assert.match(csv, /sacerdos ex Hierosolymis/i);
      assert(csv.includes("/fr/bellum-judaicum/"));
      await page.locator("#query").fill('"sacerdos');
      await page.locator("#search-button").click();
      await page.locator("#error:not([hidden])").waitFor();
      assert.match(await page.locator("#error").textContent(), /guillemet/);
    });
  await page.goto(origin + "/fr/search/?content=annotations&work=deh");
  await page.locator(".annotation-search-result .result-title a").first().waitFor({timeout: 45000});
  assert.equal(await page.locator('label[for="scope"]').textContent(), "Type d’annotation");
  assert.match(await page.locator(".annotation-search-result .result-title a").first().getAttribute("href"), /\/fr\/deh\/.*#/);
}


async function editorialChecks(page, origin) {
  await assertReaderLanguageSwitch(page, origin, "/about/", "#latin-josephus-3-1",
    async () => assert.equal(await page.locator("#latin-josephus-3-1").count(), 1),
    async () => {
      const heading = page.locator("#latin-josephus-3-1");
      await heading.waitFor();
      assert.match(await heading.textContent(), /Latin Josephus 3\.1/);
    });
  await page.goto(origin + "/fr/texts/#deh-downloads");
  await page.locator("#deh-downloads").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
  const release = await page.goto(origin + "/fr/releases/3.0/#cross-corpus-search");
  assert(release.ok());
  await page.locator("#cross-corpus-search").waitFor();
  const search = page.locator("#cross-corpus-search a").first();
  assert.equal(new URL(await search.getAttribute("href"), origin).pathname, "/fr/search/");
  assert.equal(await page.locator("#release-demo-video track[default]").getAttribute("srclang"), "fr");
  const millet = await page.goto(origin + "/fr/deh/millet-1556/");
  assert(millet.ok());
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
}


async function catalogueChecks(page, origin) {
  const bro = await page.goto(origin + "/fr/texts/latin-bellum-judaicum/comparison/?view=apparatus&spelling=0#v148-2");
  assert(bro.ok());
  const table = page.locator("#comparison.apparatus");
  await table.waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
  const reading = page.locator("#v148-2 .reading strong").first();
  const text = await reading.textContent();
  const before = new URL(page.url());
  await page.locator('[data-language-switch="en"]').click();
  await page.waitForURL(url => url.pathname === "/texts/latin-bellum-judaicum/comparison/");
  assert.equal(new URL(page.url()).search, before.search);
  assert.equal(new URL(page.url()).hash, before.hash);
  await table.waitFor();
  assert.equal(await reading.textContent(), text);
  await page.locator("#v148-2 button").click();
  assert.equal(await page.locator("#variant-dialog[open] #dialog-id").textContent(), "Variant 1.148.2");
  await page.keyboard.press("Escape");

  await assertReaderLanguageSwitch(page, origin, "/library-catalogues/", "#catalogue-st-gallen-1",
    async () => {
      await page.locator("#catalogue-st-gallen-1").waitFor();
      assert.equal(await page.locator(".catalogue-entries-table tbody tr").count(), 17);
      assert.equal(await page.locator(".catalogue-key-list > li").count(), 89);
    },
    async () => {
      assert.equal(await page.locator(".catalogue-entries-table tbody tr").count(), 17);
      assert.equal(await page.locator(".catalogue-key-list > li").count(), 89);
      assert.equal(await page.locator("#catalogue-st-gallen-1 strong").textContent(), "Saint-Gall 1");
      assert.match(await page.locator("#catalogue-st-gallen-1 > div").first().textContent(), /Catalogue général/);
    });

  const catalogue = await page.goto(origin + "/manuscripts/");
  assert(catalogue.ok());
  const filter = page.locator("#ms-filter-query");
  await filter.fill("LJ-BMQE");
  await page.locator('#ljm-manuscripts tbody tr:not([hidden])').first().waitFor();
  assert.equal(await page.locator('#ljm-manuscripts tbody tr:not([hidden])').count(), 1);
  await page.locator('[data-language-switch="fr"]').click();
  await page.waitForURL(url => url.pathname === "/fr/manuscripts/");
  await page.locator("#ljm-M0564 .ljm-notes").waitFor();
  assert.equal(await filter.inputValue(), "LJ-BMQE");
  assert.equal(await page.locator('#ljm-manuscripts tbody tr:not([hidden])').count(), 1);
  assert.equal(await page.locator('#ljm-manuscripts tbody tr').count(), 556);
  assert.equal(await page.locator("#LJ-BMQE").getAttribute("href"), "#LJ-BMQE");
  assert.equal(await page.locator("#ljm-M0564 .ljm-notes summary").textContent(), "Notes et références");
  assert.match(await page.locator("#ljm-M0564 .ljm-notes p").first().textContent(), /Cité également/);
  assert.equal(await page.locator("#ljm-M0564 .ljm-notes p a").first().getAttribute("href"), "#ljm-M0565");
  const unmatched = await page.locator("#ljm-manuscripts .ljm-notes p[lang='en']").allTextContents();
  assert.deepEqual(unmatched, []);
  await filter.fill("Vienne");
  assert(await page.locator('#ljm-manuscripts tbody tr:not([hidden])').count() > 0);
}


async function alignmentNotes(page, origin) {
  const response = await page.goto(origin + "/fr/antiquities/?book=13&niese=214");
  assert(response.ok());
  const note = page.locator("#latin .niese-correspondence-note").first();
  await note.waitFor();
  assert.match(await note.textContent(), /Correspondance partielle/);
  assert.match(await note.textContent(), /in mutuis documentis publicisque monumentis/);
  await page.goto(origin + "/fr/antiquities/?book=9&niese=51");
  const gap = page.locator("#latin .structural-unavailable");
  await gap.waitFor();
  assert.match(await gap.textContent(), /Bamberg omet IX\.51–109/);
  assert.match(await page.locator("#english .niese-correspondence-note").first().textContent(), /Whiston suit l’édition/);
}

async function vitaChecks(page, origin) {
  for (const locale of ["", "/fr"]) {
    const response = await page.goto(origin + locale + "/vita/?niese=143");
    assert(response.ok(), "/vita/");
    assert.equal(await page.locator(`#navbar a.dropdown-item[href="${locale}/vita/"]`).textContent(), "vita");
    const notice = page.locator(".vita-edition-notice");
    assert(await notice.isVisible());
    assert.equal(await notice.locator("strong").textContent(), "1548");
    const tilmann = page.locator('[data-vita-edition="tilmann"].pane');
    const gelenius = page.locator('[data-vita-edition="gelenius"]');
    await tilmann.locator(".vita-passage").waitFor();
    await gelenius.locator(".vita-passage").waitFor();
    assert.match(await tilmann.locator(".vita-passage").textContent(), /^quas planè/);
    assert.match(await gelenius.locator(".vita-passage").textContent(), /^ad hæc uerba/);
    assert.match(await gelenius.locator(".vita-reading-notes").textContent(), locale ? /au §142/ : /in §142/);
    const next = page.locator('.reader-step[data-vita-section-step="1"]');
    await next.click();
    assert.match(await page.locator("[data-vita-location]").textContent(), /144$/);
    const settings = page.locator("[data-vita-settings]");
    assert.equal(await settings.getAttribute("aria-expanded"), "false");
    await settings.click();
    const section = page.locator("#vita-niese");
    assert.equal(await section.locator("option").count(), 430);
    await section.selectOption("385");
    assert.match(await tilmann.locator(".vita-passage").textContent(), /^Quid agerem/);
    assert.match(await gelenius.locator(".vita-passage").textContent(), /^Mihi interim/);
    assert.deepEqual(await tilmann.locator("a").allTextContents(), ["p. 143", "p. 144"]);
    await page.locator('[data-vita-mode="pages"]').click();
    assert.equal(await page.locator("#vita-page-tilmann").inputValue(), "143");
    assert.equal(await page.locator("#vita-page-gelenius").inputValue(), "574");
    assert(!(await next.isVisible()));
    assert(await notice.isVisible());
  }
}

async function main() {
  assert(fs.existsSync(path.join(root, "fr", "deh", "index.html")), "Build the bilingual site before running browser QA.");
  const server = serverForDirectory(root);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  let browser;
  try {
    browser = await chromium.launch(process.env.BROWSER_EXECUTABLE ?
      {executablePath: process.env.BROWSER_EXECUTABLE} : {});
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {origin});
    const resourceErrors = [];
    page.on("response", result => {
      const url = new URL(result.url());
      if (url.origin === origin && url.pathname.startsWith("/fr/assets/")) resourceErrors.push(url.pathname);
    });
    page.on("pageerror", error => resourceErrors.push(error.message));

    const passage = await page.goto(origin + "/deh/?book=1&pollard=112&facsimiles=1&french=millet1556&italian=lauro1544&commentary=1#reader-frame");
    assert(passage.ok());
    await page.locator("#latin .pollard-text").first().waitFor();
    await page.locator("#french .pollard-translation-text").first().waitFor();
    await page.locator("#italian .pollard-translation-text").first().waitFor();
    await page.locator("#deh-facsimiles .facsimile-show-passage").first().waitFor();
    const latin = page.locator("#latin .pollard-latin-part");
    const passageText = () => latin.evaluateAll(parts => parts.map(part => {
      const text = part.cloneNode(true);
      text.querySelectorAll(".text-annotations").forEach(link => link.remove());
      return text.textContent;
    }));
    const source = await passageText();
    assert(source.length > 0);
    await page.evaluate(() => {
      const control = document.getElementById("english-pane-select");
      control.checked = false;
      control.dispatchEvent(new Event("change"));
    });
    const before = new URL(page.url());
    const toFrench = page.locator('[data-language-switch="fr"]');
    await toFrench.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/fr/deh/**");
    await page.locator("#latin .pollard-text").first().waitFor();
    const after = new URL(page.url());
    assert.deepEqual([...after.searchParams].sort(), [...before.searchParams].sort());
    assert.equal(after.hash, before.hash);
    assert.equal(await page.locator("html").getAttribute("lang"),"fr");
    assert.deepEqual(await passageText(), source);
    assert.match(await page.locator("#latin .text-annotations").first().textContent(), /annotations pour ce chapitre/);
    assert.equal(await page.locator("#commentary-heading").textContent(), "Commentaire (en anglais)");
    assert.equal(await page.locator("#english-pane-select").isChecked(), false);
    await page.locator("#cite-view:enabled").click();
    assert.equal(await page.locator("#reader-citation-heading").textContent(), "Citer ce passage");
    const citation = page.locator("#reader-citation-text");
    const citationUrl = new URL(await citation.locator("a").getAttribute("href"), origin);
    assert.equal(citationUrl.href, page.url());
    await page.locator("#reader-citation-copy").click();
    await page.waitForFunction(() => document.getElementById("reader-citation-status").textContent === "Référence copiée.");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await citation.textContent());
    await page.keyboard.press("Escape");
    await page.locator('[data-language-switch="en"]').click();
    await page.waitForURL(url => url.pathname === "/deh/");
    assert.deepEqual([...new URL(page.url()).searchParams].sort(), [...before.searchParams].sort());
    await page.goBack();
    await page.waitForURL("**/fr/deh/**");
    await page.goForward();
    await page.waitForURL(url => url.pathname === "/deh/");
    await page.goBack();
    await page.waitForURL("**/fr/deh/**");
    await page.reload();
    await page.locator("#latin .pollard-text").first().waitFor();
    const parallel = page.locator("#parallel-bj-text p, #parallel-bj-text tei-p").first();
    const parallelQuery = "?book=3&chapter=15&unit=4&parallel=deh-3-15-4&deh-source=ussani&bj-source=cardwell&parallel-ref=3.344";
    await assertReaderLanguageSwitch(page, origin, "/deh/", parallelQuery,
      async () => parallel.waitFor(),
      async () => {
        await parallel.waitFor();
        const href = await page.locator("#parallel-return-josephus").getAttribute("href");
        const destination = new URL(href, origin);
        assert.equal(destination.pathname, "/fr/bellum-judaicum/");
        assert.equal(destination.searchParams.get("niese"), "344");
      });

    await otherReaders(page, origin);
    await searchChecks(page, origin);
    await editorialChecks(page, origin);
    await catalogueChecks(page, origin);
    await alignmentNotes(page, origin);
    await vitaChecks(page, origin);

    const layouts = [
      {path: "/"},
      {path: "/deh/?book=1&pollard=112&facsimiles=1&french=millet1556", ready: "#latin .pollard-text"},
      {path: "/search/?q=%22sacerdos+ex+Hierosolymis%22&work=bellum-latin-cardwell&book=bellum-latin-cardwell%3A1", ready: "#results article"},
      {path: "/manuscripts/", ready: "#ljm-manuscripts tbody"},
      {path: "/vita/?niese=143", ready: "[data-vita-edition=tilmann] .vita-passage"},
      {path: "/texts/latin-bellum-judaicum/comparison/", ready: "#comparison .section"},
    ];
    for (const width of [1280, 820, 390]) {
      await page.setViewportSize({width, height: 900});
      for (const prefix of ["", "/fr"]) {
        for (const route of layouts) {
          const url = prefix + route.path;
          const documentResponse = await page.goto(origin + url);
          assert(documentResponse.ok(), url);
          if (route.ready) await page.locator(route.ready).first().waitFor();
          for (const theme of ["light", "dark"]) {
            await page.evaluate(mode => {
              localStorage.setItem("theme", mode);
              document.documentElement.dataset.theme = mode;
            }, theme);
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
            assert(!overflow, url + " " + theme + " overflows at " + width + " px");
          }
        }
      }
    }
    assert.deepEqual(resourceErrors,[]);
    console.log("Bilingual homepage, all readers, Weiss 22, Froben, citations, facsimiles, parallels, search, concordance, editorial navigation, catalogues, the Bellum comparison and Antiquities alignment notices passed.");
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
