'use strict';
// FRETLINE · changelog.js — GitHub Releases opcional; script clásico, sin SDK ni almacenamiento.
// Para conectar el historial, reemplazar '' por 'propietario/repositorio'.
const FRETLINE_CHANGELOG_CONFIG = Object.freeze({repo: ''});

const Changelog = (() => {
  const pattern = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]+$/;
  const repository = FRETLINE_CHANGELOG_CONFIG.repo;
  let status = 'sin-conectar';
  let messageKey = 'changelog.notConnected';
  let messageVars = {};
  let entries = [];
  let request = null; // Incluso ante errores: nunca más de una petición por sesión.
  function setMessage(key,vars){messageKey = key;messageVars = vars || {};}
  function visibleMessage(){return I18n.t(messageKey,messageVars);}
  function applyI18nChangelog(){render();}

  function releasesURL(){
    return pattern.test(repository) ? 'https://github.com/' + repository + '/releases' : '';
  }
  function latest(count){
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    return entries.slice(0, n).map(entry => ({...entry}));
  }
  function getStatus(){return {status, message: visibleMessage(), repo: repository, releasesURL: releasesURL()};}

  function normalize(data){
    if(!Array.isArray(data))throw new Error('JSON inválido');
    return data.slice(0, 10).map(item => {
      if(!item || typeof item !== 'object' || Array.isArray(item) ||
         typeof item.tag_name !== 'string' || !/^v\d+\.\d+\.\d+$/.test(item.tag_name) ||
         typeof item.name !== 'string' || typeof item.published_at !== 'string' ||
         !Number.isFinite(Date.parse(item.published_at)) ||
         (item.body !== null && typeof item.body !== 'string'))throw new Error('JSON inválido');
      return {
        tag: item.tag_name,
        title: item.name.trim() || item.tag_name,
        publishedAt: item.published_at,
        body: item.body || '',
        url: releasesURL() + '/tag/' + encodeURIComponent(item.tag_name)
      };
    }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }
  function load(){
    if(repository === '')return Promise.resolve([]);
    if(!pattern.test(repository)){
      status = 'error';setMessage('changelog.badRepo');
      return Promise.resolve([]);
    }
    if(request)return request;
    status = 'cargando'; setMessage('changelog.loading');
    request = (async () => {
      try{
        const response = await fetch('https://api.github.com/repos/' + repository + '/releases?per_page=10');
        if(response.status === 404)throw new Error('404');
        if(response.status === 403 || response.status === 429)throw new Error('limite');
        if(!response.ok)throw new Error('HTTP ' + response.status);
        entries = normalize(await response.json());
        status = entries.length ? 'listo' : 'vacio';
        if(!entries.length)setMessage('changelog.empty');
      }catch(error){
        status = 'error';entries = [];
        if(error.message === '404')setMessage('changelog.error404');
        else if(error.message === 'limite')setMessage('changelog.errorRate');
        else if(error.name === 'SyntaxError' || error.message === 'JSON inválido')setMessage('changelog.errorJson');
        else if(typeof navigator !== 'undefined' && navigator.onLine === false)setMessage('changelog.errorOffline');
        else setMessage('changelog.errorGeneric');
      }
      return latest(10);
    })();
    return request;
  }

  // Solo texto y nodos del DOM. El Markdown remoto NO se interpreta como HTML.
  function link(parent, label, url){
    try{
      const parsed = new URL(url);
      if(parsed.protocol !== 'https:' && parsed.protocol !== 'http:')return false;
      const a = document.createElement('a');
      a.href = parsed.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      parent.append(a);
      return true;
    }catch(_){return false;}
  }
  function inline(parent, content){
    const token = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>]+)/g;
    let offset = 0, match;
    while((match = token.exec(content)) !== null){
      parent.append(document.createTextNode(content.slice(offset, match.index)));
      if(match[1]){
        const strong = document.createElement('strong');
        strong.textContent = match[1];
        parent.append(strong);
      }else{
        const label = match[2] || match[4];
        const url = match[3] || match[4];
        if(!link(parent, label, url))parent.append(document.createTextNode(match[0]));
      }
      offset = token.lastIndex;
    }
    parent.append(document.createTextNode(content.slice(offset)));
  }
  function notes(container, raw){
    const lines = raw.slice(0, 30000).split(/\r?\n/);
    let paragraph = [], bullets = null;
    function flush(){
      if(paragraph.length){
        const p = document.createElement('p');inline(p, paragraph.join(' '));container.append(p);paragraph = [];
      }
      bullets = null;
    }
    for(const line of lines){
      const heading = /^(#{1,3})\s+(.+)$/.exec(line.trim());
      const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
      if(!line.trim()){flush();continue;}
      if(heading){
        flush();
        const h = document.createElement('h' + Math.min(heading[1].length + 3, 6));
        inline(h, heading[2]);container.append(h);
      }else if(bullet){
        if(paragraph.length)flush();
        if(!bullets){bullets = document.createElement('ul');container.append(bullets);}
        const li = document.createElement('li');inline(li, bullet[1]);bullets.append(li);
      }else{
        if(bullets)bullets = null;
        paragraph.push(line.trim());
      }
    }
    flush();
    if(raw.length > 30000){const p = document.createElement('p');p.textContent = I18n.t('changelog.notesTruncated');container.append(p);}
  }
  function render(){
    const output = document.getElementById('changelogEntries');
    const stateText = document.getElementById('changelogStatus');
    const repoLink = document.getElementById('changelogRepository');
    const note = document.getElementById('changelogCurrentNote');
    output.replaceChildren();
    stateText.textContent = visibleMessage();
    stateText.hidden = status === 'listo';
    const url = releasesURL();
    repoLink.hidden = !url;
    if(url)repoLink.href = url;
    note.textContent = '';
    if(status === 'vacio')note.textContent = I18n.t('changelog.currentUnreleased',{v:'v'+FRETLINE_VERSION});
    if(status !== 'listo')return;
    const current = 'v' + FRETLINE_VERSION;
    let found = false;
    for(const entry of entries){
      const article = document.createElement('article');
      article.className = 'changelog-release';
      if(entry.tag === current){
        found = true;article.classList.add('is-current');article.setAttribute('data-current-release', 'true');
      }
      const head = document.createElement('div');head.className = 'changelog-release-head';
      const heading = document.createElement('h2');heading.textContent = entry.title;
      const meta = document.createElement('div');meta.className = 'changelog-release-meta';
      const tag = document.createElement('span');tag.textContent = entry.tag;meta.append(tag);
      const date = document.createElement('time');date.dateTime = entry.publishedAt;
      date.textContent = new Intl.DateTimeFormat(I18n.get()==='es'?'es-AR':'en-US', {year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(entry.publishedAt));
      meta.append(date);
      if(entry.tag === current){const label = document.createElement('strong');label.textContent = I18n.t('changelog.current');meta.append(label);}
      head.append(heading,meta);article.append(head);
      const body = document.createElement('div');body.className = 'changelog-notes';
      if(entry.body.trim())notes(body,entry.body);
      else {const p = document.createElement('p');p.textContent = I18n.t('changelog.noNotes');body.append(p);}
      article.append(body);
      const original = document.createElement('div');original.className = 'changelog-release-link';
      link(original, I18n.t('changelog.viewRelease'), entry.url);
      article.append(original);output.append(article);
    }
    if(!found)note.textContent = I18n.t('changelog.currentMissing',{v:'v'+FRETLINE_VERSION});
    return found ? output.querySelector('[data-current-release]') : null;
  }
  async function open(){
    const pending = load();
    render(); // Estado «cargando» visible antes de resolver la respuesta.
    await pending;
    if(document.getElementById('changelog').hidden)return;
    const current = render();
    if(current)current.scrollIntoView({block:'center',behavior:'instant'});
  }
  I18n.onChange(applyI18nChangelog);
  return Object.freeze({config: FRETLINE_CHANGELOG_CONFIG, load, open, latest, getStatus, applyI18nChangelog});
})();
