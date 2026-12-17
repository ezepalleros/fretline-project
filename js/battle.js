'use strict';
// FRETLINE Battle engine — deterministic, DOM-free and network-free.
// Stage 2: song-time receiver effects. Rendering/input remain outside the engine.
const Battle=(()=>{
  // Labels are read through I18n on every access. The frozen strings object
  // therefore keeps its shape while a language switch changes what it returns.
  const tr=(key,vars)=>{
    if(!vars)return typeof I18n!=='undefined'?I18n.t(key):key;
    const resolved={};for(const [k,v] of Object.entries(vars))resolved[k]=typeof v==='function'?v():v;
    return typeof I18n!=='undefined'?I18n.t(key,resolved):key;
  };
  const label=key=>({enumerable:true,get(){return tr(key);}});
  const BATTLE_CONFIG=Object.freeze({
    meterMax:1000,initialMeter:500,inventoryLimit:3,
    attackDelaySec:.5,syntheticPhraseCount:4,syntheticBlockMinimum:2,
    syntheticWindowMax:12,syntheticWindowDivisor:40,densityEpsilonSec:.1,
    dummyFirstAttackSec:20,dummyAttackIntervalSec:45,
    laneCount:5,repairWindowSec:3,ampShakeHz:1.45,ampShakePixels:0,ampTiltDeg:0,ampDimOpacity:.78,
    ampNoteCycleHz:2,ampNoteMinOpacity:0,ampBlinkOffFraction:.4,
    ampNoteShiftX:10,ampNoteShiftY:5,
    ampStaticOpacity:.52,ampBlurPx:1.5,ampBackdropBlurPx:.85,
    doubleHorizonSafetySec:.02,effectHudUpdateSec:.15,clockJitterToleranceSec:.35,
    attacks:Object.freeze({
      ampOverload:Object.freeze({durationSec:6}),
      brokenString:Object.freeze({durationSec:10,repairPresses:6}),
      doubleNotes:Object.freeze({durationSec:8}),
      leftyFlip:Object.freeze({durationSec:8})
    }),
    attackOrder:Object.freeze(['ampOverload','brokenString','doubleNotes','leftyFlip']),
    strings:Object.freeze(Object.defineProperties({},{
      sandbox:label('battle.sandbox'),keyHint:label('battle.keyHint'),
      onlineTitle:label('battle.onlineTitle'),onlineHint:label('battle.onlineHint'),
      local:label('battle.local'),rival:label('battle.rival'),powerKey:label('battle.powerKey'),
      empty:label('battle.empty'),incoming:label('battle.incoming'),sent:label('battle.sent'),
      ampOverload:label('battle.ampOverload'),brokenString:label('battle.brokenString'),
      ampReducedHint:label('battle.ampReducedHint'),
      doubleNotes:label('battle.doubleNotes'),leftyFlip:label('battle.leftyFlip'),
      localOnly:label('battle.localOnly'),noRanking:label('battle.noRanking'),
      repair:label('battle.repair'),
      repaired:label('battle.repaired'),crack:label('battle.crack'),
      incomingHint:label('battle.incomingHint'),liveEffects:label('battle.liveEffects'),
      doubleApplied:label('battle.doubleApplied'),doubleNoTargets:label('battle.doubleNoTargets'),
      doubleIndicator:label('battle.doubleIndicator'),doubleWaiting:label('battle.doubleWaiting'),
      repairShort:label('battle.repairShort'),attackState:label('battle.attackState'),
      attackQueued:label('battle.attackQueued'),
      started:label('battle.event.started'),refreshed:label('battle.event.refreshed'),
      repairedEvent:label('battle.event.repaired'),expired:label('battle.event.expired')
    }))
  });
  function applyI18nBattle(){
    // BATTLE_CONFIG.strings resolves through I18n.t on access; consumers such
    // as the sandbox and the controls repaint from their own onChange hooks.
    void BATTLE_CONFIG.strings.sandbox;
  }
  if(typeof I18n!=='undefined'&&typeof I18n.onChange==='function')I18n.onChange(applyI18nBattle);
  // GH3-inspired visual interruption. Calculated solely from SONG time.
  // 2 cycles/s with a fully invisible phase (<=3 Hz); not tied to frame rate.
  // The engine itself remains DOM-free and independent of CSS animations.
  function ampVisualAt(time,lane=0,reduced=false,output={}){
    const t=Math.max(0,Number.isFinite(time)?time:0);
    const cycle=(t*BATTLE_CONFIG.ampNoteCycleHz)%1;
    const noteAlpha=cycle<BATTLE_CONFIG.ampBlinkOffFraction?0:1;
    const interference=Math.sin(2*Math.PI*BATTLE_CONFIG.ampNoteCycleHz*t+.6);
    const step=Math.floor(t*BATTLE_CONFIG.ampNoteCycleHz);
    output.x=0;output.y=0;output.angle=0;
    output.noteAlpha=reduced?1:noteAlpha;
    output.staticAlpha=reduced?0:BATTLE_CONFIG.ampStaticOpacity*(.72+.28*interference);
    output.staticX=reduced?0:(step*17)%41-20;
    output.staticY=reduced?0:(step*29)%37-18;
    return output;
  }
  const AMP_CACHE_SIZE=1024;
  const ampKeys=new Float64Array(AMP_CACHE_SIZE),ampPhases=new Float64Array(AMP_CACHE_SIZE),
    ampOff=new Float64Array(AMP_CACHE_SIZE),ampScaleX=new Float64Array(AMP_CACHE_SIZE),
    ampScaleY=new Float64Array(AMP_CACHE_SIZE);
  function ampNoteVisualAt(time,lane=0,noteTime=0,output={}){
    const t=Math.max(0,Number.isFinite(time)?time:0);
    const stamp=Math.round(Math.max(0,Number.isFinite(noteTime)?noteTime:0)*1000);
    const key=stamp*6+lane+1,index=key&(AMP_CACHE_SIZE-1);
    if(ampKeys[index]!==key||lane<0||lane>5||!Number.isInteger(lane)){
      const rand=seededRandom(`amp-note|${lane}|${stamp}`);
      ampKeys[index]=lane>=0&&lane<=5&&Number.isInteger(lane)?key:0;
      ampPhases[index]=rand();ampOff[index]=.18+rand()*.34;
      ampScaleX[index]=.55+rand()*.45;ampScaleY[index]=.35+rand()*.65;
    }
    const phaseOffset=ampPhases[index];
    const cycle=(t*BATTLE_CONFIG.ampNoteCycleHz+phaseOffset)%1;
    const phase=2*Math.PI*BATTLE_CONFIG.ampShakeHz*t+phaseOffset*2*Math.PI;
    output.x=BATTLE_CONFIG.ampNoteShiftX*ampScaleX[index]*Math.sin(phase);
    output.y=BATTLE_CONFIG.ampNoteShiftY*ampScaleY[index]*Math.cos(phase*1.07+.45);
    output.noteAlpha=cycle<ampOff[index]?0:1;
    return output;
  }
  function hash(input){let h=2166136261;for(const c of String(input)){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
  function seededRandom(seed){let n=hash(seed);return ()=>{n=(n+0x6D2B79F5)|0;let x=Math.imul(n^(n>>>15),1|n);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};}
  function attackFor(room,round,phraseIndex){
    if(!Number.isInteger(phraseIndex)||phraseIndex<0)throw Error('Invalid phrase index');
    let last=-1,chosen=0;
    for(let i=0;i<=phraseIndex;i++){
      const draw=Math.floor(seededRandom(`${room}|${round}|${i}`)()*BATTLE_CONFIG.attackOrder.length);
      chosen=last===draw?(draw+1)%BATTLE_CONFIG.attackOrder.length:draw;
      last=chosen;
    }
    return BATTLE_CONFIG.attackOrder[chosen];
  }
  function emitter(){
    const listeners=new Map();return {
      on(type,fn){if(typeof fn!=='function')throw Error('Invalid listener');if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);return ()=>listeners.get(type)?.delete(fn);},
      emit(type,detail){for(const fn of listeners.get(type)||[])fn(detail);}
    };
  }
  // Zero-meter defeat takes precedence over score. Score is consumed only
  // when the existing round-result publisher reports both final scores.
  function winner({players,songEnded=false}){
    if(!Array.isArray(players)||players.length!==2)throw Error('Battle requires exactly two players');
    const [a,b]=players;
    if(a.meter<=0&&b.meter<=0)return {winner:null,reason:'draw-meter'};
    if(a.meter<=0)return {winner:b.id,reason:'meter'};
    if(b.meter<=0)return {winner:a.id,reason:'meter'};
    if(!songEnded||!Number.isFinite(a.score)||!Number.isFinite(b.score))return {winner:null,reason:'pending'};
    if(a.score===b.score)return {winner:null,reason:'draw'};
    return {winner:a.score>b.score?a.id:b.id,reason:'score'};
  }
  // Returns one index per chart note (-1 when outside a phrase). When the chart
  // has fewer than 4 existing phrases, pick 4 (or fewer for short charts)
  // nonoverlapping dense windows. Input order and note times are the only inputs.
  function phrases(notes){
    const map=Array(notes.length).fill(-1);
    const real=new Map();
    notes.forEach((n,i)=>{if(Number.isInteger(n.starPhrase)&&n.starPhrase>=0){if(!real.has(n.starPhrase))real.set(n.starPhrase,[]);real.get(n.starPhrase).push(i);}});
    if(real.size>=BATTLE_CONFIG.syntheticPhraseCount){
      [...real.keys()].sort((a,b)=>a-b).forEach((id,k)=>real.get(id).forEach(i=>{map[i]=k;}));
      return {byNote:map,count:real.size,synthetic:false};
    }
    const total=notes.length;
    const count=Math.min(BATTLE_CONFIG.syntheticPhraseCount,Math.floor(total/BATTLE_CONFIG.syntheticBlockMinimum));
    if(!count)return {byNote:map,count:0,synthetic:true};
    for(let section=0;section<count;section++){
      const from=Math.floor(section*total/count),to=Math.floor((section+1)*total/count);
      const width=Math.min(to-from,Math.max(BATTLE_CONFIG.syntheticBlockMinimum,Math.min(BATTLE_CONFIG.syntheticWindowMax,Math.ceil(total/BATTLE_CONFIG.syntheticWindowDivisor))));
      let best=from,bestDensity=-Infinity;
      for(let i=from;i+width<=to;i++){
        const span=Math.max(BATTLE_CONFIG.densityEpsilonSec,(Number(notes[i+width-1].time)||0)-(Number(notes[i].time)||0)+BATTLE_CONFIG.densityEpsilonSec);
        const density=width/span;
        if(density>bestDensity){bestDensity=density;best=i;}
      }
      for(let i=best;i<best+width;i++)map[i]=section;
    }
    return {byNote:map,count,synthetic:true};
  }
  // Local transport is deliberately confined to the sandbox; Stage 3 adds
  // a separate online implementation without changing this engine contract.
  function localTransport(){const bus=emitter();return Object.freeze({send(msg){bus.emit('message',structuredCopy(msg));},subscribe(fn){return bus.on('message',fn);}});}
  function structuredCopy(obj){return JSON.parse(JSON.stringify(obj));}
  function create({room='sandbox',round=1,playerId='local',transport=null}={}){
    const bus=emitter(),stored=[],pending=[],active=new Map(),awarded=new Set(),seenIds=new Set();
    let meter=BATTLE_CONFIG.initialMeter,lastTime=0,serial=0;
    function state(){return {meter,stored:stored.map(a=>({...a})),pending:pending.map(a=>({...a})),
      active:[...active.values()].map(a=>({...a})),lastTime};}
    function readStatus(target){
      target.meter=meter;target.stored=stored.length;target.lastTime=lastTime;
    }
    function adjustMeter(delta){
      if(!Number.isFinite(delta))throw Error('Invalid meter change');
      const before=meter;meter=Math.min(BATTLE_CONFIG.meterMax,Math.max(0,meter+delta));
      if(before!==meter)bus.emit('meter',{meter,delta:meter-before});
      if(before>0&&meter===0)bus.emit('defeat',{playerId});
      return meter;
    }
    function awardPhrase(index){
      if(!Number.isInteger(index)||index<0||awarded.has(index))return null;
      awarded.add(index);
      if(stored.length>=BATTLE_CONFIG.inventoryLimit)return null;
      const attack={type:attackFor(room,round,index),phraseIndex:index};
      stored.push(attack);bus.emit('award',{attack:{...attack},stored:stored.length});return {...attack};
    }
    function fire(songTime){
      if(!Number.isFinite(songTime)||songTime<0)throw Error('Invalid song time');
      if(!stored.length)return null;
      const attack={...stored.shift(),id:`${playerId}-${round}-${++serial}`,from:playerId,firedAt:songTime,
        beginsAt:songTime+BATTLE_CONFIG.attackDelaySec};
      bus.emit('fired',{attack:{...attack},stored:stored.length});
      if(transport)transport.send({type:'attack',attack});
      return attack;
    }
    function receive(attack){
      if(!attack||!BATTLE_CONFIG.attacks[attack.type]||!Number.isFinite(attack.beginsAt)||!attack.id)return false;
      if(seenIds.has(attack.id))return false;
      seenIds.add(attack.id);pending.push({...attack});pending.sort((a,b)=>a.beginsAt-b.beginsAt||a.id.localeCompare(b.id));
      bus.emit('incoming',{attack:{...attack}});return true;
    }
    function tick(songTime,snapshot=true){
      if(!Number.isFinite(songTime)||songTime<0)throw Error('Invalid song time');
      if(songTime<lastTime){
        // Keyboard timestamps may be a few milliseconds older than the latest
        // animation frame. Never mistake that harmless skew for a song restart.
        if(lastTime-songTime<=BATTLE_CONFIG.clockJitterToleranceSec)songTime=lastTime;
        else clearEffects(); // Actual seeking/restart still clears the receiver.
      }
      lastTime=songTime;
      while(pending.length&&pending[0].beginsAt<=songTime){
        const next=pending.shift();const duration=BATTLE_CONFIG.attacks[next.type].durationSec;
        const until=next.beginsAt+duration;
        if(until<=songTime){bus.emit('expired',{attack:next});continue;}
        const previous=active.get(next.type);
        const updated={...next,until:previous?Math.max(previous.until,until):until};
        if(next.type==='brokenString'){
          // Choose a lane on the receiver, seeded from the immutable attack ID.
          // Refresh preserves the damaged lane and progress, never stacks lanes.
          updated.lane=previous?.lane??Math.floor(seededRandom(`${room}|${round}|broken|${next.id}`)()*BATTLE_CONFIG.laneCount);
          updated.repairCount=previous?.repairCount??0;updated.repairStart=previous?.repairStart??null;
        }
        active.set(next.type,updated);bus.emit(previous?'refreshed':'started',{attack:{...updated}});
      }
      for(const [type,attack] of active){if(attack.until<=songTime){active.delete(type);bus.emit('expired',{attack:{...attack}});}}
      if(snapshot)return state();
    }
    // Six distinct keydown presses within the configured song-time window.
    // Pressing a different lane, key repeat, or a paused song is rejected by
    // the input bridge; the engine never reads DOM or keyboard events.
    function repairPress(lane,songTime){
      if(!Number.isFinite(songTime)||songTime<0)return null;
      const broken=active.get('brokenString');
      if(!broken||broken.lane!==lane||songTime>=broken.until)return null;
      if(broken.repairStart===null||songTime-broken.repairStart>BATTLE_CONFIG.repairWindowSec){
        broken.repairStart=songTime;broken.repairCount=0;
      }
      broken.repairCount++;const completed=broken.repairCount>=BATTLE_CONFIG.attacks.brokenString.repairPresses;
      bus.emit('repair-progress',{lane,count:broken.repairCount,required:BATTLE_CONFIG.attacks.brokenString.repairPresses});
      if(completed){active.delete('brokenString');bus.emit('repaired',{attack:{...broken}});}
      return {lane,count:broken.repairCount,completed};
    }
    function clearEffects(){pending.length=0;active.clear();bus.emit('effects-cleared',{});}
    function reset(){stored.length=0;awarded.clear();seenIds.clear();clearEffects();meter=BATTLE_CONFIG.initialMeter;lastTime=0;serial=0;bus.emit('reset',state());}
    return Object.freeze({on:bus.on,state,readStatus,hasEffect:type=>active.has(type),
      effect:type=>active.get(type)||null,
      adjustMeter,awardPhrase,fire,receive,tick,repairPress,clearEffects,reset});
  }
  return Object.freeze({BATTLE_CONFIG,applyI18nBattle,ampVisualAt,ampNoteVisualAt,seededRandom,attackFor,phrases,create,winner,localTransport});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Battle;
