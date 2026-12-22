'use strict';
// Check how a tracked face moves the portrait. Run node tools/check_track.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Track=require('../track.js');
const glb=fs.readFileSync(path.join(__dirname,'..','gnm.glb')),doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
const known=new Set(doc.meshes[0].extras.targetNames);
const PAIRS=['browDown','browOuterUp','cheekSquint','eyeBlink','eyeLookDown','eyeLookIn','eyeLookOut','eyeLookUp','eyeSquint','eyeWide','mouthDimple','mouthFrown','mouthLowerDown','mouthPress','mouthSmile','mouthStretch','mouthUpperUp','noseSneer'];
const names=['browInnerUp','cheekPuff','jawForward','jawLeft','jawOpen','jawRight','mouthClose','mouthFunnel','mouthLeft','mouthPucker','mouthRight','mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper',...PAIRS.flatMap(n=>[n+'Left',n+'Right'])];
const turned=(a,i)=>{const c=Math.cos(a),s=Math.sin(a);return i===1?[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,-35,1]:i===0?[1,0,0,0,0,c,s,0,0,-s,c,0,0,0,-35,1]:[c,s,0,0,-s,c,0,0,0,0,1,0,0,0,-35,1]};
const face=(values={},matrix=turned(0,1))=>({values:{...Object.fromEntries(names.map(n=>[n,.1])),...values},matrix});
const rest=Track.neutral(Array.from({length:10},()=>face())),go=(v,m,mirror)=>Track.shapes(face(v,m),rest,mirror);
// A resting face leaves him at rest, wherever the phone is held.
assert.deepEqual(go().weights,{});
const low=Track.neutral([face({},turned(-.3,0))]);
assert(Math.abs(Track.shapes(face({},turned(-.3,0)),low).head.nod)<1e-9);
// Every reading on its own gives shapes the head has, within range.
for(const n of names)for(const v of [0,.5,1])for(const mirror of [true,false]){
 const o=go({[n]:v},undefined,mirror);
 for(const [k,w] of Object.entries(o.weights)){assert(known.has(k),n+' moves unknown '+k);assert(w>0&&w<=1)}
 assert([...o.gaze,...Object.values(o.head)].every(Number.isFinite));
}
// Your left is his right, unless the mirror is off.
assert(go({eyeBlinkLeft:.8}).weights.eyes_closed_r>.9&&!go({eyeBlinkLeft:.8}).weights.eyes_closed_l);
assert(go({eyeBlinkLeft:.8},undefined,false).weights.eyes_closed_l>.9);
assert(go({mouthSmileRight:.8}).weights.lip_corner_puller_l>.7);
for(const mirror of [true,false]){
 const s=mirror?-1:1,look=go({eyeLookOutLeft:.8,eyeLookInRight:.8},undefined,mirror);
 assert(Math.abs(go({},turned(.3,1),mirror).head.turn-s*.29)<.02);
 assert(Math.abs(go({},turned(.25,2),mirror).head.tilt-s*.23)<.02);
 assert(Math.abs(go({},turned(.2,0),mirror).head.nod-.19)<.02);
 assert(look.gaze[0]*s>.2&&look.weights[s>0?'eyes_look_left_l':'eyes_look_right_l']>.5);
}
assert(Math.abs(go({},turned(1.4,1)).head.turn)<.86);
// Nearly level lids are one blink. A real wink stays a wink.
const blink=go({eyeBlinkLeft:.62,eyeBlinkRight:.52}).weights;
assert(Math.abs(blink.eyes_closed_l-blink.eyes_closed_r)<.02);
// Noise shrinks when he is still, and quick moves arrive within three frames.
const f=Track.steady();let seed=9,worst=0;const noise=()=>((seed=(seed*16807)%2147483647)/2147483647-.5)*.04;
for(let i=0;i<120;i++){const v=f('turn',noise(),1/30);if(i>20)worst=Math.max(worst,Math.abs(v))}
assert(worst<.013,'still too shaky: '+worst);
let v=0;for(let i=0;i<3;i++)v=f('turn',.5,1/30);assert(v>.4,'too slow: '+v);
f('eyes_closed_l',0,1/30);v=f('eyes_closed_l',1,1/30);assert(v>.6,'blinks lag: '+v);
console.log(`${names.length} readings move only shapes the head has. Sides, mirror, turns and smoothing are right.`);
