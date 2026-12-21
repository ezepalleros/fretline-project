'use strict';
// FRETLINE · Changelog: Markdown version notes served from Changelogs/.
// index.json lists public release versions and dates. Each version has one .md file.

const Changelog = (() => {
  const directory = 'Changelogs/';
  const versionPattern = /^\d+\.\d+(?:\.\d+)?$/;
  let status = 'cargando';
  let messageKey = 'changelog.loading';
  let entries = [];
  let request = null;

  function setMessage(key){messageKey = key;}
  function visibleMessage(){return I18n.t(messageKey);}
  function applyI18nChangelog(){render();}

  function formatDate(date){
    const locales = {en:'en-US', es:'es-AR', pt:'pt-BR'};
    return new Intl.DateTimeFormat(locales[I18n.get()] || 'en-US', {
      year:'numeric', month:'short', day:'numeric', timeZone:'UTC'
    }).format(new Date(date));
  }

  function parseNotes(markdown, tag){
    const normalized = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const sections = normalized.split(/^<!--[ \t]*lang:[ \t]*(en|es|pt)[ \t]*-->[ \t]*$/gm);
    const translations = {};
    function parseSection(text){
      const trimmed = text.trim();
      const heading = /^#\s+([^\n]+)(?:\n|$)/.exec(trimmed);
      const title = heading ? heading[1].trim() : tag;
      const body = heading ? trimmed.slice(heading[0].length).trim() : trimmed;
      const summary = body.split(/\n\s*\n/, 1)[0].replace(/\s+/g, ' ')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      return {title, summary, body};
    }
    if(sections.length === 1){
      translations.en = parseSection(normalized);
    }else{
      for(let i=1; i<sections.length; i+=2){
        if(translations[sections[i]])throw new SyntaxError('Duplicate changelog language');
        translations[sections[i]] = parseSection(sections[i+1]);
      }
    }
    return translations;
  }

  function localized(entry){
    const notes = entry.translations[I18n.get()] || entry.translations.en ||
      Object.values(entry.translations)[0];
    return {tag:entry.tag, publishedAt:entry.publishedAt, ...notes};
  }

  function latest(count = entries.length){
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    return entries.slice(0, n).map(localized);
  }
  function getStatus(){return {status, message:visibleMessage()};}

  function normalizeIndex(data){
    if(!data || !Array.isArray(data.releases))throw new SyntaxError('Invalid changelog index');
    const seen = new Set();
    return data.releases.map(item => {
      if(!item || typeof item.version !== 'string' || !versionPattern.test(item.version) ||
         seen.has(item.version) || typeof item.date !== 'string' ||
         !/^\d{4}-\d{2}-\d{2}$/.test(item.date))throw new SyntaxError('Invalid release metadata');
      const date = new Date(item.date + 'T00:00:00Z');
      if(!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== item.date)
        throw new SyntaxError('Invalid release date');
      seen.add(item.version);
      return {tag:'v'+item.version, publishedAt:date.toISOString()};
    }).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt) ||
      b.tag.localeCompare(a.tag, 'en', {numeric:true}));
  }

  function load(){
    if(request)return request;
    if(typeof location !== 'undefined' && location.protocol === 'file:'){
      status = 'error';setMessage('changelog.localServer');
      return Promise.resolve([]);
    }
    status = 'cargando';setMessage('changelog.loading');
    request = (async () => {
      try{
        const response = await fetch(directory+'index.json', {cache:'no-cache'});
        if(!response.ok)throw new Error('HTTP '+response.status);
        const releases = normalizeIndex(await response.json());
        entries = await Promise.all(releases.map(async entry => {
          const note = await fetch(directory+entry.tag+'.md', {cache:'no-cache'});
          if(!note.ok)throw new Error('HTTP '+note.status);
          return {...entry, translations:parseNotes(await note.text(), entry.tag)};
        }));
        status = entries.length ? 'listo' : 'vacio';
        if(!entries.length)setMessage('changelog.empty');
      }catch(error){
        status = 'error';entries = [];
        if(typeof navigator !== 'undefined' && navigator.onLine === false)
          setMessage('changelog.errorOffline');
        else if(error instanceof SyntaxError)setMessage('changelog.errorJson');
        else setMessage('changelog.errorGeneric');
        request = null;
      }
      return latest();
    })();
    return request;
  }

  // Solo texto y nodos del DOM. El Markdown se representa sin interpretar HTML.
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
    const lines = raw.split(/\r?\n/);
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
  }
  function render(){
    const output = document.getElementById('changelogEntries');
    const stateText = document.getElementById('changelogStatus');
    const note = document.getElementById('changelogCurrentNote');
    const expanded = new Map(Array.from(output.children, group => [group.dataset.versionLine, group.open]));
    output.replaceChildren();
    stateText.textContent = visibleMessage();
    stateText.hidden = status === 'listo';
    note.textContent = '';
    if(status === 'vacio')note.textContent = I18n.t('changelog.currentUnreleased',{v:'v'+FRETLINE_VERSION});
    if(status !== 'listo')return;
    const current = 'v'+FRETLINE_VERSION;
    const releases = latest();
    for(const [line, group] of groupReleases(releases)){
      output.append(renderGroup(line, group, expanded.get(line) ?? (line === versionLine(current)), current));
    }
    if(!releases.some(entry => entry.tag === current))note.textContent = I18n.t('changelog.currentMissing',{v:current});
  }

  function versionLine(tag){
    return tag.split('.').slice(0, 2).join('.')+'.0';
  }

  function groupReleases(releases){
    const groups = new Map();
    for(const entry of releases){
      const line = versionLine(entry.tag);
      if(!groups.has(line))groups.set(line, []);
      groups.get(line).push(entry);
    }
    return groups;
  }

  function renderGroup(line, releases, expanded, current){
    const group = document.createElement('details');
    group.className = 'changelog-group';
    group.dataset.versionLine = line;
    group.open = expanded;
    group.classList.toggle('is-current-line', line === versionLine(current));
    const summary = document.createElement('summary');
    summary.className = 'changelog-group-summary';
    const name = document.createElement('strong');
    name.className = 'changelog-group-name';
    name.textContent = line;
    const meta = document.createElement('span');
    meta.className = 'changelog-group-meta';
    const count = document.createElement('span');
    count.textContent = releases.length === 1 ? I18n.t('changelog.group.oneUpdate') :
      I18n.t('changelog.group.updateCount',{n:releases.length});
    const date = document.createElement('time');
    date.dateTime = releases[0].publishedAt;
    date.textContent = formatDate(date.dateTime);
    meta.append(count,date);
    summary.append(name,meta);
    const content = document.createElement('div');
    content.className = 'changelog-group-releases';
    for(const entry of releases){
      const isCurrent = entry.tag === current;
      const article = document.createElement('article');
      article.className = 'changelog-release';
      article.id = 'changelog-release-'+entry.tag;
      article.tabIndex = -1;
      if(isCurrent){
        article.classList.add('is-current');
        article.setAttribute('data-current-release','true');
      }
      const head = document.createElement('div');head.className = 'changelog-release-head';
      const heading = document.createElement('h2');heading.textContent = entry.title;
      const meta = document.createElement('div');meta.className = 'changelog-release-meta';
      const version = document.createElement('span');
      version.className = 'changelog-version' + (isCurrent ? ' is-current' : '');
      version.textContent = entry.tag;
      meta.append(version);
      const date = document.createElement('time');date.dateTime = entry.publishedAt;
      date.textContent = formatDate(entry.publishedAt);meta.append(date);
      if(Number(entry.tag.split('.')[2]) > 0){
        const patch = document.createElement('span');
        patch.className = 'changelog-patch';
        patch.textContent = I18n.t('changelog.group.patch');
        meta.append(patch);
      }
      if(isCurrent){
        const label = document.createElement('strong');
        label.className = 'changelog-current-badge';
        label.textContent = I18n.t('changelog.current');
        meta.append(label);
      }
      head.append(heading,meta);article.append(head);
      const body = document.createElement('div');body.className = 'changelog-notes';
      if(entry.body.trim())notes(body,entry.body);
      else {const p = document.createElement('p');p.textContent = I18n.t('changelog.noNotes');body.append(p);}
      article.append(body);content.append(article);
    }
    group.append(summary,content);
    return group;
  }

  async function open(targetTag){
    const pending = load();
    render();
    await pending;
    if(document.getElementById('changelog').hidden)return;
    render();
    if(!targetTag)return;
    const article = document.getElementById('changelog-release-'+targetTag);
    if(!article)return;
    const group = article.closest('.changelog-group');
    group.classList.add('is-jumping');
    group.open = true;
    article.focus({preventScroll:true});
    article.scrollIntoView({block:'start',behavior:'instant'});
    group.classList.remove('is-jumping');
  }
  I18n.onChange(applyI18nChangelog);
  return Object.freeze({load, open, latest, getStatus, formatDate, applyI18nChangelog});
})();
