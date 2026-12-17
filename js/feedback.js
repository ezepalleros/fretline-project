'use strict';
// UI feedback only. Never feeds the song clock, input, score or gameplay state.
const UiFeedback=(()=>{
  const timers=new WeakMap();
  const labels=new WeakMap();
  const root=document.getElementById('uiToastStack');
  const icons={info:'ℹ',working:'◌',success:'✓',warning:'⚠',error:'!',locked:'🔒'};
  function inline(element,kind,title,detail=''){
    if(!element)return;
    element.replaceChildren();element.classList.add('ui-inline-feedback');
    element.dataset.kind=kind;
    const symbol=document.createElement('span');symbol.className='ui-feedback-icon';symbol.textContent=icons[kind]||icons.info;
    symbol.setAttribute('aria-hidden','true');
    const body=document.createElement('span');body.className='ui-feedback-body';
    const primary=document.createElement('strong');primary.textContent=title;
    body.append(primary);
    if(detail){const secondary=document.createElement('small');secondary.textContent=detail;body.append(secondary);}
    element.append(symbol,body);
  }
  function closeLabel(){return typeof I18n!=='undefined'?I18n.t('feedback.closeAria'):'Dismiss notice';}
  function busyMessage(){return typeof I18n!=='undefined'?I18n.t('feedback.busy'):'Processing…';}
  function toast(kind,title,detail=''){
    if(!root)return;
    // Don't stack the same message repeatedly (SSE and refresh can be noisy).
    for(const item of root.children)if(item.dataset.message===title+detail)return;
    const item=document.createElement('div');item.className='ui-toast';item.dataset.kind=kind;
    item.dataset.message=title+detail;item.setAttribute('role',kind==='error'?'alert':'status');
    const icon=document.createElement('span');icon.className='ui-feedback-icon';icon.textContent=icons[kind]||icons.info;icon.setAttribute('aria-hidden','true');
    const text=document.createElement('span');text.className='ui-feedback-body';
    const strong=document.createElement('strong');strong.textContent=title;text.append(strong);
    if(detail){const small=document.createElement('small');small.textContent=detail;text.append(small);}
    const close=document.createElement('button');close.type='button';close.textContent='×';close.className='ui-toast-dismiss';close.setAttribute('aria-label',closeLabel());close.addEventListener('click',()=>item.remove());
    item.append(icon,text,close);root.append(item);
    while(root.children.length>3)root.firstElementChild.remove();
    window.setTimeout(()=>item.remove(),kind==='error'?8500:5000);
  }
  function busy(button,on,message){
    if(typeof button==='string')button=document.getElementById(button);
    if(!button)return;
    if(on){
      if(!labels.has(button))labels.set(button,{text:button.textContent,disabled:button.disabled});
      button.disabled=true;button.classList.add('ui-busy');button.setAttribute('aria-busy','true');
      button.textContent=message===undefined?busyMessage():message;
    }else{
      const original=labels.get(button);if(!original)return;
      button.textContent=original.text;button.disabled=original.disabled;
      button.classList.remove('ui-busy');button.removeAttribute('aria-busy');labels.delete(button);
    }
  }
  function applyI18nFeedback(){
    const buttons=root&&typeof root.querySelectorAll==='function'?root.querySelectorAll('.ui-toast-dismiss'):[];
    for(const button of buttons)button.setAttribute('aria-label',I18n.t('feedback.closeAria'));
  }
  // feedback.js is loaded before i18n.js by design. Adopt the onChange contract
  // on the engine's first notification, then drop the bootstrap listener.
  function registerI18n(){
    try{
      if(typeof I18n!=='undefined'&&typeof I18n.onChange==='function'){
        I18n.onChange(applyI18nFeedback);
        return true;
      }
    }catch(e){/* i18n.js está inicializando: I18n aún está en zona muerta. */}
    return false;
  }
  if(!registerI18n()){
    document.addEventListener('fretline:languagechange',function adoptI18nFeedback(){
      if(registerI18n())document.removeEventListener('fretline:languagechange',adoptI18nFeedback);
    });
  }
  return Object.freeze({inline,toast,busy,applyI18nFeedback});
})();
