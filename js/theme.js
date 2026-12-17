'use strict';
// FRETLINE · theme.js — classic script loaded in <head>, before the stylesheets.
// Applies the saved light/dark choice to <html data-theme="…"> before first
// paint so the page never flashes the wrong palette. The choice is a small,
// user-editable cookie (same policy as language/preferences); no song data is
// stored here. Dark remains the default to preserve the original look.
const Theme=(()=>{
  const COOKIE='fretline_theme_v1';
  const DAYS=365;
  const DARK='dark';
  const LIGHT='light';
  const VALID=[DARK,LIGHT];
  const META_COLORS={dark:'#100820',light:'#f4f2fb'};

  function cookieTheme(){
    try{
      const entry=document.cookie.split('; ').find(part=>part.startsWith(COOKIE+'='));
      if(!entry)return null;
      const value=decodeURIComponent(entry.slice(COOKIE.length+1));
      return VALID.includes(value)?value:null;
    }catch(e){return null;}
  }

  let theme=cookieTheme()||DARK;

  function meta(name){
    return document.querySelector(`meta[name="${name}"]`);
  }

  function apply(){
    const root=document.documentElement;
    root.dataset.theme=theme;
    root.style.colorScheme=theme;
    const scheme=meta('color-scheme');
    if(scheme)scheme.setAttribute('content','dark light');
    const color=meta('theme-color');
    if(color)color.setAttribute('content',META_COLORS[theme]);
    syncButton();
    try{
      document.dispatchEvent(new CustomEvent('fretline:themechange',{detail:{theme}}));
    }catch(e){/* CustomEvent is available in every supported browser. */}
  }

  function syncButton(){
    const button=document.getElementById('themeToggle');
    if(!button)return;
    const light=theme===LIGHT;
    button.setAttribute('aria-pressed',light?'true':'false');
  }

  function save(){
    try{
      const secure=location.protocol==='https:'?'; Secure':'';
      document.cookie=`${COOKIE}=${theme}; Max-Age=${DAYS*86400}; SameSite=Lax; path=/${secure}`;
    }catch(e){/* file:// or blocked cookies: keep the choice in memory only. */}
  }

  function set(next){
    if(!VALID.includes(next))return false;
    theme=next;
    save();
    apply();
    return true;
  }

  function toggle(){
    return set(theme===LIGHT?DARK:LIGHT);
  }

  function mount(){
    syncButton();
    const button=document.getElementById('themeToggle');
    if(button&&!button.dataset.themeBound){
      button.dataset.themeBound='true';
      button.addEventListener('click',toggle);
    }
  }

  apply();
  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',mount,{once:true});
  else
    mount();

  return Object.freeze({get:()=>theme,set,toggle,apply,COOKIE,DARK,LIGHT});
})();
