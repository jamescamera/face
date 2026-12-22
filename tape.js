'use strict';

// Films the portrait while the camera drives him: an upright clip with sound,
// and with the person in the top half if they want to be seen.
const Tape=(()=>{
 const W=720,H=1280,LIMIT=60;
 // MP4 first. Most apps refuse WebM.
 const TYPES=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.4D401F,mp4a.40.2','video/mp4;codecs=avc1.64001F,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
 const refused=new Set();
 const types=()=>TYPES.filter(t=>!refused.has(t)&&MediaRecorder.isTypeSupported(t));
 const able=()=>!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&types().length);
 const PAPER=[['#fffefa','#ecece7','#d9dad4'],['#fff1cc','#ecc49c','#cd956e'],['#b7b7b7','#898989','#525252']];
 // Where a picture of w by h goes to fill a box, or to stand in it.
 function place(w,h,x,y,bw,bh,k){return {x:x+(bw-w*k)/2,y:y+(bh-h*k)/2,w:w*k,h:h*k}}
 function layout({w,h,close,both}){
  const top=both?H/2:0,room=H-top;
  const fill=Math.max(W/w,room/h),k=both&&!close?Math.min(fill,room/h*1.12):fill;
  return {top,room,k,...place(w,h,0,top,W,room,k)};
 }
 // Fill a box with the camera's picture and keep the face in the middle of it.
 function crop(w,h,bw,bh,[fx,fy]){
  const k=Math.max(bw/w,bh/h),at=(size,room,f)=>Math.min(0,Math.max(room-size,room/2-f*size));
  return {x:at(w*k,bw,fx),y:at(h*k,bh,fy),w:w*k,h:h*k};
 }
 const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

 // mic is a stream or null. you is the camera's video element or null.
 function start({mic,you,face,mirror,context,onend}){
  const page=document.createElement('canvas');page.width=W;page.height=H;
  const x=page.getContext('2d',{alpha:false}),picture=page.captureStream(30),chunks=[];
  let held=null,source=null,rec=null,began=0,over=false,broken=false;
  function frame(){
   if(over)return;
   const w=canvas.clientWidth,h=canvas.clientHeight,at=layout({w,h,close:scale>1.25,both:!!you});
   const [centre,middle,edge]=PAPER[lighting],bg=x.createRadialGradient(W*.48,at.top+at.room*.36,0,W*.5,at.top+at.room*.5,Math.hypot(W,at.room)*.62);
   bg.addColorStop(0,centre);bg.addColorStop(.67,middle);bg.addColorStop(1,edge);
   x.fillStyle=bg;x.fillRect(0,at.top,W,at.room);
   x.save();x.beginPath();x.rect(0,at.top,W,at.room);x.clip();
   // The soft shadow under him is part of the page, so it is painted again here.
   const ground=$('#shadow').style,r=parseFloat(ground.width)*at.k/2,dark=+ground.opacity;
   if(r>0&&dark>0){
    x.save();x.translate(W/2,at.y+parseFloat(ground.top)*at.k);x.scale(1,.11);
    const g=x.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,`rgba(35,37,28,${.34*dark})`);g.addColorStop(1,'rgba(35,37,28,0)');
    x.fillStyle=g;x.fillRect(-r,-r,2*r,2*r);x.restore();
   }
   x.drawImage(canvas,at.x,at.y,at.w,at.h);x.restore();
   if(you?.videoWidth){
    // Drift after the face, so small movements don't shake the picture.
    const f=face?.();if(f)held=held?held.map((v,i)=>v+(f[i]-v)*.04):f;
    const v=crop(you.videoWidth,you.videoHeight,W,at.top,held||[.5,.5]);
    x.save();x.beginPath();x.rect(0,0,W,at.top);x.clip();
    if(mirror){x.translate(W,0);x.scale(-1,1)}
    x.drawImage(you,v.x,v.y,v.w,v.h);x.restore();
   }
  }
  frame();
  const tracks=[...picture.getVideoTracks()];
  if(mic){
   try{
    // He moves a moment after you do. Hold the sound back to match his lips.
    source=context.createMediaStreamSource(mic);
    const late=context.createDelay(1),out=context.createMediaStreamDestination();
    late.delayTime.value=.08;source.connect(late).connect(out);tracks.push(...out.stream.getAudioTracks());
   }catch{source=null;tracks.push(...mic.getAudioTracks())}
  }
  const film=new MediaStream(tracks);
  const done=new Promise(resolve=>{
   for(const mimeType of types()){
    try{
     rec=new MediaRecorder(film,{mimeType,videoBitsPerSecond:6e6,audioBitsPerSecond:128e3});
     rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
     rec.onerror=()=>{broken=true;refused.add(mimeType);stop()};
     rec.onstop=()=>{if(!over)stop();resolve()};
     rec.start(1000);break;
    }catch{refused.add(mimeType);rec=null}
   }
   if(!rec){broken=true;resolve()}
   began=performance.now();
  }).then(()=>{
   over=true;source?.disconnect();picture.getTracks().forEach(t=>t.stop());
   if(broken||!chunks.length)return null;
   const type=(rec.mimeType||chunks[0].type||'video/webm').split(';')[0];
   return new File(chunks,'Face-copy.'+(type.includes('mp4')?'mp4':'webm'),{type});
  });
  let ended=0;
  const timer=setTimeout(()=>stop(),LIMIT*1000);
  function stop(){
   if(over)return done;
   ended=performance.now();over=true;clearTimeout(timer);
   if(rec&&rec.state!=='inactive')rec.stop();
   onend?.();
   return done;
  }
  return {frame,stop,done,seconds:()=>((ended||performance.now())-began)/1000};
 }
 return {able,start,layout,crop,clock,W,H,LIMIT};
})();
if(typeof module!=='undefined')module.exports=Tape;
