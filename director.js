'use strict';

// Cues live on the source timeline. Changing the cut hides out-of-range
// cues instead of moving them to different syllables or deleting them.
const Director=(()=>{
 const effects=['Grin','Wink','Shock','Glance','Zoom'];
 const envelopes={
  Grin:[.27,.22,.48], Wink:[.105,.055,.18], Shock:[.14,.15,.43],
  Glance:[.16,.24,.28], Zoom:[.19,.19,.40]
 };
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 function active(track){
  return track.cues.filter(c=>c.time>=track.start&&c.time<track.end);
 }
 function sample(track,t){
  const weights={Grin:0,Wink:0,Shock:0,Glance:0,Zoom:0};
  const time=t+track.start;
  for(const cue of track.cues){
   if(cue.time<track.start||cue.time>=track.end)continue;
   const [attack,hold,release]=envelopes[cue.name];
   const dt=time-cue.time;
   const v=dt<0?smooth(1+dt/attack):1-smooth((dt-hold)/release);
   weights[cue.name]=Math.max(weights[cue.name],v);
  }
  return weights;
 }
 function edit(track,cues){
  track.history.push(track.cues);
  if(track.history.length>24)track.history.shift();
  track.cues=cues;
 }
 function toggle(track,name,t){
  const time=Math.min(track.end-.001,track.start+t);
  const old=active(track).find(c=>c.name===name&&Math.abs(c.time-time)<.085);
  edit(track,old?track.cues.filter(c=>c!==old):[...track.cues,{name,time}]);
  return !old;
 }
 function clear(track){
  edit(track,track.cues.filter(c=>c.time<track.start||c.time>=track.end));
 }
 function auto(track){
  const {start,end,frames,rate}=track,d=end-start;
  const peaks=[];
  if(frames)frames.forEach((frame,i)=>{
   const time=i*1024/rate;
   if(time>=start+.09*d&&time<=end-.12*d&&frame.level>.16){
    peaks.push({time,score:frame.accent+.45*frame.level});
   }
  });
  peaks.sort((a,b)=>b.score-a.score);
  const count=Math.min(6,Math.max(1,Math.round(d/1.1)));
  const chosen=[];
  for(const p of peaks){
   if(chosen.length===count)break;
   if(chosen.every(c=>Math.abs(c.time-p.time)>.69))chosen.push(p);
  }
  if(!chosen.length){
   for(let i=0;i<count;i++)chosen.push({time:start+d*(i+.48)/count});
  }
  const strongest=chosen[0],result=track.cues.filter(c=>c.time<start||c.time>=end);
  chosen.sort((a,b)=>a.time-b.time).forEach((p,i)=>{
   const name=chosen.length===1?'Grin':['Glance','Shock','Grin','Wink','Glance','Grin'][i];
   result.push({name,time:p.time});
   if(p===strongest)result.push({name:'Zoom',time:p.time});
  });
  edit(track,result);
 }
 return {effects,active,sample,auto,clear,toggle};
})();
