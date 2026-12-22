'use strict';
// Run node tools/check_lift.cjs. No browser or real clock required.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const {createSkeleton,createPuppet,vec,spinTo}=require('../body.js');
global.vec=vec;
const {Lift:L,liftPose}=require('../lift.js');
const file=fs.readFileSync(path.join(__dirname,'..','body.bin'));
const rig=JSON.parse(file.subarray(4,file.readUInt32LE()+4));
const skeleton=createSkeleton(rig.joints,rig.rest,rig.parents),body=createPuppet(rig.joints,rig.rest);
const seeded=seed=>()=>(seed=seed*16807%2147483647)/2147483647;
function checkPose(w,reduced){
 liftPose(w,body,reduced);
 const bones=skeleton.update(body,spinTo.one,{L:0,R:0},2.4);
 assert(bones.every(n=>Number.isFinite(n)&&Math.abs(n)<16));
 for(const side of ['L','R']){
  assert(body.points['foot'+side].x[1]>=.08);
  for(const name of ['hand','tip']){
   const [x,,z]=body.points[name+side].x;
   assert(x*6.5/(6.5-z)>-1.05,'left edge of narrow phone');
  }
 }
}
function until(w,test){
 for(let i=0;i<3601&&!test(w);i++)L.step(w);
 assert(test(w));
}
const a=L.create(seeded(27));
for(let i=0;i<240;i++)L.step(a);
assert.equal(a.time,0);
checkPose(a,false);L.press(a);
until(a,w=>w.time>1.2);
L.pause(a);assert(!a.down);
const still=JSON.stringify(a);
for(let i=0;i<1800;i++){L.press(a);L.step(a)}
assert.equal(JSON.stringify(a),still);
L.pause(a);L.press(a);until(a,w=>w.cat==='stir');
const before=L.level(a);
L.release(a);assert.equal(L.level(a),before+1);
assert.equal(a.chain,1);
// Repeating a cut during the same warning cannot produce another point.
L.press(a);until(a,w=>w.held>.33);L.release(a);
assert.equal(a.clean,1);assert.equal(a.chain,1);
until(a,w=>w.cat==='watch');
const safe=L.level(a);
L.press(a);assert.equal(L.level(a),safe-2);assert(!a.down);
for(let i=0;i<120;i++){L.press(a);L.step(a)}
assert.equal(a.caught,1);
assert.equal(a.chain,0);
const b=L.create();L.press(b);until(b,w=>w.cat==='stir');
L.release(b,true);assert.equal(b.chain,0);
until(b,w=>w.cat==='watch');assert.equal(b.caught,0);
function ride(seed,delay,poses=false){
 const w=L.create(seeded(seed));
 L.press(w);let turbo=0,finishes=0;
 if(delay===null)L.release(w);
 for(let frame=0;frame<L.SECONDS/L.TICK;frame++){
  if(delay!==null){
   if(w.cat==='sleep'&&w.age>=delay&&!w.down)L.press(w);
   if(w.cat==='stir'&&w.age>=delay)L.release(w);
  }
  L.step(w);
  if(poses&&frame%6===0){
   checkPose(w,false);checkPose(w,true);
  }
  assert(w.height>=0&&w.hat>=0&&w.rise>=0&&w.rise<1.15);
  for(const event of w.events){
   if(event==='sleep'&&w.boost){turbo++;assert.equal(w.chain,0)}
   if(event==='finish')finishes++;
  }
  w.events.length=0;
 }
 assert.equal(finishes,1);assert.equal(w.phase,'over');assert.equal(w.left,0);
 assert(!w.down&&w.rise===0&&w.thrust===0);
 const done=JSON.stringify(w);
 L.press(w);L.pause(w);L.release(w);L.step(w);
 assert.equal(JSON.stringify(w),done);
 return {floor:L.level(w),caught:w.caught,turbo};
}
assert.equal(ride(1,null).floor,0);
assert.equal(ride(1,Infinity).caught,1);
// A late release costs time but must not shuffle future naps for a friend.
function schedule(w,fail){
 L.press(w);
 const naps=[];
 for(let i=0;i<3600;i++){
  if(w.cat==='sleep'&&w.age===0){naps.push(w.limit);L.press(w)}
  if(!fail&&w.cat==='stir')L.release(w);
  L.step(w);
 }
 return naps;
}
const first=L.ride(1546789),durations=schedule(first,false);
const {seed,target}=L.challenge(new URLSearchParams(L.route(first).split('#')[0]).get('ride'));
assert.equal(target,L.level(first));assert.equal(seed,1546789);
const friend=schedule(L.ride(seed),true);
assert(friend.length>4);
assert.deepEqual(durations.slice(0,friend.length),friend);
assert.notDeepEqual(durations,schedule(L.ride(seed+1),false));
for(const bad of [null,'','0.0','4.1abc','1.-1','3.205','2147483647.22','1.2.3'])assert.equal(L.challenge(bad),null);
let best=0;
for(let seed=1;seed<=100;seed++){
 const clean=ride(seed,.25,seed===1),slow=ride(seed,.9,seed===1);
 assert(clean.turbo>=1&&clean.floor>=45&&!clean.caught);
 assert(slow.caught>=4&&slow.floor<clean.floor/2);
 best=Math.max(best,clean.floor);
}
console.log('Lift Off passed 200 seeded rides, timer, input, penalties, turbo, poses and pause. Best floor',best);
