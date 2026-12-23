'use strict';
// FRETLINE · judgement.js — classic script, shared global lexical scope.
  // ========================= INPUT / JUDGEMENT =========================
  const CHORD_SPREAD=.05;
  const CHORD_EXACT_SPREAD=.04;
  // Measure flexible completion from the first eligible fret, not the chart time.
  const FLEX_CHORD_WINDOW=.115;
  function chordSpread(){return state.settings.flexChords?CHORD_SPREAD:CHORD_EXACT_SPREAD;}
  const INPUT_EVENT_EPS=.001;
  // Delayed-handler guard: a note is not declared MISS until 150 ms after its
  // Good edge. This never widens the hit windows (judgement still compares the
  // original event time against Perfect/Great/Good); it only gives an event
  // whose handler was delayed by the main thread time to arrive.
  const MISS_GUARD=.15;
  const INPUT_QUEUE_MAX=64;
  const inputBuffers=[
    {events:[],slots:Array.from({length:INPUT_QUEUE_MAX},()=>({ev:null,down:false,timeStamp:0,seq:0}))},
    {events:[],slots:Array.from({length:INPUT_QUEUE_MAX},()=>({ev:null,down:false,timeStamp:0,seq:0}))}
  ];
  let inputBuffer=0,inputQueue=inputBuffers[0].events,inputSequence=0,touchInputEpoch=0;
  // Keep the existing proximity rule for standalone open-key taps.
  function nearNoteRadius(){return hitWindow()+.12;}
  // Debug HUD/log removed for launch (kept as no-ops to avoid stray calls).
  function recordPressResult(){}
  function ignorePress(){}
  // Captura y ordena keydown/keyup por su timeStamp original. Se procesan al
  // inicio de cada tick, antes del barrido de Misses, de modo que un evento
  // retrasado nunca llega después de que su nota ya se haya perdido.
  function clearInputQueue(){
    for(let i=0;i<inputQueue.length;i++)inputQueue[i].ev=null;
    inputQueue.length=0;
    cancelTouchInput();
  }
  function inputEventStamp(ev){
    const now=typeof performanceTimeNow==='function'?performanceTimeNow():performance.now();
    const raw=ev&&Number.isFinite(ev.timeStamp)?ev.timeStamp:now;
    // Keep the physical instant even when the handler was delayed for seconds.
    // Only impossible stamps (other epoch / future) are rejected with null and
    // dropped by the caller: replacing them with `now` used to turn a stale
    // press into a false hit on a completely different note.
    if(typeof validInputStamp==='function'&&!validInputStamp(raw,now))return null;
    return typeof sanitizeInputStamp==='function'?sanitizeInputStamp(raw,now):raw;
  }
  function queueInput(ev,down){
    if(!state.playing||state.paused||!state.game){
      ignorePress(state.paused?'pausa':(!state.playing?'partida terminada':'sin partida'),ev,down);
      return false;
    }
    if(down&&ev.repeat){ignorePress('auto-repetición',ev,down);return false;}
    const stamp=inputEventStamp(ev);
    if(stamp===null||!Number.isFinite(stamp)){ignorePress('stamp inválido',ev,down);return false;}
    const item=inputQueue.length===INPUT_QUEUE_MAX?inputQueue.shift():inputBuffers[inputBuffer].slots[inputQueue.length];
    item.ev=ev;item.down=down;item.timeStamp=stamp;item.seq=inputSequence++;
    inputQueue.push(item);
    return true;
  }
  function queueControlInput(control,down,timeStamp){
    const lane=Number.isInteger(control)&&control>=0&&control<5;
    const valid=lane||control==='open'||(control==='star'&&down);
    if(!valid||!Number.isFinite(timeStamp))return false;
    return queueInput({control,timeStamp,touchInputEpoch},down);
  }
  function drainInputQueue(){
    if(!inputQueue.length)return;
    const batch=inputQueue;
    inputBuffer=1-inputBuffer;inputQueue=inputBuffers[inputBuffer].events;
    // Stable order for equal stamps; normally this queue is already ordered.
    for(let i=1;i<batch.length;i++){
      const item=batch[i];let j=i;
      while(j>0&&batch[j-1].timeStamp>item.timeStamp){batch[j]=batch[j-1];j--;}
      batch[j]=item;
    }
    try{
      for(let i=0;i<batch.length&&state.playing&&!state.paused;i++){
        const item=batch[i];
        const epoch=item.ev.touchInputEpoch;
        if(epoch===undefined)playKeyEventAtStamp(item.ev,item.down,item.timeStamp);
        else if(epoch===touchInputEpoch)playControlInputAtStamp(item.ev,item.down,item.timeStamp);
      }
    }finally{
      for(let i=0;i<batch.length;i++)batch[i].ev=null;
      batch.length=0;
    }
  }
  function notifyFeedback(g){
    if(typeof updateJudgementFeedback==='function')updateJudgementFeedback(g,true);
  }

  // One line per PHYSICAL hit, containing only that hit's own values.
  // The old log diffed consecutive hits: notes are usually a second apart, so
  // it printed ~1000 ms inter-hit gaps that looked like random giant errors.
  // Release inside the last 40 ms of a sustain tail still grants the remainder.
  const SUSTAIN_RELEASE_GRACE=.04;
  const SAME_LANE_CHART_GAP=.04; // notas del mismo carril extremadamente juntas no pueden caer en el mismo golpe
  function newGame(){return {states:state.song.notes.map(()=>({result:0,held:0,lastAward:0,error:0,tier:0,hitMask:0,missMask:0,baseMultiplier:0,partialTime:0,strikeAt:Array(6).fill(-Infinity)})),
    pressAt:Array(5).fill(-Infinity),
     downCodes:new Set(),touchHeld:0,
    lastLaneHitChartAt:Array(6).fill(-Infinity),
    power:0,powerActive:false,powerUses:0,phrasesWon:0,
    phraseRemaining:[],phraseFailed:[],
    openNotesEnabled:state.settings.openNotes,held:0,openHeld:false,next:0,combo:0,maxCombo:0,score:0,hits:0,misses:0,partialCredit:0,partialGroups:0,chordStarted:false,overstrums:0,rock:500,meter:.5,missAt:-1e9,streakAt:-1e9,streakValue:0,
     lastTier:'',lastError:0,lastTierAt:-9999,errors:new Float64Array(state.song.notes.length),errorCount:0,tierCounts:{Perfect:0,Great:0,Good:0},
     lastTime:-1e9,failed:false,flashAt:-1e9,activeSustains:new Set(),missedSustains:new Set(),releasedSustains:new Map(),
    noFailUsed:state.settings.noFail===true};}
  // Purga cualquier estado de input/buffer residual. Nunca debe sobrevivir a una
  // pausa, blur, reinicio o cambio de contexto: ninguna tecla ya presionada puede
  // acertar una nota posterior y ningún keydown puede reutilizarse.
  function resetInputState(g,{clearHolds=true,clearPresses=true,clearChordProgress=false}={}){
    if(!g)return;
    clearInputQueue();
    if(clearPresses){
      if(g.pressAt)g.pressAt.fill(-Infinity);
      if(g.downCodes)g.downCodes.clear();
      if(g.lastLaneHitChartAt)g.lastLaneHitChartAt.fill(-Infinity);
    }
    if(clearHolds){
      g.held=0;g.openHeld=false;
      if(g.activeSustains&&g.states){
        for(const i of g.activeSustains){const st=g.states[i];if(st)st.held=0;}
        g.activeSustains.clear();
      }
    }
    if(clearChordProgress&&g.states){
      for(const st of g.states){
        if(!st||st.result!==0||!st.hitMask)continue;
        st.hitMask=0;st.missMask=0;st.held=0;st.baseMultiplier=0;st.partialTime=0;
        if(st.strikeAt)st.strikeAt.fill(-Infinity);
      }
      g.chordStarted=false;
    }
  }

  function cancelTouchInput(){
    // Invalidate even touches still waiting in either queue buffer. Do not
    // synthesize a late release or remove presses from physical controls.
    touchInputEpoch++;
    if(typeof TouchInput!=='undefined')TouchInput?.clearPointers();
    const g=state.game;
    if(!g?.touchHeld)return;
    for(let slot=0;slot<6;slot++){
      const bit=1<<slot;
      if(!(g.touchHeld&bit)||g.downCodes.has(state.keys[slot]))continue;
      if(slot===5)g.openHeld=false;
      else g.held&=~bit;
    }
    g.touchHeld=0;
    const held=g.held|((g.openHeld||g.held)?32:0);
    for(const index of g.activeSustains){
      const sustain=g.states[index];
      const released=sustain.held&~held;
      if(!released)continue;
      sustain.held&=held;
      g.releasedSustains.set(index,(g.releasedSustains.get(index)||0)|released);
      if(!sustain.held)g.activeSustains.delete(index);
    }
  }
  // El medidor usa puntos internos 0..1000; meter conserva la escala
  // 0..1 que ya utilizan el HUD, el Canvas y las salas existentes.
  // Escala interna 0..1000 (10 puntos = 1 %). Valores por acción:
  //   acierto +1 %, acierto con Poder Estrella +2 %,
  //   fallo / rasgueo falso -3 %, con Poder Estrella -1,5 %.
  // Los sustains no suman porcentaje extra: solo cuenta el golpe inicial.
  const ROCK_MAX=1000,ROCK_HIT=10,ROCK_HIT_POWER=20,ROCK_MISS=30,ROCK_MISS_POWER=15;
  function rockHit(g){adjustRock(g,g.powerActive?ROCK_HIT_POWER:ROCK_HIT);}
  function adjustRock(g,points){
    if((state.settings.noFail&&!BattleSandbox.active)||g.failed)return;
    g.rock=BattleSandbox.active?BattleSandbox.meter(points):clamp(g.rock+points,0,ROCK_MAX);
    g.meter=g.rock/ROCK_MAX;
    if(g.rock===0)g.failed=true;
  }
  function rockMiss(g){adjustRock(g,g.powerActive?-ROCK_MISS_POWER:-ROCK_MISS);}
  function baseSongScore(song){
    // Mismo valor base de las notas (50 por cuerda) y de los sustains
    // (25 por pulso) que el sistema de puntaje existente, siempre a x1.
    if(!song?.notes?.length)return 0;
    let total=0;
    for(const n of song.notes){
      total+=50*n.lanes.length;
      for(const lane of n.lanes){
        const end=n.ends[lane];
        if(end>n.time){
          const ticks=song.tempo.secondsToTick(end)-song.tempo.secondsToTick(n.time);
          total+=25*Math.max(0,ticks/song.resolution);
        }
      }
    }
    return total;
  }
  function songStars(g,song){
    const base=baseSongScore(song);
    const fullCombo=!g.failed&&flawlessRun(g,song.notes.length);
    const stars=g.failed?0:fullCombo||base>0&&g.score>=base*2.8?5:base>0&&g.score>=base*1.4?4:3;
    return {stars,base,fullCombo,four:base*1.4,five:base*2.8};
  }
  function multiplier(g){return Math.min(4,1+Math.floor(g.combo/10))*(g.powerActive?2:1);}
  // Las pulsaciones sin nota dañan el medidor, salvo antes de tocar o dejar pasar la primera nota.
  // Nunca consumen una nota real: fallos de chart y pulsaciones falsas son distintos.
  function runAccuracy(g,total){
    if(total<=0)return 0;
    const value=100*(g.hits+(g.partialCredit||0))/(total+(g.overstrums||0));
    // Don't round a 99.98% imperfect run back up to '100.0%' on long charts.
    return (g.misses>0||g.overstrums>0)?Math.min(value,99.9):value;
  }
  function flawlessRun(g,total){return total>0&&g.hits===total&&g.misses===0&&(g.overstrums||0)===0;}
  function initializeStarPhrases(g){
    const count=state.song.notes.reduce((max,n)=>Math.max(max,n.starPhrase??-1),-1)+1;
    g.phraseRemaining=Array(count).fill(0);
    g.phraseFailed=Array(count).fill(false);
    g.phraseSpan=Array.from({length:count},()=>({start:Infinity,end:-Infinity}));
    for(const n of state.song.notes)if(n.starPhrase>=0){
      g.phraseRemaining[n.starPhrase]++;
      const span=g.phraseSpan[n.starPhrase];
      span.start=Math.min(span.start,n.time);span.end=Math.max(span.end,n.time);
    }
    indexStarPhrases(g);
  }
  function indexStarPhrases(g){
    const spans=g.phraseSpan;
    const order=Array.from({length:spans.length},(_,index)=>index);
    order.sort((a,b)=>spans[a].start-spans[b].start);
    const ends=new Float64Array(order.length);
    let end=-Infinity;
    for(let i=0;i<order.length;i++){
      end=Math.max(end,spans[order[i]].end);
      ends[i]=end;
    }
    g.phraseIndex={spans,order,ends};
  }
  // Rachas de notas (como GH3): 50, 100 y luego cada 100 (200, 300... 1000, 1100...).
  function noteStreakMilestone(g,time){
    const c=g.combo;
    if(c===50||(c>=100&&c%100===0)){g.streakAt=time;g.streakValue=c;}
  }
  // Antes de tocar o dejar pasar la primera nota, probar las teclas es gratis.
  function songStarted(g){return g.hits>0||g.misses>0||g.chordStarted===true;}
  // Una pulsación sin nota mientras una frase de Poder Estrella está en curso
  // (de su primera a su última nota, con la ventana de acierto) la pierde.
  function breakStarPhrases(g,time){
    if(!g.phraseSpan)return;
    if(g.phraseIndex?.spans!==g.phraseSpan)indexStarPhrases(g);
    const {spans,order,ends}=g.phraseIndex;
    const margin=hitWindow();
    let first=0,last=order.length;
    while(first<last){
      const middle=(first+last)>>>1;
      if(ends[middle]+margin<time)first=middle+1;else last=middle;
    }
    for(let i=first;i<order.length;i++){
      const p=order[i],span=spans[p];
      if(span.start-margin>time)break;
      if(!g.phraseFailed[p]&&g.phraseRemaining[p]>0&&time<=span.end+margin)g.phraseFailed[p]=true;
    }
  }
  function processStarPhrase(g,n,hit,noteIndex){
    const index=BattleSandbox.active?BattleSandbox.phraseOf(n,noteIndex):(n.starPhrase??-1);if(index<0)return;
    if(!hit)g.phraseFailed[index]=true;
    if(--g.phraseRemaining[index]===0&&!g.phraseFailed[index]){
      if(BattleSandbox.active)BattleSandbox.awarded(index);else g.power=Math.min(1,g.power+.25);
      g.phrasesWon++;
    }
  }
  function activateStarPower(ev,atTime=null){
    if(!state.playing||state.paused||!state.game||ev.repeat)return;
    const g=state.game;
    const time=atTime==null?getSongTime():atTime;
    if(BattleSandbox.active){BattleSandbox.fire(time);return;}
    updateSustains(time); // drain existing power before activation, at input time
    if(!g.powerActive&&g.power>=.5){
      g.powerActive=true;g.powerUses++;Sfx.play('electricity');
      if(typeof StarPowerAudio!=='undefined')StarPowerAudio.setActive(true);
    }
  }
  // scoreHit() is defined in core.js (shared by judgement and Node selftests).
  function noteJudgementTime(n,g=state.game,visualTime=null){
    // Use judgement time (chart domain) for expiry/visibility decisions.
    const t=visualTime==null?g.lastTime:visualTime;
    return t;
  }
  const hitScratch={};
  function sustainMaskAfter(note,time){
    let mask=0;
    for(let i=0;i<note.lanes.length;i++){
      const lane=note.lanes[i];
      if(note.ends[lane]>time)mask|=1<<lane;
    }
    return mask;
  }
  function settleNote(index,hit,time,judged,feedback=true){
    const g=state.game,s=g.states[index],n=state.song.notes[index];
    if(s.result)return;
    // Chord lanes can be scored independently: partial groups become misses
    // only for their missing frets, while their struck sustain tails survive.
    if(n.kind==='chord' && s.hitMask && !hit){
      s.missMask=n.mask&~s.hitMask;
      s.result=2; // Partly hit chord: not a completed combo or star phrase.
      let lanesHit=0;
      for(const lane of n.lanes)if(s.hitMask&(1<<lane))lanesHit++;
      g.partialGroups++;g.partialCredit+=lanesHit/n.lanes.length;
      g.misses++;g.combo=0;
      rockMiss(g);
      if(sustainMaskAfter(n,time)&s.missMask)g.missedSustains.add(index);
      g.lastTier='MISS';g.missAt=time;g.lastTierAt=time;g.flashAt=time;
      processStarPhrase(g,n,false,index);
      if(feedback)notifyFeedback(g);
      return;
    }
    s.result=hit?1:-1;
    if(hit){
      const j=judged||scoreHit(time-n.time,undefined,hitScratch);
      s.error=normalizeHitDelta(time-n.time);
      s.tier=j.tier==='Perfect'?3:j.tier==='Great'?2:1;
      // Combo multiplier applies before this note raises combo.
      g.score+=50*n.lanes.length*multiplier(g)*j.factor;
      g.hits++;g.combo++;g.maxCombo=Math.max(g.maxCombo,g.combo);noteStreakMilestone(g,time);
      rockHit(g);
      g.lastTier=j.tier;g.lastError=s.error;g.lastTierAt=time;g.flashAt=time;
      g.errors[g.errorCount++]=s.error;g.tierCounts[j.tier]=(g.tierCounts[j.tier]||0)+1;
      s.hitMask=n.mask;
      s.held=sustainMaskAfter(n,time+1e-5);
      s.lastAward=time;
      if(s.held)g.activeSustains.add(index);
      if(feedback)notifyFeedback(g);
    }else{
      g.misses++;g.combo=0;
      if(sustainMaskAfter(n,time))g.missedSustains.add(index);
      rockMiss(g);
      g.lastTier='MISS';g.missAt=time;g.lastTierAt=time;g.flashAt=time;
      if(feedback)notifyFeedback(g);
    }
    processStarPhrase(g,n,hit,index);
  }
  const chordTimingScratch=new Float64Array(6);
  function chordDeltaFromTimes(n,g,s){
    const strikes=s?.strikeAt;
    let count=0;
    for(const lane of n.lanes){
      const at=strikes?.[lane];
      if(!Number.isFinite(at))continue;
      let i=count++;
      while(i>0&&chordTimingScratch[i-1]>at){chordTimingScratch[i]=chordTimingScratch[i-1];i--;}
      chordTimingScratch[i]=at;
    }
    if(!count)return 0;
    const mid=count>>1;
    return (count%2?chordTimingScratch[mid]:(chordTimingScratch[mid-1]+chordTimingScratch[mid])/2)-n.time;
  }
  // A new keydown may strike just one fret of a charted chord.  Give that
  // lane its own score/judgement immediately; do not invent a press for other
  // frets. Missing frets will be settled at expiration, without deleting the
  // struck lane's tail. Full chords still count as ONE combo/note group.
  function strikeChordLane(index,lane,time){
    const g=state.game,n=state.song.notes[index],s=g.states[index],bit=1<<lane;
    if(s.result||s.hitMask&bit)return;
    if(!s.hitMask){s.baseMultiplier=multiplier(g);s.partialTime=time;}
    // A late flexible completion earns the Good-edge rating for that fret.
    const window=hitWindow();
    const j=scoreHit(clamp(time-n.time,-window,window),undefined,hitScratch);
    s.hitMask|=bit;
    recordPressResult('HIT','',null,true,time); // un carril acertado de un acorde a medias también es HIT

    if(s.strikeAt)s.strikeAt[lane]=time;
    g.chordStarted=true;
    g.score+=50*s.baseMultiplier*j.factor;
    g.lastTier=j.tier;g.lastError=normalizeHitDelta(time-n.time);g.lastTierAt=time;g.flashAt=time;
    if(n.ends[lane]>time+1e-5){s.held|=bit;g.activeSustains.add(index);}
    s.lastAward=time;
    if(s.hitMask===n.mask){
      s.result=1;
      g.hits++;g.combo++;g.maxCombo=Math.max(g.maxCombo,g.combo);noteStreakMilestone(g,time);
      rockHit(g);
      // Judge completed chord from symmetric median of its real lane presses.
      const delta=chordDeltaFromTimes(n,g,s);
      const cj=scoreHit(clamp(delta,-window,window),undefined,hitScratch);
      s.error=normalizeHitDelta(delta);
      s.tier=cj.tier==='Perfect'?3:cj.tier==='Great'?2:1;
      g.lastTier=cj.tier;g.lastError=s.error;g.lastTierAt=time;
      g.errors[g.errorCount++]=s.error;g.tierCounts[cj.tier]=(g.tierCounts[cj.tier]||0)+1;
      processStarPhrase(g,n,true,index);
    }
    notifyFeedback(g);
  }
  function sweepMisses(time){
    const g=state.game,notes=state.song.notes;
    let missed=false;
    while(g.next<notes.length){
      const note=notes[g.next];
      // Symmetric good window; chords get a small symmetric completion spread.
      // MISS_GUARD delays only the miss settlement, never the hit window.
      const expires=note.time+hitWindow()+(note.kind==='chord'?chordSpread():0)+MISS_GUARD;
      if(time<=expires)break;
      if(!g.states[g.next].result){
        settleNote(g.next,false,note.time+hitWindow(),null,false);
        missed=true;
      }
      g.next++;
      if(g.failed)break;
    }
    if(missed)notifyFeedback(g);
  }
  function sustainedMask(at){
    const g=state.game;let sustained=0;
    for(const i of g.activeSustains){
      const s=g.states[i],n=state.song.notes[i];
      if(s.result!==1 && !(n.kind==='chord'&&s.hitMask))continue;
      for(let lane=0;lane<5;lane++)if((s.held&(1<<lane))&&n.ends[lane]>at) sustained|=1<<lane;
    }
    return sustained;
  }
  function noteCompletes(n,held,rising,openPressed,changed,sustained,time,game){
    // Cada nota exige input fresco de su(s) carril(es). Nunca se completa por una
    // tecla que ya estaba presionada ni por un keyup/cambio sin nueva pulsación.
    if(!rising && !openPressed)return false;
    if(n.kind==='open')return !!openPressed;
    if(n.kind==='single')return (rising&n.mask)!==0; // Target fret must receive a real new press.
    // Acorde (ruta completa en una sola evaluación): requiere pulsación fresca en
    // el carril objetivo y teclas frescas/recientes e independientes por carril.
    if(!(rising&n.mask))return false;
    if((held&~(n.mask|sustained)&31)!==0)return false;
    if((held&n.mask)===n.mask)return true;
    if(!state.settings.flexChords)return false;
    // Rollover-friendly fallback: each lane needs its own recent real keydown.
    for(let lane=0;lane<5;lane++){
      const age=time-game.pressAt[lane];
      const recent=age>=-INPUT_EVENT_EPS && age<=chordSpread();
      if(n.mask&(1<<lane)){if(!recent)return false;}
      else if(!(sustained&(1<<lane)) && recent)return false; // No extra frets.
    }
    return true;
  }
  // Sin buffer residual: la validez de un acorde se resuelve solo con keydowns
  // frescos/recientes dentro de la ventana actual. Se conserva por compatibilidad.
  function pendingChordInput(time,rising,held,sustained){ return false; }
  function emptyPress(time){
    const g=state.game;
    if(!songStarted(g)) return;
    // Input processing has already awarded each tail up to this timestamp.
    // Keep the remaining tails muted without releasing the physical frets.
    for(const index of g.activeSustains){
      const sustain=g.states[index];
      if(sustain.held)g.releasedSustains.set(index,(g.releasedSustains.get(index)||0)|sustain.held);
      sustain.held=0;
    }
    g.activeSustains.clear();
    g.overstrums++;
    breakStarPhrases(g,time);
    g.combo=0;g.streakValue=0;
    g.lastTier='MISS';g.missAt=time;g.lastError=0;g.lastTierAt=time;g.flashAt=time;
    rockMiss(g);
    notifyFeedback(g);
  }
  function noteNearby(time){
    const g=state.game,notes=state.song.notes,r=nearNoteRadius(),w=hitWindow();
    for(let i=Math.max(0,g.next-2);i<notes.length;i++){
      const n=notes[i],delta=n.time-time;
      if(delta>r)break;
      // A note already past its Good edge (but still inside the 150 ms MISS
      // guard) is not a valid target for this press: it must not turn an
      // accidental tap into an overstrum.
      if(delta>=-r&&delta>=-w&&g.states[i]&&g.states[i].result===0)return true;
    }
    return false;
  }
  function laneRecentlyHit(g,lane,noteTime){
    return lane>=0&&Number.isFinite(noteTime)&&g.lastLaneHitChartAt&&Math.abs(noteTime-g.lastLaneHitChartAt[lane])<SAME_LANE_CHART_GAP;
  }
  function markLaneHit(g,lane,noteTime){
    if(lane<0||!g.lastLaneHitChartAt||!Number.isFinite(noteTime))return;
    g.lastLaneHitChartAt[lane]=noteTime;
  }
  function hitAtAction(time,rising,openPressed,changed){
    const g=state.game, notes=state.song.notes;
    // Solo una pulsación nueva puede intentar acertar; nunca un keyup/hold previo.
    if(!(rising||openPressed))return;
    sweepMisses(time);
    if(g.failed)return;
    const held=g.held,sustained=sustainedMask(time),w=hitWindow(),spread=chordSpread();
    let best=-1,bestLane=-1,bestAbs=Infinity,bestPriority=-1;
    for(let i=g.next;i<notes.length;i++){
      const n=notes[i],s=g.states[i];
      if(n.time-time>w+spread)break;
      if(s.result!==0)continue;
      if(BattleSandbox.blocksNote(n))continue;
      const delta=time-n.time,abs=Math.abs(delta);
      if(n.kind==='chord'){
        const fresh=rising&n.mask&~s.hitMask;
        if(!fresh)continue;
        const inProgress=s.hitMask!==0;
        const chordAge=time-s.partialTime;
        const flexibleCompletion=state.settings.flexChords&&inProgress&&chordAge>=0&&chordAge<=FLEX_CHORD_WINDOW+1e-9;
        if(abs>w&&!flexibleCompletion)continue;
        const lane=Math.log2(fresh&-fresh);
        if(laneRecentlyHit(g,lane,n.time))continue;
        // A late flexible completion cannot steal an in-window note.
        const priority=abs>w?0:inProgress?2:1;
        if(priority>bestPriority||priority===bestPriority&&abs<bestAbs){
          best=i;bestLane=lane;bestAbs=abs;bestPriority=priority;
        }
        continue;
      }
      if(abs>w)continue;
      const lane=n.kind==='open'?5:n.lanes[0];
      if(laneRecentlyHit(g,lane,n.time))continue;
      const priority=1;
      if(noteCompletes(n,held,rising,openPressed,changed,sustained,time,g)&&
         (priority>bestPriority||priority===bestPriority&&abs<bestAbs)){
        best=i;bestLane=-1;bestAbs=abs;bestPriority=priority;
      }
    }
    if(best<0){
      if(rising||noteNearby(time))emptyPress(time);
      return;
    }
    // Settle only notes fully outside both the symmetric hit window and the
    // delayed-handler guard. A retried/queued event can still reach a note
    // whose Good edge just passed.
    for(let i=g.next;i<best;i++){
      const n=notes[i],guard=w+(n.kind==='chord'?spread:0)+MISS_GUARD;
      if(g.states[i].result===0 && time-n.time>guard)settleNote(i,false,n.time+w);
    }
    if(!g.failed){
      if(bestLane>=0){
        markLaneHit(g,bestLane,notes[best].time);
        strikeChordLane(best,bestLane,time);
      }else{
        const n=notes[best];
        const lane=n.kind==='open'?5:n.lanes[0];
        markLaneHit(g,lane,n.time);
        settleNote(best,true,time);
      }
    }
    // Nunca avanzar por encima de una nota sin resolver: sweepMisses() sólo
    // camina hacia adelante, así que saltarla la dejaría sin golpe y sin Miss.
    while(g.next<notes.length&&g.states[g.next].result!==0)g.next++;
  }
  function awardSustain(g,n,lane,from,to){
    if(to<=from)return;
    g.score+=25*(state.song.tempo.secondsToTick(to)-state.song.tempo.secondsToTick(from))/state.song.resolution*multiplier(g);
  }
  // nextHeld/nextOpen describe the key state AFTER the input event being processed.
  // Frames only pass null, but key events pass their post-event state so a release
  // is detected at the event timestamp instead of one animation frame later.
  function updateSustains(time,nextHeld=null,nextOpen=null){
    const g=state.game,notes=state.song.notes;
    if(g.lastTime< -1e8){g.lastTime=time;return;}
    if(time<=g.lastTime)return;
    // Power depletes by beats, not FPS or wall-clock seconds: one full bar
    // lasts 32 beats, so a tempo change also changes its drain in real time.
    if(g.powerActive){
      const beats=Math.max(0,state.song.tempo.secondsToTick(time)-state.song.tempo.secondsToTick(g.lastTime))/state.song.resolution;
      g.power=Math.max(0,g.power-beats/32);
      if(g.power<=0){
        g.powerActive=false;Sfx.play('powerDown');
        if(typeof StarPowerAudio!=='undefined')StarPowerAudio.setActive(false);
      }
    }
    const heldMask=nextHeld===null?g.held:nextHeld;
    const openMask=nextOpen===null?g.openHeld:nextOpen;
    for(const i of g.activeSustains){
      const s=g.states[i];if((s.result!==1&&!(notes[i].kind==='chord'&&s.hitMask))||!s.held){g.activeSustains.delete(i);continue;}
      const n=notes[i];
      for(let lane=0;lane<6;lane++){
        const bit=1<<lane;if(!(s.held&bit))continue;
        // Sustains cannot be reacquired after release.
        const stillDown=lane===5?(openMask||heldMask!==0):(heldMask&bit)!==0;
        if(!stillDown){
          const tail=n.ends[lane];
          if(tail-time<=SUSTAIN_RELEASE_GRACE){
            // Released in the final 25 ms: grant the remainder instead of
            // punishing a human release that lands just before the chart end.
            awardSustain(g,n,lane,Math.max(g.lastTime,n.time),tail);
            s.held&=~bit;continue;
          }
          // Keep the points actually held up to the release event, but its
          // remaining tail stays on the highway as a muted/gray afterimage.
          awardSustain(g,n,lane,Math.max(g.lastTime,n.time),time);
          if(tail>time){
            const before=g.releasedSustains.get(i)||0;
            g.releasedSustains.set(i,before|bit);
          }
          s.held&=~bit;continue;
        }
        awardSustain(g,n,lane,Math.max(g.lastTime,n.time),Math.min(time,n.ends[lane]));
        if(time>=n.ends[lane])s.held&=~bit;
      }
      if(!s.held)g.activeSustains.delete(i);
    }
    g.lastTime=time;
  }
  // Public compatibility wrapper: judges a single input right now, using the
  // event's own timeStamp. Keyboard/gamepad go through queueInput() + drain.
  function playKeyEvent(ev,down){
    const stamp=inputEventStamp(ev);
    if(stamp===null||!Number.isFinite(stamp))return;
    playKeyEventAtStamp(ev,down,stamp);
  }
  function playKeyEventAtStamp(ev,down,stamp){
    if(!state.playing||state.paused||!state.game)return;
    // inputSongTimeAtPerformance applies audioMs once (shared origin) and then
    // inputMs once. visualMs never participates in judgement.
    processInputEvent(ev,down,judgementTimeAtStamp(stamp),stamp);
  }
  function judgementTimeAtStamp(stamp){
    return typeof inputSongTimeAtPerformance==='function'
      ?inputSongTimeAtPerformance(stamp):getSongTime();
  }
  function playControlInputAtStamp(ev,down,stamp){
    const g=state.game,control=ev.control,time=judgementTimeAtStamp(stamp);
    if(control==='star'){activateStarPower(ev,time);return;}
    const isOpen=control==='open';
    if(isOpen&&!g.openNotesEnabled)return;
    const slot=isOpen?5:control,bit=1<<slot;
    if(down)g.touchHeld|=bit;
    else g.touchHeld&=~bit;
    applyFretInput(g,isOpen?-1:slot,isOpen,down,down||g.downCodes.has(state.keys[slot]),time);
  }
  function processInputEvent(ev,down,time,stamp){
    // If this run excludes open notes, the open key is inert and cannot
    // accidentally complete a held chord.
    if(isStarKey(ev.code)){
      if(down&&!ev.repeat)activateStarPower(ev,time);
      ignorePress('poder estrella',ev,down,time);
      return;
    }
    const lane=fretForKey(ev.code),isOpen=state.game.openNotesEnabled&&isOpenKey(ev.code);
    if(lane<0&&!isOpen){ignorePress('tecla no asignada',ev,down,time);return;}
    if(down&&ev.repeat){ignorePress('auto-repetición',ev,down,time);return;}
    const g=state.game;
    // The original physical instant is used for judgement, sustains and log;
    // the handler's execution moment is only diagnostic. lastInput is refreshed
    // for every event; lastHit is written only when a note is actually hit.
    if(down){
      // One clean edge per physical code. Do not suppress distinct fast
      // keydowns by their AudioContext timestamp: ctx.currentTime advances in
      // render quanta (~2.7 ms) and two real taps can share the same value.
      if(g.downCodes&&g.downCodes.has(ev.code)){ignorePress('ya apretada',ev,down,time);return;}
      if(g.downCodes)g.downCodes.add(ev.code);
    }else if(g.downCodes)g.downCodes.delete(ev.code);
    if(BattleSandbox.active){BattleSandbox.tick(time);if(BattleSandbox.brokenPress(lane,down,time,ev.repeat)){if(lane>=0)g.held&=~(1<<lane);ignorePress('consumida por Batalla',ev,down,time);return;}}
    const touchOwnsControl=Boolean(g.touchHeld&(1<<(isOpen?5:lane)));
    if(!applyFretInput(g,lane,isOpen,down,down||touchOwnsControl,time))
      ignorePress('ya apretada',ev,down,time);
  }
  function applyFretInput(g,lane,isOpen,down,heldBySource,time){
    const bit=isOpen?0:1<<lane;
    const newHeld=heldBySource?g.held|bit:g.held&~bit;
    const newOpen=isOpen?heldBySource:g.openHeld;
    if(newHeld===g.held&&newOpen===g.openHeld)return false;
    // Integrate tails at the original event time before changing the aggregate hold.
    updateSustains(time,newHeld,newOpen);
    g.held=newHeld;g.openHeld=newOpen;
    const rising=down&&lane>=0?1<<lane:0;
    const openPressed=down&&isOpen;
    if(down){
      // Cada pulsación es fresca e independiente: se registra para ESTA
      // evaluación y se invalida inmediatamente después (una pulsación = 1 nota).
      if(lane>=0)g.pressAt[lane]=time;
      hitAtAction(time,rising,openPressed,true);
      if(lane>=0)g.pressAt[lane]=-Infinity;
    }else{
      // Soltar una tecla nunca puede acertar notas ni reutilizar pulsaciones.
      if(lane>=0)g.pressAt[lane]=-Infinity;
    }
    if(g.failed)endSong(true);
    return true;
  }
  function tickGameplay(){
    if(!state.playing||state.paused)return;
    // An interrupted AudioContext freezes its clock; judging against a running
    // performance.now() would silently miss every note until the player came
    // back. Pause the run instead (the statechange listener does the same).
    const audio=state.audioCtx;
    if(audio&&audio.state&&audio.state!=='running'){
      if(typeof pauseSong==='function')pauseSong();
      return;
    }
    // Display-only FPS sample for the timing overlay. Never used for judgement.
    const framePerf=typeof performanceTimeNow==='function'?performanceTimeNow():performance.now();
    if(Number.isFinite(state.timingFrameAt)){
      const dt=framePerf-state.timingFrameAt;
      if(dt>0&&dt<1000){
        const fps=1000/dt;
        state.timingFps=Number.isFinite(state.timingFps)?state.timingFps*.9+fps*.1:fps;
      }
    }
    state.timingFrameAt=framePerf;
    if(typeof sampleGraphicsQuality==='function')sampleGraphicsQuality(framePerf);
    // Two domains, sampled once per frame: `time` is the authoritative audio
    // clock used by every judgement/miss/sustain decision; `visualTime` is a
    // display-only projection that never affects gameplay.
    const time=getSongTime();
    // Inputs first: a keydown/keyup is judged with its original timestamp
    // before the miss sweep can declare its note lost.
    drainInputQueue();
    updateSustains(time);
    if(typeof StarPowerAudio!=='undefined')StarPowerAudio.tick();
    if(BattleSandbox.active)BattleSandbox.tick(time);
    sweepMisses(time);
    if(state.game.failed){endSong(true);return;}
    const length=Math.max(state.buffer.duration-state.song.offsetSec-state.settings.audioMs/1000,
      state.song.duration+1);
    if(time>length+.10){endSong(false);return;}
    // Multiplayer still judges against audio in background tabs. There is
    // no visible canvas or HUD to repaint until the tab is foreground again.
    if(typeof document!=='undefined'&&document.hidden)return;
    const visualTime=typeof visualSongTime==='function'?visualSongTime(time):time;
    // drawGame applies visualMs itself through projectVisualTime(); the
    // interpolated clock only smooths audio quanta, it never judges a note.
    drawGame(visualTime);
    // HUD text/CSS doesn't need 60 updates a second. This also prevents the
    // animated power bar from competing with canvas on dense chord sections.
    // Audio and judgement are deliberately NOT throttled.
    const clockSeconds=framePerf/1000;
    if(clockSeconds-state.lastUiTime>=.05){
      updateHud(time,visualTime);
      state.lastUiTime=clockSeconds;
    }
  }
  function applyI18nJudgement(){}
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nJudgement);
