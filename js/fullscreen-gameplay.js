'use strict';
(() => {
  const ROOT = document.documentElement;
  const ATTR = 'data-gameplay-fullscreen';
  const PREF_KEY = 'startInFullscreen';
  let nativeRequestPending = false;
  let pendingStart = null;

  function isGameplayScreen() {
    return typeof state !== 'undefined' && state && state.screen === 'game';
  }
  function isPortraitActive() {
    return ROOT.getAttribute('data-mobile-portrait') === 'true';
  }
  function onlineActive() {
    try { return typeof Multiplayer !== 'undefined' && !!Multiplayer.active; } catch (_) { return false; }
  }
  function battleActive() {
    try { return typeof BattleSandbox !== 'undefined' && !!BattleSandbox.active; } catch (_) { return false; }
  }
  function isActive() {
    return isGameplayScreen() && (canUseNativeFullscreen() ? isNativeFullscreen() : ROOT.getAttribute(ATTR) === 'true');
  }
  function prefEnabled() {
    return !!(state && state.settings && state.settings[PREF_KEY]);
  }
  function setPref(v) {
    if (!state || !state.settings) return;
    state.settings[PREF_KEY] = !!v;
  }

  function canUseNativeFullscreen() {
    return document.fullscreenEnabled === true;
  }
  function isNativeFullscreen() {
    return !!document.fullscreenElement;
  }

  function placeOnlineHud(active) {
    const left = document.getElementById('stageOnlineLeft');
    if (!active && !left.firstElementChild) return;
    const stage = document.getElementById('stage');
    const sidebar = document.querySelector('#game .hud');
    const right = document.getElementById('stageOnlineRight');
    const widget = document.getElementById('multiGameWidget');
    const leave = document.getElementById('multiGameExit');
    const focused = document.activeElement;
    // Move the live DOM nodes, with their handlers and current values. Restore
    // their original order so the normal sidebar and score-strip CSS still apply.
    function place(node, parent, before = null) {
      if (node.parentNode !== parent) parent.insertBefore(node, before);
    }
    place(document.getElementById('multiScoreProgress'), active ? left : stage,
      active ? null : document.getElementById('gameBoardBackdrop'));
    place(widget, active ? left : sidebar);
    place(document.getElementById('battleSandboxHud'), active ? left : sidebar,
      active ? null : sidebar.querySelector('.game-leaderboard'));
    place(stage.querySelector('.stage-score'), active ? right : stage,
      active ? null : stage.querySelector('.stage-gauges'));
    const doubleBadge = document.getElementById('battleDoubleIndicator');
    const showLeave = active && onlineActive();
    place(leave, showLeave ? right : widget, showLeave && doubleBadge.parentNode === right ? doubleBadge : null);
    place(doubleBadge, active ? right : stage,
      active ? null : document.getElementById('battleEffectIcon'));
    if (focused === leave && document.activeElement !== leave) leave.focus({ preventScroll: true });
  }

  function updateButtons() {
    const on = isActive();
    const online = onlineActive() || battleActive();
    if (online) ROOT.setAttribute('data-online-gameplay', 'true');
    else ROOT.removeAttribute('data-online-gameplay');
    placeOnlineHud(on && online && isGameplayScreen() && !isPortraitActive());
    const label = on ? (typeof I18n !== 'undefined' ? I18n.t('game.fullscreenExit') : 'Exit fullscreen')
                     : (typeof I18n !== 'undefined' ? I18n.t('game.fullscreenEnter') : 'Fullscreen');
    const pauseBtn = document.getElementById('pauseFullscreenBtn');
    if (pauseBtn) {
      pauseBtn.textContent = label;
      pauseBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      pauseBtn.title = label;
    }
    const starBtn = document.getElementById('stageFullscreenBtn');
    if (starBtn) {
      starBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      starBtn.setAttribute('aria-label', label);
      starBtn.title = label;
      starBtn.classList.toggle('is-active', on);
      // Switch icon: expand (enter) vs compress (exit).
      const icon = starBtn.querySelector('.stage-fullscreen-icon');
      if (icon) {
        icon.innerHTML = on
          ? '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>'
          : '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>';
      }
      // Hide in portrait mobile mode; keep layout intact.
      const hideShortcut = isPortraitActive();
      if (starBtn.hidden !== hideShortcut) starBtn.hidden = hideShortcut;
    }
    const settingsCheck = document.getElementById('startInFullscreenCheck');
    if (settingsCheck) settingsCheck.checked = prefEnabled();
  }

  function syncRootAttr(on) {
    const changed = (ROOT.getAttribute(ATTR) === 'true') !== on;
    if (on) ROOT.setAttribute(ATTR, 'true');
    else ROOT.removeAttribute(ATTR);
    updateButtons();
    if (!changed) return;
    // Nudge layout/canvas observers. ResizeObserver will catch real size changes.
    try { window.dispatchEvent(new Event('resize')); } catch (_) {}
    // While paused, force a repaint pass so backdrop/canvas resize cleanly.
    try {
      if (typeof redrawPausedGameplay === 'function' && isGameplayScreen() && state && state.paused) {
        requestAnimationFrame(() => { try { redrawPausedGameplay(); } catch (_) {} });
      }
      if (typeof requestGameplayFrame === 'function' && isGameplayScreen() && state && state.playing && !state.paused) {
        requestAnimationFrame(() => { try { requestGameplayFrame(); } catch (_) {} });
      }
    } catch (_) {}
  }

  function requestNativeFullscreenFromGesture(attempt = null) {
    if (!canUseNativeFullscreen() || isNativeFullscreen() || nativeRequestPending) return false;
    nativeRequestPending = true;
    try {
      // Call before yielding: the Fullscreen API requires transient activation.
      ROOT.requestFullscreen().then(() => {
        if (attempt?.cancelled && document.fullscreenElement === ROOT) exitNativeFullscreenIfNeeded();
      }, () => {}).finally(() => {
        nativeRequestPending = false;
        syncForScreen();
      });
      return true;
    } catch (_) {
      nativeRequestPending = false;
      return false;
    }
  }

  function exitNativeFullscreenIfNeeded() {
    if (!isNativeFullscreen()) return false;
    try {
      const p = document.exitFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => { /* swallow */ });
      return true;
    } catch (_) { /* swallow */ }
    return false;
  }

  function enter({ native } = {}) {
    if (!isGameplayScreen()) return false;
    if (canUseNativeFullscreen()) {
      return isNativeFullscreen() || (native === 'gesture' && requestNativeFullscreenFromGesture());
    }
    syncRootAttr(true);
    return true;
  }

  function exit() {
    if (isNativeFullscreen()) return exitNativeFullscreenIfNeeded();
    const was = isActive();
    syncRootAttr(false);
    return was;
  }

  function toggleFromGesture() {
    if (!isGameplayScreen()) return false;
    if (canUseNativeFullscreen()) {
      return isNativeFullscreen() ? exitNativeFullscreenIfNeeded() : requestNativeFullscreenFromGesture();
    }
    syncRootAttr(!isActive());
    return isActive();
  }

  function syncForScreen() {
    // A gesture-started request may reach native fullscreen before the song is ready.
    // Keep the menu layout during that window and leave native fullscreen on navigation.
    if (!isGameplayScreen() && pendingStart?.screen !== state.screen) {
      if (pendingStart) finishPendingStart(pendingStart, false);
      else exitNativeFullscreenIfNeeded();
    }
    syncRootAttr(isActive());
  }

  function handleKeydown(e) {
    if (!isGameplayScreen() || e.defaultPrevented || e.repeat) return;
    const code = state.keys[FULLSCREEN_KEY_INDEX];
    if (!code || e.code !== code || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (keyboardIsEditing(e) || state.rebinding != null || state.settingsOpen) return;
    const modal = document.getElementById('settingsModal');
    if (modal && !modal.hidden) return;
    e.preventDefault();
    toggleFromGesture();
  }

  function handleFullscreenEscape(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !isActive() || isPortraitActive() ||
        state.settingsOpen || keyboardIsEditing(e)) return;
    if (!isNativeFullscreen() && !(onlineActive() || battleActive())) return;
    // If Escape reaches the page, exit before it can also trigger a pause binding.
    e.preventDefault();
    e.stopPropagation();
    exit();
  }

  function requestNativeForPendingStart() {
    const attempt = { screen: state.screen, cancelled: false };
    if (!prefEnabled() || !requestNativeFullscreenFromGesture(attempt)) return null;
    pendingStart = attempt;
    return attempt;
  }

  function finishPendingStart(attempt, started) {
    if (!attempt || pendingStart !== attempt) return;
    pendingStart = null;
    if (!started || !isGameplayScreen()) {
      attempt.cancelled = true; // Also cover a native request that resolves after failure.
      exitNativeFullscreenIfNeeded();
    }
  }

  function onBeginGame() {
    if (!isGameplayScreen()) return;
    if (canUseNativeFullscreen()) syncForScreen();
    else syncRootAttr(prefEnabled());
  }

  function onLeaveGameplay() {
    if (pendingStart) finishPendingStart(pendingStart, false);
    else exit();
  }

  let wired = false;
  function bindClickOnce(id, handler) {
    const el = document.getElementById(id);
    if (!el || el.dataset.fsWired === '1') return !!el;
    el.dataset.fsWired = '1';
    el.addEventListener('click', handler);
    return true;
  }
  function wire() {
    // Bind direct controls idempotently (safe if called before/after DOM ready).
    bindClickOnce('pauseFullscreenBtn', (e) => { e.preventDefault(); toggleFromGesture(); });
    bindClickOnce('stageFullscreenBtn', (e) => { e.preventDefault(); toggleFromGesture(); });
    const pref = document.getElementById('startInFullscreenCheck');
    if (pref && pref.dataset.fsWired !== '1') {
      pref.dataset.fsWired = '1';
      pref.addEventListener('change', () => {
        setPref(!!pref.checked);
        try { if (typeof savePreferences === 'function') savePreferences({ cloud: false }); } catch (_) {}
        // Toggling it off in Settings leaves normal gameplay layout intact; do not force-exit current session.
        updateButtons();
      });
    }

    if (!wired) {
      wired = true;
      document.addEventListener('fullscreenchange', syncForScreen);
      window.addEventListener('keydown', handleKeydown, { passive: false });
      window.addEventListener('keydown', handleFullscreenEscape, { capture: true });

      if (typeof MutationObserver === 'function') {
        const observer = new MutationObserver(syncForScreen);
        observer.observe(ROOT, { attributes: true, attributeFilter: ['data-mobile-portrait'] });
        // Watch the screen itself, not the controls that updateButtons() changes.
        const game = document.getElementById('game');
        if (game) observer.observe(game, { attributes: true, attributeFilter: ['hidden'] });
      }

      window.addEventListener('resize', () => {
        if (isActive() && isGameplayScreen() && typeof redrawPausedGameplay === 'function' && state && state.paused) {
          redrawPausedGameplay();
        }
      }, { passive: true });
    }

    syncForScreen();
  }

  function onI18nChange() {
    updateButtons();
  }

  window.GameplayFullscreen = {
    wire,
    enter,
    exit,
    toggle: toggleFromGesture,
    toggleFromGesture,
    requestNativeFullscreenFromGesture,
    requestNativeForPendingStart,
    finishPendingStart,
    syncForScreen,
    onBeginGame,
    onLeaveGameplay,
    updateButtons,
    onI18nChange,
    get active() { return isActive(); },
    get prefEnabled() { return prefEnabled(); }
  };
})();
