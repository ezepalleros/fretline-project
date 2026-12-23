'use strict';
// FRETLINE · preferences.js — classic script, shared global lexical scope.
  // ========================= COOKIE SETTINGS (NO SONG DATA) =========================
  // Only tiny, user-editable preferences are serialized. Never save chart,
  // audio, searches, URLs, package bytes or playback progress. Browsers often
  // reject cookies on file://, so report that limitation rather than claiming
  // preferences were saved. No localStorage/sessionStorage/IndexedDB fallback.
  const COOKIE_NAME='fretline_prefs_v1';
  const COOKIE_DAYS=180;
  let portraitModePreference='auto';
  const PREF_KEYS=['audioMs','visualMs','noFail','openNotes','flexChords','sfxMuted','sfxVolume'];
  // Ajustes añadidos después: opcionales para que cookies y registros de cuenta
  // antiguos sigan siendo válidos (conservan el valor por defecto). inputMs es
  // una compensación independiente de la latencia de los controles.
  const PREF_OPTIONAL_KEYS=['musicVolume','judgementText','judgementPosition','noteStreak','padBindings','starPowerEffects','inputMs','timingRev'];
  const JUDGEMENT_TEXT_MODES=['off','words','ms'];
  const JUDGEMENT_POSITION_MODES=['side','guitar'];
  const GRAPHICS_QUALITY_MODES=['auto','high','low'];
  const TIMING_REVISION=2;
  function optionalPrefIsValid(key,value){
    if(value===undefined)return true;
    if(key==='timingRev')return value===TIMING_REVISION;
    if(key==='noteStreak'||key==='starPowerEffects')return typeof value==='boolean';
    if(key==='judgementPosition')return JUDGEMENT_POSITION_MODES.includes(value);
    if(key==='inputMs')return Number.isInteger(value)&&value>=-1000&&value<=1000;
    if(key==='padBindings')return Array.isArray(value)&&value.length===8&&value.every(v=>typeof v==='string'&&/^(|b\d{1,2}|a\d{1,2}[+-])$/.test(v));
    return key==='musicVolume'?Number.isInteger(value)&&value>=0&&value<=100:JUDGEMENT_TEXT_MODES.includes(value);
  }
  function cookieValue(){
    const entry=document.cookie.split('; ').find(part=>part.startsWith(COOKIE_NAME+'='));
    return entry?entry.slice(COOKIE_NAME.length+1):null;
  }
  // The same validated shape is used for cookies and the private Firebase
  // preferences record. No chart, audio, searches or auth tokens are stored.
  function preferenceSnapshot(){
    // The account rules accept the nine shared keys; fullscreen is device-local.
    const preferences={keys:state.keys.slice(0,FULLSCREEN_KEY_INDEX),settings:{}};
    for(const key of [...PREF_KEYS,...PREF_OPTIONAL_KEYS])preferences.settings[key]=Array.isArray(state.settings[key])?[...state.settings[key]]:state.settings[key];
    return preferences;
  }
  function playerKeyBindings(keys,fullscreenKey=DEFAULT_KEYS[FULLSCREEN_KEY_INDEX]){
    if(!Array.isArray(keys)||keys.length<PAUSE_KEY_INDEX||keys.length>FULLSCREEN_KEY_INDEX)return null;
    // Older snapshots contain only the guitar controls.
    const bindings=[...keys];
    bindings[PAUSE_KEY_INDEX]??=DEFAULT_KEYS[PAUSE_KEY_INDEX];
    bindings[RESTART_KEY_INDEX]??=DEFAULT_KEYS[RESTART_KEY_INDEX];
    if(new Set(bindings).size!==FULLSCREEN_KEY_INDEX||
       !bindings.every(key=>typeof key==='string'&&ACCEPTED_KEYS.test(key)))return null;
    if(fullscreenKey!==''&&(typeof fullscreenKey!=='string'||!ACCEPTED_KEYS.test(fullscreenKey)))
      fullscreenKey=DEFAULT_KEYS[FULLSCREEN_KEY_INDEX];
    bindings.push(bindings.includes(fullscreenKey)?'':fullscreenKey);
    return bindings;
  }
  function preferenceIsValid(prefs){
    if(!prefs||!playerKeyBindings(prefs.keys)||!prefs.settings||typeof prefs.settings!=='object')return false;
    return PREF_OPTIONAL_KEYS.every(key=>optionalPrefIsValid(key,prefs.settings[key]))&&PREF_KEYS.every(key=>{
      const value=prefs.settings[key];
      return key==='sfxVolume'?Number.isInteger(value)&&value>=0&&value<=100:
        key.endsWith('Ms')?Number.isInteger(value)&&value>=-1000&&value<=1000:
        typeof value==='boolean';
    });
  }
  // The v2 timing system measures output latency automatically. Offsets saved
  // by older versions encoded that latency by hand and would double-compensate
  // every hit, so reset them once and let the player recalibrate if needed.
  function migrateTimingSettings(){
    if(state.settings.timingRev===TIMING_REVISION)return;
    state.settings.audioMs=0;state.settings.visualMs=0;state.settings.inputMs=0;
    state.settings.timingRev=TIMING_REVISION;
  }
  function applyPreferenceSnapshot(prefs,{refresh=false,fullscreenKey=state.keys[FULLSCREEN_KEY_INDEX]}={}){
    if(!preferenceIsValid(prefs))return false;
    state.keys=playerKeyBindings(prefs.keys,fullscreenKey);
    for(const key of PREF_KEYS)state.settings[key]=prefs.settings[key];
    for(const key of PREF_OPTIONAL_KEYS)if(prefs.settings[key]!==undefined)state.settings[key]=Array.isArray(prefs.settings[key])?[...prefs.settings[key]]:prefs.settings[key];
    migrateTimingSettings();
    if(refresh){
      if(typeof setMusicVolume==='function')setMusicVolume(state.settings.musicVolume);
      // Never change the judgement/input state of a running song while a
      // delayed authentication request is completing.
      if(typeof Sfx!=='undefined'){
        Sfx.setMuted(state.settings.sfxMuted);Sfx.setVolume(state.settings.sfxVolume);
      }
      if(typeof renderKeyBindings==='function')renderKeyBindings();
      if(typeof refreshSettings==='function')refreshSettings();
      if(state.song&&!state.playing&&typeof syncPlayableTrack==='function'){
        syncPlayableTrack();updateDifficultyUI();
      }
    }
    return true;
  }
  function loadPreferences(){
    try{
      const stored=cookieValue();if(!stored)return;
      const prefs=JSON.parse(decodeURIComponent(stored));
      // Graphics quality belongs to this device, not the signed-in account.
      if(GRAPHICS_QUALITY_MODES.includes(prefs?.graphicsQuality))
        state.settings.graphicsQuality=prefs.graphicsQuality;
      if(typeof prefs?.portraitMode==='boolean')portraitModePreference=prefs.portraitMode;
      if(typeof prefs?.startInFullscreen==='boolean')state.settings.startInFullscreen=prefs.startInFullscreen;
      if(applyPreferenceSnapshot(prefs,{fullscreenKey:prefs?.fullscreenKey}))return;
      if(typeof prefs?.startInFullscreen==='boolean')state.settings.startInFullscreen=prefs.startInFullscreen;
      // Older FRETLINE versions wrote fewer settings fields. Preserve their
      // valid bindings and individual options instead of discarding the cookie.
      const keys=playerKeyBindings(prefs?.keys,prefs?.fullscreenKey);
      if(keys)state.keys=keys;
      if(prefs?.settings&&typeof prefs.settings==='object'){
        for(const key of PREF_KEYS){
          const value=prefs.settings[key];
          if(key==='sfxVolume'){
            if(Number.isInteger(value)&&value>=0&&value<=100)state.settings[key]=value;
          }else if(key.endsWith('Ms')){
            if(Number.isInteger(value)&&value>=-1000&&value<=1000)state.settings[key]=value;
          }else if(typeof value==='boolean')state.settings[key]=value;
        }
        for(const key of PREF_OPTIONAL_KEYS)
          if(prefs.settings[key]!==undefined&&optionalPrefIsValid(key,prefs.settings[key]))state.settings[key]=Array.isArray(prefs.settings[key])?[...prefs.settings[key]]:prefs.settings[key];
      }
    }catch(e){/* A malformed or blocked cookie must never stop gameplay. */}
    migrateTimingSettings();
  }
  function savePreferences({cloud=true}={}){
    const preferences=preferenceSnapshot();let ok=false;
    try{
      const encoded=encodeURIComponent(JSON.stringify({...preferences,
        graphicsQuality:state.settings.graphicsQuality||'auto',portraitMode:portraitModePreference,startInFullscreen:!!state.settings.startInFullscreen,
        fullscreenKey:state.keys[FULLSCREEN_KEY_INDEX]}));
      const secure=location.protocol==='https:'?'; Secure':'';
      document.cookie=`${COOKIE_NAME}=${encoded}; Max-Age=${COOKIE_DAYS*86400}; SameSite=Lax; path=/${secure}`;
      ok=cookieValue()===encoded;
      const status=$('cookieStatus');if(status)status.textContent=ok
        ?' ✓ Preferencias guardadas en este navegador.'
        :' ⚠ Este navegador no acepta cookies. Los ajustes solo están en memoria.';
    }catch(e){
      const status=$('cookieStatus');if(status)status.textContent=' ⚠ Cookie no disponible: ajustes solo en memoria.';
    }
    // Debounced remote persistence. Cloud operations run only for a signed-in
    // account; guests still use cookies, never remote /users nodes.
    if(cloud&&typeof Accounts!=='undefined'&&typeof Accounts.preferencesChanged==='function')
      Accounts.preferencesChanged();
    return ok;
  }
  loadPreferences();
