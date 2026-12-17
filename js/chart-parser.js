'use strict';
// FRETLINE · chart-parser.js — classic script, shared global lexical scope.
  // ========================= CHART PARSER =========================
  // Each section owns its own records. Future track modifiers can be added here
  // without involving any of the audio or rendering code.
  function sectionRecords(text) {
    const sections = new Map(); let section = '';
    const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    for (let i=0;i<lines.length;i++) {
      const line = lines[i].trim();
      if (!line || line==='{' || line==='}' || line.startsWith('//')) continue;
      const heading = /^\[([^\]]+)\]$/.exec(line);
      if (heading) { section=heading[1].toLowerCase(); if (!sections.has(section)) sections.set(section, []); continue; }
      const eq=line.indexOf('=');
      if (eq<0) { if (section) throw new Error(`Invalid .chart line ${i+1}`); continue; }
      if (!section) continue;
      sections.get(section).push({key:line.slice(0,eq).trim(), value:line.slice(eq+1).trim(), line:i+1});
    }
    return sections;
  }
  function chartNumber(value,label) {
    const n=Number(value);
    if (!Number.isFinite(n)) throw new Error(`Invalid ${label}: ${value}`);
    return n;
  }
  function readChart(text) {
    const sections=sectionRecords(text), songInfo={}, rawTempos=[], signatures=[];
    for (const rec of sections.get('song') || []) songInfo[rec.key.toLowerCase()] = rec.value.replace(/^"(.*)"$/,'$1');
    const resolution=chartNumber(songInfo.resolution,'Resolution');
    if (!Number.isSafeInteger(resolution) || resolution<1 || resolution>1e6) throw new Error('Missing or invalid [Song] Resolution');
    // [Song] Offset is in seconds with the same sign as song.ini delay:
    // positive moves notes later against the audio. It is NOT applied to note
    // times here; getSongTime() subtracts it exactly once from the clock.
    const offsetSec=songInfo.offset===undefined?0:chartNumber(songInfo.offset,'Offset');
    if(!Number.isFinite(offsetSec)||Math.abs(offsetSec)>3600)throw new Error('Song offset is out of range');
    for (const rec of sections.get('synctrack') || []) {
      const tick=chartNumber(rec.key,`tick on line ${rec.line}`), v=rec.value.split(/\s+/);
      if (!Number.isSafeInteger(tick) || tick<0) throw new Error(`Invalid sync tick at line ${rec.line}`);
      if (v[0]==='B') {
        const bpm=chartNumber(v[1],`BPM at line ${rec.line}`)/1000;
        if (!(bpm>0 && bpm<=1e6)) throw new Error(`Invalid BPM at line ${rec.line}`);
        rawTempos.push({tick,bpm});
      } else if (v[0]==='TS') {
        const numerator=chartNumber(v[1],`time signature at line ${rec.line}`);
        const denominator=v[2]===undefined?4:2**chartNumber(v[2],`time signature denominator at line ${rec.line}`);
        if (!(numerator>0 && Number.isSafeInteger(numerator) && denominator>0 && Number.isFinite(denominator))) throw new Error('Invalid time signature');
        signatures.push({tick,numerator,denominator});
      }
    }
    const tempo=buildTempoMap(rawTempos,resolution),tracks={};
    // A .chart contains independent [EasySingle] through [ExpertSingle] tracks.
    // Note modifiers N 5/6 and other events remain ignored, as in v0.3.1.
    for(const difficulty of DIFFICULTIES){
      const records=sections.get((difficulty+'Single').toLowerCase());
      if(!records)continue;
      const rawNotes=[],phrases=[];
      for(const rec of records){
        const vals=rec.value.split(/\s+/);
        if(vals[0]==='S' && vals[1]==='2'){
          const tick=chartNumber(rec.key,'star phrase tick'),length=chartNumber(vals[2],'star phrase length');
          if(!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(length)||length<0||!Number.isSafeInteger(tick+length))
            throw new Error('Invalid .chart star phrase.');
          phrases.push({start:tick,end:tick+length});continue;
        }
        if(vals[0]!=='N')continue;
        const tick=chartNumber(rec.key,`note tick at line ${rec.line}`),
          fret=chartNumber(vals[1],`fret at line ${rec.line}`),
          len=chartNumber(vals[2],`length at line ${rec.line}`);
        if(![tick,len].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isSafeInteger(tick+len))
          throw new Error(`Invalid note/length at line ${rec.line}`);
        if(![0,1,2,3,4,7].includes(fret))continue;
        rawNotes.push({tick,lane:fret===7?5:fret,endTick:tick+len});
      }
      if(rawNotes.length)tracks[difficulty]=guitarNotes(rawNotes,tempo,{starPhrases:phrases});
    }
    return finishGuitarTracks({resolution,offsetSec,signatures,tempo,header:songInfo,format:'.chart'},tracks);
  }
