# Bilingual site validation and publication handoff

## Verified development build

The [successful release-candidate run](https://github.com/LatinJosephus/latin-josephus-2/actions/runs/47265657518) tested `cf84c63d8e6049a17125e012dadcefc11fc06ec8`. The branch workflow records subsequent validations and attaches a static preview when a feature-branch push includes `[preview]` in its commit message.

| Area | Results in the release-candidate run |
| --- | --- |
| Jekyll and metadata | 26 French routes and 596 paired interface messages verified. All 52 English and French routes passed their HTML language, canonical, reciprocal alternate, sitemap and analytics checks. |
| Scholarly sources | The check against `f89d8e6` found no changes to canonical XML, translations, manuscript identifiers, image maps, annotations or search data. It matched 556 manuscript rows and the Bellum comparison’s collation against the development baseline. |
| Reader and search regressions | 105 tests passed. Chromium exercised the four readers, Weiss 22, Froben, editions, facsimiles, citations, parallel passages and direct English and French links. |
| Research interfaces | Chromium confirmed equivalent concordance lines and Niese target parameters, localized annotation and parser results, a French-linked CSV export, manuscript filter state, 556 manuscript rows, and the medieval catalogue’s 17 entries and 89 dossier identifiers. |
| Responsive layouts | Chromium tested the homepage, DEH, search, manuscript catalogue and Bellum comparison in both languages, at 1,280, 820 and 390 pixels, in light and dark modes. None of the 60 document and theme combinations overflowed horizontally. |
| Search publication | All 487 publication assets passed the existing source and generated search checks. The indexed text in the build matched the source. |
| Site size | The staged build was 807,345,419 bytes, leaving 192,654,581 bytes below the repository’s 1 GB limit. The published review subtree matched Git tree `436fff0450991291e7ad121c721ce2d67196da3f` exactly. |

The raw development build measured 2,411,617,065 bytes because it included the full source review directory. The tested public build carries the same 786 review files as production. The extra development files remain in the source branch. Both interfaces share the text corpora, images, maps, fonts and index data. The new localized content consists mainly of presentation files, explanatory pages and the generated search interface.

## Editorial review

The French editorial pages were reviewed against the English for titles, citation numbers, source links, dates and scholarly qualifications. The original titles of publications, shelfmarks, Latin readings, abbreviations and textual-family labels are retained. The catalogue uses localized presentation fields for descriptions and notes while retaining the corresponding identifiers, evidence and references. The historical release examples use the same passage and search parameters in the localized readers.

The *Pecia* notice gives 2027 as the expected year. The English source still gives `@-@` for pagination. The French text omits that placeholder. Add the verified page range to both notices when available. The substantive DEH commentary is identified as English. Existing Latin, Greek, English, French and Italian text editions retain their original language and attribution.

## Preview and publication

The Actions preview is the static Jekyll build with the production review archive. Download the artifact, unpack the outer ZIP and then extract `latinjosephus-bilingual.tar.gz` into an empty directory. Serve that directory as the HTTP root and open `/fr/`. The existing external facsimile and embedding services require network access.

1. Review the bilingual branch and its successful checks. Confirm the latest source and Pages tips against the recorded baselines. Review any newer production changes before combining the work.
2. Build the approved source commit in isolation. Apply only the reviewed output changes to a separate checkout of the Pages repository. Retain the published `review/` archive and the root `CNAME` and `.nojekyll`. Verify the target tree, asset hashes, authorized reader representations and exact Pages domain using the [existing two-repository release procedure](PUBLIC_PREVIEW_DEPLOYMENT.md).
3. Following explicit approval, integrate the source and publish the reviewed static candidate. Confirm the Pages deployment, live English and French links, the language switch, search and the shared scholarly assets. Record both release commits and their rollback bases.

The feature work is on `feature/bilingual-fr`. The verification used the production baseline `28a2b6ab6557dc5d2649196b0f3709c7b8d6c18b`. The [bilingual announcement](bilingual-release-draft.md) is prepared for the approved launch.
