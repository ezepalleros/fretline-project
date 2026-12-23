'use strict';
// FRETLINE · core.js — classic script, shared global lexical scope.
  const FRETLINE_VERSION='1.2.0'; // Versión visible: cambiar solo al publicar la versión final.
  const $ = id => document.getElementById(id);
  // Text entry always takes precedence over game shortcuts.
  // Check focus as well as the event target to cover synthetic/bubbled events.
  function keyboardIsEditing(event){
    const isEditor=node=>{
      if(!(node instanceof Element))return false;
      const editor=node.closest('input,textarea,select,[contenteditable],[role="textbox"],[role="searchbox"],[role="combobox"]');
      if(!editor)return false;
      if(editor.matches('input')){
        return !['button','checkbox','color','file','hidden','image','radio','range','reset','submit'].includes(editor.type);
      }
      if(editor.matches('[contenteditable]'))return editor.isContentEditable;
      return true;
    };
    return isEditor(event.target)||isEditor(document.activeElement);
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const median = values => { if (!values.length) return 0; const a = [...values].sort((x,y)=>x-y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m-1]+a[m])/2; };
  const fmt = n => Math.round(n).toLocaleString('en-US');
  // Chorus and song.ini sometimes contain Unity rich-text tags in charter
  // names (<b><color=#...>...</color></b>). Display plain text only:
  // do not mutate the song metadata used by parsers, downloads or caching.
  function displaySongText(value){
    if(typeof value!=='string')return '';
    const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
    let clean=value.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|amp|lt|gt|quot|apos|nbsp);/gi,(match,key)=>{
      if(key[0]!=='#')return entities[key.toLowerCase()]??match;
      const hex=key[1]?.toLowerCase()==='x',num=parseInt(key.slice(hex?2:1),hex?16:10);
      return Number.isInteger(num)&&num>0&&num<=0x10ffff&&!(num>=0xd800&&num<=0xdfff)?String.fromCodePoint(num):'';
    });
    clean=clean.replace(/<br\s*\/?>/gi,' ')
      .replace(/<\/?(?:b|i|u|s|color|size|mark|alpha|align|font|material|gradient|smallcaps|uppercase|lowercase|strikethrough|sub|sup)(?:\s*=\s*[^<>]*)?\s*>/gi,'')
      .replace(/\[\/?(?:b|i|u|s|color|size)(?:=[^\]]*)?\]/gi,'');
    return clean.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  }
  const LANE_COLORS = ['#4ee68a','#ff6479','#ffe17c','#71baff','#ffa269'];
  const DEFAULT_KEYS=['KeyA','KeyS','KeyJ','KeyK','KeyL','KeyQ','Space','KeyP','KeyR','KeyF'];
  const PAUSE_KEY_INDEX=7,RESTART_KEY_INDEX=8,FULLSCREEN_KEY_INDEX=9;
  // Mando / guitarra: 5 trastes, Abierta, Poder estrella y Pausa. bN = botón N, aN+/- = eje N.
  // Predeterminado (layout Xbox/GH): A, B, Y, X, LB; Poder = RB; Pausa = Start.
  const DEFAULT_PAD_BINDINGS=['b0','b1','b3','b2','b4','','b5','b9'];
  const LANE_NAME_KEYS=['pad.green','pad.red','pad.yellow','pad.blue','pad.orange','pad.open','pad.starPower'];
  const LANE_NAME_FALLBACKS=['Green','Red','Yellow','Blue','Orange','Open','Star Power'];
  function laneName(index){
    const key=LANE_NAME_KEYS[index];
    if(typeof I18n!=='undefined'&&key){
      const value=I18n.t(key);
      if(value&&value!==key)return value;
    }
    return LANE_NAME_FALLBACKS[index]||String(index);
  }
  // Backward-compatible alias (localized).
  function getKeyNames(){return LANE_NAME_KEYS.map((_,i)=>laneName(i));}
  const KEY_NAMES=['Green','Red','Yellow','Blue','Orange','Open','Star Power'];
  function fretForKey(code){const lane=state.keys.indexOf(code);return lane<5?lane:-1;}
  function isOpenKey(code){return code===state.keys[5];}
  function isStarKey(code){return code===state.keys[6];}
  function keyLabel(code){
    if(code==='Space')return (typeof I18n!=='undefined')?I18n.t('key.space'): 'Space';
    if(code.startsWith('Key'))return code.slice(3);
    if(code.startsWith('Digit'))return code.slice(5);
    if(code.startsWith('Numpad'))return ((typeof I18n!=='undefined')?I18n.t('key.numpad'):'Num')+' '+code.slice(6);
    if(code.startsWith('Arrow'))return {ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'}[code];
    return ({Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\',BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'=',Enter:(typeof I18n!=='undefined')?I18n.t('key.enter'):'Enter',Tab:(typeof I18n!=='undefined')?I18n.t('key.tab'):'Tab',Backspace:(typeof I18n!=='undefined')?I18n.t('key.backspace'):'Backspace',Escape:(typeof I18n!=='undefined')?I18n.t('key.escape'):'Esc'})[code]||code;
  }
  const ACCEPTED_KEYS=/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Left|Right|Up|Down)|Space|Semicolon|Quote|Comma|Period|Slash|Backslash|BracketLeft|BracketRight|Minus|Equal)$/;
  // Keep physical held-key information for the existing optional in-game debug overlay.
  const physicalDown=new Set();
  function observePhysicalKey(ev,down){
    if(down){if(!ev.repeat)physicalDown.add(ev.code);}
    else physicalDown.delete(ev.code);
  }
  // Timing/judgement windows (seconds, symmetric radius around note time).
  // Perfect/Great/Good define tiers and max |delta| for a hit; Miss is outside Good.
  const DIFFICULTIES=['Easy','Medium','Hard','Expert'];
  // Human-sized symmetric windows for keyboard play. Difficulty still changes
  // chart density and scoring, not how forgiving a keypress feels.
  const HIT_WINDOWS_MS={
    Easy:{perfect:35,great:70,good:110},
    Medium:{perfect:35,great:70,good:110},
    Hard:{perfect:35,great:70,good:110},
    Expert:{perfect:35,great:70,good:110}
  };
  const HIT_WINDOWS=Object.fromEntries(DIFFICULTIES.map(d=>[
    d,{perfect:HIT_WINDOWS_MS[d].perfect/1000,great:HIT_WINDOWS_MS[d].great/1000,good:HIT_WINDOWS_MS[d].good/1000}
  ]));
  function timingWindows(difficulty=state.song?.difficulty){
    return HIT_WINDOWS[difficulty]||HIT_WINDOWS.Hard;
  }
  function hitWindow(difficulty=state.song?.difficulty){
    return timingWindows(difficulty).good;
  }
  // Report the raw error from the single deterministic clock. Quantizing it
  // used to distort the ms shown in the HUD and could flip a tier at a boundary.
  function normalizeHitDelta(delta){
    return Number.isFinite(delta)?delta:0;
  }
  function judgeHitDelta(delta,difficulty=state.song?.difficulty){
    const w=timingWindows(difficulty),a=Math.abs(delta);
    if(a<=w.perfect)return 'Perfect';
    if(a<=w.great)return 'Great';
    if(a<=w.good)return 'Good';
    return 'Miss';
  }
  // Hybrid continuous accuracy: 1.0 at delta==0, falls smoothly to 0 at Good edge.
  function hitAccuracyFactor(delta,difficulty=state.song?.difficulty){
    const w=timingWindows(difficulty),x=Math.min(1,Math.abs(delta)/w.good);
    return 1-Math.pow(x,1.6);
  }
  function scoreHit(delta,difficulty=state.song?.difficulty,output={}){
    const d=normalizeHitDelta(delta),tier=judgeHitDelta(d,difficulty);
    output.tier=tier;output.hit=tier!=='Miss';
    output.factor=output.hit?hitAccuracyFactor(d,difficulty):0;
    return output;
  }
  // Perspective projection: p is linear progress toward strike (p==1 at receptor).
  function noteProgress(noteTime,visualTime,lookahead=LOOKAHEAD){
    return 1-(noteTime-visualTime)/lookahead;
  }
  function noteTimeAtProgress(progress,visualTime,lookahead=LOOKAHEAD){
    return visualTime+lookahead*(1-progress);
  }
  // All guitar charts are parsed once; changing difficulty never re-decodes audio.
  // Keep original chart/MIDI tracks untouched, and build a separate playable
  // list. With open notes disabled they are not rendered, judged, missed,
  // scored, or included in accuracy; enabling them never needs a reload.
  function playableNotes(track){
    return state.settings.openNotes?track:track.filter(note=>note.kind!=='open');
  }
  function chooseDifficulty(tracks){
    const priority=['Hard','Expert','Medium','Easy'];
    return priority.find(d=>tracks[d]?.length && playableNotes(tracks[d]).length)
      ||priority.find(d=>tracks[d]?.length); // all-open song: still load, explain why it can't play
  }
  function selectTrack(parsed,difficulty){
    if(!parsed.tracks[difficulty]?.length)throw new Error(`Guitar ${difficulty} is not charted for this song.`);
    parsed.difficulty=difficulty;
    parsed.notes=playableNotes(parsed.tracks[difficulty]);
    parsed.duration=parsed.notes.reduce((max,n)=>Math.max(max,n.time,...n.ends),0);
  }
  function syncPlayableTrack(){
    if(!state.song)return;
    const song=state.song;
    const selected=playableNotes(song.tracks[song.difficulty]).length
      ?song.difficulty:chooseDifficulty(song.tracks);
    selectTrack(song,selected);
  }
  function finishGuitarTracks(parsed,tracks){
    parsed.tracks=tracks;
    const chosen=chooseDifficulty(tracks);
    if(!chosen)throw new Error('No playable five-fret guitar difficulty (Easy / Medium / Hard / Expert) was found.');
    selectTrack(parsed,chosen);
    return parsed;
  }
  // song.ini delay is whole milliseconds; .chart [Song] Offset is seconds and
  // has the same sign: positive moves every note later against the audio.
  // delay=0 means "not set", so the chart value wins. getSongTime() subtracts
  // the resolved value once; note times are never shifted in the parsers.
  function resolveSongOffset(parsed,meta={}){
    const base=Number(parsed.offsetSec);
    if(!Number.isFinite(base))throw new Error('Song offset is out of range');
    let sec=base;
    if(meta.delay!==undefined){
      const raw=Number(meta.delay);
      if(!Number.isFinite(raw))throw new Error(`Invalid song.ini delay: ${meta.delay}`);
      const whole=Math.round(raw);
      if(whole!==0)sec=whole/1000;
    }
    if(!Number.isFinite(sec)||Math.abs(sec)>3600)throw new Error('Song offset is out of range');
    parsed.offsetSec=sec;
    return sec;
  }
  // Convert any guitar track to the existing judgement/rendering note model.
  function guitarNotes(raw,tempo,{cutoff=0,openPhrases=[],starPhrases=[]}={}){
    const sortedPhrases=[...starPhrases].sort((a,b)=>a.start-b.start);
    const groups=new Map();
    for(const n of raw){
      if(!groups.has(n.tick))groups.set(n.tick,{tick:n.tick,mask:0,endTicks:Array(6).fill(n.tick)});
      const group=groups.get(n.tick);
      group.mask|=1<<n.lane;
      const endTick=n.endTick-n.tick<cutoff?n.tick:n.endTick;
      group.endTicks[n.lane]=Math.max(group.endTicks[n.lane],endTick);
    }
    return [...groups.values()].sort((a,b)=>a.tick-b.tick).map(n=>{
      if(openPhrases.some(p=>n.tick>=p.start&&(n.tick<p.end||(p.start===p.end&&n.tick===p.end)))){
        const end=Math.max(...n.endTicks);
        n.mask=32;n.endTicks=Array(6).fill(n.tick);n.endTicks[5]=end;
      }
      if((n.mask&32)&&(n.mask&31))throw new Error('Open note combined with a fretted chord.');
      return {...n,time:tempo.tickToSeconds(n.tick),ends:n.endTicks.map(t=>tempo.tickToSeconds(t)),
        lanes:[0,1,2,3,4,5].filter(l=>(n.mask&(1<<l))!==0),
        kind:n.mask===32?'open':(n.mask&(n.mask-1))?'chord':'single',
        starPhrase:sortedPhrases.findIndex(p=>n.tick>=p.start && (n.tick<p.end || n.tick===p.start))};
    });
  }
  const LOOKAHEAD = 1.2;
  // Highway geometry constants shared by render/projection math.
  const HIGHWAY_TOP_Y_FACTOR=.095;
  const HIGHWAY_HIT_Y_FACTOR=.825;
  const HIGHWAY_HIT_WIDTH_FACTOR=.79;
  const HIGHWAY_HIT_WIDTH_MAX=470;
  const HIGHWAY_TOP_WIDTH_RATIO=.58;
  const HIGHWAY_BEND_POW=1.30;
  const HIGHWAY_WIDTH_POW=.93;
  const HIGHWAY_MAX_Q=1.30;
  function highwayLayout(w,h){
    const hitWidth=Math.min(w*HIGHWAY_HIT_WIDTH_FACTOR,HIGHWAY_HIT_WIDTH_MAX);
    return {cx:w*.5,topY:h*HIGHWAY_TOP_Y_FACTOR,hitY:h*HIGHWAY_HIT_Y_FACTOR,hitWidth,topWidth:hitWidth*HIGHWAY_TOP_WIDTH_RATIO};
  }
  function highwayBend(q){return clamp(q,0,HIGHWAY_MAX_Q)**HIGHWAY_BEND_POW;}
  function highwayY(layout,q){return layout.topY+(layout.hitY-layout.topY)*highwayBend(q);}
  function highwayHalf(layout,q){const c=clamp(q,0,HIGHWAY_MAX_Q);return (layout.topWidth+(layout.hitWidth-layout.topWidth)*(c**HIGHWAY_WIDTH_POW))/2;}
  function highwayPoint(w,h,q){
    const layout=highwayLayout(w,h);
    return {y:highwayY(layout,q),half:highwayHalf(layout,q),cx:layout.cx,p:q};
  }
  function progressFromY(w,h,y){
    const layout=highwayLayout(w,h);
    const bend=clamp((y-layout.topY)/(layout.hitY-layout.topY),0,highwayBend(HIGHWAY_MAX_Q));
    return bend**(1/HIGHWAY_BEND_POW);
  }
   // Tamaño máximo del contenido útil de un paquete (chart + audio + portada) ya filtrado.
   const MAX_SNG_BYTES = 256 * 1024 * 1024;
   // Tamaño máximo que se acepta DESCARGAR de Chorus. Los videos y archivos que el juego
   // no usa se descartan al vuelo (no se guardan en memoria), así que no cuentan contra
   // MAX_SNG_BYTES.
   const MAX_SNG_DOWNLOAD_BYTES = 1024 * 1024 * 1024;
  const MAX_SNG_FILE_BYTES = 96 * 1024 * 1024;
  const gameplayIdleWaiters=new Set();
  async function waitForGameplayIdle(){
    while(state.playing)await new Promise(resolve=>gameplayIdleWaiters.add(resolve));
  }
  function flushGameplayIdle(){
    if(state.playing||!gameplayIdleWaiters.size)return;
    for(const resolve of gameplayIdleWaiters)resolve();
    gameplayIdleWaiters.clear();
  }
  let gameplayPlaying=false;
  const state = { screen:'start', settingsOpen:false, song:null, buffer:null, audioCtx:null, songBus:null,
    source:null, musicGain:null, startAtCtx:0, startOffset:0, playStartAtCtx:0, pausedPosition:0, paused:false,
    get playing(){return gameplayPlaying;},
    set playing(value){
      if(value===gameplayPlaying)return;
      gameplayPlaying=value;
      if(typeof syncPortraitGameplay==='function')syncPortraitGameplay();
    },
    settings:{padBindings:[...DEFAULT_PAD_BINDINGS],noteStreak:true,judgementText:'words',judgementPosition:'side',graphicsQuality:'auto',startInFullscreen:false,audioMs:0,visualMs:0,inputMs:0,timingRev:2,noFail:false,openNotes:false,flexChords:true,sfxVolume:70,musicVolume:100,starPowerEffects:false,reduceBattleEffects:false,battleVisualMode:'full'}, keys:[...DEFAULT_KEYS], rebinding:null, pauseDraftDifficulty:null, game:null, cal:null, lastUiTime:0, loadToken:0, loadedMd5:null, packageAudio:null };
