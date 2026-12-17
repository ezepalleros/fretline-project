'use strict';
// Scroll lock for modal windows (Settings, Credits, Account, ...).
// While any .modal is visible the page behind stays still: the document cannot
// scroll (wheel, keys or touch) and the layout does not jump when the page
// scrollbar disappears. Modals are shown and hidden with the `hidden`
// attribute, so a MutationObserver on that attribute is all that is needed;
// no other script has to know about this file.
(()=>{
  const root=document.documentElement;
  let locked=false,savedPadding='';
  const modals=()=>Array.from(document.querySelectorAll('.modal'));
  const anyOpen=()=>modals().some(m=>!m.hidden);
  function lock(){
    if(locked)return;
    // Measure BEFORE hiding the scrollbar and give its width back as padding.
    const bar=Math.max(0,window.innerWidth-root.clientWidth);
    savedPadding=document.body.style.paddingRight;
    if(bar>0)document.body.style.paddingRight=bar+'px';
    root.classList.add('modal-open');
    locked=true;
  }
  function unlock(){
    if(!locked)return;
    root.classList.remove('modal-open');
    document.body.style.paddingRight=savedPadding;
    locked=false;
  }
  function refresh(){anyOpen()?lock():unlock();}
  const observer=new MutationObserver(refresh);
  for(const m of modals())observer.observe(m,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('pagehide',unlock);
  window.ScrollLock=Object.freeze({refresh,isLocked:()=>locked});
  refresh();
})();
