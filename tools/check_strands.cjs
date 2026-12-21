'use strict';
// Run with node tools/check_strands.cjs from the project root.
const assert=require('node:assert/strict');
const {portraitHair}=require('../hair.js');
const {RIBBON,writeRibbon,ribbonIndices}=require('../strands.js');
const {vertices,indices,solid,strands}=portraitHair();
// Locks fill the front of the index buffer. Their texture coordinate is
// positive, while the fine tubes kept for the GLB are marked with -1.
const fine=i=>vertices[11*i+6]===-1;
assert(solid>0&&solid<indices.length&&solid%3===0);
assert(indices.subarray(0,solid).every(i=>!fine(i)));
assert(indices.subarray(solid).every(fine));
assert(strands.length>1000);
let triangles=0;
for(const {points,radius,shade} of strands){
 const count=points.length/3,data=new Float32Array(count*2*RIBBON);
 assert(points.every(v=>Number.isFinite(v)&&Math.abs(v)<.25)&&radius>0&&shade>0);
 assert.equal(writeRibbon(data,0,points,count,radius,shade),data.length);
 for(let v=0;v<data.length;v+=RIBBON){
  assert.equal(data[v+3],v/RIBBON%2?1:-1);
  assert(data[v+4]>0&&data[v+5]>=0&&data[v+5]<=1);
  assert(Math.abs(Math.hypot(data[v+8],data[v+9],data[v+10])-1)<1e-5);
 }
 assert.equal(data[data.length-RIBBON+5],0);
 triangles+=2*(count-1);
}
// Neighbouring strands must never share a triangle.
assert.deepEqual([...ribbonIndices([2,3])],[0,1,2,1,3,2,4,5,6,5,7,6,6,7,8,7,9,8]);
console.log(strands.length,'loose strands in',triangles,'triangles, separate from',solid/3,'in the locks.');
