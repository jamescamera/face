'use strict';
// Put the lanky figure through its paces without a browser.
// Run node tools/check_body.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const {createPuppet,createSkeleton,spinTo,vec}=require('../body.js');
const file=fs.readFileSync(path.join(__dirname,'..','body.bin')),size=file.readUInt32LE(0);
const info=JSON.parse(file.subarray(4,4+size)),data=file.buffer.slice(file.byteOffset+4+size,file.byteOffset+file.length);
// The mesh: every index in range, all weights adding up, no holes in the data.
let triangles=0;
for(const p of [...info.parts,{...info.head,name:'head'}]){
 const joints=new Uint8Array(data,p.joints,4*p.count),weights=new Uint8Array(data,p.weights,4*p.count);
 assert(joints.every(j=>j<info.joints.length));
 for(let i=0;i<weights.length;i+=4)assert.equal(weights[i]+weights[i+1]+weights[i+2]+weights[i+3],255,p.name);
 if(p.tri===undefined)continue;
 const tri=new Uint16Array(data,p.tri,p.indices);
 assert(tri.every(i=>i<p.count));triangles+=p.indices/3;
}
const make=()=>createPuppet(info.joints,info.rest),home=make().points;
const run=(S,seconds,each=()=>{})=>{for(let i=0;i<seconds*60;i++){each(i/60);S.step(1/60);for(const q of Object.values(S.points))assert(q.x.every(Number.isFinite),q.name)}};
const standing=(S,why)=>{
 for(const k of ['hips','neck','head','footL','footR'])assert(vec.gap(S.points[k].x,home[k].home)<.12,why+': '+k+' is '+vec.gap(S.points[k].x,home[k].home).toFixed(2)+' m out');
 assert.equal(S.support,1);
};
const lean=a=>[Math.sin(a),-Math.cos(a),0],down=[0,-1,0];
// Standing still, then tilted each way and back again.
let S=make();run(S,8);standing(S,'At rest');
for(const degrees of [-90,-40,40,90,180]){
 S=make();S.walls.x=.9;S.g=lean(degrees*Math.PI/180);run(S,4);
 const x=S.points.head.x[0]*Math.sign(degrees);
 if(Math.abs(degrees)<180)assert(x>.25,'Leans '+x.toFixed(2)+' m at '+degrees+'°');
 S.g=down;run(S,6);standing(S,'After '+degrees+'°');
}
// Shaken hard for three seconds.
S=make();run(S,3,t=>{S.g=[2.6*Math.sin(t*23),-1+2*Math.sin(t*17),Math.sin(t*29)]});S.g=down;run(S,7);standing(S,'After a shake');
// Every joint grabbed, thrown about, lifted off the floor and dropped.
const skeleton=createSkeleton(info.joints,info.rest,info.parents);
let highest=0;
for(const k of Object.keys(S.points)){
 S=make();const h={point:S.points[k],goal:S.points[k].x.slice()};S.held.set(1,h);
 run(S,4,t=>{h.goal=[.8*Math.sin(t*3),1.9+1.6*Math.sin(t*2.2),.2*Math.cos(t*5)];if(h.goal[1]<.07)h.goal[1]=.07});
 highest=Math.max(highest,S.points.footL.x[1]);
 const m=skeleton.update(S,spinTo.one,{L:.3,R:.3});
 assert(m.every(v=>Number.isFinite(v)&&Math.abs(v)<12),k);
 S.held.clear();run(S,9);standing(S,'After pulling the '+k);
}
assert(highest>.3,'He never left the floor');
// In the resting pose the skeleton leaves the model where it was, arms aside.
S=make();const rest=skeleton.update(S,spinTo.one,{L:0,R:0});
for(const n of ['hips','spine_2','neck','head','left_leg','right_knee']){
 const i=info.joints.indexOf(n)*12,p=info.rest[i/12];
 for(let r=0;r<3;r++)assert(Math.abs(rest[i+4*r]*p[0]+rest[i+4*r+1]*p[1]+rest[i+4*r+2]*p[2]+rest[i+4*r+3]-p[r])<.01,n);
}
console.log('Stands '+info.height.toFixed(2)+' m tall in '+triangles+' triangles. Recovers from tilts, shaking and '+Object.keys(home).length+' kinds of pulling about.');
// A simultaneous pull stretches both sleeves, then the springs relax.
S=make();
for(const s of ['L','R'])S.held.set(s,{point:S.points['hand'+s],goal:[s==='L'?1.85:-1.85,1.55,0]});
run(S,.55);
for(const s of ['L','R']){
 assert(S.reach[s]>1.55&&S.reach[s]<2.1);
 assert(vec.gap(S.points['hand'+s].x,S.held.get(s).goal)<.08);
}
S.held.clear();run(S,.09);assert(S.reach.L<1.4);
run(S,6);assert.deepEqual(S.reach,{L:1,R:1});standing(S,'After stretching both arms');
S.held.set(1,{point:S.points.footL,goal:[1.96,.12,0]});run(S,.6);
assert(S.stride.L>1.35);S.held.clear();run(S,7);standing(S,'After stretching a leg');
assert.deepEqual(S.stride,{L:1,R:1});
console.log('Both sleeves and a trouser leg stretched and sprung back.');
