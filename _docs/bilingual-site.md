# Bilingual Latin Josephus

## Baseline

The feature branch starts at `f89d8e6edb6148cc8bfe4ce5f8c9db78c46ce108` on `v2-development`. The production tip checked at the start was `28a2b6ab6557dc5d2649196b0f3709c7b8d6c18b`. Both carried the Weiss 22 reading punctuation label change. Their recent history also included the DEH Pollard marks, Milan C 105 inf. and Kassel 65. The site names the current release 3.1.

## Inventory and sequence

| Pages and tools | Material to localize | Source to retain |
| --- | --- | --- |
| Shared navigation, homepage, reader toolbar, citation dialog | Controls, accessibility labels, status messages, descriptions, reciprocal links | Logos, heading and passage anchors, query conventions, edition credits |
| `/deh/` | Ussani and Pollard navigation, historical and modernized Millet, Lauro, English commentary controls, annotations, facsimiles and parallels | TEI, translations, commentary, correspondence data and image URLs |
| `/antiquities/`, `/bellum-judaicum/`, `/contra-apionem/`, `/antiquities/weiss-22/` | Reader status and navigation, all edition, annotation, facsimile and printed-source controls | Texts, Niese divisions, Bamberg divisions, foliation and classifications |
| `/search/` | Search form, filters, help, result and concordance messages, result links | Indexed corpora, Boolean operators and search semantics |
| `/about/`, `/background/`, `/texts/`, `/texts/*`, `/deh/millet-1556/`, `/releases/3.0/` | Explanatory prose, edition notices, headings and metadata | Bibliography, credits, historical quotations and version history |
| `/manuscripts/`, `/library-catalogues/` | Interface, descriptive terminology, dating displays, modern editorial descriptions and notes | Shelfmarks, LJ IDs, original evidence, sigla and family assignments, bibliographic references and links |

The navigation’s Works dropdown is a menu definition. Dedicated readers use `/bellum-judaicum/` and `/antiquities/weiss-22/`.

## Implementation

French pages use `lang: fr` and `translation_of` set to the English permalink. The `/fr/` route uses the English slug. The header, canonical and alternate metadata, reader work selection, and translated internal URLs use the English permalink as the shared route identity. The language selector copies the query and fragment directly from the active reading view. It uses the explicit URL to choose the language.

The English and French dictionaries in `_data/i18n/` serve Liquid directly. Jekyll also serializes them into `assets/js/site-messages.js` for the shared JavaScript lookup. Use descriptive keys, named interpolation fields, and existing terms for buttons such as “Afficher le passage”. Distinguish text language from interface language. Shared data and assets remain at their existing paths.

| English | French |
| --- | --- |
| Jewish Antiquities | Antiquités judaïques |
| Jewish War | Guerre des Juifs |
| Against Apion | Contre Apion |
| Manuscript facsimiles | Fac-similés des manuscrits |
| Show passage | Afficher le passage |
| Show full folio | Afficher le folio entier |
| Parallel passages | Passages parallèles |
| Niese section | Section de Niese |
| Pollard section | Section de Pollard |
| Cite this view | Citer ce passage |
| Medieval library catalogues | Catalogues médiévaux de bibliothèques |
| Shelfmark | Cote |
| Textual family | Famille textuelle |
| Dating | Datation |
| Origin | Origine |
| Provenance | Provenance |

## Development release

The homepage, all reader routes, Weiss 22, the search and annotation concordance, the editorial and historical release pages, the two catalogues and the Bellum comparison all have French routes. The branch keeps the citation IDs, section maps, original readings and searchable source geometry. The English URLs and the production repository remain the basis for comparison.

Three GitHub Actions checkpoints record the work from the homepage and De excidio pilot through the full reader, search and catalogue checks.

- [Homepage and De excidio](https://github.com/LatinJosephus/latin-josephus-2/actions/runs/47255675290)
- [Other readers and Weiss 22](https://github.com/LatinJosephus/latin-josephus-2/actions/runs/47258053704)
- [Search, catalogues and comparison](https://github.com/LatinJosephus/latin-josephus-2/actions/runs/47261957506)

The historical 3.0 announcement has a French equivalent. The [draft announcement](bilingual-release-draft.md) is for the future bilingual launch. See the [maintenance guide](bilingual-maintenance.md) for the checks, presentation data and approval gate.
