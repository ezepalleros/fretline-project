'use strict';
// FRETLINE · song-loader.js — classic script, shared global lexical scope.
  // ========================= UI / LOCAL FILE LOADING =========================
  const screen = function(id){
    // El buscador es un solo nodo compartido entre Inicio y Setlist.
    const chorusParent=$(id==='setlist'?'setlistChorusSlot':'homeChorusSlot');
    const sharedChorus=$('chorusPanel');
    if(chorusParent&&sharedChorus.parentElement!==chorusParent)chorusParent.append(sharedChorus);
    if(sharedChorus){
      const inSetlist=id==='setlist';
      sharedChorus.classList.toggle('chorus-in-setlist',inSetlist);
      const adv=$('chorusAdvancedPanel'),toggle=$('chorusAdvancedToggle'),bar=$('chorusAdvancedBar');
      if(bar)bar.hidden=true; if(adv)adv.hidden=true; if(toggle){toggle.hidden=true;toggle.setAttribute('aria-expanded','false');}
      const sWrap=$('setlistChorusAdvanced'),sAdv=$('setlistChorusAdvancedPanel'),sToggle=$('setlistChorusAdvancedToggle'),sBar=document.querySelector('.setlist-chorus-advanced-bar');
      if(sWrap)sWrap.hidden=!inSetlist;
      if(sBar)sBar.hidden=!inSetlist;
      if(sToggle)sToggle.hidden=!inSetlist;
      if(!inSetlist&&sAdv){sAdv.hidden=true;if(sToggle)sToggle.setAttribute('aria-expanded','false');}
    }
    const changed=state.screen!==id;
    for(const el of document.querySelectorAll('main>.screen'))el.hidden=el.id!==id;
    state.screen=id;
    if(typeof flushGameplayIdle==='function')flushGameplayIdle();
    if(typeof requestGameplayFrame==='function')requestGameplayFrame();
    // The start page can be scrolled far down after a Chorus search. On a
    // screen change, cancel that scroll immediately so gameplay starts with
    // the whole highway in view, not with its top clipped off-screen.
    if(changed||id==='game')window.scrollTo({left:0,top:0,behavior:'instant'});
  };
  // El panel de Inicio solo anuncia errores. La preparación y el éxito ya
  // tienen lugar junto a la tarjeta de la canción, sin mensajes redundantes.
  // setLoadStatus conserva su firma para los módulos que escriben texto propio;
  // setLoadStatusKey guarda la clave para poder repintarla al cambiar de idioma.
  let loadStatusState=null,audioDescriptionFn=null;
  function paintLoadStatus(){
    const element=$('loadStatus');if(!element)return;
    // Los vars pueden ser funciones: se resuelven al pintar para que un
    // detalle traducido (p. ej. un Error de Chorus) siga el idioma activo.
    const vars={};
    for(const [key,value] of Object.entries((loadStatusState&&loadStatusState.vars)||{}))vars[key]=typeof value==='function'?value():value;
    const text=loadStatusState?(loadStatusState.key?I18n.t(loadStatusState.key,vars):loadStatusState.message):'';
    // El texto siempre se mantiene actualizado en el DOM; `hidden` decide si
    // el panel lo muestra. Así un cambio de idioma repinta también los estados
    // no-error (preparación/éxito) aunque el panel siga sin desplegarse.
    element.textContent=String(text||'');
    element.hidden=!(loadStatusState&&loadStatusState.isError&&text);
  }
  function setLoadStatus(message,isError=false){
    loadStatusState={message,isError:!!isError};
    paintLoadStatus();
  }
  function setLoadStatusKey(key,vars={},isError=false){
    loadStatusState={key,vars,isError:!!isError};
    paintLoadStatus();
  }
  function applyI18nLoader(){
    paintLoadStatus();
    if(audioDescriptionFn&&state.song){
      state.song.audioDescription=audioDescriptionFn();
      $('loadedInfo').textContent=`${state.song.notes.length} ${state.song.difficulty} ${state.song.audioDescription}`;
    }
  }
  I18n.onChange(applyI18nLoader);
  function fileExtension(file){const m=/\.([^.]+)$/.exec(file.name);return m?m[1].toLowerCase():'';}
  function fileBase(file){return file.name.split('/').pop().toLowerCase();}
  function readLocalText(file){return file.text();}
  function songWorker(){
    if(typeof Worker!=='function'||typeof location==='undefined'||location.protocol==='file:')return null;
    try{return new Worker('js/chart-worker.js?v=1.3.109-performance');}
    catch{return null;}
  }
  function songWorkerJob(worker,data,transfer=[]){
    return new Promise(resolve=>{
      worker.onmessage=event=>resolve(event.data);
      worker.onerror=event=>{event.preventDefault();resolve(null);};
      worker.onmessageerror=()=>resolve(null);
      try{worker.postMessage(data,transfer);}catch{resolve(null);}
    });
  }
  async function parseSongFile(file,format,meta){
    const worker=songWorker();
    if(worker){
      const openNotes=state.settings.openNotes;
      const result=await songWorkerJob(worker,{file,format,meta,openNotes}).finally(()=>worker.terminate());
      if(result?.error)throw new Error(result.error);
      if(result?.parsed){
        const parsed=result.parsed;
        parsed.tempo=tempoMapFromSegments(parsed.tempo,parsed.resolution);
        if(openNotes!==state.settings.openNotes)selectTrack(parsed,chooseDifficulty(parsed.tracks));
        return parsed;
      }
    }
    return format==='chart'?readChart(await readLocalText(file)):readMidi(await file.arrayBuffer(),meta);
  }
  const AUDIO_EXTS = ['ogg','opus','mp3','wav'];
  const audioExt = file => AUDIO_EXTS.includes(fileExtension(file));

  // A song.* file does NOT always contain the full song. In multitrack
  // Clone Hero / Guitar Hero charts it is often the *backing* stem, with the
  // rest of the performance in guitar.*, bass.*, vocals.*, drums_1.*, etc.
  // Numb-style single-file packages still play their one song.* unchanged.
  function selectPackagedAudio(files,mode='full'){
    const audio=files.filter(audioExt);
    const byName=new Map();
    for(const f of audio){
      const base=fileBase(f), stem=base.replace(/\.(ogg|opus|mp3|wav)$/,'');
      if(!/^(song|guitar|bass|rhythm|keys|drums(?:_[1-4])?|vocals(?:_[12])?)$/.test(stem))continue;
      const previous=byName.get(stem);
      // Prefer the first permitted extension deterministically, avoiding
      // duplicate audio when the same stem exists in multiple formats.
      if(!previous||AUDIO_EXTS.indexOf(fileExtension(f))<AUDIO_EXTS.indexOf(fileExtension(previous)))byName.set(stem,f);
    }
    if([...byName.keys()].some(k=>/^drums_[1-4]$/.test(k)))byName.delete('drums');
    if([...byName.keys()].some(k=>/^vocals_[12]$/.test(k)))byName.delete('vocals');
    const song=byName.get('song');
    if(mode==='song'&&song)return [song];
    // The backing track belongs in the mix alongside the instrument stems.
    const order=['song','guitar','bass','rhythm','keys','drums','drums_1','drums_2','drums_3','drums_4','vocals','vocals_1','vocals_2'];
    return order.map(key=>byName.get(key)).filter(Boolean);
  }

  // Local folders / dropped files follow the same rules as Chorus packages:
  // play song.* together with its instrument stems. Taking simply the first
  // audio file picked the alphabetically first stem (bass.opus, which can be
  // silent) and the song loaded without sound. Files with any other name
  // (for example audio.mp3) keep the old behavior: use the first audio file.
  function selectLocalAudio(files){
    const stems=selectPackagedAudio(files,'full');
    return stems.length?stems:files.filter(audioExt).slice(0,1);
  }

  // AudioBuffers use the AudioContext sample rate. Mix each independent stem
  // from time zero, then bring excessive summed peaks below full scale.
  // Crucially, don't divide by stem count: 6 stems averaged by 1/6 sound
  // much quieter than a normal single-file song.
  async function decodeSongAudio(files,ctx,checkCurrent=()=>{}){
    if(files.length===1)return ctx.decodeAudioData(await files[0].arrayBuffer());
    const decoded=await Promise.all(files.map(async f=>{
      try{return await ctx.decodeAudioData(await f.arrayBuffer());}
      catch(e){throw new Error(`Cannot decode stem ${f.name}: ${e.message}`);}
    }));
    return mixDecodedSongAudio(decoded,ctx,checkCurrent);
  }

  async function decodePortraitSongAudio(selected,allFiles,ctx,checkCurrent=()=>{}){
    const byName=new Map();
    for(const file of allFiles){
      const name=fileBase(file);
      if(audioExt(file)&&!byName.has(name))byName.set(name,file);
    }
    const decoded=await Promise.all(selected.map(async file=>{
      const stem=fileBase(file).slice(0,-fileExtension(file).length-1);
      const candidates=AUDIO_EXTS.map(ext=>byName.get(`${stem}.${ext}`)).filter(Boolean);
      for(const candidate of candidates){
        checkCurrent();
        const bytes=await candidate.arrayBuffer();
        checkCurrent();
        let buffer;
        try{buffer=await ctx.decodeAudioData(bytes);}
        catch{checkCurrent();continue;}
        checkCurrent();
        return {file:candidate,buffer};
      }
      throw taggedError('load.stemDecodeFailed',{stem,
        formats:candidates.map(candidate=>`.${fileExtension(candidate)}`).join(', ')});
    }));
    checkCurrent();
    const buffer=decoded.length===1?decoded[0].buffer:
      await mixDecodedSongAudio(decoded.map(item=>item.buffer),ctx,checkCurrent);
    return {buffer,files:decoded.map(item=>item.file)};
  }

  async function mixDecodedSongAudio(decoded,ctx,checkCurrent){
    checkCurrent();
    const frames=Math.max(...decoded.map(b=>b.length));
    if(!frames||frames/ctx.sampleRate>12*60)throw new Error('Stem mix is empty or exceeds the 12-minute decoded-audio safety limit.');
    const out=ctx.createBuffer(2,frames,ctx.sampleRate),left=out.getChannelData(0),right=out.getChannelData(1);
    const stems=decoded.map(buffer=>Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)));
    const blockSize=131072;
    const yieldLoad=()=>new Promise(resolve=>setTimeout(resolve,0));
    let worker=songWorker(),peak=0;
    try{
      for(let start=0;start<frames;start+=blockSize){
        checkCurrent();
        const end=Math.min(frames,start+blockSize);
        const views=stems.map(channels=>channels.map(channel=>channel.subarray(start,end)));
        if(worker){
          // Copy only one block: transferring a view into the decoded buffer
          // could invalidate the other channels or the rest of the source.
          const block=views.map(channels=>channels.map(channel=>channel.slice()));
          const result=await songWorkerJob(worker,{format:'mix',stems:block,frames:end-start},
            block.flatMap(channels=>channels.map(channel=>channel.buffer)));
          if(result?.left&&result?.right){
            left.set(result.left,start);right.set(result.right,start);peak=Math.max(peak,result.peak);
            continue;
          }
          worker.terminate();worker=null;
        }
        peak=Math.max(peak,mixStemBlock(views,left.subarray(start,end),right.subarray(start,end)));
        await yieldLoad();
      }
      if(peak>.98){
        const scale=.98/peak;
        for(let start=0;start<frames;start+=blockSize){
          checkCurrent();
          const end=Math.min(frames,start+blockSize);
          for(let i=start;i<end;i++){left[i]*=scale;right[i]*=scale;}
          await yieldLoad();
        }
      }
    }finally{if(worker)worker.terminate();}
    return out;
  }
