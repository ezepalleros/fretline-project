'use strict';

// Each chunk adds stems in file order, preserving Float32 rounding and
// the existing speaker downmix. Peak normalization is global to the song.
function mixStemBlock(stems,left,right){
  for(const channels of stems){
    const l=channels[0],r=channels[1]||l,n=channels.length;
    if(n<=2){
      for(let i=0;i<l.length;i++){left[i]+=l[i];right[i]+=r[i];}
    }else{
      const center=n!==4?channels[2]:null;
      const lfe=n>=6?channels[3]:null;
      const surroundL=n===4?channels[2]:n===5?channels[3]:n>=6?channels[4]:null;
      const surroundR=n===4?channels[3]:n===5?channels[4]:n>=6?channels[5]:null;
      for(let i=0;i<l.length;i++){
        const c=center?center[i]*Math.SQRT1_2:0;
        const sub=lfe?lfe[i]*.3:0;
        left[i]+=l[i]+c+sub+(surroundL?surroundL[i]*Math.SQRT1_2:0);
        right[i]+=r[i]+c+sub+(surroundR?surroundR[i]*Math.SQRT1_2:0);
      }
    }
  }
  let peak=0;
  for(let i=0;i<left.length;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  return peak;
}
