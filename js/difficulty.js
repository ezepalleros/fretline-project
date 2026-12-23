'use strict';
// FRETLINE · difficulty.js — classic script, shared global lexical scope.
  // ========================= DIFFICULTY SELECTION =========================
  // The ready card updates immediately. The pause menu uses a draft, so changing
  // a selection alone never discards the current run; Apply restarts in-place.
  // data-difficulty keeps the technical English tier; only labels are translated.
  function difficultyLabel(difficulty){
    return difficulty==='Easy'?I18n.t('difficulty.easy')
      :difficulty==='Medium'?I18n.t('difficulty.medium')
      :difficulty==='Hard'?I18n.t('difficulty.hard')
      :difficulty==='Expert'?I18n.t('difficulty.expert')
      :String(difficulty);
  }
  function paintDifficultyChoices(container,selected,selectFn){
    container.replaceChildren();
    for(const difficulty of DIFFICULTIES){
      const notes=state.song?.tracks?.[difficulty];
      const button=document.createElement('button');
      button.type='button';button.className='diff-choice';
      button.dataset.difficulty=difficulty;
      const playable=notes?playableNotes(notes):[];
      button.disabled=!playable.length;
      button.setAttribute('aria-pressed',String(difficulty===selected));
      const title=document.createElement('span');title.className='diff-name';
      title.textContent=difficultyLabel(difficulty).toUpperCase();
      const details=document.createElement('span');details.className='diff-details';
      details.textContent=!notes?.length?I18n.t('difficulty.notAvailable')
        :!playable.length?I18n.t('difficulty.openOnly')
        :I18n.t('difficulty.notesGood',{n:fmt(playable.length),ms:Math.round(timingWindows(difficulty).good*1000)});
      button.append(title,details);
      if(playable.length)button.addEventListener('click',()=>selectFn(difficulty));
      container.append(button);
    }
  }
  function updateDifficultyUI(){
    const song=state.song;if(!song)return;
    paintDifficultyChoices($('difficultyChoices'),song.difficulty,switchDifficulty);
    const excluded=song.tracks[song.difficulty].length-song.notes.length;
    const w=timingWindows(song.difficulty);
    $('difficultyCount').textContent=song.notes.length
      ?I18n.t('difficulty.count',{n:fmt(song.notes.length),good:Math.round(w.good*1000),perfect:Math.round(w.perfect*1000),excluded:excluded?I18n.t('difficulty.excluded',{n:fmt(excluded)}):''})
      :I18n.t('difficulty.onlyOpen');
    $('playBtn').textContent=I18n.t('difficulty.play',{difficulty:difficultyLabel(song.difficulty).toUpperCase()});
    $('playBtn').disabled=!song.notes.length;
    if(song.audioDescription)$('loadedInfo').textContent=`${song.notes.length} ${song.difficulty} ${song.audioDescription}`;
    $('hudDifficulty').textContent=I18n.t('ready.hudDifficulty',{difficulty:difficultyLabel(song.difficulty),perfect:Math.round(w.perfect*1000),great:Math.round(w.great*1000),good:Math.round(w.good*1000)});
    updateLeaderboardSelection();
  }
  function switchDifficulty(difficulty){
    if(!state.song||state.playing)return;
    selectTrack(state.song,difficulty);
    updateDifficultyUI();
  }
  function renderPauseDifficulty(){
    if(!state.song)return;
    const selected=state.pauseDraftDifficulty||state.song.difficulty;
    paintDifficultyChoices($('pauseDifficultyChoices'),selected,difficulty=>{
      state.pauseDraftDifficulty=difficulty;renderPauseDifficulty();
    });
    const changed=selected!==state.song.difficulty;
    $('pauseApplyDifficulty').hidden=!changed;
    $('pauseApplyDifficulty').textContent=I18n.t('difficulty.pauseApply',{difficulty:difficultyLabel(selected).toUpperCase()});
    $('pauseDifficultyHint').textContent=changed
      ?I18n.t('difficulty.pauseChanged',{current:difficultyLabel(state.song.difficulty),selected:difficultyLabel(selected)})
      :I18n.t('difficulty.pauseUnchanged');
  }
  function applyPausedDifficulty(){
    if(!state.playing||!state.paused)return;
    if(!state.pauseDraftDifficulty||state.pauseDraftDifficulty===state.song.difficulty)return;
    selectTrack(state.song,state.pauseDraftDifficulty);
    updateDifficultyUI();
    return beginGame(); // in the game screen; audio begins at zero, score/combo reset
  }
  function returnToDifficulty(){
    backToStart();
    $('songCard').scrollIntoView({behavior:'smooth',block:'center'});
    $('difficultyChoices').querySelector('[aria-pressed="true"]')?.focus();
  }
  function applyI18nDifficulty(){
    updateDifficultyUI();
    renderPauseDifficulty();
  }
  I18n.onChange(applyI18nDifficulty);
