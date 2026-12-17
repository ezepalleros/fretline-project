'use strict';
// FRETLINE · sfx.js — independent HTMLAudioElement sound effects.
// All filenames live here. This never touches the song's AudioContext,
// AudioBuffer, source, timing clock or input judgement.
const SFX_FILES = Object.freeze({
  powerChord: 'power-chord.mp3',
  sting: 'sting.mp3',
  boo: 'boo.mp3',
  roaringCrowd: 'roaring-crowd.mp3',
  leadLick: 'lead-lick.mp3',
  applause: 'applause.mp3',
  electricity: 'electricity.mp3',
  powerDown: 'power-down.mp3'
});

const Sfx = (() => {
  const library = new Map();
  const voices = new Set();
  const MAX_VOICES = 12;
  let muted = state.settings.sfxMuted === true;
  let volume = Number.isInteger(state.settings.sfxVolume) ? Math.max(0, Math.min(100, state.settings.sfxVolume)) : 70;

  // Loading file:// media through HTMLAudioElement is supported by browsers;
  // unlike fetch() this does not require local-file CORS access.
  for (const [name, filename] of Object.entries(SFX_FILES)) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = 'sound/' + filename;
    library.set(name, audio);
    // A missing file must not prevent the game from booting.
    try { audio.load(); } catch (_) { /* optional asset */ }
  }

  function stopVoice(audio) {
    try { audio.pause(); audio.currentTime = 0; } catch (_) { /* ignore */ }
    voices.delete(audio);
  }

  function stopAll() {
    for (const audio of [...voices]) stopVoice(audio);
  }

  function play(name) {
    if (muted || !library.has(name)) return;
    const template = library.get(name);
    let audio;
    try {
      if (voices.size >= MAX_VOICES) stopVoice(voices.values().next().value);
      // Clone to permit the applause and guitar, or another repeated cue,
      // to overlap without cutting off an already-playing effect.
      audio = template.cloneNode(true);
      audio.preload = 'auto';
      audio.volume = volume / 100;
      const finished = () => voices.delete(audio);
      audio.addEventListener('ended', finished, {once:true});
      audio.addEventListener('error', finished, {once:true});
      voices.add(audio);
      const result = audio.play();
      if (result && typeof result.catch === 'function') {
        result.catch(() => stopVoice(audio));
      }
    } catch (_) { if (audio) stopVoice(audio); /* silent failure */ }
  }

  // Change the gain of every currently playing SFX as well as future clips.
  // Volume never reaches the AudioContext or song mixing bus.
  function setVolume(percent) {
    volume = Math.round(Math.max(0, Math.min(100, Number(percent) || 0)));
    state.settings.sfxVolume = volume;
    for (const audio of voices) {
      try { audio.volume = volume / 100; } catch (_) { /* optional asset */ }
    }
    const slider = document.getElementById('sfxVolume');
    if (slider && slider.value !== String(volume)) slider.value = String(volume);
    const value = document.getElementById('sfxVolumeValue');
    if (value) value.textContent = volume + '%';
  }

  function setMuted(next) {
    muted = !!next;
    state.settings.sfxMuted = muted;
    if (muted) stopAll();
    const toggle = document.getElementById('sfxToggle');
    if (toggle) {
      const tr = (key, fallback) => typeof I18n !== 'undefined' ? I18n.t(key) : fallback;
      toggle.textContent = typeof I18n !== 'undefined'
        ? I18n.t(muted ? 'settings.sfxOff' : 'settings.sfxOn')
        : (muted ? '♪ SFX OFF' : '♪ SFX ON');
      toggle.setAttribute('aria-pressed', String(!muted));
      toggle.setAttribute('aria-label', muted
        ? tr('settings.unmuteSfx', 'Unmute sound effects')
        : tr('settings.muteSfx', 'Mute sound effects'));
      toggle.title = muted
        ? tr('settings.sfxOffTitle', 'Sound effects muted; the song still plays')
        : tr('settings.sfxOnTitle', 'Sound effects on; the song is unchanged');
    }
  }

  return Object.freeze({play, stopAll, setMuted, setVolume, get muted(){return muted;}, get volume(){return volume;}});
})();

// Setup once after the cookie preference script has populated state.settings.
Sfx.setMuted(state.settings.sfxMuted === true);
function applyI18nSfx(){
  if (typeof Sfx !== 'undefined') Sfx.setMuted(Sfx.muted);
}
if (typeof I18n !== 'undefined') I18n.onChange(applyI18nSfx);
Sfx.setVolume(state.settings.sfxVolume);
// Live slider updates the current SFX voices; persist when the thumb moves.
const sfxVolumeSlider = document.getElementById('sfxVolume');
sfxVolumeSlider.addEventListener('input', event => {
  Sfx.setVolume(event.target.value);
  savePreferences();
});
document.getElementById('sfxToggle').addEventListener('click', () => {
  Sfx.setMuted(!Sfx.muted);
  savePreferences();
});

// Reuse the current modal/panel styles for credits. No additional framework.
const creditsModal = document.getElementById('creditsModal');
const openCredits = () => { creditsModal.hidden = false; document.getElementById('creditsClose').focus(); };
const closeCredits = () => { creditsModal.hidden = true; document.getElementById('creditsOpen').focus(); };
document.getElementById('creditsOpen').addEventListener('click', openCredits);
document.getElementById('creditsClose').addEventListener('click', closeCredits);
creditsModal.addEventListener('click', event => { if (event.target === creditsModal) closeCredits(); });
document.addEventListener('keydown', event => {
  if (!creditsModal.hidden && event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeCredits();
  }
}, true);
