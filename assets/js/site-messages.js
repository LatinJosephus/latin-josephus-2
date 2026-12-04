---
sitemap: false
---
{% assign french_pages = site.pages | where_exp: "item", "item.translation_of" %}
window.ljMessages = {{ site.data.i18n | jsonify }};
window.ljFrenchRoutes = {{ french_pages | map: "translation_of" | jsonify }};

window.ljDehFacsimileNotesFr = {{ site.data['deh-facsimile-notes-fr'] | jsonify }};
window.ljReaderNotesFr = {{ site.data['reader-notes-fr'] | jsonify }};
window.ljSearchUiFr = Object.fromEntries({{ site.data['search-ui-fr'] | jsonify }});
