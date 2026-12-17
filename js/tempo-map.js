'use strict';
// FRETLINE · tempo-map.js — classic script, shared global lexical scope.
  // ========================= TEMPO MAP =========================
  // The prefix seconds at every BPM boundary makes both directions piecewise
  // exact: a sustain can span any number of tempo changes without drift.
  function buildTempoMap(raw,resolution) {
    const sorted=raw.map((t,i)=>({...t,i})).sort((a,b)=>a.tick-b.tick||a.i-b.i);
    const tempos=[{tick:0,bpm:120,seconds:0}];
    for (const t of sorted) {
      if (t.tick===tempos[tempos.length-1].tick) tempos[tempos.length-1].bpm=t.bpm;
      else tempos.push({tick:t.tick,bpm:t.bpm,seconds:0});
    }
    for (let i=1;i<tempos.length;i++) {
      const p=tempos[i-1], t=tempos[i];
      t.seconds=p.seconds+(t.tick-p.tick)*60/(resolution*p.bpm);
    }
    return tempoMapFromSegments(tempos,resolution);
  }
  function tempoMapFromSegments(tempos,resolution){
    function segment(value,field) {
      let lo=0,hi=tempos.length;
      while (lo+1<hi) {const m=(lo+hi)>>1;if (tempos[m][field]<=value)lo=m;else hi=m;}
      return tempos[lo];
    }
    return {tempos,
      tickToSeconds(tick){const t=segment(tick,'tick');return t.seconds+(tick-t.tick)*60/(resolution*t.bpm);},
      secondsToTick(seconds){const t=segment(seconds,'seconds');return t.tick+(seconds-t.seconds)*resolution*t.bpm/60;}
    };
  }
