'use strict';
// FRETLINE · rendering.js — classic script, shared global lexical scope.
  // ========================= RENDERING =========================
  // El tamaño CSS solo cambia al redimensionar la pantalla. Leer
  // getBoundingClientRect() después de escribir las barras del HUD fuerza
  // recalcular estilos/layout en cada frame; ResizeObserver evita ese costo.
  // Cada canvas mantiene un único contexto y reutiliza su tamaño/transformación.
  const canvasViews=new WeakMap();
  const portraitQuery=typeof location==='undefined'?null:new URLSearchParams(location.search).get('portrait');
  const portraitModeOverride=portraitQuery==='1'?true:portraitQuery==='0'?false:null;
  const portraitMedia=typeof window!=='undefined'&&typeof window.matchMedia==='function'
    ?window.matchMedia('(orientation: portrait) and (max-width: 600px)'):null;
  const portraitTouchMedia=portraitMedia&&
    window.matchMedia('(orientation: portrait) and (max-width: 600px) and (pointer: coarse)');
  // Gameplay, loading and calibration share the same live opt-in decision.
  const portraitViewport=portraitMedia&&{
    get matches(){
      const mode=portraitModeOverride??portraitModePreference;
      return mode==='auto'?portraitTouchMedia.matches:mode&&portraitMedia.matches;
    },
    addEventListener(type,listener){
      for(const query of [portraitMedia,portraitTouchMedia]){
        if(query.addEventListener)query.addEventListener(type,listener);
        else query.addListener?.(listener);
      }
    }
  };

  function syncPortraitGameplay(){
    if(!portraitViewport)return;
    const active=portraitViewport.matches&&state.screen==='game'&&state.playing&&
      !Multiplayer.active&&!BattleSandbox.active;
    if(active===portraitGameplay)return;
    portraitGameplay=active;
    const root=document.documentElement;
    if(active){
      root.dataset.mobilePortrait='true';
      paintPortraitMeters(state.game);
    }else{
      delete root.dataset.mobilePortrait;
      cancelTouchInput();
    }
    $('portraitLanes').hidden=!active;
    $('portraitPause').hidden=!active;
    TouchInput?.refresh();
    if(typeof PortraitWakeLock!=='undefined')PortraitWakeLock?.sync();
    if(state.screen==='game'&&state.paused)requestAnimationFrame(redrawPausedGameplay);
  }

  function redrawPausedGameplay(){
    if(state.screen==='game'&&state.paused&&state.game&&state.song&&state.buffer)
      drawGame(state.game.lastTime);
  }

  if(portraitViewport){
    const observer=new MutationObserver(syncPortraitGameplay);
    observer.observe($('game'),{attributes:true,attributeFilter:['hidden']});
    portraitViewport.addEventListener('change',syncPortraitGameplay);
  }
  const graphicsSample={last:0,windowMs:0,frames:0,longFrames:0,slowWindows:0,low:false};
  function lowGraphicsQuality(){
    return state.settings.graphicsQuality==='low'||(state.settings.graphicsQuality==='auto'&&graphicsSample.low);
  }
  function gameplayPixelRatio(){
    return Math.min(window.devicePixelRatio||1,lowGraphicsQuality()?1:1.5);
  }
  function resetGraphicsQuality(){
    graphicsSample.last=0;graphicsSample.windowMs=0;
    graphicsSample.frames=0;graphicsSample.longFrames=0;graphicsSample.slowWindows=0;graphicsSample.low=false;
    const game=$('game');
    if(game)game.classList.toggle('low-graphics',lowGraphicsQuality());
  }
  function sampleGraphicsQuality(now){
    if(state.settings.graphicsQuality!=='auto'||graphicsSample.low)return;
    const previous=graphicsSample.last;
    graphicsSample.last=now;
    if(!previous)return;
    const dt=now-previous;
    // A suspended tab or a pause is not a sustained rendering slowdown.
    if(dt<=0||dt>=500||document.hidden){
      graphicsSample.windowMs=0;graphicsSample.frames=0;graphicsSample.longFrames=0;graphicsSample.slowWindows=0;
      return;
    }
    graphicsSample.windowMs+=dt;graphicsSample.frames++;
    if(dt>=25)graphicsSample.longFrames++;
    if(graphicsSample.windowMs<1000)return;
    // Average FPS hides regular missed refreshes on a 60 Hz display.
    const underspeed=graphicsSample.frames*1000<45*graphicsSample.windowMs;
    const uneven=graphicsSample.longFrames*8>=graphicsSample.frames;
    graphicsSample.slowWindows=underspeed||uneven?graphicsSample.slowWindows+1:0;
    graphicsSample.windowMs=0;graphicsSample.frames=0;graphicsSample.longFrames=0;
    if(graphicsSample.slowWindows>=2){
      graphicsSample.low=true;
      $('game').classList.add('low-graphics');
    }
  }
  const canvasObserver=typeof ResizeObserver==='function' ? new ResizeObserver(entries=>{
    let pausedCanvasResized=false;
    for(const entry of entries){
      const view=canvasViews.get(entry.target);
      if(!view)continue;
      const {width,height}=entry.contentRect;
      if((entry.target.id==='gameCanvas'||entry.target.id==='gameBoardBackdrop')&&
        width>0&&height>0&&(view.width!==width||view.height!==height))
        pausedCanvasResized=true;
      view.width=width;view.height=height;
    }
    if(pausedCanvasResized)redrawPausedGameplay();
  }) : null;
  // Textos visibles: las claves viven en js/lang/*.js. Los autotests cargan este
  // módulo sin el motor i18n, así que la traducción se protege con typeof.
  function uiText(key,vars){return typeof I18n!=='undefined'?I18n.t(key,vars):key;}
  const JUDGEMENT_KEYS={Perfect:'judgement.perfect',Great:'judgement.great',Good:'judgement.good',MISS:'judgement.miss'};
  // El tier interno (Perfect/Great/Good/MISS) no cambia: sólo se traduce al pintar.
  function judgementLabel(tier){return tier?uiText(JUDGEMENT_KEYS[tier]||'judgement.miss'):uiText('judgement.ready');}
  // Los motivos del HUD de sincronización son CÓDIGOS internos escritos por
  // judgement/keyboard/gamepad. Se convierten a texto aquí, sin tocar los códigos.
  const SYNC_REASON_KEYS={
    'pausa':'sync.reason.paused','partida terminada':'sync.reason.runEnded',
    'sin partida':'sync.reason.noRun','auto-repetición':'sync.reason.autoRepeat',
    'stamp inválido':'sync.reason.invalidStamp','poder estrella':'sync.reason.starPower',
    'tecla no asignada':'sync.reason.unassigned','ya apretada':'sync.reason.alreadyDown',
    'consumida por Batalla':'sync.reason.battleConsumed',
    'antes de la primera nota':'sync.reason.beforeFirstNote',
    'penalización desactivada':'sync.reason.penaltyOff',
    'ajustes abiertos':'sync.reason.settingsOpen','calibración':'sync.reason.calibration',
    'fuera de partida':'sync.reason.outsideRun'
  };
  function syncReasonText(reason){return reason?uiText(SYNC_REASON_KEYS[reason]||reason):'';}
  function resetGameplayCanvas(view){
    view.dpr=0;
    staticBoard.bitmapDirty=true;
    highwayCache.normal=highwayCache.danger=null;
  }

  function canvasSize(canvas){
    const backdrop=canvas.id==='gameBoardBackdrop';
    let view=canvasViews.get(canvas);
    if(!view){
      const r=canvas.getBoundingClientRect();
      const gameplay=backdrop||canvas.id==='gameCanvas';
      // A cleared or unpainted backdrop must reveal the stage gradient, not opaque black.
      // Use standard compositing so the note canvas preserves the layers underneath.
      const c=canvas.getContext('2d');
      view={c,width:r.width,height:r.height,w:0,h:0,dpr:0,bitmapDirty:false,lost:false,bitmapObserver:null};
      canvasViews.set(canvas,view);
      if(canvasObserver)canvasObserver.observe(canvas);
      if(gameplay){
        canvas.addEventListener('contextlost',()=>{
          // Canceling contextlost blocks native restoration on a 2D canvas.
          view.lost=true;
          resetGameplayCanvas(view);
        });
        canvas.addEventListener('contextrestored',()=>{
          view.lost=false;
          resetGameplayCanvas(view);
          redrawPausedGameplay();
        });
      }
      if(backdrop&&typeof MutationObserver==='function'){
        // Assigning width/height to their current value also clears the bitmap.
        view.bitmapObserver=new MutationObserver(()=>{
          view.bitmapDirty=true;
          redrawPausedGameplay();
        });
        view.bitmapObserver.observe(canvas,{attributes:true,attributeFilter:['width','height']});
      }
    }
    // Fallback para navegadores sin ResizeObserver (mantiene file://).
    if(!canvasObserver){
      const rect=canvas.getBoundingClientRect();
      view.width=rect.width;view.height=rect.height;
    }
    // El canvas puede ser inicialmente invisible; el primer frame visible
    // recoge el tamaño real si el observador todavía no notificó el cambio.
    if(view.width<1||view.height<1){
      const rect=canvas.getBoundingClientRect();
      view.width=rect.width;view.height=rect.height;
    }
    const w=Math.max(1,view.width),h=Math.max(1,view.height);
    view.w=w;view.h=h;
    const lost=view.c?.isContextLost?.()??view.lost;
    if(lost!==view.lost){
      view.lost=lost;
      resetGameplayCanvas(view);
    }
    if(lost||!view.c)return view;
    const dpr=gameplayPixelRatio();
    const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
    if(view.bitmapObserver?.takeRecords().length)view.bitmapDirty=true;
    if(canvas.width!==bw||canvas.height!==bh||view.dpr!==dpr||view.bitmapDirty){
      if(backdrop&&(canvas.width!==bw||canvas.height!==bh))view.bitmapDirty=true;
      if(canvas.width!==bw)canvas.width=bw;
      if(canvas.height!==bh)canvas.height=bh;
      view.bitmapObserver?.takeRecords();
      view.c.setTransform(dpr,0,0,dpr,0,0);
      view.dpr=dpr;
    }
    return view;
  }
  // La geometría de la autopista depende solo de su tamaño, no del tiempo.
  // Los puntos son temporales y se reciclan cada frame: una canción larga
  // deja de producir miles de objetos descartables por segundo.
  const highwayPoints=Array.from({length:64},()=>({y:0,half:0,cx:0,p:0}));
  let geometryWidth=0,geometryHeight=0,geometryGutter='',geometryProfile='',frameGeometry=null;
  function highwayFrame(w,h,gutter='',profile=''){
    if(frameGeometry&&geometryWidth===w&&geometryHeight===h&&geometryGutter===gutter&&geometryProfile===profile){
      frameGeometry.reset();return frameGeometry;
    }
    geometryWidth=w;geometryHeight=h;
    geometryGutter=gutter;
    geometryProfile=profile;
    const portrait=profile==='portrait';
    const layout=portrait
      ?{cx:w/2,topY:Math.min(88,h*.19),hitY:h-Math.min(76,h*.24),hitWidth:w,topWidth:w*.9}
      :highwayLayout(w,h);
    if(gutter){
      const margin=(w-layout.hitWidth)/2;
      const left=Math.max(margin,Math.min(164,w*.48));
      const right=margin;
      layout.hitWidth=w-left-right;
      layout.topWidth=layout.hitWidth*HIGHWAY_TOP_WIDTH_RATIO;
      layout.cx=(gutter==='mirrored'?right:left)+layout.hitWidth/2;
    }
    const {cx,topY,hitY,hitWidth,topWidth}=layout;
    const bottomY=h*1.07;
    let pointIndex=0;
    const board=p=>{
      const q=clamp(p,0,HIGHWAY_MAX_Q);
      // No draw operation retains a point across more than one note.
      const point=highwayPoints[pointIndex++&63];
      point.y=highwayY(layout,q);
      // Width follows the vertical projection here so the straight rails meet the pads' columns.
      point.half=portrait?(topWidth+(hitWidth-topWidth)*highwayBend(q))/2:highwayHalf(layout,q);
      point.cx=cx;
      point.p=q;
      return point;
    };
    const frame={cx,topY,hitY,hitWidth,bottomY,board,portrait,
      reset(){pointIndex=0;},
      notePoint(t,visual){return board(noteProgress(t,visual,LOOKAHEAD));}
    };
    frameGeometry=frame;return frame;
  }
  let lastGameplayFrame=null;
  function gameplayHighwayFrame(w,h){
    const side=!portraitGameplay&&judgementPosition()==='side'&&state.settings.judgementText!=='off';
    const mirrored=side&&BattleSandbox.lefty;
    const frame=highwayFrame(w,h,side?(mirrored?'mirrored':'left'):'',portraitGameplay?'portrait':'');
    if(frame!==lastGameplayFrame){
      const center=mirrored?w-frame.cx:frame.cx;
      const stage=$('stage');
      stage.style.setProperty('--highway-hit-center',`${center}px`);
      stage.style.setProperty('--highway-hit-width',`${frame.hitWidth}px`);
      if(frame.portrait)stage.style.setProperty('--portrait-strike-y',`${frame.hitY}px`);
      if(side){
        const text=$('judgement');
        const edge=center-frame.hitWidth/2-10;
        text.style.setProperty('--judgement-x',`${edge}px`);
        text.style.setProperty('--judgement-y',`${frame.hitY}px`);
        text.style.setProperty('--judgement-room',`${Math.max(0,edge-80)}px`);
      }
      lastGameplayFrame=frame;
    }
    return frame;
  }
  // Draw the expensive highway gradients/rails once per size and rock state.
  // Only the held-fret highlights change from one frame to the next.
  // Enamel body, bright bevel and deeper edge for the five frets, STAR and open.
  const LIGHT_JEWELS=[
    ['#169452','#8ce5b0','#147443'],
    ['#d94061','#ffa1ae','#ac304b'],
    ['#d69816','#ffe19a','#9e680d'],
    ['#327dcc','#9ecbff','#2b63a8'],
    ['#df6d30','#ffc096','#b45125'],
    ['#119bbb','#9de9f4','#087790'],
    ['#6585ba','#bbcff0','#506c9e']
  ];
  const LIGHT_LANE_COLORS=LIGHT_JEWELS.slice(0,5).map(([color])=>color);
  const LIGHT_STAR=LIGHT_JEWELS[5][0];
  const isLightGameplay=()=>document.documentElement?.dataset?.theme==='light';
  function drawLightHighway(c,w,h,fr,inRed){
    const top=fr.board(0),bottom=fr.board(1.27),strike=fr.board(1);
    const sky=c.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#e8edf8');
    sky.addColorStop(.53,'#eeeaf6');
    sky.addColorStop(1,inRed?'#f0d3da':'#f4e8e2');
    c.fillStyle=sky;c.fillRect(0,0,w,h);

    const radius=Math.max(w,h);
    for(const [x,y,core,edge] of [
      [fr.cx-w*.16,h*.26,'#f9fcffdf','#dbeaff00'],
      [fr.cx+w*.17,h*.73,inRed?'#ffd7dc8c':'#fff5ddc4',inRed?'#ffd7dc00':'#fff5dd00']
    ]){
      const ambient=c.createRadialGradient(x,y,0,x,y,radius*.54);
      ambient.addColorStop(0,core);ambient.addColorStop(1,edge);
      c.fillStyle=ambient;c.fillRect(0,0,w,h);
    }

    const laneX=(point,index)=>point.cx+point.half*(index*.4-1);
    const surface=(left,right)=>{
      c.beginPath();c.moveTo(laneX(top,left),top.y);c.lineTo(laneX(top,right),top.y);
      c.lineTo(laneX(bottom,right),bottom.y);c.lineTo(laneX(bottom,left),bottom.y);c.closePath();
    };
    const depth=bottom.y-top.y;
    if(depth<=0)return;
    // All materials start transparent, so the silhouette and rails dissolve into the sky.
    const satin=(clear,mid,near)=>{
      const tint=c.createLinearGradient(0,top.y,0,bottom.y);
      tint.addColorStop(0,clear);tint.addColorStop(.24,mid);tint.addColorStop(1,near);
      return tint;
    };
    c.save();
    surface(0,5);
    c.shadowColor='#5e688b4d';c.shadowBlur=Math.min(28,w*.05);c.shadowOffsetY=9;
    c.fillStyle=satin('#8490af00','#8490af36','#8490af58');c.fill();
    c.restore();
    const lanes=[
      satin('#d7dfef00','#d7dfef','#bfcbe1'),
      satin('#d2daec00','#d2daec','#b9c6dd')
    ];
    for(let lane=0;lane<5;lane++){surface(lane,lane+1);c.fillStyle=lanes[lane%2];c.fill();}

    c.strokeStyle=satin('#6b7b9d00','#6b7b9d30','#6b7b9d52');c.lineWidth=1;
    for(let lane=1;lane<5;lane++){
      c.beginPath();c.moveTo(laneX(top,lane),top.y);c.lineTo(laneX(bottom,lane),bottom.y);c.stroke();
    }
    const frets=satin('#f8fbff00','#f8fbffa0','#f8fbff84');
    const fretShade=satin('#6f80a300','#6f80a326','#6f80a354');
    // Decorative frets use perspective positions, never chart or judgement timing.
    for(const q of [.16,.28,.42,.58,.76,1.01,1.18]){
      const fret=fr.board(q);
      c.beginPath();c.moveTo(laneX(fret,0),fret.y);c.lineTo(laneX(fret,5),fret.y);
      c.strokeStyle=fretShade;c.lineWidth=2.2;c.stroke();
      c.strokeStyle=frets;c.lineWidth=1;c.stroke();
    }

    const rail=satin('#7585a800','#9cacc8','#8395b6');
    const railLip=satin('#f4f8ff00','#f4f8ffbb','#e7edf9d9');
    for(const side of [0,5]){
      c.beginPath();c.moveTo(laneX(top,side),top.y);c.lineTo(laneX(bottom,side),bottom.y);
      c.strokeStyle=rail;c.lineWidth=5;c.stroke();
      c.strokeStyle=railLip;c.lineWidth=1.5;c.stroke();
    }
    c.beginPath();c.moveTo(laneX(strike,0),fr.hitY);c.lineTo(laneX(strike,5),fr.hitY);
    c.strokeStyle=inRed?'#a74b657d':'#7084ab99';c.lineWidth=2;c.stroke();
  }
  function drawBoardUncached(c,w,h,fr,held=0,inRed=false,light=false){
    if(light){drawLightHighway(c,w,h,fr,inRed);return;}
    const bg=c.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#101b35');
    bg.addColorStop(.6,'#101629');
    bg.addColorStop(1,inRed?'#3d111f':'#0b1020');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    // 5 trapezoid lanes and tapered dividers.
    const top=fr.board(0),bottom=fr.board(1.27);
    for(let lane=0;lane<5;lane++){
      function xAt(part,i){return part.cx-part.half+part.half*2*i/5;}
      c.beginPath();c.moveTo(xAt(top,lane),top.y);c.lineTo(xAt(top,lane+1),top.y);
      c.lineTo(xAt(bottom,lane+1),bottom.y);c.lineTo(xAt(bottom,lane),bottom.y);c.closePath();
      c.fillStyle=(lane%2?'#242b42':'#1d253b');c.fill();
      if(held&(1<<lane)){
        const gl=c.createLinearGradient(0,fr.hitY-230,0,fr.hitY+45);
        gl.addColorStop(0,'#00000000');gl.addColorStop(1,LANE_COLORS[lane]+'65');
        c.fillStyle=gl;c.fill();
      }
    }
    c.strokeStyle='#7284a06b';c.lineWidth=2;
    for(let l=0;l<=5;l++){
      const x=(p)=>p.cx-p.half+2*p.half*l/5;
      c.beginPath();c.moveTo(x(top),top.y);c.lineTo(x(bottom),bottom.y);c.stroke();
    }
    for(const sign of [-1,1]){
      c.strokeStyle='#89d6eb7c';c.lineWidth=4;
      c.beginPath();c.moveTo(fr.cx+sign*top.half,top.y);c.lineTo(fr.cx+sign*bottom.half,bottom.y);c.stroke();
    }
    const strike=fr.board(1);
    c.shadowColor=inRed?'#ff4b72':'#91dbff';c.shadowBlur=21;
    // Guía tenue: el punto de golpe real son los receptores de color (ver drawFretReceptors).
    c.strokeStyle=inRed?'#fa758999':'#d6ecff99';c.lineWidth=2.5;
    c.beginPath();c.moveTo(fr.cx-strike.half-9,fr.hitY);c.lineTo(fr.cx+strike.half+9,fr.hitY);c.stroke();c.shadowBlur=0;
    // Subtle perspective haze near the spawn point.
    const haze=c.createLinearGradient(0,top.y-20,0,top.y+160);
    haze.addColorStop(0,'#0f1937');haze.addColorStop(1,'#0f193700');
    c.fillStyle=haze;c.fillRect(0,top.y-20,w,180);
  }
  // Canvas background cache: a single resolution is retained at a time, with
  // at most two variants (normal/danger), to avoid accumulating large bitmaps.
  const highwayCache={w:0,h:0,dpr:0,normal:null,danger:null};
  function getHighwayBitmap(w,h,fr,inRed,light=false){
    const dpr=gameplayPixelRatio();
    if(highwayCache.w!==w||highwayCache.h!==h||highwayCache.dpr!==dpr||highwayCache.frame!==fr||highwayCache.light!==light){
      highwayCache.w=w;highwayCache.h=h;highwayCache.dpr=dpr;highwayCache.frame=fr;highwayCache.light=light;
      highwayCache.normal=null;highwayCache.danger=null;
    }
    const variant=inRed?'danger':'normal';
    if(!highwayCache[variant]){
      const bitmap=document.createElement('canvas');
      bitmap.width=Math.round(w*dpr);bitmap.height=Math.round(h*dpr);
      const bc=bitmap.getContext('2d');
      bc.setTransform(dpr,0,0,dpr,0,0);
      drawBoardUncached(bc,w,h,fr,0,inRed,light);
      highwayCache[variant]=bitmap;
    }
    return highwayCache[variant];
  }
  // Se conserva para la calibración: su lienzo es independiente.
  function drawBoard(c,w,h,fr,held=0,inRed=false){
    c.drawImage(getHighwayBitmap(w,h,fr,inRed),0,0,w,h);
    drawBoardHeld(c,fr,held,inRed);
  }
  const heldGlowCache={top:0,bottom:0,upperHalf:0,strikeHalf:0,cx:0,dpr:0,tiles:Array(5)};
  function prepareHeldGlows(fr,upper,strike,light=false){
    const dpr=gameplayPixelRatio(),cache=heldGlowCache;
    if(cache.top===upper.y&&cache.bottom===fr.hitY&&cache.upperHalf===upper.half&&
       cache.strikeHalf===strike.half&&cache.cx===fr.cx&&cache.dpr===dpr&&cache.light===light)return;
    cache.top=upper.y;cache.bottom=fr.hitY;cache.upperHalf=upper.half;
    cache.strikeHalf=strike.half;cache.cx=fr.cx;cache.dpr=dpr;cache.light=light;
    for(let lane=0;lane<5;lane++){
      const upperLeft=upper.cx-upper.half+2*upper.half*lane/5;
      const upperRight=upperLeft+2*upper.half/5;
      const lowerLeft=strike.cx-strike.half+2*strike.half*lane/5;
      const lowerRight=lowerLeft+2*strike.half/5;
      const tile=cache.tiles[lane]||(cache.tiles[lane]={canvas:document.createElement('canvas'),x:0,y:0,w:0,h:0});
      tile.x=Math.floor(Math.min(upperLeft,lowerLeft));tile.y=Math.floor(upper.y);
      tile.w=Math.max(1,Math.ceil(Math.max(upperRight,lowerRight))-tile.x);
      tile.h=Math.max(1,Math.ceil(fr.hitY)-tile.y);
      tile.canvas.width=Math.ceil(tile.w*dpr);tile.canvas.height=Math.ceil(tile.h*dpr);
      const c=tile.canvas.getContext('2d');
      c.setTransform(dpr,0,0,dpr,-tile.x*dpr,-tile.y*dpr);
      const glow=c.createLinearGradient(0,upper.y,0,fr.hitY+20);
      glow.addColorStop(0,'#00000000');glow.addColorStop(1,light?LIGHT_LANE_COLORS[lane]+'60':LANE_COLORS[lane]+'56');
      c.fillStyle=glow;c.beginPath();
      c.moveTo(upperLeft,upper.y);c.lineTo(upperRight,upper.y);
      c.lineTo(lowerRight,fr.hitY);c.lineTo(lowerLeft,fr.hitY);
      c.closePath();c.fill();
    }
  }
  function drawBoardHeld(c,fr,held,inRed,light=false){
    if(!held)return;
    const upper=fr.board(.62),strike=fr.board(1);
    prepareHeldGlows(fr,upper,strike,light);
    for(let l=0;l<5;l++){
      if(!(held&(1<<l)))continue;
      const tile=heldGlowCache.tiles[l];
      c.drawImage(tile.canvas,tile.x,tile.y,tile.w,tile.h);
    }
    // Keep the strike guide visible above the fret glows.
    c.strokeStyle=light?(inRed?'#a74b657d':'#7084ab99'):(inRed?'#fa758999':'#d6ecff99');c.lineWidth=2.5;
    c.beginPath();c.moveTo(fr.cx-strike.half-9,fr.hitY);
    c.lineTo(fr.cx+strike.half+9,fr.hitY);c.stroke();
  }
  // The static backdrop is only repainted when the layout, danger state or theme changes.
  // No transfiere una imagen de pantalla completa en cada fotograma.
  const staticBoard={width:0,height:0,pixelWidth:0,pixelHeight:0,dpr:0,variant:'',bitmapDirty:true};
  function drawBoardBackground(w,h,fr,inRed,mirrored=false){
    const canvas=$('gameBoardBackdrop');
    const view=canvasSize(canvas),{c}=view;
    if(view.lost||!c)return;
    const dpr=gameplayPixelRatio();
    const variant=inRed?'danger':'normal';
    const light=isLightGameplay();
    if(view.bitmapDirty||staticBoard.bitmapDirty||staticBoard.pixelWidth!==canvas.width||staticBoard.pixelHeight!==canvas.height||
      staticBoard.width!==w||staticBoard.height!==h||staticBoard.dpr!==dpr||
      staticBoard.variant!==variant||staticBoard.frame!==fr||staticBoard.mirrored!==mirrored||staticBoard.light!==light){
      if(mirrored){c.save();c.translate(w,0);c.scale(-1,1);}
      c.drawImage(getHighwayBitmap(w,h,fr,inRed,light),0,0,view.w,view.h);
      if(mirrored)c.restore();
      staticBoard.pixelWidth=canvas.width;staticBoard.pixelHeight=canvas.height;
      staticBoard.width=w;staticBoard.height=h;
      staticBoard.dpr=dpr;staticBoard.variant=variant;staticBoard.frame=fr;staticBoard.mirrored=mirrored;staticBoard.light=light;
      view.bitmapDirty=staticBoard.bitmapDirty=false;
    }
  }
  function prepareGameplayGraphics(){
    syncPortraitGameplay();
    if(portraitGameplay)TouchInput?.refresh();
    const {c,w,h,lost}=canvasSize($('gameCanvas')),fr=gameplayHighwayFrame(w,h);
    drawBoardBackground(w,h,fr,false);
    if(lost||!c)return;
    const light=isLightGameplay();
    getHighwayBitmap(w,h,fr,true,light);
    prepareReceptors(fr.board(1).half*2/5,light);
    prepareTailSprites(light);
    if(!lowGraphicsQuality())drawBoardHeld(c,fr,31,false,light);
    if(!fr.portrait)drawFretKeys(c,fr,light);
    if(light)for(let lane=0;lane<7;lane++)lightNoteSprite(lane);
    if(BattleSandbox.active)prepareBrokenReceptor();
    c.clearRect(0,0,w,h);
  }

  // Pre-rendered jewels: the old per-note shadowBlur and star halo made dense
  // two/three-note chords expensive. Only these 11 sprites use blur, ONCE.
  // All per-frame drawing uses fast drawImage with no canvas shadow effects.
  const noteSprites=new Map();
  function starPath(c,outer,inner){
    c.beginPath();
    for(let i=0;i<10;i++){
      const angle=-Math.PI/2+i*Math.PI/5;
      const radius=i%2?inner:outer;
      const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
      if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.closePath();
  }
  function noteSprite(lane,star){
    // Every star note shares the same electric-cyan sprite. Pre-rendering it
    // once keeps double/triple star chords inexpensive to draw.
    const key=star?5:lane;
    if(noteSprites.has(key))return noteSprites.get(key);
    const bitmap=document.createElement('canvas');
    bitmap.width=bitmap.height=160;
    const c=bitmap.getContext('2d');c.translate(80,80);
    const color=lane===5?'#eafaff':LANE_COLORS[lane];
    if(star){
      // Smooth, softly beveled five-point silhouette. A vivid cyan body and
      // cool highlights make the power notes legible without oversized flares.
      c.save();
      c.lineJoin='round';
      c.shadowColor='#14e5ff';c.shadowBlur=16;
      const grad=c.createLinearGradient(0,-44,0,42);
      grad.addColorStop(0,'#edffff');
      grad.addColorStop(.25,'#70faff');
      grad.addColorStop(.58,'#16dfff');
      grad.addColorStop(1,'#1975e7');
      starPath(c,45,26);c.fillStyle=grad;c.fill();
      c.restore();
      c.lineJoin='round';
      starPath(c,45,26);c.lineWidth=5;c.strokeStyle='#d8fcff';c.stroke();
      starPath(c,36,21);c.lineWidth=2.5;c.strokeStyle='#30bdfac4';c.stroke();
      // A subtle glassy facet follows the silhouette, rather than adding a
      // different symbol inside the star.
      c.save();c.globalAlpha=.46;c.fillStyle='#ffffff';
      c.beginPath();c.moveTo(0,-34);c.lineTo(12,-15);c.lineTo(30,-12);
      c.lineTo(12,-5);c.lineTo(0,7);c.lineTo(-12,-5);c.lineTo(-30,-12);c.lineTo(-12,-15);c.closePath();c.fill();
      c.restore();
      c.save();c.strokeStyle='#bafaff';c.lineWidth=2;c.globalAlpha=.65;
      c.beginPath();c.moveTo(-28,15);c.lineTo(-18,20);c.lineTo(-13,31);c.stroke();
      c.restore();
    }else{
      c.save();c.shadowColor=color;c.shadowBlur=12;c.fillStyle=color;
      c.beginPath();c.moveTo(-36,-34);c.lineTo(36,-34);
      c.lineTo(44,0);c.lineTo(30,34);c.lineTo(-30,34);
      c.lineTo(-44,0);c.closePath();c.fill();c.restore();
      c.fillStyle='#ffffff80';c.beginPath();
      c.moveTo(-29,-25);c.lineTo(0,-6);c.lineTo(29,-25);c.closePath();c.fill();
    }
    noteSprites.set(key,bitmap);
    return bitmap;
  }
  const lightNoteSprites=[];
  function lightNoteSprite(key){
    if(lightNoteSprites[key])return lightNoteSprites[key];
    const bitmap=document.createElement('canvas'),open=key===6;
    bitmap.width=open?96:160;bitmap.height=open?32:160;
    const c=bitmap.getContext('2d');
    if(open){
      c.beginPath();roundedRect(c,4,4,88,24,12);
    }else{
      c.translate(80,80);
      if(key===5)starPath(c,45,26);
      else{
        c.beginPath();c.moveTo(-36,-34);c.lineTo(36,-34);c.lineTo(44,0);
        c.lineTo(30,34);c.lineTo(-30,34);c.lineTo(-44,0);c.closePath();
      }
    }
    const [color,bevel,edge]=LIGHT_JEWELS[key];
    const top=open?4:key===5?-45:-34,bottom=open?28:key===5?39:34;
    const face=c.createLinearGradient(0,top,0,bottom);
    face.addColorStop(0,'#ffffff');face.addColorStop(.12,bevel);
    face.addColorStop(.44,color);face.addColorStop(.77,color);face.addColorStop(1,edge);
    c.save();c.shadowColor=edge+'88';c.shadowBlur=9;c.shadowOffsetY=6;
    c.fillStyle=face;c.fill();c.restore();
    const rim=c.createLinearGradient(0,top,0,bottom);
    rim.addColorStop(0,bevel);rim.addColorStop(.5,color);rim.addColorStop(1,edge);
    c.lineJoin='round';c.lineWidth=3;c.strokeStyle=rim;c.stroke();
    lightNoteSprites[key]=bitmap;
    return bitmap;
  }
  function drawGem(c,x,y,width,height,lane,alpha,star=false,light=false){
    if(alpha<=0)return;
    const sprite=light?lightNoteSprite(star?5:lane):noteSprite(lane,star);
    const dw=width*1.65,dh=height*2;
    c.save();c.globalAlpha=alpha;
    c.drawImage(sprite,x-dw/2,y-dh/2,dw,dh);
    c.restore();
  }
  const NO_NOTE_SHIFT={x:0,y:0};
  function roundedRect(c,x,y,w,h,radius){
    if(typeof c.roundRect==='function')c.roundRect(x,y,w,h,radius);
    else c.rect(x,y,w,h);
  }
  const openGem=document.createElement('canvas');
  openGem.width=96;openGem.height=32;
  {
    const c=openGem.getContext('2d');
    c.fillStyle='#dcf2ff';c.beginPath();roundedRect(c,0,0,96,32,14);c.fill();
  }
  // Prewarm sprites before any song reaches a dense first chord.
  for(let lane=0;lane<6;lane++){
    if(lane<5)noteSprite(lane,false);
    noteSprite(lane,true);
  }
  function drawNote(c,fr,n,visual,s,starEligible=false,light=false){
    const result=s.result,held=s.held;
    const chord=n.kind==='chord';
    const hitMask=chord?s.hitMask:(result===1?n.mask:0);
    const playableMask=result===2 ? 0 : n.mask & ~hitMask;
    const drawnTails=chord ? (playableMask|held) : (result===1?held:n.mask);
    if(result===-1||!drawnTails&&!playableMask)return;
    let p=fr.notePoint(n.time,visual);
    if(p.p<-.12 || p.p>1.19&&!held)return;
    const fade=clamp((p.p+.04)/.21,0,1);
    const alpha=light?fade*fade*(3-2*fade):fade;
    for(const l of n.lanes){
      const bit=1<<l;
      if(!(drawnTails&bit)||n.ends[l]<=n.time+1e-6)continue;
      const isHeld=!!(held&bit);
      const head=fr.notePoint(isHeld?visual:n.time,visual),tail=fr.notePoint(n.ends[l],visual);
      if(tail.p>1.20||head.p<-.2)continue;
      const a=fr.board(clamp(head.p,0,1)),b=fr.board(clamp(tail.p,0,1));
      const noteShift=BattleSandbox.active?BattleSandbox.noteOffset(l,visual,n.time):NO_NOTE_SHIFT;
      const xA=fr.cx-a.half+(l===5?.5:(l+.5)/5)*a.half*2+noteShift.x;
      const xB=fr.cx-b.half+(l===5?.5:(l+.5)/5)*b.half*2+noteShift.x;
      const laneW=a.half*2/5;
      const tailWidth=l===5?a.half*1.7:laneW*.33;
      const battleAlpha=BattleSandbox.active?BattleSandbox.noteOpacity(l,visual,n.time):1;
      drawTailSprite(c,xA,head.y+noteShift.y,xB,b.y+noteShift.y,tailWidth,
         starEligible?6:l,alpha*battleAlpha,.22,.70,light);
    }
    if(result===1||result===2||!playableMask)return;
    if(n.kind==='open'){
      const span=p.half*1.8;
      const noteShift=BattleSandbox.active?BattleSandbox.noteOffset(5,visual,n.time):NO_NOTE_SHIFT;
      c.save();c.globalAlpha=alpha*(BattleSandbox.active?BattleSandbox.noteOpacity(5,visual,n.time):1);
       c.drawImage(light?lightNoteSprite(6):openGem,fr.cx-span/2+noteShift.x,p.y-8+noteShift.y,span,16);c.restore();
       if(starEligible)drawGem(c,fr.cx+noteShift.x,p.y+noteShift.y,Math.min(p.half*.48,58),31,5,alpha*(BattleSandbox.active?BattleSandbox.noteOpacity(5,visual,n.time):1),true,light);
    }else for(const l of n.lanes){
      if(!(playableMask&(1<<l)))continue;
      const noteShift=BattleSandbox.active?BattleSandbox.noteOffset(l,visual,n.time):NO_NOTE_SHIFT;
      const x=fr.cx-p.half+(l+.5)*p.half*2/5+noteShift.x;
      const width=p.half*2/5*.72;
       drawGem(c,x,p.y+noteShift.y,width,clamp(19+p.p*13,11,32),l,alpha*(BattleSandbox.active?BattleSandbox.noteOpacity(l,visual,n.time):1),starEligible,light);
      if(BattleSandbox.active&&n.battleExtraLane===l&&BattleSandbox.noteOpacity(l,visual,n.time)>0){
        c.save();c.lineWidth=2.5;c.strokeStyle='#ffffff';
        c.beginPath();c.arc(x,p.y+noteShift.y,Math.min(width*.55,28),0,2*Math.PI);c.stroke();
        c.fillStyle='#ffffff';c.textAlign='center';c.font='900 11px system-ui';
        c.fillText('+',x,p.y+4+noteShift.y);c.restore();
      }
    }
  }
  // A missed long note must keep its tail until that tail has passed the hit
  // line. We draw it without glow and with strongly desaturated, translucent
  // colors so it reads as a *missed* note, not a still-playable note.
  const MISSED_TAIL_COLORS=LANE_COLORS.map(hex=>{
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    return '#'+rgb.map(v=>Math.round(v*.22+145*.78).toString(16).padStart(2,'0')).join('');
  });
  const tailColors=[...LANE_COLORS,'#f0f9ff','#9ae9ff',...MISSED_TAIL_COLORS,'#a4a7b2'];
  const tailTileSize=12,tailTileCount=7;
  let tailAtlas=null,lightTailAtlas=null;
  function prepareTailSprites(light=false){
    const cached=light?lightTailAtlas:tailAtlas;
    if(cached)return cached;
    const atlas=document.createElement('canvas');
    atlas.width=tailTileSize*((1<<tailTileCount)-1);
    atlas.height=tailTileSize*tailColors.length;
    const c=atlas.getContext('2d');
    for(let color=0;color<tailColors.length;color++){
      const y=color*tailTileSize;
      if(light&&color<7){
        const [body,bevel,edge]=LIGHT_JEWELS[color===5?6:color===6?5:color];
        const ribbon=c.createLinearGradient(0,y,0,y+tailTileSize);
        ribbon.addColorStop(0,edge+'70');
        ribbon.addColorStop(.22,body+'b8');
        ribbon.addColorStop(.48,bevel+'e6');
        ribbon.addColorStop(.62,body+'b8');
        ribbon.addColorStop(1,edge+'70');
        c.fillStyle=ribbon;
      }else c.fillStyle=tailColors[color];
      for(let i=0;i<tailTileCount;i++){
        const width=tailTileSize<<i;
        const x=width-tailTileSize;
        c.beginPath();roundedRect(c,x,y,width,tailTileSize,tailTileSize/2);c.fill();
      }
    }
    if(light)lightTailAtlas=atlas;else tailAtlas=atlas;
    return atlas;
  }
  function blitTail(c,length,thickness,color,atlas){
    const toWidth=length+thickness;
    const column=Math.min(tailTileCount-1,Math.max(0,Math.round(Math.log2(toWidth/thickness))));
    const width=tailTileSize<<column;
    c.drawImage(atlas,width-tailTileSize,color*tailTileSize,width,tailTileSize,
      -thickness/2,-thickness/2,toWidth,thickness);
  }
  function drawTailSprite(c,x1,y1,x2,y2,thickness,color,alpha,outer,inner,light=false){
    if(alpha<=0)return;
    const dx=x2-x1,dy=y2-y1,length=Math.sqrt(dx*dx+dy*dy);
    if(!length||!alpha)return;
    const atlas=prepareTailSprites(light);
    c.save();c.translate(x1,y1);c.rotate(Math.atan2(dy,dx));
    if(!light&&!lowGraphicsQuality()){
      c.globalAlpha=alpha*outer;
      blitTail(c,length,thickness*1.4,color,atlas);
    }
    c.globalAlpha=alpha*(light&&color<7?.94:inner);blitTail(c,length,thickness,color,atlas);
    c.restore();
  }
  function drawMissedSustain(c,fr,n,visual,lanesMask=null,showMissedHead=true,light=false){
    const head=fr.notePoint(n.time,visual);
    if(head.p<-.12)return;
    for(const l of n.lanes){
      if(lanesMask!==null&&!(lanesMask&(1<<l)))continue;
      if(n.ends[l]<=visual||n.ends[l]<=n.time+1e-6)continue;
      const tail=fr.notePoint(n.ends[l],visual);
      // The tail may start above the far edge or behind the hit line, but
      // only the visible part of the highway should be drawn.
      const a=fr.board(clamp(head.p,0,1)),b=fr.board(clamp(tail.p,0,1));
      const noteShift=BattleSandbox.active?BattleSandbox.noteOffset(l,visual,n.time):NO_NOTE_SHIFT;
      const xA=fr.cx-a.half+(l===5?.5:(l+.5)/5)*a.half*2+noteShift.x;
      const xB=fr.cx-b.half+(l===5?.5:(l+.5)/5)*b.half*2+noteShift.x;
      const laneW=a.half*2/5;
      const width=l===5?a.half*1.7:laneW*.33;
      drawTailSprite(c,xA,a.y+noteShift.y,xB,b.y+noteShift.y,width,7+l,1,.12,.37,light);
    }
    // Show the missed head fading off the near edge naturally. The tail
    // remains visible even after the head has moved below the screen.
    if(showMissedHead&&head.p<=1.18){
      const alpha=.30*clamp((head.p+.04)/.21,0,1);
      if(n.kind==='open'){
        c.save();c.globalAlpha=alpha;c.fillStyle='#b7bac4';
        c.fillRect(fr.cx-head.half*.9,head.y-7,head.half*1.8,14);c.restore();
      }else for(const l of n.lanes){
        if(lanesMask!==null&&!(lanesMask&(1<<l)))continue;
        const x=fr.cx-head.half+(l+.5)*head.half*2/5;
        const width=head.half*2/5*.72,height=clamp(19+head.p*13,11,32);
        c.save();c.globalAlpha=alpha;c.fillStyle=MISSED_TAIL_COLORS[l];
        c.beginPath();c.moveTo(x-width*.7,head.y-height*.5);
        c.lineTo(x+width*.7,head.y-height*.5);
        c.lineTo(x+width*.8,head.y);c.lineTo(x+width*.55,head.y+height*.5);
        c.lineTo(x-width*.55,head.y+height*.5);c.lineTo(x-width*.8,head.y);
        c.closePath();c.fill();c.restore();
      }
    }
  }
  // Draw the current binding beneath each fret receptor (always on-screen).
  // This is strictly visual: it reads state.keys without changing inputs or timing.
  // Receptor = el "agujero" donde cae cada nota. Tiene la misma silueta que la gema,
  // un poco más grande, para que se vea que la nota entra ahí. Se dibuja ANTES de las
  // notas (debajo) y la letra de la tecla va DESPUÉS (encima).
  function receptorPath(c,x,y,laneW,scale){
    const sx=laneW*.007425*scale,sy=.4*scale; // mismas proporciones que noteSprite al llegar a la línea
    c.beginPath();
    c.moveTo(x-44*sx,y);c.lineTo(x-36*sx,y-34*sy);c.lineTo(x+36*sx,y-34*sy);
    c.lineTo(x+44*sx,y);c.lineTo(x+30*sx,y+34*sy);c.lineTo(x-30*sx,y+34*sy);c.closePath();
  }
  const receptorSprites={laneWidth:0,dpr:0,low:false,width:0,height:100,images:Array(10)};
  function prepareReceptors(laneWidth,light=false){
    const dpr=gameplayPixelRatio(),low=lowGraphicsQuality(),cache=receptorSprites;
    if(cache.laneWidth===laneWidth&&cache.dpr===dpr&&cache.low===low&&cache.light===light)return;
    cache.laneWidth=laneWidth;cache.dpr=dpr;cache.low=low;cache.light=light;
    cache.width=Math.ceil(laneWidth+64);
    const x=cache.width/2,y=cache.height/2,scale=laneWidth<70?1.2:1.3;
    for(let i=0;i<10;i++){
      const sprite=cache.images[i]||(cache.images[i]=document.createElement('canvas'));
      sprite.width=Math.ceil(cache.width*dpr);sprite.height=Math.ceil(cache.height*dpr);
      const c=sprite.getContext('2d'),pressed=i>=5,color=(light?LIGHT_LANE_COLORS:LANE_COLORS)[i%5];
      c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin='round';
      receptorPath(c,x,y,laneWidth,scale);
      if(light){
        const [,bevel,edge]=LIGHT_JEWELS[i%5];
        const glass=c.createLinearGradient(0,y-19,0,y+19);
        glass.addColorStop(0,'#ffffffec');
        glass.addColorStop(.54,pressed?bevel:bevel+'50');
        glass.addColorStop(1,pressed?color:bevel+'a8');
        c.shadowColor=edge+(pressed?'85':'40');c.shadowBlur=low?0:pressed?11:5;
        c.shadowOffsetY=2;c.fillStyle=glass;c.fill();
        c.shadowBlur=0;c.shadowOffsetY=0;
        c.lineWidth=pressed?2.5:1.8;c.strokeStyle=pressed?edge:color;c.stroke();
        receptorPath(c,x,y,laneWidth,1);
        c.lineWidth=1.1;c.strokeStyle='#ffffffb8';c.stroke();
        continue;
      }
      c.shadowColor=color;c.shadowBlur=low?0:pressed?22:10;
      c.fillStyle=pressed?color:'#050812e6';c.fill();
      c.lineWidth=pressed?4:3.2;c.strokeStyle=pressed?'#ffffff':color;c.stroke();
      c.shadowBlur=0;
      receptorPath(c,x,y,laneWidth,1);
      c.lineWidth=1.5;c.strokeStyle=pressed?'#ffffffaa':color+'66';c.stroke();
    }
  }
  function drawFretReceptors(c,fr,held,light=false){
    const strike=fr.board(1),laneWidth=strike.half*2/5;
    prepareReceptors(laneWidth,light);
    const cache=receptorSprites,top=fr.hitY-cache.height/2;
    for(let lane=0;lane<5;lane++){
      const x=fr.cx-strike.half+(lane+.5)*laneWidth;
      c.drawImage(cache.images[lane+((held&(1<<lane))?5:0)],x-cache.width/2,top,cache.width,cache.height);
    }
  }
  // Letra de la tecla de cada carril, centrada en su receptor. Blanca con contorno oscuro
  // para leerse tanto sobre el hueco como sobre una nota que pasa por encima.
  const fretLabelCodes=Array(5),fretLabels=Array(5);
  const fretLabelTiles=Array.from({length:5},()=>({}));
  let fretFontLaneWidth=0,fretFont='',fretFontSize=0;
  function prepareTextTile(tile,text,font,size,color,blur=0,shadow=color,outline=0,maxWidth=Infinity,middle=false,fixedWidth=false,outlineColor='#0a0d1aee'){
    const dpr=gameplayPixelRatio();
    if(tile.text===text&&tile.font===font&&tile.color===color&&tile.blur===blur&&tile.dpr===dpr&&tile.maxWidth===maxWidth)return;
    const canvas=tile.canvas||(tile.canvas=document.createElement('canvas'));
    const c=tile.context||(tile.context=canvas.getContext('2d'));
    const pad=Math.max(4,blur*2,outline);
    c.font=font;
    const textWidth=fixedWidth?maxWidth:Math.min(maxWidth,c.measureText(text).width);
    tile.width=Math.ceil(textWidth+pad*2);
    tile.height=Math.ceil(size*1.6+pad*2);
    tile.baseline=middle?tile.height/2:pad+size;
    const widthPx=Math.ceil(tile.width*dpr),heightPx=Math.ceil(tile.height*dpr);
    if(canvas.width!==widthPx)canvas.width=widthPx;
    if(canvas.height!==heightPx)canvas.height=heightPx;
    c.setTransform(dpr,0,0,dpr,0,0);c.font=font;
    c.clearRect(0,0,widthPx/dpr,heightPx/dpr);
    c.textAlign='center';c.textBaseline=middle?'middle':'alphabetic';
    c.fillStyle=color;
    if(blur>0)c.shadowColor=shadow;
    if(c.shadowBlur!==blur)c.shadowBlur=blur;
    const width=Math.min(maxWidth,tile.width-pad*2);
    if(outline){
      c.strokeStyle=outlineColor;c.lineJoin='round';c.lineWidth=outline;
      c.strokeText(text,tile.width/2,tile.baseline,width);
    }
    c.fillText(text,tile.width/2,tile.baseline,width);
    tile.text=text;tile.font=font;tile.color=color;tile.blur=blur;tile.dpr=dpr;tile.maxWidth=maxWidth;
  }
  function blitText(c,tile,x,y,scale=1){
    const width=tile.width*scale,height=tile.height*scale;
    c.drawImage(tile.canvas,x-width/2,y-tile.baseline*scale,width,height);
  }
  function drawFretKeys(c,fr,light=false){
    const strike=fr.board(1),laneWidth=strike.half*2/5;
    if(fretFontLaneWidth!==laneWidth){
      fretFontLaneWidth=laneWidth;fretFontSize=Math.min(17,Math.max(11,laneWidth*.21));
      fretFont=`800 ${fretFontSize}px system-ui`;
    }
    const lefty=BattleSandbox.lefty;
    for(let lane=0;lane<5;lane++){
      const code=state.keys[lane];
      if(fretLabelCodes[lane]!==code){fretLabelCodes[lane]=code;fretLabels[lane]=keyLabel(code);}
      const x=fr.cx-strike.half+(lane+.5)*laneWidth,label=fretLabels[lane],maxW=laneWidth*.5;
      const tile=fretLabelTiles[lane];
      if(light)prepareTextTile(tile,label,fretFont,fretFontSize,'#272542',0,'#fff',1.4,maxW,true,false,'#f7f8fccc');
      else prepareTextTile(tile,label,fretFont,fretFontSize,'#ffffff',0,'#000000',4,maxW,true);
      // Undo the Canvas text mirror; the key's color and physical binding stay unchanged.
      if(lefty){c.save();c.translate(2*x,0);c.scale(-1,1);}
      blitText(c,tile,x,fr.hitY+1);
      if(lefty)c.restore();
    }
  }
  // Mark the broken fret RECEPTOR (the actual colored key/hole), not only
  // the distant highway. It is a sandbox-only visual; input is handled elsewhere.
  const brokenSprite={canvas:null,dpr:0,low:false,size:124};
  function prepareBrokenReceptor(){
    const sprite=brokenSprite,dpr=gameplayPixelRatio(),low=lowGraphicsQuality();
    if(sprite.dpr===dpr&&sprite.low===low)return;
    const canvas=sprite.canvas||(sprite.canvas=document.createElement('canvas'));
    const x=sprite.size/2,y=x;
    canvas.width=Math.ceil(sprite.size*dpr);canvas.height=canvas.width;
    const c=canvas.getContext('2d');
    c.setTransform(dpr,0,0,dpr,0,0);
    c.shadowColor='#ff254e';c.shadowBlur=low?0:24;
    c.fillStyle='#28040d';c.strokeStyle='#ff527b';c.lineWidth=4;
    c.beginPath();roundedRect(c,x-25,y-21,50,44,10);c.fill();c.stroke();
    c.shadowBlur=0;c.strokeStyle='#fff3f3';c.lineWidth=5;c.lineCap='round';
    c.beginPath();c.moveTo(x-12,y-11);c.lineTo(x+12,y+13);
    c.moveTo(x+12,y-11);c.lineTo(x-12,y+13);c.stroke();
    sprite.dpr=dpr;sprite.low=low;
  }
  function drawBattleBrokenReceptor(c,fr){
    const broken=BattleSandbox.brokenLane();if(!broken)return;
    const lane=broken.lane,strike=fr.board(1),laneWidth=strike.half*2/5;
    const x=fr.cx-strike.half+(lane+.5)*laneWidth,y=fr.hitY;
    prepareBrokenReceptor();
    const size=brokenSprite.size;
    c.drawImage(brokenSprite.canvas,x-size/2,y-size/2,size,size);
  }
  // One time line: judgement time in, visual time out. visualMs shifts the
  // gems on screen (calibration has a real effect) without touching judgement.
  function projectVisualTime(judgeTime){ return visualPositionAt(judgeTime); }
  const visibleNotes={notes:null,time:-Infinity,startIndex:0,endIndex:0};
  const overlayText={w:0,tier:null,error:0,mode:'',label:'',streak:0,streakLabel:'',streakTitle:null,
    judgeFont:'',streakFont:'',streakTitleFont:'',judgeSize:0,streakSize:0,streakTitleSize:0};
  const judgementTile={},streakTile={},streakTitleTile={};
  function prepareOverlayText(w){
    if(overlayText.w===w)return;
    overlayText.w=w;
    overlayText.judgeSize=Math.min(w*.073,32);
    overlayText.streakSize=Math.min(w*.115,50);
    overlayText.streakTitleSize=Math.min(w*.05,22);
    overlayText.judgeFont=`900 ${overlayText.judgeSize}px system-ui`;
    overlayText.streakFont=`900 ${overlayText.streakSize}px system-ui`;
    overlayText.streakTitleFont=`800 ${overlayText.streakTitleSize}px system-ui`;
  }
  function noteLowerBound(notes,time){
    let low=0,high=notes.length;
    while(low<high){
      const middle=(low+high)>>>1;
      if(notes[middle].time<time)low=middle+1;else high=middle;
    }
    return low;
  }
  function advanceVisibleNotes(notes,time){
    const first=time-.35,last=time+LOOKAHEAD+.25;
    if(visibleNotes.notes!==notes||time<visibleNotes.time||time-visibleNotes.time>2){
      visibleNotes.notes=notes;
      visibleNotes.startIndex=noteLowerBound(notes,first);
      visibleNotes.endIndex=visibleNotes.startIndex;
    }
    visibleNotes.time=time;
    while(visibleNotes.startIndex<notes.length&&notes[visibleNotes.startIndex].time<first)visibleNotes.startIndex++;
    if(visibleNotes.endIndex<visibleNotes.startIndex)visibleNotes.endIndex=visibleNotes.startIndex;
    while(visibleNotes.endIndex<notes.length&&notes[visibleNotes.endIndex].time<=last)visibleNotes.endIndex++;
  }
  function drawHighwayJudgement(c,w,fr,g,time,light=false){
    const mode=state.settings.judgementText;
    const age=time-g.lastTierAt;
    if((!fr.portrait&&judgementPosition()!=='guitar')||mode==='off'||!g.lastTier||age>=.42)return;
    const life=clamp(1-age/.42,0,1);
    const color=light
      ?(g.lastTier==='MISS'?'#a82749':g.lastTier==='Perfect'?'#176447':g.lastTier==='Good'?'#78570e':'#284e95')
      :(g.lastTier==='MISS'?'#ff7799':g.lastTier==='Perfect'?'#89ffe1':g.lastTier==='Good'?'#ffd78c':'#b9d5ff');
    prepareOverlayText(w);
    if(overlayText.tier!==g.lastTier||overlayText.mode!==mode||overlayText.error!==g.lastError){
      overlayText.tier=g.lastTier;overlayText.mode=mode;overlayText.error=g.lastError;
      overlayText.label=judgementText(mode,g.lastTier,g.lastError);
    }
    // Repaint a fixed backing store on judgement changes instead of reallocating
    // a bitmap on each new label or signed millisecond value.
    prepareTextTile(judgementTile,overlayText.label,overlayText.judgeFont,overlayText.judgeSize,
      color,0,color,0,Math.ceil(overlayText.judgeSize*8),false,true);
    const offset=fr.portrait?Math.min(170,(fr.hitY-fr.topY)*.48):88;
    c.save();c.globalAlpha=life;blitText(c,judgementTile,w/2,fr.hitY-offset);c.restore();
  }
  function drawGame(judgeTime){
    const visual=projectVisualTime(judgeTime);
    const {c,w,h,lost}=canvasSize($('gameCanvas')),fr=gameplayHighwayFrame(w,h),g=state.game;
    if(fr.portrait)TouchInput?.refresh();
    const red=(!state.settings.noFail||BattleSandbox.active)&&g.meter<.20;
    const low=lowGraphicsQuality();
    const mirrored=BattleSandbox.lefty;
    // Sólo las notas/teclas se repintan; la autopista está en otro Canvas.
    drawBoardBackground(w,h,fr,red,mirrored);
    if(lost||!c)return;
    const light=isLightGameplay();
    // Stage 2 receiver-only visual movement (no judgement/time/audio changes).
    if(BattleSandbox.active)BattleSandbox.visualFrame(visual);
    c.clearRect(0,0,w,h);
    if(mirrored){c.save();c.translate(w,0);c.scale(-1,1);}
    if(!low)drawBoardHeld(c,fr,g.held,red,light);
    if(light&&g.lastTier&&g.lastTier!=='MISS'){
      const flashAge=judgeTime-g.flashAt;
      if(flashAge>=0&&flashAge<.12){
        const strike=fr.board(1);
        c.save();c.globalAlpha=.72*(1-flashAge/.12);
        c.fillStyle=g.powerActive?LIGHT_STAR:'#465b9a';
        c.fillRect(fr.cx-strike.half,fr.hitY-2,strike.half*2,4);
        c.restore();
      }
    }
    drawFretReceptors(c,fr,g.held,light);
    if(g.powerActive){
      if(!low){c.fillStyle=light?'#14a8cb16':'#5bdcff12';c.fillRect(0,0,w,h);}
      c.strokeStyle=light?'#087d9f':'#64eaffaa';c.lineWidth=4;c.strokeRect(2,2,w-4,h-4);
    }
    // Paint feedback under the notes so the next chord stays readable.
    drawHighwayJudgement(c,w,fr,g,judgeTime,light);
    const notes=state.song.notes;
    advanceVisibleNotes(notes,visual);
    // Missed sustain tails stay visible independently of g.next. They can
    // outlast many short notes, so a fixed g.next-8 window is not sufficient.
    for(const i of g.missedSustains){
      const n=notes[i];
      let active=false;
      for(const lane of n.lanes)if(n.ends[lane]>visual){active=true;break;}
      if(!active){g.missedSustains.delete(i);continue;}
      drawMissedSustain(c,fr,n,visual,g.states[i].missMask||n.mask,true,light);
    }
    // Hit notes whose sustain was released early: gray tail, no missed head.
    // A separate map keeps these visible well beyond the g.next-8 window.
    for(const i of g.releasedSustains.keys()){
      const mask=g.releasedSustains.get(i);
      const n=notes[i];
      let remaining=0;
      for(const lane of n.lanes)if(n.ends[lane]>visual)remaining|=mask&(1<<lane);
      if(!remaining){g.releasedSustains.delete(i);continue;}
      if(remaining!==mask)g.releasedSustains.set(i,remaining);
      drawMissedSustain(c,fr,n,visual,remaining,false,light);
    }
    // Active sustains can outlast dozens of notes: don't crop them when
    // g.next advances beyond the bounded upcoming-note draw window.
    const start=visibleNotes.startIndex;
    for(const i of g.activeSustains){
      if(i>=start||!g.states[i].held)continue;
      const n=notes[i],eligible=n.starPhrase>=0&&!g.phraseFailed[n.starPhrase];
      drawNote(c,fr,n,visual,g.states[i],eligible,light);
    }
    for(let i=start;i<visibleNotes.endIndex;i++){
      const n=notes[i];
      if(g.states[i].result===-1)continue; // drawn separately if it had a tail
      const eligible=n.starPhrase>=0&&!g.phraseFailed[n.starPhrase];
      drawNote(c,fr,n,visual,g.states[i],eligible,light);
    }
    // Letras al final: colas y notas nunca las tapan.
    if(!fr.portrait)drawFretKeys(c,fr,light);
    if(BattleSandbox.active)drawBattleBrokenReceptor(c,fr);
    if(mirrored)c.restore();
    if(red&&!low){c.fillStyle=light?'#bd34591c':'#fa406015';c.fillRect(0,0,w,h);}
    // Racha de notas (50, 100, 200...): cartel dorado que aparece y se desvanece.
    if(state.settings.noteStreak!==false&&g.streakValue>0){
      const since=judgeTime-g.streakAt;
      if(since>=0&&since<STREAK_SHOW_SEC){
        const fadeIn=clamp(since/.12,0,1),fadeOut=clamp((STREAK_SHOW_SEC-since)/.45,0,1);
        const pop=1+.18*Math.max(0,1-since/.18);
        c.save();c.globalAlpha=Math.min(fadeIn,fadeOut);
        const y=h*.36;
        prepareOverlayText(w);
        if(overlayText.streak!==g.streakValue){overlayText.streak=g.streakValue;overlayText.streakLabel=String(g.streakValue);}
        if(overlayText.streakTitle===null)overlayText.streakTitle=uiText('game.noteStreak');
         const streakColor=light?'#78570e':'#ffe17c';
         prepareTextTile(streakTile,overlayText.streakLabel,overlayText.streakFont,overlayText.streakSize,streakColor);
         prepareTextTile(streakTitleTile,overlayText.streakTitle,overlayText.streakTitleFont,overlayText.streakTitleSize,streakColor);
        blitText(c,streakTile,w/2,y,pop);
        blitText(c,streakTitleTile,w/2,y+Math.min(w*.062,28));
        c.restore();
      }
    }
    // Aviso de error: leve destello rojo que se desvanece. Solo visual; no
    // afecta juicio, puntaje, audio ni reloj.
    const sinceMiss=judgeTime-(g.missAt??-1e9);
    if(!low&&sinceMiss>=0&&sinceMiss<MISS_FLASH_SEC){
      const life=1-sinceMiss/MISS_FLASH_SEC;
      c.save();c.globalAlpha=.15*life*life;c.fillStyle=light?'#bd3459':'#ff3b55';c.fillRect(0,0,w,h);c.restore();
    }
  }
  const MISS_FLASH_SEC=.3,STREAK_SHOW_SEC=1.8;
  const hudValues={score:-1,combo:-1,best:-1,mult:-1,multProgress:-1,power:-1,meter:-1,
     powerText:-1,meterText:-1,powerActive:null,red:null,flawless:null,noFail:null,
     meterOff:null,meterFc:null,starOn:null,progress:-1};
  let portraitGameplay=false;
  // Racha de notas debajo del score: la actual (combo) y la más larga de la
  // canción. Solo escribe en el DOM cuando el valor cambia (se llama en cada frame).
  function updateStreakHud(g){
    const cur=$('stageStreak'),best=$('stageBestStreak');
    if(hudValues.combo!==g.combo){cur.textContent=fmt(g.combo);hudValues.combo=g.combo;}
    if(hudValues.best!==g.maxCombo){best.textContent=fmt(g.maxCombo);hudValues.best=g.maxCombo;}
    const onBest=g.combo>0&&g.combo===g.maxCombo;
    if(cur.parentElement.classList.contains('on-best')!==onBest)cur.parentElement.classList.toggle('on-best',onBest);
  }
  // Feedback escrito se dispara en el MISMO evento de input (no en el throttle
  // del HUD). La posición la elige el jugador: panel lateral o sobre la guitarra.
  let feedbackGame=null,feedbackTier='',feedbackError=0,feedbackMode='',feedbackPosition='',feedbackPop=null;
  const feedbackKeyframes=[{transform:'scale(.86)',opacity:.55},{transform:'scale(1)',opacity:1}];
  const feedbackTiming={duration:150,easing:'ease-out'};
  let feedbackMotion=null;
  function judgementPosition(){
    return state.settings.judgementPosition==='guitar'?'guitar':'side';
  }
  function judgementText(mode,tier,error){
    return mode==='ms'&&tier&&tier!=='MISS'
      ? `${error>=0?'+':'−'}${Math.abs(error*1000).toFixed(1)} ms`
      : judgementLabel(tier);
  }
  function updateJudgementFeedback(g,animate=false){
    if(!g)return;
    const mode=state.settings.judgementText||'off';
    const position=judgementPosition();
    const el=$('judgement');
    if(!el)return;
    const tier=position==='side'&&mode!=='off'?g.lastTier:'';
    if(feedbackGame!==g||feedbackTier!==g.lastTier||feedbackError!==g.lastError||feedbackMode!==mode||feedbackPosition!==position){
      feedbackGame=g;feedbackTier=g.lastTier;feedbackError=g.lastError;feedbackMode=mode;feedbackPosition=position;
      const text=tier?judgementText(mode,tier,g.lastError):'';
      el.textContent=text;
      el.className=tier?tier.toLowerCase():'';
      el.style.setProperty('--judgement-length',Math.max(1,text.length));
    }
    if(!tier||animate)feedbackPop?.cancel();
    if(tier&&animate&&el.animate){
      if(!feedbackMotion)feedbackMotion=window.matchMedia?.('(prefers-reduced-motion: no-preference)');
      if(feedbackMotion?.matches){
        if(typeof feedbackPop?.play==='function')feedbackPop.play();
        else feedbackPop=el.animate(feedbackKeyframes,feedbackTiming);
      }
    }
  }
  function refreshJudgementPresentation(){
    const stage=$('stage');
    if(stage){
      stage.dataset.judgementPosition=judgementPosition();
      stage.dataset.judgementMode=state.settings.judgementText;
    }
    updateJudgementFeedback(state.game);
    if(state.screen==='game'&&state.paused&&state.game&&state.song&&state.buffer)drawGame(state.game.lastTime);
  }
  const portraitMeters={power:null,meter:null};
  function paintPortraitMeters(g){
    const power=Math.round(g.power*100),meter=Math.round(g.meter*100);
    if(portraitMeters.power!==power){
      $('stage').style.setProperty('--portrait-star',`${power}%`);
      portraitMeters.power=power;
    }
    if(portraitMeters.meter!==meter){
      $('stage').style.setProperty('--portrait-rock',`${meter}%`);
      portraitMeters.meter=meter;
    }
  }

  function updateHud(time){
    const g=state.game;
    if(portraitGameplay)paintPortraitMeters(g);
    const score=Math.round(g.score),mult=multiplier(g);
    if(hudValues.score!==score){$('stageScore').textContent=fmt(score);hudValues.score=score;}
    updateStreakHud(g);
    if(hudValues.mult!==mult){$('stageMultiplier').textContent='×'+mult;hudValues.mult=mult;}
    const comboProgress=g.combo>=30?10:g.combo%10;
    if(hudValues.multProgress!==comboProgress){
      $('stageMultiplier').parentElement.dataset.progress=comboProgress===10?'MAX':comboProgress+'/10';
      hudValues.multProgress=comboProgress;
    }
    const power=Math.round(g.power*1000)/10,meter=Math.round(g.meter*1000)/10;
    if(hudValues.power!==power){$('starFill').style.height=power+'%';hudValues.power=power;}
    if(hudValues.powerActive!==g.powerActive){$('starWidget').classList.toggle('active',g.powerActive);hudValues.powerActive=g.powerActive;}
    if(hudValues.meter!==meter){$('meterFill').style.height=meter+'%';hudValues.meter=meter;}
    const wrap=$('meterWrap'),off=state.settings.noFail&&!BattleSandbox.active;
    const red=!off&&g.meter<.20,flawless=!off&&g.misses===0&&g.overstrums===0;
    if(hudValues.red!==red){wrap.classList.toggle('red',red);hudValues.red=red;}
    if(hudValues.flawless!==flawless){wrap.classList.toggle('flawless',flawless);hudValues.flawless=flawless;}
    if(hudValues.noFail!==off){wrap.style.opacity=off?'.42':'1';hudValues.noFail=off;}
    paintMeterAndStar(g);
    updateJudgementFeedback(g);
    const length=Math.max(state.buffer.duration-state.song.offsetSec,state.song.duration);
    const progress=Math.round(1000*clamp(time/length,0,1))/10;
    if(hudValues.progress!==progress){$('songProgress').style.width=progress+'%';hudValues.progress=progress;}
  }
  function paintMeterAndStar(g){
    const power=Math.round(g.power*100),meter=Math.round(g.meter*100);
    const starOn=g.powerActive?2:g.power>=.5?1:0;
    const off=state.settings.noFail&&!BattleSandbox.active,fc=g.misses===0&&g.overstrums===0;
    if(hudValues.powerText!==power||hudValues.starOn!==starOn){
      $('starValue').textContent=power+'%'+(starOn===2?' · x2':starOn===1?' · '+uiText('judgement.ready'):'');
      hudValues.powerText=power;hudValues.starOn=starOn;
    }
    if(hudValues.meterText!==meter||hudValues.meterOff!==off||hudValues.meterFc!==fc){
      $('meterText').textContent=off?'OFF':meter+'%'+(fc?' · FC':'');
      hudValues.meterText=meter;hudValues.meterOff=off;hudValues.meterFc=fc;
    }
  }
  function applyI18nRendering(){
    feedbackGame=null;hudValues.powerText=-1;hudValues.meterText=-1;
    overlayText.tier=null;overlayText.streakTitle=null;
    const g=state.game;
    if(g){
      updateJudgementFeedback(g);
      paintMeterAndStar(g);
      if(state.screen==='game'&&state.paused&&state.song&&state.buffer)drawGame(g.lastTime||0);
    }
  }
  if(typeof I18n!=='undefined')I18n.onChange(applyI18nRendering);
  document.addEventListener?.('fretline:themechange',()=>{
    // Active gameplay picks the palette on the next frame; paused play has no frame loop.
    if(state.screen==='game'&&state.paused&&state.game&&state.song&&state.buffer)drawGame(state.game.lastTime||0);
  });
