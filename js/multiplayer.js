'use strict';
// FRETLINE online rooms · Firebase Realtime Database REST + SSE.
// All chart timing/judgement remains in the existing local gameplay engine.
const Multiplayer=(()=>{
  const session={code:'',uid:'',slot:'',room:null,stream:null,poll:null,heartbeat:null,refreshTimer:null,startTimer:null,activeRound:0,submitted:new Set(),busy:false,starting:false,reading:false,rerun:false,hosting:false,publicRoomSize:-1,lastError:'',lastNoticeSpec:null,lastNoticeKind:'info',pageBusy:false,preparingKey:'',preparingBusy:false,prepareFailedKey:'',autoStartBusy:false,autoNextTimer:null,autoNextKey:'',lastPhase:'',lastRound:0,liveTimer:null,liveBusy:false,liveSentRound:0,liveSentScore:-1,scoreCeiling:0,scoreCeilingKey:'',voteBusy:false,pendingChoice:'',phaseNoticeKey:'',downloadDetail:'',downloadDetailSpec:null,downloadStamp:0,backgroundTick:null,resultSubmitBusy:false,resultSubmitError:'',resultSubmitErrorSpec:null,maintenanceBusy:false,maintenanceAt:0,knownPlayers:null,departed:[],battleLink:null,battleEndedRound:0,battleFinishBusy:false,battleOpponentLost:false,battleSummary:null,battleLastMeter:-1,packPicker:null,packs:['mix'],customListId:''};
  // Defense in depth: never let Firebase/SSE keys reach the prototype chain.
  const BLOCKED_KEYS=new Set(['__proto__','constructor','prototype']);
  const hasBlockedKey=parts=>parts.some(part=>BLOCKED_KEYS.has(part));
  function safeAssign(target,source){
    for(const key of Object.keys(source||{})){
      if(BLOCKED_KEYS.has(key))continue;
      target[key]=source[key];
    }
    return target;
  }
  const byId=id=>document.getElementById(id);
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const LIVE_UPDATE_MS=350;
  let roomGeneration=0,roomRevision=0,reconcileTimer=null,streamOpening=false,streamAuthRevoked=false,lastLiveWrite=-Infinity;
  const OFFLINE_AFTER_MS=75000; // Security rules permit host removal after 65 seconds.
  const SLOW_CONNECTION_MS=35000;
  const t=(key,vars)=>{
    if(!vars)return typeof I18n!=='undefined'?I18n.t(key):key;
    const resolved={};for(const [k,v] of Object.entries(vars))resolved[k]=typeof v==='function'?v():v;
    return typeof I18n!=='undefined'?I18n.t(key,resolved):key;
  };
  const spec=(key,vars={},kind)=>kind?{key,vars,kind}:{key,vars};
  const note=(key,vars={},kind='info')=>spec(key,vars,kind);
  function varsOf(vars){
    const out={};
    for(const [k,v] of Object.entries(vars||{}))out[k]=typeof v==='function'?v():v;
    return out;
  }
  function resolve(s){
    if(!s)return '';
    if(typeof s==='function')return resolve(s());
    if(typeof s==='string')return s;
    return t(s.key,varsOf(s.vars));
  }
  function setDownloadDetail(key,vars={}){
    session.downloadDetailSpec=key?spec(key,vars):null;
    session.downloadDetail=session.downloadDetailSpec?resolve(session.downloadDetailSpec):'';
    return session.downloadDetail;
  }
  function errorSpec(e){
    if(e&&e.i18nSpec)return e.i18nSpec;
    if(e&&e.key&&e.vars)return spec(e.key,e.vars,e.kind||'error');
    if(e&&e.i18nKey)return spec(e.i18nKey,e.i18nVars||{},'error');
    const message=String(e?.message||e||'');
    if(/HTTP 429/i.test(message))return spec('multi.error.rate',{detail:()=>message},'error');
    if(/HTTP (?:401|403)|Permission denied/i.test(message))return spec('multi.error.unauthorized',{detail:()=>message},'error');
    if(/Failed to fetch|NetworkError|network request/i.test(message))return spec('multi.error.offline',{detail:()=>message},'error');
    return spec('multi.error.generic',{detail:()=>message},'error');
  }
  function makeError(key,vars,technical){
    const s=spec(key,vars,'error');const error=Error(technical||resolve(s));
    error.i18nSpec=s;error.i18nKey=key;error.i18nVars=vars||{};
    return error;
  }
  const statuses={
    get lobby(){return t('multi.status.lobby');},get voting(){return t('multi.status.voting');},
    get preparing(){return t('multi.status.preparing');},get playing(){return t('multi.status.playing');},
    get roundResults(){return t('multi.status.roundResults');},get finished(){return t('multi.status.finished');},
    get closed(){return t('multi.status.closed');}
  };
  const validCode=s=>/^[A-HJ-NP-Z2-9]{7}$/.test(s||'');
  const AUTH=async(forceRefresh=false)=>{
    if(!firebaseReady())throw makeError('multi.error.firebaseNotConfigured',{},'Firebase is not configured.');
    return leaderboardAuth(forceRefresh);
  };
  const db=()=>firebaseDatabaseURL();
  const path=(code,part='')=>`/rooms/${code}${part?'/'+part:''}.json`;
  const cleanName=s=>leaderboardNickname(s)||t('multi.guest');
  function currentDifficulty(){return byId('multiDifficulty')?.value||'Expert';}
  function difficultyText(difficulty){
    const key={Easy:'difficulty.easy',Medium:'difficulty.medium',Hard:'difficulty.hard',Expert:'difficulty.expert'}[difficulty];
    return key?t(key):String(difficulty||'');
  }
  function listLabel(id){const rec=typeof Accounts!=='undefined'&&Accounts.getList?Accounts.getList(id):null;return rec?String(rec.title||t('multi.customList')):t('multi.customList');}
  function packLabel(pack,listId){
    if(pack==='custom')return listId?`${t('multi.customList')} · ${listLabel(listId)}`:t('multi.customList');
    const quickKey={mix:'multi.packMix',rock:'multi.packRock',metal:'multi.packMetal',alternative:'multi.packAlternative',legacy:'multi.packLegacy'}[String(pack||'')];
    if(quickKey&&typeof I18n!=='undefined'&&typeof I18n.t==='function'){
      const translated=I18n.t(quickKey);
      if(translated&&translated!==quickKey)return translated;
    }
    if(typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.label==='function')return MultiCatalog.label(pack);
    const opt=[...(byId('multiPack')?.options||[])].find(o=>o.value===String(pack||''));
    return opt?opt.textContent:(MULTI_PACKS[pack]?.label||String(pack||''));
  }
  function roomPackLabel(packs,customListId){
    const raw=(Array.isArray(packs)?packs:[packs]).filter(Boolean);
    const list=raw.filter(token=>token!=='custom');
    const total=list.length+(customListId?1:0);
    if(total>1)return t('multi.packPicker.multiCount',{n:()=>total});
    if(customListId)return `${t('multi.customList')} · ${listLabel(customListId)}`;
    const pack=list[0]||(raw.includes('custom')?'custom':'mix');
    if(pack==='custom')return t('multi.customList');
    try{
      if(typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.label==='function')return MultiCatalog.label(pack)||pack;
    }catch(_){}
    return MULTI_PACKS[pack]?.label||pack;
  }
  function packCount(pack,listId,difficulty){
    if(pack==='custom'){
      const rec=typeof Accounts!=='undefined'&&Accounts.getList?Accounts.getList(listId):null;
      return typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.listPool==='function'?MultiCatalog.listPool(rec,difficulty).length:Object.keys(rec?.songs||{}).length;
    }
    if(typeof MultiCatalog==='undefined'||!MultiCatalog||typeof MultiCatalog.count!=='function')return null;
    const n=MultiCatalog.count(pack,difficulty);
    return typeof n==='number'?n:null;
  }
  function packsFromMeta(meta){
    const primary=String(meta&&meta.pack||'');
    const map=meta&&meta.packs;
    if(map&&typeof map==='object'&&!Array.isArray(map)){
      const keys=Object.keys(map).filter(key=>map[key]===true||map[key]===1||map[key]==='true');
      if(keys.length){
        // meta.pack is the primary token; RTDB keys come back sorted, so move
        // it to the front to keep labels and public listings stable.
        if(primary&&keys.includes(primary))return [primary,...keys.filter(key=>key!==primary)];
        return keys;
      }
    }
    return primary?[primary]:['mix'];
  }
  function packsToMeta(packs){
    const out={};
    for(const token of Array.isArray(packs)?packs:[]){
      const key=String(token||'');
      if(key)out[key]=true;
    }
    return out;
  }
  function selectionFromMeta(meta){
    const packs=packsFromMeta(meta).filter(token=>token!=='custom');
    return {packs,customListId:String(meta&&meta.customListId||'')};
  }
  function isCustomToken(token){return String(token||'').startsWith('custom:');}
  function customTokenId(token){return isCustomToken(token)?String(token).slice('custom:'.length):'';}
  function maxPacks(){
    return typeof MultiCatalog!=='undefined'&&MultiCatalog&&Number.isFinite(MultiCatalog.MAX_MULTI_PACKS)?MultiCatalog.MAX_MULTI_PACKS:8;
  }
  function minPackSongs(){
    return typeof MultiCatalog!=='undefined'&&MultiCatalog&&Number.isFinite(MultiCatalog.MIN_PACK_SONGS)?MultiCatalog.MIN_PACK_SONGS:10;
  }
  function sanitizePackList(packs,difficulty,fallback=true){
    try{
      if(typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.sanitizePacks==='function')
        return MultiCatalog.sanitizePacks(packs,difficulty,undefined,fallback);
    }catch(_){/* A catalog failure must not block the form. */}
    const list=(Array.isArray(packs)?packs:[]).filter(Boolean);
    return list.length?list.slice(0,maxPacks()):(fallback?['mix']:[]);
  }
  function validCustomList(customListId,difficulty){
    const id=String(customListId||'');
    if(!id)return '';
    const n=packCount('custom',id,difficulty);
    return typeof n==='number'&&n>=minPackSongs()?id:'';
  }
  function resolveSelection(packs,customListId,difficulty){
    const custom=validCustomList(customListId,difficulty);
    const safe=sanitizePackList(packs,difficulty,!custom);
    // Keep explicit non-custom selections even when local counts are unknown.
    // sanitizePackList() returns [] only when the selection was explicit but invalid.
    if(!safe.length && custom)return {packs:[],customListId:custom};
    if(!safe.length && !custom){
      const explicit=(Array.isArray(packs)?packs:[packs]).map(token=>String(token||'')).filter(token=>token&&token!=='custom');
      if(explicit.length)return {packs:[...new Set(explicit)].slice(0,maxPacks()),customListId:''};
      return {packs:['mix'],customListId:''};
    }
    return {packs:safe,customListId:custom};
  }
  function selectionMeta(selection){
    const packs=selection?.packs||[];
    return {pack:selection?.customListId?'custom':(packs[0]||'mix'),
      customListId:selection?.customListId||null,
      packs:packs.length?packsToMeta(packs):null};
  }
  function totalSelection(packs,customListId){
    return (Array.isArray(packs)?packs.length:0)+(customListId?1:0);
  }
  function packsSummary(packs,customListId){
    const names=(Array.isArray(packs)?packs:[]).map(token=>packLabel(token,''));
    if(customListId)names.push(listLabel(customListId));
    const shown=names.slice(0,2);
    const extra=names.length-shown.length;
    return shown.join(' · ')+(extra>0?` +${extra}`:'');
  }
  function seenEntries(packs,items){
    const tokens=(Array.isArray(packs)?packs:[packs]).filter(Boolean);
    const out=new Map();
    for(const item of items||[]){
      const md5=String(item?.md5||'');
      if(md5)out.set(md5,true);
      for(const token of tokens){
        const extra=typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.extraSeenKeys==='function'?MultiCatalog.extraSeenKeys(token,item):[];
        for(const key of extra||[]){if(key)out.set(key,true);}
      }
    }
    return [...out.entries()];
  }
  function setPackArt(container,{cover,image,token,label}){
    if(!container)return;
    container.replaceChildren();
    const badgeEl=()=>{
      const badge=document.createElement('span');badge.className='multi-pack-art-badge';
      const tkn=String(token||'');
      const quick=['mix','rock','metal','alternative','legacy'].includes(tkn);
      badge.textContent=quick?'♪':tkn==='game_all'?'★':(tkn.startsWith('genre_')||tkn==='custom')?'≡':(String(label||'♪').trim().charAt(0).toUpperCase()||'♪');
      return badge;
    };
    if(cover||image){
      const img=document.createElement('img');
      img.src=cover?`assets/covers/${cover}`:image;
      img.alt='';img.loading='lazy';img.className='multi-pack-art-img';
      if(!cover)img.referrerPolicy='no-referrer';
      img.addEventListener('error',()=>container.replaceChildren(badgeEl()),{once:true});
      container.append(img);return;
    }
    container.append(badgeEl());
  }
  function gameSourceMeta(pack){
    if(typeof MultiCatalog==='undefined'||!MultiCatalog||typeof MultiCatalog.groups!=='function')return null;
    try{const g=MultiCatalog.groups();return (g.games||[]).find(x=>x.token===pack)||null;}catch(_){return null;}
  }
  function bandMeta(pack){
    if(!String(pack||'').startsWith('band_'))return null;
    const slug=pack.slice(5);
    const band=typeof BandChorusMatchesCatalog!=='undefined'&&BandChorusMatchesCatalog?BandChorusMatchesCatalog[slug]:null;
    const name=band?.name||slug;
    const image=typeof BandImagesCatalog!=='undefined'&&BandImagesCatalog?BandImagesCatalog[name]||'':'';
    return {token:pack,label:name,image};
  }
  function artForPack(pack){
    const game=gameSourceMeta(pack);
    if(game)return {cover:game.cover||'',image:'',label:game.label||pack};
    const band=bandMeta(pack);
    if(band)return {cover:'',image:band.image||'',label:band.label||pack};
    return {cover:'',image:'',label:packLabel(pack,'')};
  }
  function packMetaText(pack,listId,difficulty){
    const count=packCount(pack,listId,difficulty);
    const isLocal=typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.isLocalPack==='function'&&MultiCatalog.isLocalPack(pack);
    if(pack==='custom'||isLocal)return t('multi.packPicker.songs',{n:()=>count||0});
    return t('multi.packPicker.chorus');
  }
  function paintPackButton(button,{packs,customListId,difficulty}){
    if(!button)return;
    const list=(Array.isArray(packs)?packs:[]).map(token=>String(token||'')).filter(Boolean);
    const hasCustom=!!customListId;
    const total=list.length+(hasCustom?1:0);
    const multiple=total>1;
    const primary=list[0]||(hasCustom?'custom':'mix');
    let name;
    if(multiple)name=t('multi.packPicker.multiCount',{n:()=>total});
    else if(hasCustom)name=listLabel(customListId);
    else name=packLabel(primary,'');
    const detail=multiple?packsSummary(list,customListId):
      hasCustom?packMetaText('custom',customListId,difficulty):packMetaText(primary,'',difficulty);
    const art=document.createElement('span');art.className='multi-pack-trigger-art';
    const artInfo=artForPack(primary);
    setPackArt(art,{cover:artInfo.cover,image:artInfo.image,token:primary,label:name});
    const text=document.createElement('span');text.className='multi-pack-trigger-text';
    text.append(elText('strong',name),elText('small',detail));
    const chevron=elText('span','▾','multi-pack-trigger-chevron');chevron.setAttribute('aria-hidden','true');
    button.replaceChildren(art,text,chevron);
    button.classList.remove('is-warning');
    button.title='';
    button.setAttribute('aria-expanded',session.packPicker?.open?'true':'false');
  }
  function renderPackTrigger(){
    const packEl=byId('multiPack');
    const packs=session.packs||[];
    const hasSelection=packs.length>0||!!session.customListId;
    paintPackButton(byId('multiPackButton'),{
      packs:hasSelection?packs:[packEl?.value||'mix'],
      customListId:session.customListId||'',
      difficulty:currentDifficulty()});
  }
  function setPackValue(pack){
    const select=byId('multiPack');if(!select)return;
    let option=[...select.options].find(o=>o.value===pack);
    if(!option){
      option=document.createElement('option');option.value=pack;select.append(option);
    }
    option.textContent=packLabel(pack,'');
    select.value=pack;
  }
  function setPacks(packs,difficulty,customListId=''){
    const safe=resolveSelection(packs,customListId,difficulty||currentDifficulty());
    session.packs=safe.packs;
    session.customListId=safe.customListId;
    setPackValue(safe.customListId?'custom':(safe.packs[0]||'mix'));
    updatePacks();
  }
  function updatePacks(){
    renderPackTrigger();
  }
  function packSearchText(value){
    return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  }
  function packOptionSets(difficulty=currentDifficulty()){
    const groups=(()=>{
      try{
        if(typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.pickerGroups==='function')
          return MultiCatalog.pickerGroups(difficulty);
        if(typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.groups==='function')
          return MultiCatalog.groups();
        return null;
      }catch(_){return null;}
    })();
    const sets=[];
    const quick=groups&&Array.isArray(groups.quick)&&groups.quick.length?groups.quick:['mix','rock','metal','alternative','legacy'];
    sets.push({key:'quick',title:t('multi.packPicker.groupQuick'),cards:quick.map(token=>({
      token,label:packLabel(token,''),meta:t('multi.packPicker.chorus'),art:artForPack(token)
    }))});
    if(groups&&Array.isArray(groups.games)&&groups.games.length){
      sets.push({key:'games',title:t('multi.packPicker.groupGames'),cards:groups.games.map(game=>{
        const n=typeof game.count==='number'?game.count:packCount(game.token,'',difficulty);
        return {token:game.token,label:game.label||packLabel(game.token,''),
          meta:t('multi.packPicker.songs',{n:()=>n||0}),art:{cover:game.cover||'',label:game.label},
          disabled:typeof n==='number'&&n<4};
      })});
    }
    if(groups&&Array.isArray(groups.bands)&&groups.bands.length){
      sets.push({key:'bands',title:t('multi.packPicker.groupBands'),cards:groups.bands.map(band=>{
        const n=typeof band.count==='number'?band.count:packCount(band.token,'',difficulty);
        return {token:band.token,label:band.label,
          meta:t('multi.packPicker.songs',{n:()=>n||0}),art:{image:band.image||'',label:band.label},
          disabled:typeof n==='number'&&n<4};
      })});
    }
    if(groups&&Array.isArray(groups.genres)&&groups.genres.length){
      sets.push({key:'genres',title:t('multi.packPicker.groupGenres'),categories:groups.genres.map(category=>({
        id:category.id,label:category.label,
        cards:(category.subs||[]).map(sub=>{
          const n=typeof sub.count==='number'?sub.count:packCount(sub.token,'',difficulty);
          return {token:sub.token,label:sub.label,chip:true,
            meta:t('multi.packPicker.songs',{n:()=>n||0}),art:{label:category.label},
            disabled:typeof n==='number'&&n<4};
        })
      }))});
    }
    let personal=[];
    try{
      if(typeof Accounts!=='undefined'&&Accounts&&typeof Accounts.registered==='function'&&Accounts.registered()&&
        typeof Accounts.lists==='function')personal=Accounts.lists()||[];
    }catch(_){personal=[];}
    if(personal.length){
      sets.push({key:'lists',title:t('multi.packPicker.groupLists'),cards:personal.map(([id,rec])=>{
        const n=packCount('custom',id,difficulty);
        return {token:`custom:${id}`,listId:id,label:String(rec?.title||t('multi.customList')),
          meta:t('multi.packPicker.songs',{n:()=>n||0}),art:{label:String(rec?.title||'')},
          disabled:typeof n==='number'&&n<minPackSongs()};
      })});
    }
    return sets;
  }
  function packCardEl(card,{}={}){
    const button=document.createElement('button');
    button.type='button';
    button.className='pack-card'+(card.chip?' pack-card-chip':'');
    button.dataset.token=card.token;
    button.dataset.search=packSearchText([card.label,card.token,card.meta].join(' '));
    const state=session.packPicker;
    const selected=!!(state&&state.selected&&state.selected.has(card.token));
    const atMax=!!(state&&state.selected&&state.selected.size>=maxPacks());
    button.setAttribute('aria-pressed',String(selected));
    button.disabled=!!card.disabled||(atMax&&!selected);
    if(card.disabled)button.title=t('multi.packPicker.minSongs',{n:()=>minPackSongs(),
      difficulty:()=>difficultyText(state?.difficulty||currentDifficulty())});
    const art=document.createElement('span');art.className='pack-card-art';
    setPackArt(art,{cover:card.art?.cover,image:card.art?.image,
      token:card.listId?'custom':card.token,label:card.art?.label||card.label});
    const text=document.createElement('span');text.className='pack-card-text';
    text.append(elText('strong',card.label),elText('small',card.meta));
    button.append(art,text);
    if(selected){
      const check=elText('span','✓','pack-card-state');
      check.setAttribute('aria-hidden','true');
      button.append(check);
    }
    button.addEventListener('click',()=>{
      if(button.disabled)return;
      togglePackSelection(card.token);
    });
    return button;
  }
  function togglePackSelection(token){
    const state=session.packPicker;
    if(!state||!state.selected||!token)return;
    if(state.selected.has(token))state.selected.delete(token);
    else{
      if(state.selected.size>=maxPacks())return;
      // A personal playlist occupies a single slot; choosing another one
      // replaces it instead of mixing two private lists.
      if(isCustomToken(token))for(const item of [...state.selected])if(isCustomToken(item))state.selected.delete(item);
      state.selected.add(token);
    }
    renderPackResults();
    renderPackSelection();
  }
  function renderPackSelection(){
    const state=session.packPicker;
    const summary=byId('multiPackSelectionSummary'),clear=byId('multiPackClear'),confirm=byId('multiPackConfirm');
    const n=state&&state.selected?state.selected.size:0;
    const max=maxPacks();
    let text=t('multi.packPicker.noneSelected');
    if(n>0){
      text=t('multi.packPicker.selectionSummary',{n:()=>n});
      if(n>=max)text+=' · '+t('multi.packPicker.maxSelected',{n:()=>max});
    }
    if(summary)summary.textContent=text;
    if(clear)clear.disabled=n===0;
    if(confirm)confirm.disabled=n===0||n>max;
  }
  function clearPackSelection(){
    const state=session.packPicker;
    if(!state||!state.selected)return;
    state.selected.clear();
    renderPackResults();
    renderPackSelection();
  }
  function confirmPackSelection(){
    const state=session.packPicker;
    if(!state||!state.selected)return;
    const tokens=[...state.selected];
    if(!tokens.length)return;
    const packs=tokens.filter(token=>!isCustomToken(token));
    const customToken=tokens.find(isCustomToken);
    const customListId=customToken?customTokenId(customToken):'';
    const onSelect=state.onSelect;
    closePackPicker({focus:false});
    if(typeof onSelect==='function')onSelect({packs,customListId});
  }
  function renderPackResults(){
    const results=byId('multiPackResults'),state=session.packPicker;
    if(!results||!state)return;
    const filter=packSearchText(state.filter);
    const difficulty=state.difficulty||currentDifficulty();
    results.replaceChildren();
    let visible=0;
    for(const set of packOptionSets(difficulty)){
      const section=document.createElement('section');section.className='pack-group';section.dataset.group=set.key;
      const heading=elText('h3',set.title);
      const grid=elText('div','','pack-grid');
      let setVisible=0;
      const groups=set.categories?set.categories.map(category=>{
        const details=document.createElement('details');details.className='pack-genre';details.open=true;
        const summary=elText('summary',category.label);
        const body=elText('div','','pack-grid');
        let matches=0;
        for(const card of category.cards){
          const cardEl=packCardEl(card);
          if(filter&&!cardEl.dataset.search.includes(filter))continue;
          body.append(cardEl);matches++;
        }
        setVisible+=matches;
        if(!matches)return null;
        details.append(summary,body);
        return details;
      }).filter(Boolean):null;
      if(groups){
        if(!setVisible){continue;}
        grid.append(...groups);
      }else{
        for(const card of set.cards||[]){
          const cardEl=packCardEl(card);
          if(filter&&!cardEl.dataset.search.includes(filter))continue;
          grid.append(cardEl);setVisible++;
        }
        if(!setVisible)continue;
      }
      visible+=setVisible;
      section.append(heading,grid);
      results.append(section);
    }
    const empty=byId('multiPackEmpty');
    if(empty)empty.hidden=visible>0;
  }
  function renderPackPicker(){if(session.packPicker&&session.packPicker.open){renderPackResults();renderPackSelection();}}
  let packPickerLoad=null;
  function openPackPicker(options={}){
    if(typeof CatalogLoader!=='undefined'&&!CatalogLoader.libraryReady()){
      if(packPickerLoad)return;
      const origin=state.screen;
      packPickerLoad=CatalogLoader.loadLibrary().then(()=>{
        if(state.screen===origin)openPackPicker(options);
      },()=>notice(note('setlist.status.catalogLoadFailed',{},'error'),true)).finally(()=>{packPickerLoad=null;});
      return;
    }
    const {packs,customListId='',onSelect,trigger,difficulty}=options;
    const modal=byId('multiPackModal');if(!modal)return;
    const diff=difficulty||currentDifficulty();
    const publicPacks=Array.isArray(packs)?packs:[];
    const safePublic=sanitizePackList(publicPacks,diff,!customListId);
    const selected=new Set(safePublic);
    if(customListId)selected.add(`custom:${customListId}`);
    session.packPicker={open:true,onSelect:typeof onSelect==='function'?onSelect:null,filter:'',
      selected,snapshot:[...selected],difficulty:diff,
      trigger:trigger||document.activeElement||null};
    const search=byId('multiPackSearch');if(search)search.value='';
    modal.hidden=false;
    renderPackTrigger();
    renderPackResults();
    renderPackSelection();
    // Deferring focus avoids a browser "click -> focus moves" sequence that can
    // close the just-opened modal on some click paths (mousedown/focus/click).
    setTimeout(()=>{if(session.packPicker?.open&&search&&typeof search.focus==='function')search.focus();},0);
  }
  function closePackPicker({focus=true}={}){
    const modal=byId('multiPackModal');if(modal)modal.hidden=true;
    const trigger=session.packPicker&&session.packPicker.trigger;
    session.packPicker=null;
    renderPackTrigger();
    if(focus&&trigger&&typeof trigger.focus==='function')trigger.focus();
  }
  function renderNotice(){
    const el=byId('multiNotice'),s=session.lastNoticeSpec;
    if(!el||!s)return;
    const message=resolve(s);
    UiFeedback.inline(el,session.lastNoticeKind,message,s.kind==='error'?t('multi.error.keepData'):'');
  }
  function notice(input,error=false){
    const s=input&&typeof input==='object'&&'key' in input?input:
      (error?errorSpec(input):note('multi.notice.raw',{text:()=>String(input||'')}));
    session.lastNoticeSpec=s;
    session.lastNoticeKind=s.kind||(error?'error':'info');
    const message=resolve(s);
    if(error&&session.lastError!==message)UiFeedback.toast('error',t('multi.error.title'),message);
    session.lastError=error?message:'';
    renderNotice();
  }
  async function request(relative,{method='GET',value,uid=session.code?session.uid:'',silent=false}={}){
    const roomCode=session.code;
    const auth=await AUTH();
    if(uid&&auth.uid!==uid)throw makeError('account.sessionEnded');
    const uri=new URL(db()+relative);
    if(silent)uri.searchParams.set('print','silent');
    const headers={};if(value!==undefined)headers['Content-Type']='application/json';
    const bodyText=value===undefined?undefined:JSON.stringify(value);
    const send=identity=>{
      if(roomCode&&session.code===roomCode&&session.uid===identity.uid)session.token=identity.idToken;
      uri.searchParams.set('auth',identity.idToken);
      return fetch(uri.toString(),{method,headers,body:bodyText,cache:'no-store'});
    };
    let res=await send(auth);
    if(res.status===401&&method!=='GET'){
      let refreshed;
      try{refreshed=await AUTH(true);}catch(_){/* Keep the original database error. */}
      // A room or seat write belongs to the identity that built its payload.
      if(refreshed?.uid===auth.uid&&session.code===roomCode)res=await send(refreshed);
    }
    if(!res.ok){
      // Keep the operation and sanitized database path, NEVER the URL or auth token.
      // A successful rules deploy does not mean every write satisfies the rules.
      let reason='';
      try{const response=await res.json();reason=String(response?.error?.message||response?.error||'');}catch(_){}
      const operation=`${method} ${relative}`;
      if(res.status===412)throw makeError('multi.error.changed',{operation:()=>operation,detail:()=>reason},
        `${operation}: room changed during the operation (HTTP 412).`);
      if(res.status===401||res.status===403)
        throw makeError('multi.error.unauthorized',{detail:()=>`HTTP ${res.status}${reason?' · '+reason.slice(0,100):''}`},
          `${operation}: access denied (HTTP ${res.status}${reason?' · '+reason.slice(0,100):''}).`);
      throw makeError('multi.error.http',{status:()=>String(res.status),detail:()=>reason},
        `${operation}: HTTP error ${res.status}${reason?' · '+reason.slice(0,100):''}`);
    }
    const body=method==='DELETE'||silent||res.status===204?null:await res.json().catch(()=>null);
    return {body};
  }
  // Firebase REST may serialize seats named '1'..'6' as an ARRAY. Its
  // unused index 0 is null (and disconnected seats may be null too).
  // Keep the seat numbers while ignoring null holes in either representation.
  const memberEntries=members=>Object.entries(members||{}).filter(([,player])=>player && typeof player==='object' && typeof player.uid==='string');
  const roomMembers=()=>memberEntries(session.room?.members).map(([,player])=>[player.uid,player]);
  const memberFor=uid=>roomMembers().find(([key])=>key===uid)?.[1];
  const seatFor=uid=>memberEntries(session.room?.members).find(([,player])=>player.uid===uid)?.[0];
  const isHost=()=>!!session.uid&&session.room?.meta?.host===session.uid;
  const missingHeartbeat=p=>!Number.isFinite(Number(p?.lastSeen))||Date.now()-Number(p.lastSeen)>OFFLINE_AFTER_MS;
  function trackDepartures(room){
    const now=new Map(memberEntries(room?.members).map(([,player])=>[player.uid,player.name||t('multi.guest')]));
    if(session.knownPlayers){
      for(const [uid,name] of session.knownPlayers){
        if(now.has(uid)||uid===session.uid)continue;
        session.departed.push({uid,name,round:Number(room?.meta?.round)||1});
        session.departed=session.departed.slice(-8);
        UiFeedback.toast('info',t('multi.toast.playerLeft'),t('multi.toast.playerLeftDetail',{name:()=>name}));
      }
    }
    session.knownPlayers=now;
  }
  // Host prunes lost peers using the existing Firebase heartbeat and its
  // host-only security rule. If the host disappears, the lowest occupied seat
  // takes over automatically, so votes and intermissions cannot deadlock.
  async function maintainMembers(){
    const code=session.code,m=getMeta();
    if(!code||!session.room||session.maintenanceBusy||Date.now()-session.maintenanceAt<8500||m.phase==='finished'||m.phase==='closed')return;
    session.maintenanceAt=Date.now();session.maintenanceBusy=true;
    try{
      if(isHost()){
        for(const [seat,player] of memberEntries(session.room.members)){
          if(code!==session.code||!isHost())return;
          if(player.uid===session.uid||!missingHeartbeat(player))continue;
          try{await request(path(code,`members/${seat}`),{method:'DELETE'});}catch(_){/* A reconnect may have refreshed this seat; keep it. */}
        }
      }else{
        const members=memberEntries(session.room.members);
        const host=members.find(([,p])=>p.uid===m.host)?.[1];
        if(host&&!missingHeartbeat(host))return;
        const alive=members.filter(([,p])=>p.uid===session.uid||!missingHeartbeat(p)).sort((a,b)=>Number(a[0])-Number(b[0]));
        // Deterministic claimant: avoid simultaneous takeover attempts.
        if(alive[0]?.[1]?.uid!==session.uid)return;
        try{await takeOver();UiFeedback.toast('info',t('multi.toast.newHost'),t('multi.toast.newHostDetail'));}
        catch(_){/* Another participant may have claimed it first. */}
      }
    }finally{session.maintenanceBusy=false;}
    // Refresh after deletions to recalculate remaining votes/results.
    if(session.code===code)void refresh().catch(()=>{});
  }
  const EMPTY_META=Object.freeze({});
  const getMeta=()=>session.room?.meta||EMPTY_META;
  const voteKey=(meta=getMeta())=>`r${meta.round}s${meta.skips}`;
  const phase=()=>getMeta().phase;
  const battleActive=()=>!!session.code&&getMeta().battle===true;
  // Multiplayer never ends a run early. No-fail is applied only while online
  // and restored when leaving the room (see teardown()).
  const preparationKey=(m=getMeta())=>`${m.round}/${m.selected}`;
  function cumulativeScore(uid=session.uid,{includeLive=true}={}){
    let sum=0;
    for(let round=1;round<=3;round++){
      const saved=session.room?.roundResults?.[round]?.[uid]?.score;
      if(Number.isFinite(saved))sum+=saved;
      else if(includeLive&&uid===session.uid&&round===session.activeRound&&state.playing&&state.game)sum+=Math.max(0,Math.floor(state.game.score));
    }
    return sum;
  }
  let lastTotal=-1;
  function updateScoreUI(){
    if(!session.code)return;
    const total=cumulativeScore();
    if(total===lastTotal)return;
    lastTotal=total;
    const value=fmt(total);
    byId('multiGameTotal').textContent=value;
    byId('multiResultsTotal').textContent=value;
  }
  // A score-chart ceiling for the TOP EDGE scale. A Perfect full-combo has
  // tier bonus 1.35 and up to 4x combo; an optimistically available Star Power
  // can double that to 8x. Star Power charge and activation choices make an
  // exact maximum a complex optimisation problem, so this is explicitly
  // labelled MÁX. TEÓRICO rather than a guaranteed achievable record.
  function theoreticalScoreCeiling(song){
    if(!song?.notes?.length)return 1;
    const notes=song.notes;
    const completion=new Map();
    for(const n of notes)if(Number.isInteger(n.starPhrase)&&n.starPhrase>=0){
      completion.set(n.starPhrase,Math.max(completion.get(n.starPhrase)??-Infinity,n.time));
    }
    const times=[...completion.values()].sort((a,b)=>a-b);
    const powerFrom=times.length>=2?times[1]:Infinity;
    let max=0;
    for(let i=0;i<notes.length;i++){
      const n=notes[i],frets=n.lanes?.length||1;
      const combo=Math.min(4,1+Math.floor(i/10));
      const power=n.time>=powerFrom?2:1;
      max+=50*frets*1.35*combo*power;
      // Sustain value is 25 points per beat per fret before multipliers.
      // Use the largest possible 4x/8x multiplier, so the cap cannot be
      // exceeded by combo changes while a sustain is held.
      for(const lane of n.lanes||[]){
        const end=n.ends?.[lane];
        if(!Number.isFinite(end)||end<=n.time)continue;
        const startTick=song.tempo.secondsToTick(n.time);
        const endTick=song.tempo.secondsToTick(end);
        const beats=Math.max(0,(endTick-startTick)/song.resolution);
        const prePowerEnd=Math.min(end,powerFrom);
        const prePowerBeats=prePowerEnd>n.time
          ?Math.max(0,(song.tempo.secondsToTick(prePowerEnd)-startTick)/song.resolution):0;
        max+=25*4*(prePowerBeats+2*Math.max(0,beats-prePowerBeats));
      }
    }
    return Math.max(1,Math.ceil(max));
  }
  const markerColors=['#8de9ff','#ffcf73','#f6a0d9','#bca5ff','#8ce0b2','#ff986e'];
  const scoreRows=new Map();
  let liveProgressDirty=true,lastLocalScore=-1,progressRevision=0;
  function updateLiveScore(round,uid,value){
    const live=session.room.liveScores||(session.room.liveScores={});
    const scores=live[round]||(live[round]={});
    if(value===null)delete scores[uid];else scores[uid]=value;
    liveProgressDirty=true;
  }
  function renderLiveProgress(){
    const box=byId('multiScoreProgress');if(!box)return;
    const m=getMeta();
    const visible=!!session.code&&state.screen==='game'&&['playing','roundResults'].includes(m.phase)&&
      session.activeRound===m.round&&state.game&&state.song;
    if(box.hidden===!!visible)box.hidden=!visible;
    if(!visible)return;
    const key=`${session.code}/${m.round}/${m.selected}/${m.difficulty}`;
    if(session.scoreCeilingKey!==key){
      session.scoreCeilingKey=key;
      session.scoreCeiling=theoreticalScoreCeiling(state.song);
      liveProgressDirty=true;
    }
    const localScore=Math.floor(state.game.score);
    if(!liveProgressDirty&&lastLocalScore===localScore)return;
    liveProgressDirty=false;lastLocalScore=localScore;
    const cap=session.scoreCeiling;
    const markers=byId('multiScoreRail'),names=byId('multiScorePlayers');
    const revision=++progressRevision;
    const live=session.room?.liveScores?.[m.round];
    const results=session.room?.roundResults?.[m.round];
    for(let seat=1;seat<=6;seat++){
      const player=session.room?.members?.[seat],uid=player?.uid;
      if(typeof uid!=='string')continue;
      const color=markerColors[seat-1],self=uid===session.uid;
      const fromResult=results?.[uid]?.score,fromLive=live?.[uid]?.score;
      const fromLocal=self?localScore:0;
      const score=Math.max(0,Math.floor(Math.max(Number.isFinite(fromResult)?fromResult:0,
        Number.isFinite(fromLive)?fromLive:0,Number.isFinite(fromLocal)?fromLocal:0)));
      let row=scoreRows.get(uid);
      if(!row){
        const pin=document.createElement('span');pin.className='multi-score-marker';pin.dataset.uid=uid;markers.append(pin);
        const badge=document.createElement('span');badge.className='multi-score-player';badge.dataset.uid=uid;
        const dot=document.createElement('span');dot.className='dot';
        const name=document.createElement('span');name.className='name';
        const points=document.createElement('span');points.className='points';
        badge.append(dot,name,points);names.append(badge);
        row={pin,badge,name,points,score:-1,cap:0,color:null,self:null,revision:0};
        scoreRows.set(uid,row);
      }
      row.revision=revision;
      const name=player.name||t('multi.guest');
      if(row.self!==self){row.badge.classList.toggle('self',self);row.self=self;}
      if(row.color!==color){
        row.pin.style.setProperty('--marker-color',color);
        row.badge.style.setProperty('--marker-color',color);row.color=color;
      }
      if(row.score!==score||row.cap!==cap)row.pin.style.transform='translateX('+100*clamp(score/cap,0,1)+'%)';
      if(row.score!==score)row.points.textContent=fmt(score);
      if(row.name.textContent!==name)row.name.textContent=name;
      if(row.score!==score||row.cap!==cap||row.titleName!==name){
        row.pin.title=t('multi.scoreTooltip',{name:()=>name,score:()=>fmt(score),cap:()=>fmt(cap)});
        row.titleName=name;
      }
      row.score=score;row.cap=cap;
    }
    for(const [uid,row] of scoreRows){
      if(row.revision!==revision){row.pin.remove();row.badge.remove();scoreRows.delete(uid);}
    }
  }
  // Invoked only by the room timer, never by the input or render loop.
  async function publishLiveScore(){
    if(session.liveBusy||!session.code||!['playing','roundResults'].includes(phase())||!state.playing||!state.game||
      session.activeRound!==getMeta().round||session.submitted.has(getMeta().round))return;
    const round=getMeta().round,score=Math.max(0,Math.floor(state.game.score));
    if(session.liveSentRound===round&&session.liveSentScore===score)return;
    const now=Date.now();
    if(now-lastLiveWrite<LIVE_UPDATE_MS)return;
    lastLiveWrite=now;
    const code=session.code,generation=roomGeneration;session.liveBusy=true;
    try{
      await request(path(code,`liveScores/${round}/${session.uid}`),{method:'PUT',
        value:{score,updatedAt:{'.sv':'timestamp'}},silent:true});
      if(roomGeneration===generation){session.liveSentRound=round;session.liveSentScore=score;}
    }catch(_){/* Scores remain local if connectivity is lost. No spam/retry loop. */}
    finally{if(roomGeneration===generation)session.liveBusy=false;}
  }
  // Unlock the browser's Web Audio context on an existing user click (create,
  // join, vote); later download completion is NOT a trusted user gesture.
  function unlockOnGesture(){ensureAudio(true).catch(()=>{});}

  function updatePage(screenName='multiplayer'){
    if(!session.code)return;
    if(state.screen!=='game'&&state.screen!=='results'&&state.screen!=='calibration')screen(screenName);
  }
  async function getRoom(){const r=await request(path(session.code));return r.body;}
  async function metaWrite(next){
    if(!isHost())throw makeError('multi.error.hostOnly');
    const meta={...getMeta(),...next,updatedAt:{'.sv':'timestamp'}};
    await request(path(session.code,'meta'),{method:'PUT',value:meta});
    // SSE updates the snapshot. Do not overwrite a newer server value locally.
    await refresh();
  }
  function newCode(){
    const letters='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',buf=new Uint32Array(7);crypto.getRandomValues(buf);
    return Array.from(buf,n=>letters[n%letters.length]).join('');
  }
  async function create(){
    unlockOnGesture();
    if(session.busy)return;
    session.busy=true;UiFeedback.busy('multiCreate',true,t('multi.busy.creating'));UiFeedback.busy('multiJoin',true,t('multi.busy.waiting'));notice(note('multi.notice.creating',{},'working'));
    try{
      if(typeof CatalogLoader!=='undefined'&&session.packs?.some(MultiCatalog.isLocalPack))await CatalogLoader.loadLibrary();
      const auth=await AUTH(true);const rawName=cleanName(byId('multiName').value||loadLeaderboardNickname()||t('multi.guest'));
      const nickname=rawName===t('multi.guest')?t('multi.guestNumbered',{n:1}):rawName;
      const registered=auth.registered===true;
      saveLeaderboardNickname(rawName);
      if(registered&&Accounts.nickname()!==rawName)await Accounts.setName(rawName);
      session.uid=auth.uid;
      const difficulty=byId('multiDifficulty').value,visibility=byId('multiVisibility').value;
      const battle=byId('multiMode').value==='battle';
      const selection=resolveSelection(session.packs&&session.packs.length?session.packs:[byId('multiPack').value],
        session.customListId,difficulty);
      const packs=selection.packs,customListId=selection.customListId;
      const pack=customListId?'custom':(packs[0]||'mix');
      if(!customListId&&(typeof MultiCatalog==='undefined'||!MultiCatalog||typeof MultiCatalog.supported!=='function'||
        !packs.every(token=>MultiCatalog.supported(token)))||!DIFFICULTIES.includes(difficulty))throw makeError('multi.error.packRequired');
      if(customListId&&(!Accounts||typeof Accounts.getList!=='function'||!Accounts.registered()||!Accounts.getList(customListId)))
        throw makeError('multi.error.customListRequired');
      session.packs=packs;session.customListId=customListId;
      let code='',success=false;
      for(let attempt=0;attempt<3&&!success;attempt++){
        code=newCode();
        const now={'.sv':'timestamp'};
        const payload={meta:{host:auth.uid,phase:'lobby',pack,...(customListId?{customListId}:{}),
          ...(packs.length?{packs:packsToMeta(packs)}:{}),difficulty,visibility,...(battle?{battle:true}:{}),round:1,skips:0,selected:'',startAt:0,pageNext:1,createdAt:now,updatedAt:now,ballotKey:'r1s0',hostSlot:1},members:{'1':{uid:auth.uid,name:nickname,...(registered?{registered:true}:{}),joinedAt:now,lastSeen:now,readyRound:0,readySong:''}}};
        // Security Rules require !data.exists() on /rooms/$code. This
        // atomic server-side guard already prevents overwriting a room.
        // An if-match null_etag request can be denied for a non-readable
        // empty node, so use a normal PUT and check 401 collisions carefully.
        try{await request(path(code),{method:'PUT',value:payload,uid:auth.uid});success=true;}
        catch(error){
          if(!/HTTP (?:401|403|412)|room changed/.test(error.message))throw error;
          // Another host might have reserved this random code. We may retry
          // only if the code really exists; otherwise preserve the error.
          let existing;
          try{existing=(await request(path(code),{uid:auth.uid})).body;}
          catch(_){throw error;}
          if(!existing?.meta)throw error;
        }
      }
      if(!success)throw makeError('multi.error.noUniqueCode');
      session.code=code;session.slot='1';session.hosting=true;
      await connect();notice(note('multi.notice.created'));
      void sweepPublicRooms();
    }catch(e){notice(e,true);if(!session.code)session.uid='';}
    finally{session.busy=false;UiFeedback.busy('multiCreate',false);UiFeedback.busy('multiJoin',false);}
  }
  async function join(code=byId('multiCode').value){
    unlockOnGesture();
    if(session.busy)return;
    code=String(code||'').trim().toUpperCase().replace(/[^A-Z2-9]/g,'');
    if(!validCode(code)){notice(note('multi.error.codeFormat',{},'error'),true);return;}
    session.busy=true;UiFeedback.busy('multiJoin',true,t('multi.busy.joining'));UiFeedback.busy('multiCreate',true,t('multi.busy.waiting'));notice(note('multi.notice.entering',{},'working'));
    try{
      const auth=await AUTH(true);const name=cleanName(byId('multiName').value||loadLeaderboardNickname()||t('multi.guest'));
      const registered=auth.registered===true;
      saveLeaderboardNickname(name);
      if(registered&&Accounts.nickname()!==name)await Accounts.setName(name);
      session.uid=auth.uid;
      const r=(await request(path(code),{uid:auth.uid})).body;
      if(!r?.meta||r.meta.phase!=='lobby')throw makeError('multi.error.noRoom');
      if(typeof CatalogLoader!=='undefined'&&packsFromMeta(r.meta).some(MultiCatalog.isLocalPack))await CatalogLoader.loadLibrary();
      const already=memberEntries(r.members).find(([,player])=>player.uid===auth.uid)?.[0];
      let seat=already||'';
      if(!seat){
        const me={uid:auth.uid,name,...(registered?{registered:true}:{}),joinedAt:{'.sv':'timestamp'},lastSeen:{'.sv':'timestamp'},readyRound:0,readySong:''};
        for(let i=1;i<=(r.meta.battle?2:6)&&!seat;i++){
          if(r.members?.[i])continue;
          me.name=name===t('multi.guest')?t('multi.guestNumbered',{n:i}):name;
          // The seat's .write rule requires !data.exists() and checks uid,
          // so a normal PUT is safe and does not require reading its ETag.
          try{await request(path(code,`members/${i}`),{method:'PUT',value:me,uid:auth.uid});seat=String(i);}
          catch(e){
            if(!/HTTP (?:401|403|412)|room changed/.test(e.message))throw e;
            // A concurrent joiner can take this seat first. Verify the new
            // occupant before trying the next seat; never swallow real denial.
            let updated;
            try{updated=(await request(path(code),{uid:auth.uid})).body;}
            catch(_){throw e;}
            if(!updated?.members?.[i])throw e;
          }
        }
      }
      if(!seat)throw makeError(r.meta.battle?'multi.error.battleFull':'multi.error.roomFull');
      session.code=code;session.slot=seat;session.hosting=false;await connect();notice(note('multi.notice.entered'));
    }catch(e){notice(e,true);if(!session.code)session.uid='';}
    finally{session.busy=false;UiFeedback.busy('multiJoin',false);UiFeedback.busy('multiCreate',false);}
  }
  async function publishListing(enabled){
    if(!session.code)return;
    const listing=`/publicRooms/${session.code}.json`;
    if(!enabled){await request(listing,{method:'DELETE'});return;}
    const m=getMeta();
    const data={code:session.code,pack:m.pack,difficulty:m.difficulty,phase:m.phase,players:roomMembers().length,host:session.uid,updatedAt:{'.sv':'timestamp'}};
    await request(listing,{method:'PUT',value:data});session.publicStamp=Date.now();
  }
  async function discover(){
    const container=byId('multiRoomList');container.replaceChildren();
    container.textContent=t('multi.notice.searchingPublic');UiFeedback.busy('multiSearch',true,t('multi.busy.searching'));
    try{
      const r=await fetch(db()+'/publicRooms.json?orderBy=%22updatedAt%22&limitToLast=30',{cache:'no-store'});
      if(!r.ok)throw makeError('multi.error.http',{status:()=>String(r.status),detail:()=>''},`Firebase HTTP ${r.status}`);
      const data=await r.json(),rooms=Object.values(data||{}).filter(x=>x.phase==='lobby'&&x.players<6&&Date.now()-x.updatedAt<100000).reverse();
      void cleanupPublicRooms(data);
      container.replaceChildren();
      if(!rooms.length){container.textContent=t('multi.notice.noPublicRooms');return;}
      for(const room of rooms){
        const el=document.createElement('div');el.className='multi-room-item';
        const desc=document.createElement('span');desc.textContent=`${room.code} · ${roomPackLabel([room.pack])||'Mix'} · ${room.difficulty} · ${room.players}/6`;
        const button=document.createElement('button');button.type='button';button.className='small';button.textContent=t('multi.join');button.addEventListener('click',()=>join(room.code));
        el.append(desc,button);container.append(el);
      }
    }catch(e){const detail=resolve(errorSpec(e));container.textContent=t('multi.notice.listFailed');UiFeedback.toast('error',t('multi.notice.searchFailedTitle'),detail);}
    finally{UiFeedback.busy('multiSearch',false);}
  }
  // No-cost housekeeping on Spark: peers prune only *known* public-room
  // codes. Private invite codes are deliberately NOT listed or indexed, so
  // they cannot be enumerated by strangers. A server task would be needed
  // for guaranteed timed removal of abandoned private rooms.
  let housekeepingAt=0;
  async function cleanupPublicRooms(data){
    if(!data||typeof data!=='object')return;
    const candidates=Object.entries(data).filter(([code,item])=>
      validCode(code) && item && typeof item==='object' &&
      Number(item.updatedAt)>0 && Date.now()-Number(item.updatedAt)>300000);
    for(const [code] of candidates.slice(0,12)){
      // Independent attempts are necessary: a room may already be missing,
      // in which case DELETE /rooms is denied but its orphaned listing CAN
      // still be pruned under the publicRooms rule.
      try{
        // The database rule refuses deletion while ANY occupied seat has
        // a heartbeat newer than five minutes.
        await request(path(code),{method:'DELETE'});
      }catch(_){/* Still active or already removed. */}
      try{await request(`/publicRooms/${code}.json`,{method:'DELETE'});}catch(_){}
    }
  }
  async function sweepPublicRooms(){
    if(Date.now()-housekeepingAt<120000)return;
    housekeepingAt=Date.now();
    try{
      const auth=await AUTH(),uri=new URL(db()+'/publicRooms.json');
      uri.searchParams.set('auth',auth.idToken);
      const r=await fetch(uri.toString(),{cache:'no-store'});
      if(r.ok)await cleanupPublicRooms(await r.json());
    }catch(_){/* Housekeeping should never block gameplay. */}
  }
  // At a normal leave the last participant removes the empty room. On
  // crash/closed tab, a keepalive DELETE makes a best effort to remove its
  // seat; it cannot be guaranteed by browsers or by RTDB REST alone.
  function leaveBeacon(){
    if(!session.code||!session.slot||!session.token)return;
    try{
      const others=memberEntries(session.room?.members).filter(([,p])=>p.uid!==session.uid);
      const uri=new URL(db()+path(session.code,others.length?`members/${session.slot}`:''));
      uri.searchParams.set('auth',session.token);
      void fetch(uri.toString(),{method:'DELETE',keepalive:true,cache:'no-store'}).catch(()=>{});
    }catch(_){}
  }
  function teardown(){
    roomGeneration++;
    streamOpening=false;streamAuthRevoked=false;lastLiveWrite=-Infinity;
    clearTimeout(reconcileTimer);reconcileTimer=null;
    session.battleLink?.close();session.battleLink=null;session.battleLinkRound=0;session.battleEndedRound=0;session.battleFinishBusy=false;session.battleOpponentLost=false;session.battleSummary=null;session.battleLastMeter=-1;
    session.stream?.close();session.stream=null;
    clearInterval(session.poll);session.poll=null;clearInterval(session.heartbeat);session.heartbeat=null;
    clearTimeout(session.refreshTimer);session.refreshTimer=null;clearTimeout(session.startTimer);session.startTimer=null;
    clearTimeout(session.autoNextTimer);session.autoNextTimer=null;
    clearInterval(session.liveTimer);session.liveTimer=null;clearInterval(session.backgroundTick);session.backgroundTick=null;session.liveBusy=false;session.liveSentRound=0;session.liveSentScore=-1;
    session.scoreCeilingKey='';session.scoreCeiling=0;byId('multiScoreProgress').hidden=true;
    for(const row of scoreRows.values()){row.pin.remove();row.badge.remove();}
    scoreRows.clear();liveProgressDirty=true;lastLocalScore=-1;lastTotal=-1;
    battleHudDirty=true;battleHudMeter=-1;
    session.reading=false;session.rerun=false;
    session.preparingKey='';session.preparingBusy=false;session.prepareFailedKey='';session.autoStartBusy=false;session.autoNextKey='';session.lastPhase='';session.lastRound=0;
    session.resultSubmitBusy=false;session.resultSubmitError='';session.resultSubmitErrorSpec=null;session.knownPlayers=null;session.departed=[];session.maintenanceBusy=false;session.maintenanceAt=0;session.room=null;session.code='';session.slot='';session.token='';session.activeRound=0;session.submitted.clear();session.starting=false;session.publicRoomSize=-1;session.publicFingerprint='';session.publicStamp=0;
    if(session.originalSettings){Object.assign(state.settings,session.originalSettings);session.originalSettings=undefined;}
    ballot=null;
    byId('multiGameWidget').hidden=true;byId('multiResultsWidget').hidden=true;byId('multiRoomCard').hidden=true;byId('multiEntrance').hidden=false;
  }
  async function leave(){
    if(!session.code){screen('start');return;}
    const code=session.code,slot=session.slot,uid=session.uid,host=isHost(),publicRoom=getMeta().visibility==='public';
    const others=memberEntries(session.room?.members).filter(([,p])=>p.uid!==session.uid)
      .sort((a,b)=>Number(a[0])-Number(b[0]));
    if(state.playing||state.screen==='game')backToStart();
    // A voluntary host departure must NOT close the room for everyone else.
    // Transfer administration before deleting our seat; the surviving host
    // then handles votes/results. If it fails, stale-host takeover recovers.
    if(host&&others.length){
      const [newSeat,newHost]=others[0];
      const nextMeta={...getMeta(),host:newHost.uid,hostSlot:Number(newSeat),updatedAt:{'.sv':'timestamp'}};
      // Personal song lists are private: a new host cannot access the old
      // owner's list. Keep the public packs if any; otherwise fall back to mix.
      if(nextMeta.pack==='custom'||nextMeta.customListId){
        const publicPacks=packsFromMeta(nextMeta).filter(token=>token!=='custom');
        nextMeta.pack=publicPacks[0]||'mix';
        nextMeta.packs=packsToMeta(publicPacks.length?publicPacks:['mix']);
        delete nextMeta.customListId;
      }
      try{await request(path(code,'meta'),{method:'PUT',value:nextMeta});}
      catch(_){/* Peer can take over when our seat becomes absent. */}
    }
    teardown();
    if(others.length){
      if(slot)try{await request(path(code,`members/${slot}`),{method:'DELETE',uid});}catch(_){}
    }else{
      // Delete atomically when we are the only seat; an intermediate room
      // with zero seats violates the parent's existing .validate rule.
      try{await request(path(code),{method:'DELETE',uid});}catch(_){}
      if(publicRoom)try{await request(`/publicRooms/${code}.json`,{method:'DELETE',uid});}catch(_){}
    }
    screen('start');notice(note('multi.notice.left'));
  }
  async function connect(){
    if(session.liveTimer!==null||session.poll!==null||session.stream)return;
    const generation=++roomGeneration;
    const identity=await AUTH();
    if(roomGeneration!==generation||!session.code||identity.uid!==session.uid)return;
    session.token=identity.idToken;
    await refresh();
    if(roomGeneration!==generation||!session.code)return;
    let lastIntermission=-Infinity;
    session.liveTimer=setInterval(()=>{
      if(roomGeneration!==generation)return;
      renderLiveProgress();
      updateScoreUI();
      void publishLiveScore();
      updateBattleProgress();
      if(state.screen==='results'&&Date.now()-lastIntermission>=1000){
        lastIntermission=Date.now();renderIntermission();
      }
    },LIVE_UPDATE_MS);
    // Background tabs throttle requestAnimationFrame. Judgements must continue
    // to follow the already running Web Audio clock rather than pausing on blur.
    session.backgroundTick=setInterval(()=>{
      if(document.hidden&&session.code&&state.screen==='game'&&state.playing&&!state.paused)tickGameplay();
    },250);
    session.heartbeat=setInterval(()=>{
      if(!session.code)return;
      request(path(session.code,`members/${session.slot}/lastSeen`),{method:'PUT',value:{'.sv':'timestamp'},silent:true}).catch(()=>{});
      if(isHost())void maintainMembers();
      if(isHost()&&getMeta().visibility==='public'&&phase()==='lobby'&&Date.now()-session.publicStamp>35000){publishListing(true).catch(()=>{});}
    },12000);
    // REST streaming uses EventSource; a low-rate poll supplies recovery when
    // browsers or proxies do not support a reliable SSE connection.
    await streamConnect(generation);
    if(roomGeneration!==generation)return;
    // Full snapshots are only a fallback while the stream is unavailable.
    session.poll=setInterval(()=>{
      if(roomGeneration!==generation||session.stream?.readyState===1)return;
      if(!session.stream)void streamConnect(generation).catch(()=>{});
      void refresh().catch(()=>{});
    },10000);
    updatePage();
  }
  async function streamConnect(generation){
    if(typeof EventSource==='undefined'||streamOpening||session.stream)return;
    streamOpening=true;
    let a;
    try{a=await AUTH(streamAuthRevoked);}finally{if(roomGeneration===generation)streamOpening=false;}
    if(roomGeneration!==generation||!session.code||a.uid!==session.uid)return;
    streamAuthRevoked=false;
    const url=new URL(db()+path(session.code));url.searchParams.set('auth',a.idToken);
    const code=session.code;const es=new EventSource(url.toString());session.stream=es;
    for(const event of ['put','patch'])es.addEventListener(event,ev=>{
      if(session.code!==code||roomGeneration!==generation||session.stream!==es)return;
      try{
        const message=JSON.parse(ev.data);
        if(typeof message.path==='string'&&message.path.startsWith('/'))
          applyRoomEvent(event,message,generation);
      }catch(_){/* Ignore malformed packets; the stream remains authoritative. */}
    });
    for(const event of ['cancel','auth_revoked'])es.addEventListener(event,()=>{
      es.close();
      if(session.stream===es){
        session.stream=null;
        if(event==='auth_revoked')streamAuthRevoked=true;
      }
    });
    es.onerror=()=>{if(es.readyState===2&&session.stream===es)session.stream=null;};
  }
  function queueRoomReconcile(generation){
    if(reconcileTimer!==null)return;
    reconcileTimer=setTimeout(()=>{
      reconcileTimer=null;
      if(roomGeneration===generation&&session.code)reconcileRoom();
    },60);
  }
  function applyRoomEvent(event,message,generation){
    const parts=message.path.split('/').filter(Boolean);
    if(hasBlockedKey(parts))return;
    const data=message.data;
    if(event==='put'){
      putRoomPath(parts,data,generation);
    }else if(data&&typeof data==='object'){
      for(const key of Object.keys(data)){
        const target=parts.concat(key.split('/').filter(Boolean));
        if(!hasBlockedKey(target))putRoomPath(target,data[key],generation);
      }
    }
  }
  function putRoomPath(parts,data,generation){
    roomRevision++;
    if(!parts.length){
      session.room=data;
      queueRoomReconcile(generation);
      return;
    }
    if(!session.room)return;
    const [branch,round,leaf]=parts;
    if(branch==='liveScores'&&parts.length===3&&Number(round)===getMeta().round){
      updateLiveScore(round,leaf,data);return;
    }
    let node=session.room;
    for(let i=0;i<parts.length-1;i++){
      const key=parts[i];
      if(!Object.hasOwn(node,key)||!node[key]||typeof node[key]!=='object'){
        if(data===null)return;
        node[key]={};
      }
      node=node[key];
    }
    const key=parts[parts.length-1];
    if(data===null)delete node[key];else node[key]=data;
    if(branch==='members'&&parts.length===3&&leaf==='lastSeen')return;
    if(branch==='liveScores'){liveProgressDirty=true;return;}
    if(branch==='battle'){
      if(parts.length<3||leaf==='events'){
        if(parts.length===5&&Number(round)===getMeta().round&&session.battleLink)
          session.battleLink.applyEvent(parts[3],parts[4],data);
        else battleApplyRoom();
      }
      battleHudDirty=true;return;
    }
    queueRoomReconcile(generation);
  }
  async function refresh(){
    if(!session.code)return;
    if(session.reading){session.rerun=true;return;}
    const generation=roomGeneration,revision=roomRevision;
    session.reading=true;
    try{
      const room=await getRoom();if(!session.code||roomGeneration!==generation)return;
      if(roomRevision===revision)session.room=room;
      reconcileRoom();
    }finally{
      if(roomGeneration===generation){
        session.reading=false;
        if(session.rerun){
          session.rerun=false;
          clearTimeout(session.refreshTimer);
          session.refreshTimer=setTimeout(()=>{if(roomGeneration===generation)refresh().catch(()=>{});},300);
        }
      }
    }
  }
  function reconcileRoom(){
    const room=session.room;
    if(!room?.meta){
      teardown();backToStart();
      UiFeedback.toast('info',t('multi.notice.roomEndedTitle'),t('multi.notice.roomEndedDetail'));
      return;
    }
    trackDepartures(room);
    liveProgressDirty=true;battleHudDirty=true;
    if(battleActive())battleApplyRoom();
    if(!memberFor(session.uid)){
      // The server already removed our seat; do not let this tab keep playing
      // as a ghost participant or publish an orphaned result.
      teardown();backToStart();
      UiFeedback.toast('info',t('multi.notice.removedTitle'),t('multi.notice.removedDetail'));
      return;
    }
    // Move everyone from the previous results to the next ballot without
    // requiring them to click 'View room'. Never interrupt a running song.
    const m=getMeta();
    if(m.phase!=='roundResults'&&session.autoNextTimer){clearTimeout(session.autoNextTimer);session.autoNextTimer=null;}
    if((m.phase==='voting'||m.phase==='finished')&&state.screen==='results'&&!state.playing){Sfx.stopAll();screen('multiplayer');}
    const moved=session.lastPhase&&session.lastPhase!==m.phase;
    session.lastPhase=m.phase;session.lastRound=m.round;
    if(moved){
      const hints={voting:'multi.hint.voting',preparing:'multi.hint.preparing',playing:'multi.hint.playing',roundResults:'multi.hint.roundResults',finished:'multi.hint.finished'};
      if(hints[m.phase])UiFeedback.toast(m.phase==='finished'?'success':'info',t(hints[m.phase]));
    }
    if(state.screen!=='game')renderRoom();
    if(battleActive()){battleCheckEnd();
      if(isHost()&&phase()==='playing'&&!session.battleFinishBusy&&roomMembers().every(([uid])=>session.room?.roundResults?.[getMeta().round]?.[uid])){
        session.battleFinishBusy=true;
        void metaWrite({phase:'roundResults'}).catch(e=>notice(e,true)).finally(()=>{session.battleFinishBusy=false;});
      }
    }
    updateScoreUI();
    renderIntermission();
    scheduleRound();
    if(m.phase==='preparing')autoPrepare();
    if(isHost()){
      const count=roomMembers().length;
      const fingerprint=[count,phase(),getMeta().pack,getMeta().difficulty].join('/');
      if(getMeta().visibility==='public'&&session.publicFingerprint!==fingerprint){
        session.publicRoomSize=count;session.publicFingerprint=fingerprint;publishListing(phase()==='lobby').catch(()=>{});
      }
      maybeResolveVotes();
      if(m.phase==='preparing')maybeAutoStart();
      if(m.phase==='roundResults')maybeAutoNext();
    }
    void maintainMembers();
  }
  function elText(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
  function appendButton(target,label,fn,{disabled=false,primary=false}={}){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.className=primary?'primary':'small ghost';b.disabled=disabled;
    b.addEventListener('click',async()=>{
      if(b.disabled)return;
      UiFeedback.busy(b,true);
      try{await fn();}catch(e){notice(e,true);}finally{UiFeedback.busy(b,false);}
    });target.append(b);return b;
  }
  let ballot=null;
  function ballotTrack(){
    const track=elText('span','','multi-vote-track');track.setAttribute('aria-hidden','true');
    const fill=elText('span','','multi-vote-fill');track.append(fill);
    return {track,fill};
  }
  function ballotChoice(key,content,check){
    const button=elText('button','','multi-choice');button.type='button';
    const {track,fill}=ballotTrack();
    const voters=elText('span','','multi-vote-voters');
    const count=elText('span','','votes');
    const tally=elText('span','','multi-vote-tally');tally.append(track,count,voters);
    button.append(...content,tally);
    button.addEventListener('click',()=>{if(!session.voteBusy)vote(key);});
    return {button,check,fill,voters,count};
  }
  function ballotCheck(){
    const check=elText('span','✓','multi-vote-check');check.title=t('multi.yourVote');
    check.setAttribute('aria-hidden','true');return check;
  }
  function buildBallot(m,options,host,packs){
    const root=elText('div','','multi-ballot');
    const grid=elText('div','','multi-grid');
    const choices=new Map();
    root.append(elText('h3',t('multi.voteHeading',{n:()=>m.skips+1})),grid);
    for(const [key,item] of options){
      const name=item.name||t('multi.untitled'),artist=item.artist||t('multi.unknownArtist');
      const art=SongCovers.make({...item,md5:key},{tag:'span'});
      art.classList.add('multi-vote-art');art.querySelector('img').alt='';
      const seconds=Math.floor((item.song_length||0)/1000);
      const duration=elText('span',Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'),'multi-vote-duration');
      const check=ballotCheck(),lead=elText('span',t('multi.voteLeading'),'multi-vote-leading');
      art.append(duration,check,lead);
      const title=elText('strong',name,'multi-vote-title');title.title=name;
      const byline=elText('span',artist,'multi-vote-artist');byline.title=artist;
      const sourcePack=typeof item.sourcePack==='string'?item.sourcePack:(packs.length===1?packs[0]:'');
      const source=item.game||(sourcePack?packLabel(sourcePack,''):'');
      const detail=source?t('multi.fromGame',{game:()=>source})+(item.charter?t('multi.chartBySuffix',{charter:()=>item.charter}):''):
        (item.charter?t('multi.chartBy',{charter:()=>item.charter}):'');
      const credits=elText('span',detail,'multi-vote-credits');credits.title=detail;
      const info=elText('span','','multi-vote-info');info.append(title,byline,credits);
      const choice=ballotChoice(key,[art,info],check);choice.lead=lead;
      choice.button.classList.add('multi-vote-song');choices.set(key,choice);grid.append(choice.button);
    }
    if(m.skips<3){
      const check=ballotCheck(),icon=elText('span','⇥','multi-vote-skip-icon');icon.setAttribute('aria-hidden','true');
      const info=elText('span','','multi-vote-skip-info');
      info.append(elText('strong',t('multi.skip')),check,
        elText('span',m.skips===2?t('multi.skipHintOne'):t('multi.skipHint',{n:()=>3-m.skips}),'multi-vote-skip-hint'));
      const skip=ballotChoice('SKIP',[icon,info],check);
      skip.button.classList.add('multi-vote-skip');choices.set('SKIP',skip);root.append(skip.button);
    }
    const footer=elText('div','','multi-vote-footer');
    const status=elText('div','','multi-vote-status');status.setAttribute('role','status');
    const note=elText('p','','multi-vote-note'),received=elText('p','','multi-vote-received');
    const {track,fill}=ballotTrack();status.append(note,received,track);footer.append(status);
    const close=host?appendButton(footer,t('multi.closeVoting'),resolveVotes):null;
    root.append(footer);
    return {root,choices,note,received,fill,close};
  }
  function renderBallot(section,m,members,host,packs){
    const options=Object.entries(m.options||{});
    const key=JSON.stringify([voteKey(m),I18n.get(),host,packs,options]);
    if(ballot?.key!==key){
      ballot?.root.remove();
      ballot=buildBallot(m,options,host,packs);ballot.key=key;section.append(ballot.root);
    }
    const votes=session.room.votes?.[voteKey(m)]||{};
    const selected=session.voteBusy?session.pendingChoice:votes[session.uid]||'';
    const votersByChoice=new Map([...ballot.choices.keys()].map(choice=>[choice,[]]));
    for(const [uid,player] of members)votersByChoice.get(votes[uid])?.push(player.name||t('multi.guest'));
    const mostVotes=Math.max(0,...[...votersByChoice.values()].map(voters=>voters.length));
    const total=Math.max(1,members.length);
    let received=0;
    for(const [choice,view] of ballot.choices){
      const voters=votersByChoice.get(choice),n=voters.length;
      const pressed=selected===choice,leading=!!view.lead&&n>0&&n===mostVotes;
      view.button.setAttribute('aria-pressed',String(pressed));
      view.button.setAttribute('aria-busy',String(session.voteBusy));
      view.button.setAttribute('aria-disabled',String(session.voteBusy));
      view.button.classList.toggle('pending',session.voteBusy&&pressed);
      view.button.classList.toggle('is-leading',leading);
      view.check.hidden=!pressed;
      if(view.lead)view.lead.hidden=!leading;
      view.fill.style.width=100*n/total+'%';
      view.count.textContent=n===0?'0':n===1?t('multi.oneVote'):t('multi.votes',{n:()=>n});
      view.voters.replaceChildren(...voters.map(name=>{
        const initials=name.trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase();
        const chip=elText('span',initials||'•','multi-vote-voter');chip.title=name;chip.setAttribute('aria-label',name);chip.setAttribute('role','img');return chip;
      }));
      received+=n;
    }
    const note=session.voteBusy?t('multi.voteWorking'):selected?t('multi.voteSaved'):t('multi.voteHint');
    const progress=t('multi.votesReceived',{n:()=>received,total:()=>members.length});
    if(ballot.note.textContent!==note)ballot.note.textContent=note;
    if(ballot.received.textContent!==progress)ballot.received.textContent=progress;
    ballot.fill.style.width=100*received/total+'%';
    if(ballot.close)ballot.close.disabled=!Object.keys(votes).length;
  }
  function renderRoom(){
    const m=getMeta(),members=roomMembers(),me=memberFor(session.uid),host=isHost();
    const selection=selectionFromMeta(m),packs=selection.packs,customListId=selection.customListId;
    byId('multiEntrance').hidden=true;byId('multiRoomCard').hidden=false;
    byId('multiRoomCode').textContent=session.code;
    byId('multiRoomStatus').textContent=`${battleActive()?t('multi.battlePrefix'):''}${t('multi.roomStatus',{round:()=>Math.min(m.round||1,3),status:()=>statuses[m.phase]||m.phase,pack:()=>roomPackLabel(packs,customListId),difficulty:()=>m.difficulty})}`;
    byId('multiRoomCapacity').textContent=t('multi.capacity',{n:()=>members.length,cap:()=>battleActive()?2:6});
    const connection=byId('multiConnection');
    if(connection){
      const online=typeof navigator.onLine==='boolean'?navigator.onLine:true;
      connection.textContent=!online?t('multi.connection.offline'):
        session.stream?.readyState===1?t('multi.connection.live'):
        t('multi.connection.syncing');
      connection.classList.toggle('disconnected',!online);
    }
    const roster=byId('multiMembers');roster.replaceChildren();
    for(const [uid,player] of members){
      const el=elText('div',(uid===m.host?'♛ ':'')+(player?.name||t('multi.guest'))+(uid===session.uid?t('multi.youSuffix'):''),'multi-member'+(uid===session.uid?' self':''));
      if(player.registered){const medal=elText('span','✅','registered-medal');medal.title=t('multi.registeredTitle');el.append(medal);}
      if(uid!==session.uid&&Date.now()-Number(player.lastSeen||0)>SLOW_CONNECTION_MS){
        const pending=elText('span',t('multi.member.noResponse'),'multi-tag multi-presence-warning');
        pending.title=t('multi.member.noResponseTitle');el.append(pending);
      }
      if(m.phase==='preparing')el.append(elText('span',player.readyRound===m.round&&player.readySong===m.selected?t('multi.member.loaded'):t('multi.member.loading'),'multi-tag'));
      roster.append(el);
    }
    const section=byId('multiPhase');
    // Keep the current ballot mounted so progress can animate across room updates.
    if(m.phase==='voting'&&ballot?.root.parentNode===section){
      for(const child of [...section.children])if(child!==ballot.root)child.remove();
    }else{
      section.replaceChildren();ballot=null;
    }
    const steps=[['lobby',t('multi.step.lobby')],['voting',t('multi.step.voting')],['preparing',t('multi.step.preparing')],['playing',t('multi.step.playing')],['roundResults',t('multi.step.roundResults')]];
    const currentStep=m.phase==='finished'?5:Math.max(0,steps.findIndex(([key])=>key===m.phase));
    const flow=elText('div','','multi-state-flow');flow.setAttribute('aria-label',t('multi.flowAria'));
    steps.forEach(([,name],i)=>{const step=elText('span',`${i<currentStep?'✓ ':''}${name}`,'multi-state-step');
      step.classList.toggle('passed',i<currentStep);step.classList.toggle('current',i===currentStep);flow.append(step);});
    section.prepend(flow);
    if(m.phase==='lobby'){
      const form=elText('div','','multi-form');
      if(host){
        const label=elText('label',t('multi.pack'));
        const trigger=document.createElement('button');trigger.type='button';trigger.className='multi-pack-trigger';
        trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','multiPackModal');
        paintPackButton(trigger,{packs,customListId,difficulty:m.difficulty});
        trigger.addEventListener('click',()=>openPackPicker({
          trigger,packs,customListId,difficulty:m.difficulty,
          onSelect:(next)=>{
            const safe=resolveSelection(next.packs,next.customListId,m.difficulty);
            const nextMeta=selectionMeta(safe);
            metaWrite({pack:nextMeta.pack,customListId:nextMeta.customListId,packs:nextMeta.packs}).catch(e=>notice(e,true));
          }
        }));
        label.append(trigger);form.append(label);
        const dlabel=elText('label',t('multi.difficulty'));const d=document.createElement('select');
        const difficultyKeys={Easy:'difficulty.easy',Medium:'difficulty.medium',Hard:'difficulty.hard',Expert:'difficulty.expert'};
        for(const diff of DIFFICULTIES){const o=document.createElement('option');o.value=diff;o.textContent=difficultyKeys[diff]?t(difficultyKeys[diff]):diff;d.append(o);}d.value=m.difficulty;
        d.addEventListener('change',()=>{
          const current=selectionFromMeta(getMeta());
          const safe=resolveSelection(current.packs,current.customListId,d.value);
          const nextMeta=selectionMeta(safe);
          metaWrite({difficulty:d.value,pack:nextMeta.pack,customListId:nextMeta.customListId,packs:nextMeta.packs}).catch(e=>notice(e,true));
        });dlabel.append(d);form.append(dlabel);
        appendButton(form,t('multi.startVoting'),()=>openVoting(1),{disabled:battleActive()&&members.length!==2,primary:true});
        if(battleActive()&&members.length!==2)form.append(elText('p',t('multi.waitSecondPlayer'),'multi-muted'));
      }else form.append(elText('p',t('multi.waitHost'),'multi-muted'));
      section.append(form);
    }else if(m.phase==='voting'){
      renderBallot(section,m,members,host,packs);
      if(m.round>1){section.append(elText('h3',t('multi.cumulativeHeading')));renderScoreboard(section);}
    }else if(m.phase==='preparing'){
      const item=m.options?.[m.selected];section.append(elText('h3',t('multi.preparingHeading',{song:()=>item?.name||t('multi.selectedSongFallback')})));
      const ready=me?.readyRound===m.round&&me?.readySong===m.selected;
      const count=members.filter(([,p])=>p.readyRound===m.round&&p.readySong===m.selected).length;
      section.append(elText('p',ready?t('multi.readyNote'):t('multi.downloadingNote'), 'multi-status'));
      const progressHead=elText('div','','multi-progress-head');
      progressHead.append(elText('strong',t('multi.readyCount')),elText('span',`${count}/${members.length}`));section.append(progressHead);
      const track=elText('div','','multi-ready-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label',t('multi.readyAria'));
      track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(members.length));track.setAttribute('aria-valuenow',String(count));
      const fill=elText('span','','multi-ready-fill');fill.style.width=(members.length?100*count/members.length:0)+'%';track.append(fill);section.append(track);
      if(!ready){const local=elText('p',session.downloadDetailSpec?resolve(session.downloadDetailSpec):(session.downloadDetail||t('multi.downloadConnecting')),'multi-muted');local.dataset.downloadDetail='yes';section.append(local);}
      if(session.prepareFailedKey===preparationKey(m)){
        section.append(elText('p',t('multi.prepareFailed'),'multi-error'));
        appendButton(section,t('multi.retryDownload'),()=>{session.prepareFailedKey='';autoPrepare();},{primary:true});
      }
      if(m.round>1){section.append(elText('h3',t('multi.accumulatedScores')));renderScoreboard(section);}
    }else if(m.phase==='playing'){
      section.append(elText('h3',t('multi.playHeading',{round:()=>m.round})));
      section.append(elText('div',t('multi.roundInProgress'),'multi-countdown'));
      if(session.submitted.has(m.round)){
        section.append(elText('p',t('multi.finishedNote'),'multi-status'));
        renderScoreboard(section);
      }else if(session.activeRound===m.round)section.append(elText('p',t('multi.inProgressNote'),'multi-muted'));
      else section.append(elText('p',t('multi.startedNote'),'multi-muted'));
    }else if(m.phase==='roundResults'||m.phase==='finished'){
      section.append(elText('h3',m.phase==='finished'?t('multi.finalHeading'):t('multi.roundHeading',{round:()=>m.round})));
      renderScoreboard(section);
      if(m.phase==='roundResults'){
        const submitted=Object.keys(session.room.roundResults?.[m.round]||{});
        section.append(elText('p',submitted.length<members.length?
          t('multi.waitingResults',{n:()=>submitted.length,total:()=>members.length}):
          m.round===3?t('multi.allFinishedFinal'):t('multi.allFinishedNext'), 'multi-status'));
      }
      if(m.phase==='finished')section.append(elText('p',t('multi.sessionEnded'),'multi-muted'));
    }else if(m.phase==='closed')section.append(elText('p',t('multi.closedNote')));
    if(host&&members.some(([uid,p])=>uid!==session.uid && missingHeartbeat(p))){
      appendButton(section,t('multi.removeDisconnected'),async()=>{
        for(const [uid,p] of roomMembers()){if(uid!==session.uid&&missingHeartbeat(p))await request(path(session.code,`members/${seatFor(uid)}`),{method:'DELETE'});}
        await refresh();
      });
    }
    const pendingHost=m.host!==session.uid&&(!memberFor(m.host)||missingHeartbeat(memberFor(m.host)));
    if(pendingHost)appendButton(section,t('multi.takeOver'),takeOver);
    updateGameWidget();
    renderLiveProgress();
  }
  function renderScoreboard(target){
    const totals=roomMembers().map(([uid,m])=>({uid,name:m.name,score:[1,2,3].reduce((n,i)=>n+(session.room.roundResults?.[i]?.[uid]?.score||0),0),completed:[1,2,3].filter(i=>session.room.roundResults?.[i]?.[uid]).length})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
    const table=document.createElement('table');table.className='multi-scoreboard';
    const h=document.createElement('thead');const tr=document.createElement('tr');for(const name of ['#',t('multi.colPlayer'),t('multi.colRounds'),t('multi.colTotal')])tr.append(elText('th',name));h.append(tr);table.append(h);
    const body=document.createElement('tbody');totals.forEach((row,i)=>{const r=document.createElement('tr');r.append(elText('td',String(i+1)),elText('td',row.name+(roomMembers().find(([u])=>u===row.uid)?.[1]?.registered?' ✅':'')+(i===0&&phase()==='finished'?' 🏆':'')),elText('td',`${row.completed}/3`),elText('td',fmt(row.score)));body.append(r);});table.append(body);target.append(table);
  }
  async function ensurePacksReady(packs){
    const list=(Array.isArray(packs)?packs:[packs]).filter(Boolean);
    const needsLocal=list.some(token=>typeof MultiCatalog!=='undefined'&&MultiCatalog&&typeof MultiCatalog.isLocalPack==='function'?MultiCatalog.isLocalPack(token):String(token).startsWith('game_')||String(token).startsWith('band_')||String(token).startsWith('genre_')||token==='game_all');
    if(needsLocal&&typeof CatalogLoader!=='undefined'&&CatalogLoader&&typeof CatalogLoader.loadLibrary==='function')
      await CatalogLoader.loadLibrary();
  }
  async function openVoting(round){
    if(battleActive()&&roomMembers().length!==2)return;
    if(!isHost()||session.busy)return;
    if(round>3)return;
    session.busy=true;notice(note('multi.notice.searchingCharts',{},'working'));
    try{
      const meta=getMeta(),seenBefore=meta.seen||{},selection=selectionFromMeta(meta),packs=selection.packs;
      await ensurePacksReady(packs);
      // Preserve the offered charts across all three rounds, not just the
      // current round. Previously this was reset on every new vote.
      const chosen=await MultiCatalog.fourMany(packs,meta.difficulty,
        Object.keys({...seenBefore,...meta.played}),selection.customListId);
      const options=Object.fromEntries(chosen.items.map(x=>[x.md5,x]));
      const seen={...seenBefore,...Object.fromEntries(seenEntries(packs,chosen.items))};
      await metaWrite({phase:'voting',round,skips:0,ballotKey:`r${round}s0`,options,selected:'',seen,pageNext:chosen.pageNext,startAt:0});notice(note('multi.notice.votingOpen'));
    }catch(e){notice(e,true);}finally{session.busy=false;}
  }
  async function vote(choice){
    unlockOnGesture();
    const m=getMeta();if(m.phase!=='voting'||session.busy||session.voteBusy)return;
    if(choice!=='SKIP'&&!m.options?.[choice])return;
    if(choice==='SKIP'&&m.skips>=3)return;
    session.voteBusy=true;session.pendingChoice=choice;
    renderRoom(); // immediate visual confirmation before waiting for Firebase
    try{await request(path(session.code,`votes/${voteKey()}/${session.uid}`),{method:'PUT',value:choice});
      // Don't show an error on normal network propagation delay.
      await refresh();
      UiFeedback.toast('success',choice==='SKIP'?t('multi.toast.voteSkip'):t('multi.toast.voteSaved'));
    }catch(e){notice(e,true);}
    finally{session.voteBusy=false;session.pendingChoice='';if(session.code)renderRoom();}
  }
  function maybeResolveVotes(){
    if(phase()!=='voting'||session.busy)return;
    const votes=session.room?.votes?.[voteKey()]||{};
    if(roomMembers().length>0&&roomMembers().every(([uid])=>votes[uid])){
      session.busy=true;
      setTimeout(()=>resolveVotes().catch(e=>notice(e,true)).finally(()=>{session.busy=false;}),350);
    }
  }
  async function resolveVotes(){
    if(!isHost()||phase()!=='voting')return;
    const m=getMeta(),votes=session.room.votes?.[voteKey()]||{};
    const counts=new Map();for(const [uid,value] of Object.entries(votes)){
      if(!memberFor(uid))continue;
      if(value==='SKIP'&&m.skips>=3)continue;
      if(value!=='SKIP'&&!m.options?.[value])continue;
      counts.set(value,(counts.get(value)||0)+1);
    }
    if(!counts.size)throw makeError('multi.error.atLeastVote');
    const winner=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0][0];
    if(winner==='SKIP'){
      notice(note('multi.notice.skipWon',{},'working'));
      const selection=selectionFromMeta(m),packs=selection.packs;
      await ensurePacksReady(packs);
      const chosen=await MultiCatalog.fourMany(packs,m.difficulty,
        Object.keys({...m.seen,...m.played}),selection.customListId);
      await metaWrite({skips:m.skips+1,ballotKey:`r${m.round}s${m.skips+1}`,options:Object.fromEntries(chosen.items.map(x=>[x.md5,x])),seen:{...m.seen,...Object.fromEntries(seenEntries(packs,chosen.items))},pageNext:chosen.pageNext});
      notice(note('multi.notice.newCharts'));
    }else{
      await metaWrite({selected:winner,played:{...m.played,[winner]:true},phase:'preparing'});notice(note('multi.notice.votingClosed'));
    }
  }
  function autoPrepare(){
    const m=getMeta();
    if(!session.code||m.phase!=='preparing'||!m.selected||session.preparingBusy)return;
    const key=preparationKey(m),me=memberFor(session.uid);
    if(session.prepareFailedKey===key)return; // no retry storm on broken song
    if(me?.readyRound===m.round&&me?.readySong===m.selected)return;
    if(session.preparingKey===key)return;
    session.preparingKey=key;
    // This is intentionally fire-and-forget. Song loading is independent of
    // snapshot refreshing, and the next Firebase event will refresh the UI.
    void prepare(m,key);
  }
  async function prepare(m,key){
    const item=m.options?.[m.selected];if(!item)return;
    const code=session.code;
    session.preparingBusy=true;setDownloadDetail('multi.downloadConnecting');session.downloadStamp=0;
    notice(note('multi.notice.preparing',{},'working'));
    try{
      // AudioContext has already been resumed on the player's room/vote click;
      // this async step must NOT depend on a manual Ready confirmation.
      const buffer=chorus.packageCache.get(item.md5)||await fetchSng(item.md5,(received,total)=>{
        // Present transfer progress at a modest cadence, without triggering
        // extra network requests or touching the song AudioContext.
        if(Date.now()-session.downloadStamp<200 && total!==received)return;
        session.downloadStamp=Date.now();
        session.downloadDetail=total?setDownloadDetail('multi.downloadPercent',{pct:()=>Math.round(received/total*100),received:()=>(received/1048576).toFixed(1),total:()=>(total/1048576).toFixed(1)}):
          setDownloadDetail('multi.downloadReceived',{received:()=>(received/1048576).toFixed(1)});
        const el=document.querySelector('[data-download-detail="yes"]');if(el)el.textContent=session.downloadDetail;
      });
      setDownloadDetail('multi.downloadUnpacking');
      const unpacked=unpackSng(buffer,item);
      setDownloadDetail('multi.downloadDecoding');
      notice(note('multi.notice.decoding',{},'working'));
      const ok=await loadFiles(unpacked.files,{fromSng:true,searchItem:item,difficulty:m.difficulty,keepScreen:true});
      if(!ok||state.song?.difficulty!==m.difficulty)throw makeError('multi.error.prepareDifficulty');
      if(session.code!==code||phase()!=='preparing'||preparationKey()!==key)return;
      state.loadedMd5=item.md5;
      if(session.originalSettings===undefined)session.originalSettings={noFail:state.settings.noFail,openNotes:state.settings.openNotes};
      state.settings.noFail=true;state.settings.openNotes=false;syncPlayableTrack();
      if(!state.song.notes.length)throw makeError('multi.error.noPlayableNotes');
      await request(path(code,`members/${session.slot}`),{method:'PATCH',value:{readyRound:m.round,readySong:item.md5,lastSeen:{'.sv':'timestamp'}}});
      if(session.code===code){screen('multiplayer');notice(note('multi.notice.songReady'));await refresh();}
    }catch(e){
      if(session.code===code){session.prepareFailedKey=key;session.preparingKey='';screen('multiplayer');notice(errorSpec(e),true);renderRoom();}
    }finally{session.preparingBusy=false;}
  }
  // Firebase is the readiness barrier: every client signals 'ready' only
  // after its chart and all audio stems have decoded. No confirmation clicks.
  function maybeAutoStart(){
    if(!isHost()||phase()!=='preparing'||session.autoStartBusy)return;
    const m=getMeta(),members=roomMembers();
    if(!members.length||(battleActive()&&members.length!==2)||!members.every(([,p])=>p.readyRound===m.round&&p.readySong===m.selected))return;
    session.autoStartBusy=true;
    // Start immediately once every participant has decoded the selected song.
    // Use Firebase's timestamp for room state only; song timing is untouched.
    void metaWrite({phase:'playing',startAt:{'.sv':'timestamp'}})
      .catch(e=>notice(makeError('multi.error.autoStart',{detail:()=>String(e?.message||e||'')}),true))
      .finally(()=>{session.autoStartBusy=false;});
  }
  const RESULTS_SECONDS=7;
  function roundResultsEndTime(){
    const m=getMeta(),members=roomMembers(),results=session.room?.roundResults?.[m.round]||{};
    if(!members.length||!members.every(([uid])=>results[uid]))return null;
    // Server timestamp of the LAST submitted score: all browsers show the
    // same intermission deadline, without changing game or audio time.
    const newest=Math.max(...members.map(([uid])=>Number(results[uid]?.createdAt)||0));
    return newest>0?newest+RESULTS_SECONDS*1000:null;
  }
  function renderIntermission(){
    if(!session.code||state.screen!=='results'||!state.game)return;
    const m=getMeta(),members=roomMembers(),results=session.room?.roundResults?.[m.round]||{};
    const box=byId('multiResultsWidget'),board=byId('multiRoundScores'),clock=byId('multiResultsCountdown');
    box.hidden=false;
    board.replaceChildren();
    if(battleActive()){renderBattleResults(board);return;}
    const table=document.createElement('table');table.className='multi-scoreboard';
    const head=document.createElement('thead'),hr=document.createElement('tr');
    for(const label of ['#',t('multi.colPlayer'),t('multi.colRound'),t('multi.colCumulative')])hr.append(elText('th',label));
    head.append(hr);table.append(head);
    const body=document.createElement('tbody');
    const ranking=members.map(([uid,player])=>{
      const current=results[uid]?.score;
      const previous=[1,2,3].filter(r=>r<m.round).reduce((n,r)=>n+(Number(session.room?.roundResults?.[r]?.[uid]?.score)||0),0);
      return {uid,name:player.name,score:Number.isFinite(current)?current:null,total:previous+(Number.isFinite(current)?current:0),registered:player.registered};
    }).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
    ranking.forEach((player,i)=>{
      const tr=elText('tr','',player.uid===session.uid?'multi-intermission-self':'');
      tr.append(elText('td',String(i+1)),elText('td',player.name+(player.registered?' ✅':'')+(player.uid===session.uid?t('multi.youSuffix'):'')),
        elText('td',player.score===null?t('multi.playingCell'):fmt(player.score)),elText('td',fmt(player.total)));
      body.append(tr);
    });
    table.append(body);board.append(table);
    const submitted=members.filter(([uid])=>results[uid]).length;
    const end=roundResultsEndTime();
    if(end===null){
      const stuck=members.filter(([uid,p])=>!results[uid]&&Date.now()-Number(p.lastSeen||0)>SLOW_CONNECTION_MS);
      clock.textContent=stuck.length?t('multi.checkingPlayers'):t('multi.waitingOthers');
      byId('multiResultStatus').textContent=(session.resultSubmitErrorSpec?resolve(session.resultSubmitErrorSpec):session.resultSubmitError)||
        (session.resultSubmitBusy?t('multi.resultSending'):t('multi.resultReceived',{n:()=>submitted,total:()=>members.length}));
    }else{
      const seconds=Math.max(0,Math.ceil((end-Date.now())/1000));
      clock.textContent=m.round===3?t('multi.countdownFinal',{seconds:()=>seconds}):t('multi.countdownNext',{seconds:()=>seconds});
      byId('multiResultStatus').textContent=t('multi.resultRoundDone',{round:()=>m.round});
    }
    const departed=byId('multiDisconnectNotice');
    if(departed){
      const gone=session.departed.filter(p=>p.round===m.round);
      departed.hidden=!gone.length;
      departed.textContent=gone.length?t('multi.disconnectedNote',{names:()=>gone.map(p=>p.name).join(', '),verb:()=>gone.length===1?t('multi.disconnectedOne'):t('multi.disconnectedMany')}):'';
    }
    byId('multiRetryResult').hidden=!session.resultSubmitError;
    updateScoreUI();
  }
  // The next vote begins 7 seconds after the LAST player submitted their
  // result, not 7 seconds after the first one finishes. 
  function maybeAutoNext(){
    if(!isHost()||phase()!=='roundResults'||session.autoNextTimer)return;
    const end=roundResultsEndTime();if(end===null)return;
    const m=getMeta(),key=`${session.code}/${m.round}`;
    if(session.autoNextKey===key)return;
    session.autoNextKey=key;
    session.autoNextTimer=setTimeout(async()=>{
      session.autoNextTimer=null;
      if(!session.code||!isHost()||phase()!=='roundResults'||getMeta().round!==m.round)return;
      try{await next();}
      catch(e){session.autoNextKey='';notice(makeError('multi.error.autoNext',{detail:()=>String(e?.message||e||'')}),true);}
    },Math.max(0,end-Date.now()));
  }
  function scheduleRound(){
    if(phase()!=='playing'||!session.code||session.activeRound===getMeta().round||session.starting)return;
    const m=getMeta(),myself=memberFor(session.uid);
    if(myself?.readyRound!==m.round||myself?.readySong!==m.selected)return;
    if(!state.buffer||state.loadedMd5!==m.selected)return;
    if(session.startTimer)return;
    // No visible or hidden eight-second countdown. Every client starts as
    // soon as it receives 'playing' from Firebase (small network skew remains).
    session.startTimer=setTimeout(async()=>{
      session.startTimer=null;
      if(!session.code||phase()!=='playing'||session.activeRound===m.round)return;
      session.starting=true;
      try{
        state.settings.noFail=true;state.settings.openNotes=false;
        selectTrack(state.song,m.difficulty);
        session.scoreCeiling=theoreticalScoreCeiling(state.song);
        session.scoreCeilingKey=`${session.code}/${m.round}/${m.selected}/${m.difficulty}`;
        liveProgressDirty=true;
        await beginGame();
        session.activeRound=m.round;session.resultSubmitError='';session.resultSubmitErrorSpec=null;session.resultSubmitBusy=false;
        session.liveSentRound=0;session.liveSentScore=-1;
        if(battleActive())battleApplyRoom();
        updateGameWidget();renderLiveProgress();
      }catch(e){notice(makeError('multi.error.startRound',{detail:()=>String(e?.message||e||'')}),true);}
      finally{session.starting=false;}
    },battleActive()?Math.max(0,Number(m.startAt||0)+3500-Date.now()):0);
  }
  async function onSongEnded(){
    if(!session.code||!state.game||session.activeRound!==getMeta().round||!['playing','roundResults'].includes(phase()))return;
    const round=getMeta().round;if(session.submitted.has(round))return;
    session.submitted.add(round);session.resultSubmitBusy=true;session.resultSubmitError='';session.resultSubmitErrorSpec=null;
    const g=state.game,score=Math.max(0,Math.floor(g.score)),accuracy=Math.round(runAccuracy(g,state.song.notes.length)*100)/100;
    const generation=roomGeneration,code=session.code,uid=session.uid;
    await delay(0);
    if(roomGeneration!==generation||state.game!==g){
      if(roomGeneration===generation){session.submitted.delete(round);session.resultSubmitBusy=false;}
      return;
    }
    byId('multiResultsWidget').hidden=false;byId('multiResultStatus').textContent=t('multi.resultPublishing');
    renderIntermission();
    try{
      if(battleActive()&&session.battleLink&&BattleSandbox.snapshot){
        const snap=BattleSandbox.snapshot;
        await session.battleLink.finalize({meter:snap.meter,stored:snap.stored.length,
          lost:snap.meter===0,t:Math.max(0,Math.min(7200,snap.lastTime))});
      }
      if(roomGeneration!==generation||state.game!==g)return;
      await request(path(code,`roundResults/${round}/${uid}`),{method:'PUT',uid,value:{score,accuracy,failed:!!g.failed,createdAt:{'.sv':'timestamp'}}});
      if(roomGeneration!==generation||state.game!==g)return;
      session.resultSubmitBusy=false;
      byId('multiResultStatus').textContent=t('multi.resultSent');
      await refresh();
      if(battleActive())battleCheckEnd();
      updateScoreUI();renderLiveProgress();renderIntermission();
      // Stay on Results: statistics, live room ranking and optional public
      // leaderboard publication remain visible during the intermission.
      if(isHost()){
        // This is a separate phase update; other players remain able to submit.
        if(phase()==='playing'&&!battleActive())await metaWrite({phase:'roundResults'});
      }
    }catch(e){
      if(roomGeneration!==generation||state.game!==g)return;
      session.submitted.delete(round);session.resultSubmitBusy=false;session.resultSubmitErrorSpec=spec('multi.resultResendError',{detail:()=>String(e?.message||e||'')});session.resultSubmitError=resolve(session.resultSubmitErrorSpec);renderIntermission();
    }
  }
  async function retryResult(){session.submitted.delete(getMeta().round);await onSongEnded();}
  async function next(){if(!isHost()||phase()!=='roundResults')return;
    if(getMeta().round===3){await metaWrite({phase:'finished'});if(getMeta().visibility==='public')await publishListing(false);}
    else await openVoting(getMeta().round+1);
  }
  async function takeOver(){
    if(!memberFor(session.uid))return;
    const m=getMeta(),hostLast=memberFor(m.host)?.lastSeen||0;
    if(memberFor(m.host)&&Date.now()-hostLast<OFFLINE_AFTER_MS)throw makeError('multi.error.hostConnected');
    const replacement={...m,host:session.uid,hostSlot:Number(session.slot),updatedAt:{'.sv':'timestamp'}};
    if(replacement.pack==='custom'||replacement.customListId){
      const publicPacks=packsFromMeta(replacement).filter(token=>token!=='custom');
      replacement.pack=publicPacks[0]||'mix';
      replacement.packs=packsToMeta(publicPacks.length?publicPacks:['mix']);
      delete replacement.customListId;
    }
    await request(path(session.code,'meta'),{method:'PUT',value:replacement});
    await refresh();
  }
  function updateGameWidget(){
    const inGame=session.code&&(state.screen==='game'||state.screen==='results');
    byId('multiGameWidget').hidden=!inGame;
    byId('multiResultsWidget').hidden=!(session.code&&state.screen==='results');
    if(inGame){
      byId('multiGameStatus').textContent=t('multi.widgetStatus',{mode:()=>battleActive()?t('multi.widgetModeBattle'):t('multi.widgetModeOnline'),code:()=>session.code,round:()=>getMeta().round,n:()=>roomMembers().length,cap:()=>battleActive()?2:6});
      byId('multiBattleWidget').hidden=!battleActive();
      byId('multiGameRound').textContent=`${statuses[phase()]||phase()} · ${getMeta().difficulty}`;
      updateScoreUI();renderLiveProgress();
    }else {byId('multiScoreProgress').hidden=true;byId('multiBattleWidget').hidden=true;}
  }
  // Battle uses the SAME REST request and SAME SSE room feed as classic rooms.
  // Its transport is installed only for rooms whose metadata explicitly opts in.
  function battleTransport(){
    if(!battleActive())return null;
    const round=getMeta().round;
    if(session.battleLink&&session.battleLinkRound===round)return session.battleLink;
    session.battleLink?.close();
    const code=session.code,uid=session.uid;
    session.battleLink=BattleFirebaseTransport.create({code,round,seat:session.slot,
      write:(part,options)=>request(path(code,part),{...options,uid,silent:true}),
      clock:()=>state.playing&&state.audioCtx?Math.max(0,getSongTime()):0,
      reportError:e=>notice(e,true)});
    session.battleLinkRound=round;
    return session.battleLink;
  }
  function battleApplyRoom(){
    if(!battleActive()||!session.battleLink)return;
    session.battleLink.applyRoom(session.room);
    battleHudDirty=true;
  }
  function battleRival(){
    const opponent=session.slot==='1'?'2':'1';
    const player=session.room?.members?.[opponent];
    const data=session.room?.battle?.[getMeta().round]?.state?.[opponent];
    return {name:player?.name||t('battle.rival'),meter:Number.isFinite(data?.meter)?data.meter:500,
      lost:data?.lost===true||data?.meter===0};
  }
  const localBattleStatus={meter:500,stored:0,lastTime:0};
  let battleHudDirty=true,battleHudMeter=-1;
  function paintBattleMeter(valueId,barId,meter){
    const label=byId(valueId),bar=byId(barId);
    const value=clamp(meter,0,1000);
    const text=Math.round(value/10)+'%',transform='scaleX('+value/1000+')';
    if(label&&label.textContent!==text)label.textContent=text;
    if(bar&&bar.style.transform!==transform)bar.style.transform=transform;
  }
  function updateBattleProgress(){
    if(!battleActive()||!session.battleLink||!BattleSandbox.readStatus(localBattleStatus))return;
    const {meter,stored,lastTime}=localBattleStatus;
    BattleSandbox.paint();
    if(battleHudDirty||battleHudMeter!==meter){
      const opponent=battleRival(),name=byId('multiBattleEnemyName');
      if(name&&name.textContent!==opponent.name)name.textContent=opponent.name;
      paintBattleMeter('multiBattleEnemyValue','multiBattleEnemyMeter',opponent.meter);
      paintBattleMeter('multiBattleMeValue','multiBattleMeMeter',meter);
      battleHudDirty=false;battleHudMeter=meter;
    }
    if(!state.playing||state.paused||phase()!=='playing'||session.activeRound!==getMeta().round)return;
    session.battleLink.publishState({meter,stored,lost:meter===0,t:Math.max(0,Math.min(7200,lastTime))});
    session.battleLink.flush();
    battleCheckEnd();
  }
  function battleCheckEnd(){
    if(!battleActive())return;
    const m=getMeta(),r=m.round;
    if(phase()!=='playing'||session.activeRound!==r||!state.playing||session.battleEndedRound===r)return;
    const rival=battleRival();
    const rivalLeft=roomMembers().length<2&&session.departed.some(p=>p.round===r);
    if(rival.lost||rivalLeft){
      session.battleEndedRound=r;
      session.battleOpponentLost=rivalLeft;
      // The existing endSong -> onSongEnded path publishes the authoritative
      // round result. No parallel score or /scores write is introduced.
      endSong(false);
    }
  }
  function renderBattleResults(board){
    const round=getMeta().round,records=session.room?.roundResults?.[round]||{};
    const raw=session.room?.battle?.[round]||{};
    const seats=['1','2'];
    const members=seats.map(seat=>({seat,player:session.room?.members?.[seat],
      state:raw.state?.[seat],score:records[session.room?.members?.[seat]?.uid]?.score}));
    const departed=session.departed.find(p=>p.round===round);
    // All clients calculate from the SAME published scores and meter states.
    let outcome;
    if(departed){
      const survivor=members.find(x=>x.player&&x.player.uid!==departed.uid);
      outcome={winner:survivor?.player?.uid||null,reason:'abandono'};
    }else if(members.every(x=>x.player)&&members.every(x=>Number.isFinite(x.score))){
      outcome=Battle.winner({players:members.map(x=>({id:x.player.uid,
        meter:Number.isFinite(x.state?.meter)?x.state.meter:500,score:x.score})),songEnded:true});
    }else{
      outcome={winner:null,reason:'pending'};
    }
    const reasonKey={meter:'multi.battleReason.meter',score:'multi.battleReason.score',draw:'multi.battleReason.draw',
      'draw-meter':'multi.battleReason.drawMeter',abandono:'multi.battleReason.abandon',pending:'multi.battleReason.pending'}[outcome.reason];
    const reason=reasonKey?t(reasonKey):outcome.reason;
    const winnerName=members.find(x=>x.player?.uid===outcome.winner)?.player?.name||t('multi.battlePending');
    const heading=elText('h3',outcome.reason==='draw'||outcome.reason==='draw-meter'?t('multi.battleDraw',{reason:()=>reason}):
      outcome.winner?t('multi.battleWinner',{name:()=>winnerName,reason:()=>reason}):t('multi.battlePendingHeading',{reason:()=>reason}));
    board.append(heading);
    const table=document.createElement('table');table.className='multi-scoreboard';
    const header=document.createElement('tr');for(const name of [t('multi.colPlayer'),t('multi.colScore'),t('multi.colRock'),t('multi.colAttacksSent'),t('multi.colAttacksLanded')])header.append(elText('th',name));
    const head=document.createElement('thead');head.append(header);table.append(head);
    const body=document.createElement('tbody');
    for(const entry of members){
      const row=document.createElement('tr');
      const ownEvents=Object.values(raw.events?.[entry.seat]||{}).filter(Boolean);
      const otherSeat=entry.seat==='1'?'2':'1';
      const receiverTime=raw.state?.[otherSeat]?.t;
      const landed=ownEvents.filter(e=>Number.isFinite(receiverTime)&&Number(e.effectAt)<=receiverTime).length;
      for(const value of [entry.player?.name||t('multi.battlePlayerFallback'),Number.isFinite(entry.score)?fmt(entry.score):t('multi.battlePending'),
        entry.state?Math.round(entry.state.meter/10)+'%':t('multi.battlePending'),String(ownEvents.length),String(landed)])row.append(elText('td',value));
      body.append(row);
    }
    table.append(body);board.append(table);
    byId('multiResultStatus').textContent=outcome.reason==='pending'?t('multi.battleWaitingResults'):
      t('multi.battleResultStatus',{reason:()=>reason});
    const notice=byId('multiDisconnectNotice');if(notice)notice.hidden=true;
    byId('multiRetryResult').hidden=!session.resultSubmitError;
    updateScoreUI();
  }
  function init(){
    byId('multiResultsRoom').addEventListener('click',()=>{screen('multiplayer');refresh().catch(()=>{});});
    byId('multiOpen').addEventListener('click',()=>{screen('multiplayer');notice(note('multi.notice.open'));void sweepPublicRooms();});
    byId('multiCreate').addEventListener('click',create);byId('multiJoin').addEventListener('click',()=>join());
    byId('multiPack').addEventListener('change',updatePacks);
    byId('multiPackButton').addEventListener('click',(e)=>{
      e.preventDefault();
      e.stopPropagation();
      if(session.packPicker?.open){closePackPicker();return;}
      openPackPicker({
        trigger:byId('multiPackButton'),
        packs:session.packs,
        customListId:session.customListId,
        difficulty:currentDifficulty(),
        onSelect:(next)=>{
          setPacks(next.packs,currentDifficulty(),next.customListId);
        }
      });
    });
    const packClear=byId('multiPackClear');
    if(packClear)packClear.addEventListener('click',clearPackSelection);
    const packConfirm=byId('multiPackConfirm');
    if(packConfirm)packConfirm.addEventListener('click',confirmPackSelection);
    byId('multiPackClose').addEventListener('click',(e)=>{e.preventDefault();closePackPicker();});
    const packModal=byId('multiPackModal');
    if(packModal)packModal.addEventListener('click',e=>{if(e.target===packModal)closePackPicker();});
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||!session.packPicker?.open)return;
      e.preventDefault();closePackPicker();
    },true);
    const packSearch=byId('multiPackSearch');
    if(packSearch)packSearch.addEventListener('input',()=>{
      if(!session.packPicker)return;
      session.packPicker.filter=packSearch.value;
      renderPackResults();
    });
    const packDifficulty=byId('multiDifficulty');
    if(packDifficulty)packDifficulty.addEventListener('change',()=>{
      setPacks(session.packs,currentDifficulty(),session.customListId);
      renderPackPicker();
    });
    updatePacks();
    byId('multiSearch').addEventListener('click',discover);
    byId('multiLeave').addEventListener('click',leave);byId('multiGameExit').addEventListener('click',leave);
    byId('multiResultsExit').addEventListener('click',leave);byId('multiRetryResult').addEventListener('click',retryResult);
    byId('multiRefreshRoom').addEventListener('click',async()=>{
      UiFeedback.busy('multiRefreshRoom',true);
      try{await refresh();UiFeedback.toast('success',t('multi.notice.updated'));}
      catch(e){notice(e,true);}
      finally{UiFeedback.busy('multiRefreshRoom',false);}
    });
    byId('multiNextRound').addEventListener('click',next);
    byId('multiName').value=loadLeaderboardNickname()||'';
    const share=new URLSearchParams(location.search).get('room');
    if(validCode(String(share||'').toUpperCase())){byId('multiCode').value=share.toUpperCase();}
    byId('multiCopy').addEventListener('click',()=>{
      const url=new URL(location.href);url.searchParams.set('room',session.code);
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url.toString()).then(()=>notice(note('multi.notice.linkCopied'))).catch(()=>notice(url.toString()));
      else notice(url.toString());
    });
    // Online matches cannot be restarted or paused locally: that would make
    // scoring incomparable. These intercept only when an online song is live.
    document.addEventListener('keydown',e=>{
      if(!session.code||state.settingsOpen||(state.screen!=='game'&&state.screen!=='results'))return;
      // Do not swallow shortcuts while a player is typing a nickname in Results.
      if(keyboardIsEditing(e))return;
      if(e.ctrlKey||e.metaKey||e.altKey)return; // browser refresh is allowed; it leaves the match
      if(e.code===state.keys[RESTART_KEY_INDEX]||(state.screen==='game'&&e.code===state.keys[PAUSE_KEY_INDEX])){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    for(const id of ['retryBtn','resultsDifficulty','settingsBtn']){
      byId(id).addEventListener('click',e=>{
        if(!session.code)return;
        e.stopImmediatePropagation();e.preventDefault();
        if(byId('multiResultStatus'))byId('multiResultStatus').textContent=t('multi.interceptNotice');
      },true);
    }
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&session.code){
        // Web Audio keeps its original song position; do not pause/restart it.
        if(state.playing&&!state.paused&&state.audioCtx?.state==='suspended')state.audioCtx.resume().catch(()=>{});
        if(session.stream?.readyState!==1)refresh().catch(()=>{});
      }
    });
    window.addEventListener('pagehide',leaveBeacon);
  }
  function applyI18nMultiplayer(){
    updatePacks();
    renderPackPicker();
    renderNotice();
    if(session.code){
      liveProgressDirty=true;battleHudDirty=true;
      for(const row of scoreRows.values())row.titleName=null;
      if(state.screen!=='game')renderRoom();
      const current=phase();
      if(current==='roundResults'||current==='finished')renderIntermission();
      updateGameWidget();
      updateScoreUI();
      const status=byId('multiResultStatus');
      if(status&&session.resultSubmitErrorSpec)status.textContent=resolve(session.resultSubmitErrorSpec);
    }
  }
  if(typeof I18n!=='undefined'&&typeof I18n.onChange==='function')I18n.onChange(applyI18nMultiplayer);
  return Object.freeze({init,onSongEnded,leave,updateScoreUI,updatePacks,applyI18nMultiplayer,battleTransport,battleApplyRoom,battleRival,battleCheckEnd,get battleActive(){return battleActive();},get active(){return !!session.code;},get session(){return session;}});
})();
Multiplayer.init();
