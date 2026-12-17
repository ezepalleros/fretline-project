'use strict';
// FRETLINE · Featured: una sola búsqueda manual por categoría, sin ranking inventado.
// Reutiliza las reglas de MULTI_PACKS y MultiGhLegacy; no modifica MultiCatalog ni salas.
// Solo POST /search (la misma petición que el buscador normal), sin precarga ni persistencia.
const Featured = (() => {
  const choices = Object.freeze({
    latest:{label:'Latest charts',query:'',pack:null},
    // Consulta acotada con el término del pack Mix y verificación estricta
    // por canción+artista contra el setlist local. No promete un setlist completo.
    legacy:{label:'Guitar Hero Legacy',query:MULTI_PACKS.mix.query,pack:'legacy'},
    rock:{label:'Rock',query:MULTI_PACKS.rock.query,pack:'rock'},
    metal:{label:'Metal',query:MULTI_PACKS.metal.query,pack:'metal'},
    alternative:{label:'Alternative',query:MULTI_PACKS.alternative.query,pack:'alternative'}
  });
  const cards=document.getElementById('featuredCards');
  const status=document.getElementById('featuredStatus');
  const refreshButton=document.getElementById('featuredRefresh');
  const results=new Map(); // resultados y errores: memoria de esta pestaña
  let selected='latest',cooldownUntil=0,cooldownTimer=null,inFlight=false;
  function paintButtons(){
    const remaining=Math.max(0,Math.ceil((cooldownUntil-Date.now())/1000));
    refreshButton.disabled=inFlight||remaining>0;
    refreshButton.title=remaining?I18n.t('featured.cooldownTitle',{n:remaining}):I18n.t('featured.refreshTitle');
  }
  function setStatus(message,kind=''){
    status.textContent=message;
    status.classList.toggle('is-error',kind==='error');
  }
  function valid(item,pack){
    if(!item || typeof item !== 'object' || !/^[a-f0-9]{32}$/i.test(item.md5||''))return false;
    // Como MultiCatalog, solo muestra charts compatibles con guitarra Expert.
    const counts=item.notesData?.noteCounts;
    if(!Array.isArray(counts)||!counts.some(n=>n?.instrument==='guitar'&&n?.difficulty==='expert'&&n?.count>0))return false;
    if(!Number.isFinite(item.song_length)||item.song_length<30000||item.song_length>12*60*1000)return false;
    return pack ? MULTI_PACKS[pack].match(item) : true;
  }
  function selectItems(data,pack){
    const seenMd5=new Set(),seenLegacy=new Set(),selectedItems=[];
    for(const item of data){
      if(!valid(item,pack))continue;
      const md5=item.md5.toLowerCase();
      if(seenMd5.has(md5))continue;
      if(pack==='legacy'){
        const key=MultiGhLegacy.key(item);
        if(!key||seenLegacy.has(key))continue;
        seenLegacy.add(key);
      }
      seenMd5.add(md5);
      selectedItems.push(item);
      if(selectedItems.length===8)break;
    }
    return selectedItems;
  }
  function render(list){
    ReadyPlacement.preserve(cards);
    cards.replaceChildren();
    for(const item of list){
      const article=document.createElement('article');article.className='featured-card';
      article.dataset.md5=item.md5.toLowerCase();
      const name=document.createElement('h3');name.textContent=displaySongText(item.name)||I18n.t('featured.untitled');
      const meta=document.createElement('div');meta.className='featured-meta';
      meta.textContent=[displaySongText(item.artist),item.charter?I18n.t('featured.byCharter',{charter:displaySongText(item.charter)}):''].filter(Boolean).join(' · ');
      const facts=document.createElement('div');facts.className='featured-facts';
      const time=Math.floor(item.song_length/1000);
      facts.textContent=[`${Math.floor(time/60)}:${String(time%60).padStart(2,'0')}`,displaySongText(item.genre),MultiGhLegacy.find(item)?.game].filter(Boolean).join(' · ');
      const action=document.createElement('button');action.type='button';action.className='small primary featured-play';
      action.textContent=I18n.t('featured.load');
      action.addEventListener('click',async()=>{
        if(chorusBusy())return;
        const md5=item.md5.toLowerCase();
        ReadyPlacement.select('featured',md5);
        if(state.song&&state.buffer&&state.loadedMd5===md5){
          ReadyPlacement.reveal();return;
        }
        action.disabled=true;
        action.textContent=I18n.t('featured.loadingSong');
        try{await loadChorusSong(item);}
        finally{action.textContent=I18n.t('featured.load');action.disabled=false;}
      });
      const top=document.createElement('div');top.className='featured-card-top';
      const copy=document.createElement('div');copy.className='featured-card-copy';copy.append(name,meta,facts);
      top.append(SongCovers.make(item),copy);article.append(top,action);cards.append(article);
    }
    ReadyPlacement.place();
  }
  function show(category){
    if(category!=='latest')return; // Los filtros curados se reservaron para Setlist (Stage 3B).
    selected=category;
    const result=results.get(category);
    if(!result){setStatus(I18n.t('featured.notQueried'));return;}
    if(result.kind==='loading'){
      ReadyPlacement.preserve(cards);cards.replaceChildren();
      setStatus(I18n.t('featured.loadingLatest'));
    }else if(result.kind==='error'){
      ReadyPlacement.preserve(cards);cards.replaceChildren();
      setStatus(result.message(),'error');
    }else if(!result.items.length){
      ReadyPlacement.preserve(cards);cards.replaceChildren();
      setStatus(I18n.t('featured.noExpert'));
    }else{
      setStatus('');
      render(result.items);
    }
  }
  function applyI18nFeatured(){
    paintButtons();
    if(!results.has(selected))return;
    const result=results.get(selected);
    if(result.kind==='ready')render(result.items);
    else show(selected);
  }
  async function open(category='latest',{force=false}={}){
    if(!Object.hasOwn(choices,category))return;
    if(inFlight||Date.now()<cooldownUntil)return;
    if(!force&&results.has(category)){show(category);return;}
    inFlight=true;paintButtons();
    results.set(category,{kind:'loading'});show(category);
    const {query,pack}=choices[category],cacheKey=query.toLowerCase()+'|1';
    try{
      // Actualizar debe consultar de verdad, sin leer la caché del formulario.
      let data=force?null:chorus.searchCache.get(cacheKey);
      if(!data){
        const response=await fetch('https://api.enchor.us/search',{
          method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
          body:JSON.stringify({search:query,page:1,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website'})
        });
        if(response.status===429){
          cooldownUntil=Date.now()+60000;
          clearTimeout(cooldownTimer);
          cooldownTimer=setTimeout(()=>{cooldownUntil=0;paintButtons();},60000);
          throw new Error('429');
        }
        if(!response.ok)throw new Error('HTTP '+response.status);
        data=await response.json();
        if(!data||!Array.isArray(data.data)||!Number.isFinite(data.found)||data.found<0)throw new Error('JSON');
        chorus.searchCache.set(cacheKey,data);
      }
      results.set(category,{kind:'ready',items:selectItems(data.data,pack)});
    }catch(error){
      const message=error.message==='429'
        ?()=>I18n.t('featured.error429')
        :error.message==='JSON'||error instanceof SyntaxError
          ?()=>I18n.t('featured.errorJson')
          :()=>I18n.t('featured.errorLoad',{detail:error instanceof TypeError?I18n.t('featured.offline'):error.message});
      results.set(category,{kind:'error',message});
    }finally{
      inFlight=false;paintButtons();
      if(selected===category)show(category);
    }
  }
  refreshButton.addEventListener('click',()=>{void open('latest',{force:true});});
  I18n.onChange(applyI18nFeatured);
  // Primera visita a Inicio: una sola solicitud, luego caché en memoria y sin timer de refresco.
  if(state.screen==='start')void open('latest');
  return Object.freeze({open,refresh:()=>open('latest',{force:true}),compatible:valid,applyI18nFeatured});
})();
