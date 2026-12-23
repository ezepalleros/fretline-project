'use strict';
// FRETLINE multiplayer · purposefully limited Chorus catalog. These are
// search/filter rules, NOT claims that a chart is an official release.
// The MD5 from Chorus pins the exact chart every player downloads.
const MULTI_PACKS=Object.freeze({
  mix:{label:'Mix de guitarra',query:'the',match:()=>true,description:'Variedad de géneros; solo charts con guitarra y dificultad compatible.'},
  rock:{label:'Rock & Hard Rock',query:'rock',match:r=>/rock|blues/i.test(r.genre||''),description:'Rock, hard rock y blues rock.'},
  metal:{label:'Metal Mayhem',query:'metal',match:r=>/metal|deathcore|djent|grindcore/i.test(r.genre||''),description:'Metal y sus subgéneros.'},
  alternative:{label:'Alternative / Indie',query:'alternative',match:r=>/alternative|indie|emo|punk|grunge|post-hardcore/i.test(r.genre||''),description:'Alternative, indie, punk y post-hardcore.'},
  custom:{label:'Mi lista personalizada',query:'',match:()=>false,description:'Lista privada del administrador, con filtros y canciones guardadas.'},
  legacy:{label:'Guitar Hero Legacy',query:'',match:r=>!!MultiGhLegacy.find(r),description:'Canciones de los setlists comprobados de Guitar Hero II, III, World Tour y Warriors of Rock. Sin pruebas ni batallas.'}
});
// Local pack tokens. Catalogs load after this file, so every access goes
// through typeof guards and the index is built lazily on first use.
const MULTI_GAME_SOURCES=Object.freeze([
  {token:'game_gh1',key:'gh1',label:'Guitar Hero I',cover:'gh1.png'},
  {token:'game_gh2',key:'gh2',label:'Guitar Hero II',cover:'gh2.png'},
  {token:'game_gh80s',key:'gh80s',label:'Encore: Rocks the 80s',cover:'gh80s.png'},
  {token:'game_gh3',key:'gh3',label:'Guitar Hero III',cover:'gh3.png'},
  {token:'game_ghwt',key:'ghwt',label:'World Tour',cover:'ghwt.png'},
  {token:'game_ghot',key:'ghot',label:'On Tour (DS)',cover:'ghot.png'},
  {token:'game_ghotd',key:'ghotd',label:'On Tour: Decades',cover:'ghotd.png'},
  {token:'game_ghotmh',key:'ghotmh',label:'On Tour: Modern Hits',cover:'ghotmh.png'},
  {token:'game_gh5',key:'gh5',label:'Guitar Hero 5',cover:'gh5.png?v=1.3.97-gh5-cover'},
  {token:'game_ghwor',key:'ghwor',label:'Warriors of Rock',cover:'ghwor.png'},
  {token:'game_band-hero',key:'band-hero',label:'Band Hero',cover:'band-hero.png'},
  {token:'game_gh-live',key:'gh-live',label:'Guitar Hero Live',cover:'gh-live.png'},
  {token:'game_rb',key:'rb',label:'Rock Band',cover:'rb.png'},
  {token:'game_rb2',key:'rb2',label:'Rock Band 2',cover:'rb2.png'},
  {token:'game_rb3',key:'rb3',label:'Rock Band 3',cover:'rb3.png'},
  {token:'game_rb4',key:'rb4',label:'Rock Band 4',cover:'rb4.png'}
]);
const MULTI_BAND_SLUGS=Object.freeze([
  'aerosmith','avenged-sevenfold','blink-182','buckethead','dragonforce','foo-fighters',
  'green-day','guns-n-roses','iron-maiden','lamb-of-god','linkin-park','megadeth',
  'metallica','my-chemical-romance','nirvana','red-hot-chili-peppers','slipknot',
  'the-beatles','the-offspring','van-halen','weezer'
]);
const MultiCatalog=(()=>{
  // All requests remain explicit: one vote/skip produces a bounded search.
  // Cache pages only in this tab's memory and keep the room's already-offered
  // chart IDs in Firebase so every participant sees the same four options.
  const cache=new Map();
  const MAX_PAGES_PER_BALLOT=6;
  const MIN_POOL_SIZE=14;
  const MIN_PACK_SONGS=10;
  const MAX_MULTI_PACKS=8;
  const shuffle=items=>{
    const copy=items.slice();
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  };
  const t=key=>typeof I18n!=='undefined'?I18n.t(key):key;
  function gameCatalog(key){
    switch(key){
      case 'gh1': return typeof GH1Catalog!=='undefined'?GH1Catalog:null;
      case 'gh2': return typeof GH2Catalog!=='undefined'?GH2Catalog:null;
      case 'gh80s': return typeof GH80Catalog!=='undefined'?GH80Catalog:null;
      case 'gh3': return typeof GH3Catalog!=='undefined'?GH3Catalog:null;
      case 'ghwt': return typeof GHWorldTourCatalog!=='undefined'?GHWorldTourCatalog:null;
      case 'ghot': return typeof GHOnTourCatalog!=='undefined'?GHOnTourCatalog:null;
      case 'ghotd': return typeof GHOnTourDecadesCatalog!=='undefined'?GHOnTourDecadesCatalog:null;
      case 'ghotmh': return typeof GHOnTourModernHitsCatalog!=='undefined'?GHOnTourModernHitsCatalog:null;
      case 'gh5': return typeof GH5Catalog!=='undefined'?GH5Catalog:null;
      case 'ghwor': return typeof GHWarriorsCatalog!=='undefined'?GHWarriorsCatalog:null;
      case 'band-hero': return typeof BandHeroCatalog!=='undefined'?BandHeroCatalog:null;
      case 'gh-live': return typeof GHLiveCatalog!=='undefined'?GHLiveCatalog:null;
      case 'rb': return typeof RockBandCatalog!=='undefined'?RockBandCatalog:null;
      case 'rb2': return typeof RockBand2Catalog!=='undefined'?RockBand2Catalog:null;
      case 'rb3': return typeof RockBand3Catalog!=='undefined'?RockBand3Catalog:null;
      case 'rb4': return typeof RockBand4Catalog!=='undefined'?RockBand4Catalog:null;
      default: return null;
    }
  }
  function gameSource(token){return MULTI_GAME_SOURCES.find(source=>source.token===token)||null;}
  function genreView(){
    return typeof Setlist!=='undefined'&&Setlist&&typeof Setlist.genreCatalog==='function'?Setlist.genreCatalog():null;
  }
  function genreTokenParts(pack){
    const match=/^genre_([a-z]{1,12})_([a-z]{1,14})$/.exec(pack||'');
    return match?{category:match[1],sub:match[2]}:null;
  }
  function isLocalPack(pack){
    if(pack==='game_all')return true;
    if(gameSource(pack))return true;
    if(typeof pack==='string'&&pack.startsWith('band_'))return MULTI_BAND_SLUGS.includes(pack.slice(5));
    const parts=genreTokenParts(pack);
    if(!parts)return false;
    const view=genreView();
    if(!view)return true;
    return view.categories.some(category=>category.id===parts.category&&
      category.subgenres.some(sub=>sub.id===parts.sub));
  }
  function supported(pack){return !!MULTI_PACKS[pack]||isLocalPack(pack);}
  function normalizeSongPart(value){
    return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  }
  // FNV-1a hash with a Firebase-safe prefix. Same idea as MultiGhLegacy.key,
  // but always returns a key even when the chart is not in the legacy setlist.
  function songKeyOf(item){
    const source=`${normalizeSongPart(item?.artist)}|${normalizeSongPart(item?.name)}`;
    let hash=2166136261;
    for(const char of source){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}
    return 'sg_'+(hash>>>0).toString(16).padStart(8,'0');
  }
  function validChart(item,difficulty){
    if(!item||!/^[a-f\d]{32}$/i.test(item.md5||''))return false;
    const hits=item.notesData?.noteCounts;
    if(!Array.isArray(hits)||!hits.some(n=>n.instrument==='guitar'&&n.difficulty===String(difficulty||'').toLowerCase()&&n.count>0))return false;
    return Number.isFinite(item.song_length)&&item.song_length>=30000&&item.song_length<=12*60*1000;
  }
  function valid(item,difficulty,pack){
    return validChart(item,difficulty)&&!!MULTI_PACKS[pack]&&MULTI_PACKS[pack].match(item);
  }
  const localIndexCache=new Map();
  let localIndexRevision=-1;
  function localIndex(difficulty){
    if(typeof CatalogLoader!=='undefined'&&localIndexRevision!==CatalogLoader.revision){
      localIndexCache.clear();localIndexRevision=CatalogLoader.revision;
    }
    const cacheKey=String(difficulty||'');
    if(localIndexCache.has(cacheKey))return localIndexCache.get(cacheKey);
    const index={songs:new Map(),tokens:new Map()};
    const addToken=(token,key,item)=>{
      let pool=index.tokens.get(token);
      if(!pool){pool=new Map();index.tokens.set(token,pool);}
      if(!pool.has(key))pool.set(key,item);
    };
    const addSong=(item,meta={})=>{
      if(!validChart(item,difficulty))return;
      const key=songKeyOf(item);
      let song=index.songs.get(key);
      if(!song){song={item,gameLabel:meta.gameLabel||''};index.songs.set(key,song);}
      if(meta.gameToken){
        addToken(meta.gameToken,key,item);
        addToken('game_all',key,item);
      }
      if(meta.bandToken)addToken(meta.bandToken,key,item);
    };
    for(const source of MULTI_GAME_SOURCES){
      const catalog=gameCatalog(source.key);
      if(!catalog||!Array.isArray(catalog.entries))continue;
      for(const entry of catalog.entries){
        for(const item of [entry.item,...(Array.isArray(entry.alternates)?entry.alternates:[])]){
          addSong(item,{gameToken:source.token,gameLabel:source.label});
        }
      }
    }
    if(typeof BandChorusMatchesCatalog!=='undefined'&&BandChorusMatchesCatalog){
      for(const slug of MULTI_BAND_SLUGS){
        const band=BandChorusMatchesCatalog[slug];
        if(!band||!Array.isArray(band.entries))continue;
        for(const item of band.entries)addSong(item,{bandToken:`band_${slug}`});
      }
    }
    if(typeof ChorusDataCatalog!=='undefined'&&ChorusDataCatalog){
      const charts=typeof ChorusDataCatalog.all==='function'?ChorusDataCatalog.all():
        (Array.isArray(ChorusDataCatalog.entries)?ChorusDataCatalog.entries:[]);
      for(const item of charts)addSong(item,{});
    }
    // Genre membership is computed once per unique genre string, then reused
    // by every chart with that genre.
    const view=genreView();
    if(view){
      const tokenCache=new Map();
      for(const [key,song] of index.songs){
        const genre=view.normalize(song.item?.genre);
        if(!genre)continue;
        let tokens=tokenCache.get(genre);
        if(!tokens){
          tokens=[];
          for(const category of view.categories){
            for(const sub of category.subgenres){
              if(view.match({genre},category.id,sub.id))tokens.push(`genre_${category.id}_${sub.id}`);
            }
          }
          tokenCache.set(genre,tokens);
        }
        for(const token of tokens)addToken(token,key,song.item);
      }
    }
    localIndexCache.set(cacheKey,index);
    return index;
  }
  function localPool(pack,difficulty){
    if(!isLocalPack(pack))return null;
    return localIndex(difficulty).tokens.get(pack)||new Map();
  }
  function packLabel(pack){
    if(pack==='custom')return t('multi.customList');
    if(pack==='game_all')return t('multi.packPicker.allGames');
    const source=gameSource(pack);
    if(source)return source.label;
    if(typeof pack==='string'&&pack.startsWith('band_')){
      const slug=pack.slice(5);
      const band=typeof BandChorusMatchesCatalog!=='undefined'&&BandChorusMatchesCatalog?BandChorusMatchesCatalog[slug]:null;
      return band&&band.name?band.name:pack;
    }
    const parts=genreTokenParts(pack);
    if(parts){
      const view=genreView();
      const category=view&&view.categories.find(item=>item.id===parts.category);
      if(!category)return pack;
      const sub=category.subgenres.find(item=>item.id===parts.sub);
      if(!sub)return pack;
      return parts.sub==='all'?t(category.labelKey):`${t(category.labelKey)} · ${t(sub.labelKey)}`;
    }
    switch(pack){
      case 'mix': return t('multi.packMix');
      case 'rock': return t('multi.packRock');
      case 'metal': return t('multi.packMetal');
      case 'alternative': return t('multi.packAlternative');
      case 'legacy': return t('multi.packLegacy');
      default: return pack;
    }
  }
  function packGroups(){
    const groups={quick:['mix','rock','metal','alternative','legacy'],games:[],bands:[],genres:[]};
    groups.games.push({token:'game_all',label:t('multi.packPicker.allGames'),cover:''});
    for(const source of MULTI_GAME_SOURCES)groups.games.push({token:source.token,label:source.label,cover:source.cover});
    for(const slug of MULTI_BAND_SLUGS){
      const band=typeof BandChorusMatchesCatalog!=='undefined'&&BandChorusMatchesCatalog?BandChorusMatchesCatalog[slug]:null;
      const name=band&&band.name?band.name:slug;
      const image=typeof BandImagesCatalog!=='undefined'&&BandImagesCatalog?BandImagesCatalog[name]||'':'';
      groups.bands.push({token:`band_${slug}`,label:name,image});
    }
    const view=genreView();
    if(view){
      groups.genres=view.categories.map(category=>({
        id:category.id,
        label:t(category.labelKey),
        subs:category.subgenres.map(sub=>({
          token:`genre_${category.id}_${sub.id}`,
          label:sub.id==='all'?t(category.labelKey):t(sub.labelKey)
        }))
      }));
    }
    return groups;
  }
  function localPackReady(pack){
    if(!isLocalPack(pack))return true;
    if(pack==='game_all'){
      if(typeof CatalogLoader!=='undefined'&&CatalogLoader&&typeof CatalogLoader.libraryReady==='function')
        return CatalogLoader.libraryReady();
      return MULTI_GAME_SOURCES.some(source=>gameCatalog(source.key));
    }
    const source=gameSource(pack);
    if(source)return !!gameCatalog(source.key);
    if(typeof pack==='string'&&pack.startsWith('band_')){
      const slug=pack.slice(5);
      return !!(typeof BandChorusMatchesCatalog!=='undefined'&&BandChorusMatchesCatalog&&BandChorusMatchesCatalog[slug]);
    }
    const parts=genreTokenParts(pack);
    if(parts){
      if(typeof CatalogLoader!=='undefined'&&CatalogLoader&&typeof CatalogLoader.libraryReady==='function')
        return CatalogLoader.libraryReady();
      return !!(genreView()&&typeof ChorusDataCatalog!=='undefined'&&ChorusDataCatalog);
    }
    return true;
  }
  function localPackCount(pack,difficulty){
    if(!isLocalPack(pack))return null;
    if(!localPackReady(pack))return null;
    return localPool(pack,difficulty).size;
  }
  function packCount(pack,difficulty){
    return localPackCount(pack,difficulty);
  }
  function pickerGroups(difficulty,minSongs=MIN_PACK_SONGS){
    const base=packGroups();
    const count=token=>packCount(token,difficulty);
    const keep=token=>{
      const n=count(token);
      return typeof n!=='number' || n>=minSongs;
    };
    return {
      quick:base.quick.slice(),
      games:base.games.filter(item=>keep(item.token)).map(item=>({...item,count:count(item.token)||0})),
      bands:base.bands.filter(item=>keep(item.token)).map(item=>({...item,count:count(item.token)||0})),
      genres:base.genres.map(category=>({...category,
        subs:category.subs.filter(item=>keep(item.token)).map(item=>({...item,count:count(item.token)||0}))
      })).filter(category=>category.subs.length)
    };
  }
  function sanitizePacks(packs,difficulty,minSongs=MIN_PACK_SONGS,fallback=true){
    const list=Array.isArray(packs)?packs:[packs];
    const out=[];
    let hadExplicit=false;
    for(const raw of list){
      const pack=String(raw||'');
      if(!pack||pack==='custom')continue;
      hadExplicit=true;
      if(!supported(pack))continue;
      if(isLocalPack(pack)){
        const n=localPackCount(pack,difficulty);
        // If catalog data is not loaded yet, keep the pack: validate later when
        // the actual ballot is built (after loading). Never drop an explicit
        // selection just because its count is temporarily unknown.
        if(typeof n==='number' && n<minSongs)continue;
      }
      if(!out.includes(pack))out.push(pack);
      if(out.length>=MAX_MULTI_PACKS)break;
    }
    if(out.length)return out;
    // Never silently replace an explicit pack selection with "mix".
    if(hadExplicit)return [];
    return fallback?['mix']:[];
  }
  function listPool(list,difficulty){
    if(!list)return [];
    const allowed=typeof Accounts!=='undefined'&&Accounts&&typeof Accounts.allowed==='function'?
      item=>Accounts.allowed(item,list,difficulty):()=>true;
    const pool=new Map();
    for(const item of Object.values(list.songs||{})){
      if(!validChart(item,difficulty)||!allowed(item))continue;
      const key=String(item.md5).toLowerCase();
      if(!pool.has(key))pool.set(key,item);
    }
    return [...pool.values()];
  }
  function localFour(pack,difficulty,excluded){
    const pool=localPool(pack,difficulty);
    const blocked=new Set((excluded||[]).map(key=>String(key).toLowerCase()));
    const available=shuffle([...pool].filter(([key,item])=>!blocked.has(key)&&!blocked.has(String(item.md5).toLowerCase())).map(([,item])=>item));
    if(available.length<4){
      const error=Error('PACK_POOL');
      error.i18nKey='multi.error.packPool';
      error.i18nVars={n:available.length,difficulty};
      throw error;
    }
    return {items:available.slice(0,4).map(item=>{
      const source=gameSource(pack);
      const label=source?source.label:(pack==='game_all'?(localIndex(difficulty).songs.get(songKeyOf(item))?.gameLabel||''):'');
      return compactLocal(item,difficulty,label);
    }),pageNext:1};
  }
  function coverFields(item){
    const art=String(item.albumArtMd5||'').trim().toLowerCase();
    const external=Array.isArray(item.coverImageUrls)?item.coverImageUrls.filter(url=>typeof url==='string').slice(0,3):[];
    return {
      ...(/^[a-f0-9]{32}$/.test(art)&&{albumArtMd5:art}),
      ...(typeof item.localCoverUrl==='string'&&item.localCoverUrl&&{localCoverUrl:item.localCoverUrl}),
      ...(external.length&&{coverImageUrls:external})
    };
  }
  function compactLocal(item,difficulty,game){
    return {...coverFields(item),md5:item.md5.toLowerCase(),name:displaySongText(item.name).slice(0,100),artist:displaySongText(item.artist).slice(0,90),
      charter:displaySongText(item.charter).slice(0,90),genre:displaySongText(item.genre).slice(0,60),song_length:item.song_length,
      game:game||'',notesData:{noteCounts:item.notesData.noteCounts.filter(n=>n.instrument==='guitar'&&n.difficulty===String(difficulty||'').toLowerCase()).map(n=>({instrument:'guitar',difficulty:n.difficulty,count:n.count}))}};
  }
  // Legacy is different from genre packs: search for *specific verified
  async function page(pack,difficulty,p){
    const key=`${pack}/${difficulty}/${p}`;
    if(cache.has(key))return cache.get(key);
    const response=await fetch('https://api.enchor.us/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({search:MULTI_PACKS[pack].query,page:p,instrument:'guitar',difficulty:difficulty.toLowerCase(),drumType:null,drumsReviewed:false,source:'website'})});
    if(response.status===429)throw new Error('Chorus limitó las búsquedas (429). Intentá más tarde.');
    if(!response.ok)throw new Error(`Chorus respondió HTTP ${response.status}.`);
    const payload=await response.json();
    if(!Array.isArray(payload?.data))throw new Error('Respuesta inesperada de Chorus.');
    const items=payload.data.filter(x=>valid(x,difficulty,pack)).map(x=>({...coverFields(x),md5:x.md5.toLowerCase(),name:displaySongText(x.name).slice(0,100),artist:displaySongText(x.artist).slice(0,90),charter:displaySongText(x.charter).slice(0,90),genre:displaySongText(x.genre).slice(0,60),song_length:x.song_length,notesData:{noteCounts:x.notesData.noteCounts.filter(n=>n.instrument==='guitar'&&n.difficulty===difficulty.toLowerCase()).map(n=>({instrument:'guitar',difficulty:n.difficulty,count:n.count}))}}));
    const result={items,found:Number(payload.found)||0,pageSize:payload.data.length};
    cache.set(key,result);
    return result;
  }
  // Legacy is different from genre packs: search for *specific verified
  // songs*, then cross-check title AND artist with the local GH setlist.
  // A chart credit saying Neversoft/Harmonix is NOT enough. No extra APIs.
  // Requests are sequential, bounded, and cached in memory by song/difficulty.
  const legacyCache=new Map();
  const MAX_LEGACY_REQUESTS_PER_BALLOT=20;
  function compact(item,difficulty){
    const game=MultiGhLegacy.find(item);
    return {...coverFields(item),md5:item.md5.toLowerCase(),name:displaySongText(item.name).slice(0,100),artist:displaySongText(item.artist).slice(0,90),
      charter:displaySongText(item.charter).slice(0,90),genre:displaySongText(item.genre).slice(0,60),song_length:item.song_length,
      game:game?.game||'',notesData:{noteCounts:item.notesData.noteCounts.filter(n=>n.instrument==='guitar'&&n.difficulty===difficulty.toLowerCase()).map(n=>({instrument:'guitar',difficulty:n.difficulty,count:n.count}))}};
  }
  async function legacySearch(song,difficulty){
    const key=`${difficulty}/${MultiGhLegacy.key(song)}`;
    if(legacyCache.has(key))return legacyCache.get(key);
    // Search by song title only: the search text is not a guaranteed
    // structured title+artist query. Cross-check the actual response instead.
    const response=await fetch('https://api.enchor.us/search',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({search:song.title,page:1,instrument:'guitar',difficulty:difficulty.toLowerCase(),drumType:null,drumsReviewed:false,source:'website'})
    });
    if(response.status===429)throw Error('Chorus limitó las búsquedas (429). Intentá más tarde.');
    if(!response.ok)throw Error(`Chorus respondió HTTP ${response.status}.`);
    const payload=await response.json();
    if(!Array.isArray(payload?.data))throw Error('Respuesta inesperada de Chorus.');
    const wanted=MultiGhLegacy.key(song);
    const items=payload.data.filter(item=>valid(item,difficulty,'legacy')&&MultiGhLegacy.key(item)===wanted)
      .sort((a,b)=>MultiGhLegacy.rank(b)-MultiGhLegacy.rank(a))
      .map(item=>compact(item,difficulty));
    legacyCache.set(key,items);
    return items;
  }
  async function legacyFour(difficulty,excluded){
    const blocked=new Set((excluded||[]).map(x=>String(x).toLowerCase()));
    const choices=new Map();
    const order=shuffle(MultiGhLegacy.songs);
    let requests=0;
    // First check the in-memory cache; don't call Chorus again for a known
    // song. Never offer a second chart version of an already-offered song.
    for(const song of order){
      const key=MultiGhLegacy.key(song),cacheKey=`${difficulty}/${key}`;
      if(blocked.has(key)||!legacyCache.has(cacheKey))continue;
      const eligible=legacyCache.get(cacheKey).filter(x=>!blocked.has(x.md5)&&!blocked.has(MultiGhLegacy.key(x)));
      if(eligible.length&&!choices.has(key))choices.set(key,eligible[0]);
    }
    if(choices.size<4){
      for(const song of order){
        if(choices.size>=6||requests>=MAX_LEGACY_REQUESTS_PER_BALLOT)break;
        const key=MultiGhLegacy.key(song),cacheKey=`${difficulty}/${key}`;
        if(blocked.has(key)||legacyCache.has(cacheKey))continue;
        // Strictly one request at a time. Do not retry failed calls.
        if(requests)await new Promise(resolve=>setTimeout(resolve,120)); // modest request spacing for the community API
        const results=await legacySearch(song,difficulty);requests++;
        const eligible=results.filter(x=>!blocked.has(x.md5)&&!blocked.has(MultiGhLegacy.key(x)));
        if(eligible.length&&!choices.has(key))choices.set(key,eligible[0]);
      }
    }
    if(choices.size<4)throw Error(`Solo encontré ${choices.size}/4 canciones verificadas con guitarra ${difficulty}. Probá otro pack o dificultad; Chorus no tiene suficientes charts compatibles en los resultados consultados.`);
    return {items:shuffle([...choices.values()]).slice(0,4),pageNext:1};
  }

  // Sampling from a random mix of Chorus pages prevents the same first four
  // songs from appearing at the start of every new room or round. We only
  // query the server for missing pages and never search while the user types.
  async function four(pack,difficulty,excluded,customListId=''){
    if(isLocalPack(pack))return localFour(pack,difficulty,excluded);
    if(pack==='custom'){
      if(typeof Accounts==='undefined'||!Accounts.registered())throw Error('Necesitás una cuenta para usar listas personalizadas.');
      const list=Accounts.getList(customListId);
      if(!list)throw Error('La lista personalizada no está disponible para este administrador.');
      const blocked=new Set((excluded||[]).map(x=>String(x).toLowerCase()));
      const available=shuffle(Object.values(list.songs||{}).filter(x=>
        !blocked.has(x.md5)&&valid(x,difficulty,'mix')&&Accounts.allowed(x,list,difficulty)));
      if(available.length<4)throw Error(`Tu lista tiene ${available.length}/4 canciones nuevas compatibles con ${difficulty}. Agregá más canciones desde Chorus.`);
      return {items:available.slice(0,4),pageNext:1};
    }
    if(pack==='legacy')return legacyFour(difficulty,excluded);
    const blocked=new Set((excluded||[]).map(x=>String(x).toLowerCase()));
    const base=await page(pack,difficulty,1); // count, size and cached page
    const totalPages=Math.max(1,Math.ceil(base.found/Math.max(1,base.pageSize)));
    const pages=shuffle(Array.from({length:Math.min(totalPages,40)-1},(_,i)=>i+2));
    const seen=new Map();
    const collect=record=>{
      for(const item of record.items){if(!blocked.has(item.md5))seen.set(item.md5,item);}
    };
    // Reuse previously visited pages before making any new request, so skips
    // and later rounds do not repeatedly hammer a donation-funded service.
    for(const [key,value] of cache){
      if(key.startsWith(`${pack}/${difficulty}/`))collect(value);
    }
    // Pull at least two different randomly selected pages for a fresh ballot
    // whenever available, so a popular first page doesn't dominate the list.
    let fetched=1;
    let sampled=0;
    for(const p of pages){
      if(fetched>=MAX_PAGES_PER_BALLOT)break;
      const key=`${pack}/${difficulty}/${p}`;
      if(!cache.has(key)){
        collect(await page(pack,difficulty,p));
        fetched++;
      }else collect(cache.get(key));
      sampled++;
      if(seen.size>=MIN_POOL_SIZE && sampled>=2)break;
    }
    const options=shuffle([...seen.values()]);
    if(options.length<4)throw new Error(`Solo encontré ${options.length}/4 charts nuevos para este pack y dificultad. Probá otro pack o dificultad.`);
    return {items:options.slice(0,4),pageNext:1}; // legacy field retained for existing room rules
  }
  async function fourMany(packs,difficulty,excluded,customListId=''){
    const customId=String(customListId||'');
    // A personal list can be combined with public packs. In that case an empty
    // pack list must not silently fall back to the Chorus mix.
    const tokens=sanitizePacks(packs,difficulty,MIN_PACK_SONGS,!customId);
    const blocked=new Set((excluded||[]).map(key=>String(key).toLowerCase()));
    const chosen=new Map();
    const add=(item,sourcePack)=>{
      const md5=String(item?.md5||'').toLowerCase();
      if(!md5||blocked.has(md5)||chosen.has(md5))return;
      chosen.set(md5,{...item,md5,sourcePack});
    };
    let customCandidates=[];
    if(customId){
      try{
        if(typeof Accounts!=='undefined'&&Accounts&&typeof Accounts.getList==='function'&&
          typeof Accounts.registered==='function'&&Accounts.registered()){
          const list=Accounts.getList(customId);
          if(list)customCandidates=shuffle(listPool(list,difficulty));
        }
      }catch(_){/* An unavailable personal list must not break public packs. */}
    }
    // When the personal list is combined with public packs, reserve part of the
    // ballot for the public side instead of letting the private list fill all
    // four slots. Remaining personal songs refill any gap at the end.
    const customSlots=customCandidates.length?(tokens.length?2:4):0;
    for(const item of customCandidates.slice(0,customSlots))add(item,'custom');
    const localTokens=tokens.filter(isLocalPack);
    if(localTokens.length){
      const merged=new Map();
      for(const token of localTokens){
        for(const [key,item] of localPool(token,difficulty)){
          if(blocked.has(key)||blocked.has(String(item.md5).toLowerCase()))continue;
          // Keep the first selected token that provided this song so the shown
          // origin matches the room's actual pack selection.
          if(!merged.has(key))merged.set(key,{item,token});
        }
      }
      const labelFor=(item,token)=>{
        const source=gameSource(token);
        if(source)return source.label;
        if(token==='game_all')return localIndex(difficulty).songs.get(songKeyOf(item))?.gameLabel||'';
        return '';
      };
      for(const entry of shuffle([...merged.values()]).slice(0,4))add(compactLocal(entry.item,difficulty,labelFor(entry.item,entry.token)),entry.token);
    }
    for(const token of tokens.filter(item=>!isLocalPack(item)&&item!=='legacy')){
      try{
        const ballot=await four(token,difficulty,[...blocked,...chosen.keys()]);
        for(const item of ballot.items)add(item,token);
      }catch(_){/* Un pack sin material no invalida la selección completa. */}
    }
    if(tokens.includes('legacy')&&chosen.size<4){
      try{
        const ballot=await legacyFour(difficulty,[...blocked,...chosen.keys()]);
        for(const item of ballot.items)add(item,'legacy');
      }catch(_){/* legacy es opcional dentro del combinado. */}
    }
    if(chosen.size<4)for(const item of customCandidates)if(chosen.size<4)add(item,'custom');
    if(chosen.size<4){
      const error=Error('PACK_POOL');
      error.i18nKey='multi.error.packPool';
      error.i18nVars={n:chosen.size,difficulty};
      throw error;
    }
    return {items:shuffle([...chosen.values()]).slice(0,4),pageNext:1};
  }
  const seenKey=item=>MultiGhLegacy.key(item);
  // Keys stored in Firebase's `seen` map in addition to the md5. Local packs
  // use the normalized song key so an alternative chart of the same song is
  // not offered twice; legacy keeps its curated hash.
  function extraSeenKeys(pack,item){
    if(!item)return [];
    if(pack==='legacy'){
      const key=seenKey(item);
      return key?[key]:[];
    }
    return isLocalPack(pack)?[songKeyOf(item)]:[];
  }
  return Object.freeze({four,fourMany,seenKey,extraSeenKeys,supported,isLocalPack,label:packLabel,groups:packGroups,pickerGroups,sanitizePacks,count:packCount,listPool,songKey:songKeyOf,MIN_PACK_SONGS,MAX_MULTI_PACKS});
})();
