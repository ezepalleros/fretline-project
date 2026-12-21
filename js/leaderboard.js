'use strict';
// ========================= FIREBASE LEADERBOARDS =========================
// Realtime Database REST + Firebase Anonymous Authentication REST. No SDK,
// library, account, song data or access token is persisted. Nickname cookie
// is a preference ONLY; it is not an authentication mechanism.
const LEADERBOARD_LIMIT=50;
const LEADERBOARD_NICK_COOKIE='fretline_nickname_v1';
const leaderboardState={songId:null,difficulty:'Hard',cache:new Map(),pending:new Map(),auth:null,authPromise:null,
  nickname:'',submitBusy:false,viewSerial:0,searchOpen:new Set(),personalBest:new Map(),eligibilitySerial:0,recordLocked:false};
// I18n: los textos se guardan como descriptores {key, vars}; los valores que son
// función se resuelven al repintar (detalles con números o errores traducidos).
const lbMsg=(key,vars)=>({key,vars:vars||{}});
function lbResolveVars(vars){
  const out={};
  for(const [name,value] of Object.entries(vars||{}))out[name]=typeof value==='function'?value():value;
  return out;
}
function lbText(spec){
  if(typeof spec==='string')return spec;
  if(!spec)return '';
  return I18n.t(spec.key,lbResolveVars(spec.vars));
}
function lbError(key,vars,extra){
  return Object.assign(new Error(I18n.t(key,lbResolveVars(vars))),{i18nKey:key,i18nVars:vars||{},...extra});
}
const leaderboardI18n={table:null,rows:null,messages:new Map(),notice:null,ready:null,result:null,summaries:new Set()};

// Las canciones importadas localmente tienen clasificación EXCLUSIVA de este navegador.
// No se envían ni se leen en /scores. Los registros existentes de Chorus quedan intactos.
const LOCAL_SCORE_KEY='fretline_local_scores_v1';
let localScoreMemory=Object.create(null);
function localScoreId(songId){return typeof songId==='string'&&/^l_[a-f0-9]{64}$/.test(songId);}
function localScoreRows(songId,difficulty){
  const key=songId+':'+difficulty;
  try{
    const raw=localStorage.getItem(LOCAL_SCORE_KEY);
    if(raw){const parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){
      const entries=parsed[key];if(Array.isArray(entries))return entries.filter(r=>
        r&&typeof r.nickname==='string'&&r.nickname.length<=22&&Number.isSafeInteger(r.score)&&r.score>=0&&
        Number.isFinite(r.accuracy)&&r.accuracy>=0&&r.accuracy<=100
      ).sort((a,b)=>b.score-a.score).slice(0,LEADERBOARD_LIMIT);
    }}
  }catch(_){/* file:// o almacenamiento bloqueado: alternativa en memoria */}
  return Array.isArray(localScoreMemory[key])?localScoreMemory[key]:[];
}
function localScoreSave(snapshot,nickname){
  const key=snapshot.songId+':'+snapshot.difficulty;
  const rows=localScoreRows(snapshot.songId,snapshot.difficulty);
  const name=leaderboardNickname(nickname);
  const prev=rows.find(r=>r.nickname.toLowerCase()===name.toLowerCase());
  if(prev&&prev.score>snapshot.score)
    throw lbError('leaderboard.beatLocalRecord',{}, {code:'RECORD_LOWER',previousScore:prev.score});
  const next=rows.filter(r=>r.nickname.toLowerCase()!==name.toLowerCase());
  next.push({nickname:name,score:snapshot.score,accuracy:snapshot.accuracy,
    perfect:snapshot.perfect,failed:snapshot.failed,createdAt:Date.now()});
  next.sort((a,b)=>b.score-a.score);
  localScoreMemory[key]=next.slice(0,LEADERBOARD_LIMIT);
  let persisted=false;
  try{
    let collection=Object.create(null);
    const raw=localStorage.getItem(LOCAL_SCORE_KEY);
    if(raw){const data=JSON.parse(raw);if(data&&typeof data==='object'&&!Array.isArray(data)){
      for(const [k,v] of Object.entries(data))if(/^l_[a-f0-9]{64}:(Easy|Medium|Hard|Expert)$/.test(k)&&Array.isArray(v))collection[k]=v;
    }}
    collection[key]=localScoreMemory[key];
    // Cota estricta para el almacenamiento local, evitando crecimiento indefinido.
    const keys=Object.keys(collection);
    for(const k of keys.slice(0,Math.max(0,keys.length-80)))delete collection[k];
    localStorage.setItem(LOCAL_SCORE_KEY,JSON.stringify(collection));persisted=true;
  }catch(_){/* Fallback en memoria sin comprometer la partida */}
  return persisted;
}

function firebaseReady(){
  return typeof FRETLINE_FIREBASE==='object' &&
    /^https:\/\/[^/?#]+\.(?:firebaseio\.com|firebasedatabase\.app)\/?$/i.test(String(FRETLINE_FIREBASE.databaseURL||'')) &&
    typeof FRETLINE_FIREBASE.apiKey==='string' && FRETLINE_FIREBASE.apiKey.trim().length>=10;
}
function firebaseDatabaseURL(){return String(FRETLINE_FIREBASE.databaseURL).replace(/\/$/,'');}
function leaderboardPath(songId,difficulty){
  if(!/^(?:c_[a-f0-9]{32}|l_[a-f0-9]{64})$/.test(songId)||!DIFFICULTIES.includes(difficulty))
    throw lbError('leaderboard.invalidId');
  return `${firebaseDatabaseURL()}/scores/${songId}/${difficulty.toLowerCase()}`;
}
function leaderboardNickname(value){return String(value??'').trim().replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').slice(0,22);}
function leaderboardCookieValue(){
  return document.cookie.split('; ').find(p=>p.startsWith(LEADERBOARD_NICK_COOKIE+'='))?.slice(LEADERBOARD_NICK_COOKIE.length+1)||'';
}
function loadLeaderboardNickname(){
  try{leaderboardState.nickname=leaderboardNickname(decodeURIComponent(leaderboardCookieValue()));}catch(e){leaderboardState.nickname='';}
}
function saveLeaderboardNickname(value){
  leaderboardState.nickname=leaderboardNickname(value);
  try{
    document.cookie=`${LEADERBOARD_NICK_COOKIE}=${encodeURIComponent(leaderboardState.nickname)}; Max-Age=${180*86400}; SameSite=Lax; path=/${location.protocol==='https:'?'; Secure':''}`;
    return leaderboardCookieValue()===encodeURIComponent(leaderboardState.nickname);
  }catch(e){return false;}
}
loadLeaderboardNickname();
// Chorus charts use immutable package MD5s. Local files use SHA-256 of chart/MIDI
// bytes. This keeps separate arrangements of the same song distinct.
async function leaderboardIdentity(chartFile,searchItem){
  const md5=searchItem?.md5;
  if(typeof md5==='string'&&/^[a-f0-9]{32}$/i.test(md5))return 'c_'+md5.toLowerCase();
  if(!globalThis.crypto?.subtle) return null;
  const bytes=await chartFile.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return 'l_'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function leaderboardErrorMessage(error){
  if(error?.i18nKey)return lbMsg(error.i18nKey,error.i18nVars);
  const msg=String(error?.message||error);
  if(/429|RESOURCE_EXHAUSTED/i.test(msg))return lbMsg('leaderboard.errorRate');
  if(/permission.denied|permission_denied|401|403|PERMISSION_DENIED/i.test(msg))return lbMsg('leaderboard.errorPermission');
  return lbMsg('leaderboard.errorRaw',{detail:msg});
}
async function leaderboardFetchJSON(url,init={}){
  if(typeof waitForGameplayIdle==='function'&&state.playing)await waitForGameplayIdle();
  const response=await fetch(url,{...init,cache:'no-store'});
  if(typeof waitForGameplayIdle==='function'&&state.playing)await waitForGameplayIdle();
  const value=await response.json().catch(()=>null);
  if(!response.ok){
    const reason=typeof value?.error==='string'?value.error:value?.error?.message;
    const reasonFn=reason?()=>reason:()=>I18n.t('leaderboard.networkGeneric');
    throw lbError('leaderboard.httpError',{reason:reasonFn,status:response.status});
  }
  return value;
}
async function leaderboardRead(songId,difficulty,force=false){
  if(localScoreId(songId))return localScoreRows(songId,difficulty);
  if(!firebaseReady())throw lbError('leaderboard.notConnected');
  const key=songId+':'+difficulty;
  // Reuse an in-flight request even for a forced refresh; avoid duplicate
  // network calls when Results shows the table and checks the user's best.
  if(leaderboardState.pending.has(key))return leaderboardState.pending.get(key);
  if(!force&&leaderboardState.cache.has(key))return leaderboardState.cache.get(key);
  const url=new URL(leaderboardPath(songId,difficulty)+'.json');
  url.searchParams.set('orderBy','"score"');url.searchParams.set('limitToLast',String(LEADERBOARD_LIMIT));
  const req=leaderboardFetchJSON(url.toString()).then(result=>{
    const entries=result&&typeof result==='object'?Object.entries(result):[];
    const rows=entries.map(([id,r])=>({id,nickname:leaderboardNickname(r?.nickname),
      score:r?.score,accuracy:r?.accuracy,perfect:r?.perfect,failed:r?.failed===true,registered:r?.registered===true,createdAt:r?.createdAt}))
      .filter(r=>r.nickname&&Number.isSafeInteger(r.score)&&r.score>=0&&Number.isFinite(r.accuracy)&&r.accuracy>=0&&r.accuracy<=100)
      .sort((a,b)=>b.score-a.score||(a.createdAt||0)-(b.createdAt||0)).slice(0,LEADERBOARD_LIMIT);
    leaderboardState.cache.set(key,rows);return rows;
  }).finally(()=>leaderboardState.pending.delete(key));
  leaderboardState.pending.set(key,req);
  return req;
}

async function leaderboardOwnEntry(snapshot,auth){
  if(!snapshot?.songId||!DIFFICULTIES.includes(snapshot.difficulty))return null;
  const session=auth||await leaderboardAuth();
  // Use the EXISTING authorized top-50 query. Reading /scores/.../$uid
  // directly would be rejected by deployed RTDB rules.
  const rows=await leaderboardRead(snapshot.songId,snapshot.difficulty,true);
  return rows.find(row=>row.id===session.uid)||null;
}
// This token exists only in memory, and automatically expires. We do not
// silently turn every visitor into an authenticated user merely to READ scores.
async function leaderboardAuth(forceRefresh=false){
  // Prefer a real registered account across rankings and online rooms.
  // Guests keep the original anonymous REST flow, without persistence.
  if(typeof Accounts!=='undefined'){
    const account=await Accounts.credentials(forceRefresh);
    if(account){
      if(typeof account.idToken!=='string'||!account.idToken.trim())throw lbError('leaderboard.invalidIdentity');
      return account;
    }
  }
  if(!forceRefresh&&leaderboardState.auth&&Date.now()<leaderboardState.auth.expiresAt-30000)return leaderboardState.auth;
  if(leaderboardState.authPromise)return leaderboardState.authPromise;
  const apiKey=FRETLINE_FIREBASE.apiKey.trim();
  const existing=leaderboardState.auth;
  leaderboardState.authPromise=(async()=>{
    let identity,expiresIn;
    if(existing?.refreshToken){
      const params=new URLSearchParams({grant_type:'refresh_token',refresh_token:existing.refreshToken});
      const data=await leaderboardFetchJSON('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(apiKey),
        {method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params});
      identity={uid:data?.user_id,idToken:data?.id_token,refreshToken:data?.refresh_token};
      expiresIn=Number(data?.expires_in);
    }else{
      const data=await leaderboardFetchJSON('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+encodeURIComponent(apiKey),
        {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
      identity={uid:data?.localId,idToken:data?.idToken,refreshToken:data?.refreshToken};
      expiresIn=Number(data?.expiresIn);
    }
    if(!/^[A-Za-z0-9_-]{10,128}$/.test(identity.uid)||typeof identity.idToken!=='string'||!identity.idToken.trim()||
      typeof identity.refreshToken!=='string'||!identity.refreshToken||!Number.isFinite(expiresIn)||expiresIn<=0||
      (existing?.refreshToken&&identity.uid!==existing.uid))throw lbError('leaderboard.invalidIdentity');
    leaderboardState.auth={...identity,expiresAt:Date.now()+expiresIn*1000};
    return leaderboardState.auth;
  })().finally(()=>{leaderboardState.authPromise=null;});
  return leaderboardState.authPromise;
}
function leaderboardNoFailBlocked(snapshot){
  return !Multiplayer.active && !!(snapshot?.noFailUsed||state.settings.noFail||state.game?.noFailUsed);
}
async function leaderboardPublish(snapshot,nickname){
  // Re-check at the actual network boundary, not only while drawing the UI.
  if(Multiplayer.battleActive)throw lbError('leaderboard.battleExcluded');
  if(leaderboardNoFailBlocked(snapshot))
    throw lbError('leaderboard.noFailBlocked');
  if(!snapshot?.songId||!DIFFICULTIES.includes(snapshot.difficulty))throw lbError('leaderboard.noValidRun');
  if(localScoreId(snapshot.songId)){
    const name=leaderboardNickname(nickname);
    if(name.length<2)throw lbError('leaderboard.nicknameLength');
    const persisted=localScoreSave(snapshot,name);saveLeaderboardNickname(name);
    return {saved:persisted,local:true};
  }
  if(!firebaseReady())throw lbError('leaderboard.firebaseMissing');
  const name=typeof Accounts!=='undefined'&&Accounts.registered()?(Accounts.nickname()||leaderboardNickname(nickname)):leaderboardNickname(nickname);
  if(name.length<2)throw lbError('leaderboard.nicknameLength');
  if(!snapshot?.songId||!DIFFICULTIES.includes(snapshot.difficulty))throw lbError('leaderboard.noValidRun');
  const bestKey=snapshot.songId+':'+snapshot.difficulty;
  const previousBest=leaderboardState.personalBest.get(bestKey);
  if(previousBest!==undefined&&snapshot.score<previousBest)
    throw lbError('leaderboard.beatCurrentRecord',{}, {code:'RECORD_LOWER',previousScore:previousBest});
  const auth=await leaderboardAuth();
  const existing=await leaderboardOwnEntry(snapshot,auth);
  const existingScore=Number.isSafeInteger(existing?.score)?existing.score:null;
  if(existingScore!==null&&snapshot.score<existingScore)
    throw lbError('leaderboard.beatCurrentRecord',{}, {code:'RECORD_LOWER',previousScore:existingScore});
  const path=leaderboardPath(snapshot.songId,snapshot.difficulty)+'/'+auth.uid+'.json';
  const data={nickname:name,score:snapshot.score,accuracy:snapshot.accuracy,perfect:snapshot.perfect,
    failed:snapshot.failed===true,...(auth.registered?{registered:true}:{}),createdAt:{'.sv':'timestamp'}};
  // At most one personal best per player/chart/difficulty; security rules also
  // reject replacing an existing score with a lower one.
  const url=new URL(path);url.searchParams.set('auth',auth.idToken);
  await leaderboardFetchJSON(url.toString(),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const saved=saveLeaderboardNickname(name);
  leaderboardState.personalBest.set(bestKey,Math.max(snapshot.score,existingScore??0,previousBest??0));
  leaderboardState.cache.delete(bestKey);
  // A signed-in user's private history is separate from the public best-score
  // table; failing to update history must not undo a successfully saved score.
  if(auth.registered && typeof Accounts!=='undefined'){
    try{await Accounts.recordScore(snapshot);}catch(e){console.warn('Personal history not updated:',e.message);}
  }
  return {saved};
}
function leaderboardSnapshot(){
  if(BattleSandbox.active||Multiplayer.battleActive)return null; // Ninguna batalla publica puntajes.
  const g=state.game,s=state.song;
  if(!g||!s)return null;
  const total=s.notes.length;
  const accuracy=runAccuracy(g,total);
  return {songId:leaderboardState.songId,difficulty:s.difficulty,score:Math.max(0,Math.round(g.score)),
    accuracy,perfect:!g.failed&&flawlessRun(g,total),failed:g.failed===true,
    noFailUsed:g.noFailUsed===true||state.settings.noFail===true};
}
function leaderboardRows(target,rows){
  // Store only the data; the whole table is rebuilt on every language change.
  leaderboardI18n.table=target;leaderboardI18n.rows=rows;leaderboardI18n.messages.delete(target);
  target.replaceChildren();
  if(!rows.length){leaderboardMessage(target,lbMsg('leaderboard.empty'));return;}
  const table=document.createElement('table');table.className='leaderboard-table';
  const head=document.createElement('thead');const headRow=document.createElement('tr');
  for(const [text,scope] of [[I18n.t('leaderboard.colRank'),'col'],[I18n.t('leaderboard.colPlayer'),'col'],
    [I18n.t('leaderboard.colScore'),'col'],[I18n.t('leaderboard.colAccuracy'),'col']]){
    const th=document.createElement('th');th.scope=scope;th.textContent=text;headRow.append(th);
  }
  head.append(headRow);
  const body=document.createElement('tbody');
  rows.forEach((row,i)=>{
    const tr=document.createElement('tr');
    const rank=document.createElement('td');rank.textContent=String(i+1);
    const name=document.createElement('td');name.textContent=row.nickname;
    // Failed runs are red, even if an old record incorrectly claimed a perfect run.
    if(row.failed)name.className='leaderboard-failed';
    else if(row.perfect)name.className='leaderboard-perfect';
    if(row.registered){const badge=document.createElement('span');badge.className='registered-medal';badge.title=I18n.t('leaderboard.registeredAccount');badge.textContent=' ✅';name.append(badge);}
    const score=document.createElement('td');score.textContent=fmt(row.score);score.className='leaderboard-score';
    const acc=document.createElement('td');acc.textContent=(Math.round(row.accuracy*100)/100).toLocaleString('es-AR')+'%';
    tr.append(rank,name,score,acc);body.append(tr);
  });
  table.append(head,body);target.append(table);
}
function paintLeaderboardMessage(target,spec){target.replaceChildren();const p=document.createElement('p');p.className='leaderboard-empty';p.textContent=lbText(spec);target.append(p);}
function leaderboardMessage(target,spec){
  leaderboardI18n.messages.set(target,spec);
  leaderboardI18n.table=null;leaderboardI18n.rows=null;
  paintLeaderboardMessage(target,spec);
}
async function leaderboardDisplay(songId,difficulty,target,{force=false}={}){
  const serial=++leaderboardState.viewSerial;
  if(!songId){leaderboardMessage(target,lbMsg('leaderboard.noSongId'));return;}
  if(!localScoreId(songId)&&!firebaseReady()){leaderboardMessage(target,lbMsg('leaderboard.requiresFirebase'));return;}
  leaderboardMessage(target,lbMsg('leaderboard.loading'));
  try{
    const rows=await leaderboardRead(songId,difficulty,force);
    if(!target.isConnected||serial!==leaderboardState.viewSerial&&target.id==='readyLeaderboardRows')return;
    leaderboardRows(target,rows);
  }catch(e){if(target.isConnected)leaderboardMessage(target,leaderboardErrorMessage(e));}
}
function paintReadyLeaderboardI18n(){
  const card=$('readyLeaderboard');if(!card||!leaderboardI18n.ready)return;
  const local=leaderboardI18n.ready.local;
  const description=card.querySelector('.leaderboard-head p');
  if(description)description.textContent=I18n.t(local?'leaderboard.localDesc':'leaderboard.desc');
  const heading=card.querySelector('.leaderboard-head h2');
  if(heading)heading.textContent=I18n.t(local?'leaderboard.localTitle':'leaderboard.bestScores');
}
function renderReadyLeaderboard(){
  const card=$('readyLeaderboard');if(!card)return;
  const toggle=$('readyLeaderboardToggle');
  const available=!!state.song&&/^c_[a-f0-9]{32}$/.test(leaderboardState.songId);
  toggle.hidden=!available;
  card.hidden=!available;
  if(!available){
    toggle.setAttribute('aria-expanded','false');
    return;
  }
  leaderboardI18n.ready={local:false};
  paintReadyLeaderboardI18n();
  leaderboardState.difficulty=state.song.difficulty;
  const tabs=$('readyLeaderboardDifficulties');tabs.replaceChildren();
  for(const d of DIFFICULTIES){
    const b=document.createElement('button');b.type='button';b.className='small leaderboard-tab';b.textContent=d;
    b.disabled=!state.song.tracks[d]?.length;
    b.setAttribute('aria-pressed',String(d===leaderboardState.difficulty));
    b.addEventListener('click',()=>{
      leaderboardState.difficulty=d;
      for(const btn of tabs.children)btn.setAttribute('aria-pressed',String(btn===b));
      leaderboardDisplay(leaderboardState.songId,d,$('readyLeaderboardRows'));
    });
    tabs.append(b);
  }
  leaderboardDisplay(leaderboardState.songId,leaderboardState.difficulty,$('readyLeaderboardRows'));
}
function updateLeaderboardSelection(){
  if(!state.song||!$('readyLeaderboard')||$('readyLeaderboard').hidden)return;
  leaderboardState.difficulty=state.song.difficulty;
  for(const button of $('readyLeaderboardDifficulties').children)
    button.setAttribute('aria-pressed',String(button.textContent===state.song.difficulty));
  leaderboardDisplay(leaderboardState.songId,leaderboardState.difficulty,$('readyLeaderboardRows'));
}
function paintRecordNotice(){
  const spec=leaderboardI18n.notice;if(!spec)return;
  const detail=spec.detailKey?lbText(lbMsg(spec.detailKey,spec.detailVars)):'';
  UiFeedback.inline($('leaderboardSubmitMessage'),spec.kind,lbText(spec),detail);
}
function showRecordNotice(kind,key,vars,detailKey,detailVars){
  leaderboardI18n.notice={kind,key,vars,detailKey,detailVars};
  paintRecordNotice();
}
async function refreshRecordEligibility(snap){
  const serial=++leaderboardState.eligibilitySerial;
  const button=$('leaderboardSubmit');
  leaderboardState.recordLocked=false;
  if(!snap||leaderboardNoFailBlocked(snap)||!snap.songId||(!localScoreId(snap.songId)&&!firebaseReady()))return;
  const {registered,name}=leaderboardIdentityMode();
  if(localScoreId(snap.songId)){
    const nick=registered?leaderboardNickname(name):leaderboardNickname($('leaderboardNickname').value);
    const previous=localScoreRows(snap.songId,snap.difficulty).find(r=>r.nickname.toLowerCase()===nick.toLowerCase());
    if(previous&&previous.score>snap.score){
      leaderboardState.recordLocked=true;button.disabled=true;
      showRecordNotice('locked','leaderboard.beatLocalRecord',{},
        'leaderboard.localRecordDetail',{previous:()=>fmt(previous.score),current:()=>fmt(snap.score)});
    }else{
      button.disabled=false;
      if(registered)showRecordNotice('info','leaderboard.localAccountRecord',{},'leaderboard.localAccountRecordDetail');
      else showRecordNotice('info','leaderboard.localBrowserRecord',{},'leaderboard.localBrowserRecordDetail');
    }
    return;
  }
  button.disabled=true;
  showRecordNotice('working','leaderboard.checkingRecord',{},'leaderboard.checkingRecordDetail');
  try{
    const existing=await leaderboardOwnEntry(snap);
    if(serial!==leaderboardState.eligibilitySerial||state.screen!=='results'||leaderboardState.submitBusy)return;
    if(Number.isFinite(existing?.score)&&existing.score>snap.score){
      leaderboardState.recordLocked=true;
      showRecordNotice('locked','leaderboard.beatCurrentRecord',{},
        'leaderboard.currentRecordDetail',{previous:()=>fmt(existing.score),current:()=>fmt(snap.score),missing:()=>fmt(existing.score-snap.score)});
      button.disabled=true;
    }else{
      leaderboardI18n.result.updating=Number.isFinite(existing?.score);
      paintResultLeaderboardI18n();
      button.disabled=false;
      if(snap.failed)showRecordNotice('info','leaderboard.canPublishFailed',{},'leaderboard.canPublishFailedDetail');
      else if(existing&&Number.isFinite(existing.score))
        showRecordNotice('success','leaderboard.matchedRecord',{},'leaderboard.matchedRecordDetail',
          {previous:()=>fmt(existing.score),current:()=>fmt(snap.score)});
      else if(registered)showRecordNotice('info','leaderboard.readyToPublish');
      else showRecordNotice('info','leaderboard.readyToPublish',{},'leaderboard.readyToPublishGuest');
    }
  }catch(e){
    if(serial!==leaderboardState.eligibilitySerial||state.screen!=='results'||leaderboardState.submitBusy)return;
    button.disabled=false;
    showRecordNotice('warning','leaderboard.recordCheckFailed',{},'leaderboard.recordCheckFailedDetail');
  }
}
function leaderboardIdentityMode(){
  const registered=typeof Accounts!=='undefined'&&Accounts.registered();
  return {registered,name:registered?(Accounts.nickname()||I18n.t('account.genericAccount')):leaderboardNickname(leaderboardState.nickname)};
}
function syncLeaderboardIdentityUI(){
  const {registered,name}=leaderboardIdentityMode();
  const label=$('leaderboardNicknameLabel'),input=$('leaderboardNickname');
  if(label)label.hidden=registered;
  if(input){input.disabled=registered;if(!registered)input.value=leaderboardNickname(leaderboardState.nickname);}
  return {registered,name};
}
function paintResultLeaderboardI18n(){
  const c=leaderboardI18n.result;if(!c)return;
  const button=$('leaderboardSubmit');
  if(leaderboardState.submitBusy)
    UiFeedback.busy(button,true,I18n.t(c.updating?'leaderboard.updatingButton':'leaderboard.publishingButton'));
  else if(button)button.textContent=I18n.t(c.local?'leaderboard.saveLocalRecord':c.updating?'results.updateScore':'results.publish');
  const heading=$('leaderboardHeading')||document.querySelector('.results-leaderboard h2');
  const intro=$('leaderboardIntro')||document.querySelector('.results-leaderboard > p');
  if(heading)heading.textContent=I18n.t(c.local?'leaderboard.localHeading':c.updating?'results.updateScoreHeading':'results.publishHeading');
  if(intro){
    if(c.local)intro.textContent=c.registered
      ?I18n.t('leaderboard.localIntroAccount',{name:c.name}):I18n.t('leaderboard.localIntro');
    else intro.textContent=c.registered?I18n.t('leaderboard.registeredIntro'):I18n.t('results.publishIntro');
  }
}
function leaderboardResultUI(){
  if(BattleSandbox.active||Multiplayer.battleActive){
    $('leaderboardSubmit').disabled=true;
    showRecordNotice('locked','leaderboard.battleNotice','','leaderboard.battleNoticeDetail');
    $('resultLeaderboardRows').replaceChildren();leaderboardI18n.result=null;
    leaderboardState.eligibilitySerial++;return;
  }
  if(leaderboardState.submitBusy)return;
  const snap=leaderboardSnapshot();
  const {registered,name}=syncLeaderboardIdentityUI();
  const local=localScoreId(snap?.songId);
  leaderboardI18n.result={local,registered,name,updating:false};
  paintResultLeaderboardI18n();
  const button=$('leaderboardSubmit');
  button.disabled=!snap?.songId||(!local&&!firebaseReady())||leaderboardNoFailBlocked(snap);
  if(leaderboardNoFailBlocked(snap))showRecordNotice('locked','leaderboard.noFailExcluded','','leaderboard.noFailExcludedDetail');
  else if(!local&&!firebaseReady())showRecordNotice('warning','leaderboard.unavailable','','leaderboard.unavailableDetail');
  else if(!snap?.songId)showRecordNotice('warning','leaderboard.unknownSong','','leaderboard.unknownSongDetail');
  else void refreshRecordEligibility(snap);
  const top=$('resultLeaderboardRows');
  leaderboardDisplay(snap?.songId,snap?.difficulty,top,{force:true});
}
async function publishFinishedScore(){
  if(BattleSandbox.active||Multiplayer.battleActive)return;
  if(leaderboardState.submitBusy)return;
  const snap=leaderboardSnapshot();
  const button=$('leaderboardSubmit');
  if(!snap||leaderboardNoFailBlocked(snap)){
    button.disabled=true;
    showRecordNotice('locked','leaderboard.noFailCannotPublish','','leaderboard.noFailCannotPublishDetail');
    return;
  }
  if(leaderboardState.recordLocked){
    showRecordNotice('locked','leaderboard.beatCurrentRecord','','leaderboard.protectedRecord');
    return;
  }
  leaderboardState.eligibilitySerial++;
  leaderboardState.submitBusy=true;
  const resultUI=leaderboardI18n.result;
  paintResultLeaderboardI18n();
  showRecordNotice('working',resultUI?.updating?'leaderboard.updating':'leaderboard.publishing','','leaderboard.publishingDetail');
  try{
    const {registered,name}=leaderboardIdentityMode();
    const publishName=registered?name:leaderboardNickname($('leaderboardNickname').value);
    const result=await leaderboardPublish(snap,publishName);
    if(result.local){
      if(result.saved)showRecordNotice('success','leaderboard.localSaved','',
        registered?'leaderboard.localSavedAccount':'leaderboard.localSavedBrowser');
      else showRecordNotice('success','leaderboard.localSaved','','leaderboard.localSavedSession');
    }else{
      if(resultUI)resultUI.updating=true;
      const detailKey=registered?'leaderboard.publishedAs':result.saved?'leaderboard.publishedNickname':'leaderboard.publishedVisible';
      showRecordNotice('success','leaderboard.published','',detailKey,registered?{name:()=>name}:undefined);
    }
    UiFeedback.toast('success',I18n.t(result.local?'leaderboard.localSaved':'leaderboard.published'),
      I18n.t('leaderboard.scorePoints',{score:fmt(snap.score),difficulty:snap.difficulty}));
    leaderboardDisplay(snap.songId,snap.difficulty,$('resultLeaderboardRows'),{force:true});
  }catch(e){
    if(e?.code==='RECORD_LOWER'){
      leaderboardState.recordLocked=true;
      showRecordNotice('locked','leaderboard.beatCurrentRecord','','leaderboard.publishedRecordDetail',
        {previous:()=>fmt(e.previousScore),current:()=>fmt(snap.score)});
    }else{
      const msg=String(e?.message||e);
      const detail=/permission.denied|401|403/i.test(msg)?'leaderboard.saveUnauthorized':
        /429/i.test(msg)?'leaderboard.saveRate':'leaderboard.saveRetry';
      showRecordNotice('error','leaderboard.saveFailed','',detail);
    }
  }finally{
    leaderboardState.submitBusy=false;
    UiFeedback.busy(button,false);
    paintResultLeaderboardI18n();
    button.disabled=leaderboardState.recordLocked||(!localScoreId(leaderboardSnapshot()?.songId)&&!firebaseReady())||leaderboardNoFailBlocked(leaderboardSnapshot());
  }
}
function addSearchLeaderboard(row,item){
  if(typeof item.md5!=='string'||!/^[a-f0-9]{32}$/i.test(item.md5))return;
  const details=document.createElement('details');details.className='search-leaderboard';
  const summary=document.createElement('summary');summary.textContent=I18n.t('leaderboard.view');
  leaderboardI18n.summaries.add(summary);
  const tabs=document.createElement('div');tabs.className='leaderboard-tabs';
  const rows=document.createElement('div');rows.className='leaderboard-rows';
  const counts=item.notesData?.noteCounts;
  let selected=DIFFICULTIES.find(d=>d==='Hard'&&Array.isArray(counts)&&counts.some(x=>x?.instrument==='guitar'&&x?.difficulty===d.toLowerCase()&&x.count>0))||'Expert';
  for(const d of DIFFICULTIES){
    const btn=document.createElement('button');btn.className='small leaderboard-tab';btn.type='button';btn.textContent=d;
    const entries=Array.isArray(counts)?counts.filter(x=>x?.instrument==='guitar'&&x?.difficulty===d.toLowerCase()):[];
    // [] significa metadatos de dificultades desconocidos, no que el chart
    // carezca de las cuatro dificultades. No inventar notas ni bloquear tabs.
    btn.disabled=Array.isArray(counts)&&counts.length>0&&!entries.some(x=>x.count>0);
    if(btn.disabled&&selected===d)selected=DIFFICULTIES.find(t=>counts.some(x=>x?.instrument==='guitar'&&x?.difficulty===t.toLowerCase()&&x.count>0))||d;
    tabs.append(btn);
    btn.addEventListener('click',()=>{
      selected=d;for(const x of tabs.children)x.setAttribute('aria-pressed',String(x===btn));
      leaderboardDisplay('c_'+item.md5.toLowerCase(),selected,rows);
    });
  }
  for(const x of tabs.children)x.setAttribute('aria-pressed',String(x.textContent===selected));
  details.append(summary,tabs,rows);
  details.addEventListener('toggle',()=>{if(details.open)leaderboardDisplay('c_'+item.md5.toLowerCase(),selected,rows);});
  row.append(details);
}
function applyI18nLeaderboard(){
  if(leaderboardI18n.table&&leaderboardI18n.rows)leaderboardRows(leaderboardI18n.table,leaderboardI18n.rows);
  for(const [target,spec] of leaderboardI18n.messages)paintLeaderboardMessage(target,spec);
  paintRecordNotice();paintReadyLeaderboardI18n();paintResultLeaderboardI18n();
  for(const summary of leaderboardI18n.summaries)summary.textContent=I18n.t('leaderboard.view');
}
I18n.onChange(applyI18nLeaderboard);
$('leaderboardSubmit').addEventListener('click',publishFinishedScore);
$('leaderboardNickname').addEventListener('change',e=>{
  if(typeof Accounts!=='undefined'&&Accounts.registered())return;
  const cleaned=leaderboardNickname(e.target.value);e.target.value=cleaned;
  if(cleaned.length>=2)saveLeaderboardNickname(cleaned);
});
$('leaderboardRefresh').addEventListener('click',()=>{
  if(state.song)leaderboardDisplay(leaderboardState.songId,leaderboardState.difficulty,$('readyLeaderboardRows'),{force:true});
});
