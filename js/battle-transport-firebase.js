'use strict';
// Battle online transport. The caller provides the EXISTING room REST writer;
// applyRoom() is fed by the EXISTING room SSE / recovery refresh.
const BattleFirebaseTransport=(()=>{
  // Error details stay as key + variable resolvers: a language switch
  // retranslates the last error without leaking a function into I18n.t().
  let lastErrorSpec=null;
  const tr=(key,vars)=>{
    if(!vars)return typeof I18n!=='undefined'?I18n.t(key):key;
    const resolved={};for(const [k,v] of Object.entries(vars))resolved[k]=typeof v==='function'?v():v;
    return typeof I18n!=='undefined'?I18n.t(key,resolved):key;
  };
  const spec=(key,vars={})=>({key,vars});
  const resolve=s=>tr(s.key,s.vars);
  function remember(s){lastErrorSpec=s;return resolve(s);}
  function applyI18nBattleTransport(){return lastErrorSpec?resolve(lastErrorSpec):'';}
  if(typeof I18n!=='undefined'&&typeof I18n.onChange==='function')I18n.onChange(applyI18nBattleTransport);
  function create({code,round,seat,write,clock,reportError}){
    if(!/^[A-HJ-NP-Z2-9]{7}$/.test(code)||!Number.isInteger(round)||round<1||round>3||!['1','2'].includes(String(seat))){
      const s=spec('battle.transport.invalidRoom',{detail:()=>`${String(code)}/${round}/${String(seat)}`});
      const error=Error(remember(s));error.i18nSpec=s;error.i18nKey=s.key;error.i18nVars=s.vars;
      throw error;
    }
    const own=String(seat),other=own==='1'?'2':'1',handlers=new Set(),seen=new Uint8Array(200);
    let seq=0,lastWrite=-Infinity,lastState=null,pendingState=null,currentPromise=null,closed=false;
    const pendingEvents=new Set();
    let sent=0,landed=0,received=0;
    function asI18nError(e){
      const message=String(e?.message||e||'');
      const s=spec('battle.transport.writeFailed',{detail:()=>message});
      const error=Error(resolve(s));error.i18nSpec=s;error.i18nKey=s.key;error.i18nVars=s.vars;
      return error;
    }
    const fail=e=>{
      if(closed)return;
      const error=asI18nError(e);
      remember(error.i18nSpec);
      reportError?.(error);
    };
    const validKind=k=>Battle.BATTLE_CONFIG.attackOrder.includes(k);
    const safeTime=t=>Number.isFinite(t)&&t>=0&&t<=7200;
    function send(message){
      if(closed||seq>199||message?.type!=='attack')return false;
      const a=message.attack;
      if(!validKind(a?.type)||!safeTime(a.firedAt)||!safeTime(a.beginsAt))return false;
      const event={kind:a.type,firedAtSongTime:a.firedAt,effectAt:a.beginsAt};
      const number=seq++;
      sent++;
      // Inputs can be drained by RAF. Start critical I/O after that callback.
      const task=Promise.resolve().then(()=>{
        if(!closed)return write(`${at}/events/${own}/${number}`,{method:'PUT',value:event});
      }).catch(fail);
      pendingEvents.add(task);void task.finally(()=>pendingEvents.delete(task));
      return true;
    }
    const at=`battle/${round}`;
    function publishState({meter,stored,lost,t}){
      if(closed||!Number.isInteger(meter)||meter<0||meter>1000||!Number.isInteger(stored)||stored<0||stored>3||typeof lost!=='boolean'||!safeTime(t))return;
      pendingState={meter,stored,lost,t};
    }
    function flush(force=false){
      if(closed||!pendingState||currentPromise||(!force&&Date.now()-lastWrite<350))return;
      const data=pendingState;
      pendingState=null;
      if(lastState&&data.meter===lastState.meter&&data.stored===lastState.stored&&
        data.lost===lastState.lost&&(!force||data.t===lastState.t))return;
      lastWrite=Date.now();
      currentPromise=write(`${at}/state/${own}`,{method:'PUT',value:data}).then(()=>{
        lastState=data;
      }).catch(e=>{if(!closed)pendingState=pendingState||data;fail(e);}).finally(()=>{currentPromise=null;});
      return currentPromise;
    }
    function applyRoom(room){
      if(closed)return;
      const records=room?.battle?.[round]?.events?.[other];
      if(!records)return;
      for(let i=0;i<seen.length;i++)if(records[i])applyEvent(other,i,records[i]);
    }
    function applyEvent(seatKey,sequence,event){
      const index=Number(sequence);
      if(closed||seatKey!==other||!Number.isInteger(index)||index<0||index>=seen.length||
        seen[index]||!validKind(event?.kind)||!safeTime(event.firedAtSongTime)||!safeTime(event.effectAt))return;
      seen[index]=1;received++;landed++;
      const message={type:'attack',attack:{id:`${other}-${index}`,type:event.kind,from:other,firedAt:event.firedAtSongTime,
        beginsAt:Math.max(event.effectAt,typeof clock==='function'?Math.max(0,clock()):event.effectAt)}};
      for(const h of handlers)h(message);
    }
    async function finalize(snapshot){
      if(closed)return;
      if(pendingEvents.size)await Promise.allSettled([...pendingEvents]);
      if(currentPromise)await currentPromise;
      publishState(snapshot);
      await flush(true);
    }
    const api=Object.freeze({send,publishState,flush,applyRoom,applyEvent,finalize,
      subscribe(fn){handlers.add(fn);return()=>handlers.delete(fn);},
      get stats(){return {sent,landed,received};},
      get seat(){return own;},close(){closed=true;handlers.clear();pendingState=null;}});
    return api;
  }
  const api=Object.freeze({create,applyI18nBattleTransport,
    get lastErrorSpec(){return lastErrorSpec;},
    get lastErrorText(){return lastErrorSpec?resolve(lastErrorSpec):'';}});
  return api;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=BattleFirebaseTransport;
