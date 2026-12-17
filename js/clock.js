'use strict';
// FRETLINE · clock.js — classic script, shared global lexical scope.
  // ========================= ONE AUDIBLE SONG CLOCK =========================
  // The player judges with the ears, so AudioContext.currentTime (render time)
  // is translated ONCE into the audible timeline by measuring the real output
  // latency. Song clock and input bridge share that single measurement; it
  // cancels out of hit deltas instead of adding a constant ~50 ms late bias.
  // DOM input stamps keep their physical instant, so a blocked main thread
  // cannot move a hit. A separate visual-only projection interpolates between
  // audio quanta for drawing; it can never judge, score or miss a note.
  //
  // Timeline model
  // --------------
  // inputAt(stamp)         = renderTimeAt(stamp) - outputLatency
  // getSongTime()          = audibleNow - startAtCtx - offsetSec - audioMs/1000
  // inputSongTimeAt(stamp) = inputAt(stamp) - startAtCtx - offsetSec - audioMs/1000 - inputMs/1000
  // visualSongTime()       = visual-only interpolation anchored to getSongTime()
  //
  // audioMs is now a small chart-vs-music fine tune (normally 0). visualMs is
  // display-only and inputMs is input-only; each compensation is applied once.
  //
  // startAtCtx is the VIRTUAL song origin: scheduledAt - startOffset. The
  // buffer is scheduled 100 ms ahead, so the clock stays frozen at the start
  // position until that sample is actually heard (both on start and resume).

  // A stamp from the same performance.now() epoch is valid even if the main
  // thread was blocked for seconds: replacing it with `now` used to turn an old
  // press into a false hit on a later note. Epoch-based stamps and impossible
  // futures are rejected by the input layer instead of being faked.
  const INPUT_STAMP_MAX_AGE_MS=60000;
  // A DOM event timestamp and performance.now() share the same origin. Allow
  // only the tiny sampling jitter between them: a 1 s tolerance used to let
  // epoch-based stamps (timeOrigin + performance.now()) through while the page
  // was young, projecting the hit almost a second into the future.
  const INPUT_STAMP_FUTURE_MS=25;
  const INPUT_STAMP_EPOCH_MS=1e12;

  function performanceTimeNow(){
    return typeof performance!=='undefined'&&performance&&Number.isFinite(performance.now())
      ?performance.now():0;
  }

  // Song position the buffer holds at the moment playback really begins.
  // Used to freeze the clock during the initial 100 ms pre-roll.
  function songStartTime(){
    const song=state.song;
    if(!song)return 0;
    return (state.startOffset||0)-song.offsetSec-(state.settings.audioMs||0)/1000;
  }

  function getSongTime(){
    const ctx=state.audioCtx;
    if(!ctx||!state.song)return 0;
    // The player judges with the EARS, so the song clock is the audible
    // timeline, not the render timeline. Measuring the output latency here
    // (once, shared with input) removes the constant ~50 ms "late" bias that
    // used to appear in every hit unless the user dialled audioMs by hand.
    const raw=audibleNow()-state.startAtCtx-state.song.offsetSec-(state.settings.audioMs||0)/1000;
    // Pre-roll (and pause/resume): never expose negative progress before the
    // buffer actually starts. The clock is frozen, it does not run backwards.
    const start=songStartTime();
    return raw>start?raw:start;
  }

  // ---------- VISUAL-ONLY CLOCK ----------
  // ctx.currentTime advances in render quanta (~2.7 ms), so drawing straight
  // from getSongTime() makes gems step. This projection is anchored to the very
  // same song origin but advances with performance.now() between audio samples.
  // It is NEVER used for judgement, misses, sustains, scoring or song end.
  let visualAnchorPerf=null,visualAnchorSong=0;
  const VISUAL_REANCHOR_SEC=.05;   // larger than any audio quantum, smaller than a frame
  function resetVisualClock(){
    // Only the visual projection belongs to a song run. Output latency is a
    // property of the AudioContext: clearing it here made the first note of
    // every song re-warm-up and could throw that first hit by ~15 ms.
    visualAnchorPerf=null;
  }
  function resetLatencyClock(){
    // Call only when a NEW AudioContext is created, never on start/pause.
    latencySamples=[];latencyCacheAt=-Infinity;latencyCache=0;
    audibleOffset=null;audibleBridgeAt=-Infinity;
    audibleBridgeSource='currentTime-fallback';audiblePairSeenAt=-Infinity;
    audibleLastOutCtx=-1;audibleLastOutPerf=-Infinity;
  }
  function visualSongTime(audio=getSongTime()){
    const perf=performanceTimeNow(),start=songStartTime();
    if(!Number.isFinite(audio)||!Number.isFinite(perf))return audio;
    // During pre-roll the authoritative clock is deliberately frozen: keep the
    // visual clock frozen too instead of drifting toward the next note.
    if(audio<=start+1e-9){visualAnchorPerf=perf;visualAnchorSong=audio;return audio;}
    if(visualAnchorPerf===null||!Number.isFinite(visualAnchorSong)){
      visualAnchorPerf=perf;visualAnchorSong=audio;return audio;
    }
    const predicted=visualAnchorSong+(perf-visualAnchorPerf)/1000;
    const err=audio-predicted;
    if(Math.abs(err)>VISUAL_REANCHOR_SEC){ // start/pause/resume or a real clock jump
      visualAnchorPerf=perf;visualAnchorSong=audio;return audio;
    }
    // Correct only a fraction of the quantum error: smooth on screen without
    // letting the display drift away from the audio clock.
    const corrected=predicted+err*.08;
    visualAnchorPerf=perf;visualAnchorSong=corrected;
    return corrected;
  }

  // Reject impossible/stale DOMHighResTimeStamps. Both performance.now() and
  // event.timeStamp share the same origin in current browsers; an epoch-based
  // legacy stamp would otherwise jump by decades.
  function validInputStamp(stamp,now=performanceTimeNow()){
    if(!Number.isFinite(stamp)||stamp<0||stamp>INPUT_STAMP_EPOCH_MS)return false;
    if(!Number.isFinite(now))return true;
    return stamp<=now+INPUT_STAMP_FUTURE_MS&&now-stamp<=INPUT_STAMP_MAX_AGE_MS;
  }
  function sanitizeInputStamp(stamp,now=performanceTimeNow()){
    return validInputStamp(stamp,now)?stamp:now;
  }

  function validOutputTimestamp(out){
    return !!out&&Number.isFinite(out.contextTime)&&Number.isFinite(out.performanceTime)&&
      out.contextTime>0&&out.performanceTime>0;
  }

  // ---------- AUDIBLE TIMELINE (the one the player hears) ----------
  // ctx.currentTime is when a sample is RENDERED. getOutputTimestamp() tells us
  // which sample is reaching the speakers right now, so currentTime - contextTime
  // is the real render-ahead (output latency). A fresh context reports zeros and
  // the value is quantised, so keep a small median + smoothed estimate. Both the
  // song clock and the input bridge use this SAME value; it cancels out of the
  // hit delta instead of adding a random-looking offset to it.
  let latencySamples=[],latencyCacheAt=-Infinity,latencyCache=0;
  function latencyMedian(values){
    const a=[...values].sort((x,y)=>x-y),m=a.length>>1;
    return a.length%2?a[m]:(a[m-1]+a[m])/2;
  }
  function rawOutputLatency(){
    const ctx=state.audioCtx;
    if(!ctx)return 0;
    if(typeof ctx.getOutputTimestamp==='function'){
      let out=null;
      try{out=ctx.getOutputTimestamp();}catch(_){out=null;}
      if(validOutputTimestamp(out)){
        const ahead=ctx.currentTime-out.contextTime;
        if(Number.isFinite(ahead)&&ahead>=0&&ahead<=.25)return ahead;
      }
    }
    const base=Number.isFinite(ctx.baseLatency)?ctx.baseLatency:0;
    const output=Number.isFinite(ctx.outputLatency)?ctx.outputLatency:0;
    return clamp(base+output,0,.25);
  }
  function outputLatency(){
    const now=performanceTimeNow();
    if(now-latencyCacheAt>=8){
      latencyCacheAt=now;
      const raw=rawOutputLatency();
      latencySamples.push(raw);
      if(latencySamples.length>8)latencySamples.shift();
      const sample=latencySamples.length>=3?latencyMedian(latencySamples):raw;
      latencyCache=latencyCache?latencyCache*.7+sample*.3:sample;
    }
    return clamp(latencyCache,0,.25);
  }
  // ---------- COHERENT OUTPUT-TIMESTAMP BRIDGE ----------
  // getOutputTimestamp() is a PAIR: at performanceTime p, the sample at
  // contextTime c was being heard. Extrapolating that pair with (stamp - p)
  // maps a DOM stamp to the AUDIBLE timeline without reading the quantised
  // ctx.currentTime at judgement time. The old bridge measured
  // `ctx.currentTime - out.contextTime` (which contains the timestamp age and
  // the render-quantum error) and subtracted it from a separately projected
  // currentTime. The two errors did not cancel, so the SAME physical stamp
  // produced different song times (~2-3 ms) depending on when the handler ran.
  // This bridge is shared by getSongTime(), judgement and calibration.
  const OUTPUT_PAIR_MAX_SKEW=.5;   // s: allowed gap between reported c and currentTime
  const OUTPUT_PAIR_MAX_AGE=.5;    // s: allowed staleness of performanceTime
  const OUTPUT_PAIR_FUTURE_MS=25;
  let audibleOffset=null,audibleBridgeAt=-Infinity;
  let audibleBridgeSource='currentTime-fallback',audiblePairSeenAt=-Infinity;
  let audibleLastOutCtx=-1,audibleLastOutPerf=-Infinity;
  // A render quantum is ~2.7 ms. If contextTime has not moved but the
  // performance clock has advanced well past one quantum, the audio thread is
  // stalled (glitch / background interruption): never extrapolate a frozen
  // pair, or the judgement clock would run away from the music.
  const OUTPUT_PAIR_FROZEN_MS=6;

  function coherentOutputPair(){
    const ctx=state.audioCtx;
    if(!ctx||typeof ctx.getOutputTimestamp!=='function')return null;
    if(ctx.state&&ctx.state!=='running')return null; // interrupted/suspended context: freeze judgement via pause
    let out=null;
    try{out=ctx.getOutputTimestamp();}catch(_){return null;}
    if(!validOutputTimestamp(out))return null;
    const ct=Number.isFinite(ctx.currentTime)?ctx.currentTime:NaN;
    // Reject pairs from a different context / device (stale from before a restart).
    if(Number.isFinite(ct)&&Math.abs(out.contextTime-ct)>OUTPUT_PAIR_MAX_SKEW)return null;
    const now=performanceTimeNow();
    if(Number.isFinite(now)&&(out.performanceTime>now+OUTPUT_PAIR_FUTURE_MS||
       now-out.performanceTime>OUTPUT_PAIR_MAX_AGE*1000))return null;
    // Detect a frozen pair (context interruption / background tab): a stale
    // anchor must never make the audible clock run away from the audio.
    if(out.contextTime===audibleLastOutCtx&&out.performanceTime===audibleLastOutPerf){
      if(now-audiblePairSeenAt>OUTPUT_PAIR_MAX_AGE*1000)return null;
    }else{
      if(out.contextTime<=audibleLastOutCtx+1e-9&&
         out.performanceTime-audibleLastOutPerf>OUTPUT_PAIR_FROZEN_MS)return null;
      audiblePairSeenAt=now;
      audibleLastOutCtx=out.contextTime;audibleLastOutPerf=out.performanceTime;
    }
    return out;
  }
  function refreshAudibleBridge(){
    const now=performanceTimeNow();
    if(now-audibleBridgeAt<8)return;
    audibleBridgeAt=now;
    const out=coherentOutputPair();
    if(!out){audibleBridgeSource='currentTime-fallback';return;}
    const candidate=out.contextTime-out.performanceTime/1000;
    if(!Number.isFinite(candidate))return;
    // Use the pair DIRECTLY. The coherent pair is exact up to the timestamp's
    // own resolution: averaging it with an EMA made the SAME physical stamp
    // depend on how many times refreshAudibleBridge() had run (1e-15 s float
    // drift), which is enough to move a sub-ms boundary hit. A device switch
    // changes the offset by milliseconds and is detected by the skew/device
    // checks above; nothing needs smoothing here.
    audibleOffset=candidate;
    audibleBridgeSource='output-timestamp';
  }
  // Read-only state for the timing overlay / diagnostics.
  function audibleBridgeState(){
    refreshAudibleBridge();
    const ctx=state.audioCtx;
    return {source:audibleBridgeSource,
      offsetMs:audibleOffset===null?null:+(audibleOffset*1000).toFixed(3),
      latencyMs:+(outputLatency()*1000).toFixed(2),
      contextState:ctx?ctx.state:null,
      outputTimestamp:!!(ctx&&typeof ctx.getOutputTimestamp==='function')};
  }
  function audibleNow(){
    refreshAudibleBridge();
    if(audibleBridgeSource==='output-timestamp'&&audibleOffset!==null)
      return performanceTimeNow()/1000+audibleOffset;
    return audioTimeAtPerformance(performanceTimeNow())-outputLatency();
  }

  // Convert a performance.now()/event.timeStamp instant to the RENDER timeline.
  // This is the low-level bridge: coherent (performance.now(), currentTime)
  // sampling, no latency subtraction. Judgement must use audibleTimeAtPerformance().
  function audioTimeAtPerformance(stamp){
    const ctx=state.audioCtx;
    const p0=performanceTimeNow();
    const perf=sanitizeInputStamp(stamp,p0);
    if(!ctx)return perf/1000;
    // Bracket the audio read with performance.now() so both clocks are sampled
    // as close together as possible. ctx.currentTime is the render timeline at
    // `now`; projecting with the monotonic performance clock is the only
    // coherent bridge. getOutputTimestamp() belongs to the AUDIBLE timeline
    // and its performanceTime can lag `now`: mixing it here added that age to
    // every input (unstable ms and late-biased hits). It stays in
    // audibleTimeAtPerformance(), where that timeline is actually wanted.
    const contextNow=Number.isFinite(ctx.currentTime)?ctx.currentTime:0;
    const p1=performanceTimeNow();
    const now=Number.isFinite(p0)&&Number.isFinite(p1)?(p0+p1)/2:p0;
    return contextNow+(perf-now)/1000;
  }

  // Same instant expressed on the timeline the player HEARS. The latency is
  // shared with getSongTime(), so "press when you hear the note" reads ~0 ms
  // with every compensation at zero. Calibration measures the remaining bias.
  function audibleTimeAtPerformance(stamp){
    const perf=typeof sanitizeInputStamp==='function'?sanitizeInputStamp(stamp):stamp;
    refreshAudibleBridge();
    if(audibleBridgeSource==='output-timestamp'&&audibleOffset!==null)
      return perf/1000+audibleOffset;
    return audioTimeAtPerformance(perf)-outputLatency();
  }

  // Judgement time for a physical press. audioMs shifts the song against the
  // music, inputMs shifts the player's controls. visualMs never reaches here.
  function inputSongTimeAtPerformance(stamp){
    const ctx=state.audioCtx;
    if(!ctx||!state.song)return 0;
    const inputMs=state.settings.inputMs||0;
    const raw=audibleTimeAtPerformance(stamp)-state.startAtCtx-state.song.offsetSec-
      (state.settings.audioMs||0)/1000-inputMs/1000;
    const start=songStartTime()-inputMs/1000;
    return raw>start?raw:start;
  }

  function inputSongTime(ev){
    const stamp=ev&&Number.isFinite(ev.timeStamp)?ev.timeStamp:performanceTimeNow();
    return inputSongTimeAtPerformance(stamp);
  }
