'use strict';
// FRETLINE · song-ini.js — classic script, shared global lexical scope.
  // ========================= SONG.INI PARSER =========================
  function parseIni(text) {
    const meta={};let section='';
    for (const raw of text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n')) {
      const line=raw.trim();if (!line || line.startsWith(';') || line.startsWith('#')) continue;
      const h=/^\[([^\]]+)\]/.exec(line);
      if (h){section=h[1].trim().toLowerCase();continue;}
      if (section!=='song') continue;
      const eq=line.indexOf('=');if (eq<0)continue;
      const key=line.slice(0,eq).trim().toLowerCase();
      let val=line.slice(eq+1).trim();if (val.startsWith('"')&&val.endsWith('"')) val=val.slice(1,-1);
      meta[key]=val;
    }
    return meta;
  }
