'use strict';
// FRETLINE · Setlist. Vista histórica local + charts reales de Chorus.
// Un título del juego original NO contiene MD5 ni portada de Chorus.
// No consultar al entrar: solo al pulsar un chart o un filtro de género.
const Setlist=(()=>{
  const $s=id=>document.getElementById(id);
  const cards=$s('setlistCards'),status=$s('setlistStatus'),more=$s('setlistMore'),moreFooter=more.parentNode;
  // Géneros: dos niveles (categoría → subcategoría). Cada hoja declara los
  // valores enviados a /search/advanced y un patrón que valida el campo genre
  // del chart, nunca el título de la canción.
  const genreNormalize=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  const GENRE_BATCH=12;
  const GENRE_CATEGORIES=Object.freeze([
    {
      id:'rock',labelKey:'setlist.genre.cat.rock',
      generic:/^(rock|arena rock|modern rock|rock and roll|roots rock|garage rock|noise rock|space rock|dance rock|electro rock|art rock|experimental rock|rock experimental|rap rock)$/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.rock.all',queries:['Rock']},
        {id:'classic',labelKey:'setlist.genre.sub.rock.classic',queries:['Classic Rock'],match:/\bclassic rock\b/},
        {id:'hard',labelKey:'setlist.genre.sub.rock.hard',queries:['Hard Rock'],match:/\bhard rock\b/},
        {id:'prog',labelKey:'setlist.genre.sub.rock.prog',queries:['Progressive Rock','Prog Rock'],match:/\bprog(?:ressive)? rock\b/},
        {id:'southern',labelKey:'setlist.genre.sub.rock.southern',queries:['Southern Rock'],match:/\bsouthern rock\b/},
        {id:'psychedelic',labelKey:'setlist.genre.sub.rock.psychedelic',queries:['Psychedelic Rock'],match:/\bpsychedelic\b/},
        {id:'glam',labelKey:'setlist.genre.sub.rock.glam',queries:['Glam Rock'],match:/\bglam rock\b/}
      ]
    },
    {
      id:'metal',labelKey:'setlist.genre.cat.metal',
      generic:/metal|deathcore|djent|grindcore/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.metal.all',queries:['Metal']},
        {id:'heavy',labelKey:'setlist.genre.sub.metal.heavy',queries:['Heavy Metal'],match:/\bheavy metal\b/},
        {id:'thrash',labelKey:'setlist.genre.sub.metal.thrash',queries:['Thrash Metal'],match:/\bthrash\b/},
        {id:'death',labelKey:'setlist.genre.sub.metal.death',queries:['Death Metal'],match:/\bdeath\b/},
        {id:'metalcore',labelKey:'setlist.genre.sub.metal.metalcore',queries:['Metalcore'],match:/metalcore|mathcore|easycore/},
        {id:'power',labelKey:'setlist.genre.sub.metal.power',queries:['Power Metal'],match:/\bpower metal\b/},
        {id:'progressive',labelKey:'setlist.genre.sub.metal.progressive',queries:['Progressive Metal'],match:/\bprogressive metal\b|\bprog metal\b/},
        {id:'nu',labelKey:'setlist.genre.sub.metal.nu',queries:['Nu Metal'],match:/\bnu metal\b/},
        {id:'doom',labelKey:'setlist.genre.sub.metal.doom',queries:['Doom','Stoner'],match:/doom|stoner/}
      ]
    },
    {
      id:'alternative',labelKey:'setlist.genre.cat.alternative',
      generic:/\balternative\b|\bindie\b|\bgrunge\b|\bemo\b|post punk|math rock|shoegaze|dream pop|noise pop|lo fi|post grunge/,
      exclude:/metal/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.alternative.all',queries:['Alternative']},
        {id:'grunge',labelKey:'setlist.genre.sub.alternative.grunge',queries:['Grunge'],match:/\bgrunge\b/},
        {id:'indie',labelKey:'setlist.genre.sub.alternative.indie',queries:['Indie'],match:/\bindie\b/},
        {id:'postpunk',labelKey:'setlist.genre.sub.alternative.postpunk',queries:['Post-Punk'],match:/post punk|postpunk|new wave/},
        {id:'math',labelKey:'setlist.genre.sub.alternative.math',queries:['Math Rock'],match:/\bmath rock\b/},
        {id:'emo',labelKey:'setlist.genre.sub.alternative.emo',queries:['Emo'],match:/\bemo\b/}
      ]
    },
    {
      id:'punk',labelKey:'setlist.genre.cat.punk',
      generic:/\bpunk\b|\bhardcore\b|\bska\b/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.punk.all',queries:['Punk','Hardcore']},
        {id:'pop',labelKey:'setlist.genre.sub.punk.pop',queries:['Pop Punk'],match:/\bpop punk\b/},
        {id:'rock',labelKey:'setlist.genre.sub.punk.rock',queries:['Punk Rock'],match:/\bpunk\b/,exclude:/\bpop punk\b|\bska\b/},
        {id:'hardcore',labelKey:'setlist.genre.sub.punk.hardcore',queries:['Hardcore'],match:/\bhardcore\b/,exclude:/post hardcore|metalcore|mathcore|easycore/},
        {id:'posthardcore',labelKey:'setlist.genre.sub.punk.posthardcore',queries:['Post-Hardcore'],match:/post hardcore/},
        {id:'ska',labelKey:'setlist.genre.sub.punk.ska',queries:['Ska'],match:/\bska\b/}
      ]
    },
    {
      id:'pop',labelKey:'setlist.genre.cat.pop',
      generic:/\bpop\b|electronic|\bedm\b|synth|disco|\bdance\b|house|dubstep|techno|trance|breakbeat|electro/,
      exclude:/\bpunk\b|metal|\bhardcore\b|grunge|\bemo\b|indie|alternative/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.pop.all',queries:['Pop','Electronic']},
        {id:'synthwave',labelKey:'setlist.genre.sub.pop.synthwave',queries:['Synthwave'],match:/synthwave|synth pop|\bsynth\b/},
        {id:'electronic',labelKey:'setlist.genre.sub.pop.electronic',queries:['Electronic'],match:/electronic|\bedm\b|electro|\bhouse\b|dubstep|techno|trance|breakbeat|drum and bass/},
        {id:'rock',labelKey:'setlist.genre.sub.pop.rock',queries:['Pop Rock'],match:/\bpop rock\b|\bpower pop\b/},
        {id:'disco',labelKey:'setlist.genre.sub.pop.disco',queries:['Disco'],match:/\bdisco\b|\bdance\b/}
      ]
    },
    {
      id:'blues',labelKey:'setlist.genre.cat.blues',
      generic:/blues|\bjazz\b|\bfunk\b|\bsoul\b|r b|rnb|fusion/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.blues.all',queries:['Blues','Jazz','Funk']},
        {id:'bluesrock',labelKey:'setlist.genre.sub.blues.bluesrock',queries:['Blues Rock'],match:/blues/},
        {id:'jazz',labelKey:'setlist.genre.sub.blues.jazz',queries:['Jazz Fusion'],match:/\bjazz\b|fusion/},
        {id:'funk',labelKey:'setlist.genre.sub.blues.funk',queries:['Funk Rock'],match:/\bfunk\b/},
        {id:'soul',labelKey:'setlist.genre.sub.blues.soul',queries:['Soul'],match:/\bsoul\b|r b|rnb/}
      ]
    },
    {
      id:'soundtracks',labelKey:'setlist.genre.cat.soundtracks',
      generic:/soundtrack|video game|\bgame\b|anime|\bost\b|\bfilm\b|\bmovie\b|\btv\b|cinema|musical|chiptune|8 bit|vgm/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.soundtracks.all',queries:['Soundtrack','Video Game','Anime']},
        {id:'vgm',labelKey:'setlist.genre.sub.soundtracks.vgm',queries:['Video Game'],match:/video game|\bgame\b|8 bit|chiptune|vgm/},
        {id:'anime',labelKey:'setlist.genre.sub.soundtracks.anime',queries:['Anime'],match:/\banime\b/},
        {id:'filmtv',labelKey:'setlist.genre.sub.soundtracks.filmtv',queries:['Soundtrack'],match:/soundtrack|\bfilm\b|\bmovie\b|\btv\b|cinema|musical/}
      ]
    },
    {
      id:'shred',labelKey:'setlist.genre.cat.shred',
      generic:/instrumental|shred|neoclassical|neo classical|guitar lesson|\bsolo\b/,
      subgenres:[
        {id:'all',labelKey:'setlist.genre.sub.shred.all',queries:['Instrumental','Shred','Neoclassical']},
        {id:'guitar',labelKey:'setlist.genre.sub.shred.guitar',queries:['Shred'],match:/\bshred\b|guitar lesson|\bsolo\b/},
        {id:'neoclassical',labelKey:'setlist.genre.sub.shred.neoclassical',queries:['Neoclassical'],match:/neoclassical|neo classical|classical/},
        {id:'instrumental',labelKey:'setlist.genre.sub.shred.instrumental',queries:['Instrumental Rock'],match:/instrumental/}
      ]
    }
  ]);
  // GH I se añade únicamente a la vista de Setlist, SIN alterar los packs
  // originales de MultiCatalog usados por las salas multijugador.
  // Repertorio principal de Guitar Hero (2005):
  // https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero
  const GH1=`Ace of Spades|Motörhead
Bark at the Moon|Ozzy Osbourne
Cochise|Audioslave
Cowboys from Hell|Pantera
Crossroads|Cream
Fat Lip|Sum 41
Frankenstein|The Edgar Winter Group
Godzilla|Blue Öyster Cult
Heart Full of Black|Burning Brides
Hey You|The Exies
Higher Ground|Red Hot Chili Peppers
I Love Rock 'n Roll|Joan Jett & the Blackhearts
I Wanna Be Sedated|Ramones
Infected|Bad Religion
Iron Man|Black Sabbath
Killer Queen|Queen
More Than a Feeling|Boston
No One Knows|Queens of the Stone Age
Sharp Dressed Man|ZZ Top
Smoke on the Water|Deep Purple
Spanish Castle Magic|The Jimi Hendrix Experience
Stellar|Incubus
Symphony of Destruction|Megadeth
Take it Off|The Donnas
Take Me Out|Franz Ferdinand
Texas Flood|Stevie Ray Vaughan
Thunder Kiss '65|White Zombie
Unsung|Helmet
You've Got Another Thing Comin'|Judas Priest
Ziggy Stardust|David Bowie`;
  // Catálogo del disco (sin DLC), ampliado con canciones extra y diferencias de edición.
  // Fuentes verificadas en documentación pública (solo datos locales; sin solicitudes al cargar):
  // GH I: https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero
  // GH II: https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_II (incluye Xbox 360)
  // GH III: https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_III:_Legends_of_Rock
  // World Tour: https://www.engadget.com/2008-09-12-guitar-hero-world-tours-86-track-song-list-fully-revealed.html
  // Warriors of Rock: https://investor.activision.com/news-releases/news-release-details/guitar-heror-warriors-rock-unleashes-all-90-disc-tracks
  const gameExtras={
    'GH I':`All of This|Shaimus
Behind the Mask|Anarchy Club
The Breaking Wheel|Artillery
Callout|The Acro-Brats
Cavemen Rejoice|The Bags
Cheat on the Church|Graveyard BBQ
Decontrol|Drist
Eureka, I've Found Love|The Upper Crust
Even Rats|The Slip
Farewell Myth|Made in Mexico
Fire It Up|Black Label Society
Fly on the Wall|Din
Get Ready 2 Rokk|Freezepop
Guitar Hero|Monkey Steals the Peach
Hey|Honest Bob and the Factory-to-Dealer Incentives
Sail Your Ship By|Count Zero
Story of My Love|The Model Sons`,
    'GH II':`Arterial Black|Drist
Collide|Anarchy Club
Drink Up|Ounce of Self
Elephant Bones|That Handsome Devil
Fall of Pangea|Valient Thorr
FTK|VAGIANT
Gemini|Brian Kahanek
Jordan|Buckethead
Kicked to the Curb|Noble Rot
Laughtrack|The Acro-Brats
Less Talk More Rokk|Freezepop
Mr. Fix It|The Amazing Crowns
One for the Road|The Breaking Wheel
Parasite|The Neighborhoods
Push Push (Lady Lightning)|Bang Camaro
Radium Eyes|Count Zero
Raw Dog|The Last Vegas
Red Lottery|Megasus
Six|All That Remains
Soy Bomb|Honest Bob and the Factory-to-Dealer Incentives
The Light That Blinds|Shadows Fall
The New Black|Every Time I Die
Thunderhorse|Dethklok
Trogdor|Strong Bad
X-Stream|Voivod
Yes We Can|Made in Mexico`,
    'GH III':`Stricken|Disturbed
Suck My Kiss|Red Hot Chili Peppers
Avalancha|Héroes del Silencio
Can't Be Saved|Senses Fail
Closer|Lacuna Coil
Don't Hold Back|The Sleeping
Down 'n Dirty|L.A. Slum Lords
F.C.P.R.E.M.I.X.|The Fall of Troy
Generation Rock|Revolverheld
Go That Far|Bret Michaels Band
Hier kommt Alex|Die Toten Hosen
I'm in the Band|The Hellacopters
Impulse|An Endless Sporadic
In Love|Scouts of St. Sebastian
In the Belly of a Shark|Gallows
Mauvais Garçon|Naast
Metal Heavy Lady|Lions
Minus Celsius|Backyard Babies
My Curse|Killswitch Engage
Nothing for Me Here|Dope
Prayer of the Refugee|Rise Against
Radio Song|Superbus
Ruby|Kaiser Chiefs
She Bangs the Drums|The Stone Roses
Take This Life|In Flames
The Way It Ends|Prototype
Guitar Battle vs. Tom Morello|Tom Morello
Guitar Battle vs. Slash|Slash
The Devil Went Down to Georgia|Steve Ouimette`,
    'World Tour':`Too Much Too Young|Airbourne
Ramblin' Man|The Allman Brothers Band
Good God|Anouk
One Armed Scissor|At the Drive-In
Hail to the Freaks|Beatsteaks
Rebel Yell|Billy Idol
Stillborn|Black Label Society
Weapon of Choice|Black Rebel Motorcycle Club
One Way or Another|Blondie
Hollywood Nights|Bob Seger & The Silver Bullet Band
Scream Aim Fire|Bullet for My Valentine
Shiver|Coldplay
Up Around the Bend|Creedence Clearwater Revival
Pull Me Under|Dream Theater
You're Gonna Say Yeah!|HushPuppies
Obstacle 1|Interpol
Purple Haze (Live)|Jimi Hendrix
The Wind Cries Mary|Jimi Hendrix
Satch Boogie|Joe Satriani
Vinternoll2|Kent
Our Truth|Lacuna Coil
The One I Love|R.E.M.
What I've Done|Linkin Park
Prisoner of Society|The Living End
Rooftops (A Liberation Broadcast)|Lostprophets
Sweet Home Alabama (Live)|Lynyrd Skynyrd
L'Via L'Viaquez|The Mars Volta
Kick Out the Jams|MC5
Trapped Under Ice|Metallica
Overkill|Motörhead
Nuvole e Lenzuola|Negramaro
Spiderwebs|No Doubt
Soul Doubt|NOFX
Some Might Say|Oasis
Re-Education (Through Labor)|Rise Against
Pretty Vacant|Sex Pistols
Today|The Smashing Pumpkins
Demolition Man (Live)|Sting
Toy Boy|Stuck in the Sound
Santeria|Sublime
Stranglehold|Ted Nugent
Parabola|Tool
Schism|Tool
Vicarious|Tool
On the Road Again|Willie Nelson
Ted Nugent Guitar Duel|Ted Nugent
Zakk Wylde Guitar Duel|Zakk Wylde`,
    'Warriors of Rock':`The Outsider|A Perfect Circle
Indians|Anthrax
Nemesis|Arch Enemy
Ravenous|Atreyu
Re-Ignition (Live)|Bad Brains
I Know What I Am|Band of Skulls
Tones of Home|Blind Melon
Machinehead|Bush
What Do I Get?|Buzzcocks
If You Want Peace... Prepare for War|Children of Bodom
Pour Some Sugar on Me (Live)|Def Leppard
Setting Fire to Sleeping Giants|The Dillinger Escape Plan
Money for Nothing|Dire Straits
No Way Back|Foo Fighters
Move It on Over (Live)|George Thorogood and the Destroyers
Slow Hands|Interpol
Black Widow of La Porte|John 5
Love Gun|Kiss
Call Me the Breeze (Live)|Lynyrd Skynyrd
Paranoid (Live)|Metallica & Ozzy Osbourne
I'm Not Okay (I Promise)|My Chemical Romance
Rockin' in the Free World|Neil Young
How You Remind Me|Nickelback
(You Can Still) Rock in America|Night Ranger
Wish|Nine Inch Nails
Self Esteem|The Offspring
Suffocated|Orianthi
I'm Broken|Pantera
Lasso|Phoenix
Unskinny Bop|Poison
Jet City Woman|Queensrÿche
Theme from Spider-Man|Ramones
Lunatic Fringe|Red Rider
Losing My Religion|R.E.M.
Savior|Rise Against
Stray Cat Blues|The Rolling Stones
2112 Pt. 1 - Overture|Rush
2112 Pt. 2 - The Temples of Syrinx|Rush
2112 Pt. 3 - Discovery|Rush
2112 Pt. 4 - Presentation|Rush
2112 Pt. 5 - Oracle: The Dream|Rush
2112 Pt. 6 - Soliloquy|Rush
2112 Pt. 7 - Grand Finale|Rush
It's Only Another Parsec...|RX Bandits
There's No Secrets This Year|Silversun Pickups
Ghost|Slash featuring Ian Astbury
Deadfall|Snot
Speeding (Vault Version)|Steve Vai
Interstate Love Song|Stone Temple Pilots
Motivation|Sum 41
Modern Day Cowboy|Tesla
Scumbag Blues|Them Crooked Vultures
Listen to Her Heart|Tom Petty & The Heartbreakers
Sharp Dressed Man (Live)|ZZ Top`
  };
  function parseGameSongs(lines,game){
    return lines.trim().split('\n').map(line=>{const separator=line.indexOf('|');
      return Object.freeze({title:line.slice(0,separator).trim(),artist:line.slice(separator+1).trim(),game});
    });
  }
  const legacySongs=[...parseGameSongs(GH1,'GH I'),...GH_LEGACY_SONGS];
  const legacyExtras=Object.entries(gameExtras).filter(([game])=>game!=='Warriors of Rock')
    .flatMap(([game,lines])=>parseGameSongs(lines,game));
  const curatedBandEntries={};
  const simpleKey=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  let history=legacySongs,renderedCatalogRevision=-1;
  const legacyResolved=new Map(),historyFeedback=new Map();
  let tab='games',game='GH III',gh3Group='todos',gh3Venue='todos',gh2Group='todos',gh2Venue='todos',gh1Group='todos',gh1Venue='todos',gh80Group='todos',gh80Venue='todos',wtPart='todos',wtGroup='todos',otPart='todos',otRegion='todos',otTier='todos',catalogParts={},catalogTiers={},gh5Part='todos',gh5Group='todos',worPart='todos',worGroup='todos',bandHeroPart='todos',bandHeroVenue='todos',ghLivePart='todos',ghLiveGroup='todos',band='',bandAlbum='todos',bandExpanded=false,genreCategory='rock',genreSub='all',genreData=null,localGenreChartsCache=null,listId='',visible=8,busy=false,cooldownUntil=0,cooldownTimer=null;
  // Estantería 3D: se puede colapsar para dejar más sitio al repertorio y
  // «Todos los juegos» muestra sólo las portadas hasta elegir una.
  let shelfExpanded=true,shelfOnly=false;
  // The resize listener is registered once and tracks the current shelf.
  let gameCarousels=[],gameCarouselResizeBound=false;
  let listFilter='';
  // Directorio de bandas: índice alfabético y orden son estado de la vista.
  let bandLetter='all',bandSort='songs',bandFullOnly=false,bandLimit=0,bandViewKey='';
  const listCoverMeta=new Map(),listCoverTried=new Set(),listCoverPending=new Set(),listCoverRetry=new Map();
  // La expansión de paneles es estado de la vista, no sólo del DOM: render()
  // (y por tanto el cambio de idioma) debe reconstruirlos abiertos.
  const expandedCuratedPanels=new Set(),expandedVersionPanels=new Set();
  let activeRequest=0;
  const normalized=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  // Los estados guardan clave + vars; las vars que son texto traducido se
  // resuelven al pintar, no al producirse el error (cambio de idioma en caliente).
  function slMsg(key,vars){return {key,vars:vars||{}};}
  function slText(spec){
    if(typeof spec==='string')return spec;
    if(!spec)return '';
    const vars={};
    for(const [name,value] of Object.entries(spec.vars||{}))vars[name]=typeof value==='function'?value():value;
    return I18n.t(spec.key,vars);
  }
  function paintMsg(node,spec){node.textContent=slText(spec);}
  let statusSpec='',statusError=false;
  function paintStatus(){const text=slText(statusSpec);status.textContent=text;status.hidden=!text;status.classList.toggle('is-error',statusError&&!!text);}
  function setStatus(message,error=false){statusSpec=message;statusError=!!error;paintStatus();}
  function cooldown(){return Date.now()<cooldownUntil;}
  function buttons(){
    const limited=cooldown();
    for(const button of $s('setlistGenreChips').querySelectorAll('button'))button.disabled=limited||busy;
    for(const button of $s('setlistSubgenreChips').querySelectorAll('button'))button.disabled=limited||busy;
    const reroll=$s('setlistGenreReroll');if(reroll)reroll.disabled=limited||busy;
    for(const button of $s('setlistBandChips').querySelectorAll('button'))button.disabled=limited||busy;
    $s('setlistGenres').disabled=limited&&tab!=='genres';
    more.disabled=busy||(limited&&tab==='genres');
    for(const button of cards.querySelectorAll('button.setlist-load'))button.disabled=busy||chorusBusy()||button.dataset.unavailable==='true'||(limited&&button.dataset.legacyResolve==='true');
  }
  function throttle(){
    cooldownUntil=Date.now()+60000;
    clearTimeout(cooldownTimer);
    cooldownTimer=setTimeout(()=>{cooldownUntil=0;buttons();},60000);
    buttons();
  }
  function preserve(){ReadyPlacement.preserve(cards);cards.replaceChildren();moreFooter.append(more);}
  // Mismo formato de duración para todos los repertorios. La ficha del juego
  // sirve de valor inicial; tras abrir el .sng puede conocerse el audio exacto.
  function setlistFactsText(item,game){
    const length=Number(item.song_length);
    const seconds=Number.isFinite(length)&&length>0?Math.floor(length/1000):0;
    return [seconds?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:'',
      displaySongText(item.genre),game].filter(Boolean).join(' · ');
  }
  // Actualizar datos in situ: el panel Jugar y sus acciones no se desmontan.
  function refreshLoadedMetadata(item){
    const md5=String(item?.md5||'').toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(md5))return;
    for(const row of cards.querySelectorAll('.setlist-result')){
      if(row.dataset.md5!==md5)continue;
      const facts=row.querySelector('.song-facts');
      if(facts)facts.textContent=setlistFactsText(item,row.dataset.setlistGame||'');
    }
  }
  function itemIsNew(item){
    const addedAt=String(item?.addedAt||'').trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(addedAt))return false;
    const ts=Date.parse(addedAt+'T00:00:00Z');
    return Number.isFinite(ts)&&ts>=Date.now()-(NEW_BAND_DAYS*24*60*60*1000);
  }
  function makeItem(item,opts={}){
    const id=String(item.md5||'').toLowerCase();
    const row=document.createElement('article');row.className='search-item setlist-result';row.dataset.md5=id;
    row.dataset.setlistGame=opts.game||'';
    const fill=document.createElement('div');fill.className='search-download-fill';fill.setAttribute('aria-hidden','true');
    const info=document.createElement('div');info.className='search-item-info';
    const title=document.createElement('strong');title.textContent=displaySongText(item.name)||I18n.t('setlist.meta.untitled');
    if(itemIsNew(item)){
      const fresh=document.createElement('span');fresh.className='setlist-new-badge';fresh.textContent=I18n.t('setlist.badge.new');
      title.append(' ',fresh);
    }
    const meta=document.createElement('div');meta.className='song-sub';
    meta.textContent=[displaySongText(item.artist),displaySongText(item.album),item.charter?I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):''].filter(Boolean).join(' · ');
    const facts=document.createElement('div');facts.className='song-facts';
    facts.textContent=setlistFactsText(item,opts.game);
    const download=document.createElement('div');download.className='search-download-state';download.hidden=true;download.setAttribute('role','status');
    info.append(title,meta,facts,download);
    const actions=document.createElement('div');actions.className='search-item-actions';
    const load=document.createElement('button');load.type='button';load.className='small primary search-load setlist-load';
    load.dataset.validMd5=String(/^[a-f0-9]{32}$/.test(id));
    load.dataset.loaded=String(!!(state.song&&state.buffer&&state.loadedMd5===id));
    load.textContent=I18n.t(load.dataset.loaded==='true'?'setlist.load.viewOptions':'setlist.load.song');
    load.addEventListener('click',()=>{
      if(busy||chorusBusy())return;
      ReadyPlacement.select('setlist',id);
      if(state.song&&state.buffer&&state.loadedMd5===id){ReadyPlacement.reveal();return;}
      load.disabled=true;load.textContent=I18n.t('setlist.load.loading');
      void loadChorusSong(item).finally(()=>{load.disabled=false;load.textContent=I18n.t('setlist.load.song');});
    });
    actions.append(load);
    if(typeof Accounts!=='undefined'){
      const add=Accounts.addSongButton(item);if(add)actions.append(add);
    }
    row.append(fill,SongCovers.make(item),info,actions);
    addSearchLeaderboard(row,item);
    return row;
  }
  function gameKey(entry){return `${entry.game}|${entry.title}|${entry.artist}`;}
  function compatibleLegacy(item){
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))return false;
    const counts=item.notesData?.noteCounts;
    return !Array.isArray(counts)||counts.some(n=>n?.instrument==='guitar'&&n?.difficulty==='expert'&&n?.count>0);
  }
  const matchValue=value=>normalized(value).replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  // Chorus no garantiza el formato de créditos de Guitar Hero: "Thin Lizzy
  // (WaveGroup)" y "Thin Lizzy" deben poder representar la misma canción.
  // No se exige que el chart sea el master original; mostramos el crédito real.
  const titleKey=value=>matchValue(value).replace(/\s*\b(?:live|remaster(?:ed)?|cover|original chart)\b\s*$/,'').trim();
  function artistKey(value){
    return matchValue(value).replace(/^(?:as made famous by|as performed by|performed by) /,'')
      .replace(/\b(?:wave ?group|neversoft|harmonix|original recording|cover version|as made famous by)\b/g,'')
      .replace(/^the /,'').replace(/\s+/g,' ').trim();
  }
  function artistMatch(entry,item){
    const wanted=artistKey(entry.artist),found=artistKey(item.artist);
    if(!wanted||!found)return false;
    if(wanted===found)return true;
    // El crédito puede incluir "(WaveGroup)", "feat." o "& ...".
    return (found.startsWith(wanted+' ')||wanted.startsWith(found+' '))&&Math.min(wanted.length,found.length)>=5;
  }
  function titleMatch(entry,item){
    const sought=titleKey(entry.title),candidate=titleKey(item.name||item.title);
    if(!sought||!candidate)return false;
    return sought===candidate||candidate.startsWith(sought+' live')||candidate.startsWith(sought+' cover')||
      candidate.startsWith(sought+' remaster')||candidate.startsWith(sought+' ')&&candidate.includes('wavegroup');
  }
  function matchedEntry(entry,item){return titleMatch(entry,item)&&artistMatch(entry,item);}
  function quality(entry,item){
    let points=0;
    if(artistMatch(entry,item))points+=20;
    if(titleKey(entry.title)===titleKey(item.name))points+=4;
    if(/neversoft|harmonix|wave ?group|redoctane/i.test(item.charter||''))points+=2;
    const counts=item.notesData?.noteCounts;
    if(Array.isArray(counts)&&counts.some(n=>n?.instrument==='guitar'&&n?.difficulty==='expert'&&n?.count>0))points+=1;
    return points;
  }
  function matchedLegacy(entry,data){
    // Usar el título real para encontrar candidatos; el artista afecta la
    // prioridad pero no elimina un chart con créditos de versiones alternativas.
    return data.filter(item=>compatibleLegacy(item)&&titleMatch(entry,item))
      .sort((a,b)=>quality(entry,b)-quality(entry,a));
  }
  const matchedSearchPayloads=new WeakMap();
  function matchKnownCharts(){
    // Reutilizar resultados existentes sin realizar ninguna solicitud nueva.
    for(const payload of chorus.searchCache.values()){
      if(!Array.isArray(payload?.data))continue;
      if(matchedSearchPayloads.get(payload)===renderedCatalogRevision)continue;
      matchedSearchPayloads.set(payload,renderedCatalogRevision);
      for(const item of payload.data){
        if(!compatibleLegacy(item))continue;
        for(const entry of history){
          // La detección automática sí requiere artista: no adjudicar un chart
          // de otro intérprete a todo el repertorio local por compartir título.
          if(!matchedEntry(entry,item))continue;
          const key=gameKey(entry),previous=legacyResolved.get(key);
          if(!previous||previous.kind!=='ready'||quality(entry,item)>quality(entry,previous.item))
            legacyResolved.set(key,{kind:'ready',item});
        }
      }
    }
  }
  function liveStudioTitle(value){
    // Solo sufijo «(Live)», no títulos reales como «Live While We're Young».
    const name=String(value||'').replace(/\s*\(\s*live\s*\)\s*$/i,'').trim();
    return name!==String(value||'').trim()?name:null;
  }
  async function resolveLegacy(entry){
    // Una canción de GHTV marcada «(Live)» puede tener solo chart de estudio
    // en Chorus. Si falta, buscar el TÍTULO BASE con el MISMO ARTISTA.
    // Máximo tres peticiones al pulsar; nunca al navegar la setlist.
    const studio=entry.game==='GH Live'?liveStudioTitle(entry.title):null;
    if(studio){
      const queries=[`${studio} ${entry.artist}`,studio,studio];
      const pages=[1,1,2];
      const candidates=[];
      for(let i=0;i<queries.length;i++){
        const result=await searchPage(queries[i],pages[i]);
        candidates.push(...matchedLegacy(entry,result.data).filter(item=>artistMatch(entry,item)));
        candidates.sort((a,b)=>
          Number(!!liveStudioTitle(b.name))-Number(!!liveStudioTitle(a.name))||quality(entry,b)-quality(entry,a));
        if(candidates.length)return candidates[0];
        if(i===1&&result.found<=result.data.length)break;
      }
      return null;
    }
    // Búsqueda estándar del resto de los juegos.
    const first=await searchPage(entry.title,1);
    const candidates=matchedLegacy(entry,first.data);
    if(candidates.length&&artistMatch(entry,candidates[0]))return candidates[0];
    if(first.found>first.data.length&&first.data.length){
      const second=await searchPage(entry.title,2);
      candidates.push(...matchedLegacy(entry,second.data));
      candidates.sort((a,b)=>quality(entry,b)-quality(entry,a));
      if(candidates.length&&artistMatch(entry,candidates[0]))return candidates[0];
    }
    const combined=await searchPage(`${entry.title} ${entry.artist}`,1);
    candidates.push(...matchedLegacy(entry,combined.data));
    candidates.sort((a,b)=>quality(entry,b)-quality(entry,a));
    return candidates[0]||null;
  }
  function prepareManualSearch(entry){
    const query=$s('chorusQuery');query.value=entry.game==='GH Live'?(liveStudioTitle(entry.title)||entry.title):entry.title;
    $s('chorusPanel').scrollIntoView({behavior:'smooth',block:'start'});
    query.focus();
  }
  function historicalButtonKey(entry){
    if(legacyResolved.get(gameKey(entry))?.kind==='unresolved')return 'setlist.history.retry';
    return entry.game==='GH Live'&&liveStudioTitle(entry.title)?'setlist.history.searchStudio':'setlist.history.searchChart';
  }
  function historicalRow(entry,position,renderResolved){
    const key=gameKey(entry),resolved=legacyResolved.get(key);
    const makeResolved=renderResolved||((item)=>makeItem(item,{game:[entry.game,entry.groupLabel].filter(Boolean).join(' · ')}));
    if(resolved?.item)return makeResolved(resolved.item);
    const row=document.createElement('article');row.className='setlist-historical-row';
    const index=document.createElement('span');index.className='setlist-index';index.textContent=String(position).padStart(2,'0');
    const info=document.createElement('div');info.className='setlist-historical-info';
    const name=document.createElement('strong');name.textContent=entry.title;
    const artist=document.createElement('span');artist.textContent=[entry.artist,entry.groupLabel].filter(Boolean).join(' · ');
    const badge=document.createElement('span');badge.className='setlist-historical-badge';
    badge.dataset.setlistBadge=resolved?.kind==='unresolved'?'unresolved':'unverified';
    badge.textContent=I18n.t(resolved?.kind==='unresolved'?'setlist.history.badgeUnresolved':'setlist.history.badgeUnverified');
    const feedbackSpec=historyFeedback.get(key);
    const feedback=document.createElement('p');feedback.className='setlist-card-feedback';feedback.setAttribute('role','status');
    feedback.hidden=resolved?.kind!=='unresolved'&&!feedbackSpec;
    paintMsg(feedback,feedbackSpec||slMsg('setlist.history.feedback'));
    feedback.classList.toggle('is-error',!!feedbackSpec?.error);
    info.append(name,artist,feedback);
    const actions=document.createElement('div');actions.className='setlist-historical-actions';
    const button=document.createElement('button');button.type='button';button.className='small ghost setlist-load';button.dataset.legacyResolve='true';
    button.dataset.unavailable='false';
    button.textContent=I18n.t(historicalButtonKey(entry));
    button.addEventListener('click',async()=>{
      if(busy||chorusBusy()||cooldown())return;
      busy=true;buttons();button.textContent=I18n.t('setlist.history.searching');
      feedback.hidden=false;
      feedback.textContent=I18n.t(entry.game==='GH Live'&&liveStudioTitle(entry.title)?'setlist.history.searchingStudio':'setlist.history.searchingExpert');
      try{
        const item=await resolveLegacy(entry);
        if(!item){
          legacyResolved.set(key,{kind:'unresolved'});
          historyFeedback.delete(key);
          feedback.textContent=I18n.t('setlist.history.noMatch');
          badge.textContent=I18n.t('setlist.history.badgeUnresolved');badge.dataset.setlistBadge='unresolved';
          button.textContent=I18n.t('setlist.history.retry');button.dataset.unavailable='false';button.disabled=false;
          manual.hidden=false;
          return;
        }
        legacyResolved.set(key,{kind:'ready',item});
        historyFeedback.delete(key);
        row.dataset.md5=item.md5.toLowerCase();
        ReadyPlacement.select('setlist',item.md5);
        const fresh=makeResolved(item);
        if(!artistMatch(entry,item)){
          const note=document.createElement('p');note.className='setlist-card-feedback';
          note.textContent=I18n.t('setlist.history.altVersion',{artist:displaySongText(item.artist||I18n.t('setlist.meta.artistUnknown'))});
          fresh.querySelector('.search-item-info')?.append(note);
        }
        row.replaceWith(fresh);
        ReadyPlacement.place();
        if(state.song&&state.buffer&&state.loadedMd5===item.md5.toLowerCase())ReadyPlacement.reveal();
        else await loadChorusSong(item);
      }catch(e){const spec=errorText(e);spec.error=true;historyFeedback.set(key,spec);feedback.hidden=false;paintMsg(feedback,spec);feedback.classList.toggle('is-error',true);manual.hidden=false;}
      finally{busy=false;buttons();if(!row.dataset.md5)button.textContent=I18n.t(historicalButtonKey(entry));}
    });
    const manual=document.createElement('button');manual.type='button';manual.className='small ghost setlist-manual';
    manual.textContent=I18n.t('setlist.history.otherVersions');
    manual.hidden=resolved?.kind!=='unresolved'&&!feedbackSpec?.error;
    manual.addEventListener('click',()=>prepareManualSearch(entry));
    actions.append(button,manual);row.append(index,info,badge,actions);
    return row;
  }
  function errorText(e){
    if(e?.httpStatus===429)return slMsg('setlist.error.rate');
    if(e?.httpStatus===404)return slMsg('setlist.error.notFound');
    if(e instanceof TypeError)return slMsg('setlist.error.offline');
    if(e?.message==='INVALID_JSON')return slMsg('setlist.error.invalidJson');
    return slMsg('setlist.error.raw',{detail:()=>e?.message||I18n.t('setlist.error.unexpected')});
  }
  async function searchPage(query,page){
    const key=query.toLowerCase()+'|'+page;
    if(chorus.searchCache.has(key))return chorus.searchCache.get(key);
    const response=await fetch('https://api.enchor.us/search',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
      body:JSON.stringify({search:query,page,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website'})
    });
    if(!response.ok){const e=new Error('HTTP '+response.status);e.httpStatus=response.status;if(response.status===429)throttle();throw e;}
    let payload;try{payload=await response.json();}catch(_){throw Error('INVALID_JSON');}
    if(!payload||!Array.isArray(payload.data)||!Number.isFinite(payload.found)||payload.found<0)throw Error('INVALID_JSON');
    chorus.searchCache.set(key,payload);return payload;
  }
  function genreCategoryById(id){return GENRE_CATEGORIES.find(category=>category.id===id)||GENRE_CATEGORIES[0];}
  function genreSubById(category,id){return category.subgenres.find(sub=>sub.id===id)||category.subgenres[0];}
  function currentGenre(){
    const category=genreCategoryById(genreCategory);
    genreCategory=category.id;
    const sub=genreSubById(category,genreSub);
    genreSub=sub.id;
    return {category,sub};
  }
  function genreKey(category,sub){return category.id+'|'+sub.id;}
  function genreStatusLabel(category,sub){return I18n.t(sub.id==='all'?category.labelKey:sub.labelKey);}
  function matchesGenreSub(sub,genre){
    if(!sub.match||!sub.match.test(genre))return false;
    return !sub.exclude||!sub.exclude.test(genre);
  }
  function matchesGenreSelection(item,category,sub){
    const genre=genreNormalize(item?.genre);
    if(!genre)return false;
    if(sub.id!=='all')return matchesGenreSub(sub,genre);
    if(category.exclude&&category.exclude.test(genre))return false;
    if(category.generic&&category.generic.test(genre))return true;
    return category.subgenres.some(candidate=>candidate.id!=='all'&&matchesGenreSub(candidate,genre));
  }
  // Read-only view for other modules (Multiplayer) so the genre regexes live in
  // one place. Lazy and frozen: the taxonomy is never rebuilt.
  let genreCatalogView=null;
  function genreCatalog(){
    if(!genreCatalogView)genreCatalogView=Object.freeze({
      normalize:genreNormalize,
      categories:GENRE_CATEGORIES,
      match:(item,categoryId,subId)=>{
        const category=genreCategoryById(categoryId);
        return matchesGenreSelection(item,category,genreSubById(category,subId));
      }
    });
    return genreCatalogView;
  }
  function localGenreCharts(){
    if(localGenreChartsCache)return localGenreChartsCache;
    let source=[];
    if(typeof ChorusDataCatalog!=='undefined'&&ChorusDataCatalog){
      if(typeof ChorusDataCatalog.all==='function')source=ChorusDataCatalog.all();
      else if(Array.isArray(ChorusDataCatalog.entries))source=ChorusDataCatalog.entries;
    }
    const charts=[];
    for(const item of source){
      if(!item||typeof item!=='object')continue;
      if(typeof Featured!=='undefined'&&Featured.compatible&&!Featured.compatible(item))continue;
      charts.push(item);
    }
    // Los catálogos nuevos de juegos también alimentan los filtros de género,
    // aunque no formen parte de ChorusDataCatalog.
    const gameCatalogs=[
      typeof GHOnTourDecadesCatalog!=='undefined'?GHOnTourDecadesCatalog:null,
      typeof GHOnTourModernHitsCatalog!=='undefined'?GHOnTourModernHitsCatalog:null,
      typeof RockBandCatalog!=='undefined'?RockBandCatalog:null,
      typeof RockBand2Catalog!=='undefined'?RockBand2Catalog:null,
      typeof RockBand3Catalog!=='undefined'?RockBand3Catalog:null,
      typeof RockBand4Catalog!=='undefined'?RockBand4Catalog:null
    ];
    for(const catalog of gameCatalogs){
      if(!catalog||!Array.isArray(catalog.entries))continue;
      for(const entry of catalog.entries){
        const item=entry&&entry.item;
        if(!item||typeof item!=='object')continue;
        if(typeof Featured!=='undefined'&&Featured.compatible&&!Featured.compatible(item))continue;
        charts.push(item);
      }
    }
    localGenreChartsCache=charts;
    return charts;
  }
  function addGenreItem(pool,item){
    if(!item||typeof item!=='object')return false;
    const md5=String(item.md5||'').toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(md5)||pool.has(md5))return false;
    if(typeof Featured!=='undefined'&&Featured.compatible&&!Featured.compatible(item))return false;
    pool.set(md5,item);return true;
  }
  function shuffleGenre(list){
    const shuffled=list.slice();
    for(let i=shuffled.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      const swap=shuffled[i];shuffled[i]=shuffled[j];shuffled[j]=swap;
    }
    return shuffled;
  }
  function genreBatch(){return genreData?genreData.deck.slice(genreData.cursor,genreData.cursor+GENRE_BATCH):[];}
  function genreBatchMd5(){return genreBatch().map(item=>String(item.md5||'').toLowerCase());}
  function avoidSameGenreBatch(previous){
    if(!previous.length||!genreData||genreData.deck.length<=GENRE_BATCH)return;
    if(genreBatchMd5().join('|')!==previous.join('|'))return;
    const max=genreData.deck.length-GENRE_BATCH;
    genreData.cursor=max>0?1+Math.floor(Math.random()*max):0;
  }
  function newGenreData(category,sub){
    const data={key:genreKey(category,sub),pool:new Map(),deck:[],cursor:0,queries:new Map(),exhaustedByQuery:{},exhausted:false,loading:false,error:''};
    for(const query of sub.queries||[])data.queries.set(query,0);
    for(const item of localGenreCharts())if(matchesGenreSelection(item,category,sub))addGenreItem(data.pool,item);
    data.deck=shuffleGenre([...data.pool.values()]);
    return data;
  }
  async function searchGenrePage(query,page){
    const key='genre|'+query.toLowerCase()+'|'+page;
    if(chorus.searchCache.has(key))return chorus.searchCache.get(key);
    const response=await fetch('https://api.enchor.us/search/advanced',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
      body:JSON.stringify({search:'',page,instrument:'guitar',difficulty:'expert',drumType:null,drumsReviewed:false,source:'website',
        genre:{value:query,exact:false,exclude:false}})
    });
    if(!response.ok){const e=new Error('HTTP '+response.status);e.httpStatus=response.status;if(response.status===429)throttle();throw e;}
    let payload;try{payload=await response.json();}catch(_){throw Error('INVALID_JSON');}
    if(!payload||!Array.isArray(payload.data)||!Number.isFinite(payload.found)||payload.found<0)throw Error('INVALID_JSON');
    chorus.searchCache.set(key,payload);return payload;
  }
  function renderGenreChips(){
    const {category}=currentGenre();
    const panel=$s('setlistGenrePanel'),categoryBox=$s('setlistGenreChips'),subgenreBox=$s('setlistSubgenreChips');
    panel.dataset.genreTone=category.id;
    categoryBox.replaceChildren();
    for(const candidate of GENRE_CATEGORIES){
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip setlist-genre-cat';
      chip.dataset.setlistGenreCat=candidate.id;chip.dataset.genreTone=candidate.id;
      const name=document.createElement('span');name.className='setlist-genre-cat-name';
      name.textContent=I18n.t(candidate.labelKey);
      chip.append(name);
      chip.setAttribute('aria-pressed',String(candidate.id===category.id));
      chip.addEventListener('click',()=>selectGenreCategory(candidate.id));
      categoryBox.append(chip);
    }
    subgenreBox.replaceChildren();
    for(const candidate of category.subgenres){
      const chip=document.createElement('button');chip.type='button';
      chip.className='setlist-chip setlist-genre-sub'+(candidate.id==='all'?' setlist-genre-sub-all':'');
      chip.dataset.setlistGenreSub=candidate.id;chip.textContent=I18n.t(candidate.labelKey);
      chip.setAttribute('aria-pressed',String(candidate.id===genreSub));
      chip.addEventListener('click',()=>selectGenreSub(candidate.id));
      subgenreBox.append(chip);
    }
  }
  function selectGenreCategory(id){
    if(busy||cooldown()||!GENRE_CATEGORIES.some(category=>category.id===id))return;
    genreCategory=id;genreSub='all';
    void loadGenre('reset');
  }
  function selectGenreSub(id){
    if(busy||cooldown())return;
    const {category}=currentGenre();
    if(!category.subgenres.some(sub=>sub.id===id))return;
    genreSub=id;
    void loadGenre('reset');
  }
  async function loadGenre(mode='reset'){
    if(!genreCategory||busy||cooldown())return;
    const {category,sub}=currentGenre();
    const reset=mode==='reset',reroll=mode==='reroll';
    if(reset||!genreData||genreData.key!==genreKey(category,sub))genreData=newGenreData(category,sub);
    const previous=reroll?(genreData.rerollPrevious||genreBatchMd5()):genreBatchMd5();
    genreData.loading=true;genreData.error='';
    const request=++activeRequest;
    busy=true;buttons();
    setStatus(slMsg('setlist.status.searchingGenre',{genre:()=>genreStatusLabel(category,sub)}));
    if(tab==='genres')render();
    let added=0;
    try{
      const queries=[...genreData.queries.keys()].filter(query=>!genreData.exhaustedByQuery[query]);
      if(queries.length){
        const outcomes=await Promise.allSettled(queries.map(async query=>{
          const next=(genreData.queries.get(query)||0)+1;
          const payload=await searchGenrePage(query,next);
          return {query,next,payload};
        }));
        if(request!==activeRequest)return;
        let successful=0,firstError=null;
        for(const outcome of outcomes){
          if(outcome.status==='rejected'){if(!firstError)firstError=outcome.reason;continue;}
          successful++;
          const {query,next,payload}=outcome.value;
          const pageSize=payload.data.length||10;
          genreData.queries.set(query,next);
          genreData.exhaustedByQuery[query]=payload.data.length===0||payload.found<=next*pageSize;
          for(const item of payload.data){
            if(matchesGenreSelection(item,category,sub)&&addGenreItem(genreData.pool,item))added++;
          }
        }
        if(!successful&&firstError)throw firstError;
        genreData.exhausted=queries.every(query=>!!genreData.exhaustedByQuery[query]);
        if(added){
          if(reset||reroll){
            genreData.deck=shuffleGenre([...genreData.pool.values()]);
            genreData.cursor=0;
            if(reroll)avoidSameGenreBatch(previous);
          }else{
            const known=new Set(genreData.deck.map(item=>String(item.md5||'').toLowerCase()));
            const fresh=shuffleGenre([...genreData.pool.values()].filter(item=>!known.has(String(item.md5||'').toLowerCase())));
            if(fresh.length)genreData.deck=genreData.deck.concat(fresh);
          }
        }
      }else genreData.exhausted=true;
      if(reroll&&!added){
        genreData.deck=shuffleGenre(genreData.deck);
        genreData.cursor=0;
        avoidSameGenreBatch(previous);
      }
    }catch(e){
      if(request===activeRequest)genreData.error=errorText(e);
    }finally{
      if(request===activeRequest){
        genreData.loading=false;
        genreData.rerollPrevious=null;
        busy=false;buttons();
        if(tab==='genres'&&genreCategory===category.id&&genreSub===sub.id){
          render();
          if(genreData.error)setStatus(genreData.error,true);
        }
      }
    }
  }
  function rerollGenre(){
    if(!genreCategory||busy||cooldown())return;
    const {category,sub}=currentGenre();
    if(!genreData||genreData.key!==genreKey(category,sub)){void loadGenre('reset');return;}
    genreData.rerollPrevious=genreBatchMd5();
    if(!genreData.exhausted){void loadGenre('reroll');return;}
    const previous=genreData.rerollPrevious;
    genreData.deck=shuffleGenre(genreData.deck);
    genreData.cursor=0;
    avoidSameGenreBatch(previous);
    genreData.rerollPrevious=null;
    render();
  }
  function enterGenres(){
    const {category,sub}=currentGenre();
    if(!genreData||genreData.key!==genreKey(category,sub)){void loadGenre('reset');return;}
    rerollGenre();
  }
  // Repertorio GH III ya resuelto en los JSON locales: no hay petición de búsqueda
  // al abrir Juegos ni al pulsar «+». Los JPG de portada se cargan en diferido.
  let gh3Entries=[];
  const gh3Parts=[['todos','setlist.part.all'],['carrera','setlist.part.career'],['coop','setlist.part.coop'],['bonus','setlist.part.bonus'],['dlc','setlist.part.dlc']];
  function gh3Part(entry){
    return entry.group.startsWith('nivel-')?'carrera':entry.group.startsWith('dlc-')?'dlc':entry.group;
  }
  // Todos los juegos comparten la misma pila de controles: etiquetas de
  // categoría, selector de nivel/escenario o pack y, al final, el buscador.
  // Catalog group IDs are stable. Localize only the labels rendered from them.
  function gameGroupLabel(gameKey,group,label){
    const key=`setlist.group.${gameKey}.${group}`;
    const title=I18n.t(key);
    if(group==='bonus')return I18n.t('setlist.group.bonus');
    if(group==='coop')return I18n.t('setlist.group.coop');
    if(group==='secretas')return I18n.t('setlist.group.hidden');
    const numbered=/^(?:Nivel )?(\d{2}) · (.+)$/.exec(label);
    if(numbered&&!group.startsWith('pack-')){
      const [,n,original]=numbered;
      const name=title!==key?title:group.startsWith('gig-')?original.split(' ? ')[0]:original;
      const format=group.startsWith('quest-')?'chapter':group.startsWith('gig-')?'gig':'tier';
      return I18n.t(`setlist.group.${format}`,{n,name});
    }
    return label.replace(/^Sencillos(?= \(|$)/,I18n.t('setlist.group.singles'))
      .replace(/ \(sencillo\)$/,` (${I18n.t('setlist.group.single')})`)
      .replace(/^Sencillo · /,`${I18n.t('setlist.group.single')} · `)
      .replace(/^Álbum · /,`${I18n.t('setlist.group.album')} · `);
  }
  function matchesGroupText(entry,phrase,label){
    const description=entry.title+' '+entry.artist+' ';
    return !phrase||normalized(description+label).includes(phrase)||
      normalized(description+entry.groupLabel).includes(phrase);
  }
  function fillVenueSelect(selectId,allLabel,entries,current,labelOf){
    const select=$s(selectId);select.replaceChildren();
    const all=document.createElement('option');all.value='todos';
    all.textContent=allLabel+' · '+entries.length;select.append(all);
    const groups=new Map();
    for(const entry of entries){
      const group=groups.get(entry.group);
      if(group)group.count++;
      else groups.set(entry.group,{label:labelOf?labelOf(entry):entry.groupLabel,count:1});
    }
    for(const [id,group] of groups){
      const option=document.createElement('option');option.value=id;
      option.textContent=group.label+' · '+group.count;select.append(option);
    }
    if(current!=='todos'&&!groups.has(current))current='todos';
    select.value=current;
    return current;
  }
  function renderGh3Chips(){
    const target=$s('setlistGh3Chips');target.replaceChildren();
    for(const [value,label] of gh3Parts){
      const count=gh3Entries.filter(e=>value==='todos'||gh3Part(e)===value).length;
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(value===gh3Group));
      chip.textContent=I18n.t(label)+' · '+count;
      chip.addEventListener('click',()=>{if(value===gh3Group)return;gh3Group=value;gh3Venue='todos';visible=8;render();});
      target.append(chip);
    }
    const scoped=gh3Entries.filter(e=>gh3Group==='todos'||gh3Part(e)===gh3Group);
    gh3Venue=fillVenueSelect('setlistGh3Venue',I18n.t('setlist.all.levelsPacks'),scoped,gh3Venue,entry=>gameGroupLabel('gh3',entry.group,entry.groupLabel));
  }
  // Indica si el juego original usó una versión creada para él; esto NO
  // confirma por sí solo que el audio del chart de Chorus sea esa grabación.
  function markGameCover(row,entry){
    if(!entry.coverJuego)return;
    const facts=row.querySelector('.song-facts')||row.querySelector('.song-sub');
    if(!facts)return;
    const label=document.createElement('span');
    label.className='setlist-game-cover-tag';
    label.textContent=I18n.t('setlist.meta.gameCover');
    label.title=I18n.t('setlist.meta.gameCoverTip');
    facts.append(label);
  }
  function gh3Card(entry){
    const item=entry.item;
    if(!item||!/^[0-9a-f]{32}$/i.test(item.md5||''))return historicalRow({title:entry.title,artist:entry.artist,game:'GH III',groupLabel:gameGroupLabel('gh3',entry.group,entry.groupLabel)},entry.order);
    const row=makeItem(item,{game:'GH III · '+gameGroupLabel('gh3',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card');
    const title=row.querySelector('.search-item-info strong');
    if(title)title.textContent=entry.title;
    const summary=row.querySelector('.song-sub');
    if(summary)summary.textContent=entry.artist+' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter||I18n.t('setlist.meta.notSpecified'))});
    // Un MD5 en el catálogo permite intentar descargar, no garantiza que
    // siga disponible ni que el archivo sea compatible con la versión actual.
    markGameCover(row,entry);
    return row;
  }
  function renderGh3(){
    renderGh3Chips();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=gh3Entries.filter(e=>(gh3Group==='todos'||gh3Part(e)===gh3Group)
      &&(gh3Venue==='todos'||e.group===gh3Venue)
      &&matchesGroupText(e,phrase,gameGroupLabel('gh3',e.group,e.groupLabel))
      &&(!only||(/^[0-9a-f]{32}$/i.test(e.item?.md5||''))));
    let lastGroup='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==lastGroup){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=gameGroupLabel('gh3',entry.group,entry.groupLabel);
        const number=document.createElement('span');number.textContent=filtered.filter(e=>e.group===entry.group).length+I18n.t('setlist.count.songs');
        header.append(name,number);cards.append(header);
        lastGroup=entry.group;
      }
      cards.append(gh3Card(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;
      more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:Math.max(0,filtered.length-visible)});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Guitar Hero I: 30 Carrera, 17 Bonus y 2 ocultas, orden oficial PS2.
  // El enlace proporcionado para Cavemen Rejoice se usa como MD5 explícito,
  // sin inventar portada o confirmar la disponibilidad de su descarga.
  let gh1Entries=[];
  const gh1Parts=[['todos','setlist.part.all'],['carrera','setlist.part.career'],['bonus','setlist.part.bonus'],['secretas','setlist.part.hidden']];
  function gh1Part(entry){return entry.group.startsWith('nivel-')?'carrera':entry.group;}
  function renderGh1Chips(){
    const target=$s('setlistGh1Chips');target.replaceChildren();
    for(const [value,label] of gh1Parts){
      const count=gh1Entries.filter(e=>value==='todos'||gh1Part(e)===value).length;
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(value===gh1Group));chip.textContent=I18n.t(label)+' · '+count;
      chip.addEventListener('click',()=>{if(value===gh1Group)return;gh1Group=value;gh1Venue='todos';visible=8;render();});
      target.append(chip);
    }
    const scoped=gh1Entries.filter(e=>gh1Group==='todos'||gh1Part(e)===gh1Group);
    gh1Venue=fillVenueSelect('setlistGh1Venue',I18n.t('setlist.all.levelsPacks'),scoped,gh1Venue,entry=>gameGroupLabel('gh1',entry.group,entry.groupLabel));
  }
  function gh1Card(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))return historicalRow({title:entry.title,artist:entry.artist,game:'GH I',groupLabel:gameGroupLabel('gh1',entry.group,entry.groupLabel)},entry.order);
    const row=makeItem(item,{game:'GH I · '+gameGroupLabel('gh1',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-gh1-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const summary=row.querySelector('.song-sub');if(summary)summary.textContent=[entry.artist,item.charter?I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):displaySongText(item.album)].filter(Boolean).join(' · ');
    markGameCover(row,entry);
    return row;
  }
  function renderGh1(){
    renderGh1Chips();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=gh1Entries.filter(e=>(gh1Group==='todos'||gh1Part(e)===gh1Group)
      &&(gh1Venue==='todos'||e.group===gh1Venue)
      &&matchesGroupText(e,phrase,gameGroupLabel('gh1',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    const counts=new Map();for(const entry of filtered)counts.set(entry.group,(counts.get(entry.group)||0)+1);
    let lastGroup='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==lastGroup){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=gameGroupLabel('gh1',entry.group,entry.groupLabel);
        const number=document.createElement('span');number.textContent=counts.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(name,number);cards.append(header);lastGroup=entry.group;
      }
      cards.append(gh1Card(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:Math.max(0,filtered.length-visible)});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Guitar Hero II: edición Xbox 360 ordenada por los ocho tiers oficiales.
  // 48 temas de Carrera + 26 bonus + 24 DLC; datos locales de GH2Catalog.
  // Reutilizar makeItem/SongCovers/ReadyPlacement para la misma experiencia de juego.
  let gh2Entries=[];
  const gh2Parts=[['todos','setlist.part.all'],['carrera','setlist.part.careerXbox'],['bonus','setlist.part.bonus'],['dlc','setlist.part.dlc']];
  function gh2Part(entry){
    return entry.group.startsWith('nivel-')?'carrera':entry.group.startsWith('dlc-')?'dlc':entry.group;
  }
  function renderGh2Chips(){
    const target=$s('setlistGh2Chips');target.replaceChildren();
    for(const [value,label] of gh2Parts){
      const count=gh2Entries.filter(e=>value==='todos'||gh2Part(e)===value).length;
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(value===gh2Group));
      chip.textContent=I18n.t(label)+' · '+count;
      chip.addEventListener('click',()=>{if(value===gh2Group)return;gh2Group=value;gh2Venue='todos';visible=8;render();});
      target.append(chip);
    }
    const scoped=gh2Entries.filter(e=>gh2Group==='todos'||gh2Part(e)===gh2Group);
    gh2Venue=fillVenueSelect('setlistGh2Venue',I18n.t('setlist.all.levelsPacks'),scoped,gh2Venue,entry=>gameGroupLabel('gh2',entry.group,entry.groupLabel));
  }
  function gh2Card(entry){
    const item=entry.item;
    if(!item||!/^[0-9a-f]{32}$/i.test(item.md5||'')){
      // Sin correspondencia en el archivo adjunto: ofrecer búsqueda manual
      // bajo demanda, sin llamarla "no existente" ni inventar una portada.
      return historicalRow({title:entry.title,artist:entry.artist,game:'GH II',groupLabel:gameGroupLabel('gh2',entry.group,entry.groupLabel)},entry.order);
    }
    const row=makeItem(item,{game:'GH II · '+gameGroupLabel('gh2',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-gh2-card');
    const title=row.querySelector('.search-item-info strong');
    if(title)title.textContent=entry.title;
    const summary=row.querySelector('.song-sub');
    if(summary)summary.textContent=entry.artist+' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter||I18n.t('setlist.meta.notSpecified'))});
    markGameCover(row,entry);
    return row;
  }
  function renderGh2(){
    renderGh2Chips();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=gh2Entries.filter(e=>(gh2Group==='todos'||gh2Part(e)===gh2Group)
      &&(gh2Venue==='todos'||e.group===gh2Venue)
      &&matchesGroupText(e,phrase,gameGroupLabel('gh2',e.group,e.groupLabel))
      &&(!only||/^[0-9a-f]{32}$/i.test(e.item?.md5||'')));
    const byGroup=new Map();
    for(const entry of filtered)byGroup.set(entry.group,(byGroup.get(entry.group)||0)+1);
    let lastGroup='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==lastGroup){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=gameGroupLabel('gh2',entry.group,entry.groupLabel);
        const number=document.createElement('span');number.textContent=byGroup.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(name,number);cards.append(header);lastGroup=entry.group;
      }
      cards.append(gh2Card(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;
      more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:Math.max(0,filtered.length-visible)});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }
  // GH Encore: Rocks the 80s (PS2). Los 30 temas de la edición original,
  // agrupados por los seis niveles del juego. Sin Bonus ni DLC oficiales.
  // Items/portadas disponibles localmente desde el JSON aportado.
  let gh80Entries=[];
  const gh80Parts=[['todos','setlist.part.all'],['carrera','setlist.part.career']];
  function renderGh80Chips(){
    const target=$s('setlistGh80Chips');target.replaceChildren();
    for(const [value,label] of gh80Parts){
      const count=gh80Entries.filter(e=>value==='todos'||value==='carrera'||e.group===value).length;
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(gh80Group===value));chip.textContent=I18n.t(label)+' · '+count;
      chip.addEventListener('click',()=>{if(gh80Group===value)return;gh80Group=value;gh80Venue='todos';visible=8;render();});
      target.append(chip);
    }
    const scoped=gh80Entries.filter(e=>gh80Group==='todos'||gh80Group==='carrera');
    gh80Venue=fillVenueSelect('setlistGh80Venue',I18n.t('setlist.all.levels'),scoped,gh80Venue,entry=>gameGroupLabel('gh80s',entry.group,entry.groupLabel));
  }
  function gh80Card(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))return historicalRow({title:entry.title,artist:entry.artist,game:'GH 80s',groupLabel:gameGroupLabel('gh80s',entry.group,entry.groupLabel)},entry.order);
    const row=makeItem(item,{game:'GH 80s · '+gameGroupLabel('gh80s',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-gh80-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const summary=row.querySelector('.song-sub');
    if(summary)summary.textContent=entry.artist+' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter||I18n.t('setlist.meta.notSpecified'))});
    markGameCover(row,entry);
    return row;
  }
  function renderGh80(){
    renderGh80Chips();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=gh80Entries.filter(e=>(gh80Group==='todos'||gh80Group==='carrera')
      &&(gh80Venue==='todos'||e.group===gh80Venue)
      &&matchesGroupText(e,phrase,gameGroupLabel('gh80s',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    let lastGroup='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==lastGroup){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const title=document.createElement('strong');title.textContent=gameGroupLabel('gh80s',entry.group,entry.groupLabel);
        const count=document.createElement('span');count.textContent=filtered.filter(e=>e.group===entry.group).length+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);lastGroup=entry.group;
      }
      cards.append(gh80Card(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }


  // Guitar Hero World Tour: disco agrupado por escenarios de Gira de guitarra
  // y DLC por packs. Filtrar o expandir nunca consulta Chorus.
  let wtEntries=[];
  function renderWtChips(){
    const target=$s('setlistWtChips');target.replaceChildren();
    for(const [value,key,n] of [['todos','setlist.part.all',242],['carrera','setlist.part.career',86],['dlc','setlist.part.dlc',156]]){
      const chip=document.createElement('button');chip.className='setlist-chip';chip.type='button';
      chip.textContent=I18n.t(key)+' · '+n;chip.setAttribute('aria-pressed',String(wtPart===value));
      chip.addEventListener('click',()=>{if(wtPart===value)return;wtPart=value;wtGroup='todos';visible=8;render();});
      target.append(chip);
    }
    const select=$s('setlistWtVenue');select.replaceChildren();
    const venues=Array.from({length:18},(_,i)=>({id:'gig-'+String(i+1).padStart(2,'0'),label:String(i+1).padStart(2,'0')+' · '+GHWorldTourCatalog.venues[i]}));
    const choices=wtPart==='carrera'?venues:wtPart==='dlc'?GHWorldTourCatalog.packs:[...venues,...GHWorldTourCatalog.packs];
    const all=document.createElement('option');all.value='todos';
    all.textContent=(wtPart==='todos'?I18n.t('setlist.all.stagesPacks',{n:242}):wtPart==='carrera'?I18n.t('setlist.all.stages',{n:86}):I18n.t('setlist.all.packs',{n:156}));select.append(all);
    for(const choice of choices){
      const opt=document.createElement('option');opt.value=choice.id;
      const count=wtEntries.filter(e=>e.group===choice.id).length;
      opt.textContent=gameGroupLabel('ghwt',choice.id,choice.label)+' · '+count;select.append(opt);
    }
    select.value=wtGroup;
  }
  function wtCard(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))return historicalRow({title:entry.title,artist:entry.artist,game:'World Tour',groupLabel:gameGroupLabel('ghwt',entry.group,entry.groupLabel)},entry.order);
    const row=makeItem(item,{game:'World Tour · '+gameGroupLabel('ghwt',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-wt-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const summary=row.querySelector('.song-sub');
    if(summary)summary.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    markGameCover(row,entry);
    return row;
  }
  function renderWt(){
    renderWtChips();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=wtEntries.filter(e=>(wtPart==='todos'||e.kind===wtPart)&&(wtGroup==='todos'||e.group===wtGroup)
      &&matchesGroupText(e,phrase,gameGroupLabel('ghwt',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    const totals=new Map();for(const e of filtered)totals.set(e.group,(totals.get(e.group)||0)+1);
    let last='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==last){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=gameGroupLabel('ghwt',entry.group,entry.groupLabel);
        const count=document.createElement('span');count.textContent=totals.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(name,count);cards.append(header);last=entry.group;
      }
      cards.append(wtCard(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    const missing=filtered.filter(e=>!e.item).length;
    setStatus('');
  }


  // Guitar Hero 5 (2009) · 85 canciones del disco + 164 canciones de DLC.
  // Agrupación histórica por escenario o pack; sin búsquedas de Chorus al navegar.
  let gh5Entries=[];
  function renderGh5Selectors(){
    const chips=$s('setlistGh5Parts');chips.replaceChildren();
    for(const [part,key,n] of [['todos','setlist.part.all',249],['disc','setlist.part.originalDisc',85],['dlc','setlist.part.gh5Dlc',164]]){
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.textContent=I18n.t(key)+' · '+n;chip.setAttribute('aria-pressed',String(gh5Part===part));
      chip.addEventListener('click',()=>{
        if(gh5Part===part)return;
        gh5Part=part;gh5Group='todos';visible=8;render();
      });chips.append(chip);
    }
    const group=$s('setlistGh5Group');group.replaceChildren();
    const venues=GH5Catalog.venues.map((label,i)=>({id:'venue-'+String(i+1).padStart(2,'0'),label:String(i+1).padStart(2,'0')+' · '+label}));
    const choices=gh5Part==='disc'?venues:gh5Part==='dlc'?GH5Catalog.packs:[...venues,...GH5Catalog.packs];
    const all=document.createElement('option');all.value='todos';
    all.textContent=gh5Part==='todos'?I18n.t('setlist.all.stagesPacks',{n:249}):gh5Part==='disc'?I18n.t('setlist.all.stages',{n:85}):I18n.t('setlist.all.packs',{n:164});
    group.append(all);
    for(const choice of choices){
      const option=document.createElement('option');option.value=choice.id;
      const count=gh5Entries.filter(e=>e.group===choice.id).length;
      option.textContent=gameGroupLabel('gh5',choice.id,choice.label)+' · '+count;
      group.append(option);
    }
    group.value=gh5Group;
  }
  function gh5Card(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))
      return historicalRow({title:entry.title,artist:entry.artist,game:'GH V',groupLabel:gameGroupLabel('gh5',entry.group,entry.groupLabel)},entry.index);
    const row=makeItem(item,{game:'GH5 · '+gameGroupLabel('gh5',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-gh5-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const subtitle=row.querySelector('.song-sub');
    if(subtitle)subtitle.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    return row;
  }
  function renderGh5(){
    renderGh5Selectors();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=gh5Entries.filter(e=>(gh5Part==='todos'||e.kind===gh5Part)&&(gh5Group==='todos'||e.group===gh5Group)
      &&matchesGroupText(e,phrase,gameGroupLabel('gh5',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    // El catálogo GH5 viene ordenado por título, no por escenario o DLC.
    // Los encabezados ocupan las dos columnas: si mezclamos grupos, aparecen
    // tarjetas aisladas con media fila vacía (sobre todo en «Todas» y «DLC»).
    // Agrupar SIEMPRE primero por disco/DLC, luego por el orden original de
    // escenario o pack y, dentro de cada bloque, por índice del catálogo.
    filtered.sort((a,b)=>(a.kind==='disc'?0:1)-(b.kind==='disc'?0:1)
      ||Number(a.group.split('-').pop())-Number(b.group.split('-').pop())
      ||a.index-b.index);
    const counts=new Map();for(const e of filtered)counts.set(e.group,(counts.get(e.group)||0)+1);
    let current='';
    for(const entry of filtered.slice(0,visible)){
      if(current!==entry.group){
        current=entry.group;
        const header=document.createElement('div');header.className='setlist-gh3-group setlist-gh5-group';
        const title=document.createElement('strong');title.textContent=gameGroupLabel('gh5',entry.group,entry.groupLabel);
        const count=document.createElement('span');count.textContent=counts.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);
      }
      cards.append(gh5Card(entry));
    }
    if(!filtered.length){
      const empty=document.createElement('p');empty.className='setlist-no-results';
      empty.textContent=I18n.t('setlist.noResults.filters');cards.append(empty);
    }
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Band Hero: los 65 temas se muestran por el mismo camino de tarjetas.
  // Los MD5 del JSON y los dos enlaces aportados tienen idénticas acciones.
  // Un campo sin metadatos se representa como desconocido, nunca inventado.
  let bandHeroEntries=[];
  // Band Hero consta únicamente de las 65 canciones de Carrera.
  // Los 11 escenarios son agrupaciones DENTRO de Carrera, no 11 modos nuevos.
  function renderBandHeroChips(){
    const target=$s('setlistBandHeroParts');target.replaceChildren();
    for(const [value,label] of [['todos','setlist.part.all'],['carrera','setlist.part.career']]){
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(bandHeroPart===value));
      chip.textContent=I18n.t(label)+' · '+bandHeroEntries.length;
      chip.addEventListener('click',()=>{
        if(bandHeroPart===value)return;
        bandHeroPart=value;bandHeroVenue='todos';visible=8;render();
      });
      target.append(chip);
    }
  }
  function renderBandHeroSelector(){
    const select=$s('setlistBandHeroVenue');select.replaceChildren();
    const all=document.createElement('option');all.value='todos';
    all.textContent=I18n.t('setlist.all.stages',{n:bandHeroEntries.length})+I18n.t('setlist.count.songs');select.append(all);
    for(const venue of BandHeroCatalog.venues){
      const option=document.createElement('option');option.value=venue.id;
      option.textContent=gameGroupLabel('band-hero',venue.id,venue.label)+' · '+venue.count;select.append(option);
    }
    select.value=bandHeroVenue;
  }
  function bandHeroCard(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))
      return historicalRow({title:entry.title,artist:entry.artist,game:'Band Hero',groupLabel:gameGroupLabel('band-hero',entry.group,entry.groupLabel)},entry.index);
    const row=makeItem(item,{game:'Band Hero · '+gameGroupLabel('band-hero',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-gh5-card','setlist-band-hero-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const subtitle=row.querySelector('.song-sub');
    if(subtitle)subtitle.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    return row;
  }
  function renderBandHero(){
    renderBandHeroChips();
    renderBandHeroSelector();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=bandHeroEntries.filter(e=>(bandHeroVenue==='todos'||e.group===bandHeroVenue)
      &&matchesGroupText(e,phrase,gameGroupLabel('band-hero',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    const counts=new Map();for(const e of filtered)counts.set(e.group,(counts.get(e.group)||0)+1);
    let previous='';
    for(const entry of filtered.slice(0,visible)){
      if(previous!==entry.group){
        previous=entry.group;
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const title=document.createElement('strong');title.textContent=gameGroupLabel('band-hero',entry.group,entry.groupLabel);
        const count=document.createElement('span');count.textContent=counts.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);
      }
      cards.append(bandHeroCard(entry));
    }
    if(!filtered.length){
      const empty=document.createElement('p');empty.className='setlist-no-results';
      empty.textContent=I18n.t('setlist.noResults.filters');cards.append(empty);
    }
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Guitar Hero Live y GHTV. Único catálogo estático para las 548 canciones.
  // Las canciones sin candidato se mantienen visibles; no se inventan MD5.
  let ghLiveEntries=[];
  const ghLiveParts=[
    ['todos','setlist.part.all',548],
    ['disco','setlist.part.ghLiveDisc',42],
    ['ghtv-inicial','setlist.part.ghtvInitial',200],
    ['ghtv-agregados','setlist.part.ghtvAdded',319]
  ];
  function ghLiveMatchesPart(entry){return ghLivePart==='todos'||entry.secciones.includes(ghLivePart);}
  // Los valores del selector son ids técnicos estables: las etiquetas visibles
  // se traducen, pero el filtro activo no cambia al cambiar de idioma.
  function ghLiveGroupKey(entry){
    // Las canciones del disco también incluidas en GHTV no tienen registrado
    // su programa GHTV en el JSON deduplicado: evitar asignarles uno falso.
    if(entry.seccion==='disco'){
      if(ghLivePart==='ghtv-inicial'||ghLivePart==='ghtv-agregados')return 'ghtv:also-on-disc';
      return 'disco:'+entry.grupo;
    }
    if(entry.seccion==='ghtv-inicial')return 'ghtv-inicial';
    return 'ghtv-agregados:'+(entry.grupo&&entry.grupo!=='N/A'?entry.grupo:'other');
  }
  function ghLiveGroupLabel(entry){
    const key=ghLiveGroupKey(entry);
    if(key==='ghtv:also-on-disc')return I18n.t('setlist.ghlive.alsoOnDisc');
    if(key.startsWith('disco:'))return I18n.t('setlist.ghlive.disc')+' · '+entry.grupo;
    if(key==='ghtv-inicial')return I18n.t('setlist.ghlive.initialSongs');
    return I18n.t('setlist.ghlive.addedSongs')+(entry.grupo&&entry.grupo!=='N/A'?' · '+entry.grupo:'');
  }
  function ghLiveSelector(){
    const parts=$s('setlistGhLiveParts');parts.replaceChildren();
    for(const [id,key,n] of ghLiveParts){
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.textContent=I18n.t(key)+' · '+n;chip.setAttribute('aria-pressed',String(ghLivePart===id));
      chip.addEventListener('click',()=>{ghLivePart=id;ghLiveGroup='todos';visible=8;render();});
      parts.append(chip);
    }
    const select=$s('setlistGhLiveGroup');
    select.replaceChildren();
    const count=new Map();
    for(const e of ghLiveEntries.filter(ghLiveMatchesPart)){
      const id=ghLiveGroupKey(e),row=count.get(id)||{label:ghLiveGroupLabel(e),n:0};
      row.n++;count.set(id,row);
    }
    const all=document.createElement('option');all.value='todos';
    all.textContent=I18n.t('setlist.all.stagesPrograms',{n:ghLiveEntries.filter(ghLiveMatchesPart).length});
    select.append(all);
    const groups=[...count].sort((a,b)=>a[1].label.localeCompare(b[1].label,'es'));
    for(const [id,row] of groups){
      const o=document.createElement('option');o.value=id;o.textContent=row.label+' · '+row.n;select.append(o);
    }
    if(!count.has(ghLiveGroup))ghLiveGroup='todos';
    select.value=ghLiveGroup;
  }
  function ghLiveEntryKey(entry){return gameKey({title:entry.title,artist:entry.artist,game:'GH Live'});}
  function ghLiveItem(entry){return entry.item||legacyResolved.get(ghLiveEntryKey(entry))?.item||null;}
  function ghLiveReadyCard(entry,item){
    const gameName=ghLiveGroupLabel(entry);
    const row=makeItem(item,{game:'GH Live · '+gameName});
    row.classList.add('setlist-gh3-card','setlist-gh5-card','setlist-ghlive-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const subtitle=row.querySelector('.song-sub');
    if(subtitle)subtitle.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    if(liveStudioTitle(entry.title)&&!liveStudioTitle(item.name)){
      const note=document.createElement('span');
      note.className='setlist-ghlive-studio-note';
      note.textContent=I18n.t('setlist.ghlive.studioNote');
      note.title=I18n.t('setlist.ghlive.studioTip');
      row.querySelector('.song-facts')?.append(note);
    }
    return row;
  }
  function ghLiveCard(entry){
    const item=ghLiveItem(entry);
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||'')){
      const row=historicalRow({title:entry.title,artist:entry.artist,game:'GH Live',groupLabel:ghLiveGroupLabel(entry)},entry.index,
        found=>ghLiveReadyCard(entry,found));
      const badge=row.querySelector('.setlist-historical-badge');
      if(badge&&badge.dataset.setlistBadge==='unverified'){
        badge.textContent=I18n.t('setlist.ghlive.noChartInJson');badge.dataset.setlistBadge='noJson';
      }
      return row;
    }
    return ghLiveReadyCard(entry,item);
  }
  function renderGhLive(){
    ghLiveSelector();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=ghLiveEntries.filter(e=>ghLiveMatchesPart(e)&&
      (ghLiveGroup==='todos'||ghLiveGroupKey(e)===ghLiveGroup)&&
      (!phrase||normalized(e.title+' '+e.artist+' '+e.grupo).includes(phrase))&&
      (!only||/^[a-f0-9]{32}$/i.test(ghLiveItem(e)?.md5||'')));
    // El disco se agrupa por escenario también en la vista «Todas».
    // El contenido de GHTV conserva el orden original del JSON.
    if(ghLivePart==='disco'||ghLivePart==='todos')filtered.sort((a,b)=>
      (a.seccion==='disco'?0:1)-(b.seccion==='disco'?0:1)||
      (a.seccion==='disco'&&b.seccion==='disco'?a.grupo.localeCompare(b.grupo,'es'):0)||
      a.index-b.index);
    const counts=new Map();for(const e of filtered){const id=ghLiveGroupKey(e);counts.set(id,(counts.get(id)||0)+1);}
    let previous='';
    for(const entry of filtered.slice(0,visible)){
      const groupId=ghLiveGroupKey(entry),label=ghLiveGroupLabel(entry);
      if(groupId!==previous){
        previous=groupId;
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const title=document.createElement('strong');title.textContent=label;
        const count=document.createElement('span');count.textContent=counts.get(groupId)+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);
      }
      cards.append(ghLiveCard(entry));
    }
    if(!filtered.length){
      const empty=document.createElement('p');empty.className='setlist-no-results';
      empty.textContent=I18n.t('setlist.noResults.filters');cards.append(empty);
    }
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    const ready=filtered.filter(e=>/^[a-f0-9]{32}$/i.test(ghLiveItem(e)?.md5||'')).length;
    setStatus('');
  }

  // Guitar Hero Warriors of Rock: 93 canciones por Quest Mode, 84 DLC por pack,
  // 2 títulos sin chart en el archivo (no inventar MD5). Sin búsquedas al explorar.
  let worEntries=[];
  function renderWorSelectors(){
    const chips=$s('setlistWorParts');chips.replaceChildren();
    for(const [part,key,n] of [['todos','setlist.part.all',177],['disc','setlist.part.quest',93],['dlc','setlist.part.ownDlc',84]]){
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.textContent=I18n.t(key)+' · '+n;chip.setAttribute('aria-pressed',String(worPart===part));
      chip.addEventListener('click',()=>{if(worPart===part)return;worPart=part;worGroup='todos';visible=8;render();});
      chips.append(chip);
    }
    const select=$s('setlistWorGroup');select.replaceChildren();
    const all=document.createElement('option');all.value='todos';
    all.textContent=worPart==='todos'?I18n.t('setlist.all.chaptersPacks',{n:177}):worPart==='disc'?I18n.t('setlist.all.chapters',{n:93}):I18n.t('setlist.all.packs',{n:84});select.append(all);
    const groups=worPart==='disc'?GHWarriorsCatalog.quests:worPart==='dlc'?GHWarriorsCatalog.packs:[...GHWarriorsCatalog.quests,...GHWarriorsCatalog.packs];
    for(const group of groups){
      const opt=document.createElement('option');opt.value=group.id;
      opt.textContent=group.label+' · '+group.count;select.append(opt);
    }
    select.value=worGroup;
  }
  function worCard(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||'')){
      return historicalRow({title:entry.title,artist:entry.artist,game:'Warriors of Rock',groupLabel:gameGroupLabel('ghwor',entry.group,entry.groupLabel)},entry.index);
    }
    const row=makeItem(item,{game:'Warriors of Rock · '+gameGroupLabel('ghwor',entry.group,entry.groupLabel)});
    row.classList.add('setlist-gh3-card','setlist-wor-card');
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const subtitle=row.querySelector('.song-sub');
    if(subtitle)subtitle.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    if(entry.specialRecording){
      const note=document.createElement('span');note.className='setlist-wor-rerecord';
      note.textContent=I18n.t('setlist.wor.rerecorded');
      row.querySelector('.song-facts')?.append(note);
    }
    return row;
  }
  function renderWor(){
    renderWorSelectors();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filtered=worEntries.filter(e=>(worPart==='todos'||e.kind===worPart)&&(worGroup==='todos'||e.group===worGroup)
      &&matchesGroupText(e,phrase,gameGroupLabel('ghwor',e.group,e.groupLabel))
      &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    filtered.sort((a,b)=>(a.kind==='disc'?0:1)-(b.kind==='disc'?0:1)||a.group.localeCompare(b.group)||
      (a.questPosition||a.packPosition)-(b.questPosition||b.packPosition));
    const counts=new Map();for(const entry of filtered)counts.set(entry.group,(counts.get(entry.group)||0)+1);
    let previous='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==previous){
        previous=entry.group;
        const header=document.createElement('div');header.className='setlist-gh3-group setlist-wor-group';
        const title=document.createElement('strong');title.textContent=gameGroupLabel('ghwor',entry.group,entry.groupLabel);
        const count=document.createElement('span');count.textContent=counts.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);
      }
      cards.append(worCard(entry));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filters');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:filtered.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    const missing=filtered.filter(e=>!e.item).length;
    setStatus('');
  }

  // On Tour para Nintendo DS: tres juegos, variantes NA/EU/UK y el orden de
  // escenarios de Wikipedia. Todo se filtra localmente. Sin peticiones Chorus.
  let otEntries=[];
  function otCode(entry){
    if(otRegion!=='todos')return entry.tiers[otRegion]||'';
    return entry.tiers.na||entry.tiers.eu||entry.tiers.uk||'';
  }
  function otGroups(){
    return GHOnTourCatalog.parts.filter(part=>otPart==='todos'||part.id===otPart).flatMap(part=>
      GHOnTourCatalog[part.id+'Tiers'].map((group,i)=>{
        const name=group.label.replace(/^\d{2} · /,'');
        const n=String(i+1).padStart(2,'0');
        const label=group.id==='B'?I18n.t('setlist.group.bonus')
          :part.id==='decades'?I18n.t(`setlist.ghotd.level.${name.toLowerCase()}`)
          :part.id==='modern'?I18n.t(`setlist.ghotmh.level.${group.id}`)
          :I18n.t('setlist.group.tier',{n,name});
        return otPart==='todos'?{id:part.id+':'+group.id,label:part.label+' · '+label}:{id:group.id,label};
      }));
  }
  function otTierId(code){return code.replace(/e$/,'');}
  function otGroupId(entry){
    const level=otTierId(otCode(entry));
    return otPart==='todos'?entry.part+':'+level:level;
  }
  function otLabel(entry){
    const found=otGroups().find(g=>g.id===otGroupId(entry));
    return found?found.label:I18n.t('setlist.meta.noLevel');
  }
  function otScope(){return otEntries.filter(e=>(otPart==='todos'||e.part===otPart)&&otCode(e));}
  function renderOtSelectors(){
    const chips=$s('setlistOtParts');chips.replaceChildren();
    for(const part of [{id:'todos',label:I18n.t('setlist.part.all'),count:otEntries.length},...GHOnTourCatalog.parts]){
      const chip=document.createElement('button');chip.className='setlist-chip';chip.type='button';
      chip.textContent=part.label+' · '+part.count;
      chip.setAttribute('aria-pressed',String(otPart===part.id));
      chip.addEventListener('click',()=>{
        if(otPart===part.id)return;
        otPart=part.id;otRegion='todos';otTier='todos';visible=8;render();
      });chips.append(chip);
    }
    const region=$s('setlistOtRegion');region.replaceChildren();
    for(const option of GHOnTourCatalog.regions){
      if(otPart==='original'&&option.id==='uk')continue;
      const count=otEntries.filter(e=>(otPart==='todos'||e.part===otPart)&&(option.id==='todos'||e.tiers[option.id])).length;
      const el=document.createElement('option');el.value=option.id;
      el.textContent=I18n.t(`setlist.ot.region.${option.id}`)+' · '+count;region.append(el);
    }
    region.value=otRegion;
    const chapters=$s('setlistOtTier');chapters.replaceChildren();
    const base=otScope();
    const all=document.createElement('option');all.value='todos';all.textContent=I18n.t('setlist.all.levelsStages',{n:base.length});chapters.append(all);
    for(const group of otGroups()){
      const count=base.filter(e=>otGroupId(e)===group.id).length;
      if(!count)continue;
      const el=document.createElement('option');el.value=group.id;
      el.textContent=group.label+' · '+count;chapters.append(el);
    }
    if(otTier!=='todos'&&!base.some(e=>otGroupId(e)===otTier))otTier='todos';
    chapters.value=otTier;
  }
  function otCard(entry){
    const item=entry.item;
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||''))return historicalRow({title:entry.title,artist:entry.artist,game:'On Tour',groupLabel:otLabel(entry)},entry.index);
    const code=otCode(entry),row=makeItem(item,{game:'On Tour · '+otLabel(entry)});
    row.classList.add('setlist-gh3-card','setlist-ot-card');
    row.dataset.onTourGame=entry.part;
    const title=row.querySelector('.search-item-info strong');if(title)title.textContent=entry.title;
    const meta=row.querySelector('.song-sub');
    if(meta)meta.textContent=entry.artist+(item.charter?' · '+I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):'');
    const facts=row.querySelector('.song-facts');
    if(facts){
      const avail=Object.keys(entry.tiers).map(r=>r.toUpperCase()).join(' / ');
      facts.append(document.createTextNode((code.endsWith('e')?' · '+I18n.t('setlist.ot.encore'):'')+' · '+I18n.t('setlist.ot.editions')+' '+avail));
    }
    markGameCover(row,entry);
    return row;
  }
  function renderOt(){
    renderOtSelectors();
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const sorted=otScope().filter(e=>(otTier==='todos'||otGroupId(e)===otTier)
       &&(!phrase||normalized(e.title+' '+e.artist+' '+otLabel(e)).includes(phrase))
       &&(!only||/^[a-f0-9]{32}$/i.test(e.item?.md5||'')));
    const order=new Map(otGroups().map((g,i)=>[g.id,i]));
    sorted.sort((a,b)=>{
      const ac=otCode(a),bc=otCode(b);
      return (order.get(otGroupId(a))-order.get(otGroupId(b)))
        ||Number(ac.endsWith('e'))-Number(bc.endsWith('e'))||a.index-b.index;
    });
    const totals=new Map();for(const e of sorted){const id=otGroupId(e);totals.set(id,(totals.get(id)||0)+1);}
    let previous='';
    for(const entry of sorted.slice(0,visible)){
      const id=otGroupId(entry);
      if(previous!==id){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=otLabel(entry);
        const count=document.createElement('span');count.textContent=totals.get(id)+I18n.t('setlist.count.songs');
        header.append(name,count);cards.append(header);previous=id;
      }
      cards.append(otCard(entry));
    }
    if(!sorted.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<sorted.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:sorted.length-visible});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Catálogos nuevos (On Tour: Decades/Modern Hits y Rock Band 1-4): una
  // tarjeta por chart confirmado, agrupadas por edición o setlist.
  // Los juegos de DS siguen la edición norteamericana y comparten este filtro:
  // Decades tiene 25 canciones de Carrera en cinco niveles y 3 Bonus; Modern
  // Hits, 28 canciones de Carrera en diez niveles (venues). Los códigos de
  // nivel coinciden con js/gh-ontour-catalog.js.
  const CATALOG_FILTERS={
    ghotd:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.career'],['bonus','setlist.part.bonus']],
      levels:{
        'nivel-1':'setlist.ghotd.level.modern',
        'nivel-2':'setlist.ghotd.level.2000s',
        'nivel-3':'setlist.ghotd.level.1990s',
        'nivel-4':'setlist.ghotd.level.1980s',
        'nivel-5':'setlist.ghotd.level.1970s',
        bonus:'setlist.ghotd.level.bonus'
      },
      partsId:'setlistGhotdParts',
      selectId:'setlistGhotdTier'
    },
    ghotmh:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.career']],
      levels:{
        'nivel-1':'setlist.ghotmh.level.01',
        'nivel-2':'setlist.ghotmh.level.02',
        'nivel-3':'setlist.ghotmh.level.03',
        'nivel-4':'setlist.ghotmh.level.04',
        'nivel-5':'setlist.ghotmh.level.05',
        'nivel-6':'setlist.ghotmh.level.06',
        'nivel-7':'setlist.ghotmh.level.07',
        'nivel-8':'setlist.ghotmh.level.08',
        'nivel-9':'setlist.ghotmh.level.09',
        'nivel-10':'setlist.ghotmh.level.10'
      },
      partsId:'setlistGhotmhParts',
      selectId:'setlistGhotmhTier'
    },
    rb:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.mainSetlist'],['bonus','setlist.part.bonus'],['extras','setlist.part.extras']],
      levels:{
        'tier-01':'setlist.rb.tier.01',
        'tier-02':'setlist.rb.tier.02',
        'tier-03':'setlist.rb.tier.03',
        'tier-04':'setlist.rb.tier.04',
        'tier-05':'setlist.rb.tier.05',
        'tier-06':'setlist.rb.tier.06',
        'tier-07':'setlist.rb.tier.07',
        'tier-08':'setlist.rb.tier.08',
        'tier-09':'setlist.rb.tier.09',
        bonus:'setlist.rb.pack.bonus',
        wii:'setlist.rb.pack.wii',
        europe:'setlist.rb.pack.europe'
      },
      partsId:'setlistRbParts',
      selectId:'setlistRbTier'
    },
    rb2:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.mainSetlist']],
      levels:{
        'tier-01':'setlist.rb2.tier.01',
        'tier-02':'setlist.rb2.tier.02',
        'tier-03':'setlist.rb2.tier.03',
        'tier-04':'setlist.rb2.tier.04',
        'tier-05':'setlist.rb2.tier.05',
        'tier-06':'setlist.rb2.tier.06',
        'tier-07':'setlist.rb2.tier.07'
      },
      partsId:'setlistRb2Parts',
      selectId:'setlistRb2Tier'
    },
    rb3:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.mainSetlist']],
      levels:{
        'tier-01':'setlist.rb3.tier.01',
        'tier-02':'setlist.rb3.tier.02',
        'tier-03':'setlist.rb3.tier.03',
        'tier-04':'setlist.rb3.tier.04',
        'tier-05':'setlist.rb3.tier.05',
        'tier-06':'setlist.rb3.tier.06',
        'tier-07':'setlist.rb3.tier.07'
      },
      partsId:'setlistRb3Parts',
      selectId:'setlistRb3Tier'
    },
    rb4:{
      parts:[['todos','setlist.part.all'],['carrera','setlist.part.mainSetlist']],
      levels:{
        'tier-01':'setlist.rb4.tier.01',
        'tier-02':'setlist.rb4.tier.02',
        'tier-03':'setlist.rb4.tier.03',
        'tier-04':'setlist.rb4.tier.04',
        'tier-05':'setlist.rb4.tier.05',
        'tier-06':'setlist.rb4.tier.06',
        'tier-07':'setlist.rb4.tier.07'
      },
      partsId:'setlistRb4Parts',
      selectId:'setlistRb4Tier'
    }
  };
  function catalogFilter(def){
    return CATALOG_FILTERS[def&&def.key]||null;
  }
  function catalogPart(entry){
    if(entry.group.startsWith('nivel-')||entry.group.startsWith('tier-'))return 'carrera';
    if(entry.group==='wii'||entry.group==='europe')return 'extras';
    return entry.group;
  }
  function catalogGroupLabel(entry,def){
    const filter=catalogFilter(def);
    const key=filter&&filter.levels[entry.group];
    if(key){
      const translated=I18n.t(key);
      if(translated!==key)return translated;
    }
    return gameGroupLabel(def.key,entry.group,entry.groupLabel);
  }
  function renderCatalogChips(def){
    const filter=catalogFilter(def);
    if(!filter)return;
    const part=catalogParts[def.key]||'todos';
    const target=$s(filter.partsId);target.replaceChildren();
    for(const [value,labelKey] of filter.parts){
      const count=def.catalog.entries.filter(entry=>value==='todos'||catalogPart(entry)===value).length;
      const chip=document.createElement('button');chip.type='button';chip.className='setlist-chip';
      chip.setAttribute('aria-pressed',String(value===part));
      chip.textContent=I18n.t(labelKey)+' · '+count;
      chip.addEventListener('click',()=>{
        if(value===part)return;
        catalogParts[def.key]=value;catalogTiers[def.key]='todos';visible=8;render();
      });
      target.append(chip);
    }
    const scoped=def.catalog.entries.filter(entry=>part==='todos'||catalogPart(entry)===part);
    catalogTiers[def.key]=fillVenueSelect(filter.selectId,I18n.t('setlist.all.levelsPacks'),scoped,
      catalogTiers[def.key]||'todos',entry=>catalogGroupLabel(entry,def));
  }
  function catalogCard(entry,def,item=entry.item){
    const groupLabel=catalogGroupLabel(entry,def);
    const showTierInSubtitle=def.key==='rb4';
    if(!item||!/^[a-f0-9]{32}$/i.test(item.md5||'')){
      const historical={title:entry.title,artist:entry.artist,game:def.id,groupLabel};
      return historicalRow(historical,entry.index,resolved=>catalogCard(entry,def,resolved));
    }
    const row=makeItem(item,{game:showTierInSubtitle?def.title:def.title+' · '+groupLabel});
    row.classList.add('setlist-gh3-card','setlist-catalog-card');
    row.dataset.catalogGame=def.key;
    const title=row.querySelector('.search-item-info strong');
    if(title)title.textContent=entry.title;
    const meta=row.querySelector('.song-sub');
    if(meta)meta.textContent=[
      entry.artist,
      showTierInSubtitle?groupLabel:'',
      item.charter?I18n.t('setlist.meta.chartBy',{name:displaySongText(item.charter)}):''
    ].filter(Boolean).join(' · ');
    markGameCover(row,entry);
    return row;
  }
  function renderCatalogGame(def){
    renderCatalogChips(def);
    const phrase=normalized($s('setlistFilterText').value),only=$s('setlistOnlyResolved').checked;
    const filter=catalogFilter(def);
    const scoped=filter
      ?def.catalog.entries.filter(entry=>
        ((catalogParts[def.key]||'todos')==='todos'||catalogPart(entry)===catalogParts[def.key])&&
        ((catalogTiers[def.key]||'todos')==='todos'||entry.group===catalogTiers[def.key]))
      :def.catalog.entries;
    const filtered=scoped.filter(entry=>
      matchesGroupText(entry,phrase,catalogGroupLabel(entry,def))&&
      (!only||/^[a-f0-9]{32}$/i.test(entry.item?.md5||'')));
    const counts=new Map();
    for(const entry of filtered)counts.set(entry.group,(counts.get(entry.group)||0)+1);
    let lastGroup='';
    for(const entry of filtered.slice(0,visible)){
      if(entry.group!==lastGroup){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const name=document.createElement('strong');name.textContent=catalogGroupLabel(entry,def);
        const number=document.createElement('span');number.textContent=counts.get(entry.group)+I18n.t('setlist.count.songs');
        header.append(name,number);cards.append(header);lastGroup=entry.group;
      }
      cards.append(catalogCard(entry,def));
    }
    if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);}
    if(visible<filtered.length){
      more.hidden=false;more.textContent=I18n.t('setlist.moreWithCount',{step:8,n:Math.max(0,filtered.length-visible)});
      more.classList.add('setlist-gh3-more');cards.append(more);
    }else{more.hidden=true;more.classList.remove('setlist-gh3-more');}
    setStatus('');
  }

  // Subfiltro de discos, compartido por el catálogo local y el confirmado.
  // Discografía oficial de cada banda (estudio, directos y recopilatorios).
  // Todo álbum fuera de estas listas —o con un nombre suelto— va a «Otros».
  const officialAlbums=Object.freeze({
    Queen:[
      'Queen','Queen II','Sheer Heart Attack','A Night at the Opera',
      'A Day at the Races','News of the World','Jazz','The Game',
      'Flash Gordon','Hot Space','The Works','A Kind of Magic',
      'The Miracle','Innuendo','Made in Heaven','The Cosmos Rocks'
    ],
    Metallica:[
      "Kill 'Em All",'Ride the Lightning','Master of Puppets',
      '...And Justice for All','Metallica','Load','Reload','Garage Inc.','S&M',
      'St. Anger','Death Magnetic','Beyond Magnetic','Hardwired...to Self-Destruct',
      '72 Seasons','Live','Live Shit: Binge & Purge',
      'The $5.98 E.P. - Garage Days Re-Revisited','Quebec Magnetic',
      'The Metallica Blacklist'
    ],
    'Linkin Park':[
      'Hybrid Theory','Meteora','Minutes to Midnight','A Thousand Suns',
      'Living Things','The Hunting Party','One More Light','From Zero',
      'Live in Texas','Underground Eleven'
    ],
    DragonForce:[
      'Valley of the Damned','Sonic Firestorm','Inhuman Rampage','Ultra Beatdown',
      'The Power Within','Reaching Into Infinity','Maximum Overload',
      'Twilight Dementia','Extreme Power Metal','Warp Speed Warriors',
      'Re-Powered Within','DragonForce'
    ],
    'Green Day':[
      '39/Smooth','Slappy','1,039/Smoothed Out Slappy Hours','Kerplunk',
      'Dookie','Insomniac','Nimrod','Warning','American Idiot','Bullet in a Bible',
      '21st Century Breakdown','¡Uno!','¡Dos!','¡Tré!','Revolution Radio',
      'Father Of All Motherfuckers','Saviors','Shenanigans',
      'International Superhits!',"Greatest Hits: God's Favorite Band",'Live'
    ],
    'Iron Maiden':[
      'Iron Maiden','Killers','The Number of the Beast','Piece of Mind',
      'Powerslave','Somewhere in Time','Seventh Son of a Seventh Son',
      'No Prayer for the Dying','Fear of the Dark','Virtual XI','Brave New World',
      'Dance of Death','A Matter of Life and Death','The Final Frontier',
      'The Book of Souls','Senjutsu','Rock in Rio','Flight 666',
      'Best Of The B-Sides','Total Eclipse'
    ]
  });
  const ALBUM_SENTINELS=new Set([
    'unknown album','unknown','single','n/a','na','none','null','chart',
    'various tracks','varios','desconocido','singles','soundtrack','-'
  ]);
  const SINGLE_HINT=/\b(?:single|promo|demo)s?\b/i;
  const EDITION_TAIL=/(?:\s+\b(?:\d+(?:st|nd|rd|th)?\s+)?(?:anniversary|deluxe|remaster(?:ed)?|expanded|special|limited|collectors?|legacy|edition|box\s*set|pre-?order|re-?issue|re-?release)\b.*)$/i;
  const ALL_ALBUMS_ID='todos';
  const OTHER_ALBUM_ID='__others__';
  // Quita ediciones, años y sufijos para obtener el disco base. Se conserva el
  // título limpio para el chip y una clave sin puntuación para agrupar.
  function cleanAlbum(raw){
    let label=String(raw||'').trim().replace(/\s+/g,' ');
    const invalid=!label||ALBUM_SENTINELS.has(label.toLowerCase())||SINGLE_HINT.test(label);
    // Normaliza variantes menores antes de derivar la clave: años entre
    // paréntesis/corchetes al final, sufijos de edición/remaster y años sueltos.
    label=label.replace(/(?:\s*[-–—]?\s*(?:CD|Disco|Disc)\s*\d+)$/i,'').trim();
    for(let i=0;i<3;i++){
      const next=label
        .replace(/(?:\s*[\[(][^\])]*(?:19|20)\d{2}[^\])]*[\])])+\s*$/g,'')
        .replace(/(?:\s*[\[(][^\])]*[\])])+\s*$/g,'')
        .replace(EDITION_TAIL,'')
        .replace(/(?:\s*[-–—:,]\s*(?:19|20)\d{2})$/,'')
        .replace(/(?:\s+(?:19|20)\d{2})$/,'')
        .trim();
      if(next===label)break;
      label=next;
    }
    label=label.replace(/[:\s]+$/,'').trim();
    const key=simpleKey(label);
    return {key,label,invalid:invalid||!key||ALBUM_SENTINELS.has(key)};
  }
  // Sin lista oficial conocida, se considera disco válido un título que
  // aparece al menos dos veces; un nombre suelto de un solo chart va a «Otros».
  function officialAlbumKeys(artist,values){
    const listed=officialAlbums[artist];
    if(listed)return new Set(listed.map(name=>cleanAlbum(name).key).filter(Boolean));
    const counts=new Map();
    for(const raw of values){
      const info=cleanAlbum(raw);
      if(info.invalid)continue;
      counts.set(info.key,(counts.get(info.key)||0)+1);
    }
    return new Set([...counts].filter(([,total])=>total>=2).map(([key])=>key));
  }
  function albumLabel(id,label){return id===OTHER_ALBUM_ID||!label?I18n.t('setlist.album.other'):label;}
  // Cada disco cuenta canciones únicas (agrupadas por groupSongVersions), no
  // charts: una canción suma en cada disco donde tenga alguna versión, igual
  // que el filtro de las tarjetas de abajo, para que pill y lista coincidan.
  function buildAlbumGroups(artist,values,items){
    const official=officialAlbumKeys(artist,values);
    const classify=raw=>{
      const info=cleanAlbum(raw);
      return !info.invalid&&official.has(info.key)?info.key:OTHER_ALBUM_ID;
    };
    const rows=new Map();
    const rowFor=id=>{
      let row=rows.get(id);
      if(!row){
        row={id,songs:new Set(),labels:new Map()};
        rows.set(id,row);
      }
      return row;
    };
    for(const raw of values){
      const info=cleanAlbum(raw),id=classify(raw),row=rowFor(id);
      if(id!==OTHER_ALBUM_ID&&info.label)row.labels.set(info.label,(row.labels.get(info.label)||0)+1);
    }
    for(const item of Array.isArray(items)?items:[]){
      const id=classify(item?.album||'');
      rowFor(id).songs.add(songVersionGroupKey(item)||String(item?.md5||'').toLowerCase());
    }
    const ranked=[...rows.values()].filter(row=>row.id!==OTHER_ALBUM_ID).map(row=>{
      const labels=[...row.labels].sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length||a[0].localeCompare(b[0],'es'));
      return {id:row.id,label:labels[0]?.[0]||row.id,count:row.songs.size};
    }).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'es'));
    // Un disco con una sola canción única no merece su propia tarjeta: se suma
    // a «Otros» con los singles y las canciones sin álbum. Se retira también del
    // conjunto oficial para que classify() lo redirija en toda la vista.
    const others=rowFor(OTHER_ALBUM_ID);
    const groups=[];
    for(const group of ranked){
      if(group.count<=1){
        for(const key of rows.get(group.id).songs)others.songs.add(key);
        official.delete(group.id);
      }else groups.push(group);
    }
    groups.push({id:OTHER_ALBUM_ID,label:'setlist.album.other',count:others.songs.size});
    return {groups,classify};
  }
  function bandArtMd5(items){
    for(const item of Array.isArray(items)?items:[]){
      const art=String(item?.albumArtMd5||'').trim().toLowerCase();
      if(/^[a-f0-9]{32}$/.test(art))return art;
    }
    return '';
  }
  function bandMonogram(name){
    const words=String(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^A-Za-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean);
    if(!words.length)return '?';
    if(words.length===1)return words[0].slice(0,2).toUpperCase();
    return (words[0].charAt(0)+words[words.length-1].charAt(0)).toUpperCase();
  }
  // Fotos reales de artista: js/band-images-catalog.js las genera
  // tools/fetch-band-images.js desde TheAudioDB. Si la banda no está en el
  // catálogo estático se usa el monograma; nunca la portada de un disco suelto.
  let bandImageIndex=null;
  function normalizeBandName(value){
    return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .toLowerCase().replace(/[^a-z0-9]+/g,'');
  }
  function bandBaseName(value){
    return String(value||'').replace(/\s*[\[(][^\])]*[\])]\s*$/g,'').trim();
  }
  function bandImageUrl(name){
    if(!bandImageIndex){
      bandImageIndex=new Map();
      for(const [key,url] of Object.entries(typeof BandImagesCatalog==='undefined'?{}:BandImagesCatalog)){
        const value=String(url||'').trim();
        if(!/^https:\/\//i.test(value))continue;
        const normalized=normalizeBandName(key);
        if(normalized&&!bandImageIndex.has(normalized))bandImageIndex.set(normalized,value);
      }
    }
    for(const candidate of [name,bandBaseName(name)]){
      const normalized=normalizeBandName(candidate);
      if(!normalized)continue;
      const url=bandImageIndex.get(normalized);
      if(url)return url;
    }
    return '';
  }
  // Foto de banda o, para discos, portada del chart; el monograma queda debajo
  // como respaldo si la imagen falla. Sin estilos en línea ni innerHTML.
  function bandCoverNode(name,items,extraClass,photoOnly){
    const wrap=document.createElement('span');
    wrap.className='setlist-band-cover'+(extraClass?' '+extraClass:'');
    wrap.setAttribute('aria-hidden','true');
    const mono=document.createElement('span');mono.className='setlist-band-monogram';mono.textContent=bandMonogram(name);
    wrap.append(mono);
    const photo=photoOnly?bandImageUrl(name):'';
    const art=photoOnly?'':bandArtMd5(items);
    const src=photo||(art?`https://files.enchor.us/${art}.jpg`:'');
    if(src){
      const img=document.createElement('img');img.className='setlist-band-cover-img';img.alt='';
      img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=src;
      img.addEventListener('error',()=>{img.hidden=true;});
      wrap.append(img);
    }
    return wrap;
  }
  function bandAlbumTotal(items){
    const seen=new Set();
    for(const item of Array.isArray(items)?items:[]){
      const info=cleanAlbum(item?.album);
      if(!info.invalid&&info.key)seen.add(info.key);
    }
    return seen.size;
  }
  function albumCoverNode(artist,id,classify,items){
    let match=null;
    for(const item of items){
      if(!item)continue;
      const hit=id===ALL_ALBUMS_ID||(typeof classify==='function'&&classify(item.album||'')===id);
      if(!hit)continue;
      if(!match)match=item;
      if(bandArtMd5([item])){match=item;break;}
    }
    const label=id===ALL_ALBUMS_ID?artist:(match?.album||artist);
    return bandCoverNode(label,match?[match]:[],'setlist-band-album-art');
  }
  // Los discos del perfil son tarjetas horizontales con portada y nº de charts,
  // no la fila de pills del catálogo antiguo.
  function renderBandAlbumChips(artist,values,items){
    const box=$s('setlistBandAlbumChips');box.replaceChildren();
    const {groups,classify}=buildAlbumGroups(artist,values,items);
    if(bandAlbum!==ALL_ALBUMS_ID&&!groups.some(group=>group.id===bandAlbum))bandAlbum=ALL_ALBUMS_ID;
    const source=Array.isArray(items)?items:[];
    // «Todos» también cuenta canciones únicas, no charts.
    const songs=new Set(source.map(item=>songVersionGroupKey(item)||String(item?.md5||'').toLowerCase()));
    const options=[{id:ALL_ALBUMS_ID,label:I18n.t('setlist.album.all'),count:songs.size},
      ...groups.map(group=>({id:group.id,label:albumLabel(group.id,group.label),count:group.count}))];
    for(const option of options){
      const btn=document.createElement('button');btn.type='button';btn.className='setlist-band-album';
      btn.setAttribute('aria-pressed',String(bandAlbum===option.id));
      btn.append(albumCoverNode(artist,option.id,classify,source));
      const body=document.createElement('span');body.className='setlist-band-album-body';
      const name=document.createElement('span');name.className='setlist-band-album-name';name.textContent=option.label;
      const count=document.createElement('span');count.className='setlist-band-album-count';
      count.textContent=option.count===1
        ?I18n.t('setlist.bands.tracksCountOne')
        :I18n.t('setlist.bands.tracksCount',{n:option.count});
      body.append(name,count);btn.append(body);
      btn.addEventListener('click',()=>{bandAlbum=option.id;visible=12;render();});
      box.append(btn);
    }
    return {groups,classify};
  }
  function curatedBandCard(entry,artist,albumLabel){
    const selected=entry.items[0];
    if(!selected)return historicalRow({title:entry.title,artist,game:'Bandas'},0);
    const context=I18n.t('setlist.tabBands')+' · '+artist+' · '+albumLabel;
    const row=makeItem(selected.item,{game:context});
    row.classList.add('setlist-gh3-card','setlist-band-curated-card');
    const name=row.querySelector('.search-item-info strong');
    if(name)name.textContent=entry.title;
    if(entry.items.length>1){
      const panelKey=`${artist}|${entry.title}|${entry.items[0]?.item?.md5||''}`;
      const label=()=>I18n.t(expandedCuratedPanels.has(panelKey)?'setlist.album.hideAlternatives':'setlist.album.alternatives',
        {n:entry.items.length-1});
      const toggle=document.createElement('button');
      toggle.type='button';toggle.className='small ghost setlist-band-curated-toggle';
      toggle.textContent=label();
      toggle.setAttribute('aria-expanded',String(expandedCuratedPanels.has(panelKey)));
      const alts=document.createElement('div');alts.className='setlist-band-curated-alternatives';
      alts.hidden=!expandedCuratedPanels.has(panelKey);
      const fill=()=>{
        if(alts.childElementCount)return;
        for(const alt of entry.items.slice(1)){
          const altCard=makeItem(alt.item,{game:context+' · alternativa'});
          altCard.classList.add('setlist-band-curated-alt-card');
          alts.append(altCard);
        }
      };
      if(expandedCuratedPanels.has(panelKey))fill();
      toggle.addEventListener('click',()=>{
        if(alts.hidden){
          fill();expandedCuratedPanels.add(panelKey);alts.hidden=false;
        }else{
          expandedCuratedPanels.delete(panelKey);alts.hidden=true;
        }
        toggle.textContent=label();
        toggle.setAttribute('aria-expanded',String(!alts.hidden));
        ReadyPlacement.place();buttons();
      });
      row.querySelector('.search-item-actions')?.append(toggle);
      row.append(alts);
    }
    return row;
  }
  function renderCuratedBand(artist){
    const entries=curatedBandEntries[artist]||[];
    const albumItems=entries.map(entry=>entry.items[0]?.item).filter(Boolean);
    const {groups,classify}=renderBandAlbumChips(artist,entries.map(entry=>entry.items[0]?.item?.album||''),albumItems);
    renderBandProfileHeader(artist,albumItems,{songs:entries.length,
      charts:entries.reduce((total,entry)=>total+entry.items.length,0),albums:bandAlbumTotal(albumItems)});
    const names=new Map(groups.map(group=>[group.id,group.label]));
    const order=new Map(groups.map((group,i)=>[group.id,i]));
    const phrase=normalized($s('setlistFilterText').value);
    const foundOnly=$s('setlistOnlyResolved').checked;
    const albumId=entry=>typeof classify==='function'?classify(entry.items[0]?.item?.album||''):OTHER_ALBUM_ID;
    const filtered=entries.filter(entry=>{
      const group=albumId(entry);
      return (bandAlbum===ALL_ALBUMS_ID||bandAlbum===group)
        &&(!phrase||normalized(entry.title+' '+artist+' '+entry.items.map(m=>m.item.album||'').join(' ')).includes(phrase))
        &&(!foundOnly||entry.items.some(m=>/^[a-f0-9]{32}$/i.test(m.item.md5||'')));
    }).sort((a,b)=>(order.get(albumId(a))??999)-(order.get(albumId(b))??999)
        ||a.title.localeCompare(b.title,'es'));
    const totals=new Map();
    for(const entry of filtered){const id=albumId(entry);totals.set(id,(totals.get(id)||0)+1);}
    let previous='';
    for(const entry of filtered.slice(0,visible)){
      const id=albumId(entry),label=albumLabel(id,names.get(id));
      if(previous!==id){
        const header=document.createElement('div');header.className='setlist-gh3-group';
        const title=document.createElement('strong');title.textContent=label;
        const count=document.createElement('span');count.textContent=totals.get(id)+I18n.t('setlist.count.songs');
        header.append(title,count);cards.append(header);previous=id;
      }
      cards.append(curatedBandCard(entry,artist,label));
    }
    if(!filtered.length){const empty=document.createElement('p');
      empty.className='setlist-no-results';empty.textContent=I18n.t('setlist.noResults.forArtist',{artist});
      cards.append(empty);}
    more.hidden=visible>=filtered.length;
    const chartCount=filtered.reduce((total,e)=>total+e.items.length,0);
    const chosen=()=>bandAlbum===ALL_ALBUMS_ID?I18n.t('setlist.album.all'):albumLabel(bandAlbum,names.get(bandAlbum));
    setStatus('');
  }

  const ART_MD5=/^[a-f0-9]{32}$/;
  // Toda la vista se sirve del catálogo local: no depende de la API externa.
  function selectBand(name){
    if(busy)return;
    band=name;bandAlbum=ALL_ALBUMS_ID;visible=12;
    render();
  }
  const bandKey=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  let bandChorusMatches=null;
  const bandChorusByKey=new Map();
  const hasChorusMatchFile=name=>bandChorusByKey.has(bandKey(name));
  const NEW_BAND_DAYS=30;
  function bandNewCount(name){
    const match=bandChorusByKey.get(bandKey(name));
    const entries=match&&Array.isArray(match.entries)?match.entries:[];
    if(!entries.length)return 0;
    const cutoff=Date.now()-(NEW_BAND_DAYS*24*60*60*1000);
    const songs=new Set();
    for(const entry of entries){
      const addedAt=String(entry?.addedAt||'').trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(addedAt))continue;
      const ts=Date.parse(addedAt+'T00:00:00Z');
      if(Number.isFinite(ts)&&ts>=cutoff)songs.add(normalizeSongGroupText(entry?.name||entry?.title||''));
    }
    songs.delete('');
    return songs.size;
  }
  function bandEntries(name){
    const match=bandChorusByKey.get(bandKey(name));
    if(match&&Array.isArray(match.entries)&&match.entries.length)return match.entries;
    return typeof ChorusDataCatalog.byBand==='function'?ChorusDataCatalog.byBand(name):[];
  }
  function bandChipCount(name){return bandEntries(name).length;}
  function bandFullCatalog(name){return !!curatedBandEntries[name]||hasChorusMatchFile(name);}
  const BAND_PAGE=48;
  let bandStatsMap=null;
  // Índice de una sola pasada por el catálogo: recuento, discos y portada por
  // artista. Evita recorrer 2.155 entradas por cada tecla del buscador.
  function bandStatsFor(name){
    if(!bandStatsMap){
      bandStatsMap=new Map();
      const row=k=>{
        let hit=bandStatsMap.get(k);
        if(!hit){hit={count:0,albums:new Set(),art:''};bandStatsMap.set(k,hit);}
        return hit;
      };
      const collect=k=>items=>{
        const target=row(k);target.count=0;target.albums=new Set();target.art='';
        const songs=new Set();
        for(const item of items){
          // El catálogo puede guardar varias versiones de una misma canción;
          // el directorio debe seguir contando canciones, no charts.
          songs.add(songVersionGroupKey(item)||String(item&&item.md5||''));
          const info=cleanAlbum(item&&item.album);
          if(!info.invalid&&info.key)target.albums.add(info.key);
          if(!target.art){
            const art=String(item&&item.albumArtMd5||'').trim().toLowerCase();
            if(/^[a-f0-9]{32}$/.test(art))target.art=art;
          }
        }
        target.count=songs.size;
      };
      const all=typeof ChorusDataCatalog.all==='function'?ChorusDataCatalog.all():[];
      const groups=new Map();
      for(const item of all){
        const k=bandKey(item&&item.artist);if(!k)continue;
        const list=groups.get(k);
        if(list)list.push(item);else groups.set(k,[item]);
      }
      for(const [k,items] of groups)collect(k)(items);
      // Un archivo de coincidencias manda sobre el recuento del catálogo local.
      for(const [k,entry] of bandChorusByKey){
        const items=Array.isArray(entry.entries)?entry.entries:[];
        if(items.length)collect(k)(items);
      }
    }
    return bandStatsMap.get(bandKey(name))||{count:0,albums:new Set(),art:''};
  }
  function bandIndexLetter(name){
    const first=String(name||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().charAt(0);
    return /[a-z]/i.test(first)?first.toUpperCase():'#';
  }
  function renderBandIndex(buckets){
    const box=$s('setlistBandIndex');if(!box)return;
    box.replaceChildren();
    const add=(id,label,enabled)=>{
      const btn=document.createElement('button');btn.type='button';btn.className='setlist-band-letter';
      btn.textContent=label;btn.setAttribute('aria-pressed',String(bandLetter===id));btn.disabled=!enabled;
      btn.addEventListener('click',()=>{if(!enabled)return;bandLetter=id;render();});
      box.append(btn);
    };
    add('all',I18n.t('setlist.bands.indexAll'),true);
    for(let code=65;code<=90;code++){
      const letter=String.fromCharCode(code);
      add(letter,letter,(buckets.get(letter)||0)>0);
    }
    add('#','#',(buckets.get('#')||0)>0);
  }
  // Cabecera del perfil: portada destacada, nombre y totales canción/chart/disco.
  function renderBandProfileHeader(artist,items,counts){
    const hero=$s('setlistBandProfileHero'),stats=$s('setlistBandProfileStats');
    if(!hero||!stats)return;
    hero.replaceChildren();stats.replaceChildren();
    const info=document.createElement('div');info.className='setlist-band-profile-info';
    if(bandFullCatalog(artist)){
      const full=document.createElement('span');full.className='setlist-band-badge setlist-band-badge-full';
      full.textContent=I18n.t('setlist.bands.fullCatalog');info.append(full);
    }
    const name=document.createElement('h2');name.className='setlist-band-profile-name';name.textContent=artist;
    info.append(name);
    hero.append(bandCoverNode(artist,items,'setlist-band-cover-profile',true),info);
    const totals=[
      {value:Number(counts?.songs)||0,label:I18n.t('setlist.bands.songs')},
      {value:Number(counts?.charts)||0,label:I18n.t('setlist.bands.charts')},
      {value:Number(counts?.albums)||0,label:I18n.t('setlist.bands.albums')}
    ];
    for(const total of totals){
      const cell=document.createElement('span');cell.className='setlist-band-stat';
      const value=document.createElement('strong');value.textContent=String(total.value);
      const label=document.createElement('span');label.textContent=total.label;
      cell.append(value,label);stats.append(cell);
    }
  }
  // Directorio de artistas: tarjetas con portada o monograma, recuentos y sello
  // de catálogo completo. El índice y el orden filtran en el acto, sin red.
  function renderBandChips(){
    const box=$s('setlistBandChips');box.replaceChildren();
    const seen=new Set(),bands=[];
    const addBand=(name)=>{
      const clean=String(name||'').trim(),k=bandKey(clean);
      if(!k||seen.has(k))return;
      const stats=bandStatsFor(clean);
      const curated=curatedBandEntries[clean];
      // Un catálogo curado vacío no debe crear una ficha fantasma.
      if(!stats.count&&!hasChorusMatchFile(clean)&&!(curated&&curated.length))return;
      seen.add(k);
      const newSongs=bandNewCount(clean);
      bands.push({name:clean,count:stats.count,albums:stats.albums,art:stats.art,
        full:bandFullCatalog(clean),newSongs});
    };
    for(const entry of Object.values(bandChorusMatches||{}))addBand(entry.name);
    for(const name of ChorusDataCatalog.primary||[])addBand(name);
    for(const artist of ChorusDataCatalog.artists||[])addBand(artist.name);
    for(const name of Object.keys(curatedBandEntries))addBand(name);

    const phrase=normalized($s('setlistFilterText').value);
    const searched=phrase?bands.filter(entry=>normalized(entry.name).includes(phrase)):bands;
    const fullMatches=searched.filter(entry=>entry.full);
    const matches=bandFullOnly?fullMatches:searched;
    const buckets=new Map();
    for(const entry of matches){
      const letter=bandIndexLetter(entry.name);
      buckets.set(letter,(buckets.get(letter)||0)+1);
    }
    renderBandIndex(buckets);

    const filtered=bandLetter==='all'?matches.slice():matches.filter(entry=>bandIndexLetter(entry.name)===bandLetter);
    if(bandSort==='az')filtered.sort((a,b)=>a.name.localeCompare(b.name,'es'));
    else filtered.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es'));

    // Fila de acciones: reinicio del directorio y filtro rápido de catálogo
    // completo. Va antes de las tarjetas para no romper children[1] (primera
    // banda) que usan los scripts internos.
    const actions=document.createElement('div');actions.className='setlist-band-actions';
    const all=document.createElement('button');all.type='button';all.className='setlist-chip setlist-band-all';
    all.textContent=I18n.t('setlist.all.bands')+' · '+matches.length;
    all.setAttribute('aria-pressed',String(!band&&!bandFullOnly));
    all.addEventListener('click',()=>{
      bandLetter='all';bandSort='songs';bandFullOnly=false;
      const sort=$s('setlistBandSort');if(sort)sort.value='songs';
      selectBand('');
    });
    actions.append(all);
    const fullToggle=document.createElement('button');fullToggle.type='button';
    fullToggle.className='setlist-chip setlist-band-full-toggle';
    fullToggle.setAttribute('aria-pressed',String(bandFullOnly));
    fullToggle.textContent=I18n.t('setlist.bands.fullOnly')+' · '+fullMatches.length;
    fullToggle.addEventListener('click',()=>{bandFullOnly=!bandFullOnly;render();});
    actions.append(fullToggle);
    box.append(actions);

    // La lista se pagina para que filtrar siga siendo instantáneo con ~650
    // artistas; cambiar búsqueda, letra, orden o catálogo reinicia la página.
    const viewKey=phrase+'|'+bandLetter+'|'+bandSort+'|'+(bandFullOnly?'full':'all');
    if(viewKey!==bandViewKey){bandViewKey=viewKey;bandLimit=BAND_PAGE;}
    const page=filtered.slice(0,bandLimit);
    for(const entry of page){
      const card=document.createElement('button');card.type='button';card.className='setlist-band-card';
      card.dataset.band=entry.name;card.setAttribute('aria-pressed',String(band===entry.name));
      card.append(bandCoverNode(entry.name,[],'',true));
      const body=document.createElement('span');body.className='setlist-band-card-body';
      const name=document.createElement('span');name.className='setlist-band-card-name';name.textContent=entry.name;
      const badges=document.createElement('span');badges.className='setlist-band-badges';
      const songs=document.createElement('span');songs.className='setlist-band-badge';
      songs.textContent=I18n.t('setlist.bands.songsCount',{n:entry.count});
      const albums=document.createElement('span');albums.className='setlist-band-badge';
      albums.textContent=I18n.t('setlist.bands.albumsCount',{n:entry.albums.size});
      badges.append(songs,albums);
      if(entry.newSongs>0){
        const fresh=document.createElement('span');fresh.className='setlist-band-badge setlist-band-badge-new';
        fresh.textContent=I18n.t('setlist.bands.newSongs',{n:entry.newSongs});
        badges.append(fresh);
      }
      if(entry.full){
        const full=document.createElement('span');full.className='setlist-band-badge setlist-band-badge-full';
        full.textContent=I18n.t('setlist.bands.fullCatalog');badges.append(full);
      }
      body.append(name,badges);card.append(body);
      card.addEventListener('click',()=>selectBand(entry.name));
      box.append(card);
    }
    if(filtered.length>bandLimit){
      const more=document.createElement('button');more.type='button';
      more.className='setlist-chip setlist-band-more';
      more.textContent=I18n.t('setlist.bands.more',{n:Math.min(BAND_PAGE,filtered.length-bandLimit)});
      more.addEventListener('click',()=>{bandLimit+=BAND_PAGE;render();});
      box.append(more);
    }
    if(!filtered.length){
      const empty=document.createElement('p');empty.className='setlist-no-results setlist-band-empty';
      empty.textContent=I18n.t('setlist.bands.noResults');box.append(empty);
    }
    if(!band){
      for(const id of ['setlistBandProfileHero','setlistBandProfileStats','setlistBandAlbumChips'])
        $s(id).replaceChildren();
    }
    return {shown:page.length,total:filtered.length,overall:matches.length};
  }
  // Agrupación estricta de versiones: artistaNormalizado + "::" + tituloNormalizado.
  // Se agrupa antes de filtrar por álbum para no partir la misma canción.
  // Los medleys con «/» conservan la barra en el título normalizado y no se fusionan.
  const VERSION_VARIANT_RE=/(?:\(\s*co-?op\s*\)|\(\s*overchart\s*\)|\(\s*remix\s*\)|\(\s*live\s*\)|\(\s*2x|\(\s*double bass\s*\)|\(\s*practice\s*\)|\(\s*stem\s*\)|\(\s*cover\s*\)|\(\s*instrumental\s*\)|\(\s*acoustic\s*\)|\(\s*demo\s*\)|\(\s*radio edit\s*\)|\(\s*music video\s*\)|\[[^\]]*\])/i;
  function normalizeSongGroupText(value){
    return String(value||'')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .toLowerCase()
      .replace(/\([^)]*\)/g,' ')
      .replace(/\[[^\]]*\]/g,' ')
      .replace(/&/g,' and ')
      .replace(/['".,!?\\:-]/g,' ')
      .replace(/\s+/g,' ')
      .trim();
  }
  function songVersionGroupKey(item){
    const artist=normalizeSongGroupText(item?.artist||item?.artistName||'');
    const title=normalizeSongGroupText(item?.name||item?.title||'');
    return artist+'::'+title;
  }
  function difficultySummary(item){
    const counts=item?.notesData?.noteCounts;
    const parts=Array.isArray(counts)?counts.filter(n=>Number(n?.count)>0)
      .map(n=>String(n.difficulty||'').toUpperCase()+' '+n.count):[];
    return parts.length?parts.join(' · '):(Number(item?.diff_guitar)>0?'Guitar '+item.diff_guitar:'');
  }
  function hasFullGuitarDifficulties(item){
    const counts=Array.isArray(item?.notesData?.noteCounts)?item.notesData.noteCounts:[];
    const diffs=new Set(counts
      .filter(n=>String(n?.instrument||'guitar').toLowerCase()==='guitar'&&Number(n?.count)>0)
      .map(n=>String(n?.difficulty||'').toLowerCase()));
    return ['easy','medium','hard','expert'].every(d=>diffs.has(d));
  }
  function chartPopularity(item){
    return Number(item?.scores??item?.downloads??item?.download_count??item?.popularity??item?.plays??0)||0;
  }
  function isOfficialCharter(charter){
    const text=String(charter||'').toLowerCase();
    return ['neversoft','harmonix','beenox','vicarious visions','freestylegames','budcat','wavegroup']
      .some(name=>text.includes(name));
  }
  function chartVersionScore(item){
    const name=item?.name||item?.title||'';
    let score=0;
    // a) Versión estándar: +1000 sin etiquetas de variante, -500 si tiene alguna.
    score += VERSION_VARIANT_RE.test(name)?-500:1000;
    // b) Charter oficial (incluso combinado, p. ej. "Beenox, Neversoft").
    if(isOfficialCharter(item?.charter))score += 500;
    // c) Dificultades completas y popularidad.
    const counts=Array.isArray(item?.notesData?.noteCounts)?item.notesData.noteCounts:[];
    const guitarDiffs=new Set(counts
      .filter(n=>String(n?.instrument||'guitar').toLowerCase()==='guitar'&&Number(n?.count)>0)
      .map(n=>String(n?.difficulty||'').toLowerCase()));
    if(hasFullGuitarDifficulties(item))score += 120;
    score += guitarDiffs.size*20;
    score += Math.min(chartPopularity(item),400);
    const totalNotes=counts.reduce((sum,n)=>sum+Number(n?.count||0),0);
    if(totalNotes>0)score += Math.min(totalNotes/1000,30);
    return score;
  }
  function groupSongVersions(items){
    const buckets=new Map();
    for(const item of items){
      const key=songVersionGroupKey(item)||String(item?.md5||'').toLowerCase();
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key).push(item);
    }
    const groups=[];
    for(const versions of buckets.values()){
      versions.sort((a,b)=>{
        const diff=chartVersionScore(b)-chartVersionScore(a);
        if(diff)return diff;
        return String(a?.md5||'').localeCompare(String(b?.md5||''));
      });
      groups.push({primary:versions[0],alternatives:versions.slice(1),items:versions});
    }
    return groups;
  }
  function versionCard(group,context){
    const primary=group.primary;
    const row=makeItem(primary,{game:context});
    row.classList.add('setlist-band-live-card','setlist-version-card');
    const facts=row.querySelector('.song-facts');
    const mainNotes=difficultySummary(primary);
    if(facts){
      const extra=[primary.year?String(primary.year):'',mainNotes].filter(Boolean).join(' · ');
      if(extra)facts.append(document.createTextNode(' · '+extra));
    }
    const total=group.alternatives.length;
    if(total){
      const panelKey=`${String(primary.md5||'')}|${normalized(primary.artist||'')}|${normalized(primary.name||primary.title||'')}`;
      const label=()=>I18n.t(expandedVersionPanels.has(panelKey)?'setlist.version.hide':'setlist.version.other',{n:total});
      const toggle=document.createElement('button');toggle.type='button';
      toggle.className='small ghost setlist-version-toggle';
      toggle.textContent=label();
      toggle.setAttribute('aria-expanded',String(expandedVersionPanels.has(panelKey)));
      const alts=document.createElement('div');alts.className='setlist-version-alternatives';
      alts.hidden=!expandedVersionPanels.has(panelKey);
      const fill=()=>{
        if(alts.childElementCount)return;
        for(const version of group.alternatives){
          const alt=makeItem(version,{game:context+' · '+I18n.t('setlist.version.altContext')});
          alt.classList.add('setlist-version-alt');
          const notes=difficultySummary(version);
          if(notes)alt.querySelector('.song-facts')?.append(document.createTextNode(' · '+I18n.t('setlist.version.difficulties')+' '+notes));
          alts.append(alt);
        }
      };
      if(expandedVersionPanels.has(panelKey))fill();
      toggle.addEventListener('click',()=>{
        if(alts.hidden){
          fill();expandedVersionPanels.add(panelKey);alts.hidden=false;
        }else{
          expandedVersionPanels.delete(panelKey);alts.hidden=true;
        }
        toggle.textContent=label();
        toggle.setAttribute('aria-expanded',String(!alts.hidden));
        ReadyPlacement.place();buttons();
      });
      row.querySelector('.search-item-actions')?.append(toggle);
      row.append(alts);
    }
    return row;
  }
  function renderLocalBand(){
    const matchBand=band?bandChorusByKey.get(bandKey(band)):null;
    const source=matchBand&&Array.isArray(matchBand.entries)&&matchBand.entries.length
      ? matchBand.entries
      : ChorusDataCatalog.byBand(band);
    let classify=null,groups=[];
    if(band){
      const result=renderBandAlbumChips(band,source.map(item=>item.album||''),source);
      classify=result.classify;groups=result.groups;
    }else bandAlbum=ALL_ALBUMS_ID;
    const phrase=normalized($s('setlistFilterText').value);
    // Agrupar por artista+título normalizados antes de filtrar por álbum.
    const allSongs=groupSongVersions(source);
    if(band)renderBandProfileHeader(band,source,{songs:allSongs.length,charts:source.length,
      albums:bandAlbumTotal(source)});
    const songs=allSongs.filter(group=>{
      const inAlbum=!classify||bandAlbum===ALL_ALBUMS_ID||group.items.some(item=>classify(item.album||'')===bandAlbum);
      if(!inAlbum)return false;
      if(!phrase)return true;
      return group.items.some(item=>normalized((item.name||'')+' '+(item.artist||'')+' '+(item.album||'')).includes(phrase));
    });
    for(const group of songs.slice(0,visible)){
      cards.append(versionCard(group,I18n.t('setlist.tabBands')+' · '+(band||group.primary.artist)));
    }
    if(!songs.length){
      const empty=document.createElement('p');empty.className='setlist-no-results';
      empty.textContent=I18n.t(phrase?'setlist.noResults.noMatchingChart':'setlist.noResults.noChartsHere');
      cards.append(empty);
    }
    more.hidden=visible>=songs.length;
    if(!more.hidden)more.textContent=I18n.t('setlist.moreWithCount',{step:12,n:songs.length-visible});
    const chosen=()=>bandAlbum===ALL_ALBUMS_ID?I18n.t('setlist.album.all'):albumLabel(bandAlbum,groups.find(group=>group.id===bandAlbum)?.label);
    const chartCount=songs.reduce((total,group)=>total+group.items.length,0);
    const scopeLabel=band||I18n.t('setlist.all.bandsLower');
    const albumLabelText=band?chosen():'';
    setStatus('');
  }
  function listItemWithArt(item){
    const saved=String(item?.albumArtMd5||'').trim().toLowerCase();
    if(ART_MD5.test(saved))return item;
    const art=listCoverMeta.get(String(item?.md5||'').toLowerCase());
    return art?{...item,albumArtMd5:art}:item;
  }
  // Las listas creadas por versiones anteriores guardaron solo md5/name/artist:
  // una única consulta por lote recupera albumArtMd5 para que SongCovers pueda
  // usar exactamente el mismo JPG de Chorus que Inicio y el resto del Setlist.
  function resolveListArt(songs,ownerId){
    const missing=[];
    for(const item of songs){
      const md5=String(item?.md5||'').toLowerCase();
      if(!ART_MD5.test(md5))continue;
      if(ART_MD5.test(String(item?.albumArtMd5||'').trim().toLowerCase()))continue;
      if(listCoverMeta.has(md5)||listCoverTried.has(md5)||listCoverPending.has(md5))continue;
      if((listCoverRetry.get(md5)||0)>Date.now())continue;
      missing.push(md5);
    }
    const hashes=[...new Set(missing)];
    if(!hashes.length)return;
    for(const md5 of hashes){listCoverTried.add(md5);listCoverPending.add(md5);}
    const wanted=new Set(hashes);
    fetch('https://api.enchor.us/search/advanced',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
      body:JSON.stringify({hash:hashes.join(','),page:1,per_page:Math.min(100,hashes.length)})
    }).then(response=>{
      if(!response.ok)throw Error('HTTP '+response.status);
      return response.json();
    }).then(payload=>{
      let found=0;
      for(const row of Array.isArray(payload?.data)?payload.data:[]){
        const md5=String(row?.md5||'').toLowerCase();
        const art=String(row?.albumArtMd5||'').trim().toLowerCase();
        if(!wanted.has(md5)||!ART_MD5.test(art))continue;
        if(!listCoverMeta.has(md5))found++;
        listCoverMeta.set(md5,art);
        listCoverRetry.delete(md5);
      }
      if(found&&tab==='lists'&&listId===ownerId)render();
    }).catch(()=>{
      // Sin red o límite de Chorus: se reintenta más tarde y mientras tanto la
      // tarjeta conserva el disco genérico como fallback.
      const retryAt=Date.now()+60000;
      for(const md5 of hashes){listCoverTried.delete(md5);listCoverRetry.set(md5,retryAt);}
    }).finally(()=>{
      for(const md5 of hashes)listCoverPending.delete(md5);
    });
  }
  // Portadas 3D de la estantería de juegos. Los títulos son nombres propios:
  // no se traducen, pero las etiquetas que los rodean sí pasan por I18n.
  const GAME_TITLES={'GH I':'Guitar Hero I','GH II':'Guitar Hero II','GH III':'Guitar Hero III','GH 80s':'Encore: Rocks the 80s','World Tour':'World Tour','On Tour':'On Tour (DS)','On Tour: Decades':'On Tour: Decades','On Tour: Modern Hits':'On Tour: Modern Hits','GH V':'Guitar Hero 5','Warriors of Rock':'Warriors of Rock','Band Hero':'Band Hero','GH Live':'Guitar Hero Live','Rock Band':'Rock Band','Rock Band 2':'Rock Band 2','Rock Band 3':'Rock Band 3','Rock Band 4':'Rock Band 4'};
  const GAME_DEFS=[
    {id:'GH I',key:'gh1',cover:'gh1.png',title:GAME_TITLES['GH I'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'GH II',key:'gh2',cover:'gh2.png',title:GAME_TITLES['GH II'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'GH 80s',key:'gh80s',cover:'gh80s.png',title:GAME_TITLES['GH 80s'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'GH III',key:'gh3',cover:'gh3.png',title:GAME_TITLES['GH III'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'World Tour',key:'ghwt',cover:'ghwt.png',title:GAME_TITLES['World Tour'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'On Tour',key:'ghot',cover:'ghot.png',title:GAME_TITLES['On Tour'],brand:'GUITAR HERO',device:'ds',section:'guitar-hero'},
    {id:'On Tour: Decades',key:'ghotd',cover:'ghotd.png',title:GAME_TITLES['On Tour: Decades'],brand:'GUITAR HERO',device:'ds',section:'guitar-hero',get catalog(){return typeof GHOnTourDecadesCatalog==='undefined'?null:GHOnTourDecadesCatalog;}},
    {id:'On Tour: Modern Hits',key:'ghotmh',cover:'ghotmh.png',title:GAME_TITLES['On Tour: Modern Hits'],brand:'GUITAR HERO',device:'ds',section:'guitar-hero',get catalog(){return typeof GHOnTourModernHitsCatalog==='undefined'?null:GHOnTourModernHitsCatalog;}},
    {id:'GH V',key:'gh5',cover:'gh5.png?v=1.3.97-gh5-cover',title:GAME_TITLES['GH V'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'Warriors of Rock',key:'ghwor',cover:'ghwor.png',title:GAME_TITLES['Warriors of Rock'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'Band Hero',key:'band-hero',cover:'band-hero.png',title:GAME_TITLES['Band Hero'],brand:'BAND HERO',device:'console',section:'guitar-hero'},
    {id:'GH Live',key:'gh-live',cover:'gh-live.png',title:GAME_TITLES['GH Live'],brand:'GUITAR HERO',device:'console',section:'guitar-hero'},
    {id:'Rock Band',key:'rb',cover:'rb.png',title:GAME_TITLES['Rock Band'],brand:'ROCK BAND',device:'console',section:'rock-band',get catalog(){return typeof RockBandCatalog==='undefined'?null:RockBandCatalog;}},
    {id:'Rock Band 2',key:'rb2',cover:'rb2.png',title:GAME_TITLES['Rock Band 2'],brand:'ROCK BAND',device:'console',section:'rock-band',get catalog(){return typeof RockBand2Catalog==='undefined'?null:RockBand2Catalog;}},
    {id:'Rock Band 3',key:'rb3',cover:'rb3.png',title:GAME_TITLES['Rock Band 3'],brand:'ROCK BAND',device:'console',section:'rock-band',get catalog(){return typeof RockBand3Catalog==='undefined'?null:RockBand3Catalog;}},
    {id:'Rock Band 4',key:'rb4',cover:'rb4.png',title:GAME_TITLES['Rock Band 4'],brand:'ROCK BAND',device:'console',section:'rock-band',get catalog(){return typeof RockBand4Catalog==='undefined'?null:RockBand4Catalog;}}
  ];
  const GAME_SECTIONS=[
    {id:'guitar-hero',labelKey:'setlist.games.group.guitarHero',games:['GH I','GH II','GH 80s','GH III','World Tour','On Tour','On Tour: Decades','On Tour: Modern Hits','GH V','Warriors of Rock','Band Hero','GH Live']},
    {id:'rock-band',labelKey:'setlist.games.group.rockBand',games:['Rock Band','Rock Band 2','Rock Band 3','Rock Band 4']}
  ];
  function gameDef(id){return GAME_DEFS.find(def=>def.id===id)||null;}
  function gameBatchSize(id){return gameDef(id)?8:12;}
  function gameSongCount(id){
    const def=gameDef(id);
    if(def&&def.catalog)return def.catalog.entries.length;
    const count=typeof CatalogLoader==='undefined'?null:CatalogLoader.count(def?.key);
    if(count!==null)return count;
    if(id==='GH III')return gh3Entries.length;
    if(id==='World Tour')return wtEntries.length;
    if(id==='On Tour')return otEntries.length;
    if(id==='GH V')return gh5Entries.length;
    if(id==='Band Hero')return bandHeroEntries.length;
    if(id==='GH Live')return ghLiveEntries.length;
    if(id==='Warriors of Rock')return worEntries.length;
    if(id==='GH 80s')return gh80Entries.length;
    if(id==='GH II')return gh2Entries.length;
    if(id==='GH I')return gh1Entries.length;
    return history.filter(song=>song.game===id).length;
  }
  function refreshCatalogData(){
    const revision=typeof CatalogLoader==='undefined'?0:CatalogLoader.revision;
    if(renderedCatalogRevision===revision)return;
    renderedCatalogRevision=revision;
    if(typeof GH3Catalog!=='undefined')gh3Entries=GH3Catalog.entries;
    if(typeof GH1Catalog!=='undefined')gh1Entries=GH1Catalog.entries;
    if(typeof GH2Catalog!=='undefined')gh2Entries=GH2Catalog.entries;
    if(typeof GH80Catalog!=='undefined')gh80Entries=GH80Catalog.entries;
    if(typeof GHWorldTourCatalog!=='undefined')wtEntries=GHWorldTourCatalog.entries;
    if(typeof GH5Catalog!=='undefined')gh5Entries=GH5Catalog.entries;
    if(typeof BandHeroCatalog!=='undefined')bandHeroEntries=BandHeroCatalog.entries;
    if(typeof GHLiveCatalog!=='undefined')ghLiveEntries=GHLiveCatalog.entries;
    if(typeof GHWarriorsCatalog!=='undefined')worEntries=GHWarriorsCatalog.entries;
    if(typeof GHOnTourCatalog!=='undefined')otEntries=GHOnTourCatalog.entries;
    if(typeof QueenBandCatalog!=='undefined')curatedBandEntries.Queen=QueenBandCatalog.entries;
    if(typeof MetallicaBandCatalog!=='undefined')curatedBandEntries.Metallica=MetallicaBandCatalog.entries;
    if(typeof LinkinParkBandCatalog!=='undefined')curatedBandEntries['Linkin Park']=LinkinParkBandCatalog.entries;
    if(typeof BandChorusMatchesCatalog!=='undefined'&&bandChorusMatches!==BandChorusMatchesCatalog){
      bandChorusMatches=BandChorusMatchesCatalog;
      for(const [file,match] of Object.entries(bandChorusMatches))bandChorusByKey.set(bandKey(match.name||file),match);
    }
    bandImageIndex=null;bandStatsMap=null;localGenreChartsCache=null;
    const expanded=legacySongs.slice();
    function add(entries,game){
      for(const {title,artist} of entries)expanded.push(Object.freeze({title,artist,game}));
    }
    add(gh80Entries,'GH 80s');add(wtEntries.filter(entry=>entry.kind==='dlc'),'World Tour');add(otEntries,'On Tour');
    for(const def of GAME_DEFS)if(def.catalog)add(def.catalog.entries,def.id);
    add(gh5Entries,'GH V');add(worEntries,'Warriors of Rock');add(bandHeroEntries,'Band Hero');add(ghLiveEntries,'GH Live');
    const gamesSeen=new Set(expanded.map(song=>song.game+'|'+simpleKey(song.title)));
    for(const song of legacyExtras){
      const key=song.game+'|'+simpleKey(song.title);
      if(!gamesSeen.has(key)){gamesSeen.add(key);expanded.push(song);}
    }
    const bandsSeen=new Set(expanded.map(song=>song.artist+'|'+simpleKey(song.title)));
    for(const [artist,entries] of Object.entries(curatedBandEntries)){
      for(const {title} of entries){
        const key=artist+'|'+simpleKey(title);
        if(!bandsSeen.has(key)){bandsSeen.add(key);expanded.push(Object.freeze({title,artist,game:'Bandas'}));}
      }
    }
    history=expanded;
  }
  function makeGameCoverArt(def,large){
    const art=document.createElement('span');
    art.className='setlist-game-cover-art'+(large?' is-large':'');
    art.dataset.game=def.key;
    if(def.device==='ds')art.dataset.device='ds';
    const box=document.createElement('span');box.className='setlist-game-box';
    const face=document.createElement('span');face.className='setlist-game-face';
    const fallback=document.createElement('span');fallback.className='setlist-game-fallback';fallback.setAttribute('aria-hidden','true');
    const brand=document.createElement('span');brand.className='setlist-game-fallback-brand';brand.textContent=def.brand;
    const fallbackTitle=document.createElement('span');fallbackTitle.className='setlist-game-fallback-title';fallbackTitle.textContent=def.title;
    fallback.append(brand,fallbackTitle);
    const img=document.createElement('img');
    img.className='setlist-game-cover-img';
    img.alt='';
    img.decoding='async';
    if(!large)img.loading='lazy';
    img.addEventListener('load',()=>face.classList.add('is-cover-loaded'));
    img.addEventListener('error',()=>face.classList.add('is-cover-missing'));
    img.src='assets/covers/'+def.cover;
    if(img.complete){
      if(img.naturalWidth>0)face.classList.add('is-cover-loaded');
      else face.classList.add('is-cover-missing');
    }
    const shine=document.createElement('span');shine.className='setlist-game-cover-shine';shine.setAttribute('aria-hidden','true');
    face.append(fallback,img,shine);
    const spine=document.createElement('span');spine.className='setlist-game-spine';spine.setAttribute('aria-hidden','true');
    const spineText=document.createElement('span');spineText.className='setlist-game-spine-text';spineText.textContent=def.title;
    spine.append(spineText);
    box.append(spine,face);
    art.append(box);
    return art;
  }
  function makeGameCoverCard(def){
    const total=gameSongCount(def.id);
    const card=document.createElement('article');card.className='setlist-game-card';card.dataset.game=def.key;
    const button=document.createElement('button');button.type='button';button.className='setlist-game-cover';
    button.dataset.setlistGame=def.id;
    button.setAttribute('aria-pressed',String(def.id===game));
    button.setAttribute('aria-label',I18n.t('setlist.games.openGame',{game:def.title,n:total}));
    const meta=document.createElement('span');meta.className='setlist-game-cover-meta';
    const name=document.createElement('span');name.className='setlist-game-cover-name';name.textContent=def.title;
    const count=document.createElement('span');count.className='setlist-game-cover-count';count.textContent=I18n.t('setlist.games.songCount',{n:total});
    meta.append(name,count);
    const badge=document.createElement('span');badge.className='setlist-game-selected-badge';badge.setAttribute('aria-hidden','true');badge.textContent=I18n.t('setlist.games.selected');
    button.append(makeGameCoverArt(def,false),meta,badge);
    card.append(button);
    return card;
  }
  function gameScrollBehavior(){
    return typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
  }
  function gameCarouselStep(track){
    const card=track.querySelector('.setlist-game-card');
    const styles=typeof getComputedStyle==='function'?getComputedStyle(track):null;
    const gap=styles?parseFloat(styles.columnGap||styles.gap)||0:15;
    const width=card&&typeof card.getBoundingClientRect==='function'?card.getBoundingClientRect().width:150;
    const perView=Math.max(1,Math.floor((track.clientWidth+gap)/(width+gap)));
    // Avanza un bloque completo de tarjetas, nunca menos de una.
    return Math.max(width+gap,perView*(width+gap));
  }
  function setupGameCarousel(track,prev,next,isGuitarHero){
    const maxScroll=()=>Math.max(0,track.scrollWidth-track.clientWidth);
    const update=()=>{
      const max=maxScroll(),overflow=max>2;
      prev.hidden=!overflow;next.hidden=!overflow;
      prev.disabled=!overflow||track.scrollLeft<=1;
      next.disabled=!overflow||track.scrollLeft>=max-1;
    };
    prev.addEventListener('click',()=>track.scrollBy({left:-gameCarouselStep(track),behavior:isGuitarHero?'auto':gameScrollBehavior()}));
    next.addEventListener('click',()=>track.scrollBy({left:gameCarouselStep(track),behavior:isGuitarHero?'auto':gameScrollBehavior()}));
    track.addEventListener('scroll',update,{passive:true});
    if(isGuitarHero){
      let rightEdge;
      track.addEventListener('wheel',event=>{
        event.preventDefault();
        event.stopPropagation();
        const mode=event.deltaMode;
        const dominant=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
        const unit=mode===1?16:mode===2?track.clientWidth:1;
        const delta=dominant*unit;
        const current=track.scrollLeft;
        const max=maxScroll();
        const target=Math.min(max,Math.max(0,current+delta));
        if(Math.abs(target-current)<0.5)return;
        // At fractional zoom the browser can stop short of the rounded maximum.
        if(target===max&&rightEdge?.max===max&&rightEdge.position===current)return;
        track.scrollLeft=target;
        if(target===max)rightEdge={max,position:track.scrollLeft};
      },{passive:false});
    }
    gameCarousels.push({track,update});
    update();
    if(isGuitarHero)return;
    const schedule=typeof requestAnimationFrame==='function'?requestAnimationFrame:fn=>setTimeout(fn,0);
    schedule(()=>{
      // Deja visible el juego ya elegido al abrir la vista o cambiar de idioma.
      const selected=track.querySelector('.setlist-game-cover[aria-pressed="true"]');
      if(selected&&typeof selected.scrollIntoView==='function'){
        selected.scrollIntoView({inline:'nearest',block:'nearest',behavior:gameScrollBehavior()});
      }
      update();
    });
  }
  function renderGameShelf(){
    const shelf=$s('setlistGameChips');
    if(!shelf)return;
    gameCarousels=[];
    shelf.replaceChildren();
    if(tab!=='games')return;
    if(!gameCarouselResizeBound&&typeof window!=='undefined'&&typeof window.addEventListener==='function'){
      window.addEventListener('resize',()=>{for(const carousel of gameCarousels)carousel.update();},{passive:true});
      gameCarouselResizeBound=true;
    }
    for(const section of GAME_SECTIONS){
      const defs=section.games.map(gameDef).filter(Boolean);
      if(!defs.length)continue;
      const block=document.createElement('section');
      block.className='setlist-game-section';
      block.dataset.gameSection=section.id;
      const head=document.createElement('div');
      head.className='setlist-game-section-head';
      const heading=document.createElement('h3');
      heading.className='setlist-game-section-title';
      heading.textContent=I18n.t(section.labelKey);
      const nav=document.createElement('div');
      nav.className='setlist-game-nav';
      const prev=document.createElement('button');
      prev.type='button';prev.className='setlist-game-nav-btn';
      prev.setAttribute('aria-label',I18n.t('setlist.games.prev'));
      prev.textContent='\u2039';
      const next=document.createElement('button');
      next.type='button';next.className='setlist-game-nav-btn';
      next.setAttribute('aria-label',I18n.t('setlist.games.next'));
      next.textContent='\u203A';
      nav.append(prev,next);
      head.append(heading,nav);
      const track=document.createElement('div');
      track.className='setlist-game-grid';
      track.setAttribute('role','group');
      track.setAttribute('aria-label',I18n.t(section.labelKey));
      for(const def of defs)track.append(makeGameCoverCard(def));
      block.append(head,track);
      shelf.append(block);
      setupGameCarousel(track,prev,next,section.id==='guitar-hero');
    }
  }
  function renderGameShowcase(){
    const host=$s('setlistGameShowcase');
    if(!host)return;
    host.replaceChildren();
    if(tab!=='games'||shelfOnly){host.hidden=true;return;}
    const def=GAME_DEFS.find(gameDef=>gameDef.id===game);
    if(!def){host.hidden=true;return;}
    host.hidden=false;
    const total=gameSongCount(def.id);
    const shell=document.createElement('div');shell.className='setlist-game-showcase-card';
    const info=document.createElement('div');info.className='setlist-game-showcase-info';
    const eyebrow=document.createElement('span');eyebrow.className='eyebrow setlist-game-showcase-eyebrow';eyebrow.textContent=I18n.t('setlist.games.showcaseEyebrow');
    const title=document.createElement('h2');title.className='setlist-game-showcase-title';title.textContent=def.title;
    const count=document.createElement('p');count.className='setlist-game-showcase-count';count.textContent=I18n.t('setlist.games.songCount',{n:total});
    const actions=document.createElement('div');actions.className='setlist-game-showcase-actions';
    const all=document.createElement('button');all.type='button';all.className='small ghost setlist-game-showcase-all';all.textContent=I18n.t('setlist.games.all');
    all.addEventListener('click',()=>{
      shelfOnly=true;shelfExpanded=true;render();
      const shelf=$s('setlistGameChips');
      if(shelf&&typeof shelf.scrollIntoView==='function')shelf.scrollIntoView({behavior:'smooth',block:'start'});
    });
    const toggle=document.createElement('button');toggle.type='button';toggle.className='small ghost setlist-game-showcase-toggle';
    toggle.setAttribute('aria-expanded',String(shelfExpanded));
    toggle.textContent=shelfExpanded?I18n.t('setlist.games.hideShelf'):I18n.t('setlist.games.showShelf');
    toggle.addEventListener('click',()=>{shelfExpanded=!shelfExpanded;render();});
    actions.append(all,toggle);
    info.append(eyebrow,title,count,actions);
    shell.append(makeGameCoverArt(def,true),info);
    host.append(shell);
  }
  function render({pagination=false}={}){
    refreshCatalogData();
    const listHelp=$s('setlistListHelp');
    if(listHelp){ listHelp.hidden=true; listHelp.replaceChildren(); }
    const gamesTab=tab==='games',gameBrowse=gamesTab&&!shelfOnly;
    for(const [t,id] of [['games','setlistGames'],['bands','setlistBands'],['genres','setlistGenres'],['lists','setlistMyLists']])
      $s(id).setAttribute('aria-pressed',String(tab===t));
    $s('setlistGameChips').hidden=!gamesTab||(!shelfExpanded&&!shelfOnly);
    $s('setlistGameShowcase').hidden=!gameBrowse;
    $s('setlistGh3Chips').hidden=!gameBrowse||game!=='GH III';
    $s('setlistGh3Selector').hidden=!gameBrowse||game!=='GH III';
    $s('setlistGh80Chips').hidden=!gameBrowse||game!=='GH 80s';
    $s('setlistGh80Selector').hidden=!gameBrowse||game!=='GH 80s';
    $s('setlistOtParts').hidden=!gameBrowse||game!=='On Tour';
    $s('setlistOtSelectors').hidden=!gameBrowse||game!=='On Tour';
    $s('setlistGhotdParts').hidden=!gameBrowse||game!=='On Tour: Decades';
    $s('setlistGhotdSelector').hidden=!gameBrowse||game!=='On Tour: Decades';
    $s('setlistGhotmhParts').hidden=!gameBrowse||game!=='On Tour: Modern Hits';
    $s('setlistGhotmhSelector').hidden=!gameBrowse||game!=='On Tour: Modern Hits';
    $s('setlistRbParts').hidden=!gameBrowse||game!=='Rock Band';
    $s('setlistRbSelector').hidden=!gameBrowse||game!=='Rock Band';
    $s('setlistRb2Parts').hidden=!gameBrowse||game!=='Rock Band 2';
    $s('setlistRb2Selector').hidden=!gameBrowse||game!=='Rock Band 2';
    $s('setlistRb3Parts').hidden=!gameBrowse||game!=='Rock Band 3';
    $s('setlistRb3Selector').hidden=!gameBrowse||game!=='Rock Band 3';
    $s('setlistRb4Parts').hidden=!gameBrowse||game!=='Rock Band 4';
    $s('setlistRb4Selector').hidden=!gameBrowse||game!=='Rock Band 4';
    $s('setlistBandHeroParts').hidden=!gameBrowse||game!=='Band Hero';
    $s('setlistBandHeroSelector').hidden=!gameBrowse||game!=='Band Hero';
    $s('setlistGhLiveParts').hidden=!gameBrowse||game!=='GH Live';
    $s('setlistGhLiveSelector').hidden=!gameBrowse||game!=='GH Live';
    $s('setlistWorParts').hidden=!gameBrowse||game!=='Warriors of Rock';
    $s('setlistWorSelector').hidden=!gameBrowse||game!=='Warriors of Rock';
    $s('setlistGh5Parts').hidden=!gameBrowse||game!=='GH V';
    $s('setlistGh5Selector').hidden=!gameBrowse||game!=='GH V';
    $s('setlistWtChips').hidden=!gameBrowse||game!=='World Tour';
    $s('setlistWtVenueWrap').hidden=!gameBrowse||game!=='World Tour';
    $s('setlistGh1Chips').hidden=!gameBrowse||game!=='GH I';
    $s('setlistGh1Selector').hidden=!gameBrowse||game!=='GH I';
    $s('setlistGh2Chips').hidden=!gameBrowse||game!=='GH II';
    $s('setlistGh2Selector').hidden=!gameBrowse||game!=='GH II';
    $s('setlistLibraryTools').hidden=!gameBrowse&&tab!=='bands';
    $s('setlistBandDirectory').hidden=tab!=='bands'||!!band;
    $s('setlistBandChips').hidden=tab!=='bands'||!!band;
    $s('setlistBandProfile').hidden=tab!=='bands'||!band;
    $s('setlistBandAlbumChips').hidden=tab!=='bands'||!band||($s('setlistOnlyResolved').checked&&!curatedBandEntries[band]);
    $s('setlistGenrePanel').hidden=tab!=='genres';
    $s('setlistListChips').hidden=tab!=='lists';
    $s('setlistListTools').hidden=tab!=='lists';
    cards.classList.toggle('setlist-list-cards',tab==='lists');
    preserve();more.hidden=true;
    if(!pagination){
      moreFooter.style.paddingBottom='';
      renderGameShelf();
      renderGameShowcase();
    }
    if(gamesTab&&shelfOnly){
      setStatus(slMsg('setlist.games.pickStatus'));
      ReadyPlacement.place();buttons();return;
    }
    if(typeof CatalogLoader!=='undefined'&&!CatalogLoader.ready(tab,gameDef(game)?.key)){
      setStatus(slMsg('setlist.status.loadingCatalog'));
      ReadyPlacement.place();buttons();return;
    }
    if(tab==='games'||tab==='bands'){
      matchKnownCharts();
      if(tab==='games'&&game==='GH Live'){
        renderGhLive();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='Band Hero'){
        renderBandHero();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='Warriors of Rock'){
        renderWor();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='GH V'){
        renderGh5();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='On Tour'){
        renderOt();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='World Tour'){
        renderWt();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='GH 80s'){
        renderGh80();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='GH I'){
        renderGh1();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='GH III'){
        renderGh3();ReadyPlacement.place();buttons();return;
      }
      if(tab==='games'&&game==='GH II'){
        renderGh2();ReadyPlacement.place();buttons();return;
      }
      const catalogDef=gameDef(game);
      if(tab==='games'&&catalogDef&&catalogDef.catalog){
        renderCatalogGame(catalogDef);ReadyPlacement.place();buttons();return;
      }
      const phrase=normalized($s('setlistFilterText').value);
      const foundOnly=$s('setlistOnlyResolved').checked;
      if(tab==='bands'&&!band){
        const directory=renderBandChips();
        more.hidden=true;
        setStatus(slMsg('setlist.status.bands',{shown:directory.shown,n:directory.total}));
        ReadyPlacement.place();buttons();return;
      }
      if(tab==='bands'&&!foundOnly){
        renderLocalBand();ReadyPlacement.place();buttons();return;
      }
      if(tab==='bands'&&foundOnly&&curatedBandEntries[band]){
        renderCuratedBand(band);ReadyPlacement.place();buttons();return;
      }
      if(tab==='bands'){
        const items=bandEntries(band);
        renderBandProfileHeader(band,items,{songs:groupSongVersions(items).length,charts:items.length,
          albums:bandAlbumTotal(items)});
        const empty=document.createElement('p');empty.className='setlist-no-results';
        empty.textContent=I18n.t('setlist.noResults.noCuratedBand',{band});
        cards.append(empty);
        setStatus(slMsg('setlist.status.noCuratedBand',{band}));
        more.hidden=true;
        ReadyPlacement.place();buttons();return;
      }else{
        const filtered=history.filter(song=>{
          if(tab==='games'&&song.game!==game)return false;
          if(tab==='bands'&&band&&song.artist!==band)return false;
          if(phrase&&!normalized(song.title+' '+song.artist).includes(phrase))return false;
          return !foundOnly||legacyResolved.get(gameKey(song))?.kind==='ready';
        });
        for(const [index,song] of filtered.slice(0,visible).entries())cards.append(historicalRow(song,index+1));
        const confirmed=filtered.filter(song=>legacyResolved.get(gameKey(song))?.kind==='ready').length;
        setStatus(slMsg('setlist.status.history',{n:filtered.length,
          scope:()=>tab==='games'?game:band||I18n.t('setlist.all.bandsLower'),confirmed}));
        if(!filtered.length){const empty=document.createElement('p');empty.className='setlist-no-results';empty.textContent=I18n.t(foundOnly?'setlist.noResults.noChartsYet':'setlist.noResults.filter');cards.append(empty);}
        more.hidden=visible>=filtered.length;
      }
    }else if(tab==='genres'){
      renderGenreChips();
      const {category,sub}=currentGenre();
      const key=genreKey(category,sub);
      const label=()=>genreStatusLabel(category,sub);
      if(!genreData||genreData.key!==key){
        setStatus(slMsg('setlist.status.searchingGenre',{genre:label}));
      }else{
        const batch=genreBatch();
        for(const item of batch)cards.append(makeItem(item));
        if(genreData.deck.length){
          setStatus(slMsg('setlist.status.genreFound',{n:genreData.pool.size,genre:label}));
          const remaining=Math.max(0,genreData.deck.length-(genreData.cursor+GENRE_BATCH));
          more.textContent=I18n.t('setlist.genreMoreWithCount',{step:GENRE_BATCH,n:genreData.exhausted?remaining:Math.max(remaining,GENRE_BATCH)});
          more.hidden=genreData.exhausted&&genreData.cursor+GENRE_BATCH>=genreData.deck.length;
        }else if(genreData.loading){
          setStatus(slMsg('setlist.status.searchingGenre',{genre:label}));
        }else if(genreData.error){
          setStatus(genreData.error,true);
        }else{
          setStatus(slMsg('setlist.status.genreEmpty',{genre:label}));
        }
      }
    }else{
      const lists=Accounts.lists(),target=$s('setlistListChips'),listTools=$s('setlistListTools');target.replaceChildren();
      if(lists.length&&!lists.some(([id])=>id===listId))listId=lists[0][0];
      for(const [id,list] of lists){
        const favorites=list.builtin==='favorites';
        const btn=document.createElement('button');
        btn.className='setlist-chip setlist-list-chip'+(favorites?' is-favorites':'');
        btn.type='button';btn.dataset.listId=id;
        const name=document.createElement('span');name.className='setlist-list-chip-name';
        if(favorites){
          const star=document.createElement('span');star.className='setlist-list-chip-star';
          star.setAttribute('aria-hidden','true');star.textContent='★';name.append(star);
        }
        name.append(displaySongText(list.title)||I18n.t('setlist.list.untitled'));
        const count=document.createElement('span');count.className='setlist-list-chip-count';
        count.textContent=String(Object.keys(list.songs||{}).length);count.setAttribute('aria-hidden','true');
        btn.append(name,count);btn.title=I18n.t('setlist.list.chipTitle',{name:name.textContent,count:count.textContent});
        btn.setAttribute('aria-pressed',String(id===listId));
        btn.addEventListener('click',()=>{listId=id;listFilter='';const field=$s('setlistListFilter');if(field)field.value='';render();});
        target.append(btn);
      }
      listTools.hidden=tab!=='lists'||!lists.length;
      if(!lists.length){
        listFilter='';if($s('setlistListFilter'))$s('setlistListFilter').value='';
        setStatus(slMsg('setlist.status.noLists'));
      }else{
        const list=Accounts.getList(listId),title=displaySongText(list?.title)||I18n.t('setlist.list.myList');
        const allSongs=Object.values(list?.songs||{}).filter(item=>/^[a-f0-9]{32}$/i.test(item?.md5||''));
        const phrase=normalized(listFilter);
        const songs=phrase?allSongs.filter(item=>normalized((item.name||'')+' '+(item.artist||'')).includes(phrase)):allSongs;
        for(const item of songs)cards.append(makeItem(listItemWithArt(item)));
        resolveListArt(allSongs,listId);
        if(!allSongs.length)setStatus(slMsg(list?.builtin==='favorites'?'setlist.status.favoritesEmpty':'setlist.status.listEmpty'));
        else if(!songs.length){
          setStatus(slMsg('setlist.status.listNoMatch',{n:allSongs.length,title,phrase:listFilter}));
          const empty=document.createElement('p');empty.className='setlist-no-results';
          empty.textContent=I18n.t('setlist.noResults.filter');cards.append(empty);
        }else setStatus(slMsg('setlist.status.list',{shown:songs.length,n:allSongs.length,title,
          filterActive:()=>phrase?I18n.t('setlist.status.listFilterActive'):''}));
      }
    }
    ReadyPlacement.place();buttons();
  }
  async function loadMore(){
    if(busy)return;
    if(tab==='games'||tab==='bands'){
      const scrollRoot=document.scrollingElement;
      const top=scrollRoot?.scrollTop;
      visible+=tab==='games'&&gameDef(game)?8:12;
      render({pagination:true});
      if(!scrollRoot)return;
      // The last page can hide the button without adding another grid row.
      const maxTop=scrollRoot.scrollHeight-scrollRoot.clientHeight;
      if(more.hidden&&top>maxTop)moreFooter.style.paddingBottom=`${Math.ceil(top-maxTop)}px`;
      // Restore the viewport without inheriting the page's smooth scrolling.
      scrollRoot.scrollTo({top,behavior:'instant'});
      return;
    }
    if(tab!=='genres'||cooldown())return;
    const {category,sub}=currentGenre();
    if(!genreData||genreData.key!==genreKey(category,sub))return;
    genreData.cursor+=GENRE_BATCH;
    if(genreData.cursor+GENRE_BATCH<=genreData.deck.length||genreData.exhausted){render();return;}
    void loadGenre('more');
  }
  function selectTab(next){
    if(next==='genres'&&cooldown()&&tab!=='genres')return;
    if(tab!==next){
      $s('setlistFilterText').value='';
      listFilter='';const field=$s('setlistListFilter');if(field)field.value='';
      // Al volver a Juegos se retoma la ficha del juego elegido en vez de la
      // vista de estantería completa que quedó de la última visita.
      if(next==='games'){shelfOnly=false;shelfExpanded=true;}
    }
    tab=next;visible=next==='genres'||(next==='games'&&gameDef(game))?8:12;
    openCatalogView(next==='genres');
  }
  // I18n.apply() pinta el markup estático antes de avisar: reconstruimos aquí
  // el texto generado por JS conservando pestaña, filtros, búsqueda y estado.
  function applyI18nSetlist(){
    const savedSpec=statusSpec,savedError=statusError;
    if(state.screen==='setlist'){
      try{render();}finally{statusSpec=savedSpec;statusError=savedError;paintStatus();}
    }else paintStatus();
  }
  I18n.onChange(applyI18nSetlist);
  if(typeof Accounts!=='undefined'&&typeof Accounts.subscribeListsChanged==='function')Accounts.subscribeListsChanged(()=>{if(tab==='lists')render();});
  let catalogViewRequest=0;
  function openCatalogView(enterGenre=false){
    const request=++catalogViewRequest,key=gameDef(game)?.key;
    render();
    if((tab==='games'&&shelfOnly)||typeof CatalogLoader==='undefined'||CatalogLoader.ready(tab,key)){
      if(enterGenre)enterGenres();
      return;
    }
    CatalogLoader.loadView(tab,key).then(()=>{
      if(request!==catalogViewRequest||state.screen!=='setlist')return;
      render();
      if(enterGenre)enterGenres();
    },()=>{
      if(request===catalogViewRequest&&state.screen==='setlist')setStatus(slMsg('setlist.status.catalogLoadFailed'),true);
    });
  }
  function open(){openCatalogView(tab==='genres'&&!genreData);}
  for(const [id,name] of [['setlistGames','games'],['setlistBands','bands'],['setlistGenres','genres'],['setlistMyLists','lists']])
    $s(id).addEventListener('click',()=>selectTab(name));
  $s('setlistGameChips').addEventListener('click',event=>{
    const target=event.target&&typeof event.target.closest==='function'?event.target.closest('button[data-setlist-game]'):null;
    if(!target||!target.dataset.setlistGame)return;
    game=target.dataset.setlistGame;shelfOnly=false;shelfExpanded=true;
    $s('setlistFilterText').value='';visible=8;openCatalogView();
  });
  $s('setlistGenreReroll').addEventListener('click',rerollGenre);
  $s('setlistGh3Venue').addEventListener('change',()=>{gh3Venue=$s('setlistGh3Venue').value;visible=8;render();});
  $s('setlistGh2Venue').addEventListener('change',()=>{gh2Venue=$s('setlistGh2Venue').value;visible=8;render();});
  $s('setlistGh1Venue').addEventListener('change',()=>{gh1Venue=$s('setlistGh1Venue').value;visible=8;render();});
  $s('setlistGh80Venue').addEventListener('change',()=>{gh80Venue=$s('setlistGh80Venue').value;visible=8;render();});
  $s('setlistBandHeroVenue').addEventListener('change',()=>{bandHeroVenue=$s('setlistBandHeroVenue').value;visible=8;render();});
  $s('setlistGhLiveGroup').addEventListener('change',()=>{ghLiveGroup=$s('setlistGhLiveGroup').value;visible=8;render();});
  $s('setlistWorGroup').addEventListener('change',()=>{worGroup=$s('setlistWorGroup').value;visible=8;render();});
  $s('setlistGh5Group').addEventListener('change',()=>{gh5Group=$s('setlistGh5Group').value;visible=8;render();});
  $s('setlistOtRegion').addEventListener('change',()=>{otRegion=$s('setlistOtRegion').value;otTier='todos';visible=8;render();});
  $s('setlistOtTier').addEventListener('change',()=>{otTier=$s('setlistOtTier').value;visible=8;render();});
  for(const [key,config] of Object.entries(CATALOG_FILTERS))
    $s(config.selectId).addEventListener('change',()=>{catalogTiers[key]=$s(config.selectId).value;visible=8;render();});
  $s('setlistWtVenue').addEventListener('change',()=>{wtGroup=$s('setlistWtVenue').value;visible=8;render();});
  $s('setlistFilterText').addEventListener('input',()=>{visible=tab==='games'&&gameDef(game)?8:12;render();});
  $s('setlistListFilter').addEventListener('input',()=>{listFilter=$s('setlistListFilter').value;render();});
  $s('setlistBandSort').addEventListener('change',()=>{
    bandSort=$s('setlistBandSort').value==='az'?'az':'songs';
    visible=12;render();
  });
  $s('setlistBandBack').addEventListener('click',()=>selectBand(''));
  $s('setlistOnlyResolved').addEventListener('change',()=>{visible=tab==='games'&&gameDef(game)?8:12;render();});
  more.addEventListener('click',()=>{void loadMore();});
  new MutationObserver(()=>{if(state.screen==='setlist')render();})
    .observe($s('accountModal'),{attributes:true,attributeFilter:['hidden']});
  return Object.freeze({open,refreshLoadedMetadata,refreshAccount:()=>{if(state.screen==='setlist')render();},genreCatalog});
})();
