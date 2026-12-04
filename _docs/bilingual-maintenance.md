# Maintain the bilingual site

## Routes, labels and editorial prose

French pages under `_pages/fr/` set `lang: fr`, the French permalink and `translation_of` to the existing English permalink. The English slug, named anchors and citation parameters are stable. Use `local-url.html` for internal links. Use the existing heading IDs on translated editorial pages to support deep links in both languages.

Use matching message keys and placeholders in `_data/i18n/en.json` and `_data/i18n/fr.json`. Look up labels directly in Liquid and use `window.ljLocale.t(key, values)` in JavaScript. Keep the interface language distinct from the language of a text, quotation, correction or bibliographic title.

The switch next to the theme control copies the query string and fragment. It transfers existing pane and catalogue filter values through a one-time session-storage entry. The current URL determines the interface language. The theme keeps its existing storage key. The analytics script retains its existing configuration.

## Editorial updates

Update the corresponding French page when the English prose changes. The localization check flags changes to the 17 English editorial source files recorded in `_docs/bilingual-editorial-review.json`. After reviewing or updating the French counterpart, record the new English Git blob. For example, `git hash-object --path=_pages/about.md _pages/about.md` prints the value for the About page.

## Texts and catalogues

The reader controls use the existing assets and stable IDs. DEH facsimile captions and the Antiquities and Bellum reader notes have French presentation files in `_data/`. Keep the corresponding source note and French wording in sync. Punctuation, spatial qualifiers, numbers, quoted readings and uncertainties may be evidence. The check compares those note inventories with the source files.

The Bellum comparison stores its base transcriptions, offsets and source notes in `_includes/bellum-comparison-data.json`. Both routes use those same readings. The automated check compares that collation directly with the archived standalone page in the development baseline.

The manuscript catalogue's shared source is `_includes/manuscript-catalogue.html`. Run `python bin/assign-manuscript-ids.py` after adding records to register permanent LJ codes. Preserve existing codes, the rows' internal IDs and all source fields. The French display uses `_data/manuscript-catalogue-fr.json` for equivalent date and place names, note text and reference qualifiers. For a translated paragraph containing links, use the numbered reference placeholders to preserve the existing links in their intended order. The medieval library catalogue shares one template, including Latin quotations and source references.

## Search releases

Edit `bin/search/app.mjs` for the browser interface, the search help includes for guidance, and `_data/search-ui-fr.json` for French dynamic messages. Generate the content-addressed browser release with `node bin/search/build-search.mjs` when a publication input changes. Verify it with `node bin/search/check-assets.mjs`. The source and built search assets must agree. Query syntax, indexed corpora, result identities and CSV structure stay shared across languages.

## Validation and publication

Run `node bin/check-localization.mjs --complete`, build with `bundle exec jekyll build --disable-disk-cache`, then run `node bin/check-localization.mjs --complete --site _site` and `node bin/check-bilingual-browser.cjs _site` with Chromium installed. The feature-branch workflow runs the checks on Linux. It verifies each built route's language, canonical, alternate links, sitemap and analytics tag. It checks the data baseline, verifies French navigation links, and exercises representative deep links, reader state and exports. The generated search gate uses the public review archive matched to the Pages baseline. Development review files remain available in the source repository.

The working branch is `feature/bilingual-fr`. See the [QA and publication handoff](bilingual-qa.md) for the checked build and the review procedure. The historical Pecia reference supplies the expected year 2027 and still has placeholder pagination in the English source. The French page gives the year and omits the placeholder page range.

Deployment to `LatinJosephus/LatinJosephus.github.io` and release tagging require Richard's explicit approval. Record the candidate commit and checks before any release.
