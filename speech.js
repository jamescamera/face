'use strict';

// Lightweight, causal speech analysis for live input and decoded files.
// Four overlapping band-pass filters distinguish rounded/bright vowels and
// fricatives. These are acoustic cues, not a transcription or a phoneme model.
function speechAnalyser(rate){
 const bands=[280,770,2050,5450].map(f=>{
  const w=2*Math.PI*Math.min(f,rate*.44)/rate,a=Math.sin(w)/1.7;
  const b=a/(1+a),c=2*Math.cos(w)/(1+a),d=(1-a)/(1+a);
  let x1=0,x2=0,y1=0,y2=0;
  return samples=>{
   let sum=0;
   for(const x of samples){
    const y=b*(x-x2)+c*y1-d*y2;
    sum+=y*y;x2=x1;x1=x;y2=y1;y1=y;
   }
   return Math.sqrt(sum/samples.length);
  };
 });
 const state={open:0,round:0,wide:0,hiss:0,accent:0,level:0};
 // Short bass onsets steer head motion. Higher transients steer the brows.
 let low=0,sub=0,previous=0,onset=0,hit=0,side=1,hold=0,glint=0;
 const pole=1-Math.exp(-2*Math.PI*138/rate);
 let peak=.09,base=.0018,average=0;
 return samples=>{
  let energy=0;
  let thump=0;
  for(const x of samples){
   energy+=x*x;
   low+=pole*(x-low);sub+=pole*(low-sub);thump+=sub*sub;
  }
  const rms=Math.sqrt(energy/samples.length);
  const [bass,mid,upper,air]=bands.map(b=>b(samples));
  // Allow quieter recordings without pinning loud ones at full jaw opening.
  base+=(Math.min(.015,rms)-base)*(rms<base ? .16 : .003);
  peak=Math.max(.035,peak*.983,rms);
  const level=clamp((rms-1.5*base)/peak,0,1)**.62;
  const voiced=bass+mid+upper+air+.0001;
  const high=clamp((air/voiced-.12)*3.4,0,1);
  const spread=clamp((upper/voiced-.105)*3.6,0,1);
  const height=clamp((mid/(bass+mid+.0001)-.18)*1.65,0,1);
  const round=clamp(1-spread-.8*height-1.4*high,0,1);
  average+=(level-average)*.12;
  const targets={
   open:level*(.46+.54*height)*(1-.75*high),
   round:level*round,wide:level*spread,hiss:level*high,
   accent:clamp((level-average)*1.9,0,1),level
  };
  for(const key in targets){
   const speed=key==='accent' ? .22 : targets[key]>state[key] ? .68 : .46;
   state[key]+=(targets[key]-state[key])*speed;
  }
  const dt=samples.length/rate,body=Math.sqrt(thump/samples.length);
  const attack=clamp((body-previous-.004)*4/peak,0,1);
  previous+=(body-previous)*(body>previous?.58:.19);
  hold-=dt;
  if(attack>.28&&hold<=0){side=-side;hold=.17}
  hit=Math.max(hit*Math.exp(-dt*9),attack);
  onset+=(hit-onset)*(1-Math.exp(-dt*28));
  glint=Math.max(glint*Math.exp(-dt*10),level*high);
  return {...state,kick:onset,sway:side*onset,bright:glint,melody:level*clamp((mid+upper)/(rms+.001),0,1)};

 };
}
