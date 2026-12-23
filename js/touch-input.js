'use strict';
// FRETLINE · touch-input.js — portrait solo gameplay, classic script.
const TouchInput=(()=>{
  if(!portraitViewport)return null;

  const lanes=$('portraitLanes'),open=$('portraitOpen'),star=$('portraitStar');
  const pointers=new Map();
  const counts=new Uint8Array(6);

  function active(){
    return document.documentElement.dataset.mobilePortrait==='true'&&portraitViewport.matches&&
      !document.hidden&&state.screen==='game'&&state.playing&&!state.paused&&!state.settingsOpen&&
      state.game&&!Multiplayer.active&&!BattleSandbox.active;
  }
  function starReady(){
    return state.game.power>=.5&&!state.game.powerActive;
  }
  function available(control){
    return active()&&(control==='star'?starReady():control!=='open'||state.game.openNotesEnabled);
  }
  function refresh(){
    const playing=active();
    const hideOpen=!playing||!state.game.openNotesEnabled;
    const hideStar=!playing||!starReady();
    if(open.hidden!==hideOpen)open.hidden=hideOpen;
    if(star.hidden!==hideStar)star.hidden=hideStar;
  }
  function releaseCapture(button,id){
    if(button.hasPointerCapture?.(id))button.releasePointerCapture(id);
  }
  function clearPointers(){
    if(!pointers.size)return;
    const captured=[...pointers];
    pointers.clear(); // Capture loss can fire after explicit release.
    counts.fill(0);
    for(const [id,{button}] of captured){
      button.classList.toggle('is-pressed',false);
      releaseCapture(button,id);
    }
  }
  function bind(button,control){
    const slot=control==='open'?5:control;
    button.addEventListener('pointerdown',ev=>{
      if(ev.button!==0||!available(control)||pointers.has(ev.pointerId))return;
      if((control==='star'||counts[slot]===0)&&!queueControlInput(control,true,ev.timeStamp))return;
      ev.preventDefault();
      pointers.set(ev.pointerId,{button,slot});
      if(control!=='star'){
        counts[slot]++;
        button.classList.toggle('is-pressed',true);
      }
      try{button.setPointerCapture?.(ev.pointerId);}catch{/* Pointer ended before capture could be set. */}
    });
    button.addEventListener('pointermove',ev=>{
      if(active()&&pointers.get(ev.pointerId)?.button===button)ev.preventDefault();
    });
    for(const type of ['click','contextmenu'])
      button.addEventListener(type,ev=>{if(available(control))ev.preventDefault();});
  }

  function release(ev){
    const pointer=pointers.get(ev.pointerId);
    if(!pointer)return;
    const {button,slot}=pointer;
    pointers.delete(ev.pointerId);
    if(active()&&ev.target===button&&ev.cancelable!==false)ev.preventDefault();
    if(slot!=='star'&&--counts[slot]===0){
      button.classList.toggle('is-pressed',false);
      // If the event has no usable timestamp or gameplay has ended, purge
      // touch ownership without substituting a different judging instant.
      if(!active()||!queueControlInput(slot===5?'open':slot,false,ev.timeStamp))cancelTouchInput();
    }
    releaseCapture(button,ev.pointerId);
  }

  Array.from(lanes.children).forEach((button,lane)=>bind(button,lane));
  bind(open,'open');
  bind(star,'star');

  function pause(){
    pauseSong();
    refresh();
    $('resumeBtn').focus({preventScroll:true});
  }
  const pauseButton=$('portraitPause');
  pauseButton.addEventListener('pointerdown',ev=>{
    // A secondary finger can press Pause without generating a click.
    if(!active()||ev.button!==0)return;
    ev.preventDefault();
    pause();
  });
  pauseButton.addEventListener('click',ev=>{
    if(ev.detail===0&&active())pause();
  });

  // Window also sees terminal events if pointer capture is unavailable.
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type,release);
  function clearOnExit(){
    if(pointers.size||document.documentElement.dataset.mobilePortrait==='true')cancelTouchInput();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearOnExit();});
  window.addEventListener('pagehide',clearOnExit);
  window.addEventListener('blur',clearOnExit);
  return {clearPointers,refresh};
})();
