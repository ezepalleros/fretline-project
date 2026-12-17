'use strict';
// FRETLINE · midi-parser.js — classic script, shared global lexical scope.
  // ========================= MIDI CHART PARSER =========================
  // Standard MIDI files (SMF 0/1, PPQN). Extract all four guitar tiers
  // from PART GUITAR / T1 GEMS, then produce the exact note model used by
  // .chart and the existing game. MIDI is chart data, not browser MIDI playback.
  // The C++ reference's enhanced-opens and Phase Shift open-phrase conventions
  // are supported; HOPO/tap/star-power modifiers remain gameplay extensions.
  class MidiCursor {
    constructor(buffer){this.bytes=new Uint8Array(buffer);this.pos=0;this.end=this.bytes.length;}
    take(n,end=this.end){
      if(!Number.isSafeInteger(n)||n<0||this.pos>end||n>end-this.pos)
        throw new Error('Malformed MIDI: truncated or out-of-bounds data.');
      const at=this.pos;this.pos+=n;return at;
    }
    byte(end){return this.bytes[this.take(1,end)];}
    be16(end){return (this.byte(end)<<8)|this.byte(end);}
    be32(end){return (this.byte(end)*0x1000000)+(this.byte(end)<<16)+(this.byte(end)<<8)+this.byte(end);}
    text(length,end){const i=this.take(length,end);return new TextDecoder('utf-8').decode(this.bytes.subarray(i,i+length));}
    vlq(end){
      let value=0;
      for(let i=0;i<4;i++){
        const b=this.byte(end);value=(value<<7)|(b&127);
        if(!(b&128))return value;
      }
      throw new Error('Malformed MIDI: variable-length integer longer than 4 bytes.');
    }
  }

  function readMidi(buffer,meta={}){
    const MAX_MIDI_BYTES=64*1024*1024,MAX_MIDI_EVENTS=3000000,MAX_MIDI_NOTES=1000000;
    if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<14||buffer.byteLength>MAX_MIDI_BYTES)
      throw new Error('Invalid MIDI file (empty or over 64 MiB).');
    const c=new MidiCursor(buffer);
    if(c.text(4)!=='MThd')throw new Error('Invalid MIDI: missing MThd header.');
    const headerLength=c.be32();
    if(headerLength<6||headerLength>c.end-c.pos)throw new Error('Malformed MIDI header length.');
    const format=c.be16(),trackCount=c.be16(),resolution=c.be16();
    if(format>1)throw new Error('Unsupported MIDI format: only SMF type 0 and 1 are supported.');
    if(!trackCount||trackCount>1024||(format===0&&trackCount!==1))
      throw new Error('Invalid MIDI track count.');
    if(!resolution||(resolution&0x8000))
      throw new Error('Unsupported MIDI timing: expected PPQN, not SMPTE.');
    c.take(headerLength-6);

    const rawTempos=[],signatures=[];
    const rawByDifficulty=Object.fromEntries(DIFFICULTIES.map(d=>[d,[]]));
    const openByDifficulty=Object.fromEntries(DIFFICULTIES.map(d=>[d,[]]));
    const starByDifficulty=Object.fromEntries(DIFFICULTIES.map(d=>[d,[]]));
    let totalGuitarNotes=0;
    let events=0,hasGuitarTrack=false;
    for(let tr=0;tr<trackCount;tr++){
      if(c.text(4)!=='MTrk')throw new Error(`Malformed MIDI: missing MTrk chunk for track ${tr+1}.`);
      const length=c.be32(),end=c.pos+length;
      if(end>c.end)throw new Error('Malformed MIDI: track length exceeds file.');
      let tick=0,running=0,trackName='',enhancedOpens=false;
      const active=new Map(),notes=[],sysex=[];
      while(c.pos<end){
        if(++events>MAX_MIDI_EVENTS)throw new Error('MIDI has too many events to load safely.');
        tick+=c.vlq(end);
        if(!Number.isSafeInteger(tick)||tick>2**40)throw new Error('MIDI tick overflow.');
        const b=c.byte(end);let status=b,first=-1;
        if(b<128){
          if(!running)throw new Error('Malformed MIDI: running status is missing.');
          status=running;first=b;
        }else if(b<240)running=b;

        if(status===0xff){
          const type=c.byte(end),size=c.vlq(end),at=c.take(size,end);
          if(type===0x03)trackName=new TextDecoder('utf-8').decode(c.bytes.subarray(at,at+size)).trim().replace(/\0/g,'');
          if(type===0x51){
            if(size!==3)throw new Error('Malformed MIDI: tempo event must have 3 bytes.');
            const us=(c.bytes[at]<<16)|(c.bytes[at+1]<<8)|c.bytes[at+2];
            if(!us)throw new Error('Malformed MIDI: zero microseconds per beat.');
            rawTempos.push({tick,bpm:60000000/us});
          }
          if(type===0x58){
            if(size!==4)throw new Error('Malformed MIDI: time signature must have 4 bytes.');
            const numerator=c.bytes[at],exponent=c.bytes[at+1];
            if(!numerator||exponent>7)throw new Error('Malformed MIDI time signature.');
            signatures.push({tick,numerator,denominator:2**exponent});
          }
          if(type>=1&&type<=15){
            const text=new TextDecoder('utf-8').decode(c.bytes.subarray(at,at+size)).trim();
            if(text==='[ENHANCED_OPENS]'||text==='ENHANCED_OPENS')enhancedOpens=true;
          }
          if(type===0x2f)break; // End of track; unused padding is skipped below.
          continue;
        }
        if(status===0xf0||status===0xf7){
          const size=c.vlq(end),at=c.take(size,end);
          // Phase Shift SysEx: 'PS', 0, 0, difficulty (0=Easy … 3=Expert),
          // modifier (1 = open notes), active (0/1).
          if(size>=7&&c.bytes[at]===80&&c.bytes[at+1]===83&&
             c.bytes[at+2]===0&&c.bytes[at+3]===0){
            const difficulty=c.bytes[at+4],type=c.bytes[at+5],value=c.bytes[at+6];
            if((difficulty<=3||difficulty===255)&&type===1&&(value===0||value===1))
              sysex.push({tick,difficulty,value});
          }
          continue;
        }
        if(status>=0xf0)throw new Error(`Unsupported MIDI system event 0x${status.toString(16)}.`);
        const kind=status>>4,a=first>=0?first:c.byte(end);
        const v=kind===0xc||kind===0xd?0:c.byte(end);
        if(a>127||v>127)throw new Error('Malformed MIDI: invalid channel data byte.');
        const id=((status&15)<<8)|a; // Channel and pitch, not pitch alone.
        if(kind===9&&v>0){
          if(active.has(id))throw new Error('Malformed MIDI: overlapping note-on for the same channel and pitch.');
          active.set(id,tick);
        }else if(kind===8||(kind===9&&v===0)){
          if(active.has(id)){
            notes.push({tick:active.get(id),endTick:tick,pitch:a});
            active.delete(id);
          }
        }
      }
      c.pos=end;
      // Only these names describe standard five-fret lead guitar. Do not
      // accidentally interpret drums, keys, or arbitrary musical MIDI as notes.
      const isGuitar=trackName==='PART GUITAR'||trackName==='T1 GEMS';
      if(!isGuitar)continue;
      hasGuitarTrack=true;
      if(active.size)throw new Error('Malformed MIDI: unclosed notes in '+trackName+'.');
      // The source selects MIDI pitch 116 for star phrases when present,
      // otherwise legacy pitch 103. Optional ini multiplier_note overrides it.
      const preferred=Number(meta.multiplier_note??meta.star_power_note);
      const phrasePitch=Number.isSafeInteger(preferred)&&preferred>0&&preferred<=127
        ?preferred:(notes.some(n=>n.pitch===116)?116:103);
      for(const phrase of notes){
        if(phrase.pitch===phrasePitch){
          for(const difficulty of DIFFICULTIES)
            starByDifficulty[difficulty].push({start:phrase.tick,end:phrase.endTick});
        }
      }
      for(const note of notes){
        for(let d=0;d<DIFFICULTIES.length;d++){
          const base=60+d*12, difficulty=DIFFICULTIES[d];
          if((note.pitch>=base&&note.pitch<=base+4)||(note.pitch===base-1&&enhancedOpens)){
            rawByDifficulty[difficulty].push({...note,lane:note.pitch===base-1?5:note.pitch-base});
            if(++totalGuitarNotes>MAX_MIDI_NOTES)throw new Error('MIDI has too many guitar notes.');
          }
        }
      }
      // Each difficulty has its own PS open-note phrases; 255 marks all tiers.
      sysex.sort((a,b)=>a.tick-b.tick);
      for(let d=0;d<DIFFICULTIES.length;d++){
        let opened=null;
        for(const marker of sysex){
          if(marker.difficulty!==d&&marker.difficulty!==255)continue;
          if(marker.value===1){if(opened===null)opened=marker.tick;}
          else if(opened!==null){openByDifficulty[DIFFICULTIES[d]].push({start:opened,end:marker.tick});opened=null;}
        }
        if(opened!==null)throw new Error(`Malformed MIDI: unclosed ${DIFFICULTIES[d]} open-note phrase.`);
      }
    }
    if(!hasGuitarTrack)throw new Error('No PART GUITAR or T1 GEMS track in this MIDI. Only five-fret lead guitar is supported.');
    // All four difficulty tiers share one tempo map and one audio timeline.
    const tempo=buildTempoMap(rawTempos,resolution),tracks={};
    const customCutoff=Number(meta.sustain_cutoff_threshold);
    const cutoff=meta.sustain_cutoff_threshold!==undefined && Number.isSafeInteger(customCutoff) && customCutoff>=0
      ?customCutoff:Math.floor(resolution/3);
    for(const difficulty of DIFFICULTIES){
      if(rawByDifficulty[difficulty].length)
        tracks[difficulty]=guitarNotes(rawByDifficulty[difficulty],tempo,{
          cutoff,openPhrases:openByDifficulty[difficulty],starPhrases:starByDifficulty[difficulty]
        });
    }
    // MIDI has no [Song] Offset: note times come straight from the tempo map.
    // A song.ini delay, when present, is resolved once by resolveSongOffset().
    return finishGuitarTracks({resolution,offsetSec:0,signatures,tempo,header:{},format:'MIDI'},tracks);
  }
