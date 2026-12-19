'use strict';
// Run from the repository root with Node 18 or newer.
// node tools/add_hair.cjs [output.glb]
const fs=require('node:fs');
const path=require('node:path');
const {portraitHair,hairGLB}=require('../hair.js');
const input=fs.readFileSync(path.join(__dirname,'..','gnm.glb'));
const file=process.argv[2]||'Face-Hair.glb';
const detail=fs.readFileSync(path.join(__dirname,'..','skin-detail.jpg'));
const blocks=hairGLB(input,portraitHair(),detail).map(v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength));
fs.writeFileSync(file,Buffer.concat(blocks),{flag:'wx'});
console.log('Wrote',file);
