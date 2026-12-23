'use strict';
// FRETLINE · calibration.js — classic script, shared global lexical scope.
  // ========================= GUIED CALIBRATION =========================
  // Three independent compensations, each with ONE clear job:
  //   input  → settings.inputMs   (your keyboard / controller latency)
  //   visual → settings.visualMs  (where notes are drawn; never judged)
  //   audio  → settings.audioMs   (chart vs music fine tune; 0 is normal)
  // Output latency is measured automatically by clock.js, so a normal player
  // already lands near 0 ms. Calibration only measures what is left over.
  // The metronome is scheduled ONCE per step; adjusting never restarts it.
  const CALIBRATION_BEAT_SECONDS=.5;
  const CALIBRATION_BEATS=8;
  const CALIBRATION_LOOP_SECONDS=CALIBRATION_BEATS*CALIBRATION_BEAT_SECONDS;
  const CALIBRATION_TAPS=12;
  const CALIBRATION_WARMUP=2;
  const CALIBRATION_STEP_MS=5;
  const CALIBRATION_PHASES=['input','visual','audio'];
  // Sync Calibration: a two-measurement flow (audio → video) with an intro and
  // a summary. It coexists with the legacy single-phase console above so the
  // dedicated gamepad measurement keeps working on its own.
  const SYNC_CALIBRATION_STEPS=['intro','audio','video','summary'];
  const SYNC_CALIBRATION_TARGET=8;
  const SYNC_CALIBRATION_WARMUP=2;
  const SYNC_CALIBRATION_MAX_TAPS=SYNC_CALIBRATION_TARGET+SYNC_CALIBRATION_WARMUP+8;
  const SYNC_CALIBRATION_OUTLIER_SECONDS=.18;
  const SYNC_CALIBRATION_LEAD_SECONDS=.35;
  // Los textos viven en js/lang/*.js. Los autotests cargan este módulo sin i18n.
  function calText(key,vars){return typeof I18n!=='undefined'?I18n.t(key,vars):key;}
  const CALIBRATION_PHASE_INFO={
    input:{label:'cal.input',title:'cal.title1',description:'cal.desc.input',scope:'cal.scope.input',hint:'cal.hint.input',ready:'cal.ready.input'},
    visual:{label:'cal.visual',title:'cal.title2',description:'cal.desc.visual',scope:'cal.scope.visual',hint:'cal.hint.visual',ready:'cal.ready.visual'},
    audio:{label:'cal.audio',title:'cal.title3',description:'cal.desc.audio',scope:'cal.scope.audio',hint:'cal.hint.audio',ready:'cal.ready.audio'}
  };
  function calibrationInfo(phase){
    const i=CALIBRATION_PHASE_INFO[phase]||CALIBRATION_PHASE_INFO.input;
    return {label:calText(i.label),title:calText(i.title),description:calText(i.description),
      scope:calText(i.scope),hint:calText(i.hint),ready:calText(i.ready)};
  }
  function calibrationTargetKey(phase){
    return phase==='visual'?'visualMs':phase==='input'?'inputMs':'audioMs';
  }
  function calibrationPhaseLabel(phase){
    return calText((CALIBRATION_PHASE_INFO[phase]||CALIBRATION_PHASE_INFO.input).label);
  }
  function calibrationStepText(cal){
    if(!cal)return calText('cal.stepSingle',{phase:calibrationPhaseLabel('input')});
    const index=CALIBRATION_PHASES.indexOf(cal.phase);
    return cal.chain
      ?calText('cal.step',{n:index+1,total:CALIBRATION_PHASES.length,phase:calibrationPhaseLabel(cal.phase)})
      :calText('cal.stepSingle',{phase:calibrationPhaseLabel(cal.phase)});
  }
  function syncCalibrationInfo(step){
    if(step==='audio')return {
      title:calText('cal.sync.audioTitle'),description:calText('cal.sync.audioDescription'),
      hint:calText('cal.sync.audioHint')
    };
    if(step==='video')return {
      title:calText('cal.sync.videoTitle'),description:calText('cal.sync.videoDescription'),
      hint:calText('cal.sync.videoHint')
    };
    if(step==='summary')return {
      title:calText('cal.sync.summaryTitle'),description:calText('cal.sync.summaryDescription'),
      hint:calText('cal.sync.summaryHint')
    };
    return {
      title:calText('cal.sync.introTitle'),description:calText('cal.sync.introDescription'),
      hint:calText('cal.sync.introHint')
    };
  }
  function syncCalibrationOffsetText(value){
    const n=Math.round(Number(value)||0);
    return (n>0?'+':'')+n+' ms';
  }
  function syncCalibrationPerformanceNow(){
    return typeof performance!=='undefined'&&performance&&typeof performance.now==='function'
      ?performance.now():Date.now();
  }
  function syncCalibrationTapKeys(){
    const keys=state&&Array.isArray(state.keys)?state.keys.slice(0,6).map(key=>{
      if(typeof keyLabel==='function')return keyLabel(key);
      return key;
    }):[];
    keys.push(calText('keybind.space'));
    return [...new Set(keys)].join(' / ');
  }
  // The bar is driven by the audible clock: with 0 ms it crosses exactly when
  // the click is heard. Only the phase being edited previews its own offset.
  function calibrationShiftMs(cal){
    if(!cal||cal.phase==='input')return 0;
    const own=cal.offsetMs;
    const other=cal.phase==='visual'?(state.settings.audioMs||0):(state.settings.visualMs||0);
    return own+other;
  }
  function makeClickTrack(ctx){
    const sr=ctx.sampleRate,length=Math.round(CALIBRATION_LOOP_SECONDS*sr);
    const buffer=ctx.createBuffer(1,length,sr),out=buffer.getChannelData(0);
    for(let k=0;k<CALIBRATION_BEATS;k++){
      const at=Math.round(k*CALIBRATION_BEAT_SECONDS*sr);
      for(let i=0;i<Math.min(.055*sr,length-at);i++){
        const t=i/sr,env=Math.exp(-t*95);
        out[at+i]+=env*(Math.sin(2*Math.PI*1350*t)*.43+Math.sin(2*Math.PI*2100*t)*.21);
      }
    }
    return buffer;
  }
  // 0.5 means the bar is exactly on the centre line.
  function calibrationBeatPhase(elapsed,shiftMs){
    const cycle=((elapsed-shiftMs/1000+.25)%CALIBRATION_BEAT_SECONDS+CALIBRATION_BEAT_SECONDS)%CALIBRATION_BEAT_SECONDS;
    return cycle/CALIBRATION_BEAT_SECONDS;
  }
  let lastCalMessageKey='',lastCalMessageVars=null;
  function updateCalibrationUI(messageKey,vars){
    const c=state.cal;if(!c)return;
    const v=c.offsetMs;
    $('calCount').textContent=(v>0?'+':'')+v+' ms';
    const progress=$('calProgress');
    if(progress){
      progress.hidden=c.phase!=='input';
      if(c.phase==='input'){
        progress.textContent=calText('cal.progress',{n:(c.taps||[]).length,total:CALIBRATION_TAPS,valid:(c.accepted||[]).length});
      }
    }
    if(messageKey!=null){lastCalMessageKey=messageKey;lastCalMessageVars=vars||null;}
    if(lastCalMessageKey)$('calMessage').textContent=calText(lastCalMessageKey,lastCalMessageVars);
  }
  async function startCalibration(phase='input',chain=false){
    await ensureAudio();
    openCalibration(phase,chain);
  }
  // Synchronous setup, split from startCalibration so it can be tested without
  // waiting for the audio-context microtask.
  function openCalibration(phase='input',chain=false){
    if(!CALIBRATION_PHASES.includes(phase))phase='input';
    const syncRoot=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncCal'):null;
    if(syncRoot)syncRoot.hidden=true;
    const legacyRoot=typeof document!=='undefined'&&document.getElementById?document.getElementById('calShell'):null;
    if(legacyRoot)legacyRoot.hidden=false;
    if(state.playing&&!state.paused)pauseSong();
    stopSongSource();state.playing=false;state.paused=false;
    settings(false);stopCalibrationSource();
    const ctx=state.audioCtx;
    const target=calibrationTargetKey(phase);
    const initialMs=clamp(Math.round(state.settings[target]||0),-1000,1000);
    const cal={phase,chain:!!chain,target,initialMs,offsetMs:initialMs,result:false,
      startedAt:ctx.currentTime+.35,source:null,taps:[],accepted:[],discarded:0};
    state.cal=cal;
    const source=ctx.createBufferSource();
    source.buffer=makeClickTrack(ctx);
    source.loop=true;
    source.connect(state.songBus);
    source.start(cal.startedAt);
    cal.source=source;
    const info=calibrationInfo(phase);
    $('calStep').textContent=calibrationStepText(cal);
    $('calTitle').textContent=info.title;
    $('calDescription').textContent=info.description;
    $('calScope').textContent=info.scope;
    $('calHint').textContent=info.hint;
    updateCalibrationUI(phase==='input'?'cal.startInput':'cal.startAdjust');
    refreshPortraitCalibrationControls();
    $('calAccept').textContent=calText(chain&&phase!=='audio'?'cal.saveContinue':'cal.save');
    $('calAccept').hidden=false;
    $('calRetry').hidden=false;
    $('tapDots').replaceChildren();
    if(phase==='input')for(let i=0;i<CALIBRATION_TAPS;i++){
      const dot=document.createElement('i');$('tapDots').append(dot);
    }
    const stepList=$('calSteps');
    if(stepList&&stepList.querySelectorAll){
      stepList.querySelectorAll('li').forEach(li=>{
        const itemPhase=li.dataset&&li.dataset.phase;
        const index=CALIBRATION_PHASES.indexOf(itemPhase),current=CALIBRATION_PHASES.indexOf(phase);
        li.classList.toggle('active',itemPhase===phase);
        li.classList.toggle('done',chain&&index>=0&&index<current);
      });
    }
    screen('calibration');
  }
  function adjustCalibrationOffset(deltaMs){
    const c=state.cal;if(!c||c.phase==='input')return;
    c.offsetMs=clamp(Math.round(c.offsetMs+deltaMs),-1000,1000);
    updateCalibrationUI('cal.adjusted',{phase:calibrationPhaseLabel(c.phase),value:(c.offsetMs>0?'+':'')+c.offsetMs,hint:calibrationInfo(c.phase).hint});
  }
  function setCalibrationZero(){
    const c=state.cal;if(!c||c.phase==='input')return;
    c.offsetMs=0;
    updateCalibrationUI('cal.zeroMessage',{phase:calibrationPhaseLabel(c.phase)});
  }
  // Physical taps are timestamped by the browser and projected onto the same
  // audible timeline as the click. No ctx.currentTime is read in the handler.
  function registerInputCalibrationTap(stamp){
    const c=state.cal;if(!c||c.result||c.phase!=='input')return;
    const time=typeof audibleTimeAtPerformance==='function'
      ?audibleTimeAtPerformance(stamp)
      :(state.audioCtx?state.audioCtx.currentTime:0);
    const elapsed=time-c.startedAt;
    if(elapsed<-.05||c.taps.length>=CALIBRATION_TAPS)return;
    const nearest=Math.round(elapsed/CALIBRATION_BEAT_SECONDS);
    const err=time-(c.startedAt+nearest*CALIBRATION_BEAT_SECONDS);
    c.taps.push(err);
    if(c.taps.length<=CALIBRATION_WARMUP){
      c.discarded++;
      updateCalibrationUI('cal.warmup');
      return;
    }
    if(Math.abs(err)>.16){
      c.discarded++;
      updateCalibrationUI('cal.outOfRange',{n:(err*1000).toFixed(0)});
      return;
    }
    c.accepted.push(err);
    c.offsetMs=clamp(Math.round(median(c.accepted)*1000),-1000,1000);
    [...$('tapDots').children].forEach((el,i)=>el.classList.toggle('on',i<c.accepted.length));
    updateCalibrationUI('cal.tapSummary',{n:c.accepted.length,ms:(c.offsetMs>0?'+':'')+c.offsetMs,ready:calibrationInfo('input').ready});
  }
  function acceptCalibration(){
    const c=state.cal;if(!c)return;
    c.result=true; // a click plus Enter must never apply twice
    // Each compensation owns exactly one setting. Never mix them.
    state.settings[c.target]=clamp(Math.round(c.offsetMs),-1000,1000);
    stopCalibrationSource();
    state.cal=null;
    refreshSettings();savePreferences();
    if(c.chain){
      const next=CALIBRATION_PHASES[CALIBRATION_PHASES.indexOf(c.phase)+1];
      if(next){openCalibration(next,true);return;}
    }
    screen('start');
    setLoadStatus(calText('cal.saved'));
  }
  // ========================= SYNC CALIBRATION =========================
  // Two measurements with a single clear promise each:
  //   audio → tap along with a metronome you hear.
  //   video → tap when the ball touches the line you see (no sound).
  // Both reuse the same outlier rejection and median as the gamepad step.
  let lastSyncMessageKey='',lastSyncMessageVars=null;
  function syncCalibrationLightTheme(){
    return typeof document!=='undefined'&&document.documentElement&&
      document.documentElement.dataset&&document.documentElement.dataset.theme==='light';
  }
  function syncText(id,text){
    if(typeof document==='undefined'||!document.getElementById)return;
    const el=document.getElementById(id);
    if(el)el.textContent=text;
  }
  function syncHidden(id,hidden){
    if(typeof document==='undefined'||!document.getElementById)return;
    const el=document.getElementById(id);
    if(el)el.hidden=!!hidden;
  }
  function updateSyncCalibrationUI(messageKey,vars){
    const cal=state.cal;if(!cal||cal.mode!=='sync')return;
    const step=cal.step,info=syncCalibrationInfo(step);
    const progressVisible=step==='audio'||step==='video';
    syncText('syncTitle',info.title);
    syncText('syncDescription',info.description);
    syncText('syncHint',info.hint);
    syncText('syncAudioOffset',syncCalibrationOffsetText(cal.audioMs));
    syncText('syncVideoOffset',syncCalibrationOffsetText(cal.videoMs));
    const list=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncSteps'):null;
    if(list&&list.querySelectorAll){
      list.querySelectorAll('li').forEach(li=>{
        const itemStep=li.dataset&&li.dataset.syncStep;
        const index=SYNC_CALIBRATION_STEPS.indexOf(itemStep);
        const current=SYNC_CALIBRATION_STEPS.indexOf(step);
        li.classList.toggle('active',itemStep===step);
        li.classList.toggle('done',index>=0&&index<current);
      });
    }
    const progress=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncProgress'):null;
    if(progress){
      progress.hidden=!progressVisible;
      progress.max=SYNC_CALIBRATION_TARGET;
      progress.value=cal.accepted.length;
    }
    const progressText=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncProgressText'):null;
    if(progressText){
      progressText.hidden=!progressVisible;
      progressText.textContent=calText('cal.sync.progress',{n:cal.accepted.length,total:SYNC_CALIBRATION_TARGET});
    }
    const keys=syncCalibrationTapKeys();
    syncText('syncTapKeys',calText('cal.sync.tapKeys',{keys}));
    const tap=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncTap'):null;
    if(tap&&tap.setAttribute)tap.setAttribute('aria-label',calText('cal.sync.tapAria',{keys}));
    const back=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncBack'):null;
    if(back)back.textContent=calText(step==='intro'?'cal.sync.cancel':'cal.sync.back');
    const skip=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncSkip'):null;
    if(skip)skip.textContent=calText(step==='audio'?'cal.sync.skipAudio':'cal.sync.skipVideo');
    const test=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncTest'):null;
    if(test)test.textContent=calText(cal.previewing?'cal.sync.stopTest':'cal.sync.test');
    syncHidden('syncStart',step!=='intro');
    syncHidden('syncTap',!progressVisible);
    syncHidden('syncSkip',!progressVisible);
    syncHidden('syncBack',step==='summary');
    syncHidden('syncSave',step!=='summary');
    syncHidden('syncTest',step!=='summary');
    syncHidden('syncRedo',step!=='summary');
    syncHidden('syncSummary',step!=='summary');
    syncHidden('syncPreviewBadge',!(step==='summary'&&cal.previewing));
    if(messageKey!=null){lastSyncMessageKey=messageKey;lastSyncMessageVars=vars||null;}
    syncText('syncMessage',lastSyncMessageKey?calText(lastSyncMessageKey,lastSyncMessageVars):'');
  }
  function setSyncCalibrationStep(step){
    const cal=state.cal;if(!cal||cal.mode!=='sync')return;
    if(!SYNC_CALIBRATION_STEPS.includes(step))step='intro';
    stopCalibrationSource();
    cal.previewing=false;
    cal.step=step;
    cal.taps=[];cal.accepted=[];cal.discarded=0;
    let messageKey='cal.sync.introMessage';
    if(step==='audio'){
      const ctx=state.audioCtx;
      if(ctx){
        cal.startedAt=ctx.currentTime+SYNC_CALIBRATION_LEAD_SECONDS;
        const source=ctx.createBufferSource();
        source.buffer=makeClickTrack(ctx);
        source.loop=true;
        source.connect(state.songBus);
        source.start(cal.startedAt);
        cal.source=source;
      }
      messageKey='cal.sync.audioStart';
    }else if(step==='video'){
      cal.videoStartPerf=syncCalibrationPerformanceNow()+SYNC_CALIBRATION_LEAD_SECONDS*1000;
      messageKey='cal.sync.videoStart';
    }else if(step==='summary'){
      messageKey='cal.sync.summaryMessage';
    }
    updateSyncCalibrationUI(messageKey);
  }
  function openSyncCalibration(step='intro',options){
    options=options||{};
    if(!SYNC_CALIBRATION_STEPS.includes(step))step='intro';
    const preset=options.preset==='audio'||options.preset==='video'?options.preset:null;
    if(preset==='audio'&&step==='intro')step='audio';
    if(preset==='video'&&step==='intro')step='video';
    if(state.playing&&!state.paused&&typeof pauseSong==='function')pauseSong();
    if(typeof stopSongSource==='function')stopSongSource();
    state.playing=false;state.paused=false;
    if(typeof settings==='function')settings(false);
    stopCalibrationSource();
    const audioMs=clamp(Math.round(Number.isFinite(options.audioMs)?options.audioMs:(state.settings.audioMs||0)),-1000,1000);
    const videoMs=clamp(Math.round(Number.isFinite(options.videoMs)?options.videoMs:(state.settings.visualMs||0)),-1000,1000);
    const cal={mode:'sync',step:'intro',preset,audioMs,videoMs,source:null,
      taps:[],accepted:[],discarded:0,result:false,startedAt:0,videoStartPerf:0,
      previewing:false,previewStartedAt:0};
    state.cal=cal;
    lastSyncMessageKey='';lastSyncMessageVars=null;
    const syncRoot=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncCal'):null;
    if(syncRoot)syncRoot.hidden=false;
    const legacyRoot=typeof document!=='undefined'&&document.getElementById?document.getElementById('calShell'):null;
    if(legacyRoot)legacyRoot.hidden=true;
    refreshPortraitCalibrationControls();
    setSyncCalibrationStep(step);
    screen('calibration');
  }
  async function startSyncCalibration(step='intro',options){
    await ensureAudio();
    openSyncCalibration(step,options);
  }
  function advanceSyncCalibration(){
    const cal=state.cal;if(!cal||cal.mode!=='sync')return;
    if(cal.step==='intro'){setSyncCalibrationStep('audio');return;}
    if(cal.step==='audio'){
      setSyncCalibrationStep(cal.preset==='audio'?'summary':'video');
      return;
    }
    if(cal.step==='video')setSyncCalibrationStep('summary');
  }
  function registerSyncCalibrationTap(stamp){
    const cal=state.cal;if(!cal||cal.mode!=='sync'||cal.result)return;
    if(cal.step!=='audio'&&cal.step!=='video')return;
    if(cal.taps.length>=SYNC_CALIBRATION_MAX_TAPS)return;
    let error;
    if(cal.step==='audio'){
      if(typeof audibleTimeAtPerformance!=='function')return;
      const time=audibleTimeAtPerformance(stamp);
      const elapsed=time-cal.startedAt;
      if(elapsed<-.08)return;
      const nearest=Math.round(elapsed/CALIBRATION_BEAT_SECONDS);
      error=time-(cal.startedAt+nearest*CALIBRATION_BEAT_SECONDS);
    }else{
      const now=syncCalibrationPerformanceNow();
      const raw=Number.isFinite(stamp)?stamp:now;
      const tapTime=Math.abs(raw-now)<=60000?raw:now;
      const elapsed=(tapTime-cal.videoStartPerf)/1000;
      if(elapsed<-.08)return;
      const nearest=Math.round(elapsed/CALIBRATION_BEAT_SECONDS);
      error=elapsed-nearest*CALIBRATION_BEAT_SECONDS;
    }
    cal.taps.push(error);
    if(cal.taps.length<=SYNC_CALIBRATION_WARMUP){
      cal.discarded++;
      updateSyncCalibrationUI('cal.sync.warmup');
      return;
    }
    if(Math.abs(error)>SYNC_CALIBRATION_OUTLIER_SECONDS){
      cal.discarded++;
      updateSyncCalibrationUI('cal.sync.outOfRange',{n:(error*1000).toFixed(0)});
      return;
    }
    cal.accepted.push(error);
    const measured=Math.round(median(cal.accepted)*1000);
    if(cal.step==='audio')cal.audioMs=clamp(measured,-1000,1000);
    else cal.videoMs=clamp(-measured,-1000,1000);
    updateSyncCalibrationUI('cal.sync.tapSummary',{
      n:cal.accepted.length,
      ms:syncCalibrationOffsetText(cal.step==='audio'?cal.audioMs:cal.videoMs)
    });
    if(cal.accepted.length>=SYNC_CALIBRATION_TARGET)advanceSyncCalibration();
  }
  function skipSyncCalibrationStep(){
    const cal=state.cal;if(!cal||cal.mode!=='sync')return;
    if(cal.step==='audio')setSyncCalibrationStep(cal.preset==='audio'?'summary':'video');
    else if(cal.step==='video')setSyncCalibrationStep('summary');
    else return;
    updateSyncCalibrationUI('cal.sync.skipped');
  }
  function backSyncCalibrationStep(){
    const cal=state.cal;if(!cal||cal.mode!=='sync')return;
    if(cal.step==='summary')setSyncCalibrationStep(cal.preset==='audio'?'audio':'video');
    else if(cal.step==='video')setSyncCalibrationStep('audio');
    else if(cal.step==='audio')setSyncCalibrationStep('intro');
    else closeSyncCalibration();
  }
  function closeSyncCalibration(){
    stopCalibrationSource();
    if(state.cal&&state.cal.mode==='sync')state.cal=null;
    screen('start');
  }
  function saveSyncCalibration(){
    const cal=state.cal;if(!cal||cal.mode!=='sync'||cal.result)return;
    cal.result=true;
    if(cal.preset!=='video')state.settings.audioMs=clamp(Math.round(cal.audioMs),-1000,1000);
    if(cal.preset!=='audio')state.settings.visualMs=clamp(Math.round(cal.videoMs),-1000,1000);
    stopCalibrationSource();
    state.cal=null;
    refreshSettings();savePreferences();
    screen('start');
    setLoadStatus(calText('cal.sync.saved'));
  }
  function toggleSyncCalibrationPreview(){
    const cal=state.cal;if(!cal||cal.mode!=='sync'||cal.step!=='summary')return;
    if(cal.previewing){
      stopCalibrationSource();
      cal.previewing=false;
      updateSyncCalibrationUI('cal.sync.previewStopped');
      return;
    }
    const ctx=state.audioCtx;if(!ctx)return;
    cal.previewing=true;
    cal.previewStartedAt=ctx.currentTime+SYNC_CALIBRATION_LEAD_SECONDS;
    const source=ctx.createBufferSource();
    source.buffer=makeClickTrack(ctx);
    source.loop=true;
    source.connect(state.songBus);
    source.start(cal.previewStartedAt);
    cal.source=source;
    updateSyncCalibrationUI('cal.sync.previewMessage');
  }
  // Speaker with concentric rings. The rings breathe with the audible beat.
  function drawSyncSpeaker(c,cx,cy,scale,strength,light){
    c.save();c.translate(cx,cy);c.scale(scale,scale);
    for(let i=0;i<4;i++){
      const radius=54+i*29+strength*12;
      c.beginPath();c.arc(18,0,radius,-.86,.86);
      c.strokeStyle=`rgba(127,234,249,${(0.48-i*.085)*(0.28+strength*.72)})`;
      c.lineWidth=4-i*.65;c.lineCap='round';c.stroke();
    }
    c.fillStyle=light?'#2b2350':'#eafcff';
    c.beginPath();
    c.moveTo(-96,-22);c.lineTo(-60,-22);c.lineTo(-16,-60);c.lineTo(-16,60);
    c.lineTo(-60,22);c.lineTo(-96,22);c.closePath();c.fill();
    c.beginPath();c.arc(-108,0,8+strength*5,0,Math.PI*2);
    c.fillStyle=`rgba(255,209,102,${.25+strength*.75})`;c.fill();
    c.restore();
  }
  // White ball bouncing on the centre line. beatPos 0 = contact.
  function drawSyncBounce(c,w,h,beatPos,flash,light){
    const centre=h*.63,rise=h*.4,radius=Math.min(w,h)*.062;
    const t=beatPos/CALIBRATION_BEAT_SECONDS;
    const y=centre-rise*4*t*(1-t);
    if(flash>0){
      c.beginPath();c.arc(w/2,centre,radius*(2.4+flash*2.6),0,Math.PI*2);
      c.fillStyle=`rgba(255,209,102,${flash*.16})`;c.fill();
    }
    c.strokeStyle=light?'rgba(60,45,120,.34)':'rgba(177,163,227,.4)';
    c.lineWidth=3;c.lineCap='round';
    c.beginPath();c.moveTo(w*.12,centre);c.lineTo(w*.88,centre);c.stroke();
    c.save();
    c.shadowColor='#7feaf9';c.shadowBlur=16+flash*34;
    c.fillStyle='#ffffff';
    c.beginPath();c.arc(w/2,y,radius,0,Math.PI*2);c.fill();
    c.restore();
    c.strokeStyle=light?'rgba(36,31,59,.55)':'rgba(255,255,255,.75)';
    c.lineWidth=2;
    c.beginPath();c.arc(w/2,y,radius,0,Math.PI*2);c.stroke();
    if(flash>0){
      c.strokeStyle=`rgba(255,209,102,${.35+flash*.55})`;
      c.lineWidth=2+flash*3;
      c.beginPath();c.moveTo(w*.3,centre);c.lineTo(w*.7,centre);c.stroke();
    }
  }
  function drawSyncCalibrationPreview(c,w,h,cal,nowAudible,light){
    const elapsed=nowAudible-cal.previewStartedAt;
    // Same combined shift the legacy console previews: the audible chart tuning
    // plus the display tuning (videoMs already stores the visual compensation).
    const phase=calibrationBeatPhase(elapsed,cal.audioMs+cal.videoMs);
    const rel=(phase-.5)*2;
    const lift=Math.abs(rel);
    const centre=h*.63,rise=h*.4,radius=Math.min(w,h)*.062;
    const y=centre-rise*lift;
    const flash=Math.max(0,1-lift*7);
    c.strokeStyle=light?'rgba(60,45,120,.34)':'rgba(177,163,227,.4)';
    c.lineWidth=3;c.beginPath();c.moveTo(w*.12,centre);c.lineTo(w*.88,centre);c.stroke();
    c.save();c.shadowColor='#7feaf9';c.shadowBlur=16+flash*34;
    c.fillStyle='#ffffff';c.beginPath();c.arc(w*.7,y,radius,0,Math.PI*2);c.fill();c.restore();
    c.strokeStyle=light?'rgba(36,31,59,.55)':'rgba(255,255,255,.75)';
    c.lineWidth=2;c.beginPath();c.arc(w*.7,y,radius,0,Math.PI*2);c.stroke();
    drawSyncSpeaker(c,w*.24,h*.5,Math.min(w,h)/620,.35+flash*.65,light);
    if(flash>0){
      c.strokeStyle=`rgba(255,209,102,${.35+flash*.55})`;c.lineWidth=2+flash*3;
      c.beginPath();c.moveTo(w*.58,centre);c.lineTo(w*.82,centre);c.stroke();
    }
  }
  function drawSyncCalibration(){
    const canvas=typeof document!=='undefined'&&document.getElementById?document.getElementById('syncCanvas'):null;
    if(!canvas||typeof canvasSize!=='function')return;
    const view=canvasSize(canvas);if(!view||!view.c)return;
    const {c,w,h}=view;if(!w||!h)return;
    c.clearRect(0,0,w,h);
    const cal=state.cal,light=syncCalibrationLightTheme();
    const nowAudible=typeof audibleNow==='function'?audibleNow():(state.audioCtx?state.audioCtx.currentTime:0);
    const nowPerf=syncCalibrationPerformanceNow();
    if(cal.step==='audio'){
      const elapsed=nowAudible-cal.startedAt;
      const beatPos=((elapsed%CALIBRATION_BEAT_SECONDS)+CALIBRATION_BEAT_SECONDS)%CALIBRATION_BEAT_SECONDS;
      const strength=Math.max(0,1-beatPos/.24);
      drawSyncSpeaker(c,w*.5,h*.52,Math.min(w,h)/300,strength,light);
      return;
    }
    if(cal.step==='video'){
      const elapsed=(nowPerf-cal.videoStartPerf)/1000;
      const beatPos=((elapsed%CALIBRATION_BEAT_SECONDS)+CALIBRATION_BEAT_SECONDS)%CALIBRATION_BEAT_SECONDS;
      const distance=Math.min(beatPos,CALIBRATION_BEAT_SECONDS-beatPos);
      const flash=Math.max(0,1-distance/.12);
      drawSyncBounce(c,w,h,beatPos,flash,light);
      return;
    }
    if(cal.step==='summary'){
      if(cal.previewing)drawSyncCalibrationPreview(c,w,h,cal,nowAudible,light);
      else{
        drawSyncSpeaker(c,w*.3,h*.52,Math.min(w,h)/380,.18,light);
        drawSyncBounce(c,w*.72,h*.9,0,0,light);
      }
      return;
    }
    drawSyncSpeaker(c,w*.38,h*.52,Math.min(w,h)/360,.18,light);
    drawSyncBounce(c,w*.66,h*.86,0,.12,light);
  }
  function drawCalibration(){
    if(state.screen!=='calibration'||!state.cal)return;
    if(state.cal.mode==='sync'){drawSyncCalibration();return;}
    const {c,w,h}=canvasSize($('calCanvas')),cal=state.cal;
    const now=typeof audibleNow==='function'?audibleNow():state.audioCtx.currentTime;
    const elapsed=now-cal.startedAt;
    const u=calibrationBeatPhase(elapsed,calibrationShiftMs(cal));
    const centre=h*.5,travel=h*.66;
    const bg=c.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,'#121e38');bg.addColorStop(1,'#0c1427');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    c.strokeStyle='#7d96b6';c.lineWidth=2;
    c.beginPath();c.moveTo(w*.14,centre);c.lineTo(w*.86,centre);c.stroke();
    const y=centre+(u-.5)*travel;
    const flash=clamp(1-Math.abs(u-.5)*18,0,1);
    c.save();
    c.globalAlpha=.55+flash*.45;
    c.fillStyle=flash>.45?'#b6f7ff':'#79e7ff';
    c.shadowColor='#7feaf9';c.shadowBlur=12+flash*22;
    c.beginPath();c.roundRect(w*.24,y-9,w*.52,18,9);c.fill();
    c.restore();
    c.fillStyle='#aec1d5';c.font=`700 ${Math.min(w*.04,19)}px system-ui`;c.textAlign='center';
    c.fillText(calText('cal.canvasOffset',{phase:calibrationPhaseLabel(cal.phase),offset:(cal.offsetMs>0?'+':'')+cal.offsetMs}),w/2,h-30);
    c.font='13px system-ui';
    c.fillText(calText(cal.phase==='input'?'cal.canvasInputHint':'cal.canvasAdjustHint'),w/2,h-10);
  }
  function portraitCalibrationEnabled(){
    return typeof portraitViewport!=='undefined'&&portraitViewport?.matches;
  }
  function refreshPortraitCalibrationControls(){
    const portrait=Boolean(portraitCalibrationEnabled());
    $('calibration')?.toggleAttribute?.('data-portrait-calibration',portrait);
    $('calTap').hidden=!(portrait&&state.cal?.phase==='input');
  }
  function bindPortraitCalibrationTap(surface,register,{button=false,desktopClick}={}){
    if(!surface?.addEventListener)return;
    surface.addEventListener('pointerdown',ev=>{
      if(!portraitCalibrationEnabled()||state.screen!=='calibration'||ev.button!==0||
        !Number.isFinite(ev.timeStamp))return;
      ev.preventDefault();
      register(ev.timeStamp);
    });
    if(button)surface.addEventListener('click',ev=>{
      if(!portraitCalibrationEnabled()){desktopClick?.();return;}
      if(state.screen!=='calibration')return;
      // Pointer-capable browsers also dispatch click after pointerdown.
      // Keep keyboard/assistive activation and legacy browsers without Pointer Events.
      if((ev.detail===0||typeof window.PointerEvent!=='function')&&Number.isFinite(ev.timeStamp))
        register(ev.timeStamp);
    });
  }
  // Keyboard input lives in keyboard-events.js so there
  // is exactly one handler for calibration keys.
  if(typeof document!=='undefined'&&document.getElementById){
    const minus=document.getElementById('calOffsetMinus'),plus=document.getElementById('calOffsetPlus'),zero=document.getElementById('calZero');
    if(minus?.addEventListener)minus.addEventListener('click',()=>adjustCalibrationOffset(-CALIBRATION_STEP_MS));
    if(plus?.addEventListener)plus.addEventListener('click',()=>adjustCalibrationOffset(CALIBRATION_STEP_MS));
    if(zero?.addEventListener)zero.addEventListener('click',setCalibrationZero);
    const syncStart=document.getElementById('syncStart');
    if(syncStart?.addEventListener)syncStart.addEventListener('click',()=>{
      if(state.cal&&state.cal.mode==='sync'&&state.cal.step==='intro')setSyncCalibrationStep('audio');
    });
    const syncTap=document.getElementById('syncTap');
    bindPortraitCalibrationTap(syncTap,registerSyncCalibrationTap,{
      button:true,desktopClick:()=>registerSyncCalibrationTap(syncCalibrationPerformanceNow())
    });
    bindPortraitCalibrationTap(document.getElementById('calTap'),registerInputCalibrationTap,{button:true});
    bindPortraitCalibrationTap(document.getElementById('calCanvas'),registerInputCalibrationTap);
    if(typeof portraitViewport!=='undefined')
      portraitViewport?.addEventListener('change',refreshPortraitCalibrationControls);
    const syncStage=document.getElementById('syncCanvas');
    if(syncStage?.addEventListener)syncStage.addEventListener('pointerdown',ev=>{
      if(ev&&ev.preventDefault)ev.preventDefault();
      registerSyncCalibrationTap(Number.isFinite(ev&&ev.timeStamp)?ev.timeStamp:syncCalibrationPerformanceNow());
    });
    const syncSkip=document.getElementById('syncSkip');
    if(syncSkip?.addEventListener)syncSkip.addEventListener('click',skipSyncCalibrationStep);
    const syncBack=document.getElementById('syncBack');
    if(syncBack?.addEventListener)syncBack.addEventListener('click',backSyncCalibrationStep);
    const syncSave=document.getElementById('syncSave');
    if(syncSave?.addEventListener)syncSave.addEventListener('click',saveSyncCalibration);
    const syncTest=document.getElementById('syncTest');
    if(syncTest?.addEventListener)syncTest.addEventListener('click',toggleSyncCalibrationPreview);
    const syncRedo=document.getElementById('syncRedo');
    if(syncRedo?.addEventListener)syncRedo.addEventListener('click',()=>{
      const cal=state.cal;if(!cal||cal.mode!=='sync')return;
      if(cal.preset==='video')startSyncCalibration('video',{preset:'video'});
      else startSyncCalibration('audio',{preset:cal.preset||null});
    });
  }
  function applyI18nCalibration(){
    const c=state.cal;if(!c)return;
    if(c.mode==='sync'){updateSyncCalibrationUI();return;}
    const info=calibrationInfo(c.phase);
    $('calStep').textContent=calibrationStepText(c);
    $('calTitle').textContent=info.title;
    $('calDescription').textContent=info.description;
    $('calScope').textContent=info.scope;
    $('calHint').textContent=info.hint;
    $('calAccept').textContent=calText(c.chain&&c.phase!=='audio'?'cal.saveContinue':'cal.save');
    updateCalibrationUI();
  }
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nCalibration);
