'use strict';
// Run with node tools/check_shadows.cjs. Distances in the portrait are metres.
const assert=require('node:assert/strict');
const {trace}=require('../shadows.js');
const size=64;
function triangle(height,move=0){
 return {positions:new Float32Array([-.09,-.067,height,.09,-.067,height,0,.113,height]),
  indices:new Uint16Array([0,1,2]),
  transform:[1,0,0,0,0,1,0,0,0,0,1,0,move,0,0,1]};
}
function cast(meshes,yaw=0,light=[0,0,1]){
 return trace({meshes,light,yaw,pitch:0,size},()=>{});
}
const at=(result,x,y)=>result.depth[(y+size/2)*size+x+size/2];
const close=(x,y)=>assert(Math.abs(x-y)<1e-6);
for(const heights of [[.09,-.04],[-.04,.09]]){
 const result=cast(heights.map(h=>triangle(h)));
 close(at(result,0,0),.09);
 assert.equal(at(result,20,0),-1);
}
const shifted=cast([triangle(.07,.16)]);
assert.equal(at(shifted,0,0),-1);
close(at(shifted,18,0),.07);
close(at(cast([triangle(.08)],Math.PI),0,0),-.08);
close(at(cast([triangle(.08)],Math.PI/2,[1,0,0]),0,0),.08);
console.log('Shadow rays resolve the closest surface, missed rays, transforms and light direction.');
