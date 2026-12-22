'use strict';
// Play Fling without a browser. Run node tools/check_fling.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const Fling=require('../fling.js'),{createPuppet,createSkeleton,vec,spinTo}=require('../body.js');
const seeded=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;
const tally={};
// think: seconds before each shot. slip: how far the aim strays, in radians.
function play(seed,{think,slip,brave=0,limit=240}){
 const random=seeded(seed),w=Fling.create(seeded(seed+77)),dt=1/120;let ready=think,pull=null;
 while(w.state!=='dead'&&w.time<limit){
  if(w.state==='hang'){
   if(!pull&&w.held>ready*.5){
    let best=-1e9;
    for(let a=-1.1;a<=1.1;a+=.1)for(const s of [.5,.75,1]){
     const p=[Math.sin(a)*Fling.PULL*s,-Math.cos(a)*Fling.PULL*s],r=Fling.preview(w,p);
     const danger=r.dots.some(d=>w.burrs.some(b=>Math.hypot(d[0]-Fling.burrX(b,w.time+.4),d[1]-b.y)<1.1));
     const value=(r.caught?r.caught.y:-50)-(danger?6:0)-(brave?0:Math.abs(r.end.vx)*.05);
     if(value>best){best=value;pull=p}
    }
    const e=(random()-.5)*2*slip,[x,y]=pull;pull=[x*Math.cos(e)-y*Math.sin(e),x*Math.sin(e)+y*Math.cos(e)];
    w.pull=pull;
   }
   if(pull&&w.held>ready){Fling.launch(w,pull);pull=null;ready=think*(.7+.6*random())}
  }else pull=null;
  Fling.step(w,dt);
  assert([w.x,w.y,w.vx,w.vy,w.angle,w.goo].every(Number.isFinite));
  assert(Math.abs(w.x)<=Fling.WIDE+.01,'left the shaft at '+w.x);
  for(const e of w.events.splice(0))tally[e.type]=(tally[e.type]||0)+1;
 }
 return w;
}
const median=v=>v.sort((a,b)=>a-b)[v.length>>1];
const runs=(n,o)=>{const all=Array.from({length:n},(_,i)=>play(101+i*37,o));return {top:median(all.map(w=>w.top)),low:Math.min(...all.map(w=>w.top)),time:median(all.map(w=>w.time))}};
const expert=runs(16,{think:.55,slip:.02}),decent=runs(24,{think:1.1,slip:.10}),clumsy=runs(24,{think:1.6,slip:.35});
if(process.argv[2]==='v')console.log({expert,decent,clumsy},tally);
// Until the first shot nothing threatens him.
const idle=Fling.create(seeded(5));for(let i=0;i<120*60;i++)Fling.step(idle);
assert(idle.state==='hang'&&Math.abs(idle.x)<.01);
// The dotted line is the truth when nothing is in the way.
let checked=0;
for(let seed=1;seed<40;seed++){
 const w=Fling.create(seeded(seed)),p=[-.4+seed*.02,-1.6],r=Fling.preview(w,p);
 w.stars=[];Fling.launch(w,p);for(let i=0;i<220&&w.state==='fly';i++)Fling.step(w);
 if(r.caught){assert.equal(w.hook,r.caught);checked++}
}
assert(checked>20);
assert(expert.top>120,'A good player should get far: '+expert.top.toFixed(0));
assert(decent.top>35&&decent.top<expert.top,'A decent player: '+decent.top.toFixed(0));
assert(clumsy.low>8,'Nobody should die at once: '+clumsy.low.toFixed(0));
assert(clumsy.top>8&&clumsy.top<decent.top,'A clumsy player: '+clumsy.top.toFixed(0));
for(const k of ['star','rocket','hurt','boing','snap','bump','spit'])assert(tally[k]>0,'Never happened: '+k);
// The figure follows any flight without coming apart.
const file=fs.readFileSync(path.join(__dirname,'..','body.bin')),info=JSON.parse(file.subarray(4,4+file.readUInt32LE(0)));
const S=createPuppet(info.joints,info.rest),bones=createSkeleton(info.joints,info.rest,info.parents);
S.fly={angle:0,turn:0,centre:[0,2.1,0]};
for(let i=0;i<900;i++){
 S.fly.angle+=.12*Math.sin(i/90);S.fly.turn=.5*Math.sin(i/40);S.g=[Math.sin(i/7)*2,Math.cos(i/11)*2,0];if(i%90===0)S.jolt([9,-12,0]);
 S.held.clear();S.reach.L=1;if(i%200<100){S.reach.L=2.6;S.held.set('L',{point:S.points.handL,goal:[.3,4.6,0]})}
 S.step(1/60);
 for(const [k,q] of Object.entries(S.points))assert(q.x.every(Number.isFinite)&&Math.hypot(q.x[0],q.x[1]-2.1)<3.2,k+' '+q.x);
 assert(bones.update(S,spinTo.one,{L:.3,R:.3}).every(v=>Number.isFinite(v)&&Math.abs(v)<20));
}
console.log(`Median climbs: ${expert.top.toFixed(0)} m expert, ${decent.top.toFixed(0)} m decent, ${clumsy.top.toFixed(0)} m clumsy. The aiming line held for ${checked} shots.`);
