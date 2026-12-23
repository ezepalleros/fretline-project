'use strict';
// FRETLINE · events.js — classic script, shared global lexical scope.
  // ========================= UI EVENTS =========================
  let settingsNoticeKey='',keyBindMessageKey='';
  function setNotice(key,text){settingsNoticeKey=key;$('settingsNotice').textContent=text;}
  function applyI18nEvents(){
    // #versionLink has data-i18n, so I18n.apply() replaces its text with the
    // dictionary label; restore the runtime version number after that repaint.
    const versionLink=$('versionLink');
    if(versionLink){
      versionLink.textContent='v'+FRETLINE_VERSION;
      versionLink.setAttribute('aria-label',I18n.t('version.aria',{v:FRETLINE_VERSION}));
    }
    if(keyBindMessageKey)$('keyBindMessage').textContent=I18n.t(keyBindMessageKey);
    if(settingsNoticeKey)$('settingsNotice').textContent=I18n.t(settingsNoticeKey);
    renderHomeNews();
  }
  $('audioMode').addEventListener('change',async e=>{
    const previous=state.packageAudio;
    if(!previous||state.playing)return;
    const mode=e.target.value;
    if(mode===previous.mode)return;
    $('audioMode').disabled=true;
    try{
      // Reuse the extracted File objects already in RAM; no network request.
      await loadFiles(previous.files,{fromSng:true,searchItem:previous.searchItem,audioMode:mode,difficulty:state.song.difficulty});
    }catch(error){
      e.target.value=previous.mode;
      setLoadStatus(I18n.t('events.audioMixError',{detail:error.message}),true);
    }finally{$('audioMode').disabled=false;}
  });
  $('chorusForm').addEventListener('submit',e=>{e.preventDefault();searchChorus(1);});
  $('chorusMore').addEventListener('click',()=>searchChorus(chorus.page+1));
  $('chooseFiles').addEventListener('click',()=>$('filePicker').click());
  $('chooseFolder').addEventListener('click',()=>$('folderPicker').click());
  // El mismo panel de carga y clasificación se reubica: nunca se clona.
  const ReadyPlacement=(()=>{
    const card=$('songCard'),ranking=$('readyLeaderboard'),fallback=$('readyDetachedSlot');
    let origin='local',md5='';
    const activeCard=()=>{
      if(origin==='local')return $('localReadySlot');
      const container=origin==='search'?$('chorusResults'):origin==='setlist'?$('setlistCards'):$('featuredCards');
      return [...container.children].find(el=>el.dataset.md5===md5)||null;
    };
    function preserve(container){
      if(container.contains(card))fallback.append(card,ranking);
    }
    function place(){
      const destination=activeCard();
      (destination||fallback).append(card,ranking);
      return !!destination;
    }
    function select(nextOrigin,nextMd5=''){
      origin=nextOrigin;md5=nextMd5.toLowerCase();
      card.hidden=true;ranking.hidden=true;
      $('readyLeaderboardToggle').setAttribute('aria-expanded','false');
      place();
    }
    function ensureChorus(wantedMd5){
      // Los flujos de historial/cuenta también llaman loadChorusSong(), sin pulsar una tarjeta.
      if((origin==='search'||origin==='featured'||origin==='setlist')&&md5===wantedMd5&&activeCard())return;
      const search=[...$('chorusResults').children].some(el=>el.dataset.md5===wantedMd5);
      const latest=[...$('featuredCards').children].some(el=>el.dataset.md5===wantedMd5);
      const saved=[...$('setlistCards').children].some(el=>el.dataset.md5===wantedMd5);
      select(saved?'setlist':search?'search':latest?'featured':'local',wantedMd5);
    }
    function reveal(){
      if(!place())return;
      card.hidden=false;ranking.hidden=true;
      $('readyLeaderboardToggle').setAttribute('aria-expanded','false');
      if(state.screen==='start'||state.screen==='setlist')card.scrollIntoView({behavior:'smooth',block:'center'});
    }
    function collapse(){
      // Tras entrar a jugar, no dejar la dificultad abierta sobre Latest charts
      // cuando el usuario vuelva a Inicio. La canción sigue en memoria y
      // «Cargar canción» permite reabrir este mismo panel sin descargar de nuevo.
      card.hidden=true;ranking.hidden=true;
      $('readyLeaderboardToggle').setAttribute('aria-expanded','false');
    }
    // Solo observa cambios de visibilidad de la pantalla; no interviene en
    // controles, reloj, audio ni estado de juego.
    new MutationObserver(()=>{if($('start').hidden&&$('setlist').hidden)collapse();})
      .observe($('start'),{attributes:true,attributeFilter:['hidden']});
    $('readyLeaderboardToggle').addEventListener('click',()=>{
      if($('readyLeaderboardToggle').hidden)return;
      if(ranking.hidden){
        renderReadyLeaderboard();
        ranking.hidden=false;
      }else ranking.hidden=true;
      $('readyLeaderboardToggle').setAttribute('aria-expanded',String(!ranking.hidden));
    });
    return Object.freeze({select,preserve,place,reveal,ensureChorus,collapse});
  })();
  function loadLocal(files){
    ReadyPlacement.select('local');
    return loadFiles(files);
  }
  $('filePicker').addEventListener('change',e=>{void loadLocal(e.target.files);e.target.value='';});
  $('folderPicker').addEventListener('change',e=>{void loadLocal(e.target.files);e.target.value='';});
  // Toda la sección Chorus, incluida la línea local, acepta archivos y carpetas.
  const chorusPanel=$('chorusPanel');
  for(const type of ['dragenter','dragover'])chorusPanel.addEventListener(type,e=>{e.preventDefault();chorusPanel.classList.add('drag');});
  chorusPanel.addEventListener('dragleave',e=>{if(!e.relatedTarget||!chorusPanel.contains(e.relatedTarget))chorusPanel.classList.remove('drag');});
  chorusPanel.addEventListener('drop',async e=>{
    e.preventDefault();e.stopPropagation();chorusPanel.classList.remove('drag');
    try{await loadLocal(await filesFromDrop(e.dataTransfer));}
    catch(error){setLoadStatus(I18n.t('events.dropError',{detail:error.message}),true);}
  });
  document.addEventListener('dragover',e=>e.preventDefault());
  document.addEventListener('drop',e=>{
    if(chorusPanel.contains(e.target))return;
    e.preventDefault();filesFromDrop(e.dataTransfer).then(loadLocal).catch(err=>setLoadStatus(I18n.t('events.dropError',{detail:err.message}),true));
  });
  $('pauseControls').addEventListener('click',openControls);
  $('pauseApplyDifficulty').addEventListener('click',()=>startGameFromGesture(applyPausedDifficulty));
  $('resetKeys').addEventListener('click',()=>{state.keys=[...DEFAULT_KEYS];state.rebinding=null;renderKeyBindings();savePreferences();keyBindMessageKey='settings.keysReset';$('keyBindMessage').textContent=I18n.t('settings.keysReset');});
  $('playBtn').addEventListener('click',()=>startGameFromGesture());
  $('resumeBtn').addEventListener('click',resumeSong);
  $('pauseRestart').addEventListener('click',()=>startGameFromGesture());
  $('pauseBack').addEventListener('click',()=>backToStart(true));
  $('retryBtn').addEventListener('click',()=>startGameFromGesture());
  // Navigation uses the existing screens and handlers; no separate game or room state.
  // An online room must be left through Multiplayer.leave(), never merely hidden.
  $('versionLink').textContent='v'+FRETLINE_VERSION;
  $('versionLink').setAttribute('aria-label',I18n.t('version.aria',{v:FRETLINE_VERSION}));
  let navBusy=false;
  const nav=$('mainNav'),toggle=$('navToggle');
  function closeMainNav(){nav.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label',I18n.t('nav.menuOpen'));}
  toggle.addEventListener('click',()=>{
    const open=nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',I18n.t(open?'nav.menuClose':'nav.menuOpen'));
  });
  // Language switch: i18n.js already re-applied the static texts; refresh the
  // labels that this script sets at run time (they depend on the current state).
  // applyI18nEvents() owns #versionLink (its text is a runtime version number).
  document.addEventListener('fretline:languagechange',()=>{
    toggle.setAttribute('aria-label',I18n.t(nav.classList.contains('open')?'nav.menuClose':'nav.menuOpen'));
  });
  if(typeof GameplayFullscreen!=='undefined') GameplayFullscreen.wire();
  I18n.onChange(()=>{
    applyI18nEvents();
    if(typeof GameplayFullscreen!=='undefined') GameplayFullscreen.onI18nChange();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open'))closeMainNav();});
  document.addEventListener('click',e=>{
    if(nav.classList.contains('open')&&!e.target.closest('.header-shell'))closeMainNav();
  });
  const navIds={start:'navHome',setlist:'navSetlist',multiplayer:'navMultiplayer'};
  function markNavigation(){
    for(const [page,id] of Object.entries(navIds)){
      const button=$(id);
      if(state.screen===page)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  // Existing flows may return Home without using the header (e.g. leaving a room).
  new MutationObserver(markNavigation).observe(document.querySelector('main'),{attributes:true,attributeFilter:['hidden'],subtree:true});
  async function navigateHeader(destination, releaseTag){
    if(navBusy)return;
    // Clicking Multiplayer while already in its lobby does not abandon that room.
    if(destination==='multiplayer'&&state.screen==='multiplayer'){
      closeMainNav();markNavigation();return;
    }
    const online=typeof Multiplayer!=='undefined'&&Multiplayer.active;
    const playing=state.screen==='game'&&state.playing;
    if(online||playing){
      const prompt=online?I18n.t('nav.confirmRoom'):I18n.t('nav.confirmSong');
      if(!window.confirm(prompt))return;
    }
    navBusy=true;
    try{
      if(online)await Multiplayer.leave();
      else if(state.screen!=='start'&&state.screen!==destination)backToStart();
      // Returning from calibration/results must use the normal cleanup path,
      // not only hide that screen while its audio resources remain active.
      if(destination==='start'){
        if(state.screen!=='start')backToStart();
        else window.scrollTo({left:0,top:0,behavior:'instant'});
      }else if(destination==='multiplayer'){
        // Same entry button as before: preserves the established room discovery flow.
        $('multiOpen').click();
      }else if(destination==='profile'){
        // Keep Accounts.open() and the signed-in/signed-out modal unchanged.
        $('accountOpen').click();
      }else{
        screen(destination);
        if(destination==='setlist')Setlist.open();
        if(destination==='changelog')void Changelog.open(releaseTag).then(renderHomeNews);
      }
      closeMainNav();markNavigation();
    }finally{navBusy=false;}
  }
  $('brandHome').addEventListener('click',()=>{void navigateHeader('start');});
  $('navHome').addEventListener('click',()=>{void navigateHeader('start');});
  $('navSetlist').addEventListener('click',()=>{void navigateHeader('setlist');});
  $('navMultiplayer').addEventListener('click',()=>{void navigateHeader('multiplayer');});
  $('navProfile').addEventListener('click',()=>{void navigateHeader('profile');});
  $('versionLink').addEventListener('click',()=>{void navigateHeader('changelog');});
  $('setlistBack').addEventListener('click',()=>{void navigateHeader('start');});
  $('changelogBack').addEventListener('click',()=>{void navigateHeader('start');});
  // Home shares the in-memory release list with the full changelog.
  function renderHomeNews(){
    const container=$('homeNewsEntries'),feedback=$('homeNewsStatus');
    const {status}=Changelog.getStatus();
    const [release]=Changelog.latest(1);
    container.replaceChildren();
    if(status!=='listo'||!release){
      feedback.hidden=false;
      feedback.textContent=status==='cargando'
        ?I18n.t('news.loading')
        :status==='vacio'
          ?I18n.t('news.empty')
          :I18n.t('news.error');
      return;
    }
    feedback.hidden=true;
    const isCurrent=release.tag==='v'+FRETLINE_VERSION;
    const card=document.createElement('a');
    card.className='home-news-entry'+(isCurrent?' is-current':'');
    card.href='#changelog-release-'+release.tag;
    if(isCurrent)card.setAttribute('data-current-release','true');
    const title=document.createElement('h3');title.textContent=release.title;card.append(title);
    if(release.summary){
      const summary=document.createElement('p');summary.className='home-news-entry-summary';
      summary.textContent=release.summary;card.append(summary);
    }
    const meta=document.createElement('div');meta.className='home-news-entry-meta';
    const version=document.createElement('span');
    version.className='home-news-version'+(isCurrent?' is-current':'');
    version.textContent=release.tag;
    const date=document.createElement('time');date.dateTime=release.publishedAt;
    date.textContent=Changelog.formatDate(release.publishedAt);
    meta.append(version,date);
    if(isCurrent){
      const badge=document.createElement('strong');
      badge.className='home-news-current-badge';
      badge.textContent=I18n.t('changelog.current');
      meta.append(badge);
    }
    const action=document.createElement('span');action.className='home-news-entry-action';
    action.textContent=I18n.t('news.openChangelog');
    meta.append(action);card.append(meta);
    card.addEventListener('click',event=>{
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      void navigateHeader('changelog',release.tag);
    });
    container.append(card);
  }
  $('homeNewsFull').addEventListener('click',()=>{void navigateHeader('changelog');});
  function openReleaseHash(){
    const target=/^#changelog-release-(v\d+\.\d+(?:\.\d+)?)$/.exec(window.location.hash);
    if(target)void navigateHeader('changelog',target[1]);
  }
  window.addEventListener('hashchange',openReleaseHash);
  renderHomeNews();
  openReleaseHash();
  if(state.screen==='start')void Changelog.load().then(renderHomeNews);
  $('resultsDifficulty').addEventListener('click',returnToDifficulty);
  $('settingsBtn').addEventListener('click',()=>settings(true));
  $('closeSettings').addEventListener('click',()=>settings(false));
  $('settingsModal').addEventListener('click',e=>{if(e.target===$('settingsModal'))settings(false);});
  $('musicVolume').addEventListener('input',e=>{
    setMusicVolume(e.target.value);
    savePreferences(); // También se sincroniza con la cuenta.
  });
  for(const [id,key,dir] of [['audioMinus','audioMs',-1],['audioPlus','audioMs',1],['visualMinus','visualMs',-1],['visualPlus','visualMs',1],['inputMinus','inputMs',-1],['inputPlus','inputMs',1]])
    $(id).addEventListener('click',()=>{state.settings[key]=clamp(state.settings[key]+5*dir,-1000,1000);refreshSettings();savePreferences();});
  $('noFailCheck').addEventListener('change',e=>{
    state.settings.noFail=e.target.checked;
    // Even if No Fail is switched off before the song ends, this offline run
    // cannot be submitted as a normal leaderboard record.
    if(state.game&&state.playing&&e.target.checked)state.game.noFailUsed=true;
    if(state.screen==='results')leaderboardResultUI();
    savePreferences();
  });
  $('noteStreakCheck').addEventListener('change',e=>{
    state.settings.noteStreak=e.target.checked;savePreferences();
    if(e.target.checked)setNotice('settings.noteStreakOn',I18n.t('settings.noteStreakOn'));
    else setNotice('settings.noteStreakOff',I18n.t('settings.noteStreakOff'));
  });
  $('starPowerEffectsCheck').addEventListener('change',e=>{
    state.settings.starPowerEffects=e.target.checked;savePreferences();
    if(!e.target.checked && typeof StarPowerAudio!=='undefined') StarPowerAudio.reset();
    else if(e.target.checked && typeof StarPowerAudio!=='undefined') StarPowerAudio.tick();
    if(e.target.checked)setNotice('settings.starPowerOn',I18n.t('settings.starPowerOn'));
    else setNotice('settings.starPowerOff',I18n.t('settings.starPowerOff'));
  });
  $('judgementTextMode').addEventListener('change',e=>{
    if(!JUDGEMENT_TEXT_MODES.includes(e.target.value))return;
    state.settings.judgementText=e.target.value;
    refreshJudgementPresentation();
    savePreferences();
    if(e.target.value==='off')setNotice('settings.noticeJudgementOff',I18n.t('settings.noticeJudgementOff'));
    else if(e.target.value==='words')setNotice('settings.noticeJudgementWords',I18n.t('settings.noticeJudgementWords'));
    else if(e.target.value==='ms')setNotice('settings.noticeJudgementMs',I18n.t('settings.noticeJudgementMs'));
    else {settingsNoticeKey='';$('settingsNotice').textContent='';}
  });
  $('judgementPositionMode')?.addEventListener('change',e=>{
    if(!JUDGEMENT_POSITION_MODES.includes(e.target.value))return;
    state.settings.judgementPosition=e.target.value;
    refreshJudgementPresentation();
    savePreferences();
    if(e.target.value==='side')setNotice('settings.noticeJudgementSide',I18n.t('settings.noticeJudgementSide'));
    else if(e.target.value==='guitar')setNotice('settings.noticeJudgementGuitar',I18n.t('settings.noticeJudgementGuitar'));
    else {settingsNoticeKey='';$('settingsNotice').textContent='';}
  });
  $('graphicsQuality')?.addEventListener('change',({target})=>{
    if(!GRAPHICS_QUALITY_MODES.includes(target.value))return;
    state.settings.graphicsQuality=target.value;
    resetGraphicsQuality();
    savePreferences({cloud:false});
  });
  const portraitModeSelect=$('portraitModeSelect');
  if(portraitModeSelect){
    portraitModeSelect.value=String(portraitModePreference);
    $('portraitModeOverrideNotice').hidden=portraitModeOverride===null;
    portraitModeSelect.addEventListener('change',()=>{
      const value=portraitModeSelect.value;
      portraitModePreference=value==='auto'?'auto':value==='true';
      savePreferences({cloud:false});
      syncPortraitGameplay();
    });
  }
  if(typeof window!=='undefined'&&window.isSecureContext&&typeof navigator!=='undefined'&&
     navigator.serviceWorker&&/^https?:$/.test(location.protocol)){
    window.addEventListener('load',()=>{
      const register=async()=>{
        if(state.playing)await waitForGameplayIdle();
        await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
      };
      if(typeof requestIdleCallback==='function')requestIdleCallback(()=>{void register();},{timeout:3000});
      else setTimeout(()=>{void register();},0);
    },{once:true});
  }
  $('flexChordsCheck').addEventListener('change',e=>{
    state.settings.flexChords=e.target.checked;savePreferences();
    if(e.target.checked)setNotice('settings.flexOn',I18n.t('settings.flexOn'));
    else setNotice('settings.flexOff',I18n.t('settings.flexOff'));
  });
  $('openNotesCheck').addEventListener('change',e=>{
    state.settings.openNotes=e.target.checked;savePreferences();
    if(state.song&&!state.playing){
      syncPlayableTrack();updateDifficultyUI();
      // No need to parse the chart again or re-download the audio.
      if(state.settings.openNotes)setNotice('settings.openNotesOn',I18n.t('settings.openNotesOn'));
      else setNotice('settings.openNotesOff',I18n.t('settings.openNotesOff'));
    }else if(state.playing){
      // The paused game must keep its current note/state indices until restart.
      setNotice('settings.openNotesNextRun',I18n.t('settings.openNotesNextRun'));
      renderPauseDifficulty();
    }else if(state.settings.openNotes)setNotice('settings.openNotesOn',I18n.t('settings.openNotesOn'));
    else setNotice('settings.openNotesDefaultOff',I18n.t('settings.openNotesDefaultOff'));
    refreshSettings();renderKeyBindings();
  });
  $('resetOffsets').addEventListener('click',()=>{state.settings.audioMs=state.settings.visualMs=state.settings.inputMs=0;refreshSettings();savePreferences();setNotice('settings.offsetsReset',I18n.t('settings.offsetsReset'));});
  $('calibrateBoth').addEventListener('click',()=>startSyncCalibration('intro'));
  $('calibrateVisual').addEventListener('click',()=>startSyncCalibration('video',{preset:'video'}));
  $('calibrateInput')?.addEventListener('click',()=>startCalibration('input',false));
  $('calibrateAudio')?.addEventListener('click',()=>startSyncCalibration('audio',{preset:'audio'}));
  $('calAccept').addEventListener('click',()=>{
    if(state.cal?.mode==='sync'){if(state.cal.step==='summary')saveSyncCalibration();}
    else acceptCalibration();
  });
  $('calRetry').addEventListener('click',()=>{
    if(!state.cal)return;
    if(state.cal.mode==='sync')setSyncCalibrationStep(state.cal.step==='summary'?'summary':state.cal.step);
    else startCalibration(state.cal.phase,state.cal.chain);
  });
  $('calCancel').addEventListener('click',()=>{
    if(state.cal?.mode==='sync')closeSyncCalibration();
    else{stopCalibrationSource();state.cal=null;screen('start');}
  });
