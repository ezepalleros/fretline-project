'use strict';
// FRETLINE · controls.js — classic script, shared global lexical scope.
  // ========================= KEY BINDINGS =========================
  // KeyboardEvent.code is layout-stable and works with timestamped inputs.
  // User preferences are saved in a small cookie when the browser allows it.
  function keyboardBindingName(index){
    if(index===PAUSE_KEY_INDEX)return I18n.t('keybind.pause');
    if(index===RESTART_KEY_INDEX)return I18n.t('keybind.restart');
    if(index===FULLSCREEN_KEY_INDEX)return I18n.t('keybind.fullscreen');
    return laneName(index);
  }
  function renderKeyBindings(){
    const area=$('keyBindings');area.replaceChildren();
    state.keys.forEach((code,index)=>{
      const row=document.createElement('div');row.className='keybind-row';
      const label=document.createElement('span');label.className='keybind-label';
      const swatch=document.createElement('span');swatch.className='keybind-swatch';
      swatch.style.backgroundColor=LANE_COLORS[index]||(index===6?'#72dbff':'#dbeefe');
      const laneLabel=keyboardBindingName(index);
      label.append(swatch,document.createTextNode(laneLabel));
      const button=document.createElement('button');button.type='button';button.className='keybind-btn';
      button.dataset.bindIndex=String(index);
      button.textContent=state.rebinding===index?I18n.t('keybind.press'):(code?keyLabel(code):I18n.t('keybind.unbound'));
      button.classList.toggle('listening',state.rebinding===index);
      button.setAttribute('aria-label',I18n.t('keybind.assignAria',{lane:laneLabel}));
      button.addEventListener('click',()=>{
        state.rebinding=index;renderKeyBindings();
        $('keyBindMessage').textContent=I18n.t('keybind.pressHint',{lane:laneLabel});
        $('keyBindings').querySelector(`[data-bind-index="${index}"]`)?.focus();
      });
      row.append(label,button);area.append(row);
    });
    const legend=$('startKeyLegend');legend.replaceChildren();
    state.keys.slice(0,PAUSE_KEY_INDEX).forEach((code,index)=>{
      if(index===5&&!state.settings.openNotes)return; // no open-key hint when the notes are excluded
      const el=document.createElement('kbd');el.className='key '+(['green','red','yellow','blue','orange',''][index]);
      if(index===6){const note=document.createElement('span');note.className='hint';note.textContent='✦';legend.append(note);}
      el.textContent=keyLabel(code);el.title=laneName(index);legend.append(el);
    });
    // Una única franja bajo el highway. Mantener actualizadas las teclas
    // personalizadas sin ocupar altura adicional ni mostrar Debug.
    const keymap=$('hudKeymap');keymap.replaceChildren();
    const opensInThisRun=state.playing&&state.game?state.game.openNotesEnabled:state.settings.openNotes;
    const frets=document.createElement('div');frets.className='game-help-frets';
    frets.setAttribute('aria-label',I18n.t('keybind.fiveLanesAria'));
    state.keys.slice(0,5).forEach((code,index)=>{
      const kbd=document.createElement('kbd');
      kbd.className='game-help-kbd '+['green','red','yellow','blue','orange'][index];
      kbd.textContent=keyLabel(code);kbd.title=laneName(index);frets.append(kbd);
    });
    const separator=()=>{
      const line=document.createElement('span');line.className='game-help-separator';
      line.setAttribute('aria-hidden','true');return line;
    };
    const label=(key,description)=>{
      const item=document.createElement('span');item.className='game-help-chip';
      const kbd=document.createElement('kbd');kbd.className='game-help-kbd';kbd.textContent=key;
      const text=document.createElement('span');text.className='game-help-text';text.textContent=description;
      item.append(kbd,text);return item;
    };
    const open=document.createElement('span');open.className='game-help-open';
    open.textContent=opensInThisRun?`${keyLabel(state.keys[5])}${I18n.t('keybind.openOn')}`:I18n.t('keybind.openOff');
    const pauseKey=keyLabel(state.keys[PAUSE_KEY_INDEX]);
    const restartKey=keyLabel(state.keys[RESTART_KEY_INDEX]);
    keymap.append(frets,separator(),open,label(keyLabel(state.keys[6]),BattleSandbox.active?Battle.BATTLE_CONFIG.strings.powerKey:I18n.t('keybind.power')),separator(),label(pauseKey,I18n.t('keybind.pause')),label(restartKey,I18n.t('keybind.restart')));
    const fullscreenKey=state.keys[FULLSCREEN_KEY_INDEX];
    if(fullscreenKey&&state.screen!=='calibration')
      keymap.append(separator(),label(keyLabel(fullscreenKey),I18n.t('keybind.fullscreen')));
    $('resumeBtn').textContent=I18n.t('pause.resume',{key:pauseKey});
    $('pauseRestart').textContent=I18n.t('pause.restart',{key:restartKey});
    $('retryBtn').textContent=I18n.t('results.retry',{key:restartKey});
    const calKeys=[...new Set([...state.keys.slice(0,6).map(keyLabel),keyLabel('Space')])];
    $('calTap').textContent=I18n.t('cal.tap',{keys:calKeys.join(' / ')});
  }

  function releaseSongArtwork(){
    if(state.songArtObjectUrl){
      try{URL.revokeObjectURL(state.songArtObjectUrl);}catch(_){/* ignore */}
      state.songArtObjectUrl=null;
    }
  }
  function artworkFileFromList(files){
    return files.find(f=>/^(album|cover|folder|albumart)\.(jpg|jpeg|png|webp)$/i.test(f.name)&&f.size>0&&f.size<=2*1024*1024)||null;
  }
  function remoteArtworkFromSearch(item){
    const art=String(item?.albumArtMd5||'').trim().toLowerCase();
    if(/^[a-f0-9]{32}$/.test(art))return `https://files.enchor.us/${art}.jpg`;
    const path=String(item?.localCoverUrl||'');
    return /^assets\/covers\/[a-z0-9-]+\.png$/.test(path)?path:'';
  }
  function updateHudArtwork(song){
    const wrap=$('hudCoverWrap'),img=$('hudCover');
    if(!wrap||!img)return;
    const src=song?.artworkUrl||'';
    if(!src){img.removeAttribute('src');img.alt='';wrap.hidden=true;return;}
    if(img.getAttribute('src')!==src)img.src=src;
    img.alt=I18n.t('chorus.artAlt',{name:displaySongText(song?.name)||I18n.t('chorus.songFallback')});
    wrap.hidden=false;
  }
  function handleRebinding(ev){
    const index=state.rebinding;
    if(index===null)return false;
    ev.preventDefault();ev.stopPropagation();
    if(ev.repeat)return true;
    if(ev.code==='Escape'){
      state.rebinding=null;$('keyBindMessage').textContent=I18n.t('keybind.cancel');
    }else if(ev.ctrlKey||ev.metaKey||ev.altKey||!ACCEPTED_KEYS.test(ev.code)){
      $('keyBindMessage').textContent=I18n.t('keybind.rejected');
      return true;
    }else{
      const previous=state.keys[index];
      const other=state.keys.indexOf(ev.code);
      if(other!==-1&&other!==index){
        if(!previous){
          $('keyBindMessage').textContent=I18n.t('keybind.fullscreenConflict',{lane:keyboardBindingName(other)});
          return true;
        }
        state.keys[other]=previous; // swap; never duplicate
      }
      state.keys[index]=ev.code;
      state.rebinding=null;
      $('keyBindMessage').textContent=I18n.t('keybind.assigned',{lane:keyboardBindingName(index),key:keyLabel(ev.code),swapped:other!==-1&&other!==index?I18n.t('keybind.swapped',{lane:keyboardBindingName(other)}):''});
      savePreferences();
    }
    renderKeyBindings();
    $('keyBindings').querySelector(`[data-bind-index="${index}"]`)?.focus();
    return true;
  }
  function openControls(){
    settings(true);
    $('controlsSection').scrollIntoView({block:'nearest'});
    $('keyBindings').querySelector('button')?.focus();
  }

  async function loadFiles(files,options={}){
    const token=++state.loadToken;
    const checkCurrent=()=>{if(token!==state.loadToken)throw new Error('Song load superseded by a newer selection.');};
    const list=[...files].filter(f=>f&&f.size>=0);
    const chart=list.find(f=>fileExtension(f)==='chart');
    const midi=list.find(f=>fileExtension(f)==='mid');
    const chartFile=chart||midi; // Keep existing .chart preference when both exist.
    let chosenAudio=options.fromSng?selectPackagedAudio(list,options.audioMode||'full'):selectLocalAudio(list);
    const portraitDecode=typeof portraitViewport!=='undefined'&&portraitViewport?.matches&&
      !Multiplayer.active&&!BattleSandbox.active;
    const ini=list.find(f=>fileBase(f)==='song.ini') || list.find(f=>fileExtension(f)==='ini');
    if(!chartFile||!chosenAudio.length){
      const message=I18n.t('load.invalidFormat');
      setLoadStatusKey('load.invalidFormat',{},true);
      if(options.fromSng)throw new Error(message);return false;
    }
    setLoadStatusKey(options.fromSng?'load.readingDownloaded':'load.readingLocal');
    $('playBtn').disabled=true;
    try{
      const meta=ini?parseIni(await readLocalText(ini)):{};checkCurrent();
      const parsed=await parseSongFile(chartFile,chart?'chart':'mid',meta);
      checkCurrent();
      // A stable chart fingerprint is used only for leaderboard grouping.
      // A failed identity calculation must never prevent a song from loading.
      const scoreSongId=await leaderboardIdentity(chartFile,options.searchItem).catch(()=>null);checkCurrent();
      resolveSongOffset(parsed,meta);
      parsed.name=meta.name||parsed.header.name||options.searchItem?.name||chartFile.name.replace(/\.(chart|mid)$/i,'');
      parsed.artist=meta.artist||parsed.header.artist||options.searchItem?.artist||I18n.t('load.unknownArtist');
      parsed.charter=meta.charter||parsed.header.charter||options.searchItem?.charter||'';
      // User switching the audio-source mode keeps the selected chart tier.
      if(options.difficulty&&parsed.tracks[options.difficulty]?.length)selectTrack(parsed,options.difficulty);
      const ctx=await ensureAudio(false);
      let buffer;
      if(portraitDecode){
        const decoded=await decodePortraitSongAudio(chosenAudio,list,ctx,checkCurrent);
        buffer=decoded.buffer;chosenAudio=decoded.files;
      }else buffer=await decodeSongAudio(chosenAudio,ctx,checkCurrent);
      checkCurrent();
      if(!buffer || !buffer.duration) throw new Error('Audio decoder returned an empty track');
      parsed.audioFile=chosenAudio.map(f=>f.name).join(' + ');
      let artworkUrl='';
      const artworkFile=artworkFileFromList(list);
      if(artworkFile){
        releaseSongArtwork();
        artworkUrl=URL.createObjectURL(artworkFile);
        state.songArtObjectUrl=artworkUrl;
      }else{
        releaseSongArtwork();
        artworkUrl=remoteArtworkFromSearch(options.searchItem);
      }
      parsed.artworkUrl=artworkUrl;
      Sfx.stopAll();stopSongSource();stopCalibrationSource();
      state.playing=false;state.song=parsed;state.buffer=buffer;
      if(typeof flushGameplayIdle==='function')flushGameplayIdle();
      leaderboardState.songId=scoreSongId;
      if(options.fromSng){
        state.packageAudio={files:list,searchItem:options.searchItem||null,mode:options.audioMode||'full'};
        const hasSong=list.some(f=>/^song\.(ogg|opus|mp3|wav)$/i.test(fileBase(f)));
        $('audioModeRow').hidden=!(hasSong&&selectPackagedAudio(list).length>1);
        $('audioMode').value=state.packageAudio.mode;
      }else{
        state.loadedMd5=null;state.packageAudio=null;$('audioModeRow').hidden=true;
      }
      $('loadedTitle').textContent=displaySongText(parsed.name);
      const buildAudioDescription=()=>{
        const tempoCount=parsed.tempo.tempos.length;
        const stems=chosenAudio.length>1?I18n.t('load.fullMix',{n:chosenAudio.length}):I18n.t('load.oneTrack');
        return [
          I18n.t('load.noteGroups',{n:chart?'.chart':'MIDI'}),
          I18n.t(tempoCount===1?'load.tempoSection':'load.tempoSections',{n:tempoCount}),
          I18n.t('load.audioDuration',{n:buffer.duration.toFixed(1)}),
          I18n.t('load.chartDelay',{n:parsed.offsetSec*1000}),
          stems
        ].join(' · ')+' · '+chosenAudio.slice(0,4).map(fileBase).join(' + ')
          +(chosenAudio.length>4?I18n.t('load.moreStems',{n:chosenAudio.length-4}):'');
      };
      audioDescriptionFn=buildAudioDescription;
      parsed.audioDescription=buildAudioDescription();
      updateDifficultyUI();
      $('songCard').hidden=false;$('playBtn').disabled=!parsed.notes.length;
      renderReadyLeaderboard();
      if(!options.fromSng)chorusError('');
      setLoadStatusKey('load.loaded',{file:chartFile.name,audio:parsed.audioFile,ini:ini?I18n.t('load.loadedIni',{name:ini.name}):''});
      updateHudArtwork(parsed);
      if(!options.keepScreen){screen(state.screen==='setlist'?'setlist':'start');ReadyPlacement.reveal();}
      return true;
    }catch(e){
      if(token===state.loadToken){
        const detail=e.i18nKey==='load.stemDecodeFailed'?()=>errorDetail(e):e.message;
        setLoadStatusKey('load.failed',{detail},true);
        $('playBtn').disabled=!state.song;
      }
      if(options.fromSng)throw e;
      return false;
    }
  }

  async function filesFromDrop(dt){
    // Chrome can drop individual files or a whole folder. Traversal is bounded
    // to this user-granted drop; no disk paths are read by the app.
    if(!dt.items?.length)return [...dt.files];
    const entries=[...dt.items].filter(x=>x.kind==='file').map(x=>x.webkitGetAsEntry?.()).filter(Boolean);
    if(!entries.length)return [...dt.files];
    const output=[];
    async function traverse(entry,depth){
      if(depth>8||output.length>1000)return;
      if(entry.isFile){const f=await new Promise((resolve,reject)=>entry.file(resolve,reject));output.push(f);}
      else if(entry.isDirectory){
        const reader=entry.createReader();let batch;
        do{batch=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
          for(const child of batch)await traverse(child,depth+1);
        }while(batch.length);
      }
    }
    for(const entry of entries)await traverse(entry,0);
    return output.length?output:[...dt.files];
  }
  // Only retained in this tab's memory. No cookies or server writes.
  // Restarting from pause/results keeps the original setlist destination.
  let songReturnToSetlist=null;
  let gestureStartPending=false;
  async function startGameFromGesture(start=beginGame){
    if(gestureStartPending)return;
    gestureStartPending=true;
    const attempt=GameplayFullscreen.requestNativeForPendingStart();
    let started=false;
    try{started=await start()===true;}
    catch(e){setLoadStatusKey('load.failed',{detail:e.message},true);}
    finally{
      GameplayFullscreen.finishPendingStart(attempt,started);
      gestureStartPending=false;
    }
  }
  async function beginGame(){
    if(state.screen==='setlist')songReturnToSetlist={top:window.scrollY};
    else if(state.screen==='start')songReturnToSetlist=null;
    // Apply account settings deferred during the last run BEFORE creating the
    // new run. Never change No Fail or input rules on the results screen.
    if(!Multiplayer.active&&typeof Accounts!=='undefined')Accounts.applyDeferredPreferences();
    Sfx.stopAll();
    if(!state.song||!state.buffer)return;
    // Restore any Battle note overlays BEFORE selectTrack creates the next run.
    // Otherwise a restarted chart could inherit an old Double Notes overlay.
    if(BattleSandbox.active)BattleSandbox.end();
    // Apply any open-note toggle made while paused only when starting a new
    // run, so the current game's note indices, combo and sustain state remain valid.
    syncPlayableTrack();updateDifficultyUI();
    if(!state.song.notes.length){
      setLoadStatusKey('load.noPlayableNotes',{},true);
      backToStart();return;
    }
    try{await ensureAudio();}
    catch(e){setLoadStatusKey('load.audioStartFailed',{detail:e.message},true);screen('start');return;}
    if(typeof cancelGameplayFrame==='function')cancelGameplayFrame();
    if(typeof clearInputQueue==='function')clearInputQueue();
    stopCalibrationSource();state.cal=null;
    state.game=newGame();initializeStarPhrases(state.game);BattleSandbox.start(state.song.notes);state.playing=true;state.paused=false;
    if(typeof resetGraphicsQuality==='function')resetGraphicsQuality();
    renderKeyBindings();
    state.lastUiTime=-Infinity;
    if(Multiplayer.active)startSongSource(0);
    state.pauseDraftDifficulty=state.song.difficulty;
    $('pauseLayer').hidden=true;$('hudTitle').textContent=displaySongText(state.song.name);
    $('hudArtist').textContent=displaySongText(state.song.artist)+(state.song.charter?' · '+displaySongText(state.song.charter):'');
    const w=timingWindows(state.song.difficulty);
    $('hudDifficulty').textContent=I18n.t('ready.hudDifficulty',{difficulty:difficultyLabel(state.song.difficulty),perfect:Math.round(w.perfect*1000),great:Math.round(w.great*1000),good:Math.round(w.good*1000)});
    if(BattleSandbox.active)leaderboardMessage($('gameLeaderboardRows'),Battle.BATTLE_CONFIG.strings.noRanking);
    else leaderboardDisplay(leaderboardState.songId,state.song.difficulty,$('gameLeaderboardRows'));
    screen('game');$('stage').focus?.();
    if(typeof GameplayFullscreen!=='undefined')GameplayFullscreen.onBeginGame();
    if(typeof prepareGameplayGraphics==='function')prepareGameplayGraphics();
    if(!Multiplayer.active)startSongSource(0);
    return true;
  }
  function backToStart(chooseSong=false){
    Sfx.stopAll();
    BattleSandbox.end();
    stopSongSource();stopCalibrationSource();state.playing=false;state.paused=false;state.cal=null;
    if(typeof GameplayFullscreen!=='undefined')GameplayFullscreen.onLeaveGameplay();
    updateHudArtwork(state.song);
    $('pauseLayer').hidden=true;
    // «Elegir canción» vuelve al repertorio exacto que abrió el juego.
    // Inicio, navegación general y salidas de multijugador conservan su flujo.
    const returnToSetlist=chooseSong===true&&songReturnToSetlist!==null;
    screen(returnToSetlist?'setlist':'start');
    if(returnToSetlist){
      const top=songReturnToSetlist.top;
      Setlist.open(); // conserva banda, álbum, filtro, juego y paginación actuales
      // Esperar al layout de las tarjetas, que se regeneran al volver a la vista.
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(state.screen==='setlist')window.scrollTo({left:0,top,behavior:'instant'});
      }));
    }
    if(typeof Accounts!=='undefined'&&!Multiplayer.active)Accounts.applyDeferredPreferences();
  }
  let lastResults=null;
  function paintTimingTip(){
    const tip=$('timingTip');if(!tip)return;
    if(!lastResults||!lastResults.tipMs){tip.hidden=true;tip.replaceChildren();return;}
    tip.hidden=false;tip.replaceChildren();
    const ms=lastResults.tipMs;
    if(lastResults.tipApplied){
      tip.textContent=I18n.t('load.inputTip',{ms:state.settings.inputMs,when:ms>0?I18n.t('load.judgesLater'):I18n.t('load.judgesEarlier')});
      return;
    }
    tip.append(document.createTextNode(I18n.t('load.medianTip',{ms:Math.abs(ms).toFixed(1),when:ms<0?I18n.t('load.medianEarly'):I18n.t('load.medianLate')})));
    const b=document.createElement('button');b.className='small';b.textContent=I18n.t('load.fixTiming');
    b.addEventListener('click',()=>{
      // g.errors already includes audioMs + inputMs. Correct the INPUT-only
      // compensation: moving audioMs here would also shift the visual clock
      // and the shared song origin, breaking the A/V calibration.
      state.settings.inputMs=clamp(Math.round((state.settings.inputMs||0)+ms),-1000,1000);
      refreshSettings();savePreferences();
      lastResults.tipApplied=true;paintTimingTip();
    });
    tip.append(b);
  }
  function paintResults(){
    if(!lastResults)return;
    const {g,song,accuracy,rating}=lastResults;
    $('resultSubtitle').textContent=g.failed?I18n.t('load.resultFailedSubtitle'):I18n.t('load.resultCompleteSubtitle');
    $('resultTitle').textContent=g.failed?I18n.t('load.resultFailed')
      :flawlessRun(g,song.notes.length)?I18n.t('load.resultFullCombo')
      :accuracy>80?I18n.t('load.resultGreat'):I18n.t('load.resultPractice');
    $('resultSong').textContent=I18n.t('load.resultSong',{name:displaySongText(song.name),artist:displaySongText(song.artist),charter:song.charter?' · '+I18n.t('load.chartBy',{charter:displaySongText(song.charter)}):'',difficulty:difficultyLabel(song.difficulty)});
    $('resultScore').textContent=fmt(g.score);
    $('resultMaxCombo').textContent=fmt(g.maxCombo);
    $('resultAccuracy').textContent=accuracy.toFixed(1)+'%';
    $('resultCounts').textContent=I18n.t('load.resultGroups',{hit:fmt(g.hits),total:fmt(song.notes.length),partial:g.partialGroups?I18n.t('load.resultPartial',{n:fmt(g.partialGroups)}):''});
    $('resultTiers').textContent=I18n.t('load.resultTiers',{perfect:fmt(g.tierCounts.Perfect),great:fmt(g.tierCounts.Great),good:fmt(g.tierCounts.Good),misses:fmt(g.misses),overstrums:fmt(g.overstrums),phrases:fmt(g.phrasesWon),power:fmt(g.powerUses)});
    $('resultTiers').title=I18n.t('results.overstrums',{n:fmt(g.overstrums)});
    $('resultStars').setAttribute('aria-label',I18n.t('load.starsAria',{n:rating.stars}));
    $('resultStarInfo').textContent=(g.failed?I18n.t('load.starIncomplete'):rating.fullCombo?I18n.t('load.starFullCombo'):I18n.t('load.starComplete',{n:rating.stars}))
      +I18n.t('load.starBase',{base:fmt(rating.base),four:fmt(Math.ceil(rating.four)),five:fmt(Math.ceil(rating.five))});
    paintTimingTip();
  }
  function showResults(){
    if(typeof GameplayFullscreen!=='undefined')GameplayFullscreen.onLeaveGameplay();
    const g=state.game,song=state.song,accuracy=runAccuracy(g,song.notes.length);
    const rating=songStars(g,song);
    let tipMs=0;
    if(g.errorCount>=12){
      const ms=median(g.errors.subarray(0,g.errorCount))*1000;
      if(Math.abs(ms)>=6)tipMs=ms;
    }
    lastResults={g,song,accuracy,rating,tipMs,tipApplied:false};
    const icons=$('resultStars');icons.replaceChildren();
    for(let i=0;i<5;i++){
      const star=document.createElement('span');star.textContent='★';
      star.className=i<rating.stars?'result-star earned':'result-star';
      if(i<rating.stars&&rating.fullCombo)star.classList.add('gold');
      icons.append(star);
    }
    paintResults();
    $('results').classList.toggle('online-results',Multiplayer.active);
    screen('results');
    leaderboardResultUI();
  }
  function applyI18nControls(){
    renderKeyBindings();
    updateHudArtwork(state.song);
    paintResults();
  }
  I18n.onChange(applyI18nControls);
  function refreshSettings(){
    $('audioAmount').textContent=state.settings.audioMs+' ms';
    $('visualAmount').textContent=state.settings.visualMs+' ms';
    const inputAmount=$('inputAmount');if(inputAmount)inputAmount.textContent=state.settings.inputMs+' ms';
    $('noFailCheck').checked=state.settings.noFail;
    $('openNotesCheck').checked=state.settings.openNotes;
    $('flexChordsCheck').checked=state.settings.flexChords;
    $('judgementTextMode').value=state.settings.judgementText;
    const judgementPosition=$('judgementPositionMode');
    if(judgementPosition)judgementPosition.value=state.settings.judgementPosition||'side';
    refreshJudgementPresentation();
    const graphics=$('graphicsQuality');
    if(graphics)graphics.value=state.settings.graphicsQuality;
    const startFs=$('startInFullscreenCheck');
    if(startFs)startFs.checked=!!state.settings.startInFullscreen;
    $('noteStreakCheck').checked=state.settings.noteStreak!==false;
    const spfx=$('starPowerEffectsCheck'); if(spfx) spfx.checked=!!state.settings.starPowerEffects;
    if(typeof renderPadBindings==='function')renderPadBindings();
  }
  function settings(open){
    if(!open&&state.rebinding!==null){state.rebinding=null;renderKeyBindings();}
    if(!open&&typeof cancelPadListening==='function')cancelPadListening();
    state.settingsOpen=open;$('settingsModal').hidden=!open;
    if(open){if(state.screen==='game'&&!state.paused&&!Multiplayer.active)pauseSong();refreshSettings();}
  }
