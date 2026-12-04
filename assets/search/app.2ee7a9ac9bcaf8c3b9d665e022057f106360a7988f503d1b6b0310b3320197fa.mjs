import {createCollection} from './collection.97109e20ef3ed950293298d2f7670df91c96093779fdd8b9a481e712744ae274.mjs';
import {buildResultCards,citationFor,bookCitation,romanBook,readerURL,locationState,searchURL,mergedRanges,excerptWindows,citationScheme,citationUnitLabels,excerptCitation,defaultCollection,annotatedTextSegments,passageDivisionLabel,emptySourceNote,textLanguage,spellingEquivalence} from './ui-utils.d580d046c41f1c5e13d8956209592ea62eccf0ba975790bf43d4d775edd4f221.mjs';
import {buildConcordance,exportConcordance} from './concordance.d0edf0b0abbec7a221bbb90c947ee4e246ae973b4b857d6c6991a7e132fb25c0.mjs';
import {createEngine} from './engine.902b3125565860767e1481f808c6db95dc71122a615f7d6ac5050bdc4d187603.mjs';

const locale = globalThis.ljLocale;
const language = locale?.lang === 'fr' ? 'fr' : 'en';
const translate = (template, values = {}) => (
  (locale?.editorial('search', template) ?? template)
    .replace(/\{(\w+)\}/g, (token, key) => Object.hasOwn(values, key) ? String(values[key]) : token)
);
const displayLanguage = value => language === 'fr' ? translate(value).toLowerCase() : value;
const number = value => value.toLocaleString(language === 'fr' ? 'fr-CA' : undefined);
const readerLink = url => locale?.url(url).href ?? url;
function errorText(error, fallback) {
  if (language === 'en') return error?.message || translate(fallback);
  const code = error?.name === 'QueryError' ? error.code?.toLowerCase() : null;
  if (!code) return translate(fallback);
  const description = translate(code);
  const message = description === code ? translate('Please check the search expression.') : description;
  return Number.isInteger(error.position)
    ? message + ' ' + translate('Query position {number}', {number: error.position + 1}) + '.'
    : message;
}

const root=document.getElementById('lj-search');
const $=id=>root.querySelector(`#${id}`);
const els={query:$('query'),work:$('work'),book:$('book'),scope:$('scope'),fold:$('fold'),form:$('search-form'),button:$('search-button'),status:$('status'),error:$('error'),results:$('results'),region:$('results-region'),more:$('load-more'),copy:$('copy-link'),scopeHint:$('scope-hint'),context:$('result-context'),passages:$('view-passages'),concordance:$('view-concordance'),download:$('download-results'),downloadStatus:$('download-status'),resultQuery:$('result-query')};
const readerBase = new URL(language === 'fr' ? 'fr/' : '', new URL(root.dataset.readerBase||'/',location.href));
const pageSize=20;
const defaultQuery='"sacerdos ex Hierosolymis"';
const workLanguages = new Map([
  ['all-latin', 'Latin'],
  ['all-english', 'English'],
  ['all-french', 'French'],
  ['all-italian', 'Italian'],
]);
let collection=null,catalog=null,catalogPromise=null,cards=[],items=[],shown=0,sequence=0,activeSearch=null,successful=null,view='passages';

function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function link(text,url,className){const e=node('a',text,className);e.href=readerLink(url);e.target='_blank';e.rel='noopener noreferrer';return e;}
function option(text,value){const e=node('option',text);e.value=value;return e;}
function selectorEdition(source) {
  if (source.edition === 'Whiston') return 'Whiston (1737)';
  return ({
    'antiquities-latin-froben1524': 'Froben (1524)',
    'bellum-latin-froben1524': 'Froben (1524)',
    'deh-french-millet1556': 'Millet (1556)',
    'deh-italian-lauro1544': 'Lauro (1544)',
  })[source.id] || source.edition;
}
function collectionsForWork(work) {
  if (work === 'all') return catalog.collections;
  const language = workLanguages.get(work);
  return catalog.collections.filter(edition => language ? edition.language === language : edition.id === work);
}
function searchLocationState(search) {
  const params = new URLSearchParams(search);
  const work = params.get('work');
  const editions = workLanguages.has(work) ? collectionsForWork(work) : [];
  if (!editions.length) return locationState(params, catalog, defaultQuery);

  // Apply the existing multi-edition link rules to this language's books.
  const books = catalog.books.filter(book => editions.some(edition => edition.id === book.collectionId));
  params.set('work', 'all');
  return {...locationState(params, {collections: editions, books}, defaultQuery), work};
}
function selectedCollections(state=null){
  if(!catalog)return [];
  const work=state?.work??els.work.value,book=state?.book??els.book.value;
  const editions=collectionsForWork(work);
  if(!book||book==='all')return editions;
  const bookCollection=catalog.books.find(entry=>entry.id===book)?.collectionId;
  return editions.filter(collection=>collection.id===bookCollection);
}
function updateScopeHint(){
  const collections=selectedCollections(),labels=citationUnitLabels(collections);
  els.fold.disabled=!collections.some(collection=>collection.language==='Latin');
  if(els.fold.disabled)els.fold.checked=false;
  const withinOption=els.scope.querySelector('option[value="section"]');
  if(withinOption)withinOption.textContent=translate('Within each {unit}', {unit: translate(labels.singular)});
  const deh=collections.some(collection=>citationScheme(collection)==='chapter-paragraph');
  const apion=collections.some(collection=>collection.id==='contra-apionem-latin-boysen');
  els.scopeHint.textContent=els.scope.value==='book'
    ?translate("Each selected book, work and edition is evaluated separately. Boolean conditions may match anywhere in that book. Exact phrases remain consecutive and can cross citation and chapter boundaries within it.")+(deh?translate(" The De excidio Prologue is separated from the Book I narrative; phrases do not cross that boundary."):'')
    :translate("All parts of the expression must match within the same {unit}. Choose whole-book scope to include phrases that cross citation-unit boundaries.", {unit: translate(labels.singular)})+(deh?translate(" De excidio uses the reader’s chapter and paragraph citations."):'');
  if(apion)els.scopeHint.textContent+=translate(' In Boysen Latin Contra Apionem, phrases do not cross the source’s asterisk-marked interruptions; Boolean conditions can relate words on either side.');
  if(collections.some(collection=>collection.id==='antiquities-latin-bamberg78'))els.scopeHint.textContent+=translate(' The Bamberg Latin Antiquities includes the Proem with Book I. Phrases stop at marked gaps, empty source intervals, the documented Book IX lacuna, the delimited interruptions in XVI and XX, and the Proem’s end. Split portions of the same Niese section share Boolean scope; exact phrases follow physical source order. The two labelled Bellum insertions in Book XI are separate citation units.');
  if(collections.some(collection=>collection.id==='antiquities-latin-froben1524'))els.scopeHint.textContent+=translate(' Froben results use printed pages. Whole-book phrases may cross pages, but stop at the end of the Proem.');
  if(collections.some(collection=>collection.edition==='Lodge (1602)'))els.scopeHint.textContent+=translate(' Lodge uses Niese sections. Exact phrases stop at marked gaps, empty sections and the end of the Antiquities Proem.');
  if(collections.some(collection=>collection.id==='antiquities-english-whiston'))els.scopeHint.textContent+=translate(' Whiston English Antiquities phrases follow physical source order, including Book XI’s displaced sequence. They may cross physically adjacent Niese sections in whole-book scope, but stay within one book and stop at the Proem’s end. Headings, printed citation labels and footnotes are excluded.');
  if(collections.some(collection=>collection.id==='bellum-english-whiston'))els.scopeHint.textContent+=translate(' Whiston English Bellum includes all seven books. Its Book I preface is part of the continuous book. Supplied text in VII.208–209 remains searchable and is shown in brackets; it does not interrupt exact phrases.');
  if(collections.some(collection=>collection.id==='contra-apionem-english-whiston'))els.scopeHint.textContent+=translate(' Whiston English Contra Apionem includes both books. Whiston’s internal division markers do not interrupt phrases. Whole-book phrases may cross adjacent Niese sections, but remain within one book and edition.');
  if(collections.some(collection=>collection.id==='deh-english-pollard'))els.scopeHint.textContent+=translate(' Pollard v1.2 English De excidio includes the Prologue and all five books. Original English spelling and punctuation are preserved; Latin spelling equivalence does not affect English matches.');
}
function populateBooks(selected='all'){
  const work=els.work.value;
  const language=workLanguages.get(work);
  const showEdition=work==='all'||Boolean(language);
  const editions=new Map(collectionsForWork(work).map(edition=>[edition.id,edition]));
  const books=catalog.books.filter(book=>editions.has(book.collectionId));
  const allBooksLabel=language?translate('All {language} books', {language: displayLanguage(language)}):work==='all'?translate('All available books'):translate('All books in this work');
  els.book.replaceChildren(option(allBooksLabel,'all'));
  for(const b of books){
    const c=editions.get(b.collectionId);
    const proem=c.work==='antiquities'&&b.number===1?translate(' (including Proem)'):'';
    els.book.append(option(showEdition?`${bookCitation({...c,...b})}${proem} · ${translate(c.language)} · ${selectorEdition(c)}`:(b.label && language === 'en' ? b.label : translate('Book {number}', {number: romanBook(b.number)})),b.id));
  }
  els.book.value=selected;
  els.book.disabled=false;
  updateScopeHint();
}
function populateControls(){
  const groups = new Map([
    ['antiquities', {title: translate('Antiquitates Judaicae'), options: []}],
    ['bellum', {title: translate('Bellum Judaicum'), options: []}],
    ['contra-apionem', {title: translate('Contra Apionem'), options: []}],
    ['deh', {title: 'De excidio Hierosolymitano', options: []}],
  ]);
  const editions = catalog.collections.slice().sort((a, b) => Number(a.language !== 'Latin') - Number(b.language !== 'Latin'));
  for (const edition of editions) {
    if (!groups.has(edition.work)) groups.set(edition.work, {title: edition.label, options: []});
    const group = groups.get(edition.work);
    group.options.push(option(`${group.title} · ${translate(edition.language)} · ${selectorEdition(edition)}`, edition.id));
  }
  els.work.replaceChildren(option(translate('All available works and editions'), 'all'));
  const languages = new Set(catalog.collections.map(edition => edition.language));
  for (const [work, language] of workLanguages) {
    if (languages.has(language)) els.work.append(option(translate('All {language}', {language: displayLanguage(language)}), work));
  }
  for (const {title, options} of groups.values()) {
    if (!options.length) continue;
    const group = node('optgroup');
    group.label = title;
    group.append(...options);
    els.work.append(group);
  }
  els.work.value=defaultCollection(catalog);
  els.work.disabled=false;
  populateBooks();
  $('collection-description').hidden = true;
  const languageTotals = new Map(['Italian', 'English', 'French', 'Latin'].map(language => [language, 0]));
  for (const {language, totals} of catalog.collections) {
    languageTotals.set(language, (languageTotals.get(language) ?? 0) + totals.tokens);
  }
  const breakdown = [...languageTotals]
    .filter(([, words]) => words > 0)
    .map(([language, words]) => `${translate(language)}\u00a0${number(words)}`)
    .join(' · ');
  $('coverage').replaceChildren(
    node('strong', translate('{count} words', {count: number(catalog.totals.tokens)})),
    translate(' in the main texts'),
    node('span', breakdown, 'coverage-languages'),
  );
  const included=catalog.collections.map(c=>`${translate(c.label)}, ${translate(c.language)}, ${c.edition} (${c.books.length} ${translate(c.books.length===1?'book':'books')})`).join('; ');
  const bamberg=catalog.collections.some(c=>c.id==='antiquities-latin-bamberg78')?' The Bamberg Latin Antiquities covers the Proem and all twenty books. Books XI and XVI preserve the source’s split and transposed passages; the two Bellum insertions in XI have separate citations.':'';
  const whistonCollection=catalog.collections.find(c=>c.id==='antiquities-english-whiston');
  const whiston=whistonCollection?` Whiston English Antiquities contains ${whistonCollection.totals.sections.toLocaleString()} Niese sections across ${whistonCollection.books.length} books, including the separate Proem with Book I.`:'';
  const whistonBellum=catalog.collections.find(c=>c.id==='bellum-english-whiston');
  const bellumEnglish=whistonBellum?` Whiston English Bellum contains ${whistonBellum.totals.sections.toLocaleString()} Niese sections across all seven books, including the embedded preface in Book I. Supplied text in VII.208–209 retains its source markings.`:'';
  const whistonApion=catalog.collections.find(c=>c.id==='contra-apionem-english-whiston');
  const apionEnglish=whistonApion?` Whiston English Contra Apionem contains ${whistonApion.totals.sections.toLocaleString()} Niese sections across both books. Original brackets and punctuation are retained; Whiston’s division markers remain citation metadata.`:'';
  const pollardDeh=catalog.collections.find(c=>c.id==='deh-english-pollard');
  const dehEnglish=pollardDeh?` Pollard v1.2 English De excidio contains ${pollardDeh.totals.sections.toLocaleString()} chapter-and-paragraph citation units across all five books, including the Prologue. The accepted English wording and punctuation are preserved.`:'';
  const dehEditorial=catalog.collections.some(c=>c.id==='deh-latin-ussani')?' In Ussani Latin De excidio, supplied and deleted letters remain searchable and are visibly marked; unresolved text is indicated by †.':'';
  $('included-text').textContent=language === 'fr'
    ? translate("Currently indexed: {included}. Explicitly marked titles, citation labels and annotation notes are excluded from main-text matching. Choose Manuscript annotations in the Search in menu to search the notes separately. Source additions and untagged letters within the accepted Latin passages remain searchable, including inline Roman chapter letters.", {included})
    : `Currently indexed: ${included}. Explicitly marked titles, citation labels and annotation notes are excluded from main-text matching. Choose Manuscript annotations in the Search in menu to search the notes separately. Source additions and untagged letters within the accepted Latin passages remain searchable, including inline Roman chapter letters.${catalog.collections.some(collection=>citationScheme(collection)==='chapter-paragraph')?' De excidio includes the Prologue and follows the canonical reader’s chapter and paragraph units.':''}${dehEditorial}${bamberg}${whiston}${bellumEnglish}${apionEnglish}${dehEnglish}`;
}
function applyState(state){
  els.query.value=state.query;els.work.value=state.work;populateBooks(state.book);
  els.scope.value=state.scope;els.fold.checked=state.fold;view=state.view==='concordance'?'concordance':'passages';updateScopeHint();updateViewButtons();
}
function saveLocation(state){const url=searchURL(state,location.href);if(url.href!==location.href)history.pushState(null,'',url);}
function updateViewButtons(){
  els.passages.setAttribute('aria-pressed',String(view==='passages'));
  els.concordance.setAttribute('aria-pressed',String(view==='concordance'));
  els.passages.disabled=els.concordance.disabled=!successful;
}
function successfulURL(){return searchURL({...successful.state,view},location.href);}
function appendTextRange(parent,record,start,end,ranges=[]){
  const stack=[];
  const closeTo=length=>{while(stack.length>length){const item=stack.pop();if(item.mark.kind==='supplied')item.element.append(document.createTextNode(']'));}};
  for(const segment of annotatedTextSegments(record,start,end,ranges)){
    let common=0;while(common<stack.length&&common<segment.marks.length&&stack[common].mark===segment.marks[common])common++;
    closeTo(common);
    for(let i=common;i<segment.marks.length;i++){
      const mark=segment.marks[i],element=node(mark.kind==='del'?'del':'span',undefined,`editorial-${mark.kind}`);
      element.title={del:translate('Deleted text in the edition; retained in the searchable source'),supplied:translate('Text supplied by the editor'),unclear:translate('Unresolved or unclear text'),add:translate('Text encoded as an addition in the source; retained in search')}[mark.kind];
      if(mark.kind==='supplied')element.append(document.createTextNode('['));
      (stack.at(-1)?.element||parent).append(element);stack.push({mark,element});
    }
    const destination=stack.at(-1)?.element||parent;
    destination.append(segment.highlighted?node('mark',segment.text):document.createTextNode(segment.text));
  }
  closeTo(0);
}
function makeExcerpt(record,rawRanges,full=false,label=false){
  const p=node('p',undefined,'excerpt');p.lang=textLanguage(record);
  if(label)p.append(link(excerptCitation(record),readerURL(record,readerBase),'section-label'));
  const omission=emptySourceNote(record);
  if(omission){const note=node('span',translate(omission),'source-note');note.lang=language;p.append(note);return p;}
  const ranges=mergedRanges(rawRanges||[],record.text.length);
  const windows=full?[{start:0,end:record.text.length}]:excerptWindows(record.text,ranges);
  for(let i=0;i<windows.length;i++){
    const w=windows[i];if(w.start>0)p.append(node('span','… ','ellipsis'));
    appendTextRange(p,record,w.start,w.end,ranges);
    if(w.end<record.text.length)p.append(node('span',' …','ellipsis'));
    if(i<windows.length-1)p.append(document.createTextNode(' '));
  }
  return p;
}
function frobenLocation(records){
  const editions=records.filter(record=>record.collectionId==='bellum-latin-froben1524');
  if(!editions.length)return '';
  const printed=[...new Set(editions.flatMap(record=>record.frobenSource.printedBooks.map(book=>book.label)))];
  const images=[...new Set(editions.flatMap(record=>record.sourcePieces.map(piece=>piece.pageLabel)))];
  return ` · ${printed.join('; ')} · ${images.length>2?`${images[0]}–${images.at(-1)}`:images.join('; ')}`;
}
function displayDivision(records) {
  const label = passageDivisionLabel(records);
  if (language === 'en') return label;
  return label.replace(/Chapter (\d+)/g, (_, chapter) => translate('Chapter {chapter}', {chapter}))
    .replace(/Across chapters|Prologue|Proem|Niese sections?|citation units?|printed pages?|source folios?/g, term => translate(term));
}
function makeCard(card){
  const article=node('article',undefined,'result-card');
  const header=node('div',undefined,'result-header');
  const first=card.records[0];
  const h=node('h3',undefined,'result-title');h.append(link(citationFor(card.records),readerURL(first,readerBase)));header.append(h);
  header.append(node('span',`${translate(first.language)} · ${first.edition} · ${displayDivision(card.records)}${frobenLocation(card.records)}`,'result-meta'));article.append(header);
  for(const r of card.records)article.append(makeExcerpt(r,card.ranges[r.id],false,card.records.length>1));
  appendGapNote(article,card.records);
  if(card.records.some(r=>excerptWindows(r.text,card.ranges[r.id]||[]).some(w=>w.start>0||w.end<r.text.length))){
    const unit=first.collectionId==='antiquities-latin-froben1524'?'page'
      :citationScheme(first)==='chapter-paragraph'?'citation unit':'section';
    const details=node('details');
    const label = card.records.length > 1 ? unit + 's' : unit;
    details.append(node('summary', translate('Read the complete {unit}', {unit: translate(label)})));
    for(const r of card.records)details.append(makeExcerpt(r,card.ranges[r.id],true,card.records.length>1));article.append(details);
  }
  return article;
}
function appendGapNote(parent,records){
  const gaps=records.flatMap(record=>(record.textGaps||[]).filter(gap=>gap.kind==='tei-gap'&&record.text!==''));
  if(gaps.length)parent.append(node('p',translate("The source marks an interruption ({reason}). Search words and exact phrases cannot join across it.", {reason: [...new Set(gaps.map(gap=>translate(gap.sourceAttributes?.reason||'gap')))].join(', ')}),'source-note'));
}
function concordanceHeader(row){
  const header=node('div',undefined,'result-header');
  const h=node('h3',undefined,'result-title');h.append(link(row.citation,row.readerURL));header.append(h);
  header.append(node('span',`${translate(row.language)} · ${row.edition}${frobenLocation(row.records)}`,'result-meta'));
  return header;
}
function makeConcordanceRow(row){
  const article=node('article',undefined,'concordance-row');article.append(concordanceHeader(row));
  const p=node('p',undefined,'concordance-line');p.lang=textLanguage(row);
  const source={text:row.left+row.match+row.right,editorialMarks:row.editorialMarks||[]};
  const matchStart=row.left.length,matchEnd=matchStart+row.match.length;
  const left=node('span',undefined,'concordance-left');
  if(row.leftTruncated)left.append(node('span','… ','ellipsis'));
  appendTextRange(left,source,0,matchStart);
  const match=node('span',undefined,'concordance-match');appendTextRange(match,source,matchStart,matchEnd,[{start:matchStart,end:matchEnd}]);
  const right=node('span',undefined,'concordance-right');appendTextRange(right,source,matchEnd,source.text.length);
  if(row.rightTruncated)right.append(node('span',' …','ellipsis'));
  p.append(left,match,right);
  article.append(p);appendGapNote(article,row.records);return article;
}
function makeMatchingUnit(unit){
  const article=node('article',undefined,'concordance-row matching-unit');article.append(concordanceHeader(unit));
  article.append(node('p',translate("This {unit} satisfies the full query without a positive word or phrase to highlight.", {unit: translate(unit.scope==='book'?'book':unit.citationUnitLabel||'section')})));
  if(unit.scope!=='book')for(const record of unit.records){const omission=emptySourceNote(record);if(omission)article.append(node('p',translate(omission),'source-note'));}
  return article;
}
function orderItems(entries,records){
  const order=new Map(records.map((r,i)=>[r.id,i]));
  return entries.sort((a,b)=>(order.get(a.records[0]?.id)??Infinity)-(order.get(b.records[0]?.id)??Infinity));
}
function renderNext(){
  const next=Math.min(shown+pageSize,items.length),fragment=document.createDocumentFragment();
  for(let i=shown;i<next;i++){
    const item=items[i];
    fragment.append(item.kind==='matching-unit'?makeMatchingUnit(item):view==='concordance'?makeConcordanceRow(item):makeCard(item));
  }
  els.results.append(fragment);shown=next;els.more.hidden=shown>=items.length;
  els.more.textContent=translate("Show {next} more results ({shown} of {total} shown)", {next: Math.min(pageSize,items.length-shown), shown: number(shown), total: number(items.length)});
}
function renderEmpty(result){
  if(result.matchingUnits>0)return;
  const box=node('div',undefined,'no-results');box.append(node('h3',translate('No matches')));
  const latin=selectedCollections(successful.state).some(collection=>collection.language==='Latin');
  box.append(node('p',result.scope==='section'
    ?translate("Try a wildcard{latin}, or choose whole-book scope if a phrase may cross a section boundary.", {latin: latin?translate(", enable Latin spelling equivalence"):''})
    :translate("Try a wildcard{latin}. Exact phrases require consecutive words within the same book.", {latin: latin?translate(" or enable Latin u/v and i/j equivalence"):''})));
  els.results.append(box);
}
function summarize(result,model){
  const spelling=spellingEquivalence(result);
  const labels=citationUnitLabels(catalog.collections.filter(collection=>result.selectedCollections.includes(collection.id)));
  const parts=[];
  if(model.occurrenceCount!==null){
    const count=model.occurrenceCount;
    parts.push(translate(model.countKind==='phrase'
      ? (count===1?'{count} phrase occurrence':'{count} phrase occurrences')
      : (count===1?'{count} word occurrence':'{count} word occurrences'), {count: number(count)}));
  }
  if(result.scope==='section'){
    const count=result.matchingUnits,books=result.matchingBooks.length;
    parts.push(translate('{count} matching {unit}', {count: number(count), unit: translate(count===1?labels.singular:labels.plural)})+
      (books?translate(books===1?' in {count} book':' in {count} books', {count: books}):''));
  }else{
    const count=result.matchingUnits;
    parts.push(translate(result.selectedBooks.length===1?'{count} of {total} book matches':'{count} of {total} books match', {count, total: result.selectedBooks.length}));
  }
  if(view==='concordance'&&model.countKind==='evidence')parts.push(translate(model.positiveCount===1?'{count} positive match':'{count} positive matches', {count: number(model.positiveCount)}));
  parts.push(translate(spelling),translate('case-insensitive'),translate(view==='concordance'?'concordance view':'passage view'));
  return parts.join(' · ');
}
function resultContext(result,model){
  const parts=[];
  const collections=catalog.collections.filter(collection=>result.selectedCollections.includes(collection.id)),labels=citationUnitLabels(collections);
  if(collections.some(collection=>collection.id==='bellum-latin-froben1524'))parts.push(translate('Froben 1524 Bellum: the Prologue and all seven books use the accepted reader transcription and Niese correspondence. Search book numbers follow Cardwell/Niese; Froben’s printed books and divisions are identified separately. Explicit word continuations are rejoined, and Latin spelling options apply. Links open the Froben witness.'));
  if(collections.some(collection=>collection.id==='deh-italian-lauro1544'))parts.push(translate('Lauro 1544 Italian: accepted corrected-199 diplomatic display and provisional correspondence. Each physical Italian passage is indexed once in source order. Long ſ matches s; ß, accents and historical spelling remain literal. Explicit ¬ word divisions join for matching. Accepted bracketed supplied letters join their word for matching; brackets remain visible and identify editorial supply, not certified print. Italian folios and DEH correspondences are recorded separately. Reader links open the Italian witness.'));
  if(collections.some(collection=>collection.id==='deh-french-millet1556'))parts.push(translate('Millet 1556 French: semi-final r1 transcription and provisional accepted correspondence. Each physical French passage is indexed once in source order. References distinguish French folios from DEH correspondences. Long ſ matches s; explicit ¬ continuations join for matching. Apostrophes and hyphens separate words; accents remain significant. French spelling is unaffected by the Latin equivalence setting. Reader links open the French source leaf.'));
  if(view==='concordance'){
    if(model.countKind==='evidence'){
      parts.push(result.scope==='book'
        ?translate("Concordance rows show positive words and phrases in books that satisfy the full query. Separate Boolean terms may occur in different {units}; a row need not satisfy the full query by itself.", {units: translate(labels.plural)})
        :translate("Concordance rows show positive words and phrases in {units} that satisfy the full query. Different rows may show different parts of that query.", {units: translate(labels.plural)}));
      parts.push(translate('The number of positive matches is not a word frequency.'));
    }else{
      parts.push(translate("Each row shows one {kind} occurrence, with up to ten words of context on each side.", {kind: translate(model.countKind==='phrase'?'phrase':'word')}));
      if(result.scope==='book')parts.push(translate("A phrase spanning adjacent {units} appears once.", {units: translate(labels.plural)}));
    }
  }else if(result.scope==='book'){
    parts.push(translate('Whole-book search: each selected book, work and edition is evaluated separately. These excerpts locate positive matches; separate Boolean terms need not occur together in each excerpt. Exact phrases always stay within one book.'));
  }
  if(model.unhighlightedUnits.length){
    const count=model.unhighlightedUnits.length,unit=result.scope==='book'?(count===1?'book':'books'):(count===1?labels.singular:labels.plural);
    parts.push(translate(count===1?'{count} matching {unit} has no positive word or phrase to highlight. Its citation is included in the results and CSV.':'{count} matching {unit} have no positive word or phrase to highlight. Their citations are included in the results and CSV.', {count: number(count), unit: translate(unit)}));
  }
  if(collections.some(collection=>collection.id==='deh-latin-ussani'))parts.push(translate('Ussani Latin De excidio citations give book, chapter and paragraph (or Prol.). [Brackets] mark supplied text; struck text marks editorial deletion; † marks unresolved text. These markings are retained in the CSV’s editorial columns.'));
  if(collections.some(collection=>collection.id==='contra-apionem-latin-boysen'))parts.push(translate('Boysen Latin Contra Apionem uses Niese sections. Asterisks retain the source’s marked interruptions, which exact phrases cannot cross. Bold green text marks an addition in the source; the CSV’s editorial columns show it as ⟨added text⟩.'));
  if(collections.some(collection=>collection.id==='antiquities-latin-bamberg78'))parts.push(translate('Antiquities includes the Proem and Books I–XX of Bamberg Msc. Class. 78. Added, deleted and uncertain letters remain searchable: bold green text marks additions, struck text marks deletions and dotted underlining marks uncertain readings. Exact phrases stop at source gaps, empty intervals, the documented Book IX lacuna and the end of the Proem. III.240 and VII.69–99 retain their citations and encoded omissions. X.108 has a citation label but no Latin before the next Niese marker. IX.51–109 are absent from the accepted source; no records have been generated for them. The accepted maps also mark Latin unavailable at XII.248, XIII.213 and 216, XIV.238–239, XV.338 and 347, XVI.77, 123, 189–199, 359 and 395–404, XVIII.216–217, and XX.27–36 and 238; those identities have no generated records. Actual source interruptions also block phrases between XVI.188 and 200 and between XX.26 and 37. Skipped section numbers alone do not create a physical gap. Books XI and XVI retain physical source order: their split sections share Boolean scope, while exact phrases cannot jump between displaced portions. The two Bellum insertions in XI have separate, explicitly labelled citations.'));
  if(collections.some(collection=>collection.id==='antiquities-english-whiston'))parts.push(translate('Whiston English Antiquities: exact phrases follow physical source order, including Book XI’s displaced sequence. They may cross physically adjacent sections in whole-book scope, but stay within one book and never cross the Proem’s end. Headings, printed citation labels and footnotes are excluded. Original English spelling is retained; Latin u/v and i/j equivalence does not affect English matches.'));
  if(collections.some(collection=>collection.id==='bellum-english-whiston'))parts.push(translate('Whiston English Bellum: all seven books and 4,001 Niese sections are included. Exact phrases may cross physically adjacent sections in whole-book scope, including the embedded Book I preface, but stay within one book and edition. The accepted supplied passage in VII.208–209 remains searchable and is shown in brackets. Original English spelling and source annotations are retained; Latin u/v and i/j equivalence does not affect English matches.'));
  if(collections.some(collection=>collection.id==='contra-apionem-english-whiston'))parts.push(translate('Whiston English Contra Apionem: both books and 616 Niese sections are included. Original English spelling, punctuation and literal brackets are preserved. Whiston’s division markers, including those inside II.109 and II.112, do not interrupt exact phrases. Whole-book phrases may cross adjacent Niese sections, but stay within one book and edition. Latin u/v and i/j equivalence does not affect English matches.'));
  if(collections.some(collection=>collection.id==='deh-english-pollard'))parts.push(translate('Pollard English De excidio (v1.2): all five books and the Prologue are included, with 558 chapter-and-paragraph citation units. Original English spelling and punctuation are preserved. Whole-book phrases may cross adjacent paragraphs and chapters, but stop at the Prologue’s end and remain within one book and edition. Citations open the corresponding English passage with Pollard v1.2 selected. Latin u/v and i/j equivalence does not affect English matches.'));
  return parts.join(' ');
}
function renderSuccessful(){
  const {result,model}=successful;
  items=view==='concordance'
    ?orderItems([...model.rows,...model.unhighlightedUnits],result.records)
    :orderItems([...cards,...(result.scope==='book'?model.unhighlightedUnits:[])],result.records);
  shown=0;els.results.replaceChildren();
  els.context.textContent=resultContext(result,model);els.context.hidden=!els.context.textContent;
  els.resultQuery.replaceChildren(node('span',translate('Query: ')),node('code',successful.state.query));els.resultQuery.hidden=false;
  if(items.length)renderNext();else{els.more.hidden=true;renderEmpty(result);}
  els.status.textContent=summarize(result,model);els.copy.disabled=false;
  els.download.disabled=false;updateViewButtons();
}
function changeView(nextView){
  if(!successful||view===nextView)return;
  view=nextView;renderSuccessful();saveLocation({...successful.state,view});
}
async function fetchSearchBundle(url, options) {
  const response = await fetch(url, options);
  if (!response.ok || !url.pathname.endsWith('.json.gz')) return response;
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Fetch may already have decoded a response served with Content-Encoding.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new Response(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream);
}
async function ensureCollection(){
  if(collection)return collection;
  if(!catalogPromise)catalogPromise=(async()=>{
    const response=await fetch(new URL('./catalog.a4dead9b4db5286f75f707e1970be09345a2b4c5b0a2ae2daa8916cd427e7607.json',import.meta.url),{cache:'no-cache'});
    if(!response.ok)throw new Error(translate("The text catalogue could not be loaded (HTTP {status}). Please try Search again.", {status: response.status}));
    const loaded=await response.json();
    if(!globalThis.lunr)throw new Error(translate('The search library did not load. Please reload this page.'));
    const ready=createCollection(loaded,globalThis.lunr,{baseURL:new URL('./',import.meta.url),fetchImpl:fetchSearchBundle});
    catalog=loaded;populateControls();collection=ready;
    return collection;
  })().catch(error=>{catalogPromise=null;throw error;});
  return catalogPromise;
}
async function search({writeUrl=true,fromLocation=false,example=null}={}){
  const current=++sequence;
  activeSearch?.abort();activeSearch=new AbortController();
  const signal=activeSearch.signal;
  cards=[];items=[];shown=0;successful=null;updateViewButtons();
  els.error.hidden=true;els.button.disabled=true;els.copy.disabled=true;els.download.disabled=true;els.more.hidden=true;
  els.region.setAttribute('aria-busy','true');els.results.replaceChildren();els.context.hidden=true;els.resultQuery.hidden=true;els.downloadStatus.textContent='';
  els.status.textContent=collection?translate('Searching…'):translate('Loading the text catalogue…');
  try{
    const ready=await ensureCollection();if(current!==sequence)return;
    if(fromLocation){
      els.query.value=new URLSearchParams(location.search).get('q')||defaultQuery;
      applyState(searchLocationState(location.search));
    }
    if(example){
      // Validate examples through the same work/book contract as saved links.
      applyState(searchLocationState(searchURL({query:example.query,work:example.work,book:example.book||'all',scope:example.scope||'section',fold:els.fold.checked,view},location.href).search));
    }
    updateScopeHint();
    const state={query:els.query.value.trim(),work:els.work.value,book:els.book.value,scope:els.scope.value,fold:els.fold.checked,view};
    if(!state.query){els.query.focus();els.status.textContent=translate('Enter a search expression.');return;}
    const result=await ready.search(state.query,{
      collections:selectedCollections(state).map(edition=>edition.id),books:state.book==='all'?'all':[state.book],scope:state.scope,fold:state.fold,signal,
      onProgress(progress){
        if(current!==sequence)return;
        const action=progress.stage==='searching'?translate('Searching'):translate('Loading');
        const book=catalog.books.find(b=>b.id===progress.bookId);
        const work=catalog.collections.find(c=>c.id===progress.collectionId);
        els.status.textContent=translate("{action} {book} ({current} of {total})…", {action, book: bookCitation({...work,...book}), current: Math.min(progress.completed+1,progress.total), total: progress.total});
      }
    });
    if(current!==sequence)return;
    cards=buildResultCards(result,result.records);
    const model=buildConcordance(result,result.records,{readerBase,contextWords:10});
    successful={state:Object.freeze({...state}),result,model};renderSuccessful();
    if(writeUrl)saveLocation(state);
  }catch(error){
    if(current!==sequence)return;
    els.error.textContent=errorText(error, 'The search could not be completed. Please try again.');els.error.hidden=false;
    els.status.textContent=error?.name==='QueryError'?translate('Please check the search expression.'):translate('The search could not be completed for all selected books. Check the selections and try Search again.');
    successful=null;cards=[];items=[];shown=0;
    els.results.replaceChildren();els.more.hidden=true;els.context.hidden=true;els.resultQuery.hidden=true;els.copy.disabled=true;els.download.disabled=true;updateViewButtons();
  }finally{
    if(current===sequence){els.button.disabled=false;els.region.setAttribute('aria-busy','false');}
  }
}
async function annotationSearch() {
  const unidentifiedWitness = {value: 'unidentified', label: translate('Unidentified manuscript')};
  const works = {antiquities: translate('Antiquities'), bellum: translate('Bellum Judaicum'), deh: 'De excidio'};
  const categoryNames = {textual: translate('Textual annotation'), symbolic: translate('Symbolic annotation'), untranscribable: translate('Cannot be transcribed'), unresolved: translate('Unresolved notation')};
  const params = new URLSearchParams(location.search);
  $('content').value = 'annotations';
  $('collection-description').textContent = translate('Manuscript annotations to Antiquities, Bellum Judaicum and De excidio');
  $('collection-description').hidden = false;
  $('coverage').textContent = translate('Loading the manuscript annotations…');
  $('included-text').textContent = translate('Choose Main texts or Manuscript annotations in the search controls. Annotation searches cover the recorded words and English editorial descriptions shown in the reader. Each note is evaluated separately: Boolean conditions and phrases never combine different annotations. Phrases stop at untranscribed or uncertain text and between the transcription and an editorial description. Manuscript, folio and hand information accompany each result; use the manuscript filter to choose a witness. The original notation remains available under Scholarly details in the reader. Textual locations retain the reader’s verified alignment-unit ranges for Antiquities and Bellum, and whole chapters or the Prologue for De excidio.');
  const coverageGuide = $('included-text').parentElement;
  coverageGuide.querySelector('h2').textContent = translate('Annotation coverage');
  coverageGuide.querySelectorAll('p:not(#included-text)').forEach(paragraph => {paragraph.hidden = true;});
  coverageGuide.append(node('p', translate('Results retain the recorded manuscript spelling, folio and witness-local hand numbers. CSV downloads include every matching note, its original notation and reader link, including results beyond the visible page. Untranscribed text and explanatory gap labels add no searchable words. Category labels can be selected with the Annotation type filter.')));
  root.querySelector('.eyebrow').textContent = translate('Texts and manuscript annotations');
  root.querySelector('.examples').hidden = true;
  root.querySelector('.view-switch').hidden = true;
  root.querySelector('.search-footer p').textContent = translate('Annotation searches run in your browser. Each result links to the existing annotation in the reader.');
  $('scope-hint').textContent = translate('All parts of the expression must match within one annotation. Phrases do not cross uncertain or untranscribed text.');
  root.querySelector('label[for="work"]').textContent = translate('Work');
  root.querySelector('label[for="scope"]').textContent = translate('Annotation type');
  els.scope.replaceChildren(option(translate('All annotation types'), 'all'), ...Object.entries(categoryNames).map(([value, label]) => option(label, value)));
  els.scope.value = params.get('type') || 'all';
  if (!els.scope.value) els.scope.value = 'all';
  $('manuscript-control').hidden = false;
  const manuscript = $('manuscript');
  let engine, records, matches = [], displayed = 0, completed = null;
  let request = 0;
  function fillBooks(selected = 'all') {
    const available = records.filter(record => els.work.value === 'all' || record.work === els.work.value);
    const books = [...new Map(available.map(record => [`${record.work}:${record.book}`, record])).values()];
    els.book.replaceChildren(option(translate('All books'), 'all'), ...books.map(record => option(`${works[record.work]} · ${translate('Book {number}', {number: romanBook(record.book)})}${record.book === 1 && record.work === 'deh' ? translate(' (including Prologue)') : ''}`, `${record.work}:${record.book}`)));
    els.book.value = books.some(record => `${record.work}:${record.book}` === selected) ? selected : 'all';
    const names = [...new Set(available.map(record => record.manuscript))].filter(Boolean).sort((a, b) => a.localeCompare(b));
    const choices = [option(translate('All manuscripts'), 'all'), ...names.map(name => option(name, name))];
    if (available.some(record => !record.manuscript)) {
      choices.push(option(unidentifiedWitness.label, unidentifiedWitness.value));
    }
    const previous = manuscript.value;
    manuscript.replaceChildren(...choices);
    manuscript.value = choices.some(choice => choice.value === previous) ? previous : 'all';
  }
  function resultURL(record) {
    // Unresolved source associations retain a link to the source book; no location is inferred.
    const url = new URL(record.passageTarget || `${({antiquities: 'antiquities/', bellum: 'bellum-judaicum/', deh: 'deh/'})[record.work]}?book=${record.book}`, readerBase);
    url.hash = record.id;
    if (record.passageTarget) {
      const relative = record.passageTarget.replace(/^\//u, '');
      const resolved = new URL(relative, readerBase);
      resolved.hash = record.id;
      return new URL(readerLink(resolved.href));
    }
    return new URL(readerLink(url.href));
  }
  function addHighlighted(parent, text, offset, ranges) {
    let cursor = 0;
    for (const range of mergedRanges(ranges.map(range => ({start: Math.max(0, range.start - offset), end: Math.min(text.length, range.end - offset)})), text.length)) {
      parent.append(document.createTextNode(text.slice(cursor, range.start)), node('mark', text.slice(range.start, range.end)));
      cursor = range.end;
    }
    parent.append(document.createTextNode(text.slice(cursor)));
  }
  function nextPage() {
    const end = Math.min(displayed + pageSize, matches.length);
    for (const {record, ranges} of matches.slice(displayed, end)) {
      const article = node('article', undefined, 'result-card annotation-search-result');
      const title = node('h3', undefined, 'result-title');
      title.append(link(record.citation, resultURL(record))); article.append(title);
      const text = node('p', undefined, 'annotation-search-transcription');
      if (record.category !== 'textual') text.append(node('span', `${categoryNames[record.category] || translate('Unresolved notation')}${record.displaySegments.some(segment => segment.text.trim()) ? ': ' : ''}`, 'annotation-search-editorial'));
      for (const segment of record.displaySegments) {
        const span = node('span', undefined, segment.kind === 'recorded' ? 'annotation-search-wording' : 'annotation-search-editorial');
        span.lang = segment.kind === 'recorded' ? 'la' : 'en';
        if (segment.kind === 'gap') span.textContent = segment.text;
        else addHighlighted(span, segment.text, segment.start, ranges);
        text.append(span);
      }
      if (record.readingStatus) text.append(node('span', ` (${translate(record.readingStatus)})`, 'annotation-search-editorial'));
      if (text.textContent) article.append(text);
      const manuscriptLabel = translate('Manuscript: {name}', {name: record.manuscript || unidentifiedWitness.label});
      const folio = record.folio ? ` · ${record.pagination === 'page' ? 'p.' : 'fol.'} ${record.folio}` : '';
      const hand = record.hand ? ' · ' + translate('Hand {number}', {number: record.hand}) : '';
      article.append(node('p', manuscriptLabel + folio + hand, 'result-meta'));
      if (record.abbreviated) article.append(node('p', translate('Transcription abbreviated'), 'result-meta'));
      if (record.verificationStatus !== 'verified') article.append(node('p', translate('The source association has no verified textual location.'), 'result-meta'));
      article.append(link(record.passageTarget ? translate('View annotation in reader') : translate('View source book'), resultURL(record)));
      els.results.append(article);
    }
    displayed = end; els.more.hidden = displayed >= matches.length;
  }
  async function run(writeUrl = true) {
    const current = ++request;
    completed = null; els.copy.disabled = true; els.download.disabled = true;
    els.results.replaceChildren(); els.more.hidden = true; els.error.hidden = true;
    els.downloadStatus.textContent = ''; els.region.setAttribute('aria-busy', 'true');
    try {
      if (!engine) {
        const response = await fetch(new URL('./annotations.9c7bec768900a13e3f193cad666e6132f9946a9d0a0cb833ca99bb90ee4cd9b1.bundle.json', import.meta.url), {cache: 'no-cache'});
        if (!response.ok) throw new Error(translate("The annotation index could not be loaded (HTTP {status}). Try Search again.", {status: response.status}));
        const bundle = await response.json();
        engine = createEngine(bundle, globalThis.lunr); records = engine.records;
        els.work.replaceChildren(option(translate('All annotated works'), 'all'), ...Object.entries(works).map(([value, label]) => option(label, value)));
        els.work.value = Object.hasOwn(works, params.get('work')) ? params.get('work') : 'all';
        fillBooks(params.get('book'));
        const savedManuscript = params.get('manuscript');
        const manuscriptName = savedManuscript === 'Milan BA Cimelio S.P. 11/1'
          ? 'Milan, Biblioteca Ambrosiana, Cimelio 1' : savedManuscript;
        if ([...manuscript.options].some(entry => entry.value === manuscriptName)) manuscript.value = manuscriptName;
        els.query.value = params.get('q') || '';
        els.fold.checked = params.get('fold') === '1';
        for (const select of [els.work, els.book, manuscript]) select.disabled = false;
        $('coverage').textContent = translate("{count} annotations · Antiquities, Bellum and De excidio · Original source order retained within each work", {count: number(records.length)});
      }
      const state = {q: els.query.value.trim(), work: els.work.value, book: els.book.value, type: els.scope.value, manuscript: manuscript.value, fold: els.fold.checked};
      els.resultQuery.hidden = true; els.context.hidden = true;
      const result = state.q ? engine.search(state.q, {scope: 'section', fold: state.fold})
        : {hitGroups: records.map(record => ({recordIds: [record.id], hits: []}))};
      if (current !== request) return;
      const groups = new Map(result.hitGroups.map(group => [group.recordIds[0], group]));
      matches = records.filter(record => groups.has(record.id)
        && (state.work === 'all' || record.work === state.work)
        && (state.book === 'all' || `${record.work}:${record.book}` === state.book)
        && (state.type === 'all' || record.category === state.type)
        && (state.manuscript === 'all' || (record.manuscript || unidentifiedWitness.value) === state.manuscript))
        .map(record => ({record, ranges: groups.get(record.id).hits.flatMap(hit => hit.spans)}));
      displayed = 0; nextPage();
      if (!matches.length) els.results.append(node('p', translate('No annotations match this query and these filters.')));
      els.status.textContent = translate(matches.length===1?'{count} matching annotation':'{count} matching annotations', {count: number(matches.length)});
      els.resultQuery.replaceChildren(node('span', translate('Query: ')), node('code', state.q)); els.resultQuery.hidden = !state.q;
      const url = new URL(location.href); url.search = '';
      url.searchParams.set('content', 'annotations');
      for (const key of ['q', 'work', 'book', 'type', 'manuscript']) if (state[key] && state[key] !== 'all') url.searchParams.set(key, state[key]);
      if (state.fold) url.searchParams.set('fold', '1');
      completed = {state, url, matches: [...matches]};
      els.copy.disabled = false; els.download.disabled = false;
      if (writeUrl && url.href !== location.href) history.pushState(null, '', url);
    } catch (error) {
      els.error.textContent = errorText(error, 'The annotation search could not be completed.'); els.error.hidden = false;
      els.status.textContent = translate('Annotation search could not be completed. Check the query and try again.');
    } finally { els.button.disabled = false; els.region.setAttribute('aria-busy', 'false'); }
  }
  els.form.addEventListener('submit', event => {event.preventDefault(); run();});
  els.work.addEventListener('change', () => {fillBooks(); run();});
  for (const control of [els.book, els.scope, els.fold, manuscript]) control.addEventListener('change', () => run());
  els.more.addEventListener('click', nextPage);
  els.copy.addEventListener('click', async () => {
    if (!completed) return;
    try {await navigator.clipboard.writeText(completed.url.href); els.copy.textContent = translate('Link copied');}
    catch {els.copy.textContent = translate('Copy the address bar URL');}
  });
  els.download.addEventListener('click', () => {
    if (!completed) return;
    const fields = ['query', 'work', 'book', 'citation', 'manuscript', 'siglum', 'folio', 'hand', 'category', 'text', 'original_notation', 'annotation_id', 'alignment_unit_id', 'reader_url'];
    const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const rows = completed.matches.map(({record}) => [completed.state.q, record.work, record.book, record.citation, record.manuscript, record.siglum, record.folio, record.hand, record.category, record.displaySegments.map(segment => segment.text).join(''), record.originalNotation, record.id, record.alignmentUnitId, resultURL(record).href]);
    const csv = '\uFEFF' + [fields, ...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const anchor = node('a'); anchor.href = url; anchor.download = 'latin-josephus-annotation-search.csv'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    els.downloadStatus.textContent = translate("CSV prepared: {count} annotations from all results for the displayed query.", {count: number(rows.length)});
  });
  window.addEventListener('popstate', () => location.reload());
  await run(false);
}
let contentControl = $('content');
// Older cached search HTML still receives the complete current controls.
if (!contentControl) {
  const container = node('div', undefined, 'content-option');
  const label = node('label', translate('Search in')); label.htmlFor = 'content';
  contentControl = node('select'); contentControl.id = 'content';
  contentControl.append(option(translate('Main texts'), 'texts'), option('Manuscript annotations', 'annotations'));
  container.append(label, contentControl); els.form.prepend(container);
}
if (!$('manuscript-control')) {
  const container = node('div', undefined, 'work-option'); container.id = 'manuscript-control'; container.hidden = true;
  const label = node('label', translate('Manuscript')); label.htmlFor = 'manuscript';
  const select = node('select'); select.id = 'manuscript'; select.append(option(translate('All manuscripts'), 'all'));
  container.append(label, select); root.querySelector('.options-row').append(container);
}
if (contentControl) contentControl.addEventListener('change', () => {
  const url = new URL(location.href); url.search = '';
  if (contentControl.value === 'annotations') url.searchParams.set('content', 'annotations');
  if (els.query.value.trim()) url.searchParams.set('q', els.query.value.trim());
  location.assign(url);
});
if (new URLSearchParams(location.search).get('content') === 'annotations') {
  await annotationSearch();
} else {
els.form.addEventListener('submit',event=>{event.preventDefault();search();});
els.work.addEventListener('change',()=>{populateBooks();search();});
els.book.addEventListener('change',()=>search());
els.scope.addEventListener('change',()=>{updateScopeHint();search();});
els.fold.addEventListener('change',()=>search());
els.more.addEventListener('click',renderNext);
els.passages.addEventListener('click',()=>changeView('passages'));
els.concordance.addEventListener('click',()=>changeView('concordance'));
root.querySelectorAll('[data-query]').forEach(button=>button.addEventListener('click',()=>search({example:button.dataset})));
els.copy.addEventListener('click',async()=>{if(!successful)return;try{await navigator.clipboard.writeText(successfulURL().href);els.copy.textContent=translate('Link copied');setTimeout(()=>els.copy.textContent=translate('Copy search link'),2000);}catch{els.copy.textContent=translate('Copy the address bar URL');}});
els.download.addEventListener('click',()=>{
  if(!successful)return;
  els.download.disabled=true;els.downloadStatus.textContent=translate('Preparing all results…');
  try{
    const exported=exportConcordance(successful.model,successful.result,{catalog,searchURL:successfulURL().href,exportedAt:new Date()});
    const url=URL.createObjectURL(new Blob([exported.text],{type:exported.mimeType}));
    const a=node('a');a.href=url;a.download=exported.filename;a.hidden=true;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    els.downloadStatus.textContent=exported.rowCount===0
      ?translate('CSV prepared: no matches; search settings and source coverage are included.')
      :translate(exported.rowCount===1?'CSV prepared: {count} row from all results for the displayed query.':'CSV prepared: {count} rows from all results for the displayed query.', {count: number(exported.rowCount)});
  }catch(error){
    els.downloadStatus.textContent=errorText(error, 'The CSV could not be prepared. Please try the download again.');
  }finally{
    els.download.disabled=!successful;
  }
});
window.addEventListener('popstate',()=>{
  if(successful&&catalog){
    try{
      const state=searchLocationState(location.search);
      if(['query','work','book','scope','fold'].every(key=>state[key]===successful.state[key])){
        applyState(state);renderSuccessful();return;
      }
    }catch{/* The search path below reports invalid saved links consistently. */}
  }
  search({writeUrl:false,fromLocation:true});
});
els.query.value=new URLSearchParams(location.search).get('q')||defaultQuery;
updateScopeHint();
await search({writeUrl:false,fromLocation:true});
}
