'use strict';
// FRETLINE · portrait-wake-lock.js — screen lifetime follows solo playback.
const PortraitWakeLock=(()=>{
  const api=typeof navigator!=='undefined'?navigator.wakeLock:null;
  if(!portraitViewport||typeof api?.request!=='function')return null;

  let lock=null,pending=false,wanted=false,pageHidden=false,generation=0;
  const eligible=()=>!pageHidden&&!document.hidden&&portraitViewport.matches&&
    document.documentElement.dataset.mobilePortrait==='true'&&state.screen==='game'&&
    state.playing&&!state.paused&&state.source&&!Multiplayer.active&&!BattleSandbox.active;

  function release(sentinel){
    try{Promise.resolve(sentinel.release()).catch(()=>{});}catch{/* The OS may already have released it. */}
  }

  function stop(){
    wanted=false;
    generation++;
    if(lock){
      const previous=lock;
      lock=null;
      release(previous);
    }
  }

  async function acquire(token){
    pending=true;
    try{
      const next=await api.request('screen');
      if(token===generation&&eligible())lock=next;
      else release(next);
    }catch{/* Denial or lack of support must not interrupt gameplay. */}
    finally{
      pending=false;
      // A restart or visibility change may have superseded this request.
      if(token!==generation&&wanted)sync();
    }
  }

  function sync(){
    if(!eligible()){stop();return;}
    wanted=true;
    if(lock?.released)lock=null;
    if(!lock&&!pending)void acquire(generation);
  }

  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{pageHidden=true;stop();});
  window.addEventListener('pageshow',()=>{pageHidden=false;sync();});
  return {sync,stop};
})();
