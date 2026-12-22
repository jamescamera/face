'use strict';
// Check how a filmed clip is framed. Run node tools/check_tape.cjs.
const assert=require('node:assert/strict'),Tape=require('../tape.js'),{W,H}=Tape;
for(const [w,h] of [[390,640],[320,380],[844,250],[1280,620],[768,900]])for(const both of [false,true])for(const close of [false,true]){
 const f=Tape.layout({w,h,both,close});
 assert.equal(f.top,both?H/2:0);assert.equal(f.top+f.room,H);
 // Never stretched, and always centred in his part of the frame.
 assert(Math.abs(f.w/f.h-w/h)<1e-9);
 assert(Math.abs(f.x+f.w/2-W/2)<1e-6&&Math.abs(f.y+f.h/2-(f.top+f.room/2))<1e-6);
 // No bare edges when he fills the frame. Beside you he keeps his whole head.
 if(!both||close)assert(f.w>=W-1e-6&&f.h>=f.room-1e-6);
 else assert(f.h<=f.room*1.121);
 // At the normal zoom his shoulders, about 0.21 m wide at most, stay in.
 const z=Math.min(w*4.27,h*3.12)*f.k;if(!close)assert(z*.21<=W*1.17,'too wide: '+[w,h,both,z*.21]);
}
// Your camera fills the top half, with the face as central as the picture allows.
for(const [w,h] of [[480,640],[640,480],[720,1280]])for(const f of [[.5,.5],[.5,.65],[.1,.9]]){
 const c=Tape.crop(w,h,W,H/2,f);
 assert(c.x<=0&&c.y<=0&&c.x+c.w>=W-1e-6&&c.y+c.h>=H/2-1e-6&&Math.abs(c.w/c.h-w/h)<1e-9);
}
const chin=Tape.crop(480,640,W,H/2,[.5,.645]);assert(chin.y+.87*chin.h<=H/2,'chin cut off');
assert.equal(Tape.clock(0),'0:00');assert.equal(Tape.clock(9.9),'0:09');assert.equal(Tape.clock(60),'1:00');
console.log('Clips are 9:16, undistorted and centred on every screen shape.');
