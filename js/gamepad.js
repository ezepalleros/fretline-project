'use strict';
// FRETLINE · gamepad.js — mandos y guitarras (Gamepad API) con joypad.js (MIT, js/vendor).
// joypad.js entrega conexión/desconexión y botones (button_press / button_release con
// el índice físico). Los ejes (palancas, gatillos analógicos) se leen aquí con
// navigator.getGamepads(). Cada entrada asignada se traduce a la misma acción que su
// tecla (state.keys[slot]) y entra por playKeyEvent, así que juicio, puntaje, Star Power,
// Battle y multijugador funcionan igual que con teclado.
  const PAD_SLOT_KEYS=['pad.green','pad.red','pad.yellow','pad.blue','pad.orange','pad.open','pad.starPower','pad.pause'];
  // Los autotests cargan este módulo sin i18n; la traducción se protege con typeof.
  function padText(key,vars){return typeof I18n!=='undefined'?I18n.t(key,vars):key;}
  function padSlotName(slot){return padText(PAD_SLOT_KEYS[slot]||'pad.button',{n:slot+1});}
  let padMessageKey='',padMessageVars=null;
  function setPadMessage(key,vars){
    padMessageKey=key;padMessageVars=vars||null;
    const el=$('padBindMessage');if(el)el.textContent=padText(key,padMessageVars);
  }
  function repaintPadMessage(){if(padMessageKey)setPadMessage(padMessageKey,padMessageVars);}
  const PAD_BINDING_RE=/^(|b\d{1,2}|a\d{1,2}[+-])$/;
  const PAD_AXIS_THRESHOLD=.6;
  const padDevices=new Map();      // índice del mando -> id
  const padSlotSources=new Map();  // slot -> Set de fuentes físicas presionadas
  const padAxisBaseline=new Map(); // `${pad}:${eje}` -> valor en reposo al escuchar
  const polledAxes=Array.from({length:PAD_SLOT_KEYS.length},()=>({binding:null,index:0,sign:'',sources:[]}));
  let padListening=null,padLoopOn=false;

  function padLabel(binding){
    if(!binding)return '—';
    if(binding[0]==='b')return padText('pad.button',{n:binding.slice(1)});
    return padText('pad.axis',{n:binding.slice(1,-1),sign:binding.slice(-1)});
  }
  function padFakeKeyEvent(code,timeStamp){
    // The timestamp is captured when the button/axis state is observed. joypad
    // button events carry their own stamp when available; axes are polled from
    // requestAnimationFrame, so axis precision is inherently limited to one
    // frame (~16.7 ms at 60 Hz). Queue + original stamp still keeps the
    // judgement independent from how late the handler ran.
    return {code,repeat:false,timeStamp:Number.isFinite(timeStamp)?timeStamp:performance.now(),
      preventDefault(){},stopPropagation(){}};
  }
  function padDispatch(slot,down,timeStamp){
    const ignore=reason=>{if(typeof ignorePress==='function')ignorePress(reason,null,down);};
    if(state.settingsOpen){ignore('ajustes abiertos');return;}
    if(slot===7){ // Pausa
      if(down&&state.screen==='game'){if(state.paused)resumeSong();else pauseSong();}
      return;
    }
    const ev=padFakeKeyEvent(state.keys[slot],timeStamp);
    // The "Mando" calibration step measures the real controller latency: every
    // assigned fret/open/star control is a tap, timestamped by the input layer.
    // Sync Calibration's audio/video steps accept the same controls as taps;
    // its other steps are navigated with the on-screen buttons.
    if(state.screen==='calibration'&&down&&state.cal&&
       (state.cal.phase==='input'||
        (state.cal.mode==='sync'&&(state.cal.step==='audio'||state.cal.step==='video')))){
      const stamp=Number.isFinite(timeStamp)?timeStamp:performance.now();
      if(state.cal.mode==='sync'){
        if(typeof registerSyncCalibrationTap==='function')registerSyncCalibrationTap(stamp);
      }else if(typeof registerInputCalibrationTap==='function'){
        registerInputCalibrationTap(stamp);
      }
      ignore('calibración');
      return;
    }
    if(state.screen==='game'){
      if(typeof queueInput==='function')queueInput(ev,down);
      else playKeyEvent(ev,down);
    }else ignore('fuera de partida');
  }
  function padSource(slot,source,down,timeStamp){
    let set=padSlotSources.get(slot);
    if(!set){set=new Set();padSlotSources.set(slot,set);}
    const ignore=()=>{if(typeof ignorePress==='function')ignorePress('ya apretada',null,down);};
    if(down){if(set.has(source)){ignore();return;}set.add(source);if(set.size>1){ignore();return;}}
    else{if(!set.delete(source)||set.size>0){ignore();return;}}
    padDispatch(slot,down,timeStamp);
  }
  function padSlotsFor(binding){
    const slots=[];
    state.settings.padBindings.forEach((value,slot)=>{if(value&&value===binding)slots.push(slot);});
    return slots;
  }
  function padButtonEvent(e,down){
    const {index,gamepad}=e.detail||{};
    if(index===undefined||!gamepad)return;
    const binding='b'+index;
    if(down&&padListening!==null){padAssign(binding);return;}
    const timeStamp=Number.isFinite(e.timeStamp)?e.timeStamp:performance.now();
    for(const slot of padSlotsFor(binding))padSource(slot,`${gamepad.index}:${binding}`,down,timeStamp);
  }
  function padAxisActive(value,sign){return sign==='+'?value>PAD_AXIS_THRESHOLD&&value<=1.1:value<-PAD_AXIS_THRESHOLD;}
  function padPoll(){
    const pads=navigator.getGamepads?.();
    if(!pads?.length){padLoopOn=false;return;}
    const polledAt=performance.now();
    let connected=false;
    for(let i=0;i<pads.length;i++){
      const pad=pads[i];
      if(!pad)continue;
      connected=true;
      if(padListening!==null){
        pad.axes.forEach((value,axis)=>{
          const key=`${pad.index}:${axis}`;
          if(!padAxisBaseline.has(key)){padAxisBaseline.set(key,value);return;}
          if(Math.abs(value)<=1.1&&Math.abs(value)>PAD_AXIS_THRESHOLD&&Math.abs(value-padAxisBaseline.get(key))>PAD_AXIS_THRESHOLD)
            padAssign(`a${axis}${value>0?'+':'-'}`);
        });
        if(padListening===null)break;
        continue;
      }
      const bindings=state.settings.padBindings;
      for(let slot=0;slot<bindings.length;slot++){
        const binding=bindings[slot];
        if(binding[0]!=='a')continue;
        const axis=polledAxes[slot];
        if(axis.binding!==binding){
          axis.binding=binding;axis.index=Number(binding.slice(1,-1));axis.sign=binding.slice(-1);
          axis.sources.length=0;
        }
        const value=pad.axes[axis.index];
        if(value===undefined)continue;
        const source=axis.sources[pad.index]||(axis.sources[pad.index]=`${pad.index}:${binding}`);
        const down=padAxisActive(value,axis.sign);
        // A held or idle axis is not a new input event.
        if(down!==!!padSlotSources.get(slot)?.has(source))padSource(slot,source,down,polledAt);
      }
    }
    if(!connected){padLoopOn=false;return;}
    requestAnimationFrame(padPoll);
  }
  function padStartLoop(){if(!padLoopOn){padLoopOn=true;requestAnimationFrame(padPoll);}}
  function padReleaseDevice(index){
    for(const [slot,set] of padSlotSources){
      for(const source of [...set])if(source.startsWith(index+':'))padSource(slot,source,false);
    }
  }

  // ---------- asignación ----------
  function padAssign(binding){
    const slot=padListening;if(slot===null)return;
    const bindings=state.settings.padBindings,previous=bindings[slot];
    const other=bindings.indexOf(binding);
    if(other!==-1&&other!==slot)bindings[other]=previous; // intercambio, nunca duplicados
    bindings[slot]=binding;
    padListening=null;padAxisBaseline.clear();
    const swapped=other!==-1&&other!==slot?padText('pad.swapped',{slot:padSlotName(other)}):'';
    setPadMessage('pad.assigned',{slot:padSlotName(slot),binding:padLabel(binding),swapped});
    savePreferences();renderPadBindings();
  }
  function cancelPadListening(){
    if(padListening===null)return;
    padListening=null;padAxisBaseline.clear();renderPadBindings();
  }
  function renderPadStatus(){
    const el=$('padStatus');if(!el)return;
    el.textContent=padDevices.size
      ?padText('pad.connected',{devices:[...padDevices.values()].join(' · ')})
      :padText('pad.none');
  }
  function renderPadBindings(){
    const area=$('padBindings');if(!area)return;
    area.replaceChildren();
    state.settings.padBindings.forEach((binding,slot)=>{
      const row=document.createElement('div');row.className='keybind-row';
      const label=document.createElement('span');label.className='keybind-label';
      const swatch=document.createElement('span');swatch.className='keybind-swatch';
      swatch.style.backgroundColor=LANE_COLORS[slot]||(slot===6?'#72dbff':'#dbeefe');
      label.append(swatch,document.createTextNode(padSlotName(slot)));
      const button=document.createElement('button');button.type='button';button.className='keybind-btn';
      button.textContent=padListening===slot?padText('pad.press'):padLabel(binding);
      button.classList.toggle('listening',padListening===slot);
      button.setAttribute('aria-label',padText('pad.assignAria',{slot:padSlotName(slot)}));
      button.addEventListener('click',()=>{
        padListening=slot;padAxisBaseline.clear();padStartLoop();renderPadBindings();
        setPadMessage('pad.listen',{slot:padSlotName(slot)});
      });
      const clear=document.createElement('button');clear.type='button';clear.className='keybind-btn';
      clear.textContent='✕';clear.title=padText('pad.clear');clear.setAttribute('aria-label',padText('pad.clearAria',{slot:padSlotName(slot)}));
      clear.addEventListener('click',()=>{state.settings.padBindings[slot]='';padListening=null;savePreferences();renderPadBindings();});
      const group=document.createElement('span');group.style.cssText='display:flex;gap:6px;flex:none';
      group.append(button,clear);row.append(label,group);area.append(row);
    });
    renderPadStatus();
  }
  function resetPadBindings(){
    state.settings.padBindings=[...DEFAULT_PAD_BINDINGS];padListening=null;
    renderPadBindings();savePreferences();
    setPadMessage('pad.reset');
  }

  // ---------- inicio ----------
  if(typeof joypad!=='undefined'&&typeof joypad.on==='function'){
    joypad.on('connect',e=>{padDevices.set(e.gamepad.index,e.gamepad.id);padStartLoop();renderPadStatus();});
    joypad.on('disconnect',e=>{padReleaseDevice(e.gamepad.index);padDevices.delete(e.gamepad.index);renderPadStatus();});
    joypad.on('button_press',e=>padButtonEvent(e,true));
    joypad.on('button_release',e=>padButtonEvent(e,false));
  }
  // Escape cancela la asignación del mando sin cerrar Ajustes.
  window.addEventListener('keydown',ev=>{
    if(padListening!==null&&ev.code==='Escape'){
      ev.preventDefault();ev.stopImmediatePropagation();cancelPadListening();
      setPadMessage('pad.cancelled');
    }
  },true);
  $('resetPad')?.addEventListener('click',resetPadBindings);
  renderPadBindings();
  function applyI18nGamepad(){
    renderPadBindings();
    repaintPadMessage();
  }
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nGamepad);
