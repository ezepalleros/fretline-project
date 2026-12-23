'use strict';
// FRETLINE · audio.js — classic script, shared global lexical scope.
  // ========================= AUDIO =========================
  // Web Audio nodes, not RAF or wall-clock timers, own song playback position.
  async function ensureAudio(resume=true) {
    if (!state.audioCtx) {
      state.audioCtx=new (window.AudioContext||window.webkitAudioContext)();
      // A system interruption (call, device switch, mobile backgrounding)
      // freezes currentTime. Stop judging while it lasts; resumeSong()
      // reschedules the buffer from the saved position when the player returns.
      if(state.audioCtx.addEventListener)state.audioCtx.addEventListener('statechange',()=>{
        const c=state.audioCtx;
        if(c&&c.state!=='running'&&state.playing&&!state.paused&&
           state.screen==='game'&&typeof pauseSong==='function')pauseSong();
      });
      state.songBus=state.audioCtx.createGain();
      state.songBus.gain.value=.88;
      state.songBus.connect(state.audioCtx.destination);
      // Song-only gain: the original song bus remains unchanged for calibration clicks.
      state.musicGain=state.audioCtx.createGain();
      state.musicGain.gain.value=state.settings.musicVolume/100;
      state.musicGain.connect(state.songBus);
      StarPowerAudio.init(state.audioCtx); // build once; musicGain is rerouted here
      // A new audio output needs a fresh latency estimate. Song starts and
      // pauses must NOT reset it: that caused a cold-start bias on note 1.
      if(typeof resetLatencyClock==='function')resetLatencyClock();
    }
    if (resume && state.audioCtx.state!=='running')await state.audioCtx.resume();
    return state.audioCtx;
  }

  // Star Power / Overdrive audio: GH3-style stereo chorus + brightness on the
  // SONG bus only. Runs on Web Audio nodes; never touches song timing.
  // The wet gain is written ONLY on a state transition. The old tick() used to
  // re-ramp it to zero on every frame; on browsers where reading AudioParam.value
  // during an in-flight ramp returns the last scheduled target, that constant
  // re-anchoring kept pinning the gain at its ON level, so the chorus never
  // faded out when Star Power ended. It also scheduled ~180 redundant events/s.
  const StarPowerAudio=(()=>{
    const WET_LEVEL=.38, FADE_IN=.12, FADE_OUT=.22;
    let ctx=null,graph=null,active=false,suppress=false;

    function effectsEnabled(){ return state.settings?.starPowerEffects!==false; }

    function fade(param,to,dur){
      if(!ctx||!param)return;
      const now=ctx.currentTime;
      try{
        // cancelAndHoldAtTime preserves the interpolated value of a ramp that
        // is still in flight, so the fade starts from where it actually is.
        // cancelScheduledValues alone snaps back to the previous event.
        if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(now);
        else{const current=param.value;param.cancelScheduledValues(now);param.setValueAtTime(current,now);}
        param.linearRampToValueAtTime(to,now+dur);
      }catch(_){
        try{param.cancelScheduledValues(now);}catch(__){}
        try{param.setValueAtTime(param.value,now);}catch(__){}
        try{param.linearRampToValueAtTime(to,now+dur);}catch(__){try{param.value=to;}catch(___){}}
      }
    }

    function buildGraph(audioCtx){
      const all=[];
      const keep=n=>{all.push(n);return n;};
      // Parallel dry/wet: the dry path stays clean at 1.0, with unchanged
      // phase and timing. The song always flows through it.
      const dry=keep(audioCtx.createGain());dry.gain.value=1;dry.connect(state.songBus);
      const wet=keep(audioCtx.createGain());wet.gain.value=0;wet.connect(state.songBus);

      // Wet tone chain: trim mud and harsh top before the chorus.
      const hp=keep(audioCtx.createBiquadFilter());hp.type='highpass';hp.frequency.value=180;
      const lp=keep(audioCtx.createBiquadFilter());lp.type='lowpass';lp.frequency.value=9000;

      // Two short, feedback-free stereo delays with INDEPENDENT LFO rates:
      // slightly detuned modulation sounds more organic than one shared LFO
      // and avoids a fixed comb pattern. ±0.85 pan keeps some mono compatibility.
      const delayL=keep(audioCtx.createDelay(.05));delayL.delayTime.value=.014;
      const delayR=keep(audioCtx.createDelay(.05));delayR.delayTime.value=.019;
      const panL=keep(audioCtx.createStereoPanner());panL.pan.value=-.85;
      const panR=keep(audioCtx.createStereoPanner());panR.pan.value=.85;
      const lfoL=keep(audioCtx.createOscillator());lfoL.type='sine';lfoL.frequency.value=.83;
      const lfoR=keep(audioCtx.createOscillator());lfoR.type='sine';lfoR.frequency.value=.97;
      const depthL=keep(audioCtx.createGain());depthL.gain.value=.0026;
      const depthR=keep(audioCtx.createGain());depthR.gain.value=-.0031;
      lfoL.connect(depthL);depthL.connect(delayL.delayTime);
      lfoR.connect(depthR);depthR.connect(delayR.delayTime);
      try{lfoL.start();lfoR.start();}catch(_){}

      // GH3-style "electric" brightness: presence in the vocal/guitar band
      // plus a gentle high-shelf sparkle. A soft limiter tames the added level.
      const presence=keep(audioCtx.createBiquadFilter());
      presence.type='peaking';presence.frequency.value=3000;presence.Q.value=.9;presence.gain.value=3;
      const air=keep(audioCtx.createBiquadFilter());
      air.type='highshelf';air.frequency.value=6500;air.gain.value=5;
      const limiter=keep(audioCtx.createDynamicsCompressor());
      limiter.threshold.value=-6;limiter.knee.value=6;limiter.ratio.value=8;
      limiter.attack.value=.003;limiter.release.value=.15;

      hp.connect(lp);
      lp.connect(delayL);delayL.connect(panL);panL.connect(presence);
      lp.connect(delayR);delayR.connect(panR);panR.connect(presence);
      presence.connect(air);air.connect(limiter);limiter.connect(wet);

      // Re-route the song through our dry split; the original source->musicGain
      // path stays intact outside this module.
      try{state.musicGain.disconnect();}catch(_){}
      state.musicGain.connect(dry);
      state.musicGain.connect(hp);
      return {wet,all,lfos:[lfoL,lfoR]};
    }

    function teardown(){
      if(!graph)return;
      for(const lfo of graph.lfos)try{lfo.stop();}catch(_){}
      for(const n of graph.all)try{n.disconnect();}catch(_){}
      try{state.musicGain.disconnect();}catch(_){}
      try{state.musicGain.connect(state.songBus);}catch(_){}
      graph=null;
    }

    function init(audioCtx){
      if(!audioCtx)return;
      if(ctx===audioCtx&&graph)return;
      // A browser interruption can replace the AudioContext. The old graph
      // belongs to the dead context, so rebuild instead of keeping stale nodes.
      teardown();
      ctx=audioCtx;
      graph=buildGraph(ctx);
      active=false;suppress=false;
    }

    function gameWants(){
      return !!effectsEnabled()&&state.game?.powerActive===true&&
        state.playing===true&&state.paused!==true;
    }

    function sync(forceOff=false){
      if(!ctx||!graph)return;
      const want=!forceOff&&gameWants()&&!suppress;
      if(want===active)return; // edge-triggered: never touch the param otherwise
      active=want;
      fade(graph.wet.gain,want?WET_LEVEL:0,want?FADE_IN:FADE_OUT);
    }

    function setActive(on){
      if(!on)suppress=true;else suppress=false;
      sync(!on); // an explicit off wins even while pause is still being set up
    }

    function reset(){
      suppress=false;
      if(!graph)return;
      active=false;
      fade(graph.wet.gain,0,FADE_OUT);
    }

    // Follows powerActive transitions reliably; no side effects while settled.
    function tick(){
      if(!ctx||!graph)return;
      if(suppress&&!gameWants())suppress=false;
      sync();
    }

    return {init,setActive,reset,tick,get active(){return active;}};
  })();
  function setMusicVolume(value) {
    const percent=Math.round(Math.max(0,Math.min(100,Number(value)||0)));
    state.settings.musicVolume=percent;
    // A small gain ramp prevents clicks; it never restarts or reschedules the song.
    if(state.musicGain&&state.audioCtx)
      state.musicGain.gain.setTargetAtTime(percent/100,state.audioCtx.currentTime,.012);
    const slider=$('musicVolume');
    if(slider&&slider.value!==String(percent))slider.value=String(percent);
    const display=$('musicVolumeValue');
    if(display)display.textContent=percent+'%';
  }
  function stopSongSource() {
    if(typeof PortraitWakeLock!=='undefined')PortraitWakeLock?.stop();
    StarPowerAudio.reset();
    if (state.source){try{state.source.stop();}catch(_){} try{state.source.disconnect();}catch(_){} state.source=null;}
  }
  function stopCalibrationSource() {
    if(state.cal?.source){try{state.cal.source.stop();}catch(_){}try{state.cal.source.disconnect();}catch(_){}state.cal.source=null;}
  }
  function visualPositionAt(judgeTime){
    // visualMs is the only display-side offset; judgement always uses getSongTime().
    return judgeTime-state.settings.visualMs/1000;
  }
  function startSongSource(offset=0) {
    stopSongSource();
    const ctx=state.audioCtx, src=ctx.createBufferSource();
    src.buffer=state.buffer;src.connect(state.musicGain);
    state.startOffset=offset;
    // The node starts 100 ms ahead. startAtCtx is the virtual song origin so
    // getSongTime() stays exactly ctx.currentTime - startAtCtx - offsetSec - audioMs.
    // playStartAtCtx marks the real playback instant: until then the song clock
    // is frozen at `offset` instead of running through a negative pre-roll.
    const scheduledAt=ctx.currentTime+.1;
    state.startAtCtx=scheduledAt-offset;
    state.playStartAtCtx=scheduledAt;
    if(offset<state.buffer.duration)src.start(scheduledAt,offset);
    else src.disconnect();
    state.source=src;
    state.pausedPosition=offset;
    StarPowerAudio.reset();
    // A new source means a new song origin: discard any visual-only projection
    // from the previous run (or from the pre-roll) before drawing again.
    if(typeof resetVisualClock==='function')resetVisualClock();
    if(typeof PortraitWakeLock!=='undefined')PortraitWakeLock?.sync();
  }
  function pauseSong() {
    if (!state.playing||state.paused)return;
    StarPowerAudio.setActive(false);
    // During the pre-roll the virtual clock has not started yet: pausing must
    // keep the requested offset instead of jumping behind it.
    state.pausedPosition=clamp(
      Math.max(state.startOffset||0,state.audioCtx.currentTime-state.startAtCtx),0,state.buffer.duration);
    state.paused=true;stopSongSource();BattleSandbox.pause();
    if(typeof cancelGameplayFrame==='function')cancelGameplayFrame();
    if(typeof resetVisualClock==='function')resetVisualClock();
    if(typeof clearInputQueue==='function')clearInputQueue();
    // Pausar/reanudar no puede dejar teclas "pegadas" ni pulsaciones reutilizables.
    if(state.game){
      if(typeof resetInputState==='function')resetInputState(state.game,{clearHolds:true,clearPresses:true,clearChordProgress:true});
      else {state.game.held=0;state.game.openHeld=false;if(state.game.pressAt)state.game.pressAt.fill(-Infinity);}
    }
    state.pauseDraftDifficulty=state.song.difficulty;renderPauseDifficulty();
    $('pauseLayer').hidden=false;
  }
  async function resumeSong() {
    if (!state.playing||!state.paused)return;
    if(state.game&&typeof resetInputState==='function')resetInputState(state.game,{clearHolds:true,clearPresses:true,clearChordProgress:false});
    await ensureAudio();startSongSource(state.pausedPosition);
    state.paused=false;
    state.game.lastTime=state.startOffset-state.song.offsetSec-state.settings.audioMs/1000;
    state.lastUiTime=-Infinity;$('pauseLayer').hidden=true;
    if(typeof PortraitWakeLock!=='undefined')PortraitWakeLock?.sync();
    if(typeof requestGameplayFrame==='function')requestGameplayFrame();
  }
  function endSong(failed=false) {
    if(!state.playing)return;
    StarPowerAudio.reset();
    if(typeof clearInputQueue==='function')clearInputQueue();
    stopSongSource();state.playing=false;state.paused=false;
    if(typeof cancelGameplayFrame==='function')cancelGameplayFrame();
    state.game.failed=failed;
    const perfect=!failed&&flawlessRun(state.game,state.song.notes.length);
    Sfx.play(failed?'sting':perfect?'leadLick':'powerChord');
    Sfx.play(failed?'boo':perfect?'roaringCrowd':'applause');
    showResults();
    if(BattleSandbox.active)BattleSandbox.pause(); // Clear receiver effects on song end.
    // Private account history is saved automatically for legitimate completed
    // runs. No Fail disqualifies offline records; online forces No Fail to
    // prevent early game-over and is explicitly allowed in its own history.
    if(!BattleSandbox.active&&!Multiplayer.battleActive&&typeof Accounts!=='undefined'&&Accounts.registered()){
      const snap=leaderboardSnapshot();
      if(snap&&(!snap.noFailUsed||Multiplayer.active))
        void Accounts.recordScore(snap).catch(()=>{});
    }
    Multiplayer.onSongEnded();
  }
  // audio.js no escribe textos propios: los rótulos de volumen son numéricos y
  // las etiquetas viven en index.html con data-i18n. El gancho se registra para
  // que el cambio de idioma no tenga que recargar el módulo.
  function applyI18nAudio(){
    const display=$('musicVolumeValue');
    if(display&&Number.isFinite(state.settings.musicVolume))display.textContent=Math.round(state.settings.musicVolume)+'%';
  }
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nAudio);
