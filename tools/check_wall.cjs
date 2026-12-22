'use strict';
// Play the wall game without a browser. Run node tools/check_wall.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const body=require('../body.js');Object.assign(global,body);
const Wall=require('../wall.js');
const file=fs.readFileSync(path.join(__dirname,'..','body.bin')),info=JSON.parse(file.subarray(4,4+file.readUInt32LE(0)));
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
const tight=Wall.level(99,1).margin,loose=Wall.level(0,1).margin;
assert.equal(new Set(Wall.POSES.map(p=>p.name)).size,Wall.POSES.length);
// Drag each limb over in turn, as a player would, missing by up to a few centimetres.
function attempt(goals,time,slip,order=Object.keys(goals)){
 const S=createPuppet(info.joints,info.rest);S.brace=true;S.walls.x=1.55;
 const each=time/Math.max(1,order.length);
 for(const k of order){
  const q=S.points[k],from=q.x.slice(),a=random()*6.283,to=[goals[k][0]+slip*Math.cos(a),goals[k][1]+slip*Math.sin(a),from[2]],h={point:q,goal:from};
  S.held.set(k,h);
  for(let i=1;i<=each*60;i++){h.goal=vec.mix(from,to,Math.min(1,i/(each*48)));S.step(1/60)}
  h.goal=q.x.slice();
 }
 for(let i=0;i<45;i++)S.step(1/60);
 return S;
}
const mirror=g=>Object.fromEntries(Object.entries(g).map(([k,[x,y]])=>[k.endsWith('L')?k.slice(0,-1)+'R':k.endsWith('R')?k.slice(0,-1)+'L':k,[-x,y]]));
const verbose=process.argv[2]==='v',bad=[];
for(const pose of Wall.POSES)for(const goals of [pose.goals,mirror(pose.goals)]){
 const {hole,target}=Wall.solve(info.joints,info.rest,goals),names=Object.keys(goals);
 for(const q of Object.values(target))assert(q.every(Number.isFinite)&&Math.abs(q[0])<1.5&&q[1]<3.6,pose.name);
 const idle=Wall.fit(attempt({},.5,0).points,hole,loose,target);
 const one=attempt(goals,.45*names.length,.02),back=attempt(goals,.45*names.length,.02,names.slice().reverse());
 const a=Wall.fit(one.points,hole,tight,target),b=Wall.fit(back.points,hole,tight,target),rough=Wall.fit(attempt(goals,.45*names.length,.08).points,hole,loose,target),acc=Wall.accuracy(one.points,target);
 if(verbose)console.log(pose.name.padEnd(14),'idle',idle.worst.toFixed(2),'careful',a.worst.toFixed(2),'other order',b.worst.toFixed(2),'rough',rough.worst.toFixed(2),'accuracy',acc.toFixed(2),a.missed.join(),'|',b.missed.join(),'|',rough.missed.join());
 if(!idle.missed.length)bad.push(pose.name+' can be passed by standing still');
 if(Math.max(a.worst,b.worst)>.03||a.away.length||b.away.length)bad.push(pose.name+' fails a careful player');
 if(rough.worst>.05||rough.away.length)bad.push(pose.name+' is too strict at the start');
 if(acc<Wall.PERFECT)bad.push(pose.name+' cannot be perfect: '+acc.toFixed(2));
}
assert.deepEqual(bad,[],bad.join('\n'));
// Forty walls in a row, always solvable in the time given, never repeating.
assert.equal(Wall.pick(0,[],random).name,'Scarecrow');
let recent=[],last=1e9;
for(let n=0;n<40;n++){
 const pose=Wall.pick(n,recent,random),l=Wall.level(n,2),moves=Object.keys(pose.goals).length;
 assert(!recent.includes(pose.name));recent=[pose.name,...recent].slice(0,5);
 assert(l.time<=last&&l.time>3);last=l.time;
 const {hole,target}=Wall.solve(info.joints,info.rest,pose.goals),f=Wall.fit(attempt(pose.goals,Math.min(Wall.level(n,moves).time*.8,moves*.6),.03).points,hole,Wall.level(n,moves).margin,target);
 assert(f.worst<=.05&&!f.away.length,n+' '+pose.name+' '+f.worst.toFixed(2)+' '+f.missed);
}
console.log(Wall.POSES.length+' poses and their mirrors fit a careful player and stop one who stands still. 40 walls in a row can be cleared.');
