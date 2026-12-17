'use strict';

const CatalogLoader=(()=>{
  // Keep cover counts available without evaluating the chart data for a game.
  const games={
    gh1:['gh1-catalog.js?v=1.3.0-s3b-covers-todos1',49],
    gh2:['gh2-catalog.js?v=1.3.0-s3b-covers-todos1',98],
    gh3:['gh3-catalog.js?v=1.3.0-s3b-gh3-covers-fix3',141],
    gh80s:['gh80-catalog.js?v=1.3.0-s3b-covers-todos1',30],
    ghwt:['gh-worldtour-catalog.js?v=1.3.0-s3b-covers-todos1',242],
    ghot:['gh-ontour-catalog.js?v=1.3.0-s3b-covers-todos1',106],
    ghotd:['ghotd-catalog.js?v=1.3.100-ghotd-na',28],
    ghotmh:['ghotmh-catalog.js?v=1.3.101-ghotmh-na',28],
    gh5:['gh5-catalog.js?v=1.3.0-s3b-gh5-1',249],
    ghwor:['gh-warriors-catalog.js?v=1.3.0-s3b-wor-1',177],
    'band-hero':['band-hero-catalog.js?v=1.3.7',65],
    'gh-live':['gh-live-catalog.js?v=1.3.9',548],
    rb:['rb-catalog.js?v=1.3.102-rb-tiers',72],
    rb2:['rb2-catalog.js?v=1.3.103-rb2-tiers',84],
    rb3:['rb3-catalog.js?v=1.3.105-rb4-tiers',83],
    rb4:['rb4-catalog.js?v=1.3.106-rb4-tiers',65]
  };
  const bands=[
    'band-chorus-matches-catalog.js?v=1.0.0-026d99c76a',
    'chorus-data-catalog.js?v=1.0.0',
    'queen-band-catalog.js?v=1.3.11',
    'metallica-band-catalog.js?v=1.3.13',
    'linkin-park-band-catalog.js?v=1.3.17',
    'band-images-catalog.js?v=1.3.81-band-photos'
  ];
  const gameFiles=Object.values(games).map(([file])=>file);
  const library=[...gameFiles,...bands];
  const hasGame=key=>Object.prototype.hasOwnProperty.call(games,key);
  const loaded=new Set(),pending=new Map();
  let revision=0;
  function load(file){
    if(loaded.has(file))return Promise.resolve();
    if(pending.has(file))return pending.get(file);
    const request=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='js/'+file;
      script.onload=()=>{loaded.add(file);revision++;script.remove();resolve();};
      script.onerror=()=>{script.remove();reject(new Error(file));};
      document.head.append(script);
    }).finally(()=>pending.delete(file));
    pending.set(file,request);return request;
  }
  function filesFor(tab,key){
    if(tab==='games')return hasGame(key)?[games[key][0]]:[];
    if(tab==='bands')return library;
    if(tab==='genres')return [bands[1],games.ghotd[0],games.ghotmh[0],games.rb[0],games.rb2[0],games.rb3[0],games.rb4[0]];
    return [];
  }
  return Object.freeze({
    count:key=>hasGame(key)?games[key][1]:null,
    ready:(tab,key)=>filesFor(tab,key).every(file=>loaded.has(file)),
    loadView:(tab,key)=>Promise.all(filesFor(tab,key).map(load)),
    loadLibrary:()=>Promise.all(library.map(load)),
    libraryReady:()=>library.every(file=>loaded.has(file)),
    get revision(){return revision;}
  });
})();
