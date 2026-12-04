import {createMilletLoader,indexBook,lineAtoms,codepoints,canonicalIds,locationFromUrl,updateMilletUrl,flowGroups,flowSeparator,folioLabels,readingParts,readingView,chapterMappings,isMilletSourceMode} from './milletCore.js?v=20261117-millet-aligned';
import {createModernisedMilletLoader,modernisedMilletSelection,modernisedMilletAtoms} from './milletModernised.js?v=20261117-millet-aligned';
import {translationView as pollardTranslation} from './dehPollard.js?v=20261203-pollard-starts-bilingual';
import {decorateSourceLine, decorateText} from './dehPollardMarkers.js?v=20261203-pollard-labels';

const start=()=>{
  const t = (key, values) => window.ljLocale.t(key, values);
  const pane=document.getElementById('french'),toggle=document.getElementById('french-pane-select');
  if(!pane||!toggle)return;
  const loader=createMilletLoader(new URL('../data/deh-millet1556/',import.meta.url));
  const loadModernised=createModernisedMilletLoader(new URL('../data/deh-millet1556-modernised/',import.meta.url));
  let navigation=pane.dataset.dehLocation
    ?JSON.parse(pane.dataset.dehLocation)
    :{book:Number(new URL(location.href).searchParams.get('book'))||1};
  let state=locationFromUrl(location.href),data,index,manifest,generation=0,concordance;
  let modernBook,unavailableBook;
  let unitOverride=new URL(location.href).searchParams.get('millet-select')==='unit';
  const disclosures=new Set();
  toggle.checked=state.enabled;
  const el=(name,text,attrs={})=>{const e=document.createElement(name);if(text!==null)e.textContent=text;for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
  const button=(text,handler)=>{const b=el('button',text,{type:'button'});b.addEventListener('click',handler);return b;};
  const label=(text,control)=>{const l=el('label',text);l.append(' ',control);return l;};
  const disclosure=(id,title)=>{
    const d=el('details',null,{id});d.open=disclosures.has(id);
    d.append(el('summary',title));
    d.addEventListener('toggle',()=>{if(d.isConnected){if(d.open)disclosures.add(id);else disclosures.delete(id);}});
    return d;
  };
  // Keep focus on the same control when a display preference rerenders the pane.
  const rerender=()=>{const id=pane.contains(document.activeElement)?document.activeElement.id:null;render();if(id)document.getElementById(id)?.focus({preventScroll:true});};
  const writeUrl=(push=false)=>{const u=updateMilletUrl(location.href,state);u.searchParams.delete('millet-select');if(state.enabled&&unitOverride&&chapterNavigation())u.searchParams.set('millet-select','unit');if(u.href!==location.href)history[push?'pushState':'replaceState']({},'',u);};
  const chapterNavigation=()=>navigation.chapter!=null&&(navigation.level==='chapter-level'||navigation.level==='section-level'&&!navigation.num);
  const chapterSelected=()=>!unitOverride&&chapterNavigation();
  const selectedMappings=()=>chapterSelected()&&data?chapterMappings(data,navigation.chapter):index?.byCanonical.get(state.canonical)||[];
  const selectedCanonical=()=>selectedMappings().flatMap(m=>m.canonical_targets||[m.canonical]).find(c=>c.xml_id===state.canonical);
  const selectionLabel=()=>chapterSelected()?String(navigation.chapter)==='0'?t("deh_prologue"):`${['','I','II','III','IV','V'][navigation.book]}.${navigation.chapter}`:selectedCanonical()?.citation;
  const canonicalLink=c=>{
    const u=updateMilletUrl(location.href,{...state,canonical:c.xml_id});
    for(const k of ['num','niese','pollard','parallel','parallel-work','deh-source','bj-source','aj-source','view','millet-select'])u.searchParams.delete(k);
    u.searchParams.set('book',c.book);u.searchParams.set('chapter',c.chapter);u.searchParams.set('unit',c.unit);u.hash='';return u;
  };
  const markLatin=()=>{
    document.querySelectorAll('.millet-latin-target').forEach(e=>e.classList.remove('millet-latin-target'));
    if(state.alignment&&state.enabled)for(const m of selectedMappings())for(const c of m.canonical_targets||[m.canonical])if(!chapterSelected()||String(c.chapter)===String(navigation.chapter))document.getElementById(c.xml_id)?.classList.add('millet-latin-target');
  };
  const choose=(id,locate=false)=>{
    if(!index.byCanonical.has(id))return;
    unitOverride=true;state.canonical=id;writeUrl(true);rerender();
    const target=document.getElementById(id);
    if(locate&&target)target.scrollIntoView({block:'center',behavior:'smooth'});
    else if(locate){const c=selectedCanonical();if(c)document.dispatchEvent(new CustomEvent('deh-select-canonical',{detail:c}));}
  };
  async function parallels(container,c,currentGeneration){
    try{
      concordance||=fetch(new URL('../data/deh-josephus-concordance.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error(t("deh_parallel_data_missing"));return r.json();});
      const d=await concordance;if(currentGeneration!==generation)return;
      const r=d.records.find(r=>r.deh.xml_id===c.xml_id);
      if(!r){container.append(el('p',t("deh_no_parallel_unit")));return;}
      // Navigate through the established concordance, never duplicate its targets.
      const u=canonicalLink(c);u.searchParams.set('parallel',r.id);u.searchParams.set('deh-source','ussani');
      container.append(el('a',t("deh_open_parallels"),{href:u.href}));
    }catch(e){container.append(el('p',e.message));}
  }
  function renderModernisedText(view, folios, mappedIds) {
    const source=el('section',null,{id:'millet-source',class:'millet-source',lang:'fr','aria-label':t("millet_modern_text")});
    const passages=modernisedMilletSelection(modernBook,state.mode,view);
    const markers=state.mode==='running' ? navigation.pollardStarts?.modern : null;
    const included=state.fullParagraphs?null:view.included;
    const positions=included?new Map(modernBook.passages.map((passage,position)=>[passage.id,position])):null;
    const omission=()=>el('span',' … ',{lang:window.ljLocale.lang,class:'millet-reading-gap','aria-label':t("millet_unaligned")});
    let previousFolios,previousExcerpt;
    for(const passage of passages){
      const block=el('article',null,{id:`millet-modernised-${passage.id}`,'data-modernised-passage':passage.id});
      const paragraph=el(passage.heading?'div':'p',null,{'data-modernised-text':'',class:`millet-paragraph${passage.heading?' millet-role-heading':''}`});
      if(state.folios){
        const labels=passage.pages.map(page=>folios.get(page)).filter(Boolean).join(', ');
        if(labels&&labels!==previousFolios)block.append(el('span',`[${labels}]`,{class:'millet-folio-marker'}));
        previousFolios=labels;
      }
      const atoms=modernisedMilletAtoms(passage,included);
      const position=positions?.get(passage.id);
      const characters=included?codepoints(passage.text):null;
      if(included&&previousExcerpt&&(previousExcerpt.trailingOmission||position>previousExcerpt.position+1||characters.slice(0,atoms[0].start_cp).join('').trim())){
        paragraph.append(omission());
      }
      let end=0;
      for(const atom of atoms){
        if(included&&end&&atom.start_cp>end){
          // The projection can leave ordinary spaces between adjacent source intervals.
          const gap=characters.slice(end,atom.start_cp).join('');
          paragraph.append(gap.trim()?omission():document.createTextNode(gap));
        }
        end=atom.end_cp;
        if(!atom.mappings.length){
          const text=document.createTextNode(atom.text);
          paragraph.append(text);
          decorateText(text,atom.start_utf16,markers?.[passage.id]);
          continue;
        }
        const span=el('span',atom.text,{'data-mappings':atom.mappings.join(' '),class:'millet-linked'});
        if(!included&&state.alignment&&atom.mappings.some(id=>mappedIds.has(id)))span.classList.add('millet-selected');
        paragraph.append(span);
        decorateText(span.firstChild,atom.start_utf16,markers?.[passage.id]);
      }
      if(included)previousExcerpt={position,trailingOmission:characters.slice(end).join('').trim().length>0};
      block.append(paragraph);
      if(passage.notes.length){
        const notes=disclosure(`millet-notes-${passage.id}`,passage.uncertain?'Notes éditoriales · incertitude signalée':'Notes éditoriales');
        notes.lang='fr';notes.className='millet-modernised-notes';
        for(const [anchor,explanation] of passage.notes){
          const note=el('p',null);
          if(anchor)note.append(el('q',anchor),' ');
          note.append(explanation);notes.append(note);
        }
        block.append(notes);
      }
      source.append(block);
    }
    if(!passages.length)source.append(el('p',t("millet_modern_empty"),{class:'millet-empty'}));
    return source;
  }
  function render(){
    if(!data||!index)return;
    pane.replaceChildren(el('h3',modernBook?t("millet_modern_heading"):t("reader_french_millet")));
    const folios=folioLabels(data);
    const controls=el('div',null,{id:'millet-controls','aria-label':t("millet_controls")});
    const toolbar=el('div',null,{class:'millet-toolbar'});
    const edition=el('select',null,{id:'millet-edition','aria-label':t("millet_text")});
    edition.add(new Option(t("millet_original"),'original'));
    edition.add(new Option(t("millet_modern"),'modernised'));
    edition.value=modernBook?'modernised':'original';
    edition.addEventListener('change',()=>{
      unavailableBook=null;
      state.modernised=edition.value==='modernised';
      if(!state.modernised)state.fullParagraphs=false;
      if(state.modernised&&isMilletSourceMode(state.mode))state.mode='running';
      writeUrl(true);refresh();
    });
    const editionControl=label(t("millet_text"),edition);editionControl.className='millet-edition-control';toolbar.append(editionControl);
    const about=el('a',t("ui_about"),{href:window.ljLocale.url('/deh/millet-1556/').href,title:t("millet_about_label"),'aria-label':t("millet_about")});
    const settings=disclosure('millet-settings',t("ui_settings"));
    const options=el('div',null,{class:'millet-options'});settings.append(options);
    const mode=el('select',null,{id:'millet-view','aria-label':t("millet_view")});
    for(const[v,caption]of [['running',t("deh_view_current")],['book',t("millet_view_book")],['source',t("millet_view_source")],['chapter',t("millet_view_chapter")],['page',t("ui_folio")],['preliminary',t("millet_view_intro")]])mode.add(new Option(caption,v));mode.value=state.mode;
    mode.addEventListener('change',()=>{state.mode=mode.value;if(state.mode!=='running')state.fullParagraphs=false;if(isMilletSourceMode(state.mode)){state.modernised=false;unavailableBook=null;}writeUrl(true);refresh();});
    options.append(label(t("millet_display"),mode));
    const selectedPollard=navigation.pollard&&state.mode==='running';
    const chapters=data.divisions.filter(d=>d.is_native_chapter);
    if(state.mode==='chapter'){
      const menu=el('select',null,{id:'millet-chapter','aria-label':t("millet_chapter")});
      for(const d of chapters)menu.add(new Option(d.label,d.id));
      if(!chapters.some(d=>d.id===state.chapter))state.chapter=chapters[0]?.id||null;
      menu.value=state.chapter||'';menu.addEventListener('change',()=>{state.chapter=menu.value;writeUrl(true);rerender();});options.append(label(t("deh_printed_chapter"),menu));
    }
    if(state.mode==='page'){
      const pages=data.pages.map(p=>p.image_number);if(!pages.includes(Number(state.page)))state.page=String(pages[0]);
      const menu=el('select',null,{id:'millet-page','aria-label':t("millet_folio")});for(const im of pages)menu.add(new Option(folios.get(im),im));menu.value=state.page;
      const setPage=im=>{state.page=String(im);writeUrl(true);rerender();};
      menu.addEventListener('change',()=>setPage(menu.value));
      const prev=button('Previous page',()=>setPage(pages[pages.indexOf(Number(state.page))-1])),next=button('Next page',()=>setPage(pages[pages.indexOf(Number(state.page))+1]));
      prev.disabled=pages.indexOf(Number(state.page))===0;next.disabled=pages.indexOf(Number(state.page))===pages.length-1;options.append(label(t("ui_folio_label"),menu),prev,next);
    }
    const alignment=el('input',null,{type:'checkbox',id:'millet-alignment'});alignment.checked=state.alignment;
    alignment.addEventListener('change',()=>{state.alignment=alignment.checked;writeUrl(true);rerender();});
    const highlight=label(t("deh_highlight"),alignment);highlight.className='millet-highlight-control';highlight.title=t("millet_highlight");toolbar.append(highlight);
    const folioToggle=el('input',null,{type:'checkbox',id:'millet-folios'});folioToggle.checked=state.folios;
    folioToggle.addEventListener('change',()=>{state.folios=folioToggle.checked;writeUrl(true);rerender();});options.append(label(t("deh_show_folios"),folioToggle));
    if(data.book&&!selectedPollard){
      const units=el('select',null,{id:'millet-ussani','aria-label':t("deh_aligned_ussani"),title:t("deh_independent_selection")});units.add(new Option(chapterNavigation()?t("deh_whole_ussani"):t("deh_choose_correspondence"),''));
      for(const [id,records]of index.byCanonical){const c=(records[0].canonical_targets||[records[0].canonical]).find(c=>c.xml_id===id);units.add(new Option(c.citation,id));}
      units.value=state.canonical||'';units.addEventListener('change',()=>{if(units.value)choose(units.value,true);else if(chapterNavigation()){unitOverride=false;state.canonical=null;writeUrl(true);rerender();}});options.append(label(t("deh_aligned_passage"),units));
    }
    const view=readingView(data,state,chapterSelected()?{...navigation,level:'chapter-level'}:navigation,state.canonical);
    if(!selectedPollard&&modernBook&&view.included&&view.lines.length){
      const context=button(state.fullParagraphs?t("millet_aligned"):t("deh_full_context"),()=>{
        state.fullParagraphs=!state.fullParagraphs;
        writeUrl(true);rerender();
      });
      context.id='millet-context';
      context.setAttribute('aria-controls','millet-source');
      context.setAttribute('aria-expanded',String(state.fullParagraphs));
      toolbar.append(context);
    }
    const share=el('a',t("ui_link"),{id:'millet-share',href:updateMilletUrl(location.href,state).href,title:t("millet_permalink"),'aria-label':t("millet_permalink")});toolbar.append(about,settings,share);
    controls.append(toolbar);
    if(selectedPollard){
      pane.append(controls,pollardTranslation(modernBook?'modern':'millet',navigation.pollard));
      pane.dataset.milletReady=String(data.book);
      pane.dataset.milletVersion=data.version;
      pane.dataset.milletEdition=modernBook?'modernised':'original';
      writeUrl();share.href=location.href;
      return;
    }
    const status=disclosure('millet-status',t("deh_correspondence")),mm=selectedMappings(),mappedIds=new Set(mm.map(m=>m.id));status.className='millet-status';
    status.firstElementChild.title=t("millet_correspondence");
    const ll=view.lines,visibleIds=new Set(ll.map(l=>l.TEI_line_id)),all=mm.flatMap(m=>m.fragments),shown=all.filter(f=>visibleIds.has(f.line));
    if(modernBook&&view.included&&ll.length)status.append(el('p',state.fullParagraphs?t("millet_highlights"):t("millet_excerpts")));
    if(mm.length){
      const c=selectedCanonical();status.append(el('p',`Ussani ${selectionLabel()}: ${chapterSelected()?`${mm.length} sub-chapter correspondences`:mm.map(m=>m.relation).join(', ')}; ${shown.length}/${all.length} source intervals ${modernBook?'in this selection':'visible'}. Passage correspondence does not imply word-for-word identity.`));
      if(!all.length)status.append(el('p',t("millet_no_counterpart_unit")));
      if(shown.length<all.length)status.append(button(t("millet_all_spans"),()=>{state.mode='book';state.fullParagraphs=false;writeUrl(true);refresh();}));
      if(c){status.append(el('a',t('deh_read_ussani',{passage:c.citation}),{href:canonicalLink(c).href}));parallels(status,c,generation);}
      for(const m of mm){
        if(m.editorial_attention)status.append(el('p',t("millet_pending_review"),{class:'millet-attention'}));
        const evidence=el('details',null),summary=el('summary',`${chapterSelected()?`[${m.canonical.citation}] — `:''}${m.id} — ${m.certainty}`);evidence.append(summary,el('p',m.evidence_reason,{lang:'en'}));
        if(chapterSelected()){evidence.append(el('a',t('deh_read_ussani',{passage:m.canonical.citation}),{href:canonicalLink(m.canonical).href}));parallels(evidence,m.canonical,generation);}
        for(const a of data.annotations.filter(a=>a.mapping_id===m.id)){
          evidence.append(el('p',`${a.kind}: ${typeof a.original==='string'?a.original:JSON.stringify(a.original)}`));
          if(a.secondary_target){const target=[...index.byCanonical.get(a.secondary_target.xml_id)||[]][0]?.canonical;if(target)evidence.append(el('a',t('deh_secondary_target',{passage:target.citation}),{href:canonicalLink(target).href}));}
        }
        status.append(evidence);
      }
    }else status.append(el('p',t("millet_help")));
    toolbar.append(status);pane.append(controls);
    if(unavailableBook===data.book)pane.append(el('p',t("millet_modern_missing"),{class:'millet-empty',role:'status'}));
    const source=modernBook?renderModernisedText(view,folios,mappedIds):renderOriginalText(view,folios,mappedIds,mm);
    source.addEventListener('click',e=>{
      const span=e.target.closest('[data-mappings]');if(!span||!state.alignment)return;
      const targets=[...new Set(span.dataset.mappings.split(' ').flatMap(id=>canonicalIds(index.mappings.get(id))))];
      if(targets.length===1)choose(targets[0],true);
      else{const picker=el('div',null,{class:'millet-target-picker'});picker.append(el('p',t("deh_multiple_correspondences")));for(const id of targets){const m=index.byCanonical.get(id)[0],c=(m.canonical_targets||[m.canonical]).find(c=>c.xml_id===id);picker.append(button(c.citation,()=>choose(id,true)));}status.open=true;status.append(picker);}
    });
    // Interface citations remain outside exact source-line/offset nodes.
    if(mm.length){
      const citation=selectedCanonical()?.citation_label_exact||`[${selectionLabel()}]`;
      if(!modernBook&&view.included?.size===1&&mappedIds.has([...view.included][0])&&source.querySelector('.millet-paragraph'))source.querySelector('.millet-paragraph').prepend(el('span',citation,{class:'millet-passage-label'}));
      else status.firstElementChild.append(` ${citation}`);
    }
    pane.append(source);markLatin();writeUrl();share.href=location.href;
    pane.dataset.milletReady=String(data.book);pane.dataset.milletVersion=data.version;
    pane.dataset.milletEdition=modernBook?'modernised':'original';
    const hash=decodeURIComponent(location.hash.slice(1));
    if(hash.startsWith('millet1556-')||hash.startsWith('millet-modernised-')){
      let target=document.getElementById(hash);
      if(!target&&modernBook){
        const passage=modernBook.passages.find(entry=>entry.lines.includes(hash));
        if(passage)target=document.getElementById(`millet-modernised-${passage.id}`);
      }
      target?.scrollIntoView({block:'center'});
    }
    document.dispatchEvent(new CustomEvent('millet-view-rendered',{detail:{book:data.book,mode:state.mode,canonical:state.canonical,lines:ll.length,intervals:all.length,visibleIntervals:shown.length}}));
  }
  function renderOriginalText(view,folios,mappedIds,mm){
    const source=el('section',null,{id:'millet-source',class:'millet-source',lang:'fr','aria-label':t("millet_exact")}),ll=view.lines;
    const markers=state.mode==='running' ? navigation.pollardStarts?.millet : null;
    const secondary=new Map();
    for(const a of data.annotations)for(const f of a.fragments||[]){if(!secondary.has(f.line))secondary.set(f.line,[]);secondary.get(f.line).push({...f,annotation:a.id});}
    let previousPage=null,previousSourceLine=null;
    const primaryPositions=new Map(data.lines.filter(l=>l.primary).map((l,i)=>[l.TEI_line_id,i]));
    for(const group of flowGroups(ll)){
      if(group.type==='marginalia')source.append(el('p',t("millet_marginal"),{class:'millet-ancillary-label'}));
      const paragraph=el('div',null,{class:`millet-paragraph millet-role-${group.type}`});let previousLine=null;
      for(const l of group.lines){
      if(l.image_number!==previousPage){
        paragraph.append(el('span',null,{id:`millet-image-${l.image_number}`,class:'millet-page-anchor'}));
        if(state.folios)paragraph.append(el('span',`[${folios.get(l.image_number)}] `,{class:'millet-folio-marker'}));previousPage=l.image_number;
      }
      const line=el('span',null,{id:l.TEI_line_id,class:'millet-line','data-source-line':l.TEI_line_id,'data-source-image':String(l.image_number)});
      const atoms=lineAtoms(l,index.byLine.get(l.TEI_line_id)||[],secondary.get(l.TEI_line_id)||[]);
      const shownText=atoms.filter(a=>!view.included||a.mappings.some(id=>view.included.has(id))).map(a=>a.text).join('');
      const discontinuous=view.included&&previousSourceLine&&primaryPositions.get(l.TEI_line_id)>primaryPositions.get(previousSourceLine.TEI_line_id)+1;
      if(discontinuous)paragraph.append(el('span',' … ',{lang:window.ljLocale.lang,class:'millet-reading-gap','aria-label':t("deh_discontinuous")}));
      else{const separator=flowSeparator(previousLine,shownText);if(separator)paragraph.append(el('span',separator,{class:'millet-flow-separator'}));}
      for(const atom of atoms){
        const span=el('span',null,{'data-start-cp':String(atom.start_cp),'data-end-cp':String(atom.end_cp),'data-start-utf16':String(atom.start_utf16),'data-end-utf16':String(atom.end_utf16)});
        for(const part of readingParts(l.text_exact,atom.start_utf16,atom.end_utf16))if(part.hidden)span.append(el('span',part.text,{class:'millet-division-marker','aria-hidden':'true'}));else span.append(document.createTextNode(part.text));
        if(atom.mappings.length){span.dataset.mappings=atom.mappings.join(' ');span.classList.add('millet-linked');if(state.alignment&&atom.mappings.some(id=>mappedIds.has(id)))span.classList.add('millet-selected');}
        if(view.included&&!atom.mappings.some(id=>view.included.has(id)))span.classList.add('millet-outside-view');
        if(atom.annotations.length){span.dataset.annotations=atom.annotations.join(' ');span.classList.add('millet-annotated');}
        line.append(span);
      }
      if(line.textContent!==l.text_exact)throw new Error('Millet source-to-DOM reconstruction failed.');
      decorateSourceLine(line,markers?.[l.TEI_line_id],'millet-outside-view');
      paragraph.append(line);previousLine=shownText;previousSourceLine=l;
      }
      source.append(paragraph);
    }
    if(!ll.length)source.append(el('p',mm.some(m=>m.relation==='absent')?t("millet_no_counterpart"):state.mode==='page'?t("millet_blank"):t("deh_empty_selection"),{class:'millet-empty'}));
    return source;
  }
  async function refresh(){
    const focus=pane.contains(document.activeElement)?document.activeElement.id:null;
    const mine=++generation;if(!state.enabled){pane.hidden=true;pane.classList.add('hidden');markLatin();return;}
    pane.hidden=false;pane.classList.remove('hidden');pane.replaceChildren(el('h3',t("reader_french_millet")),el('p',state.modernised?t("millet_load_modern"):t("millet_load"),{role:'status'}));
    // Wait for the Ussani selection before showing any text in the aligned view.
    if(state.modernised&&state.mode==='running'&&!navigation.level)return;
    try{
      manifest=await loader.manifest();const loaded=await loader.book(state.mode==='preliminary'?0:navigation.book);if(mine!==generation)return;
      let modern=null,unavailable=false;
      if(state.modernised){
        try{modern=await loadModernised(loaded.book,loaded.version);}
        catch{unavailable=true;}
      }
      if(mine!==generation)return;
      modernBook=modern;
      // Keep the fallback notice if synchronising with Latin rerenders the same book.
      if(unavailable){state.modernised=false;state.fullParagraphs=false;unavailableBook=loaded.book;}
      else if(modern||unavailableBook!==loaded.book)unavailableBook=null;
      data=loaded;index=indexBook(data);
      if(chapterSelected())state.canonical=null;
      else if(navigation.num&&data.book!==0&&!(unitOverride&&chapterNavigation()))state.canonical=`latin-deh${navigation.book}-num${navigation.num}`;
      if(state.canonical&&!index.byCanonical.has(state.canonical)&&data.book!==0)state.canonical=null;
      if(navigation.level==='chapter-level'&&selectedCanonical()&&String(selectedCanonical().chapter)!==String(navigation.chapter))state.canonical=null;
      render();if(focus)document.getElementById(focus)?.focus({preventScroll:true});
    }catch(e){if(mine!==generation)return;pane.replaceChildren(el('h3',t("reader_french_millet")),el('p',t('deh_load_witness_error'),{role:'alert'}));}
  }
  toggle.addEventListener('change',()=>{state.enabled=toggle.checked;if(!state.enabled){state.modernised=false;state.fullParagraphs=false;unavailableBook=null;}writeUrl(true);refresh();});
  document.addEventListener('deh-view-rendered',e=>{if(navigation.level&&['book','chapter','num','level'].some(k=>String(navigation[k])!==String(e.detail[k])))unitOverride=false;navigation=e.detail;state.enabled=toggle.checked;refresh();});
  document.getElementById('latin').addEventListener('click',e=>{if(!state.enabled)return;const p=e.target.closest('tei-p[id^="latin-deh"]');if(p)choose(p.id);});
  window.addEventListener('popstate',()=>{state=locationFromUrl(location.href);unavailableBook=null;unitOverride=new URL(location.href).searchParams.get('millet-select')==='unit';toggle.checked=state.enabled;navigation={book:Number(new URL(location.href).searchParams.get('book'))||1};refresh();});
  if(state.enabled)refresh();
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
