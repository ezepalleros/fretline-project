'use strict';
// FRETLINE · chorus.js — classic script, shared global lexical scope.
  // ========================= CHORUS ENCORE SEARCH / DOWNLOAD =========================
  // Only the two supplied endpoints are used. Caches and controllers are strictly
  // tab-local; closing the page releases the search results and .sng buffers.
  const chorus={searchCache:new Map(),packageCache:new Map(),active:null,processing:false,
    query:'',page:0,items:[],found:0,outOf:0,exhausted:false,loadingMd5:null,
    advanced:null};
  const mb=n=>(n/(1024*1024)).toFixed(1)+' MiB';
  // Igual que Featured: el error y el contador guardan su clave para repintarse
  // con I18n.onChange. El detalle técnico (HTTP, mensajes del servidor) se
  // conserva tal cual cuando no tiene clave propia. Los errores propios llevan
  // clave+vars para que el detalle compuesto se recalcule en cada repaint.
  let chorusErrorState=null,chorusCountFn=null;
  function taggedError(key,vars={}){
    const error=new Error(I18n.t(key,resolvedVars(vars)));
    error.i18nKey=key;error.i18nVars=vars;
    return error;
  }
  function errorDetail(e){
    return e&&e.i18nKey?I18n.t(e.i18nKey,resolvedVars(e.i18nVars)):String(e&&e.message||'');
  }
  // Los vars pueden ser funciones: se resuelven al pintar, no al crear el error.
  function resolvedVars(vars){
    const out={};
    for(const [key,value] of Object.entries(vars||{}))out[key]=typeof value==='function'?value():value;
    return out;
  }
  function paintChorusError(){
    const el=$('chorusError');if(!el)return;
    if(!chorusErrorState){el.textContent='';el.classList.remove('ui-inline-feedback');return;}
    const rawDetail=chorusErrorState.detail;
    const detail=chorusErrorState.detailKey
      ?I18n.t(chorusErrorState.detailKey,resolvedVars(chorusErrorState.detailVars))
      :(typeof rawDetail==='function'?rawDetail():rawDetail);
    UiFeedback.inline(el,'error',I18n.t(chorusErrorState.titleKey,chorusErrorState.vars),detail);
    if(chorusErrorState.retry){
      const retry=document.createElement('button');retry.type='button';retry.className='small ghost chorus-retry';
      retry.textContent=I18n.t('chorus.retry');retry.addEventListener('click',()=>{void searchChorus(1);});
      el.append(retry);
    }
  }
  function chorusError(message,titleKey='chorus.errorGeneric',vars={},detailKey=null,detailVars={},retry=false){
    // Un error solo-clave (mensaje vacío) también debe activarse: el detalle se
    // calcula en paintChorusError() con el idioma vigente.
    const active=!!(message||detailKey||retry);
    chorusErrorState=active?{titleKey,vars,detail:message||'',detailKey,detailVars,retry:!!retry}:null;
    paintChorusError();
  }
  function setChorusCount(fn){
    chorusCountFn=fn;
    const box=$('chorusCount');if(box)box.textContent=fn();
  }
  function applyI18nChorus(){
    paintChorusError();
    const countFn=chorusCountFn;
    if(countFn)setChorusCount(countFn);
    // Las tarjetas llevan etiquetas traducidas; repintarlas salvo que haya una
    // descarga en curso (no conviene reconstruirlas a mitad de la barra).
    // renderChorusResults() vuelve a escribir el resumen normal: restaurar el
    // contador transitorio (previousResults/pageFailed) si seguía activo.
    if(!chorusBusy()&&chorus.items.length){
      renderChorusResults();
      if(countFn)setChorusCount(countFn);
    }
  }
  I18n.onChange(applyI18nChorus);
  function chorusBusy(){return !!chorus.active||chorus.processing;}
  const SETLIST_CHORUS_ADV_FIELDS=['name','artist','album','genre','year','charter'];
  function chorusInSetlist(){
    const panel=$('chorusPanel'),slot=$('setlistChorusSlot');
    return !!(panel&&slot&&slot.contains(panel));
  }
  function setlistChorusAdvancedFilters(){
    if(!chorusInSetlist())return null;
    const filters={};
    let has=false;
    for(const key of SETLIST_CHORUS_ADV_FIELDS){
      const cap=key.charAt(0).toUpperCase()+key.slice(1);
      const value=String($(`setlistChorusAdv${cap}`)?.value||'').trim().slice(0,90);
      const exact=!!$(`setlistChorusAdv${cap}Exact`)?.checked;
      const exclude=!!$(`setlistChorusAdv${cap}Exclude`)?.checked;
      if(value||exclude){filters[key]={value,exact,exclude};has=true;}
    }
    return has?filters:null;
  }
  function setlistChorusAdvancedRequest(filters){
    const body={};
    if(!filters)return body;
    for(const key of SETLIST_CHORUS_ADV_FIELDS){
      const f=filters[key];
      if(!f)continue;
      body[key]={value:String(f.value||''),exact:!!f.exact,exclude:!!f.exclude};
    }
    return body;
  }
  function chorusAdvancedFilters(){
    // El panel Chorus principal es distinto al de Setlist; Chorus principal no tiene Exact/Exclude.
    if(chorusInSetlist())return setlistChorusAdvancedFilters();
    return null;
  }
  function chorusPrincipalQuery(query,filters){
    const parts=[String(query||'').trim()];
    if(filters){
      for(const key of ['name','artist','album','charter','genre','year']){
        const f=filters[key];
        const value=typeof f==='object'?String(f?.value||'').trim():String(f||'').trim();
        if(value&&!f?.exclude)parts.push(value);
      }
    }
    const seen=new Set(),out=[];
    for(const part of parts){
      const key=part.toLowerCase();
      if(!part||seen.has(key))continue;
      seen.add(key);out.push(part);
    }
    return out.join(' ').trim();
  }
  function syncChorusAdvancedUI(){
    const inSetlist=chorusInSetlist();
    const shared=$('chorusPanel');if(shared)shared.classList.toggle('chorus-in-setlist',inSetlist);
    const bar=$('chorusAdvancedBar'),toggle=$('chorusAdvancedToggle'),panel=$('chorusAdvancedPanel');
    if(bar)bar.hidden=true; if(toggle)toggle.hidden=true; if(panel)panel.hidden=true; // panel viejo principal desactivado en setlist; se usa setlistChorusAdvanced
    const sWrap=$('setlistChorusAdvanced'),sBar=$('setlistChorusAdvancedBar'),sToggle=$('setlistChorusAdvancedToggle'),sPanel=$('setlistChorusAdvancedPanel');
    if(sWrap)sWrap.hidden=!inSetlist;
    if(sBar)sBar.hidden=!inSetlist;
    if(sToggle)sToggle.hidden=!inSetlist;
    if(!inSetlist&&sPanel){sPanel.hidden=true;if(sToggle)sToggle.setAttribute('aria-expanded','false');}
  }
  function setChorusAdvancedOpen(open){
    if(!chorusInSetlist())open=false;
    const toggle=$('setlistChorusAdvancedToggle'),panel=$('setlistChorusAdvancedPanel');
    if(panel)panel.hidden=!open;
    if(toggle)toggle.setAttribute('aria-expanded',String(open));
  }
  function clearChorusAdvancedFilters(){
    for(const key of SETLIST_CHORUS_ADV_FIELDS){
      const cap=key.charAt(0).toUpperCase()+key.slice(1);
      const val=$(`setlistChorusAdv${cap}`),ex=$(`setlistChorusAdv${cap}Exact`),xc=$(`setlistChorusAdv${cap}Exclude`);
      if(val)val.value=''; if(ex)ex.checked=false; if(xc)xc.checked=false;
    }
  }
  function applyChorusClientFilters(items,query,filters){
    // Con /search/advanced el servidor ya aplica exact/exclude; este filtro queda como red de seguridad.
    let out=Array.isArray(items)?items.slice():[];
    const norm=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const matches=(value,filter)=>{
      const f=typeof filter==='object'?filter:{value:filter,exact:false,exclude:false};
      const n=norm(f.value); if(!n&&!f.exclude)return true;
      const hay=norm(value);
      const ok=f.exact?hay===n:hay.includes(n);
      return f.exclude?!ok:ok;
    };
    if(filters){
      if(filters.name)out=out.filter(item=>matches(item.name,filters.name));
      if(filters.artist)out=out.filter(item=>matches(item.artist,filters.artist));
      if(filters.album)out=out.filter(item=>matches(item.album,filters.album));
      if(filters.genre)out=out.filter(item=>matches(item.genre,filters.genre));
      if(filters.year)out=out.filter(item=>matches(String(item.year??item.song_year??''),filters.year));
      if(filters.charter)out=out.filter(item=>matches(item.charter,filters.charter));
    }
    const q=String(query||'').trim();
    if(q){
      const terms=norm(q).split(/\s+/).filter(Boolean);
      if(terms.length)out=out.filter(item=>{
        const hay=norm([item.name,item.artist,item.album,item.genre,item.charter,item.year].filter(Boolean).join(' '));
        return terms.every(term=>hay.includes(term));
      });
    }
    return out;
  }
  function refreshChorusButtons(){
    const busy=chorusBusy();
    const query=$('chorusQuery');if(query)query.disabled=busy;
    const submit=$('chorusSubmit');if(submit)submit.disabled=busy;
    const hasMore=!chorus.exhausted&&chorus.page>0&&(chorus.items.length<chorus.found||chorus.advanced);
    const more=$('chorusMore');if(more){more.hidden=!hasMore;more.disabled=busy;}
    for(const id of ['chorusAdvancedToggle','chorusAdvancedApply','chorusAdvancedClear','chorusAdvName','chorusAdvArtist','chorusAdvAlbum','chorusAdvGenre','chorusAdvYear','chorusAdvCharter']){
      const el=$(id);if(el)el.disabled=busy;
    }
    for(const row of document.querySelectorAll('#chorusResults .search-item, #setlistCards .search-item')){
      const button=row.querySelector('.search-load');
      if(button)button.disabled=busy||button.dataset.validMd5!=='true';
      const cancel=row.querySelector('.search-cancel');
      if(cancel){
        const downloading=row.dataset.md5===chorus.loadingMd5;
        cancel.hidden=!downloading||!chorus.active;
        cancel.disabled=!downloading||!chorus.active;
      }
    }
  }
  function friendlyHttp(response,operation){
    if(!response.ok){
      const error=response.status===429
        ?taggedError('chorus.error429')
        :taggedError('chorus.httpError',{op:()=>I18n.t(operation),status:response.status,detail:response.statusText?' '+response.statusText:''});
      error.httpStatus=response.status;
      throw error;
    }
  }

  // Chorus distingue el MD5 del chart (item.md5, para .sng) del MD5 de la
  // portada (item.albumArtMd5, para .jpg). NO intercambiar ambos identificadores.
  // Las imágenes no forman parte de la petición de búsqueda: el navegador las
  // carga en diferido y sólo se muestran cuando terminan de cargar correctamente.
  const SongCovers=(()=>{
    const cache=new Map(),missing=new Set();
    const hues=['#6f5ad9','#4655ab','#8c467d','#356979','#85445e','#776035'];
    function paint(frame,chartMd5){
      const picture=frame.querySelector('img');
      const local=cache.get(chartMd5);
      const artMd5=frame.dataset.artMd5||'';
      const localCover=frame.dataset.localCover||null;
      const remote=artMd5&&!missing.has(artMd5)?`https://files.enchor.us/${artMd5}.jpg`:null;
      // Imágenes de álbum documentadas para charts enlazados cuyo resultado de
      // Chorus no aportó albumArtMd5. El resto usa su portada de Chorus igual.
      const externals=frame.externalCoverUrls||[];
      const external=externals[Number(frame.dataset.coverIndex||0)]||null;
      const src=local||localCover||remote||external;
      if(!src){picture.hidden=true;picture.removeAttribute('src');return;}
      if(picture.getAttribute('src')!==src){
        // Mantener el IMG en el layout para que loading=lazy pueda activarse.
        // El disco seguirá visible mientras el JPG se descarga o si falla.
        picture.hidden=false;
        picture.style.opacity='0';
        picture.src=src;
      }else if(picture.complete&&picture.naturalWidth>0){
        picture.hidden=false;picture.style.opacity='1';
      }
    }
    function make(item,{tag='div'}={}){
      const md5=String(item.md5||'').toLowerCase();
      // El contrato de SearchResult de Chorus entrega albumArtMd5 en la raíz.
      // albumArt.md5 pertenece al escáner de archivos, NO a la respuesta de búsqueda.
      // Si falta portada, no se intenta descargar el hash del chart como JPG.
      const art=String(item.albumArtMd5||'').trim().toLowerCase();
      const artMd5=/^[a-f0-9]{32}$/.test(art)?art:'';
      // Ilustración local autorizada en catálogo: no inventar albumArtMd5
      // ni llamar a un servicio de terceros desde file:// o Hosting.
      const path=String(item.localCoverUrl||'');
      const localCover=/^assets\/covers\/[a-z0-9-]+\.png$/.test(path)?path:'';
      // Se admiten únicamente HTTPS de proveedores de carátulas conocidos.
      // No se supone que el MD5 de un chart sea también el hash de una portada.
      const externalCoverUrls=Array.isArray(item.coverImageUrls)?item.coverImageUrls.filter(url=>
        typeof url==='string'&&/^https:\/\/(?:images\.fanart\.tv|lastfm\.freetls\.fastly\.net|is[0-9]+-ssl\.mzstatic\.com)\/[^?#]+\.jpg$/i.test(url)).slice(0,3):[];
      const frame=document.createElement(tag);frame.className='song-art';
      frame.dataset.md5=md5;frame.dataset.artMd5=artMd5;
      frame.dataset.localCover=localCover;
      frame.externalCoverUrls=externalCoverUrls;
      const seed=[...md5].reduce((sum,c)=>sum+c.charCodeAt(0),0);
      frame.style.setProperty('--art-tint',hues[seed%hues.length]);
      const disc=document.createElement('span');disc.className='song-art-disc';disc.setAttribute('aria-hidden','true');disc.textContent='♫';
      const initials=document.createElement('span');initials.className='song-art-letter';initials.setAttribute('aria-hidden','true');
      initials.textContent=(displaySongText(item.name)||'F').charAt(0).toUpperCase();
      const img=document.createElement('img');img.alt=I18n.t('chorus.artAlt',{name:displaySongText(item.name)||I18n.t('chorus.songFallback')});
      img.loading='lazy';img.decoding='async';img.hidden=false;img.style.opacity='0';
      img.addEventListener('load',()=>{if(img.naturalWidth>0){img.hidden=false;img.style.opacity='1';}});
      img.addEventListener('error',()=>{
        const failed=img.getAttribute('src');
        if(artMd5&&failed===`https://files.enchor.us/${artMd5}.jpg`){
          missing.add(artMd5);
          paint(frame,md5);return;
        }
        const pos=externalCoverUrls.indexOf(failed);
        if(pos!==-1&&pos+1<externalCoverUrls.length){
          frame.dataset.coverIndex=String(pos+1);
          paint(frame,md5);return;
        }
        img.hidden=true;img.removeAttribute('src');
      });
      frame.append(disc,initials,img);paint(frame,md5);return frame;
    }
    function set(md5,files){
      const file=files.find(f=>/^(album|cover|folder|albumart)\.(jpg|jpeg|png|webp)$/i.test(f.name)&&f.size<=2*1024*1024);
      if(!file)return;
      const mime=/\.png$/i.test(file.name)?'image/png':/\.webp$/i.test(file.name)?'image/webp':'image/jpeg';
      const url=URL.createObjectURL(new Blob([file],{type:mime}));
      if(cache.has(md5))URL.revokeObjectURL(cache.get(md5));
      cache.set(md5,url);
      if(cache.size>16){const key=cache.keys().next().value;URL.revokeObjectURL(cache.get(key));cache.delete(key);}
      for(const frame of document.querySelectorAll('.song-art'))if(frame.dataset.md5===md5)paint(frame,md5);
    }
    addEventListener('pagehide',()=>{for(const url of cache.values())URL.revokeObjectURL(url);cache.clear();missing.clear();});
    return Object.freeze({make,set});
  })();

  function renderChorusResults(){
    syncChorusAdvancedUI();
    const container=$('chorusResults');ReadyPlacement.preserve(container);container.replaceChildren();
    for(const item of chorus.items){
      const row=document.createElement('article');row.className='search-item';
      const itemMd5=String(item.md5).toLowerCase();
      row.dataset.md5=itemMd5;
      // The entire result card itself fills from left to right on download.
      const fill=document.createElement('div');fill.className='search-download-fill';fill.setAttribute('aria-hidden','true');
      const info=document.createElement('div');info.className='search-item-info';
      const title=document.createElement('strong');title.textContent=displaySongText(item.name)||I18n.t('chorus.untitled');
      const sub=document.createElement('div');sub.className='song-sub';
      sub.textContent=[displaySongText(item.artist),displaySongText(item.album),item.charter?I18n.t('chorus.chartBy',{charter:displaySongText(item.charter)}):''].filter(Boolean).join(' · ');
      const facts=document.createElement('div');facts.className='song-facts';
      const length=Number.isFinite(item.song_length)&&item.song_length>=0
        ?`${Math.floor(item.song_length/60000)}:${String(Math.floor(item.song_length/1000)%60).padStart(2,'0')}`:'—';
      const count=item.notesData?.noteCounts;
      // Chorus reports per-tier guitar note counts, not just Expert.
      const guitarCounts=Array.isArray(count)?DIFFICULTIES.map(d=>{
        const entry=count.find(n=>n?.instrument==='guitar'&&n?.difficulty===d.toLowerCase());
        return entry&&Number.isFinite(entry.count)&&entry.count>0?`${d} ${entry.count}`:null;
      }).filter(Boolean):[];
      facts.textContent=`${length} · ${I18n.t('chorus.guitarDiff')} ${Number.isFinite(item.diff_guitar)?item.diff_guitar:'—'}`+
        (guitarCounts.length?' · '+guitarCounts.join(' · '):'')+
        (typeof item.genre==='string'&&item.genre?' · '+displaySongText(item.genre):'');
      const progressStatus=document.createElement('div');
      progressStatus.className='search-download-state';progressStatus.hidden=true;
      progressStatus.setAttribute('role','status');progressStatus.setAttribute('aria-live','polite');
      info.append(title,sub,facts,progressStatus);
      const actions=document.createElement('div');actions.className='search-item-actions';
      const button=document.createElement('button');button.className='small primary search-load';
      const ready=state.song&&state.buffer&&state.loadedMd5===itemMd5;
      button.textContent=ready?I18n.t('chorus.viewOptions'):chorus.packageCache.has(itemMd5)?I18n.t('chorus.loadCached'):I18n.t('chorus.loadSong');
      if(ready)button.title=I18n.t('chorus.optionsTitle');
      const valid=typeof item.md5==='string'&&/^[a-f0-9]{32}$/i.test(item.md5);
      button.dataset.validMd5=String(valid);button.disabled=!valid||chorusBusy();
      if(!valid)button.title=I18n.t('chorus.invalidMd5Title');
      else button.addEventListener('click',()=>{
        ReadyPlacement.select('search',itemMd5);
        if(state.song&&state.buffer&&state.loadedMd5===itemMd5)ReadyPlacement.reveal();
        else void loadChorusSong(item);
      });
      const cancel=document.createElement('button');cancel.type='button';
      cancel.className='small ghost search-cancel';cancel.textContent=I18n.t('chorus.cancel');cancel.hidden=true;
      cancel.addEventListener('click',()=>{
        if(chorus.loadingMd5===itemMd5&&chorus.active)chorus.active.abort();
      });
      actions.append(button,cancel);
      if(typeof Accounts!=='undefined'){const add=Accounts.addSongButton(item);if(add)actions.append(add);}
      row.append(fill,SongCovers.make(item),info,actions);
      addSearchLeaderboard(row,item);
      container.append(row);
    }
    setChorusCount(()=>{
      const total=Number.isFinite(chorus.found)?chorus.found:chorus.items.length;
      const shown=chorus.items.length;
      return I18n.t('chorus.countFound',{n:total.toLocaleString('en-US')})
        +(chorus.outOf>0?I18n.t('chorus.countOutOf',{n:chorus.outOf.toLocaleString('en-US')}):'')
        +' · '+I18n.t('chorus.countShown',{n:shown})
        +(chorus.advanced?I18n.t('chorus.countFiltered'):'');
    });
    ReadyPlacement.place();
    refreshChorusButtons();
  }
  async function searchChorus(page=1){
    if(chorusBusy())return;
    syncChorusAdvancedUI();
    const inSetlist=chorusInSetlist();
    const advFilters=inSetlist?chorusAdvancedFilters():null;
    const query=page===1?$('chorusQuery').value.trim():chorus.query;
    if(!query&&!advFilters){
      chorusError('','chorus.errorGeneric',{},inSetlist?'chorus.queryHintSetlist':'chorus.queryHint');
      $('chorusQuery').focus();
      return;
    }
    // No borrar los resultados anteriores hasta recibir una respuesta válida.
    // Ante un HTTP 5xx, el usuario puede seguir usando las tarjetas ya cargadas.
    const previous=page===1?{query:chorus.query,page:chorus.page,items:chorus.items,found:chorus.found,outOf:chorus.outOf,exhausted:chorus.exhausted,advanced:chorus.advanced}:null;
    if(page===1){
      chorus.query=query;chorus.advanced=advFilters?{...advFilters}:null;
      chorus.page=0;chorus.items=[];chorus.found=0;chorus.outOf=0;chorus.exhausted=false;
    }
    chorusError('');
    const countBox=$('chorusCount');countBox.classList.add('chorus-search-working');countBox.setAttribute('aria-busy','true');
    setChorusCount(()=>I18n.t('chorus.searching',{page:page>1?I18n.t('chorus.searchingPage',{n:page}):''}));
    const useAdvanced=!!chorus.advanced;
    const effectiveQuery=useAdvanced?chorusPrincipalQuery(query,chorus.advanced):query;
        const endpoint=useAdvanced?'https://api.enchor.us/search/advanced':'https://api.enchor.us/search';
    const cacheKey=JSON.stringify({q:(query||'').toLowerCase(),page,advanced:chorus.advanced,endpoint});
    try{
      let result=chorus.searchCache.get(cacheKey);
      if(!result){
        const controller=new AbortController();chorus.active=controller;refreshChorusButtons();
        try{
          const body=useAdvanced
            ?{search:query,page,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website',...setlistChorusAdvancedRequest(chorus.advanced)}
            :{search:query,page,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website'};
          const response=await fetch(endpoint,{
            method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,cache:'no-store',credentials:'omit',
            body:JSON.stringify(body)
          });
          friendlyHttp(response,'chorus.opSearch');
          result=await response.json();
          if(!result||!Array.isArray(result.data)||!Number.isFinite(result.found)||result.found<0)
            throw taggedError('chorus.unexpectedResponse');
          chorus.searchCache.set(cacheKey,result);
        }finally{chorus.active=null;}
      }
      chorus.page=page;
      const filteredData=result.data;
      chorus.found=Number.isFinite(result.found)?result.found:(useAdvanced?filteredData.length:0);
      chorus.outOf=Number.isFinite(result.out_of)?result.out_of:0;
      const seen=new Set(chorus.items.map(x=>String(x.md5).toLowerCase()));let added=0;
      for(const item of filteredData){
        if(!item||typeof item!=='object')continue;
        if(typeof item.md5==='string'&&!seen.has(item.md5.toLowerCase())){chorus.items.push(item);seen.add(item.md5.toLowerCase());added++;}
      }
      chorus.exhausted=result.data.length===0;
      renderChorusResults();
      if(!chorus.items.length){
        if(useAdvanced && result.data.length>0 && !chorus.exhausted){
          setChorusCount(()=>I18n.t('chorus.noMatchesFilteredPage'));
          chorus.exhausted=false;
        }else{
          setChorusCount(()=>I18n.t(useAdvanced?'chorus.noResultsFiltered':'chorus.noResults'));
        }
      }
    }catch(e){
      if(previous){Object.assign(chorus,previous);}
      const status=e?.httpStatus;
      const serverError=Number.isInteger(status)&&status>=500&&status<=599;
      const rateLimit=status===429;
      const detailKey=serverError?'chorus.errorServerDetail':rateLimit?'chorus.errorRateDetail':e instanceof TypeError?'chorus.errorOfflineDetail':(e?.i18nKey||null);
      const detailVars=serverError||rateLimit?{status}:(e?.i18nVars||{});
      const detail=detailKey?I18n.t(detailKey,detailVars):String(e?.message||'');
      UiFeedback.toast('error',I18n.t('chorus.searchFailedTitle'),
        serverError?I18n.t('chorus.searchFailedServer'):rateLimit?I18n.t('chorus.searchFailedRate'):I18n.t('chorus.searchFailedRetry'));
      // Reintento exclusivamente manual; nunca gastar solicitudes adicionales por un HTTP 500.
      chorusError(detail,'chorus.errorGeneric',{},detailKey,detailVars,serverError);
      if(previous?.page>0){
        setChorusCount(()=>I18n.t('chorus.previousResults',{n:previous.items.length}));
      }else if(chorus.page){
        setChorusCount(()=>I18n.t('chorus.pageFailed',{page,n:chorus.items.length}));
      }else{
        setChorusCount(()=>I18n.t('chorus.unavailable'));
      }
    }finally{
      $('chorusCount').classList.remove('chorus-search-working');$('chorusCount').removeAttribute('aria-busy');
      refreshChorusButtons();
    }
  }

  function showDownload(name,status,progress=null){
    const md5=chorus.loadingMd5;
    if(!md5)return;
    const row=[...document.querySelectorAll('#chorusResults .search-item, #setlistCards .search-item')]
      .find(el=>el.dataset.md5===md5);
    if(!row)return;
    row.classList.add('is-downloading');
    const fill=row.querySelector('.search-download-fill');
    fill.classList.toggle('indeterminate',progress===null);
    fill.style.width=progress===null?'36%':clamp(progress,0,100)+'%';
    const statusEl=row.querySelector('.search-download-state');
    statusEl.hidden=false;
    statusEl.textContent=status+(progress!==null&&progress<100?' · '+Math.round(progress)+'%':'');
    // This row stays visible while chunks arrive; everything else is in memory.
  }
  function abortChorusDownload(){ try{chorus.active?.abort();}catch{} }
  function clearSongProgress(md5){
    const row=[...document.querySelectorAll('#chorusResults .search-item, #setlistCards .search-item')].find(el=>el.dataset.md5===md5);
    if(!row)return;
    row.classList.remove('is-downloading');
    const status=row.querySelector('.search-download-state');
    if(status){status.hidden=true;status.textContent='';}
    const fill=row.querySelector('.search-download-fill');
    if(fill){fill.classList.remove('indeterminate');fill.style.width='0%';}
  }
  async function fetchSng(md5,onProgress=null){
    const controller=new AbortController();chorus.active=controller;refreshChorusButtons();
    try{
      const response=await fetch(`https://files.enchor.us/${md5}.sng`,{signal:controller.signal,cache:'no-store',credentials:'omit'});
      friendlyHttp(response,'chorus.opDownload');
      // Content-Length puede venir como lista ("123, 123") tras un proxy: se toma el primer valor.
      // Si no es un entero válido, se trata como desconocido en lugar de fallar.
      const lenHeader=response.headers.get('Content-Length');
      let total=null;
      if(lenHeader!==null){
        const n=Number(String(lenHeader).split(',')[0].trim());
        if(Number.isSafeInteger(n)&&n>=0)total=n;
      }
      if(total!==null&&total>MAX_SNG_DOWNLOAD_BYTES)
        throw taggedError('chorus.tooLarge',{n:Math.round(MAX_SNG_DOWNLOAD_BYTES/1048576)});
      // Solo se conservan chart, audio y portada: videos y archivos no usados se descartan
      // a medida que llegan, así que un paquete grande no agota la memoria.
      const reducer=createSngReducer();
      let buffer;
      if(response.body&&response.body.getReader){
        const reader=response.body.getReader();let received=0;
        while(true){
          const {done,value}=await reader.read();if(done)break;
          received+=value.byteLength;
          if(received>MAX_SNG_DOWNLOAD_BYTES){await reader.cancel();throw taggedError('chorus.exceedsLimit');}
          reducer.push(value);
          if(typeof onProgress==='function')onProgress(received,total);
          showDownload('',total
            ?I18n.t('chorus.receivedTotal',{received:mb(received),total:mb(total)})
            :I18n.t('chorus.received',{size:mb(received)}),
            total?100*received/total:null);
        }
        if(total!==null&&received!==total)throw taggedError('chorus.shortDownload');
        buffer=reducer.finish();
      }else{
        const raw=await response.arrayBuffer();
        if(raw.byteLength>MAX_SNG_DOWNLOAD_BYTES)throw taggedError('chorus.exceedsLimit');
        reducer.push(new Uint8Array(raw));
        if(typeof onProgress==='function')onProgress(raw.byteLength,raw.byteLength);
        showDownload('',I18n.t('chorus.receivedDone',{size:mb(raw.byteLength)}),100);
        buffer=reducer.finish();
      }
      if(controller.signal.aborted)throw new DOMException('Cancelled','AbortError');
      chorus.packageCache.set(md5,buffer);
      return buffer;
    }finally{chorus.active=null;refreshChorusButtons();}
  }

  function hydrateChorusItemMetadata(item,song,buffer){
    if(!item||!song||!buffer)return false;
    const counts=item.notesData?.noteCounts;
    if(!Array.isArray(counts)||!counts.some(x=>x?.instrument==='guitar'&&x?.count>0)){
      const known=DIFFICULTIES.map(level=>({
        instrument:'guitar',difficulty:level.toLowerCase(),count:song.tracks?.[level]?.length||0
      })).filter(row=>row.count>0);
      if(known.length)item.notesData={noteCounts:known};
    }
    // Después de cargar el archivo, el audio decodificado tiene prioridad
    // sobre la duración publicada de la canción en el juego. Esto también
    // corrige diferencias entre la ficha de Chorus y cada versión del SNG.
    if(Number.isFinite(buffer.duration)&&buffer.duration>0)
      item.song_length=Math.round(buffer.duration*1000);
    if(!item.charter&&song.charter)item.charter=String(song.charter).slice(0,90);
    return true;
  }

  async function loadChorusSong(item,{fromHistory=false,onProgress=null,suppressUiError=false}={}){
    const md5=typeof item?.md5==='string'?item.md5.toLowerCase():null;
    if(chorusBusy()||typeof md5!=='string'||!/^[a-f0-9]{32}$/i.test(md5))return false;
    ReadyPlacement.ensureChorus(md5);
    chorus.processing=true;chorus.loadingMd5=md5;chorusError('');
    const loadingName=displaySongText(item.name)||I18n.t('chorus.songFallback');
    const reportProgress=(stage,percent=null,extra=null)=>{
      if(typeof onProgress==='function')try{onProgress({stage,percent,...(extra||{})});}catch{}
    };
    showDownload(I18n.t('chorus.loading',{name:loadingName}),
      chorus.packageCache.has(md5)?I18n.t('chorus.cacheUse'):I18n.t('chorus.connecting'));
    reportProgress(chorus.packageCache.has(md5)?'cache':'connect',chorus.packageCache.has(md5)?100:null);
    refreshChorusButtons();
    try{
      const buffer=chorus.packageCache.get(md5)||await fetchSng(md5,(received,total)=>{
        const percent=total?100*received/total:null;
        reportProgress('download',percent,{received,total});
      });
      showDownload(I18n.t('chorus.loading',{name:loadingName}),I18n.t('chorus.unpacking'),100);
      reportProgress('unpack',100);
      // Allow the progress label to paint before CPU-heavy binary processing.
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const packageFiles=unpackSng(buffer,item);
      showDownload(I18n.t('chorus.loading',{name:loadingName}),I18n.t('chorus.decoding'),100);
      reportProgress('decode',100);
      await new Promise(resolve=>requestAnimationFrame(resolve));
      // Si el chart se seleccionó desde Setlist, preparar y jugar allí mismo:
      // no devolver al jugador a Inicio ni desenganchar el panel de opciones.
      const inSetlist=state.screen==='setlist';
      const success=await loadFiles(packageFiles.files,{fromSng:true,searchItem:item,keepScreen:inSetlist});
      if(!success)throw taggedError('chorus.chartPrepFailed');
      SongCovers.set(md5,packageFiles.files);
      // Completar metadatos ausentes a partir del SNG real, una vez cargado.
      // Sirve a cualquier entrada sin recuentos, no solo a Band Hero.
      hydrateChorusItemMetadata(item,state.song,state.buffer);
      // No redibujar la tarjeta ni desmontar las opciones de reproducción:
      // sustituir únicamente su duración por la obtenida del SNG cargado.
      if(typeof Setlist!=='undefined')Setlist.refreshLoadedMetadata(item);
      state.loadedMd5=md5;
      renderChorusResults();
      if(inSetlist)ReadyPlacement.reveal();
      return true;
    }catch(e){
      const cancelled=e?.name==='AbortError';
      if(!cancelled&&!suppressUiError)UiFeedback.toast('error',I18n.t('chorus.prepareFailedTitle'),I18n.t('chorus.prepareFailedDetail'));
      // Detalle por clave: si el Error viene de Chorus lleva su propia clave,
      // así el texto compuesto se recalcula al cambiar de idioma.
      const detailKey=cancelled?'chorus.cancelled':e instanceof TypeError?'chorus.networkFail':'chorus.loadFailed';
      const detailVars=detailKey==='chorus.loadFailed'?{detail:()=>errorDetail(e)}:{};
      if(!suppressUiError){
        chorusError('','chorus.errorGeneric',{},detailKey,detailVars);
        // Keep errors next to the search box, not below the off-screen results list.
        if(fromHistory)setLoadStatusKey('chorus.historyFailed',{detail:()=>errorDetail(e)},true);
        $('chorusError').scrollIntoView({behavior:'smooth',block:'center'});
      }
      if(suppressUiError) throw e;
      return false;
    }finally{clearSongProgress(md5);chorus.processing=false;chorus.loadingMd5=null;chorus.active=null;refreshChorusButtons();}
  }

  // Controles de búsqueda avanzada: solo visibles/activos en la vista Setlist.
  (function initChorusAdvanced(){
    const toggle=$('setlistChorusAdvancedToggle'),panel=$('setlistChorusAdvancedPanel'),apply=$('setlistChorusAdvancedApply'),clear=$('setlistChorusAdvancedClear');
    if(!toggle||!panel)return;
    toggle.addEventListener('click',()=>{ if(!chorusInSetlist())return; setChorusAdvancedOpen(panel.hidden); });
    const run=()=>{if(chorusInSetlist())void searchChorus(1);};
    apply?.addEventListener('click',run);
    clear?.addEventListener('click',()=>{
      clearChorusAdvancedFilters();
      chorus.advanced=null;
      if(chorusBusy())return;
      if(chorusInSetlist()){
        const q=String($('chorusQuery')?.value||'').trim();
        if(q||chorusAdvancedFilters()) void searchChorus(1);
        else { chorus.query=''; chorus.page=0; chorus.items=[]; chorus.found=0; chorus.outOf=0; chorus.exhausted=false; chorusError(''); renderChorusResults(); setChorusCount(()=>I18n.t('chorus.filtersCleared')); }
      }else renderChorusResults();
    });
    for(const key of SETLIST_CHORUS_ADV_FIELDS){
      const cap=key.charAt(0).toUpperCase()+key.slice(1);
      const input=$(`setlistChorusAdv${cap}`);
      input?.addEventListener('keydown',e=>{ if(e.key!=='Enter')return; e.preventDefault(); run(); });
    }
    new MutationObserver(syncChorusAdvancedUI).observe(document.body,{subtree:true,childList:true});
    syncChorusAdvancedUI();
  })();
