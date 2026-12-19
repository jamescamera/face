'use strict';
// Run with node tools/check_bust.cjs [path-to-Photo.glb] from the project root.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {portraitHair,hairGLB}=require('../hair.js');
const path=require('node:path');
const asset=name=>fs.readFileSync(path.join(__dirname,'..',name));
const bytes=process.argv[2]?fs.readFileSync(process.argv[2]):Buffer.concat(
 hairGLB(asset('gnm.glb'),portraitHair(),asset('skin-detail.jpg'))
 .map(v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength)));
assert.equal(bytes.readUInt32LE(8),bytes.length);
const end=20+bytes.readUInt32LE(12);
const doc=JSON.parse(bytes.subarray(20,end));
function read(id){
 const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
 const Type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
 const size={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type];
 return new Type(bytes.buffer,bytes.byteOffset+end+8+v.byteOffset+(a.byteOffset||0),a.count*size);
}
// The animated Photo export must keep the groom attached to the head.
const hairIndex=doc.meshes.findIndex(m=>m.name==='Swept hair');
assert(hairIndex>=0);
const hair=doc.meshes[hairIndex].primitives[0];
const head=doc.nodes.find(n=>n.name==='head');
assert(head.children.some(i=>doc.nodes[i].mesh===hairIndex));
const positions=read(hair.attributes.POSITION),normals=read(hair.attributes.NORMAL);
const indices=read(hair.indices),colours=read(hair.attributes.COLOR_0);
assert(positions.length>0&&positions.every(Number.isFinite));
assert.equal(normals.length,positions.length);
assert.equal(colours.length,positions.length/3*4);
assert(indices.length>0&&indices.length%3===0&&indices.every(i=>3*i<positions.length));
for(let k=0;k<normals.length;k+=3){
 assert(Math.abs(Math.hypot(normals[k],normals[k+1],normals[k+2])-1)<1e-5);
}
console.log('Hair attached to head with',indices.length/3,'triangles.');
const skin=doc.meshes[0].primitives.find(p=>doc.materials[p.material].name==='Skin');
const base=doc.meshes.find(m=>m.name==='Bust base').primitives[0];
const neck=doc.nodes.findIndex(n=>n.name==='neck');
const child=doc.nodes.findIndex(n=>n.mesh===doc.meshes.findIndex(m=>m.name==='Bust base'));
assert(doc.nodes[neck].children.includes(child));
const joint=doc.skins[0].joints.indexOf(neck);
const inverse=read(doc.skins[0].inverseBindMatrices);
assert.deepEqual(doc.nodes[child].matrix,Array.from(inverse.slice(16*joint,16*joint+16)));

// Weld by position across UV seams. Every edge under the shoulders must
// occur once in each direction, including the join between the two meshes.
const edges=new Set(),points=new Map(),rim=new Set();
for(const part of [skin,base]){
 const pos=read(part.attributes.POSITION),ix=read(part.indices);
 assert(pos.every(Number.isFinite)&&read(part.attributes.NORMAL).every(Number.isFinite));
 const id=i=>pos.slice(3*i,3*i+3).join(',');
 for(let i=0;i<pos.length/3;i++){
  const key=id(i);
  if(part===skin){
   if(!points.has(key))points.set(key,[]);
   points.get(key).push(i);
  }else if(points.has(key))rim.add(key);
 }
 for(let k=0;k<ix.length;k+=3)for(let j=0;j<3;j++){
  const a=ix[k+j],b=ix[k+(j+1)%3];
  assert(3*a+2<pos.length);
  if(pos[3*a+1]>=-.130||pos[3*b+1]>=-.130)continue;
  const u=id(a),v=id(b);
  assert.notEqual(u,v);
  assert(!edges.has(u+'>'+v));
  if(!edges.delete(v+'>'+u))edges.add(u+'>'+v);
 }
}
assert.equal(edges.size,0);
assert.equal(rim.size,110);
const weights=read(skin.attributes.WEIGHTS_0),joints=read(skin.attributes.JOINTS_0);
for(let k=0;k<weights.length;k+=4){
 const w=weights.subarray(k,k+4);
 assert(w.every(v=>v>=0&&v<=1));
 assert(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-5);
}
const ids=Array.from(rim).flatMap(key=>points.get(key));
for(const i of ids){
 assert.equal(joints[4*i],joint);
 assert.equal(weights[4*i],1);
}
for(const target of skin.targets.slice(0,doc.extras.frames)){
 const delta=read(target.POSITION);
 for(const i of ids)assert(delta.subarray(3*i,3*i+3).every(v=>v===0));
}
console.log('Base closed, rim bound to neck and aligned in all',doc.extras.frames,'frames.');
