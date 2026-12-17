'use strict';
// FRETLINE ? battle-sandbox.js ? online battle HUD/effects bridge (no local debug/test mode).
// Keeps the existing BattleSandbox name because gameplay/rendering/multiplayer already call it.
const BattleSandbox=(()=>{
  const config=Battle.BATTLE_CONFIG,labels=config.strings;
  const tr=(key,vars)=>{
    if(!vars)return typeof I18n!=='undefined'?I18n.t(key):key;
    const resolved={};for(const [k,v] of Object.entries(vars))resolved[k]=typeof v==='function'?v():v;
    return typeof I18n!=='undefined'?I18n.t(key,resolved):key;
  };
  let engine=null,transport=null,unsub=null,phraseMap=null;
  let hudDirty=false,effectsDirty=false;
  let ampFrameActive=false; // Updated once per drawn frame, not for each individual gem.
  const ampNoteOpacity={},ampNoteShift={},STILL_NOTE=Object.freeze({x:0,y:0});
  const backups=new Map(); // Only notes changed by Double Notes. Restore on expiry/pause/exit.
  const hud=()=>document.getElementById('battleSandboxHud');
  const slots=()=>document.getElementById('battleSandboxSlots');
  const status=()=>document.getElementById('battleSandboxStatus');
  const view={};
  const online=()=>typeof Multiplayer!=='undefined'&&!!Multiplayer.battleActive;
  const reducedMotion=()=>false;
  function restoreDoubleNotes(){
    if(state.song?.notes)for(const [index,original] of backups)state.song.notes[index]=original;
    backups.clear();
  }
  // Identify eligible five-fret single notes from their actual chart mask.
  // Chords, open notes, sustains and notes already judged are never changed.
  function doubleNoteLane(note,index){
    if(!note||!Number.isFinite(note.time)||!Number.isInteger(note.mask)||
       note.mask<=0||note.mask>31||(note.mask&(note.mask-1))!==0||
       note.kind==='chord'||note.kind==='open'||
       state.game?.states?.[index]?.result)return -1;
    const lane=Math.log2(note.mask);
    if(!Array.isArray(note.lanes)||note.lanes.length!==1||note.lanes[0]!==lane||
       !Array.isArray(note.ends)||!Number.isFinite(note.ends[lane])||
       note.ends[lane]>note.time+1e-6)return -1;
    return lane;
  }
  function doubleTargetStart(beginsAt){
    const horizon=beginsAt+LOOKAHEAD+config.doubleHorizonSafetySec;
    const notes=state.song.notes;
    let lo=0,hi=notes.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(notes[mid].time<=horizon)lo=mid+1;else hi=mid;
    }
    return lo;
  }
  function applyDoubleNotes(attack){
    const notes=state.song?.notes;if(!notes)return 0;
    for(let i=doubleTargetStart(attack.beginsAt);i<notes.length&&notes[i].time<attack.until;i++){
      const source=backups.get(i)||notes[i];
      const old=doubleNoteLane(source,i);
      if(old<0)continue;
      const choices=[old-1,old+1].filter(x=>x>=0&&x<config.laneCount);
      const random=Battle.seededRandom(`${attack.id}|double|${i}`);
      const extra=choices[Math.floor(random()*choices.length)];
      if(!backups.has(i))backups.set(i,source);
      const lanes=[old,extra].sort((a,b)=>a-b);
      const ends=source.ends.slice();ends[extra]=source.time;
      notes[i]={...source,kind:'chord',mask:source.mask|(1<<extra),lanes,ends,battleExtraLane:extra};
    }
    return backups.size;
  }
  function render(){
    const panel=hud();if(!panel)return;
    panel.hidden=!engine;
    if(!engine)return;
    const snapshot=engine.state();
    renderSlots(snapshot);
    const meter=status();
    if(meter){
      const text=tr('battle.statusMeter',{meter:()=>Math.round(snapshot.meter/10)+'%'});
      if(meter.textContent!==text)meter.textContent=text;
    }
  }
  function renderSlots(snapshot){
    const wrap=slots();if(!wrap)return;
    for(let i=0;i<config.inventoryLimit;i++){
      let slot=wrap.children[i];
      if(!slot){slot=document.createElement('span');wrap.append(slot);}
      const cls='battle-slot '+(snapshot.stored[i]?'full':'empty');
      const text=snapshot.stored[i]?labels[snapshot.stored[i].type]:labels.empty;
      if(slot.className!==cls)slot.className=cls;
      if(slot.textContent!==text)slot.textContent=text;
    }
  }
  function incomingText(attack){return tr('battle.incoming',{attack:()=>labels[attack.type]||attack.type});}
  function impactFor(type){
    if(type==='ampOverload')return 'overload';
    if(type==='brokenString')return 'broken';
    if(type==='doubleNotes')return 'double';
    if(type==='leftyFlip')return 'lefty';
    return 'incoming';
  }
  function pushEffectIcon(type){
    const icon=view.icon;
    if(!icon||!type)return;
    icon.className=`battle-effect-icon kind-${impactFor(type)}`;
    icon.textContent=labels[type]||type;
    icon.hidden=false;
    clearTimeout(pushEffectIcon.timer);
    pushEffectIcon.timer=setTimeout(()=>{icon.hidden=true;},config.attackToastMs);
  }
  function end(){
    if(unsub){try{unsub();}catch{}}
    unsub=null;transport=null;engine=null;phraseMap=null;hudDirty=false;effectsDirty=false;
    clearTimeout(pushEffectIcon.timer);
    clearTimeout(view.incoming?._timer);
    restoreDoubleNotes();clearVisuals();
    const panel=hud();if(panel)panel.hidden=true;
    if(view.icon){view.icon.hidden=true;view.icon.textContent='';}
  }
  function onReceiverEvent(event,detail){
    const attack=detail.attack||detail;
    if(event==='incoming'){
      const notice=view.incoming;
      if(notice){notice.textContent=incomingText(attack);notice.className='battle-incoming kind-'+impactFor(attack.type);notice.hidden=false;
        clearTimeout(notice._timer);notice._timer=setTimeout(()=>{notice.hidden=true;},config.attackToastMs);}
      pushEffectIcon(attack.type);
    }
    if(event==='started'&&attack?.type==='doubleNotes')applyDoubleNotes(attack);
    if(event==='expired'&&attack?.type==='doubleNotes')restoreDoubleNotes();
    if(event==='effects-cleared')restoreDoubleNotes();
    if(event==='meter'||event==='award'||event==='fired')hudDirty=true;
    else effectsDirty=true;
  }
  function start(notes){
    if(!online()){
      if(engine)end();
      return false;
    }
    end();
    view.overlay=document.getElementById('battleAmpStatic');
    view.crack=document.getElementById('battleBrokenMark');
    view.incoming=document.getElementById('battleIncoming');
    view.icon=document.getElementById('battleEffectIcon');
    view.double=document.getElementById('battleDoubleIndicator');
    if(view.crack&&!view.crack.children.length)view.crack.append(document.createElement('b'),document.createElement('span'));
    transport=Multiplayer.battleTransport();
    if(!transport)return false;
    const room=Multiplayer.session.code;
    const round=Multiplayer.session.room.meta.round;
    const playerId=Multiplayer.session.slot;
    engine=Battle.create({room,round,playerId,transport});
    unsub=transport.subscribe(msg=>{
      if(msg.type==='attack')engine.receive(msg.attack);
    });
    const title=document.getElementById('battleSandboxTitle');if(title)title.textContent=labels.onlineTitle;
    const hint=document.getElementById('battleSandboxHint');if(hint)hint.textContent=labels.onlineHint;
    phraseMap=Battle.phrases(notes);
    const g=state.game;g.power=0;g.powerActive=false;g.noFailUsed=false;
    g.phraseRemaining=Array(phraseMap.count).fill(0);g.phraseFailed=Array(phraseMap.count).fill(false);
    g.phraseSpan=Array.from({length:phraseMap.count},()=>({start:Infinity,end:-Infinity}));
    phraseMap.byNote.forEach((id,i)=>{
      if(id<0)return;
      g.phraseRemaining[id]++;
      const span=g.phraseSpan[id],t=Number(notes[i]?.time)||0;
      span.start=Math.min(span.start,t);span.end=Math.max(span.end,t);
    });
    if(typeof indexStarPhrases==='function')indexStarPhrases(g);
    for(const event of ['award','fired','incoming','started','refreshed','expired','repaired','repair-progress','defeat','effects-cleared','meter'])
      engine.on(event,d=>onReceiverEvent(event,d));
    render();
    renderEffects();
    return true;
  }
  function phraseOf(note,index){return phraseMap?phraseMap.byNote[index??phraseMap.notes.indexOf(note)]??-1:-1;}
  function awarded(index){engine?.awardPhrase(index);}
  function fire(time){if(!engine)return null;return engine.fire(Math.max(0,time));}
  function meter(points){return engine?engine.adjustMeter(points):points;}
  function tick(time){if(engine)engine.tick(Math.max(0,time),false);}
  function paint(){
    if(!engine)return;
    if(hudDirty){hudDirty=false;render();}
    if(effectsDirty){effectsDirty=false;renderEffects();}
  }
  function pause(){
    if(!engine)return;
    engine.clearEffects();clearVisuals();
  }
  function results(){/* online battle result is handled by multiplayer flow */}
  function blocksNote(note){
    const broken=brokenLane();
    return !!broken&&note.mask===(1<<broken.lane);
  }
  function brokenLane(){return engine?.effect('brokenString')||null;}
  function brokenPress(lane,down,time,repeat=false){
    if(!engine||lane<0||lane>=config.laneCount||!down||repeat)return false;
    return !!engine.repairPress(lane,time);
  }
  function clearVisuals(){
    ampFrameActive=false;
    if(view.overlay)view.overlay.hidden=true;
    if(view.crack)view.crack.hidden=true;
    if(view.incoming)view.incoming.hidden=true;
    if(view.double)view.double.hidden=true;
  }
  function visualFrame(){
    const has=!!engine?.hasEffect('ampOverload');
    const changed=ampFrameActive!==has;
    ampFrameActive=has;
    const overlay=view.overlay;
    if(overlay&&changed)overlay.hidden=!has;
  }
  function noteOpacity(lane,time,noteTime=0){
    if(!ampFrameActive)return 1;
    return Battle.ampNoteVisualAt(time,lane,noteTime,ampNoteOpacity).noteAlpha;
  }
  function noteOffset(lane,time,noteTime=0){
    if(!ampFrameActive||(typeof lowGraphicsQuality==='function'&&lowGraphicsQuality()))return STILL_NOTE;
    return Battle.ampNoteVisualAt(time,lane,noteTime,ampNoteShift);
  }
  function renderEffects(){
    const broken=brokenLane();
    const double=!!engine?.hasEffect('doubleNotes');
    const doubleBadge=view.double;
    if(doubleBadge){
      if(doubleBadge.hidden===double)doubleBadge.hidden=!double;
      if(double){
        const text=tr('battle.doubleBadge',{count:()=>backups.size});
        if(doubleBadge.textContent!==text)doubleBadge.textContent=text;
      }
    }
    const crack=view.crack;
    if(crack){
      if(crack.hidden===!!broken)crack.hidden=!broken;
      if(broken){
        const visualLane=engine.hasEffect('leftyFlip')?config.laneCount-1-broken.lane:broken.lane;
        const laneOffset=(visualLane-2)/config.laneCount;
        const left=`calc(var(--highway-hit-center, 50%) + var(--highway-hit-width, min(79%, 470px)) * ${laneOffset})`;
        if(crack.style.left!==left)crack.style.left=left;
        const physicalKey=state.keys?.[broken.lane];
        const key=physicalKey&&typeof keyLabel==='function'?keyLabel(physicalKey):String(broken.lane+1);
        const remaining=config.attacks.brokenString.repairPresses-broken.repairCount;
        crack.dataset.lane=String(broken.lane);
        if(crack.children[0].textContent!==labels.crack)crack.children[0].textContent=labels.crack;
        const text=key+' · '+remaining;
        if(crack.children[1].textContent!==text)crack.children[1].textContent=text;
      }
    }
  }
  function applyI18nBattleSandbox(){
    if(engine)render();
    renderEffects();
    const title=document.getElementById('battleSandboxTitle');if(title)title.textContent=labels.onlineTitle;
    const hint=document.getElementById('battleSandboxHint');if(hint)hint.textContent=labels.onlineHint;
  }
  if(typeof I18n!=='undefined'&&typeof I18n.onChange==='function')I18n.onChange(applyI18nBattleSandbox);
  return Object.freeze({
    get onlineActive(){return !!engine&&online();},
    get snapshot(){return engine?.state()||null;},
    get active(){return !!engine;},
    get lefty(){return !!engine?.hasEffect('leftyFlip');},
    start,end,pause,phraseOf,awarded,fire,meter,tick,paint,results,
    readStatus(output){if(!engine)return false;engine.readStatus(output);return true;},
    renderEffects,applyI18nBattleSandbox,blocksNote,brokenLane,brokenPress,
    noteOpacity,noteOffset,visualFrame,reducedMotion
  });
})();
