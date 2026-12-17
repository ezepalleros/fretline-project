'use strict';
// FRETLINE · Guitar Hero Legacy: curated *on-disc songs*, not a charter-name
// heuristic. This list covers a deliberately selected subset of GH II, GH III,
// World Tour and Warriors of Rock. Extend only after checking the setlist.
// Sources:
// https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_II
// https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_III:_Legends_of_Rock
// https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero_World_Tour
// https://en.wikipedia.org/wiki/List_of_songs_in_Guitar_Hero:_Warriors_of_Rock
// We exclude tutorials, tests, boss battles and DLC; 'appeared in GH' does
// NOT mean a specific Chorus chart is an original game chart.
const GH_LEGACY_SONGS=(()=>{
  const sources={
    'GH II':`
Bad Reputation|Thin Lizzy
Beast and the Harlot|Avenged Sevenfold
Billion Dollar Babies|Alice Cooper
Can't You Hear Me Knockin'|The Rolling Stones
Carry Me Home|The Living End
Carry On Wayward Son|Kansas
Cherry Pie|Warrant
Crazy on You|Heart
Dead!|My Chemical Romance
Free Bird|Lynyrd Skynyrd
Freya|The Sword
Girlfriend|Matthew Sweet
Hangar 18|Megadeth
Heart-Shaped Box|Nirvana
Hush|Deep Purple
Institutionalized|Suicidal Tendencies
Jessica|The Allman Brothers Band
John the Fisherman|Primus
Killing in the Name|Rage Against the Machine
Laid to Rest|Lamb of God
Last Child|Aerosmith
Life Wasted|Pearl Jam
Madhouse|Anthrax
Message in a Bottle|The Police
Misirlou|Dick Dale
Monkey Wrench|Foo Fighters
Mother|Danzig
Possum Kingdom|Toadies
Psychobilly Freakout|Reverend Horton Heat
Rock and Roll Hoochie Koo|Rick Derringer
Rock This Town|Stray Cats
Salvation|Rancid
Search and Destroy|Iggy Pop and the Stooges
Shout at the Devil|Mötley Crüe
Stop|Jane's Addiction
Strutter|Kiss
Surrender|Cheap Trick
Sweet Child O' Mine|Guns N' Roses
Tattooed Love Boys|The Pretenders
Them Bones|Alice in Chains
Tonight I'm Gonna Rock You Tonight|Spinal Tap
Trippin' on a Hole in a Paper Heart|Stone Temple Pilots
The Trooper|Iron Maiden
War Pigs|Black Sabbath
Who Was in My Room Last Night?|The Butthole Surfers
Woman|Wolfmother
You Really Got Me|Van Halen
YYZ|Rush`,
    'GH III':`
3's & 7's|Queens of the Stone Age
Anarchy in the U.K.|Sex Pistols
Barracuda|Heart
Before I Forget|Slipknot
Black Magic Woman|Santana
Black Sunshine|White Zombie
Bulls on Parade|Rage Against the Machine
Cherub Rock|The Smashing Pumpkins
Cities on Flame with Rock and Roll|Blue Öyster Cult
Cliffs of Dover|Eric Johnson
Cult of Personality|Living Colour
Even Flow|Pearl Jam
Helicopter|Bloc Party
Hit Me with Your Best Shot|Pat Benatar
Holiday in Cambodia|Dead Kennedys
Knights of Cydonia|Muse
Kool Thing|Sonic Youth
La Grange|ZZ Top
Lay Down|Priestess
The Metal|Tenacious D
Miss Murder|AFI
Mississippi Queen|Mountain
Monsters|Matchbook Romance
My Name Is Jonas|Weezer
The Number of the Beast|Iron Maiden
One|Metallica
Paint It Black|The Rolling Stones
Paranoid|Black Sabbath
Pride and Joy|Stevie Ray Vaughan
Raining Blood|Slayer
Reptilia|The Strokes
Rock and Roll All Nite|Kiss
Rock You Like a Hurricane|Scorpions
Sabotage|Beastie Boys
Same Old Song and Dance|Aerosmith
School's Out|Alice Cooper
The Seeker|The Who
Slow Ride|Foghat
Story of My Life|Social Distortion
Sunshine of Your Love|Cream
Talk Dirty to Me|Poison
Through the Fire and Flames|DragonForce
Welcome to the Jungle|Guns N' Roses
When You Were Young|The Killers`,
    'World Tour':`
About a Girl|Nirvana
Aggro|The Enemy
American Woman|The Guess Who
Antisocial|Trust
Are You Gonna Go My Way|Lenny Kravitz
Assassin|Muse
B.Y.O.B.|System of a Down
Band on the Run|Wings
Beat It|Michael Jackson
Beautiful Disaster|311
Crazy Train|Ozzy Osbourne
Dammit|Blink-182
Do It Again|Steely Dan
Escuela de Calor|Radio Futura
Everlong|Foo Fighters
Eye of the Tiger|Survivor
Feel the Pain|Dinosaur Jr.
Float On|Modest Mouse
Freak on a Leash|Korn
Go Your Own Way|Fleetwood Mac
Heartbreaker|Pat Benatar
Hey Man Nice Shot|Filter
Hot for Teacher|Van Halen
Hotel California|Eagles
The Joker|Steve Miller Band
The Kill|Thirty Seconds to Mars
La Bamba|Los Lobos
Lazy Eye|Silversun Pickups
Livin' on a Prayer|Bon Jovi
Love Me Two Times|The Doors
Love Removal Machine|The Cult
Love Spreads|The Stone Roses
The Middle|Jimmy Eat World
Misery Business|Paramore
Monsoon|Tokio Hotel
Mountain Song|Jane's Addiction
Mr. Crowley|Ozzy Osbourne
Never Too Late|The Answer
No Sleep Till Brooklyn|Beastie Boys`,
    'Warriors of Rock':`
Again|Flyleaf
Aqualung|Jethro Tull
Bat Country|Avenged Sevenfold
Been Caught Stealing|Jane's Addiction
Black Rain|Soundgarden
Bleed It Out|Linkin Park
Bloodlines|Dethklok
Bodies|Drowning Pool
Bohemian Rhapsody|Queen
Burn|Deep Purple
Burnin' for You|Blue Öyster Cult
Calling|Strung Out
Chemical Warfare|Slayer
Cherry Bomb|The Runaways
Children of the Grave|Black Sabbath
Cryin'|Aerosmith
Dance, Dance|Fall Out Boy
Dancing Through Sunday|AFI
Fascination Street|The Cure
The Feel Good Drag|Anberlin
Feels Like the First Time|Foreigner
Fortunate Son|Creedence Clearwater Revival
Free Ride|The Edgar Winter Group
Fury of the Storm|DragonForce
Get Free|The Vines
Graduate|Third Eye Blind
Hard to See|Five Finger Death Punch
Holy Wars... The Punishment Due|Megadeth
No More Mr. Nice Guy|Alice Cooper
Psychosocial|Slipknot
Renegade|Styx
Seven Nation Army|The White Stripes
Sudden Death|Megadeth
This Day We Fight!|Megadeth
Tick Tick Boom|The Hives
Ties That Bind|Alter Bridge
Uprising|Muse
Waidmanns Heil|Rammstein
We're Not Gonna Take It|Twisted Sister`
  };
  const all=[];
  for(const [game,lines] of Object.entries(sources)){
    for(const line of lines.trim().split('\n')){
      const index=line.indexOf('|');
      if(index<1)continue;
      all.push(Object.freeze({title:line.slice(0,index).trim(),artist:line.slice(index+1).trim(),game}));
    }
  }
  return Object.freeze(all);
})();
const MultiGhLegacy=(()=>{
  // Require a real title+artist pairing. Treat punctuation and diacritics as
  // cosmetic, not arbitrary substrings (e.g. 'Guitar Battle' != a song).
  const normalize=value=>String(value||'').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ')
    .replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  const artistKey=value=>normalize(value).replace(/^the /,'').replace(/ and /g,' ');
  const titleKey=value=>normalize(value);
  const trustedCover=/^(?:wavegroup(?: sound)?|wave group(?: sound)?|as made famous by .+?)$/i;
  const originalChart=/neversoft|harmonix|wavegroup|wave group|redoctane/i;
  const banned=/(?:^|\b)(?:basic \d+ durations?|tutorial|practice mode|fret test|chart test|guitar battle|boss battle|demo chart|training exercise)(?:\b|$)/i;
  const unique=new Map();
  for(const song of GH_LEGACY_SONGS){
    const key=`${titleKey(song.title)}|${artistKey(song.artist)}`;
    if(!unique.has(key))unique.set(key,song);
  }
  const songs=Object.freeze([...unique.values()]);
  const byTitle=new Map();
  for(const song of songs){
    const key=titleKey(song.title);
    if(!byTitle.has(key))byTitle.set(key,[]);
    byTitle.get(key).push(song);
  }
  function find(chart){
    if(!chart||banned.test(chart.name||chart.title||''))return null;
    const title=titleKey(chart.name||chart.title), artist=artistKey(chart.artist);
    // A handful of confirmed entries have a different song metadata artist
    // because Guitar Hero used a WaveGroup cover of the original recording.
    const matches=byTitle.get(title)||[];
    return matches.find(song=>artist===artistKey(song.artist)||
      (trustedCover.test(String(chart.artist||'').trim())&&originalChart.test(chart.charter||'')))||null;
  }
  function key(chart){
    const song=find(chart);
    if(!song)return '';
    // Firebase keys cannot contain . $ # [ ] /. Compact deterministic hash.
    const src=`${titleKey(song.title)}|${artistKey(song.artist)}`;
    let hash=2166136261;
    for(const char of src){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}
    return 'gh_'+(hash>>>0).toString(16).padStart(8,'0');
  }
  const rank=chart=>originalChart.test(chart.charter||'')?2:1;
  return Object.freeze({songs,find,key,rank});
})();
