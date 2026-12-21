'use strict';
// FRETLINE ┬À i18n.js ÔÇö classic script, shared global lexical scope.
// Thin engine: the dictionaries live in js/lang/*.js and register themselves in
// window.FretlineStrings before this file loads. English is the default.
// Elements opt in with data-i18n="key" (replaces the text) or
// data-i18n-attr="attr:key;attr2:key2" (replaces attributes). Only textContent /
// setAttribute are used, never innerHTML. The choice is stored in one small
// cookie on this browser; it is NOT part of the account preferences, so it does
// not touch the Firebase rules. Scripts that write text later use t() and may
// subscribe with onChange() to repaint when the language changes.
const I18n=(()=>{
  const STRINGS=window.FretlineStrings||(window.FretlineStrings={});
  const DEFAULT='en',COOKIE='fretline_lang_v1',DAYS=365;
  // Final inventory (Task 9): keys selected by JS branches and never present as
  // static markup in index.html. Literal keys passed directly to a translation
  // call are validated by regex in tools/i18n-selftest.js and need no reserve.
  const RESERVED=[
    'nav.menuClose',
    'changelog.loading',
    'settings.keysReset',
    'chorus.errorGeneric','chorus.opSearch','chorus.opDownload',
    'chorus.queryHintSetlist','chorus.queryHint',
    'chorus.noResultsFiltered','chorus.noResults',
    'chorus.errorServerDetail','chorus.errorRateDetail','chorus.errorOfflineDetail',
    'chorus.cancelled','chorus.networkFail',
    'chorus.loadFailed',
    'load.readingLocal','load.readingDownloaded',
    'load.tempoSection','load.tempoSections',
    'setlist.games.group.guitarHero','setlist.games.group.rockBand',
    'setlist.ghotd.level.modern','setlist.ghotd.level.2000s','setlist.ghotd.level.1990s',
    'setlist.ghotd.level.1980s','setlist.ghotd.level.1970s','setlist.ghotd.level.bonus',
    'setlist.ghotmh.level.01','setlist.ghotmh.level.02','setlist.ghotmh.level.03',
    'setlist.ghotmh.level.04','setlist.ghotmh.level.05','setlist.ghotmh.level.06',
    'setlist.ghotmh.level.07','setlist.ghotmh.level.08','setlist.ghotmh.level.09',
    'setlist.ghotmh.level.10',
    'setlist.rb.tier.01','setlist.rb.tier.02','setlist.rb.tier.03',
    'setlist.rb.tier.04','setlist.rb.tier.05','setlist.rb.tier.06',
    'setlist.rb.tier.07','setlist.rb.tier.08','setlist.rb.tier.09',
    'setlist.rb.pack.bonus','setlist.rb.pack.wii','setlist.rb.pack.europe',
    'setlist.rb2.tier.01','setlist.rb2.tier.02','setlist.rb2.tier.03',
    'setlist.rb2.tier.04','setlist.rb2.tier.05','setlist.rb2.tier.06','setlist.rb2.tier.07',
    'setlist.rb3.tier.01','setlist.rb3.tier.02','setlist.rb3.tier.03',
    'setlist.rb3.tier.04','setlist.rb3.tier.05','setlist.rb3.tier.06','setlist.rb3.tier.07',
    'setlist.rb4.tier.01','setlist.rb4.tier.02','setlist.rb4.tier.03',
    'setlist.rb4.tier.04','setlist.rb4.tier.05','setlist.rb4.tier.06','setlist.rb4.tier.07',
    "account.authEmailInUse",
    "account.authInvalidCredential",
    "account.authInvalidEmail",
    "account.authOperationNotAllowed",
    "account.authPopupBlocked",
    "account.authPopupClosed",
    "account.authTooManyRequests",
    "account.authUnauthorizedDomain",
    "account.authWeakPassword",
    "account.authWrongPassword",
    "account.colAccuracy",
    "account.colDifficulty",
    "account.colRank",
    "account.colScore",
    "account.colSong",
    "account.createAndAdd",
    "account.favorites",
    "account.guestListsNote",
    "account.guestLogin",
    "account.createListInfo",
    "account.errorRaw",
    "account.fieldAlbum",
    "account.fieldArtist",
    "account.fieldCharter",
    "account.fieldGenre",
    "account.fieldYear",
    "account.filterExact",
    "account.filterExclude",
    "account.filterIncludes",
    "account.listCount",
    "account.listInfo",
    "account.newList",
    "account.playlistDialogHint",
    "account.playlistDialogTitle",
    "account.pwLength",
    "account.pwLower",
    "account.pwNumber",
    "account.pwSymbol",
    "account.pwUpper",
    "account.rankColumnTooltip",
    "account.remove",
    "leaderboard.battleNotice",
    "leaderboard.battleNoticeDetail",
    "leaderboard.beatCurrentRecord",
    "leaderboard.beatLocalRecord",
    "leaderboard.canPublishFailed",
    "leaderboard.canPublishFailedDetail",
    "leaderboard.checkingRecord",
    "leaderboard.checkingRecordDetail",
    "leaderboard.currentRecordDetail",
    "leaderboard.desc",
    "leaderboard.localAccountRecord",
    "leaderboard.localAccountRecordDetail",
    "leaderboard.localBrowserRecord",
    "leaderboard.localBrowserRecordDetail",
    "leaderboard.localDesc",
    "leaderboard.localHeading",
    "leaderboard.localRecordDetail",
    "leaderboard.localSaved",
    "leaderboard.localSavedAccount",
    "leaderboard.localSavedBrowser",
    "leaderboard.localSavedSession",
    "leaderboard.localTitle",
    "leaderboard.matchedRecord",
    "leaderboard.matchedRecordDetail",
    "leaderboard.noFailCannotPublish",
    "leaderboard.noFailCannotPublishDetail",
    "leaderboard.noFailExcluded",
    "leaderboard.noFailExcludedDetail",
    "leaderboard.protectedRecord",
    "leaderboard.published",
    "leaderboard.publishedAs",
    "leaderboard.publishedNickname",
    "leaderboard.publishedRecordDetail",
    "leaderboard.publishedVisible",
    "leaderboard.publishing",
    "leaderboard.publishingButton",
    "leaderboard.publishingDetail",
    "leaderboard.readyToPublish",
    "leaderboard.readyToPublishGuest",
    "leaderboard.recordCheckFailed",
    "leaderboard.recordCheckFailedDetail",
    "leaderboard.saveFailed",
    "leaderboard.saveLocalRecord",
    "leaderboard.saveRate",
    "leaderboard.saveRetry",
    "leaderboard.saveUnauthorized",
    "leaderboard.unavailable",
    "leaderboard.unavailableDetail",
    "leaderboard.unknownSong",
    "leaderboard.unknownSongDetail",
    "leaderboard.updating",
    "leaderboard.updatingButton",
    "results.updateScore",
    "results.updateScoreHeading",
    "setlist.album.alternatives",
    "setlist.album.hideAlternatives",
    "setlist.album.other",
    "setlist.ghlive.added",
    "setlist.ghlive.initial",
    "setlist.history.badgeUnresolved",
    "setlist.history.badgeUnverified",
    "setlist.history.retry",
    "setlist.history.searchChart",
    "setlist.history.searchStudio",
    "setlist.history.searchingExpert",
    "setlist.history.searchingStudio",
    "setlist.load.song",
    "setlist.load.viewOptions",
    "setlist.noResults.filter",
    "setlist.noResults.noChartsHere",
    "setlist.noResults.noChartsYet",
    "setlist.noResults.noMatchingChart",
    "setlist.part.all",
    "setlist.part.mainSetlist",
    "setlist.part.extras",
    "setlist.part.bonus",
    "setlist.part.career",
    "setlist.part.careerXbox",
    "setlist.part.coop",
    "setlist.part.dlc",
    "setlist.part.gh5Dlc",
    "setlist.part.ghLiveDisc",
    "setlist.part.ghtvAdded",
    "setlist.part.ghtvInitial",
    "setlist.part.hidden",
    "setlist.part.originalDisc",
    "setlist.part.ownDlc",
    "setlist.status.favoritesEmpty",
    "setlist.status.listEmpty",
    "setlist.part.quest",
    "setlist.genre.cat.rock",
    "setlist.genre.cat.metal",
    "setlist.genre.cat.alternative",
    "setlist.genre.cat.punk",
    "setlist.genre.cat.pop",
    "setlist.genre.cat.blues",
    "setlist.genre.cat.soundtracks",
    "setlist.genre.cat.shred",
    "setlist.genre.sub.rock.all",
    "setlist.genre.sub.rock.classic",
    "setlist.genre.sub.rock.hard",
    "setlist.genre.sub.rock.prog",
    "setlist.genre.sub.rock.southern",
    "setlist.genre.sub.rock.psychedelic",
    "setlist.genre.sub.rock.glam",
    "setlist.genre.sub.metal.all",
    "setlist.genre.sub.metal.heavy",
    "setlist.genre.sub.metal.thrash",
    "setlist.genre.sub.metal.death",
    "setlist.genre.sub.metal.metalcore",
    "setlist.genre.sub.metal.power",
    "setlist.genre.sub.metal.progressive",
    "setlist.genre.sub.metal.nu",
    "setlist.genre.sub.metal.doom",
    "setlist.genre.sub.alternative.all",
    "setlist.genre.sub.alternative.grunge",
    "setlist.genre.sub.alternative.indie",
    "setlist.genre.sub.alternative.postpunk",
    "setlist.genre.sub.alternative.math",
    "setlist.genre.sub.alternative.emo",
    "setlist.genre.sub.punk.all",
    "setlist.genre.sub.punk.pop",
    "setlist.genre.sub.punk.rock",
    "setlist.genre.sub.punk.hardcore",
    "setlist.genre.sub.punk.posthardcore",
    "setlist.genre.sub.punk.ska",
    "setlist.genre.sub.pop.all",
    "setlist.genre.sub.pop.synthwave",
    "setlist.genre.sub.pop.electronic",
    "setlist.genre.sub.pop.rock",
    "setlist.genre.sub.pop.disco",
    "setlist.genre.sub.blues.all",
    "setlist.genre.sub.blues.bluesrock",
    "setlist.genre.sub.blues.jazz",
    "setlist.genre.sub.blues.funk",
    "setlist.genre.sub.blues.soul",
    "setlist.genre.sub.soundtracks.all",
    "setlist.genre.sub.soundtracks.vgm",
    "setlist.genre.sub.soundtracks.anime",
    "setlist.genre.sub.soundtracks.filmtv",
    "setlist.genre.sub.shred.all",
    "setlist.genre.sub.shred.guitar",
    "setlist.genre.sub.shred.neoclassical",
    "setlist.genre.sub.shred.instrumental",
    "setlist.version.hide",
    "setlist.version.other",
    "multi.battleReason.abandon",
    "multi.battleReason.draw",
    "multi.battleReason.drawMeter",
    "multi.battleReason.meter",
    "multi.battleReason.pending",
    "multi.battleReason.score",
    "multi.error.battleFull",
    "multi.error.packPool",
    "multi.error.roomFull",
    "multi.hint.finished",
    "multi.hint.playing",
    "multi.hint.preparing",
    "multi.hint.roundResults",
    "multi.hint.voting",
    "judgement.perfect","judgement.great","judgement.good","judgement.miss",
    "sync.reason.paused","sync.reason.runEnded","sync.reason.noRun","sync.reason.autoRepeat",
    "sync.reason.invalidStamp","sync.reason.starPower","sync.reason.unassigned",
    "sync.reason.alreadyDown","sync.reason.battleConsumed","sync.reason.beforeFirstNote",
    "sync.reason.penaltyOff","sync.reason.settingsOpen","sync.reason.calibration",
    "sync.reason.outsideRun",
    "pad.green","pad.red","pad.yellow","pad.blue","pad.orange","pad.open",
    "pad.starPower","pad.pause","pad.button",
    "cal.title2","cal.title3","cal.desc.input","cal.desc.visual","cal.desc.audio",
    "cal.scope.input","cal.scope.visual","cal.scope.audio","cal.hint.input","cal.hint.visual",
    "cal.hint.audio","cal.ready.input","cal.ready.visual","cal.ready.audio",
    "cal.startInput","cal.startAdjust",
    "cal.saveContinue",
    "cal.canvasInputHint","cal.canvasAdjustHint",
    "cal.sync.cancel","cal.sync.back","cal.sync.skipAudio","cal.sync.skipVideo",
    "cal.sync.stopTest","cal.sync.introMessage","cal.sync.audioStart",
    "cal.sync.videoStart","cal.sync.summaryMessage",
    "settings.sfxOff"
  ];
  const LANGS=[DEFAULT,...Object.keys(STRINGS).filter(code=>code!==DEFAULT&&code!=='meta'&&STRINGS[code]&&typeof STRINGS[code]==='object').sort()];
  const listeners=[];
  function cookieLang(){
    try{
      const entry=document.cookie.split('; ').find(part=>part.startsWith(COOKIE+'='));
      const value=entry?entry.slice(COOKIE.length+1):null;
      return LANGS.includes(value)?value:null;
    }catch(e){return null;}
  }
  let lang=cookieLang()||DEFAULT;
  function t(key,vars){
    const dict=STRINGS[lang]||STRINGS[DEFAULT]||{};
    const raw=dict[key]??(STRINGS[DEFAULT]||{})[key];
    if(raw===undefined)return key;
    const all={year:new Date().getFullYear(),...(vars||{})};
    return raw.replace(/\{(\w+)\}/g,(m,name)=>name in all?String(all[name]):m);
  }
  function apply(root=document){
    for(const el of root.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
    for(const el of root.querySelectorAll('[data-i18n-attr]')){
      for(const pair of el.dataset.i18nAttr.split(';')){
        const [attr,key]=pair.split(':').map(s=>s.trim());
        if(attr&&key)el.setAttribute(attr,t(key));
      }
    }
  }
  function notify(){
    document.dispatchEvent(new CustomEvent('fretline:languagechange',{detail:{lang}}));
    for(const fn of [...listeners]){
      try{fn(lang);}
      catch(err){if(typeof console!=='undefined')console.error('I18n: an onChange listener failed',err);}
    }
  }
  // Per-language chrome (native name and flag file) lives next to each
  // dictionary: FretlineStrings.meta.<code>={label,flag}. Browsers do not render
  // images inside <option>, so the footer uses a small listbox built here.
  const META=STRINGS.meta||{};
  function labelFor(code){const m=META[code];return (m&&m.label)||code;}
  function flagFor(code){const m=META[code];return m&&m.flag?'assets/flags/'+m.flag:'';}
  let picker=null,options=[],focusIndex=0,isOpen=false;

  // Native <select> support, kept for any host that still ships one.
  function ensureOptions(select){
    const present=new Set();
    for(const opt of select.options||[])if(opt&&opt.value)present.add(opt.value);
    for(const code of LANGS){
      if(present.has(code))continue;
      const opt=document.createElement('option');
      opt.value=code;
      opt.textContent=labelFor(code);
      if(code===DEFAULT)opt.selected=true;
      select.appendChild(opt);
      present.add(code);
    }
  }

  function addOption(menu,code){
    const li=document.createElement('li');
    li.setAttribute('role','none');
    const button=document.createElement('button');
    button.type='button';
    button.className='lang-picker-option';
    button.setAttribute('role','option');
    button.setAttribute('data-lang',code);
    button.setAttribute('aria-selected',code===lang?'true':'false');
    button.tabIndex=-1;
    const flag=document.createElement('img');
    flag.className='lang-picker-flag';
    flag.setAttribute('src',flagFor(code));
    flag.setAttribute('alt','');
    flag.setAttribute('width','20');
    flag.setAttribute('height','20');
    const name=document.createElement('span');
    name.className='lang-picker-name';
    name.textContent=labelFor(code);
    button.appendChild(flag);
    button.appendChild(name);
    button.addEventListener('click',()=>{set(code);closeMenu(true);});
    li.appendChild(button);
    menu.appendChild(li);
    options.push(button);
  }

  function focusOption(index){
    if(!options.length)return;
    focusIndex=(index+options.length)%options.length;
    const option=options[focusIndex];
    if(option&&typeof option.focus==='function')option.focus();
  }

  function openMenu(){
    if(!picker||isOpen)return;
    isOpen=true;
    picker.menu.hidden=false;
    picker.toggle.setAttribute('aria-expanded','true');
    focusOption(Math.max(0,options.findIndex(option=>option.getAttribute('data-lang')===lang)));
  }

  function closeMenu(refocus){
    if(!picker||!isOpen)return;
    isOpen=false;
    picker.menu.hidden=true;
    picker.toggle.setAttribute('aria-expanded','false');
    if(refocus&&typeof picker.toggle.focus==='function')picker.toggle.focus();
  }

  function mountPicker(){
    const root=document.getElementById('languagePicker');
    const toggle=document.getElementById('languageSelect');
    const menu=document.getElementById('languageMenu');
    if(!root||!toggle||!menu)return;
    picker={root,toggle,menu};
    options=[];
    menu.textContent='';
    menu.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    for(const code of LANGS)addOption(menu,code);
    toggle.addEventListener('click',()=>{if(isOpen)closeMenu(true);else openMenu();});
    toggle.addEventListener('keydown',event=>{
      const key=event.key;
      if(key==='ArrowDown'||key==='ArrowUp'||key==='Enter'||key===' '){event.preventDefault();openMenu();}
      else if(key==='Escape')closeMenu(false);
    });
    menu.addEventListener('keydown',event=>{
      const key=event.key;
      if(key==='ArrowDown'){event.preventDefault();focusOption(focusIndex+1);}
      else if(key==='ArrowUp'){event.preventDefault();focusOption(focusIndex-1);}
      else if(key==='Home'){event.preventDefault();focusOption(0);}
      else if(key==='End'){event.preventDefault();focusOption(options.length-1);}
      else if(key==='Escape'){event.preventDefault();closeMenu(true);}
      else if(key==='Tab')closeMenu(false);
    });
    if(typeof document.addEventListener==='function'){
      document.addEventListener('click',event=>{
        if(isOpen&&picker&&typeof picker.root.contains==='function'&&!picker.root.contains(event.target))closeMenu(false);
      });
    }
  }

  function paintPicker(){
    if(!picker)return;
    const flag=document.getElementById('languageSelectFlag');
    const name=document.getElementById('languageSelectLabel');
    if(flag)flag.setAttribute('src',flagFor(lang));
    if(name)name.textContent=labelFor(lang);
    for(const option of options)option.setAttribute('aria-selected',option.getAttribute('data-lang')===lang?'true':'false');
  }

  function set(next){
    if(!LANGS.includes(next))return false;
    lang=next;
    try{document.cookie=`${COOKIE}=${next}; Max-Age=${DAYS*86400}; SameSite=Lax; path=/${location.protocol==='https:'?'; Secure':''}`;}catch(e){}
    document.documentElement.lang=next;
    apply();
    const select=document.getElementById('languageSelect');
    if(select&&String(select.tagName||'').toUpperCase()==='SELECT'&&select.value!==next)select.value=next;
    paintPicker();
    notify();
    return true;
  }
  function onChange(fn){
    if(typeof fn==='function'&&!listeners.includes(fn))listeners.push(fn);
    return ()=>offChange(fn);
  }
  function offChange(fn){
    const i=listeners.indexOf(fn);
    if(i>=0)listeners.splice(i,1);
  }
  function init(){
    document.documentElement.lang=lang;
    const select=document.getElementById('languageSelect');
    if(select&&String(select.tagName||'').toUpperCase()==='SELECT'){
      ensureOptions(select);
      select.value=lang;
      select.addEventListener('change',e=>{set(e.target.value);});
    }
    mountPicker();
    apply();
    paintPicker();
    notify();
  }
  try{init();}
  catch(err){if(typeof console!=='undefined')console.error('I18n init failed',err);}
  return Object.freeze({t,get:()=>lang,set,apply,languages:()=>[...LANGS],strings:STRINGS,COOKIE,onChange,offChange,reserved:RESERVED});
})();
