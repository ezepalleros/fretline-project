'use strict';

// Reuse the same parser and timing math as the page's synchronous fallback.
importScripts('core.js?v=1.3.109-performance','tempo-map.js?v=1.3.109-performance',
  'chart-parser.js?v=1.3.55-base-gameplay-feel','midi-parser.js?v=1.3.55-base-gameplay-feel',
  'stem-mix.js?v=1.3.109-performance');

self.onmessage=async({data:{file,format,meta,openNotes,stems,frames}})=>{
  try{
    if(format==='mix'){
      const left=new Float32Array(frames),right=new Float32Array(frames);
      const peak=mixStemBlock(stems,left,right);
      self.postMessage({left,right,peak},[left.buffer,right.buffer]);
      return;
    }
    state.settings.openNotes=openNotes;
    const parsed=format==='chart'?readChart(await file.text()):readMidi(await file.arrayBuffer(),meta);
    // Only pass numeric tempo segments across the worker boundary.
    parsed.tempo=parsed.tempo.tempos;
    self.postMessage({parsed});
  }catch(error){
    self.postMessage({error:error?.message||String(error)});
  }
};
