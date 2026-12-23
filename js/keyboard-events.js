'use strict';
// FRETLINE · keyboard-events.js — classic script, shared global lexical scope.
  // Firefox: prevent Quick Find from stealing assigned punctuation while
  // Settings is open, without interfering with text inputs or gameplay.
  function guardBrowserFind(ev){
    if(ev.ctrlKey||ev.altKey||ev.metaKey)return;
    const quickFind=ev.code==='Quote'||ev.code==='Slash'||ev.key==="'"||ev.key==='/';
    const normalInput=ev.target instanceof Element&&
      !!ev.target.closest('input,textarea,select,[contenteditable="true"]');
    if(state.settingsOpen){if(quickFind&&!normalInput)ev.preventDefault();return;}
    if(!normalInput&&state.screen==='game'&&state.playing&&!state.paused&&state.keys.includes(ev.code)&&ev.code!==state.keys[FULLSCREEN_KEY_INDEX])
      ev.preventDefault();
  }
  window.addEventListener('keydown',guardBrowserFind,true);
  window.addEventListener('keypress',guardBrowserFind,true);
  // A keydown already judged this code: the legacy keypress path must not fire
  // a second edge for the same physical press.
  const keydownSeen=new Set();
  // Calibration input is isolated here: arrows adjust the current step, Enter
  // confirms, and guitar controls only tap during the "Mando" step.
  function onCalibrationKeyDown(ev){
    const onButton=typeof Element!=='undefined'&&ev.target instanceof Element&&ev.target.closest('button');
    const sync=state.cal&&state.cal.mode==='sync';
    if(ev.code==='Escape'){
      ev.preventDefault();
      if(sync){if(typeof closeSyncCalibration==='function')closeSyncCalibration();else{stopCalibrationSource();state.cal=null;screen('start');}}
      else{stopCalibrationSource();state.cal=null;screen('start');}
      return;
    }
    if(ev.code==='Enter'&&!onButton){
      ev.preventDefault();
      if(sync){
        if(state.cal.step==='intro'&&typeof setSyncCalibrationStep==='function')setSyncCalibrationStep('audio');
        else if(state.cal.step==='summary'&&typeof saveSyncCalibration==='function')saveSyncCalibration();
        return;
      }
      acceptCalibration();return;
    }
    if(ev.repeat)return;
    if(sync){
      // Space and every assigned guitar control are taps. A focused button
      // already turns Space into a click, so let that path handle it once;
      // frets and the whammy/star switch always tap even with focus on a button.
      const tapControl=ev.code==='Space'||fretForKey(ev.code)>=0||isOpenKey(ev.code)||isStarKey(ev.code);
      const spaceOnButton=onButton&&ev.code==='Space';
      if((state.cal.step==='audio'||state.cal.step==='video')&&tapControl&&!spaceOnButton){
        ev.preventDefault();
        if(typeof registerSyncCalibrationTap==='function')
          registerSyncCalibrationTap(Number.isFinite(ev.timeStamp)?ev.timeStamp:performance.now());
      }
      return;
    }
    // Input calibration measures control latency: any assigned guitar control
    // counts as a tap, timestamped by the browser, never by this handler.
    if(state.cal&&state.cal.phase==='input'&&
       (fretForKey(ev.code)>=0||isOpenKey(ev.code)||isStarKey(ev.code))){
      ev.preventDefault();
      if(typeof registerInputCalibrationTap==='function')
        registerInputCalibrationTap(Number.isFinite(ev.timeStamp)?ev.timeStamp:performance.now());
      return;
    }
    if(ev.code==='ArrowLeft'||ev.code==='ArrowRight'){
      ev.preventDefault();adjustCalibrationOffset(ev.code==='ArrowLeft'?-CALIBRATION_STEP_MS:CALIBRATION_STEP_MS);
    }
  }
  // One entry point for every physical guitar input. The event is queued with
  // its original timeStamp and processed before the miss sweep of the next
  // frame, so a busy main thread cannot turn a valid press into a Miss.
  function submitKeyboardInput(ev,down){
    // sin motivo. La penalización la decide judgement.js, no este filtro.
    const ignore=reason=>{if(typeof ignorePress==='function')ignorePress(reason,ev,down);};
    if(!state.playing||state.paused||!state.game){
      ignore(state.paused?'pausa':(!state.playing?'partida terminada':'sin partida'));return;
    }
    const lane=fretForKey(ev.code),open=state.game.openNotesEnabled&&isOpenKey(ev.code),star=isStarKey(ev.code);
    if(lane<0&&!open&&!star){ignore('tecla no asignada');return;}
    ev.preventDefault();
    if(typeof queueInput==='function')queueInput(ev,down);
    else playKeyEvent(ev,down);
  }
  document.addEventListener('keydown',ev=>{
    if(state.settingsOpen&&ev.code==='Escape'){
      if(handleRebinding(ev))return;
      ev.preventDefault();if(!ev.repeat)settings(false);return;
    }
    if(keyboardIsEditing(ev))return;
    // Let the browser actually reload on Ctrl+R / Cmd+R. A reload exits
    // the current online session (the pagehide cleanup runs below).
    if((ev.ctrlKey||ev.metaKey)&&ev.code==='KeyR')return;
    observePhysicalKey(ev,true);
    if(handleRebinding(ev))return;
    if(state.settingsOpen)return;
    if(state.screen==='calibration'){onCalibrationKeyDown(ev);return;}
    const plainKey=!ev.ctrlKey&&!ev.metaKey&&!ev.altKey;
    if(plainKey&&ev.code===state.keys[RESTART_KEY_INDEX]&&(state.screen==='game'||state.screen==='results')){ev.preventDefault();if(!ev.repeat)startGameFromGesture();return;}
    if(plainKey&&ev.code===state.keys[PAUSE_KEY_INDEX]&&state.screen==='game'){
      ev.preventDefault();if(!ev.repeat){if(state.paused)resumeSong();else pauseSong();}return;
    }
    if(state.screen==='game'){
      keydownSeen.add(ev.code);
      submitKeyboardInput(ev,true);
    }
  });
  document.addEventListener('keypress',ev=>{
    if(keyboardIsEditing(ev))return;
    // Compatibility path for printable punctuation on some keyboard layouts.
    // keydown is always preferred, and keypress must never score twice.
    if(ev.repeat||ev.ctrlKey||ev.altKey||ev.metaKey)return;
    if(keydownSeen.has(ev.code))return;
    if(state.settingsOpen)return;
    if(state.screen!=='game'||!state.playing||state.paused||!state.game)return;
    const lane=fretForKey(ev.code),open=state.game.openNotesEnabled&&isOpenKey(ev.code);
    if(lane<0&&!open&&!isStarKey(ev.code))return;
    if((lane>=0 && (state.game.held&(1<<lane))) || (open&&state.game.openHeld)){
      if(typeof ignorePress==='function')ignorePress('ya apretada',ev,true);
      return; // keydown ya gestionó esta tecla; legacy keypress no hace un segundo flanco
    }
    submitKeyboardInput(ev,true);
  });
  document.addEventListener('keyup',ev=>{keydownSeen.delete(ev.code);observePhysicalKey(ev,false);if(keyboardIsEditing(ev)||state.settingsOpen)return;if(state.screen==='game')submitKeyboardInput(ev,false);});
  window.addEventListener('blur',()=>{
    physicalDown.clear();keydownSeen.clear();
    if(state.screen==='game'&&state.playing&&!state.paused&&!Multiplayer.active){
      if(state.game&&typeof resetInputState==='function')resetInputState(state.game,{clearHolds:true,clearPresses:true,clearChordProgress:true});
      pauseSong();
    }
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&state.screen==='game'&&state.playing&&!state.paused&&!Multiplayer.active){
      if(state.game&&typeof resetInputState==='function')resetInputState(state.game,{clearHolds:true,clearPresses:true,clearChordProgress:true});
      pauseSong();
    }
  });
  let gameplayFrameId=null;
  function cancelGameplayFrame(){
    if(gameplayFrameId===null)return;
    cancelAnimationFrame(gameplayFrameId);
    gameplayFrameId=null;
  }
  function requestGameplayFrame(){
    if(state.screen!=='calibration'&&(state.screen!=='game'||!state.playing||state.paused)){
      cancelGameplayFrame();return;
    }
    if(gameplayFrameId===null)gameplayFrameId=requestAnimationFrame(frame);
  }
  function frame(){
    gameplayFrameId=null;
    if(state.screen==='game'&&state.playing){
      if(!state.paused)tickGameplay(); // En pausa el canvas queda congelado: no repintar 60 veces/s.
    }else if(state.screen==='calibration')drawCalibration();
    requestGameplayFrame();
  }
  renderKeyBindings();refreshSettings();savePreferences();
  requestGameplayFrame();
  // Los motivos descartados se guardan como CÓDIGOS (ver judgement.js);
  // rendering.js es el único dueño del repintado del HUD de sincronización.
  function applyI18nKeyboard(){}
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nKeyboard);
