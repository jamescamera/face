'use strict';
// Exercise both the shot timing and the pose used by the live renderer.
// Run node tools/check_keeper.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const {createSkeleton,createPuppet,vec,spinTo}=require('../body.js');
global.vec=vec;
const {Keeper:K,keeperPose}=require('../keeper.js');
const file=fs.readFileSync(path.join(__dirname,'..','body.bin'));
const rig=JSON.parse(file.subarray(4,file.readUInt32LE()+4));
const skeleton=createSkeleton(rig.joints,rig.rest,rig.parents),body=createPuppet(rig.joints,rig.rest);
const seeded=seed=>()=>(seed=seed*16807%2147483647)/2147483647;
const menu=K.create();
for(let i=0;i<1200;i++){K.step(menu,K.TICK,true);keeperPose(menu,body,true)}
assert.equal(menu.launched,0);
function checkPose(w){
 keeperPose(w,body);
 const bones=skeleton.update(body,spinTo.one,{L:0,R:0},1.85);
 assert(bones.every(n=>Number.isFinite(n)&&Math.abs(n)<16));
 // Wrists underneath the gloves, accounting for perspective.
 for(const id of ['L','R']){
  const [x,y,z]=body.points['hand'+id].x,scale=6.5/(6.5-z);
  assert(Math.abs(x*scale-w[id].x)<1e-5);
  assert(Math.abs((y-1.7)*scale+1.7-w[id].y)<1e-5);
 }
}
const tally={pairs:0,bends:0,gold:0};
function simulate(half,react,count,seed=41){
 const w=K.create(seeded(seed)),hits=[],tapped=new Set();w.half=half;
 for(let i=0;i<36000&&!w.ended&&hits.length<count;i++){
  K.step(w);
  for(const s of w.shots){
   const aim=K.target(s);
   assert(Math.abs(aim.u)<.87&&aim.y>.3&&aim.y<3.2);
   if(!tapped.has(s.n)&&react(s,w)){
    tapped.add(s.n);K.aim(w,aim.u,aim.y);
   }
  }
  if(w.shots.length===2){
   assert(w.shots[0].u*w.shots[1].u<0);
   tally.pairs++;
  }
  for(const e of w.events.splice(0)){
   if(e.type==='impact'){
    hits.push(e);checkPose(w);
   }else{
    if(e.shot.curve)tally.bends++;
    if(e.shot.gold)tally.gold++;
   }
  }
  assert(w.lives>=0&&w.lives<=3);
  if(i%18===0)checkPose(w);
 }
 assert(hits.length===count||w.ended);
 return {w,hits};
}
const idle=simulate(2.18,()=>false,6);
assert(idle.w.ended&&idle.w.goals===3&&idle.w.score===0&&idle.w.shots.length===0);
const early=simulate(2.18,()=>true,6).hits;
assert.deepEqual(early.map(e=>e.points),[100,100,100,200,900,0]);
assert(early[4].sheet&&!early[5].saved); // A curl beats a fixed glove.
const recover=simulate(3.52,s=>s.n!==2,5);
assert(recover.hits[4].life&&!recover.hits[4].sheet&&recover.w.lives===3);
// One tap per shot, even when the two balls overlap. Accept a last-frame tap.
for(const half of [2.18,3.52])for(const delay of [.015,.15]){
 const {w,hits}=simulate(half,s=>s.duration-s.age<=delay,80);
 assert.equal(w.perfect,80);assert.equal(w.chain,80);assert.equal(w.goals,0);
 assert.equal(hits[4].points,1300);assert.equal(w.highlight.last.saved,true);
 checkPose(w.highlight);
}
assert(tally.pairs>0&&tally.bends>0&&tally.gold>0);
console.log('Keeper: 320 perfect saves on narrow and wide goals. Tested curls, pairs, clean sheets, recovery, match end and wrist projection.');
