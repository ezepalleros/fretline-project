'use strict';
// FRETLINE · scroll-restore.js — classic script, loaded from <head>.
// Externalized from an inline <script> so the CSP can avoid 'unsafe-inline'.
// Cada carga/recarga empieza en Inicio arriba; no restaurar el scroll previo.
// La navegación interna Setlist → Juego → Elegir canción usa memoria aparte.
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('pageshow',()=>{
  requestAnimationFrame(()=>window.scrollTo({left:0,top:0,behavior:'instant'}));
});
