// Run with node tools/check_roam.cjs from a checkout. No browser needed.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=name=>fs.readFileSync(path.join(__dirname,'../yoshi',name));
const Cat=Function(file('stride.js').toString()+'\nreturn Cat;')();
const bank=JSON.parse(file('tracks.json'));
const {hypot,abs}=Math;
assert.equal(Object.keys(bank).length,9);
for(const clip of Object.values(bank))for(const sample of clip){
  assert.equal(sample.length,15);
  assert(sample.every(Number.isFinite));
}
const step=(cat,dt)=>{
  cat.move(dt);
  const pose=cat.pose();
  for(const vec of [cat.pos,pose.h,pose.hip,pose.chest,...pose.feet,...pose.tail])assert(vec.every(Number.isFinite));
  assert(pose.feet.every(v=>v[1]>=.1489));
  return pose;
};
for(const act of ['walk','treat']){
  const cat=new Cat(bank);
  cat.yaw=0;cat.resetFeet();cat.command(act,[0,0,22]);
  let lifts=[0,0,0,0],contacts=[0,0,0,0];
  for(let i=0;i<660;i++){
    const old=cat.paws.map(f=>({p:f.p.slice(),swing:f.swing}));
    const pose=step(cat,.016);
    if(cat.pos[2]<3||cat.pos[2]>19)continue;
    cat.paws.forEach(({p,swing},j)=>{
      if(swing&&pose.feet[j][1]>.30)lifts[j]++;
      if(!swing&&!old[j].swing){
        const was=old[j].p;
        assert(hypot(p[0]-was[0],p[2]-was[2])<1e-6,'stance foot moved');
        contacts[j]++;
      }
    });
  }
  assert(contacts.every(n=>n>55)&&lifts.every(n=>n>8));
  assert(!cat.goal&&abs(cat.pos[2]-22)<.055);
  console.log(act,{contacts,lifts});
}
const cat=new Cat(bank);
for(const point of [[-3,0,2],[4,0,-2],[-3,0,3],[.4,0,.6],[0,0,0]]){
  cat.command('walk',point);
  for(let i=0;i<360&&cat.goal;i++)step(cat,.016);
  assert(!cat.goal&&hypot(point[0]-cat.pos[0],point[2]-cat.pos[2])<=.055);
}
for(const act of ['band','bubbles','wash','nap','walk']){
  cat.command(act);
  const initial=cat.pos.slice();
  let jump=0,bow=0,p;
  for(let i=0;i<300;i++){
    p=step(cat,.016);
    jump=Math.max(jump,cat.jump);bow=Math.max(bow,p.b);
  }
  if(act==='band')assert(jump>.4&&hypot(initial[0]-cat.pos[0],initial[2]-cat.pos[2])>1);
  if(act==='bubbles')assert(jump>1);
  if(act==='wash')assert(p.s>.99&&p.feet[0][1]>1.5);
  if(act==='nap')assert(bow>.96&&p.blink>.99&&p.d>.99);
  if(act==='walk')assert(p.d<.01&&p.h[1]>2.9);
}
console.log('Passed turns, arrival, pounce, jump, groom, stretch, sleep and waking.');
