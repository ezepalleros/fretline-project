'use strict';
// FRETLINE accounts · Firebase Authentication official modular SDK (loaded only
// on HTTPS/localhost) + existing RTDB REST. No song/audio data is persisted.
// Auth SDK persists a signed-in SESSION on this origin; guests remain anonymous
// with the original in-memory REST identity.
const Accounts=(()=>{
  const API_VERSION='13.1.0';
  const modules={};
  let auth=null,user=null,profile=null,lists={},initPromise=null,authHydrated=false,processing=false;
  let cloudPrefsTimer=null,cloudPrefsRetryTimer=null,cloudPrefsRevision=0,cloudPrefsLoadedFor=null;
  // I18n: descriptores {key, vars}; las vars función se resuelven al repintar,
  // así un detalle que viene de otro error traducido cambia con el idioma.
  const acMsg=(key,vars)=>({key,vars:vars||{}});
  function acResolveVars(vars){
    const out={};
    for(const [name,value] of Object.entries(vars||{}))out[name]=typeof value==='function'?value():value;
    return out;
  }
  function acText(spec){
    if(typeof spec==='string')return spec;
    if(!spec)return '';
    return I18n.t(spec.key,acResolveVars(spec.vars));
  }
  function acError(key,vars,extra){
    return Object.assign(new Error(I18n.t(key,acResolveVars(vars))),{i18nKey:key,i18nVars:vars||{},...extra});
  }
  let deferredPrefs=null,cloudPrefsSpec=acMsg('account.preferencesStatus');
  function paintCloudPrefs(){
    const el=$id('accountPreferencesStatus');if(el)el.textContent=acText(cloudPrefsSpec);
  }
  function showCloudPrefs(spec){
    cloudPrefsSpec=spec||acMsg('account.preferencesStatus');
    paintCloudPrefs();
  }
  function cancelCloudPrefTimer(){
    if(cloudPrefsTimer!==null){clearTimeout(cloudPrefsTimer);cloudPrefsTimer=null;}
    if(cloudPrefsRetryTimer!==null){clearTimeout(cloudPrefsRetryTimer);cloudPrefsRetryTimer=null;}
  }
  // Called by the existing savePreferences(); avoids one network write per
  // slider event and never runs for anonymous guests. Saving is automatic:
  // there is no manual button. A toast confirms the save; a failed save is
  // retried twice (4 s, 12 s) and only then reported, so the user is not
  // flooded with notices. The next change starts a fresh attempt.
  const PREF_RETRY_MS=[4000,12000];
  function preferencesChanged(){
    cloudPrefsRevision++;
    if(!isRegistered()||cloudPrefsLoadedFor!==user.uid)return;
    cancelCloudPrefTimer();
    const uid=user.uid;
    showCloudPrefs(acMsg('account.prefsSaving'));
    const attempt=n=>{
      uploadPreferences(uid).then(saved=>{
        if(saved)UiFeedback.toast('success',I18n.t('account.prefsSaved'),I18n.t('account.prefsSavedDetail'));
      }).catch(e=>{
        if(user?.uid!==uid)return;
        if(n<PREF_RETRY_MS.length){
          showCloudPrefs(acMsg('account.prefsRetry'));
          cloudPrefsRetryTimer=setTimeout(()=>{cloudPrefsRetryTimer=null;attempt(n+1);},PREF_RETRY_MS[n]);
        }else{
          const detail=()=>acText(appError(e));
          showCloudPrefs(acMsg('account.prefsSaveFailed',{detail}));
          UiFeedback.toast('error',I18n.t('account.prefsSaveFailedTitle'),acText(acMsg('account.prefsSaveFailedToast',{detail})));
        }
      });
    };
    cloudPrefsTimer=setTimeout(()=>{cloudPrefsTimer=null;attempt(0);},650);
  }
  async function uploadPreferences(uid){
    if(!isRegistered()||user.uid!==uid)return false;
    const prefs=preferenceSnapshot();
    if(!preferenceIsValid(prefs))throw acError('account.prefsInvalidValues');
    const revision=cloudPrefsRevision;
    await dbRequest(`/users/${uid}/preferences`,{method:'PUT',value:{...prefs,updatedAt:{'.sv':'timestamp'}}});
    if(user?.uid!==uid)return false;
    if(cloudPrefsRevision!==revision){preferencesChanged();return false;}
    showCloudPrefs(acMsg('account.prefsSavedCheck'));
    return true;
  }
  async function loadCloudPreferences(uid){
    const revision=cloudPrefsRevision;
    const raw=await dbRequest(`/users/${uid}/preferences`);
    if(!isRegistered()||user.uid!==uid)return;
    cloudPrefsLoadedFor=uid;
    if(raw){
      if(!preferenceIsValid(raw)){
        showCloudPrefs(acMsg('account.prefsInvalidRemote'));
        return;
      }
      if(cloudPrefsRevision!==revision){
        // User already edited this tab while the login request was in flight.
        // Do not overwrite their fresh changes with an older remote snapshot.
        await uploadPreferences(uid);return;
      }
      if(state.playing||state.screen==='results'||Multiplayer.active){
        deferredPrefs=raw;
        showCloudPrefs(acMsg('account.prefsDeferred'));
      }else{
        applyPreferenceSnapshot(raw,{refresh:true});
        savePreferences({cloud:false});
        showCloudPrefs(acMsg('account.prefsRestored'));
      }
    }else{
      await uploadPreferences(uid);
    }
  }
  function applyDeferredPreferences(){
    if(!deferredPrefs||state.playing||state.screen==='results'||Multiplayer.active||!isRegistered())return;
    if(applyPreferenceSnapshot(deferredPrefs,{refresh:true})){
      savePreferences({cloud:false});
      showCloudPrefs(acMsg('account.prefsApplied'));
    }
    deferredPrefs=null;
  }
  
  const $id=id=>document.getElementById(id);
  const isRegistered=()=>!!user&&!user.isAnonymous;
  const validListId=s=>/^list_[A-Za-z0-9_-]{8,34}$/.test(String(s||''));
  const name=s=>leaderboardNickname(s);
  // A registered profile has a stricter public-name policy than the legacy
  // guest nicknames. Keep validation in one place for registration and edits.
  const ACCOUNT_NAME_FORMAT=/^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ](?:[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ _-]*[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ])?$/u;
  const ACCOUNT_NAME_BLOCKED=/(^|[ _-])(admin|administrador|moderador|moderator|staff|soporte|support|firebase|fretline|oficial|official|puto|puta|mierda|pelotudo|fuck|shit|bitch)([ _-]|$)/i;
  function validateAccountName(value){
    const n=String(value??'').normalize('NFC').trim();
    if(n.length<3||n.length>20)throw acError('account.nameLength');
    if(!ACCOUNT_NAME_FORMAT.test(n)||/( {2}|__|--)/.test(n))throw acError('account.nameChars');
    if(ACCOUNT_NAME_BLOCKED.test(n))throw acError('account.nameReserved');
    return n;
  }
  function initialAccountName(raw,uid){
    const candidate=String(raw??'').normalize('NFC').trim();
    try{return validateAccountName(candidate);}catch(_){return I18n.t('account.defaultNickname',{uid:uid.slice(0,6)});}
  }
  // Password policy for NEW email/password registrations. Existing users can
  // still sign in; Google authentication does not involve a local password.
  function passwordChecks(password){
    const p=String(password??'');
    return [p.length>=12 && p.length<=128,/\p{Ll}/u.test(p),/\p{Lu}/u.test(p),/\p{N}/u.test(p),/[^\p{L}\p{N}\s]/u.test(p)];
  }
  const PASSWORD_HINT_KEYS=['account.pwLength','account.pwLower','account.pwUpper','account.pwNumber','account.pwSymbol'];
  function validatePassword(password,email){
    const p=String(password??'');
    if(!passwordChecks(p).every(Boolean))throw acError('account.pwWeak');
    const local=String(email??'').split('@')[0].toLowerCase();
    if(local.length>=4&&p.toLowerCase().includes(local))throw acError('account.pwContainsEmail');
    return p;
  }
  function showPasswordChecklist(){
    const el=$id('accountPasswordRules');if(!el)return;
    const checks=passwordChecks($id('accountRegisterPassword').value);
    for(const [i,item] of Array.from(el.children).entries()){
      item.textContent=(checks[i]?'✓ ':'○ ')+I18n.t(PASSWORD_HINT_KEYS[i]);
      item.classList.toggle('passed',checks[i]);
    }
    const match=$id('accountPasswordMatch');
    const confirm=$id('accountRegisterConfirm').value;
    if(match){
      match.textContent=confirm
        ?(confirm===$id('accountRegisterPassword').value?I18n.t('account.pwMatch'):I18n.t('account.pwMismatch'))
        :I18n.t('account.confirmHelp');
      match.classList.toggle('passed',!!confirm&&confirm===$id('accountRegisterPassword').value);
    }
  }
  let registrationName=null,accountStatusSpec=null,accountStatusError=false;
  function paintStatus(){
    const el=$id('accountStatus');if(!el)return;
    const text=acText(accountStatusSpec),isError=accountStatusError;
    el.classList.toggle('account-error',isError);
    if(!text){el.replaceChildren();el.classList.remove('ui-inline-feedback');el.hidden=true;return;}
    el.hidden=false;
    const key=accountStatusSpec?.key||'';
    const kind=isError?'error':/Saving|Restoring|Searching|Loading|Checking|Processing|Preparing/i.test(key)?'working':
      /Updated|Created|Signed|Saved|Closed|Completed|Added|Deleted/i.test(key)?'success':'info';
    const detail=accountStatusSpec?.detailKey?acText(acMsg(accountStatusSpec.detailKey,accountStatusSpec.detailVars))
      :isError?I18n.t('account.statusErrorDetail'):'';
    UiFeedback.inline(el,kind,text,detail);
  }
  function status(spec,isError=false){
    accountStatusSpec=spec||null;accountStatusError=!!isError||!!(spec&&spec.error);
    paintStatus();
  }
  function statusError(e){status(appError(e),true);}
  function appError(e){
    if(e?.i18nKey)return acMsg(e.i18nKey,e.i18nVars);
    const code=String(e?.code||'');const keys={
      'auth/email-already-in-use':'account.authEmailInUse',
      'auth/invalid-email':'account.authInvalidEmail',
      'auth/weak-password':'account.authWeakPassword',
      'auth/invalid-credential':'account.authInvalidCredential',
      'auth/wrong-password':'account.authWrongPassword',
      'auth/popup-closed-by-user':'account.authPopupClosed',
      'auth/popup-blocked':'account.authPopupBlocked',
      'auth/unauthorized-domain':'account.authUnauthorizedDomain',
      'auth/operation-not-allowed':'account.authOperationNotAllowed',
      'auth/too-many-requests':'account.authTooManyRequests'
    };
    return acMsg(keys[code]||'account.errorRaw',keys[code]?{}:{detail:String(e?.message||e||'')});
  }
  const configured=()=>firebaseReady()&&/^https?:$/.test(location.protocol);
  const connected=()=>authHydrated;
  function authChangeAllowed(){
    if(typeof Multiplayer!=='undefined'&&Multiplayer.active)throw acError('account.leaveRoomFirst');
    if(state.playing)throw acError('account.finishSongFirst');
  }
  async function initialize(){
    if(initPromise)return initPromise;
    initPromise=(async()=>{
      if(!configured()){status(acMsg('account.requiresHosting'));render();return;}
      const loading=acMsg('account.processing');
      status(loading);
      try{
        const [appSdk,authSdk]=await Promise.all([
          import(`https://www.gstatic.com/firebasejs/${API_VERSION}/firebase-app.js`),
          import(`https://www.gstatic.com/firebasejs/${API_VERSION}/firebase-auth.js`)
        ]);
        Object.assign(modules,authSdk);
        const app=appSdk.getApps().length?appSdk.getApp():appSdk.initializeApp({
          apiKey:FRETLINE_FIREBASE.apiKey,authDomain:'guitar-magestic.firebaseapp.com',
          projectId:'guitar-magestic',appId:'1:160328829823:web:331e35d20ff01c1549a84a',
          databaseURL:FRETLINE_FIREBASE.databaseURL
        });
        // Let the SDK restore or migrate the existing session without forcing
        // a storage switch on every page load. The popup resolver is only
        // needed when the user explicitly starts Google sign-in.
        auth=authSdk.initializeAuth(app,{
          persistence:[authSdk.indexedDBLocalPersistence,authSdk.browserLocalPersistence]
        });
        await auth.authStateReady();
        authSdk.onAuthStateChanged(auth,applyAuthUser,statusError);
      }catch(e){
        status(acMsg('account.authLoadFailed',{detail:()=>acText(appError(e))}),true);
        return;
      }
      authHydrated=true;
      if(accountStatusSpec===loading)status('');
      applyAuthUser(auth.currentUser);
      if(!isRegistered())render();
    })();
    return initPromise;
  }
  function applyAuthUser(next){
    const oldUid=user?.uid;
    user=next?.isAnonymous?null:next;
    const uid=user?.uid;
    if(oldUid===uid)return;
    cancelCloudPrefTimer();cloudPrefsRevision=0;cloudPrefsLoadedFor=null;
    deferredPrefs=null;profile=null;lists={};fullComboCount=null;fullComboFailedAt=0;historyRows=null;historyRankCache.clear();dashboardTab='profile';
    showCloudPrefs(uid?acMsg('account.prefsRestoring'):acMsg('account.prefsLoginRequired'));
    render();
    // Profile requests await readiness for credentials; do not await them here.
    if(uid)void loadAccount().catch(e=>{
      if(user?.uid===uid)status(acMsg('account.loadRulesFailed',{detail:()=>acText(appError(e))}),true);
    });
  }
  async function ready(){await initialize();}
  async function credentials(forceRefresh=false){
    if(!configured())return null;
    await ready();
    if(!connected())throw acError('account.authUnavailable');
    // Only a settled Firebase session may use the caller's guest REST flow.
    const current=auth.currentUser;
    if(!current||current.isAnonymous)return null;
    const idToken=await current.getIdToken(forceRefresh);
    if(auth.currentUser?.uid!==current.uid)throw acError('account.sessionEnded');
    return {uid:current.uid,idToken,expiresAt:Date.now()+300000,registered:true};
  }
  async function dbRequest(path,{method='GET',value}={}){
    if(typeof waitForGameplayIdle==='function'&&state.playing)await waitForGameplayIdle();
    const current=await credentials();if(!current)throw acError('account.signInRequired');
    if(!/^\/(?:users|songLists)\//.test(path))throw acError('account.invalidProfilePath');
    const send=async idToken=>{
      if(typeof waitForGameplayIdle==='function'&&state.playing)await waitForGameplayIdle();
      if(user?.uid!==current.uid)throw acError('account.sessionEnded');
      const url=new URL(firebaseDatabaseURL()+path+'.json');url.searchParams.set('auth',idToken);
      const response=await fetch(url.toString(),{method,cache:'no-store',headers:value===undefined?{}:{'Content-Type':'application/json'},body:value===undefined?undefined:JSON.stringify(value)});
      if(typeof waitForGameplayIdle==='function'&&state.playing)await waitForGameplayIdle();
      const result=await response.json().catch(()=>null);
      return {response,result};
    };
    let {response,result}=await send(current.idToken);
    // The SDK can hand back a cached token that the database already rejects
    // (expired or revoked session). Force one refresh and retry before
    // surfacing the permission error, so a stale token never blocks a save.
    if((response.status===401||response.status===403)&&user?.uid===current.uid){
      try{
        const refreshed=await user.getIdToken(true);
        if(user?.uid===current.uid)({response,result}=await send(refreshed));
      }catch(_){/* keep the original response and its error details */}
    }
    if(!response.ok)throw acError('account.dbHttpError',{
      method,path,status:response.status,
      detail:typeof result?.error==='string'?result.error:()=>I18n.t('account.accessDenied')
    });
    return result;
  }
  async function loadAccount(){
    if(!isRegistered())return;
    const uid=user.uid;
    const [raw,rawLists]=await Promise.all([dbRequest(`/users/${uid}/profile`),dbRequest(`/songLists/${uid}`)]);
    if(user?.uid!==uid)return;
    profile=raw||null;lists=rawLists&&typeof rawLists==='object'?rawLists:{};
    if(!profile){
      const initial=initialAccountName(registrationName||leaderboardState.nickname||user.displayName||user.email?.split('@')[0],uid);
      // Create once. New nicknames are patched without replacing createdAt.
      const fresh={nickname:initial,createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'}};
      await dbRequest(`/users/${uid}/profile`,{method:'PUT',value:fresh});
      const created=await dbRequest(`/users/${uid}/profile`);
      if(user?.uid!==uid)return;
      profile=created||{nickname:initial};
    }
    try{await mergeGuestFavorites(uid);}catch(e){
      if(user?.uid===uid)UiFeedback.toast('error',I18n.t('account.favoritesMergeFailed'),acText(appError(e)));
    }
    if(user?.uid!==uid)return;
    registrationName=null;
    applyName();render();
    // Preferences are independent from nickname, score history and lists.
    try{await loadCloudPreferences(uid);}catch(e){
      if(user?.uid===uid)showCloudPrefs(acMsg('account.prefsRestoreFailed',{detail:()=>acText(appError(e))}));
    }
  }
  function applyName(){
    if(!isRegistered()||!profile?.nickname)return;
    const n=name(profile.nickname);
    leaderboardState.nickname=n;
    const nick=$id('leaderboardNickname');if(nick)nick.value=n;
    const online=$id('multiName');if(online&&!(typeof Multiplayer!=='undefined'&&Multiplayer.active))online.value=n;
  }
  async function register(email,password,requestedName){
    authChangeAllowed();await ready();if(!connected())throw acError('account.authUnavailable');
    const safeName=validateAccountName(requestedName);
    validatePassword(password,email);
    registrationName=safeName;
    try{
      const credential=await modules.createUserWithEmailAndPassword(auth,email,password);
      // onAuthStateChanged loads the account profile with registrationName.
      // Existing guest / Google sign-in paths remain unchanged.
      return credential;
    }catch(e){registrationName=null;throw e;}
  }
  async function login(email,password){authChangeAllowed();await ready();if(!connected())throw acError('account.authUnavailable');
    return modules.signInWithEmailAndPassword(auth,email,password);}
  async function google(){authChangeAllowed();await ready();if(!connected())throw acError('account.authUnavailable');
    return modules.signInWithPopup(auth,new modules.GoogleAuthProvider(),modules.browserPopupRedirectResolver);}
  async function logout(){authChangeAllowed();
    const uid=user?.uid;
    // Flush the last debounced edit before dropping the signed-in token.
    if(cloudPrefsTimer!==null&&isRegistered()){
      cancelCloudPrefTimer();
      try{await uploadPreferences(uid);}catch(e){
        UiFeedback.toast('error',I18n.t('account.prefsSaveFailedTitle'),
          acText(acMsg('account.prefsSaveFailed',{detail:()=>acText(appError(e))})));
      }
    }
    if(uid&&auth.currentUser?.uid===uid)await modules.signOut(auth);
  }
  async function reset(email){await ready();if(!connected())throw acError('account.authUnavailable');
    await modules.sendPasswordResetEmail(auth,email);}
  async function setName(value){
    if(!isRegistered())throw acError('account.signInToRename');
    const n=validateAccountName(value);
    // Update just nickname + server timestamp; do not re-create the profile
    // (which would violate immutable createdAt rules after sign-up).
    const uid=user.uid;
    const current=profile||await dbRequest(`/users/${uid}/profile`);
    if(!current){
      await dbRequest(`/users/${uid}/profile`,{method:'PUT',value:{nickname:n,createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'}}});
    }else{
      await dbRequest(`/users/${uid}/profile`,{method:'PATCH',value:{nickname:n,updatedAt:{'.sv':'timestamp'}}});
    }
    profile=await dbRequest(`/users/${uid}/profile`)||{nickname:n};
    saveLeaderboardNickname(n);applyName();render();
  }
  function normalizeSong(song){
    const md5=String(song?.md5||'').toLowerCase();if(!/^[a-f0-9]{32}$/.test(md5))throw acError('account.invalidMd5');
    const noteCounts=Array.isArray(song?.notesData?.noteCounts)?song.notesData.noteCounts.filter(x=>x?.instrument==='guitar'&&['easy','medium','hard','expert'].includes(x.difficulty)&&Number.isInteger(x.count)&&x.count>0).map(x=>({instrument:'guitar',difficulty:x.difficulty,count:x.count})):[];
    if(!noteCounts.length)throw acError('account.noGuitarChart');
    return {md5,name:displaySongText(song.name||'').slice(0,100),artist:displaySongText(song.artist||'').slice(0,90),
      charter:displaySongText(song.charter||'').slice(0,90),genre:displaySongText(song.genre||'').slice(0,60),
      album:displaySongText(song.album||'').slice(0,90),year:String(song.year||'').slice(0,16),
      song_length:Math.max(0,Math.round(Number(song.song_length)||0)),notesData:{noteCounts}};
  }
  const FIELDS=Object.freeze(['name','artist','album','genre','year','charter']);
  const FIELD_NAME_KEYS={name:'account.fieldName',artist:'account.fieldArtist',album:'account.fieldAlbum',genre:'account.fieldGenre',year:'account.fieldYear',charter:'account.fieldCharter'};
  const playlistCache=new Map();
  // A single manual operation may scan at most 24 Chorus pages, sequentially.
  // 80 songs is a client-side cap; RTDB data structures are not trusted for enforcement.
  const LIST_MAX_SONGS=80, LIST_MAX_PAGES=24, CHORUS_INTERVAL_MS=400;
  const FAVORITES_ID='list_favorites', FAVORITES_STORAGE='fretline_favorites_v1';
  // ---- Favoritos: helpers puros
  // Reconstruye un mapa de canciones solo con claves md5 y canciones que
  // normalizeSong acepte. Se usa para leer localStorage (no confiable) y para
  // normalizar lo que llega de RTDB antes de mostrarlo.
  function sanitizeFavoriteSongs(source,normalize=normalizeSong){
    const out=Object.create(null);
    if(!source||typeof source!=='object')return out;
    let count=0;
    for(const key of Object.keys(source)){
      if(count>=LIST_MAX_SONGS)break;
      if(!/^[a-f0-9]{32}$/.test(key))continue;
      try{
        const song=normalize(source[key]);
        if(!song||song.md5!==key)continue;
        out[key]=song;count++;
      }catch(e){/* canción inválida: se descarta en silencio */}
    }
    return out;
  }
  // Une Favoritos de la cuenta con los del invitado sin duplicar md5. La
  // versión de la cuenta gana; las nuevas entran por orden de llegada.
  function mergeFavoriteSongs(current,incoming,max=LIST_MAX_SONGS){
    const out=Object.create(null);
    const limit=Math.max(0,Math.floor(Number(max)||0));
    for(const source of [current,incoming]){
      if(!source||typeof source!=='object')continue;
      for(const key of Object.keys(source)){
        if(Object.keys(out).length>=limit)return out;
        if(out[key]||!/^[a-f0-9]{32}$/.test(key))continue;
        const song=source[key];
        if(song&&typeof song==='object')out[key]=song;
      }
    }
    return out;
  }
  // ---- Favoritos: fin helpers puros
  let localFavoriteState=null;
  let filling=false,fillAbort=null,dashboardTab='profile',fullComboCount=null,fullComboLoading=false,fullComboFailedAt=0,historyRequestSerial=0,historySort='recent',historyDifficulty='any',historyRows=null,historyRenderSerial=0,historyObserver=null;
  let historyLaunch=null,historyLaunchToken=0;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function positiveTerms(filters){return FIELDS.filter(f=>filters[f]?.value&&filters[f].mode!=='exclude');}
  function validateSearchableFilters(filters){
    const normalized=normalizeFilters(filters);
    if(!FIELDS.some(f=>normalized[f].value))throw acError('account.filterRequired');
    if(!positiveTerms(normalized).length)throw acError('account.inclusiveRequired');
    return normalized;
  }
  let accountScanSpec=null,accountListStatusSpec=null;
  function paintScanView(){
    const lbl=$id('accountScanLabel');if(lbl&&accountScanSpec)lbl.textContent=acText(accountScanSpec);
  }
  function scanView(active,spec='',pages=0){
    const box=$id('accountScanBox');if(box)box.hidden=!active;
    if(spec){accountScanSpec=spec;paintScanView();}
    const bar=$id('accountScanMeter');if(bar){bar.max=LIST_MAX_PAGES;bar.value=pages;}
    const create=$id('accountCreateList'),fill=$id('accountFillList');
    if(create)create.disabled=active;if(fill)fill.disabled=active;
  }
  function cancelScan(){fillAbort?.abort();fillStatus(acMsg('account.searchCancelled'));}

  function normalizeTerm(value){return displaySongText(String(value||'')).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();}
  function normalizeFilters(data){
    const out={};
    for(const field of FIELDS){const item=data?.[field]||{};
      const value=String(item.value||'').trim().slice(0,field==='year'?16:90);
      const mode=['contains','exact','exclude'].includes(item.mode)?item.mode:'contains';
      out[field]={value,mode};
    }
    return out;
  }
  function readFilters(){
    const data={};
    for(const field of FIELDS){
      const value=document.querySelector(`[data-filter="${field}"]`)?.value||'';
      const exact=document.querySelector(`[data-mode="exact"][data-field="${field}"]`)?.checked;
      const exclude=document.querySelector(`[data-mode="exclude"][data-field="${field}"]`)?.checked;
      data[field]={value,mode:exclude?'exclude':exact?'exact':'contains'};
    }
    return normalizeFilters(data);
  }
  function allowed(song,record={},difficulty=''){
    if(record.filters){
      for(const field of FIELDS){
        const filter=record.filters[field];const needle=normalizeTerm(filter?.value);
        if(!needle)continue;
        const haystack=normalizeTerm(song[field]);
        const match=(filter.mode==='exact')?haystack===needle:haystack.includes(needle);
        if(filter.mode==='exclude'?match:!match)return false;
      }
    }else{ // Legacy lists written before v1.2.1 remain usable.
      const genre=String(song.genre||'');
      if(record.genre==='rock'&&!/rock|blues/i.test(genre))return false;
      if(record.genre==='metal'&&!/metal|djent|core|grind/i.test(genre))return false;
      if(record.genre==='alternative'&&!/alternative|indie|punk|emo|grunge|post-hardcore/i.test(genre))return false;
      if(record.genre==='legacy'&&(!MultiGhLegacy||!MultiGhLegacy.find(song)))return false;
      if(Number(record.maxMinutes)>0&&song.song_length>Number(record.maxMinutes)*60000)return false;
    }
    return !difficulty||song.notesData?.noteCounts?.some(n=>n.instrument==='guitar'&&n.difficulty===difficulty.toLowerCase()&&n.count>0);
  }
  function describeFilters(record){
    if(record?.builtin==='favorites')return I18n.t('account.favoritesInfo');
    if(!record?.filters)return I18n.t('account.legacyList');
    return FIELDS.filter(f=>record.filters[f]?.value).map(f=>{
      const rule=record.filters[f];
      const modeKey=rule.mode==='exclude'?'account.filterExclude':rule.mode==='exact'?'account.filterExact':'account.filterIncludes';
      return `${I18n.t(FIELD_NAME_KEYS[f])} ${I18n.t(modeKey)}: ${rule.value}`;
    }).join(' · ')||I18n.t('account.noFilters');
  }
  function readLocalFavorites(){
    const empty={owner:'guest',songs:Object.create(null)};
    try{
      const raw=localStorage.getItem(FAVORITES_STORAGE);
      if(!raw)return empty;
      const data=JSON.parse(raw);
      if(!data||typeof data!=='object'||data.v!==1)return empty;
      const owner=typeof data.owner==='string'&&(data.owner==='guest'||/^[A-Za-z0-9_-]{6,128}$/.test(data.owner))?data.owner:'guest';
      return {owner,songs:sanitizeFavoriteSongs(data.songs)};
    }catch(e){return empty;}
  }
  function writeLocalFavorites(owner,songs){
    try{localStorage.setItem(FAVORITES_STORAGE,JSON.stringify({v:1,owner,songs}));}
    catch(e){throw acError('account.favoritesLocalSaveFailed');}
  }
  function localFavorites(){
    if(!localFavoriteState)localFavoriteState=readLocalFavorites();
    return localFavoriteState;
  }
  function favoritesRecord(){
    const record={id:FAVORITES_ID,title:I18n.t('account.favorites'),builtin:'favorites',songs:Object.create(null),createdAt:0,updatedAt:0};
    if(isRegistered()){
      const remote=lists[FAVORITES_ID];
      if(remote&&typeof remote==='object'){
        record.songs=sanitizeFavoriteSongs(remote.songs);
        record.createdAt=Number(remote.createdAt)||0;
        record.updatedAt=Number(remote.updatedAt)||0;
      }
    }else{
      // El espejo local ya viene saneado; se copia para no exponer el estado mutable.
      record.songs={...localFavorites().songs};
    }
    return record;
  }
  function userListOptions(){return Object.entries(lists).filter(([id,v])=>id!==FAVORITES_ID&&validListId(id)&&v&&typeof v==='object');}
  function listOptions(){return [[FAVORITES_ID,favoritesRecord()],...userListOptions()];}
  function listById(id){return id===FAVORITES_ID?favoritesRecord():(lists[id]||null);}
  function newListId(){const b=new Uint8Array(12);crypto.getRandomValues(b);return 'list_'+Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');}
  function mirrorFavorites(uid,songs){
    if(!uid)return;
    try{writeLocalFavorites(uid,songs||favoritesRecord().songs);}
    catch(e){/* el espejo es una caché: si la cuota falla, la cuenta sigue siendo la fuente */}
  }
  async function mergeGuestFavorites(uid){
    if(!isRegistered()||user?.uid!==uid)return;
    const local=readLocalFavorites();
    const remote=sanitizeFavoriteSongs(lists[FAVORITES_ID]?.songs);
    // Otra cuenta u otro inicio de sesión de la misma cuenta: nunca fusionar.
    // Solo se reemplaza el espejo con lo que tiene la cuenta actual.
    if(local.owner!==uid&&local.owner!=='guest'){
      localFavoriteState={owner:uid,songs:remote};
      mirrorFavorites(uid,remote);
      return;
    }
    if(local.owner===uid){
      localFavoriteState={owner:uid,songs:remote};
      mirrorFavorites(uid,remote);
      return;
    }
    // Invitado: fusionar una sola vez. La cuenta gana ante md5 repetidos.
    const merged=mergeFavoriteSongs(remote,local.songs,LIST_MAX_SONGS);
    const additions=Object.create(null);
    for(const [md5,song] of Object.entries(merged))if(!remote[md5])additions[md5]=song;
    if(Object.keys(additions).length){
      if(lists[FAVORITES_ID]){
        await dbRequest(`/songLists/${uid}/${FAVORITES_ID}`,{method:'PATCH',value:{songs:additions,updatedAt:{'.sv':'timestamp'}}});
        lists[FAVORITES_ID].songs={...(lists[FAVORITES_ID].songs||{}),...additions};
        lists[FAVORITES_ID].updatedAt=Date.now();
      }else{
        const record={title:I18n.t('account.favorites'),builtin:'favorites',createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'},songs:merged};
        await dbRequest(`/songLists/${uid}/${FAVORITES_ID}`,{method:'PUT',value:record});
        lists[FAVORITES_ID]={...record,createdAt:Date.now(),updatedAt:Date.now(),songs:merged};
      }
    }
    localFavoriteState={owner:uid,songs:merged};
    mirrorFavorites(uid,merged);
  }
  async function createList(title,filters){
    if(!isRegistered())throw acError('account.signInRequired');
    if(userListOptions().length>=12)throw acError('account.maxLists');
    const clean=String(title||'').trim().slice(0,40);
    if(clean.length<2)throw acError('account.listNameLength');
    const normalized=validateSearchableFilters(filters);
    // Search first, then save list+song set in one PUT. A cancelled/failed scan
    // never leaves an empty or partially generated list in the database.
    const songs=await scanChorus({filters:normalized,songs:{}},LIST_MAX_SONGS);
    if(!Object.keys(songs).length)throw acError('account.noMatchingSongs');
    if(!isRegistered())throw acError('account.sessionEnded');
    const id=newListId(),record={title:clean,filters:normalized,songs,createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'}};
    await dbRequest(`/songLists/${user.uid}/${id}`,{method:'PUT',value:record});
    lists[id]={...record,createdAt:Date.now(),updatedAt:Date.now()};
    fillStatus(acMsg('account.listCreated',{title:clean,count:Object.keys(songs).length}));
    render();notifyListsChanged();return id;
  }
  async function createEmptyList(title){
    if(!isRegistered())throw acError('account.signInToCreateLists');
    if(userListOptions().length>=12)throw acError('account.maxLists');
    const clean=String(title||'').trim().slice(0,40);
    if(clean.length<2)throw acError('account.listNameLength');
    const id=newListId();
    const record={title:clean,filters:normalizeFilters({}),songs:{},createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'}};
    await dbRequest(`/songLists/${user.uid}/${id}`,{method:'PUT',value:record});
    lists[id]={...record,createdAt:Date.now(),updatedAt:Date.now()};
    render();notifyListsChanged();return id;
  }
  async function deleteList(id){
    if(id===FAVORITES_ID)return;
    if(!validListId(id)||!lists[id])return;
    await dbRequest(`/songLists/${user.uid}/${id}`,{method:'DELETE'});delete lists[id];render();notifyListsChanged();
  }
  async function addFavorite(item){
    const song=normalizeSong(item);
    if(isRegistered()){
      const current=favoritesRecord();
      if(current.songs[song.md5])return;
      if(Object.keys(current.songs).length>=LIST_MAX_SONGS)throw acError('account.maxListSongs',{max:LIST_MAX_SONGS});
      const uid=user.uid;
      const record=lists[FAVORITES_ID];
      if(record){
        await dbRequest(`/songLists/${uid}/${FAVORITES_ID}`,{method:'PATCH',value:{songs:{[song.md5]:song},updatedAt:{'.sv':'timestamp'}}});
        record.songs={...(record.songs||{}),[song.md5]:song};record.updatedAt=Date.now();
      }else{
        const fresh={title:I18n.t('account.favorites'),builtin:'favorites',createdAt:{'.sv':'timestamp'},updatedAt:{'.sv':'timestamp'},songs:{[song.md5]:song}};
        await dbRequest(`/songLists/${uid}/${FAVORITES_ID}`,{method:'PUT',value:fresh});
        lists[FAVORITES_ID]={...fresh,createdAt:Date.now(),updatedAt:Date.now()};
      }
      mirrorFavorites(uid);
    }else{
      const state=localFavorites();
      const previousSongs=state.songs,previousOwner=state.owner;
      if(previousSongs[song.md5])return;
      if(Object.keys(previousSongs).length>=LIST_MAX_SONGS)throw acError('account.maxListSongs',{max:LIST_MAX_SONGS});
      state.songs={...previousSongs,[song.md5]:song};state.owner='guest';
      try{writeLocalFavorites(state.owner,state.songs);}
      catch(e){state.songs=previousSongs;state.owner=previousOwner;throw e;}
    }
    render();notifyListsChanged();
  }
  async function addSong(id,item){
    if(id===FAVORITES_ID)return addFavorite(item);
    if(!isRegistered())throw acError('account.signInToCreateLists');
    const current=lists[id];if(!current)throw acError('account.chooseValidList');
    const normalized=normalizeSong(item);if(!allowed(normalized,current))throw acError('account.songOutsideFilter');
    if(Object.keys(current.songs||{}).length>=LIST_MAX_SONGS)throw acError('account.maxListSongs',{max:LIST_MAX_SONGS});
    await dbRequest(`/songLists/${user.uid}/${id}/songs/${normalized.md5}`,{method:'PUT',value:normalized});
    current.songs={...(current.songs||{}),[normalized.md5]:normalized};render();notifyListsChanged();
  }
  async function removeSong(id,md5){
    const key=String(md5||'').toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(key))return;
    if(id===FAVORITES_ID){
      if(isRegistered()){
        if(!lists[FAVORITES_ID]?.songs?.[key])return;
        await dbRequest(`/songLists/${user.uid}/${FAVORITES_ID}/songs/${key}`,{method:'DELETE'});
        delete lists[FAVORITES_ID].songs[key];lists[FAVORITES_ID].updatedAt=Date.now();
        mirrorFavorites(user.uid);
      }else{
        const state=localFavorites();
        if(!state.songs[key])return;
        const previousSongs=state.songs,previousOwner=state.owner;
        const next={...previousSongs};delete next[key];
        state.songs=next;state.owner='guest';
        try{writeLocalFavorites(state.owner,next);}
        catch(e){state.songs=previousSongs;state.owner=previousOwner;throw e;}
      }
      render();notifyListsChanged();return;
    }
    if(!lists[id])return;
    await dbRequest(`/songLists/${user.uid}/${id}/songs/${key}`,{method:'DELETE'});delete lists[id].songs?.[key];render();notifyListsChanged();
  }
  function listsWithSong(md5){const key=String(md5||'').toLowerCase();return listOptions().filter(([,record])=>!!record?.songs?.[key]);}
  function canAddTo(id,item){
    if(id===FAVORITES_ID)return true;
    const record=lists[id];if(!record)return false;
    try{return allowed(normalizeSong(item),record);}catch(e){return false;}
  }
  const listChangeSubscribers=new Set();
  function subscribeListsChanged(fn){
    if(typeof fn!=='function')return()=>{};
    listChangeSubscribers.add(fn);
    return()=>listChangeSubscribers.delete(fn);
  }
  function notifyListsChanged(){for(const fn of listChangeSubscribers){try{fn();}catch(e){}}}
  function paintListStatus(){const el=$id('accountListProgress');if(el)el.textContent=acText(accountListStatusSpec);}
  function fillStatus(spec={}){accountListStatusSpec=spec;paintListStatus();}
  async function scanChorus(list,maxNew){
    if(filling)throw acError('account.scanInProgress');
    const terms=positiveTerms(list.filters||{});
    if(!terms.length)throw acError('account.inclusiveForChorus');
    const query=String(list.filters[terms[0]].value).trim();
    const toAdd={};let queried=0,pagesVisited=0,totalSeen=0;
    const controller=new AbortController();fillAbort=controller;filling=true;
    scanView(true,acMsg('account.scanPreparing'));
    try{
      // Search only the known POST endpoint, once at a time; never retry 429.
      // Pages beyond 6 are requested solely after this explicit user action.
      for(let page=1;page<=LIST_MAX_PAGES&&Object.keys(toAdd).length<maxNew;page++){
        if(controller.signal.aborted)throw acError('account.scanCancelled');
        const key=`${query.toLowerCase()}|${page}`;
        let payload=playlistCache.get(key);
        scanView(true,acMsg('account.scanPage',{page,max:LIST_MAX_PAGES,found:Object.keys(toAdd).length,total:maxNew}),pagesVisited);
        if(!payload){
          const response=await fetch('https://api.enchor.us/search',{
            method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',signal:controller.signal,
            body:JSON.stringify({search:query,page,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website'})
          });
          if(response.status===429)throw acError('account.chorusRateLimit');
          if(!response.ok)throw acError('account.chorusHttpError',{status:response.status});
          payload=await response.json();if(!Array.isArray(payload?.data))throw acError('account.chorusUnexpected');
          playlistCache.set(key,payload);
          queried++;
        }
        pagesVisited++;totalSeen+=payload.data.length;
        for(const item of payload.data){
          try{
            const song=normalizeSong(item);
            if(!allowed(song,list)||list.songs?.[song.md5]||toAdd[song.md5])continue;
            if(song.song_length<30000||song.song_length>720000)continue;
            toAdd[song.md5]=song;
            if(Object.keys(toAdd).length>=maxNew)break;
          }catch(_){/* invalid or incompatible item */}
        }
        scanView(true,acMsg('account.scanProgress',{pages:pagesVisited,found:Object.keys(toAdd).length,total:maxNew}),pagesVisited);
        // When results end, stop instead of generating empty page requests.
        if(payload.data.length===0)break;
        // Found is the reported total for this query when provided by Chorus.
        if(Number.isFinite(payload.found)&&payload.found>=0&&totalSeen>=payload.found)break;
        if(page<LIST_MAX_PAGES&&!playlistCache.has(`${query.toLowerCase()}|${page+1}`)){
          await pause(CHORUS_INTERVAL_MS);
        }
      }
      if(controller.signal.aborted)throw acError('account.scanCancelled');
      fillStatus(acMsg('account.scanComplete',{found:Object.keys(toAdd).length,pages:pagesVisited,requests:queried}));
      return toAdd;
    }catch(e){
      if(e?.name==='AbortError'||controller.signal.aborted)throw acError('account.scanCancelled');
      throw e;
    }finally{filling=false;fillAbort=null;scanView(false);}
  }
  async function fillList(id){
    if(!isRegistered()||!lists[id])throw acError('account.chooseOwnList');
    const list=lists[id];
    if(!list.filters)throw acError('account.legacyFill');
    validateSearchableFilters(list.filters);
    const available=LIST_MAX_SONGS-Object.keys(list.songs||{}).length;
    if(available<=0)throw acError('account.listFull',{max:LIST_MAX_SONGS});
    const additions=await scanChorus(list,available);
    if(!Object.keys(additions).length){fillStatus(acMsg('account.noNewSongs'));return 0;}
    await dbRequest(`/songLists/${user.uid}/${id}/songs`,{method:'PATCH',value:additions});
    list.songs={...(list.songs||{}),...additions};render();notifyListsChanged();
    fillStatus(acMsg('account.songsAdded',{added:Object.keys(additions).length,total:Object.keys(list.songs).length,max:LIST_MAX_SONGS}));
    return Object.keys(additions).length;
  }
  function normalizeHistoryText(value){
    return String(value??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
  }
  function historyGroupKey(row){
    return `${normalizeHistoryText(row.title)}|${normalizeHistoryText(row.artist)}|${String(row.diff||'').toLowerCase()}`;
  }
  function preferHistoryRow(candidate,current){
    if(!current)return candidate;
    if(Number(candidate.score||0)!==Number(current.score||0))return Number(candidate.score||0)>Number(current.score||0)?candidate:current;
    if(Number(candidate.accuracy||0)!==Number(current.accuracy||0))return Number(candidate.accuracy||0)>Number(current.accuracy||0)?candidate:current;
    const candidateChorus=/^c_[a-f0-9]{32}$/.test(candidate.songId);
    const currentChorus=/^c_[a-f0-9]{32}$/.test(current.songId);
    if(candidateChorus!==currentChorus)return candidateChorus?candidate:current;
    return Number(candidate.updatedAt||0)>=Number(current.updatedAt||0)?candidate:current;
  }
  // Full Combos (100%): distinct song+difficulty runs saved with perfect=true
  // (100 % accuracy, not failed). Uses the same grouping as the score list so a
  // song saved from Chorus and again from a local file counts once.
  function countFullCombos(data){
    const keys=new Set();
    for(const [songId,levels] of Object.entries(data||{}))for(const [diff,r] of Object.entries(levels||{})){
      if(!r||r.failed===true||r.perfect!==true)continue;
      keys.add(historyGroupKey({...r,songId,diff}));
    }
    return keys.size;
  }
  function showFullCombos(){
    const el=$id('accountSummaryScores');if(el)el.textContent=fullComboCount===null?'—':fullComboCount;
  }
  async function refreshFullCombos(){
    const uid=user?.uid;
    if(!isRegistered()||fullComboLoading||Date.now()-fullComboFailedAt<30000)return;
    fullComboLoading=true;
    try{
      const data=await dbRequest(`/users/${uid}/history`);
      if(user?.uid===uid){fullComboCount=countFullCombos(data);showFullCombos();}
    }catch(e){fullComboFailedAt=Date.now();}
    finally{fullComboLoading=false;}
  }
  async function recordScore(snap){if(!isRegistered()||!snap.songId||snap.failed===true)return;
    const info=state.song?.meta||{};
    const entry={score:snap.score,accuracy:snap.accuracy,perfect:snap.perfect,failed:false,
      title:String(state.song?.name||state.song?.title||info.name||I18n.t('account.songFallback')).slice(0,100),
      artist:String(state.song?.artist||info.artist||'').slice(0,90),updatedAt:{'.sv':'timestamp'}};
    const path=`/users/${user.uid}/history/${snap.songId}/${snap.difficulty}`;
    // Only record completed songs, and never replace a better result.
    const previous=await dbRequest(path);if(previous?.score>snap.score)return;
    await dbRequest(path,{method:'PUT',value:entry});
    // Only a perfect run can change the Full Combo count.
    if(entry.perfect===true){fullComboCount=null;void refreshFullCombos();}
  }
  // ---- Mis mejores partidas: orden, posición en la clasificación y Full Combos ----
  // 'recent' (default): last played first. 'score': highest score first, then %.
  // 'accuracy': highest % first, then score.
  function sortHistoryRows(rows,mode){
    const byRecent=(a,b)=>Number(b.updatedAt||0)-Number(a.updatedAt||0);
    if(mode==='score')return [...rows].sort((a,b)=>Number(b.score||0)-Number(a.score||0)||Number(b.accuracy||0)-Number(a.accuracy||0)||byRecent(a,b));
    if(mode==='accuracy')return [...rows].sort((a,b)=>Number(b.accuracy||0)-Number(a.accuracy||0)||Number(b.score||0)-Number(a.score||0)||byRecent(a,b));
    return [...rows].sort(byRecent);
  }
  // Difficulty filter: 'any' (default) shows every saved difficulty; otherwise
  // only that one. Combined with the sort order, not replacing it.
  const HISTORY_DIFFICULTIES=['Easy','Medium','Hard','Expert'];
  function filterHistoryRows(rows,difficulty){
    return difficulty==='any'||!HISTORY_DIFFICULTIES.includes(difficulty)?rows:rows.filter(r=>r.diff===difficulty);
  }
  // The board is the existing top-50 list (already sorted by score, then date).
  // Reading the user's own entry directly is not allowed by the rules, so the
  // position is only known while the score is inside that top 50.
  function rankFromBoard(board,uid,limit){
    const i=(board||[]).findIndex(r=>r&&r.id===uid);
    if(i>=0)return {kind:'rank',rank:i+1};
    return (board||[]).length>=limit?{kind:'beyond',limit}:{kind:'none'};
  }
  function rankText(res){
    if(res?.kind==='rank')return '#'+res.rank;
    if(res?.kind==='beyond')return '+'+res.limit;
    return '—';
  }
  function rankTitle(res,row){
    if(res?.kind==='rank')return I18n.t('account.rankTitle',{rank:res.rank});
    if(res?.kind==='beyond')return I18n.t('account.rankBeyond',{limit:res.limit});
    if(res?.kind==='local')return I18n.t('account.rankLocal');
    if(res?.kind==='error')return I18n.t('account.rankError');
    return I18n.t('account.rankNone');
  }
  const historyRankCache=new Map();   // "songId:Diff" -> result, cleared by Actualizar
  const rankQueue=[];let rankActive=0;const RANK_CONCURRENCY=3;
  function pumpRankQueue(){
    while(rankActive<RANK_CONCURRENCY&&rankQueue.length){
      const job=rankQueue.shift();
      if(job.serial!==historyRenderSerial)continue;
      rankActive++;
      (async()=>{
        let res;
        try{
          const board=await leaderboardRead(job.row.songId,job.row.diff);
          res=rankFromBoard(board,job.uid,LEADERBOARD_LIMIT);
        }catch(e){res={kind:'error'};}
        if(res.kind!=='error')historyRankCache.set(job.key,res);
        if(job.serial===historyRenderSerial)setRankCell(job.cell,res,job.row);
      })().finally(()=>{rankActive--;pumpRankQueue();});
    }
  }
  function setRankCell(cell,res,row){cell.textContent=rankText(res);cell.title=rankTitle(res,row);cell.dataset.state=res.kind;}
  function requestRank(row,cell,serial){
    if(cell.dataset.state)return;                       // already asked
    if(typeof localScoreId==='function'&&localScoreId(row.songId)){setRankCell(cell,{kind:'local'},row);return;}
    const key=row.songId+':'+row.diff;
    if(historyRankCache.has(key)){setRankCell(cell,historyRankCache.get(key),row);return;}
    cell.dataset.state='loading';cell.textContent='…';cell.title=I18n.t('account.rankLoading');
    rankQueue.push({row,cell,key,serial,uid:user?.uid});pumpRankQueue();
  }
  let historyTableArea=null;
  function historyLoadSpec(spec){ return spec||acMsg('account.historyLoadIdle'); }
  function paintHistoryLoadStatus(){
    const el=typeof $id==='function'?$id('accountHistoryLoadStatus'):null;
    const areaEl=typeof $id==='function'?$id('accountHistory'):null;
    if(!el || (areaEl && el===areaEl && el.id!=='accountHistoryLoadStatus')) return;
    const hl=(typeof historyLaunch!=='undefined')?historyLaunch:null;
    const active=!!(hl&&hl.active);
    // Keep aria-live status for screen readers; visual feedback is rendered inline in the clicked row's SONG cell.
    const msg = active ? (hl.lastPayload ? formatHistoryLoadText(hl.lastPayload) : I18n.t('account.historyLoadingConnect')) : '';
    if(active && hl) hl.statusSpec=literalSpec(msg);
    el.textContent = msg;
    el.hidden=false;
    el.dataset.active=active?'1':'0';
  }
  function setHistoryLoadStatus(spec,active=!!(historyLaunch&&historyLaunch.active)){
    if(historyLaunch){ historyLaunch.active=active; historyLaunch.statusSpec=spec||acMsg('account.historyLoadIdle'); }
    paintHistoryLoadStatus();
  }
  function formatHistoryLoadText(payload){
    const stage=payload?.stage;
    if(stage==='download'){
      const p=Number(payload?.percent);
      if(Number.isFinite(p)) return I18n.t('account.historyLoadingDownloadPct',{pct:Math.max(0,Math.min(100,Math.round(p)))});
      return I18n.t('account.historyLoadingDownload');
    }
    if(stage==='unpack') return I18n.t('account.historyLoadingUnpack');
    if(stage==='decode') return I18n.t('account.historyLoadingDecode');
    if(stage==='cache') return I18n.t('account.historyLoadingCache');
    return I18n.t('account.historyLoadingConnect');
  }
  function literalSpec(text){ return {__literal:String(text||'')}; }
  function clearHistoryLaunchUi(){
    const loading=historyLaunch;
    if(loading?.button){
      loading.button.disabled=false;
      loading.button.classList.remove('is-loading');
      loading.button.dataset.historyLoadingGuard='0';
      const label=loading.button.querySelector('.account-history-song-label');
      if(label) label.textContent=loading.label||label.textContent;
      else loading.button.textContent=loading.label||loading.button.textContent;
    }
    if(loading?.loadLine){ loading.loadLine.hidden=true; loading.loadLine.classList.remove('is-error'); }
    if(loading?.loadText) loading.loadText.textContent='';
    if(loading?.row) loading.row.classList.remove('is-loading');
    for(const btn of document.querySelectorAll('#accountHistory .account-history-song[data-history-loading-guard="1"]')){
      btn.disabled=false; btn.dataset.historyLoadingGuard='0';
    }
    historyLaunch=null;
    paintHistoryLoadStatus();
  }
  function invalidateHistoryLaunch(){
    historyLaunchToken++;
    // If a real chorus download is in-flight for this modal launch, abort it.
    // (abort is safe; loadChorusSong will reject and our guarded catch handles it)
    if(historyLaunch?.ownsChorus&&typeof abortChorusDownload==='function') try{abortChorusDownload();}catch{}
    clearHistoryLaunchUi();
  }
  function renderHistoryTable(){
    const area=$id('accountHistory');historyTableArea=area;
    historyRenderSerial++;const serial=historyRenderSerial;rankQueue.length=0;
    if(historyObserver){historyObserver.disconnect();historyObserver=null;}
    area.replaceChildren();
    const allRows=historyRows||[];
    if(!allRows.length){area.textContent=I18n.t('account.noHistory');if(typeof paintHistoryLoadStatus==='function')paintHistoryLoadStatus();return;}
    const rows=filterHistoryRows(allRows,historyDifficulty);
    if(!rows.length){area.textContent=I18n.t('account.noHistoryDifficulty',{difficulty:historyDifficulty});if(typeof paintHistoryLoadStatus==='function')paintHistoryLoadStatus();return;}
    const wrap=document.createElement('div');wrap.className='account-history-table-wrap';
    const table=document.createElement('table');table.className='leaderboard-table';
    const head=document.createElement('thead');
    const h=document.createElement('tr');
    const headers=[['account.colSong',''],['account.colDifficulty',''],['account.colScore',''],['account.colAccuracy',''],['account.colRank','account.rankColumnTooltip']];
    for(const [key,titleKey] of headers){
      const th=document.createElement('th');th.textContent=I18n.t(key);
      if(titleKey)th.title=I18n.t(titleKey);h.append(th);
    }
    head.append(h);table.append(head);
    const body=document.createElement('tbody');
    const lazy=typeof IntersectionObserver==='function';
    if(lazy)historyObserver=new IntersectionObserver(entries=>{
      for(const en of entries){
        if(!en.isIntersecting)continue;
        historyObserver?.unobserve(en.target);
        requestRank(en.target._row,en.target._rankCell,serial);
      }
    },{root:area,rootMargin:'120px'});
    for(const r of sortHistoryRows(rows,historySort).slice(0,100)){
      const tr=document.createElement('tr');
      const fullCombo=r.perfect===true&&r.failed!==true;
      if(fullCombo)tr.className='history-fc';
      const songCell=document.createElement('td');songCell.className='account-history-song-cell';
      const rowKey=(typeof historyGroupKey==='function'?historyGroupKey(r):(String(r.songId||'')+':'+String(r.diff||'')))+'|'+String(r.songId||'');
      tr._rowKey=rowKey;
      if(/^c_[a-f0-9]{32}$/.test(r.songId)){
        const play=document.createElement('button');play.type='button';play.className='account-history-song';play.dataset.historyChorus='1';
        const label=document.createElement('span');label.className='account-history-song-label';label.textContent=r.title||r.songId;
        play.append(label);
        play.title=I18n.t('account.chorusChartTooltip');
        const loadLine=document.createElement('div');loadLine.className='account-history-loadline';loadLine.hidden=true;
        const loadSpinner=document.createElement('span');loadSpinner.className='account-history-spinner';if(loadSpinner.setAttribute)loadSpinner.setAttribute('aria-hidden','true');else loadSpinner.ariaHidden='true';
        const loadText=document.createElement('span');loadText.className='account-history-loadtext';
        loadLine.append(loadSpinner,loadText);
        play.addEventListener('click',()=>{void loadHistorySong(r,play,tr,rowKey,loadLine,loadText);});
        songCell.append(play,loadLine);
      }else{
        const choose=document.createElement('button');choose.type='button';choose.className='account-history-song';
        const label=document.createElement('span');label.className='account-history-song-label';label.textContent=r.title||r.songId;
        choose.append(label);
        choose.title=I18n.t('account.localChartTooltip');
        choose.addEventListener('click',()=>{
          if(state.playing||Multiplayer.active){status(acMsg('account.finishBeforeLoad'),true);return;}
          close();screen('start');
          setLoadStatus(I18n.t('account.reselectFiles',{title:r.title||I18n.t('account.songFallback')}));
          $id('filePicker').click();
        });songCell.append(choose);
        const hint=document.createElement('small');hint.className='account-history-local';hint.textContent=I18n.t('account.localHint');songCell.append(hint);
      }
      tr.append(songCell);
      const accuracyLabel=fullCombo?I18n.t('account.fullCombo'):`${Number(r.accuracy||0).toFixed(1)}%`;
      for(const t of [r.diff,fmt(r.score),accuracyLabel]){
        const td=document.createElement('td');td.textContent=t;
        if(fullCombo&&t===accuracyLabel){td.className='history-fc-acc';td.title=I18n.t('account.fullComboTooltip');}
        tr.append(td);
      }
      const rankCell=document.createElement('td');rankCell.className='history-rank';rankCell.textContent='';tr.append(rankCell);
      tr._row=r;tr._rankCell=rankCell;
      body.append(tr);
      if(lazy)historyObserver.observe(tr);
    }
    table.append(body);wrap.append(table);area.append(wrap);
    // Re-apply loading UI if a launch is active (e.g. after sort/filter rerender).
    if(typeof historyLaunch!=='undefined'&&historyLaunch&&historyLaunch.active&&historyLaunch.rowKey){
      const activeRow=Array.from(body.children).find(tr=>tr._rowKey===historyLaunch.rowKey);
      const activeBtn=activeRow?.querySelector('.account-history-song[data-history-chorus="1"]');
      if(activeRow&&activeBtn){
        historyLaunch.row=activeRow; historyLaunch.button=activeBtn;
        activeRow.classList.add('is-loading');
        activeBtn.disabled=true; activeBtn.classList.add('is-loading'); activeBtn.dataset.historyLoadingGuard='1';
        if(!activeBtn.querySelector('.account-history-spinner')){
          const sp=document.createElement('span');sp.className='account-history-spinner';sp.setAttribute('aria-hidden','true');
          activeBtn.prepend(sp);
        }
        const statusText = historyLaunch.lastPayload ? formatHistoryLoadText(historyLaunch.lastPayload) : (historyLaunch.statusSpec && historyLaunch.statusSpec.__literal!=null ? historyLaunch.statusSpec.__literal : I18n.t('account.preparingSong'));
        const activeLine=activeRow?.querySelector('.account-history-loadline');
        const activeText=activeRow?.querySelector('.account-history-loadtext');
        historyLaunch.loadLine=activeLine||historyLaunch.loadLine||null;
        historyLaunch.loadText=activeText||historyLaunch.loadText||null;
        if(historyLaunch.loadLine) historyLaunch.loadLine.hidden=false;
        if(historyLaunch.loadText) historyLaunch.loadText.textContent=statusText;
            for(const other of body.querySelectorAll('.account-history-song')){
          if(other!==activeBtn){ other.disabled=true; other.dataset.historyLoadingGuard='1'; }
        }
      }
    }
    if(typeof paintHistoryLoadStatus==='function')paintHistoryLoadStatus();
    // Without IntersectionObserver, ask only for the first visible rows.
    if(!lazy)Array.from(body.children).slice(0,10).forEach(tr=>requestRank(tr._row,tr._rankCell,serial));
  }
  async function showHistory(force){
    const serial=++historyRequestSerial;
    const uid=user?.uid;
    const area=$id('accountHistory');
    area.replaceChildren();
    const data=await dbRequest(`/users/${uid}/history`);
    // Several refreshes may finish out of order. Only the latest may render.
    if(serial!==historyRequestSerial||uid!==user?.uid)return;
    area.replaceChildren();
    const bestBySong=new Map();
    for(const [songId,levels] of Object.entries(data||{}))for(const [diff,r] of Object.entries(levels||{})){
      if(!r||typeof r.score!=='number'||r.failed===true)continue;
      const row={...r,songId,diff};
      const key=historyGroupKey(row);
      bestBySong.set(key,preferHistoryRow(row,bestBySong.get(key)));
    }
    historyRows=Array.from(bestBySong.values());
    fullComboCount=countFullCombos(data);showFullCombos();
    if(force){
      // Manual refresh: forget cached positions so they are read again.
      historyRankCache.clear();
      for(const r of historyRows)leaderboardState.cache.delete(r.songId+':'+r.diff);
    }
    renderHistoryTable();
  }
  async function loadHistorySong(row,button,rowEl=null,rowKey='',loadLine=null,loadText=null){
    if(!/^c_[a-f0-9]{32}$/.test(row.songId))return;
    if(state.playing||Multiplayer.active){status(acMsg('account.finishBeforeLoad'),true);return;}
    if(historyLaunch&&historyLaunch.active){status(acMsg('account.downloadInProgress'),true);return;}
    if(chorusBusy()){status(acMsg('account.downloadInProgress'),true);return;}

    const token=++historyLaunchToken;
    const labelText=row.title||row.songId||I18n.t('account.songFallback');
    const modal=$id('accountModal');
    const isActive=()=>token===historyLaunchToken && !!historyLaunch && historyLaunch.active && modal && !modal.hidden;
    const item={md5:row.songId.slice(2),name:row.title||I18n.t('account.songFallback'),artist:row.artist||''};

    // Inline loading state in the SONG cell (title stays visible; spinner+status render underneath).
    historyLaunch={active:true,token,rowKey,button,row:rowEl,label:labelText,ownsChorus:true,statusSpec:acMsg('account.historyLoadingConnect'),lastPayload:{stage:'connect'},loadLine,loadText};
    rowEl?.classList.add('is-loading');
    button.disabled=true; button.classList.add('is-loading'); button.dataset.historyLoadingGuard='1';
    if(loadLine){ loadLine.hidden=false; loadLine.classList.remove('is-error'); }
    if(loadText) loadText.textContent=I18n.t('account.historyLoadingConnect');
    for(const other of document.querySelectorAll('#accountHistory .account-history-song')){
      if(other!==button){ other.disabled=true; other.dataset.historyLoadingGuard='1'; }
    }
    paintHistoryLoadStatus();

    const onProgress=(payload)=>{
      if(!isActive()) return;
      historyLaunch.lastPayload=payload||{stage:'connect'};
      const msg=formatHistoryLoadText(historyLaunch.lastPayload);
      historyLaunch.statusSpec=literalSpec(msg);
      if(loadText) loadText.textContent=msg;
      if(loadLine){ loadLine.hidden=false; loadLine.classList.remove('is-error'); }
      const el=$id('accountHistoryLoadStatus');
      if(el) el.textContent=msg; // aria-live only (visually hidden)
    };

    try{
      const loaded=await loadChorusSong(item,{
        fromHistory:true,
        suppressUiError:true,
        onProgress
      });
      if(!isActive()){
        // User dismissed/switched away mid-load: do not hijack navigation.
        return;
      }
      if(loaded&&state.song){
        const requested=DIFFICULTIES.find(d=>d.toLowerCase()===String(row.diff||'').toLowerCase());
        if(requested&&state.song.tracks[requested]?.length&&playableNotes(state.song.tracks[requested]).length){
          selectTrack(state.song,requested);updateDifficultyUI();
        }
        // Success: clear loading state, then close modal and go to the normal prepared-song destination.
        clearHistoryLaunchUi();
        close();
        screen('start');
        setLoadStatus(I18n.t('account.readyToPlay',{name:item.name}));
        return;
      }
      throw new Error(I18n.t('account.loadFailed',{detail:I18n.t('account.unknownError')}));
    }catch(e){
      // If invalidated (modal closed/tab switched) ignore late failure.
      if(token!==historyLaunchToken) return;
      // Keep modal open and restore controls; show error only once, inside the SONG cell.
      const errText=acText(acMsg('account.loadFailed',{detail:()=>acText(appError(e))}));
      // Restore other buttons/row loading state, but keep this row's inline error visible.
      for(const btn of document.querySelectorAll('#accountHistory .account-history-song[data-history-loading-guard="1"]')){
        btn.disabled=false; btn.dataset.historyLoadingGuard='0';
      }
      if(historyLaunch){
        historyLaunch.active=false;
        historyLaunch.ownsChorus=false;
      }
      if(rowEl) rowEl.classList.remove('is-loading');
      if(button){ button.disabled=false; button.classList.remove('is-loading'); button.dataset.historyLoadingGuard='0'; }
      if(loadLine){ loadLine.hidden=false; loadLine.classList.add('is-error'); }
      if(loadText) loadText.textContent=errText;
      const live=$id('accountHistoryLoadStatus');
      if(live) live.textContent=errText;
      historyLaunch=null;
      paintHistoryLoadStatus();
    }finally{
      // If still active but something odd happened, ensure no stuck UI.
      if(token===historyLaunchToken && historyLaunch && historyLaunch.active && !($id('accountModal')?.hidden)){
        // only clear if we didn't already navigate away via success
      }
    }
  }
  function selectDashboardTab(tab){
    const next=['profile','lists','history'].includes(tab)?tab:'profile';
    if(historyLaunch&&historyLaunch.active && next!==dashboardTab) invalidateHistoryLaunch();
    dashboardTab=next;
    for(const button of document.querySelectorAll('[data-account-tab]')){
      button.setAttribute('aria-selected',String(button.dataset.accountTab===dashboardTab));
    }
    for(const panel of document.querySelectorAll('[data-account-panel]')){
      panel.hidden=!isRegistered()||panel.dataset.accountPanel!==dashboardTab;
    }
  }
  const accountDynamicTexts=new Set();
  function trackAccountText(el,key,vars){
    if(!el)return;
    el._accountI18n={key,vars:vars||{}};accountDynamicTexts.add(el);
    paintTrackedText(el);
  }
  function paintTrackedText(el){
    const spec=el._accountI18n;if(!spec)return;
    const vars={};
    for(const [name,value] of Object.entries(spec.vars))vars[name]=typeof value==='function'?value():value;
    el.textContent=I18n.t(spec.key,vars);
  }
  function paintAccountOpen(){
    const btn=$id('accountOpen');if(!btn)return;
    btn.textContent=isRegistered()?`✅ ${name(profile?.nickname||user.displayName||I18n.t('account.genericAccount'))}`:I18n.t('header.accountOpen');
  }
  function render(){
    const signed=isRegistered();
    paintAccountOpen();
    const session=$id('accountSession'),guest=$id('accountGuest');
    if(session)session.hidden=!signed;
    if(guest)guest.hidden=signed||(configured()&&!authHydrated);
    selectDashboardTab(dashboardTab);
    if(signed){
      paintCloudPrefs();
      $id('accountEmail').textContent=user.email||I18n.t('account.genericAccount');
      $id('accountName').value=profile?.nickname||'';
      $id('accountDisplayName').textContent=name(profile?.nickname||user.displayName||I18n.t('account.myProfile'));
      const all=listOptions();
      $id('accountSummaryLists').textContent=all.length;
      $id('accountSummarySongs').textContent=all.reduce((n,[,r])=>n+Object.keys(r.songs||{}).length,0);
      showFullCombos();if(fullComboCount===null)void refreshFullCombos();
      trackAccountText($id('accountListCount'),'account.listCount',{count:userListOptions().length,max:12});
      const selector=$id('accountListSelect');if(selector){const previous=selector.value;selector.replaceChildren();
        for(const [id,rec] of listOptions()){const option=document.createElement('option');option.value=id;option.textContent=`${rec.title} (${Object.keys(rec.songs||{}).length})`;selector.append(option);}
        if(listById(previous))selector.value=previous;
      }
      const chosen=listById($id('accountListSelect').value);
      const locked=chosen?.builtin==='favorites';
      for(const id of ['accountFillList','accountDeleteList']){
        const button=$id(id);if(!button)continue;
        button.disabled=locked;button.title=locked?I18n.t('account.favoritesLocked'):'';
      }
      const target=$id('accountListSongs');if(target){target.replaceChildren();
        if(chosen){trackAccountText($id('accountListInfo'),'account.listInfo',{description:()=>describeFilters(chosen)});
          for(const [md5,song] of Object.entries(chosen.songs||{})){
            const line=document.createElement('div');line.className='account-song-row';
            const text=document.createElement('span');text.textContent=`${song.name} — ${song.artist}`;
            const b=document.createElement('button');b.className='small ghost';b.type='button';
            trackAccountText(b,'account.remove');
            b.addEventListener('click',()=>removeSong($id('accountListSelect').value,md5).catch(e=>statusError(e)));
            line.append(text,b);target.append(line);
          }
        }else trackAccountText($id('accountListInfo'),'account.createListInfo');
      }
    }
    if(typeof Multiplayer!=='undefined'&&typeof Multiplayer.updatePacks==='function')Multiplayer.updatePacks();
    if(typeof state!=='undefined'&&state.screen==='results'&&typeof leaderboardResultUI==='function')leaderboardResultUI();
  }
  function applyI18nAccounts(){
    paintAccountOpen();paintStatus();paintCloudPrefs();paintScanView();paintListStatus();showPasswordChecklist();paintHistoryLoadStatus();
    for(const el of accountDynamicTexts)paintTrackedText(el);
    for(const btn of document.querySelectorAll('.account-list-button'))paintPlaylistButton(btn);
    for(const input of document.querySelectorAll('[data-account-playlist-placeholder]'))input.placeholder=I18n.t('account.newListPlaceholder');
    for(const option of document.querySelectorAll('.account-playlist-option[data-cannot-add="1"]'))option.title=I18n.t('account.cannotAddFiltered');
    if(historyRows)renderHistoryTable();
  }
  I18n.onChange(applyI18nAccounts);
  function setAuthMode(mode){
    const register=mode==='register';
    $id('accountLoginForm').hidden=register;
    $id('accountRegisterForm').hidden=!register;
    $id('accountModeLogin').setAttribute('aria-selected',String(!register));
    $id('accountModeRegister').setAttribute('aria-selected',String(register));
    status('');
  }
  function open(){const modal=$id('accountModal');modal.hidden=false;render();if(isRegistered()&&dashboardTab==='history')showHistory().catch(e=>status(appError(e),true));}
  function close(){
    // Prevent late async loads from hijacking navigation after dismissal.
    if(historyLaunch&&historyLaunch.active) invalidateHistoryLaunch();
    $id('accountModal').hidden=true;
  }
  function wire(){
    $id('accountOpen').addEventListener('click',open);$id('accountClose').addEventListener('click',close);
    $id('accountModal').addEventListener('click',e=>{if(e.target===$id('accountModal'))close();});
    $id('accountModeLogin').addEventListener('click',()=>setAuthMode('login'));
    $id('accountModeRegister').addEventListener('click',()=>setAuthMode('register'));
    $id('accountRegisterPassword').addEventListener('input',showPasswordChecklist);
    $id('accountRegisterConfirm').addEventListener('input',showPasswordChecklist);
    showPasswordChecklist();
    $id('accountLoginForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{await login($id('accountLoginEmail').value.trim(),$id('accountLoginPassword').value);status(acMsg('account.signedIn'));});});
    $id('accountRegisterForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
      const password=$id('accountRegisterPassword').value;
      const email=$id('accountRegisterEmail').value.trim();
      const nickname=validateAccountName($id('accountRegisterName').value);
      validatePassword(password,email);
      if(password!==$id('accountRegisterConfirm').value)throw acError('account.pwMismatch');
      await register(email,password,nickname);
      $id('accountRegisterPassword').value='';$id('accountRegisterConfirm').value='';
      showPasswordChecklist();
      status(acMsg('account.accountCreated'));
    });});
    $id('accountGoogle').addEventListener('click',()=>run(async()=>{await google();status(acMsg('account.signedInGoogle'));}));
    $id('accountReset').addEventListener('click',()=>run(async()=>{await reset($id('accountLoginEmail').value);status(acMsg('account.resetSent'));}));
    $id('accountSignOut').addEventListener('click',()=>run(async()=>{await logout();status(acMsg('account.signedOut'));}));
    $id('accountSaveName').addEventListener('click',()=>run(async()=>{await setName($id('accountName').value);status(acMsg('account.nicknameUpdated'));}));
    $id('accountCreateList').addEventListener('click',()=>run(async()=>{
      const id=await createList($id('accountListName').value,readFilters());
      $id('accountListSelect').value=id;render();
      $id('accountListName').value='';
      status(acMsg('account.listCreatedFilled',{count:Object.keys(lists[id].songs||{}).length}));
    }));
    $id('accountCancelFill').addEventListener('click',cancelScan);
    for(const button of document.querySelectorAll('[data-account-tab]'))button.addEventListener('click',()=>{
      selectDashboardTab(button.dataset.accountTab);
      if(dashboardTab==='history')showHistory().catch(e=>status(appError(e),true));
    });
    $id('accountDeleteList').addEventListener('click',()=>run(async()=>{const id=$id('accountListSelect').value;if(!id||id===FAVORITES_ID||!confirm(I18n.t('account.deleteConfirm')))return;await deleteList(id);status(acMsg('account.listDeleted'));}));
    $id('accountListSelect').addEventListener('change',render);
    $id('accountFillList').addEventListener('click',()=>run(async()=>{const id=$id('accountListSelect').value;if(id===FAVORITES_ID)return;await fillList(id);status(acMsg('account.listUpdated'));}));
    // Exact and Exclude are mutually exclusive for each field.
    for(const field of FIELDS){
      const a=document.querySelector(`[data-mode="exact"][data-field="${field}"]`);
      const b=document.querySelector(`[data-mode="exclude"][data-field="${field}"]`);
      a.addEventListener('change',()=>{if(a.checked)b.checked=false;});
      b.addEventListener('change',()=>{if(b.checked)a.checked=false;});
    }
    $id('accountRefreshHistory').addEventListener('click',()=>{ if(historyLaunch&&historyLaunch.active) invalidateHistoryLaunch(); run(()=>showHistory(true)); });
    $id('accountHistoryDifficulty').addEventListener('change',e=>{
      if(historyLaunch&&historyLaunch.active) invalidateHistoryLaunch();
      historyDifficulty=HISTORY_DIFFICULTIES.includes(e.target.value)?e.target.value:'any';
      if(historyRows)renderHistoryTable();
    });
    $id('accountHistorySort').addEventListener('change',e=>{
      if(historyLaunch&&historyLaunch.active) invalidateHistoryLaunch();
      historySort=['accuracy','score'].includes(e.target.value)?e.target.value:'recent';
      if(historyRows)renderHistoryTable();
    });
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$id('accountModal').hidden)close();});
    setAuthMode('login');render();void initialize();
  }
  async function run(action){
    if(processing)return;
    processing=true;
    const focused=document.activeElement;
    const button=focused?.tagName==='BUTTON'&&focused.closest('#accountModal')?focused:null;
    if(button)UiFeedback.busy(button,true,I18n.t('common.saving'));
    status(acMsg('account.processing'));
    try{await action();render();}
    catch(e){
      statusError(e);
      const detail=/Permission denied|HTTP 401|HTTP 403/i.test(String(e?.message))
        ?acMsg('account.operationNotAllowed'):appError(e);
      UiFeedback.toast('error',I18n.t('account.operationFailed'),acText(detail));
    }
    finally{processing=false;if(button)UiFeedback.busy(button,false);}
  }
  let playlistSerial=0;
  const SVG_NS='http://www.w3.org/2000/svg';
  function playlistIcon(){
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.8');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('focusable','false');
    for(const d of ['M4 6h12','M4 12h9','M4 18h6','M18 13v6','M15 16h6']){
      const path=document.createElementNS(SVG_NS,'path');
      path.setAttribute('d',d);svg.append(path);
    }
    return svg;
  }
  function songHasChart(item){return !!item?.notesData?.noteCounts?.some(n=>n?.instrument==='guitar'&&Number(n?.count)>0);}
  function countListSongs(record){return Object.keys(record?.songs||{}).length;}
  function paintPlaylistButton(btn){
    const count=Number(btn.dataset.listCount||0);
    const noChart=btn.dataset.noChart==='1';
    const label=noChart?I18n.t('account.loadSongFirst'):count>0?I18n.t('account.playlistButtonCount',{count}):I18n.t('account.playlistButtonTitle');
    btn.title=label;btn.setAttribute('aria-label',label);
    btn.classList.toggle('is-active',count>0);
    const badge=btn.querySelector('.account-list-button-count');
    if(count>0){
      if(badge)badge.textContent=String(count);
      else{const b=document.createElement('span');b.className='account-list-button-count';b.setAttribute('aria-hidden','true');b.textContent=String(count);btn.append(b);}
    }else if(badge)badge.remove();
  }
  function addSongButton(item){
    const md5=String(item?.md5||'').toLowerCase();
    const hasChart=songHasChart(item);
    const container=document.createElement('span');container.className='account-add-to-list';
    const btn=document.createElement('button');
    btn.type='button';btn.className='small ghost account-list-button';
    btn.dataset.noChart=hasChart?'0':'1';
    btn.append(playlistIcon());
    const popoverId=`account-playlist-${++playlistSerial}`;
    btn.setAttribute('aria-expanded','false');
    btn.setAttribute('aria-controls',popoverId);
    const popover=document.createElement('div');
    popover.id=popoverId;popover.className='account-playlist-popover';
    popover.setAttribute('popover','auto');popover.setAttribute('role','dialog');
    const titleId=popoverId+'-title',hintId=popoverId+'-hint';
    popover.setAttribute('aria-labelledby',titleId);
    popover.setAttribute('aria-describedby',hintId);
    const nativePopover=typeof popover.showPopover==='function';
    if(!nativePopover)popover.hidden=true;
    // popovertarget gives the popover its implicit CSS anchor element, so
    // position-area can anchor it to this card without inline styles.
    if(nativePopover&&hasChart)btn.setAttribute('popovertarget',popoverId);

    const title=document.createElement('p');title.className='account-playlist-title';title.id=titleId;
    trackAccountText(title,'account.playlistDialogTitle');
    const hint=document.createElement('p');hint.className='account-playlist-hint tiny';hint.id=hintId;
    trackAccountText(hint,'account.playlistDialogHint');
    const rows=document.createElement('div');rows.className='account-playlist-rows';
    const create=document.createElement('div');create.className='account-playlist-create';
    popover.append(title,hint,rows,create);

    let opened=false,changed=false;
    function refreshTrigger(){
      const count=listsWithSong(md5).length;
      btn.dataset.listCount=String(count);
      paintPlaylistButton(btn);
    }
    function syncRowState(id,input,label){
      if(id===FAVORITES_ID){input.dataset.locked='';input.disabled=false;label.dataset.cannotAdd='';label.title='';return;}
      const locked=!input.checked&&!canAddTo(id,item);
      input.dataset.locked=locked?'1':'';
      input.disabled=locked;
      label.dataset.cannotAdd=locked?'1':'';
      label.title=locked?I18n.t('account.cannotAddFiltered'):'';
    }
    function buildRow(id,record){
      const isFavorites=id===FAVORITES_ID;
      const label=document.createElement('label');
      label.className='account-playlist-option'+(isFavorites?' is-favorites':'');
      const input=document.createElement('input');
      input.type='checkbox';input.className='account-playlist-check';input.value=id;
      input.checked=!!record?.songs?.[md5];
      const name=document.createElement('span');name.className='account-playlist-name';
      if(isFavorites){
        const star=document.createElement('span');star.className='account-playlist-star';
        star.setAttribute('aria-hidden','true');star.textContent='★';name.append(star);
        const text=document.createElement('span');name.append(text);
        trackAccountText(text,'account.favorites');
      }else{
        const text=document.createElement('span');text.textContent=record?.title||I18n.t('setlist.list.untitled');name.append(text);
      }
      const count=document.createElement('span');count.className='account-playlist-count';
      count.textContent=String(countListSongs(record));
      label.append(input,name,count);
      syncRowState(id,input,label);
      input.addEventListener('change',async()=>{
        const wanted=input.checked;
        input.disabled=true;
        try{
          if(wanted)await addSong(id,item);else await removeSong(id,md5);
          changed=true;
          const fresh=listById(id);
          count.textContent=String(countListSongs(fresh));
          syncRowState(id,input,label);
          refreshTrigger();
        }catch(e){
          input.checked=!wanted;
          UiFeedback.toast('error',I18n.t('account.songAddFailed'),acText(appError(e)));
        }finally{input.disabled=input.dataset.locked==='1';}
      });
      return label;
    }
    function renderRows(){
      rows.replaceChildren();
      for(const [id,record] of listOptions())rows.append(buildRow(id,record));
      refreshTrigger();
    }
    function renderCreate(){
      create.replaceChildren();
      const heading=document.createElement('p');heading.className='account-playlist-new-title';
      trackAccountText(heading,'account.newList');create.append(heading);
      if(!isRegistered()){
        const note=document.createElement('p');note.className='account-playlist-guest-note tiny';
        trackAccountText(note,'account.guestListsNote');
        const login=document.createElement('button');
        login.type='button';login.className='small ghost';
        trackAccountText(login,'account.guestLogin');
        login.addEventListener('click',()=>{hidePopover();open();});
        create.append(note,login);
        return;
      }
      const form=document.createElement('form');form.className='account-playlist-new';
      const row=document.createElement('div');row.className='account-playlist-new-row';
      const input=document.createElement('input');
      input.type='text';input.maxLength=40;input.autocomplete='off';
      input.placeholder=I18n.t('account.newListPlaceholder');
      input.setAttribute('aria-label',I18n.t('account.newListPlaceholder'));
      input.setAttribute('data-account-playlist-placeholder','1');
      const submit=document.createElement('button');submit.type='submit';submit.className='small';
      trackAccountText(submit,'account.createAndAdd');
      row.append(input,submit);form.append(row);create.append(form);
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        submit.disabled=true;input.disabled=true;
        try{
          const id=await createEmptyList(input.value.trim());
          await addSong(id,item);
          changed=true;
          input.value='';
          renderRows();refreshTrigger();
          const fresh=Array.from(rows.querySelectorAll('input[type="checkbox"]')).find(x=>x.value===id);
          if(fresh){fresh.checked=true;fresh.focus();}
        }catch(e){
          UiFeedback.toast('error',I18n.t('account.songAddFailed'),acText(appError(e)));
        }finally{submit.disabled=false;input.disabled=false;}
      });
    }
    function showPopover(){
      if(!hasChart){
        UiFeedback.toast('info',I18n.t('account.loadSongFirst'),I18n.t('account.loadSongFirstDetail'));
        return;
      }
      if(nativePopover){
        try{popover.showPopover();}catch(e){/* ya estaba abierto */}
        return;
      }
      opened=true;popover.dataset.open='true';popover.hidden=false;
      btn.setAttribute('aria-expanded','true');
      renderRows();renderCreate();
      document.addEventListener('click',onDocumentClick,true);
      document.addEventListener('keydown',onKeyDown);
      focusFirst();
    }
    function hidePopover(){
      if(nativePopover){
        try{popover.hidePopover();}catch(e){/* ya estaba cerrado */}
        return;
      }
      if(!opened)return;
      opened=false;popover.dataset.open='';popover.hidden=true;
      btn.setAttribute('aria-expanded','false');
      document.removeEventListener('click',onDocumentClick,true);
      document.removeEventListener('keydown',onKeyDown);
      if(btn.isConnected)btn.focus();
      if(changed){changed=false;notifyListsChanged();}
    }
    function focusFirst(){
      const first=rows.querySelector('input[type="checkbox"]:not(:disabled)');
      if(first&&typeof first.focus==='function')first.focus();
    }
    function onDocumentClick(event){if(opened&&!container.contains(event.target))hidePopover();}
    function onKeyDown(event){if(event.key==='Escape'&&opened){event.preventDefault();hidePopover();}}

    btn.addEventListener('click',()=>{
      if(!hasChart){
        UiFeedback.toast('info',I18n.t('account.loadSongFirst'),I18n.t('account.loadSongFirstDetail'));
        return;
      }
      if(nativePopover)return; // popovertarget handles open/close natively
      if(opened)hidePopover();else showPopover();
    });
    popover.addEventListener('toggle',event=>{
      const isOpenNow=event.newState==='open';
      opened=isOpenNow;
      popover.dataset.open=isOpenNow?'true':'';
      btn.setAttribute('aria-expanded',isOpenNow?'true':'false');
      if(isOpenNow){
        renderRows();renderCreate();focusFirst();
      }else{
        if(btn.isConnected)btn.focus();
        if(changed){changed=false;notifyListsChanged();}
      }
    });
    refreshTrigger();
    container.append(btn,popover);
    return container;
  }
  return Object.freeze({wire,ready,credentials,user:()=>user,registered:isRegistered,nickname:()=>name(profile?.nickname||''),getList:listById,lists:listOptions,allowed,addSong,addSongButton,render,setName,recordScore,preferencesChanged,applyDeferredPreferences,favoriteId:FAVORITES_ID,listsWithSong,canAddTo,createEmptyList,subscribeListsChanged,open});
})();
Accounts.wire();
