# Bilingual site maintenance and resumption

## Add or revise a translation

Change both dictionaries under `_data/i18n/` for interface labels. Keep the message key and named placeholders identical. Use the shared Liquid lookup and `window.ljLocale.t(key, values)` in browser code. Keep edition labels as display values and use the existing edition and witness IDs for links and data lookups.

For an editorial page, give the French file a `lang: fr` field and a `translation_of` field set to the English permalink. Its permalink takes the same slug under `/fr/`. Mark translated headings with the corresponding English fragment IDs. Use `local-url.html` for internal links with a localized equivalent. The anchored links, source quotations, original titles, references and contributor credits are part of the editorial review.

The manuscript catalogue should use the current LJ record IDs for its French descriptions. A new or revised record needs its editorial description reviewed in both languages. Retain the existing shelfmarks, dates as scholarly assertions, sigla, family identifiers, image references, and source links. French dating displays and place names belong in the localized presentation. The catalogue source contains 551 manuscript records, five related epitome witnesses and 355 blocks of notes and references.

Check both language versions with `node bin/check-localization.mjs`. For a production build use `bundle exec jekyll build --disable-disk-cache`, followed by `node bin/check-localization.mjs --site _site`. Run `node bin/bilingual-pilot-browser.cjs _site` with Playwright and Chromium available. The feature branch workflow runs these checks. Use `--complete` for the route inventory before proposing publication.

## Status of this checkpoint

The homepage, shared navigation and DEH reader are on the feature branch, based on `f89d8e6`. A Linux runner built both pilot routes from `eed192c` and checked their canonicals, reciprocal alternates, sitemap, language selector and one analytics tag per page. The original reader, annotation, Millet and search suites passed 77 tests. The same run stopped before browser execution because that version of Playwright did not support the runner’s Ubuntu 26.04 image. The workflow now specifies Ubuntu 24.04.

The 15 French drafts in [the editorial drafts directory](bilingual-editorial-drafts/) are awaiting integration and review. They cover About, Background, Our Editions and Translations, the detailed Millet reading guide and the 11 edition or translation notices. Verify the guidance about UI labels against the completed readers and compare headings and all link targets with the built English pages. The source bibliography has an unresolved forthcoming page range for the Pecia item. The draft keeps the 2027 publication indication and omits the placeholder page numbers.

## Next stages

1. Finish the Chromium check of the two pilot routes. Diagnose failures against the same built commit and repeat the check before certifying the pilot.
2. Add French definitions for Antiquities, Bellum, Contra Apionem and Weiss 22 using the shared layout. Localize the Froben, Weiss 22, facsimile and related navigation modules before certifying the readers.
3. Localize the search form and research guidance. Edit the search application under `bin/search/` and generate its content-addressed browser release from the existing catalog. Compare English and French search results with the same queries and verify links and CSV output.
4. Integrate the editorial drafts, translate the comparative Bellum page at `/texts/latin-bellum-judaicum/comparison/` and translate the 3.0 announcement. Give the comparative page one shared source for its scholarly data. The generated dropdown and archived QA input in the current sitemap are supporting files rather than reader destinations.
5. Localize both catalogue interfaces and their editorial descriptions. Verify row identities, classifications, links, evidence and filters across languages. Review scholarly qualifications and uncertainties in the French notes.
6. Verify deep links, back and forward navigation, three viewport sizes and both themes on the finished site. Record real browser results and storage changes. Obtain Richard’s approval before deploying to the separate production repository.
