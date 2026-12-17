'use strict';
// FRETLINE · sng-reader.js — classic script, shared global lexical scope.
  // ========================= SNG PACKAGE READER =========================
  // SNG v1: 6-byte magic, LE uint32 version, 16-byte XOR mask; then metadata,
  // file index and file data (each prefixed by an LE uint64 byte length).
  // contentsIndex is an absolute byte offset from the start of the .sng.
  class SngCursor {
    constructor(buffer){this.data=new Uint8Array(buffer);this.view=new DataView(buffer);this.pos=0;}
    take(n,end=this.data.length){
      if(!Number.isSafeInteger(n)||n<0||this.pos>end||n>end-this.pos)throw new Error('Malformed .sng: truncated or out-of-bounds field.');
      const at=this.pos;this.pos+=n;return at;
    }
    u8(end){return this.view.getUint8(this.take(1,end));}
    u32(end){return this.view.getUint32(this.take(4,end),true);}
    i32(end){return this.view.getInt32(this.take(4,end),true);}
    u64(end){
      const at=this.take(8,end),n=this.view.getBigUint64(at,true);
      if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Malformed .sng: unsafe 64-bit length or offset.');
      return Number(n);
    }
    text(size,end){
      const at=this.take(size,end);
      try{return new TextDecoder('utf-8',{fatal:true}).decode(this.data.subarray(at,at+size));}
      catch(_){throw new Error('Malformed .sng: invalid UTF-8 string.');}
    }
    section(label,max){
      const size=this.u64();
      if(size<8||size>max||size>this.data.length-this.pos)throw new Error(`Malformed .sng: invalid ${label} section length.`);
      return this.pos+size;
    }
  }

  function validSngPath(name){
    if(!name||name.length>255||name.startsWith('/')||name.endsWith('/')||name.includes('\\'))return false;
    const segments=name.split('/');
    if(segments.length>8)return false;
    return segments.every(segment=>
      segment.length>0 && segment!=='.' && !segment.includes('..') &&
      !/[<>:"|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(segment) &&
      !/[. ]$/.test(segment) &&
      !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(segment)
    );
  }

  // Archivos del paquete que el juego usa. Todo lo demás (videos, previews, crowd,
  // desconocidos) se descarta.
  function sngKeepPath(path){
    const base=path.split('/').pop().toLowerCase();
    return /^(album|cover|folder|albumart)\.(jpg|jpeg|png|webp)$/i.test(base)||
      base.endsWith('.chart')||base.endsWith('.mid')||base==='song.ini'||
      (/^(song|guitar|bass|rhythm|keys|drums(?:_[1-4])?|vocals(?:_[12])?)\.(ogg|opus|mp3|wav)$/.test(base));
  }
  function sngSkipBigCover(entry){
    return /^(album|cover|folder|albumart)\.(jpg|jpeg|png|webp)$/i.test(entry.path.split('/').pop())&&entry.size>2*1024*1024;
  }

  // Reductor en streaming: recibe el .sng por partes (descarga) y conserva SOLO los
  // archivos que el juego usa, reescribiendo un .sng válido más chico. Así un paquete
  // de cientos de MB por un video no necesita caber en memoria ni supera el límite.
  // La máscara XOR es local a cada archivo, por lo que los bytes se copian sin cambios.
  function createSngReducer(){
    const U64=n=>{const b=new Uint8Array(8);new DataView(b.buffer).setBigUint64(0,BigInt(n),true);return b;};
    let acc=new Uint8Array(0),header=null,out=null,received=0;
    function readU64(view,at){
      const n=view.getBigUint64(at,true);
      if(n>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Malformed .sng: unsafe 64-bit length or offset.');
      return Number(n);
    }
    function tryParseHeader(){
      if(acc.length<34)return null;
      const view=new DataView(acc.buffer,acc.byteOffset,acc.length);
      if(String.fromCharCode(...acc.subarray(0,6))!=='SNGPKG')throw new Error('Not an SNGPKG package: incorrect magic bytes.');
      const version=view.getUint32(6,true);
      if(version!==1)throw new Error(`Unsupported .sng version ${version}; this reader supports version 1.`);
      const metaLen=readU64(view,26);
      if(metaLen<8||metaLen>2*1024*1024)throw new Error('Malformed .sng: invalid metadata section length.');
      const indexAt=34+metaLen;
      if(acc.length<indexAt+8)return null;
      const indexLen=readU64(view,indexAt);
      if(indexLen<8||indexLen>4*1024*1024)throw new Error('Malformed .sng: invalid file index section length.');
      const dataLenAt=indexAt+8+indexLen;
      if(acc.length<dataLenAt+8)return null;
      const dataLength=readU64(view,dataLenAt),dataStart=dataLenAt+8,dataEnd=dataStart+dataLength;
      if(dataLength>MAX_SNG_DOWNLOAD_BYTES)throw new Error('Package is larger than the 1 GiB download limit.');
      // Índice de archivos (mismas validaciones que unpackSng).
      const dec=new TextDecoder('utf-8',{fatal:true});
      let at=indexAt+8;const indexEnd=dataLenAt;
      const need=n=>{if(at+n>indexEnd)throw new Error('Malformed .sng: truncated or out-of-bounds field.');};
      need(8);const count=readU64(view,at);at+=8;
      if(count>4096)throw new Error('Malformed .sng: too many indexed files.');
      const entries=[],seen=new Set();
      for(let i=0;i<count;i++){
        need(1);const nameLength=acc[at];at+=1;
        if(!nameLength)throw new Error('Malformed .sng: empty filename.');
        need(nameLength);const nameBytes=acc.slice(at,at+nameLength);at+=nameLength;
        let path;try{path=dec.decode(nameBytes);}catch(_){throw new Error('Malformed .sng: invalid UTF-8 string.');}
        if(!validSngPath(path))throw new Error('Unsafe filename or traversal path in .sng: '+path.slice(0,100));
        const key=path.toLowerCase();
        if(seen.has(key))throw new Error('Malformed .sng: duplicate filename '+path);
        seen.add(key);
        need(16);const size=readU64(view,at),offset=readU64(view,at+8);at+=16;
        entries.push({path,nameBytes,size,offset});
      }
      if(at!==indexEnd)throw new Error('Malformed .sng: file index section length mismatch.');
      let expected=dataStart;
      for(const e of [...entries].sort((a,b)=>a.offset-b.offset)){
        if(e.offset!==expected||e.size>dataEnd-e.offset)throw new Error('Malformed .sng: invalid/overlapping file data offsets.');
        expected+=e.size;
      }
      if(expected!==dataEnd)throw new Error('Malformed .sng: unindexed file data.');
      return {metaLen,dataStart,dataEnd,entries};
    }
    function startOutput(h){
      const kept=[];
      for(const e of h.entries){
        if(!sngKeepPath(e.path)||sngSkipBigCover(e))continue;
        if(e.size>MAX_SNG_FILE_BYTES)throw new Error('Oversized file in .sng: '+e.path);
        kept.push(e);
      }
      kept.sort((a,b)=>a.offset-b.offset);
      let newIndexLen=8,keptBytes=0;
      for(const e of kept){newIndexLen+=1+e.nameBytes.length+16;keptBytes+=e.size;}
      const headLen=34+h.metaLen+8+newIndexLen+8,total=headLen+keptBytes;
      if(total>MAX_SNG_BYTES)throw new Error(`Package content exceeds ${Math.round(MAX_SNG_BYTES/1048576)} MiB after discarding unused files.`);
      out=new Uint8Array(total);
      out.set(acc.subarray(0,34+h.metaLen),0);                // magic, versión, máscara, metadata
      let w=34+h.metaLen;
      out.set(U64(newIndexLen),w);w+=8;
      out.set(U64(kept.length),w);w+=8;
      let rel=0;
      for(const e of kept){
        out[w++]=e.nameBytes.length;out.set(e.nameBytes,w);w+=e.nameBytes.length;
        out.set(U64(e.size),w);w+=8;
        out.set(U64(headLen+rel),w);w+=8;
        e.outAt=headLen+rel;rel+=e.size;
      }
      out.set(U64(keptBytes),w);w+=8;
      h.kept=kept;h.ptr=0;
    }
    function feedData(chunk,absStart){ // chunk empieza en la posición absoluta absStart del paquete original
      const absEnd=absStart+chunk.length;
      if(absEnd>header.dataEnd)throw new Error('Malformed .sng: file data length mismatch.');
      const kept=header.kept;
      while(header.ptr<kept.length&&kept[header.ptr].offset+kept[header.ptr].size<=absStart)header.ptr++;
      for(let i=header.ptr;i<kept.length;i++){
        const e=kept[i],es=e.offset,ee=es+e.size;
        if(es>=absEnd)break;
        const a=Math.max(absStart,es),b=Math.min(absEnd,ee);
        if(b>a)out.set(chunk.subarray(a-absStart,b-absStart),e.outAt+(a-es));
      }
    }
    return {
      push(chunk){
        if(!(chunk instanceof Uint8Array))chunk=new Uint8Array(chunk);
        if(header){feedData(chunk,received);received+=chunk.length;return;}
        const merged=new Uint8Array(acc.length+chunk.length);merged.set(acc);merged.set(chunk,acc.length);acc=merged;
        const parsed=tryParseHeader();
        if(!parsed){
          if(acc.length>8*1024*1024)throw new Error('Malformed .sng: header too large.');
          received=acc.length;return;
        }
        header=parsed;startOutput(header);
        received=acc.length;
        if(acc.length>header.dataStart)feedData(acc.subarray(header.dataStart),header.dataStart);
        acc=new Uint8Array(0);
      },
      finish(){
        if(!header)throw new Error('Download ended before the package header was complete.');
        if(received!==header.dataEnd)throw new Error('Download ended before its declared package length.');
        return out.buffer;
      }
    };
  }

  function unpackSng(buffer,searchItem=null){
    if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<26||buffer.byteLength>MAX_SNG_BYTES)
      throw new Error('Invalid or oversized .sng package (128 MiB maximum).');
    const c=new SngCursor(buffer);
    if(c.text(6)!=='SNGPKG')throw new Error('Not an SNGPKG package: incorrect magic bytes.');
    const version=c.u32();
    if(version!==1)throw new Error(`Unsupported .sng version ${version}; this reader supports version 1.`);
    const mask=c.data.slice(c.take(16),c.pos);
    const metadataEnd=c.section('metadata',2*1024*1024);
    const metadataCount=c.u64(metadataEnd);
    if(metadataCount>2048)throw new Error('Malformed .sng: too many metadata entries.');
    const metadata=new Map();
    for(let i=0;i<metadataCount;i++){
      const keyLength=c.i32(metadataEnd);
      if(keyLength<=0||keyLength>1024)throw new Error('Malformed .sng: invalid metadata key length.');
      const key=c.text(keyLength,metadataEnd).toLowerCase();
      const valueLength=c.i32(metadataEnd);
      if(valueLength<0||valueLength>65536)throw new Error('Malformed .sng: invalid metadata value length.');
      const value=c.text(valueLength,metadataEnd);
      if(key.includes('\0')||value.includes('\0'))throw new Error('Malformed .sng: NUL in metadata.');
      metadata.set(key,value);
    }
    if(c.pos!==metadataEnd)throw new Error('Malformed .sng: metadata section length mismatch.');
    const indexEnd=c.section('file index',4*1024*1024),fileCount=c.u64(indexEnd);
    if(fileCount>4096)throw new Error('Malformed .sng: too many indexed files.');
    const index=[],seen=new Set();
    for(let i=0;i<fileCount;i++){
      const nameLength=c.u8(indexEnd);
      if(!nameLength)throw new Error('Malformed .sng: empty filename.');
      const path=c.text(nameLength,indexEnd);
      if(!validSngPath(path))throw new Error('Unsafe filename or traversal path in .sng: '+path.slice(0,100));
      const key=path.toLowerCase();
      if(seen.has(key))throw new Error('Malformed .sng: duplicate filename '+path);
      seen.add(key);
      const size=c.u64(indexEnd),offset=c.u64(indexEnd);
      // Los archivos no compatibles (incluidos los videos) se validan por rango,
      // pero no deben bloquear una canción por superar el límite por archivo.
      index.push({path,size,offset});
    }
    if(c.pos!==indexEnd)throw new Error('Malformed .sng: file index section length mismatch.');
    const dataLength=c.u64(),dataStart=c.pos,dataEnd=dataStart+dataLength;
    if(dataLength>MAX_SNG_BYTES||dataEnd!==c.data.length)throw new Error('Malformed .sng: file data length mismatch.');
    // Every index must point into the file-data section; disallow overlapping,
    // missing, or out-of-order byte ranges, even for files we will ignore.
    const ordered=[...index].sort((a,b)=>a.offset-b.offset);
    let expected=dataStart;
    for(const entry of ordered){
      if(entry.offset!==expected||entry.size>dataEnd-entry.offset)
        throw new Error('Malformed .sng: invalid/overlapping file data offsets.');
      expected+=entry.size;
    }
    if(expected!==dataEnd)throw new Error('Malformed .sng: unindexed file data.');
    const keep=sngKeepPath;
    const files=[];
    for(const entry of index){
      if(!keep(entry.path))continue; // No videos, previews, crowd or unknown content.
      if(entry.size>MAX_SNG_FILE_BYTES)throw new Error('Oversized file in .sng: '+entry.path);
      if(sngSkipBigCover(entry))continue;
      const bytes=new Uint8Array(entry.size),masked=c.data.subarray(entry.offset,entry.offset+entry.size);
      // File-local index i (not absolute offset) is part of the SNG XOR rule.
      for(let i=0;i<bytes.length;i++)bytes[i]=masked[i]^mask[i%16]^(i&255);
      const base=entry.path.split('/').pop();
      files.push(new File([bytes],base,{type:'application/octet-stream'}));
    }
    if(!files.some(f=>fileBase(f)==='song.ini')){
      // SNG encoders normally put ini content in Metadata and omit song.ini.
      // Only INI-safe lines are serialized, avoiding newline/key injection.
      const safe=new Map(metadata);
      for(const key of ['name','artist','charter']){
        if(!safe.has(key)&&typeof searchItem?.[key]==='string')safe.set(key,searchItem[key]);
      }
      const lines=['[Song]'];
      for(const [key,value] of safe){
        if(/^[a-z][a-z0-9_]{0,79}$/.test(key) && value.length<=4096 && !/[\r\n\0]/.test(value))
          lines.push(`${key} = ${value}`);
      }
      files.push(new File([lines.join('\n')+'\n'],'song.ini',{type:'text/plain'}));
    }
    return {files,metadata};
  }
