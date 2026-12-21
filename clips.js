'use strict';

// Export on a fixed clock, so a slow render doesn't push the lips behind the audio.
const Clips=(()=>{
 const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
 const bytes=(...arr)=>new Uint8Array(arr);
 const le=n=>[n&255,n>>8&255];

 // Build a 256-colour palette from the portrait, then reuse it across frames.
 function palette(rgba,transparent){
  // GIF has binary alpha. Reserve index zero and quantize only visible pixels.
  const first=transparent?1:0;
  const clear=(p,i)=>transparent&&p[i+3]<128;
  const hist=new Uint32Array(32768),map=new Int16Array(32768).fill(-1);
  const key=(p,i)=>(p[i]>>3)<<10|(p[i+1]>>3)<<5|p[i+2]>>3;
  for(let i=0;i<rgba.length;i+=4)if(!clear(rgba,i))hist[key(rgba,i)]++;
  const colors=[];
  for(let k=0;k<hist.length;k++)if(hist[k])colors.push([k>>10,k>>5&31,k&31,hist[k]]);
  function box(list){
   let axis=0,range=0;
   for(let j=0;j<3;j++){
    let lo=32,hi=0;
    for(const c of list){lo=Math.min(lo,c[j]);hi=Math.max(hi,c[j])}
    if(hi-lo>range){range=hi-lo;axis=j}
   }
   const weight=list.reduce((s,c)=>s+c[3],0);
   return {list,axis,weight,score:range*Math.sqrt(weight)};
  }
  const boxes=[box(colors)];
  while(boxes.length<256-first){
   boxes.sort((a,b)=>b.score-a.score);
   if(!boxes[0].score)break;
   const {list,axis,weight}=boxes.shift();
   list.sort((a,b)=>a[axis]-b[axis]);
   let i=0,sum=0;
   while(i<list.length-1&&sum<weight/2)sum+=list[i++][3];
   boxes.push(box(list.slice(0,i)),box(list.slice(i)));
  }
  const table=new Uint8Array(768);
  boxes.forEach(({list,weight},i)=>{
   for(let j=0;j<3;j++)table[3*(i+first)+j]=Math.round(8*list.reduce((s,c)=>s+c[j]*c[3],0)/weight+4);
  });
  function index(k){
   if(map[k]>=0)return map[k];
   const r=(k>>10)*8+4,g=(k>>5&31)*8+4,b=(k&31)*8+4;
   let best=Infinity;
   for(let i=first;i<boxes.length+first;i++){
    const d=(table[3*i]-r)**2+(table[3*i+1]-g)**2+(table[3*i+2]-b)**2;
    if(d<best){best=d;map[k]=i}
   }
   return map[k];
  }
  return {table,index:(p,i)=>clear(p,i)?0:index(key(p,i))};
 }
 function lzw(pixels,pal){
  const codes=new Map(),out=[];
  let width=9,next=258,bits=0,buffer=0;
  function write(v){
   buffer|=v<<bits;bits+=width;
   while(bits>=8){out.push(buffer&255);buffer>>>=8;bits-=8}
  }
  write(256);
  let prev=pal.index(pixels,0);
  for(let i=4;i<pixels.length;i+=4){
   const c=pal.index(pixels,i),key=prev*256+c;
   if(codes.has(key)){prev=codes.get(key);continue}
   write(prev);
   if(next===1<<width&&width<12)width++;
   if(next===4096){write(256);codes.clear();width=9;next=258}
   else codes.set(key,next++);
   prev=c;
  }
  write(prev);
  if(next===1<<width&&width<12)width++;
  write(257);
  if(bits)out.push(buffer&255);
  const data=new Uint8Array(out.length+Math.ceil(out.length/255)+2);
  let pos=0;data[pos++]=8;
  for(let i=0;i<out.length;i+=255){
   const chunk=out.slice(i,i+255);
   data[pos++]=chunk.length;data.set(chunk,pos);pos+=chunk.length;
  }
  return data;
 }
 async function gif({ctx,size,duration,render,transparent=false}){
  const parts=['GIF89a',bytes(...le(size),...le(size),247,0,0)];
  let pal;
  const count=Math.max(2,Math.round(duration*10));
  for(let i=0;i<count;i++){
   render(i*duration/count);
   const pixels=ctx.getImageData(0,0,size,size).data;
   if(!pal){
    pal=palette(pixels,transparent);
    parts.push(pal.table,bytes(33,255,11),'NETSCAPE2.0',bytes(3,1,0,0,0));
   }
   // Restore the transparent background after each sticker frame to avoid trails.
   const delay=Math.round((i+1)*100*duration/count)-Math.round(i*100*duration/count);
   parts.push(bytes(33,249,4,transparent?9:4,...le(delay),0,0,44,0,0,0,0,...le(size),...le(size),0),lzw(pixels,pal));
   await wait();
  }
  return new Blob([...parts,bytes(59)],{type:'image/gif'});
 }

 // Single-cluster WebM. All timecodes fit in signed 16-bit milliseconds
 // because takes are capped at ten seconds. Every movie has a known duration.
 function webm(width,size,duration,fps,audio,packets){
  const utf=s=>new TextEncoder().encode(s);
  function uint(v){
   const a=[v&255];while(v>=256){v=Math.floor(v/256);a.unshift(v&255)}
   return bytes(...a);
  }
  function el(id,value){
   if(typeof value==='number')value=uint(value);
   if(typeof value==='string')value=utf(value);
   let n=1;
   while(value.length>=2**(7*n)-1)n++;
   return [uint(id),uint(2**(7*n)+value.length),value];
  }
  function group(id,...fields){
   const data=new Uint8Array(fields.flat().reduce((n,b)=>n+b.length,0));
   let i=0;for(const f of fields.flat()){data.set(f,i);i+=f.length}
   return el(id,data);
  }
  function real(v){const a=new Uint8Array(8);new DataView(a.buffer).setFloat64(0,v);return a}
  const header=group(0x1a45dfa3,el(0x4286,1),el(0x42f7,1),el(0x42f2,4),el(0x42f3,8),el(0x4282,'webm'),el(0x4287,4),el(0x4285,2));
  const info=group(0x1549a966,el(0x2ad7b1,1000000),el(0x4489,real(duration*1000)),el(0x4d80,'Face'),el(0x5741,'Face'));
  const tracks=[group(0xae,el(0xd7,1),el(0x73c5,1),el(0x83,1),el(0x86,'V_VP8'),el(0x23e383,Math.round(1e9/fps)),
   group(0xe0,el(0xb0,width),el(0xba,size)))];
  if(audio){
   const opus=bytes(...utf('OpusHead'),1,1,...le(312),128,187,0,0,0,0,0);
   tracks.push(group(0xae,el(0xd7,2),el(0x73c5,2),el(0x83,2),el(0x86,'A_OPUS'),el(0x63a2,opus),
    el(0x56aa,6500000),el(0x56bb,80000000),group(0xe1,el(0xb5,real(48000)),el(0x9f,1))));
  }
  packets.sort((a,b)=>a.time-b.time);
  const blocks=packets.map(({track,time,key,data})=>{
   const block=new Uint8Array(4+data.length);
   block.set([128+track,time>>8,time&255,key?128:0]);block.set(data,4);
   return el(0xa3,block);
  });
  const segment=group(0x18538067,info,group(0x1654ae6b,...tracks),group(0x1f43b675,el(0xe7,0),...blocks));
  return new Blob([...header,...segment],{type:'video/webm'});
 }
 async function encode(job,video,audio){
  const {ctx,size,duration,sound,render}=job;
  const packets=[];
  let error;
  function output(track){
   return chunk=>{
    const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
    packets.push({track,time:Math.max(0,Math.round(chunk.timestamp/1000)),key:chunk.type==='key',data});
   };
  }
  const v=new VideoEncoder({output:output(1),error:e=>error=e});
  const a=sound?new AudioEncoder({output:output(2),error:e=>error=e}):null;
  try{
   if(a){
    a.configure(audio);
    const channel=sound.getChannelData(0);
    for(let i=0;i<channel.length;i+=960){
     const pcm=new AudioData({format:'f32',numberOfChannels:1,sampleRate:48000,
      numberOfFrames:Math.min(960,channel.length-i),timestamp:Math.round(i*1e6/48000),data:channel.subarray(i,i+960)});
     a.encode(pcm);pcm.close();
    }
    await a.flush();
   }
   v.configure(video);
   for(let i=0;i<Math.ceil(duration*video.framerate);i++){
    if(error)throw error;
    render(i/video.framerate);
    const f=new VideoFrame(ctx.canvas,{timestamp:Math.round(i*1e6/video.framerate)});
    v.encode(f,{keyFrame:i%video.framerate===0});f.close();
    if(v.encodeQueueSize>5)await v.flush();
    await wait();
   }
   await v.flush();
   if(error)throw error;
   return webm(ctx.canvas.width,size,duration,video.framerate,!!a,packets);
  }finally{
   if(v.state!=='closed')v.close();
   if(a&&a.state!=='closed')a.close();
  }
 }
 // Native recording for browsers that lack VP8 or Opus WebCodecs encoders.
 async function nativeMovie({ctx,sound,ac,render,duration}){
  const stream=ctx.canvas.captureStream(24);
  let source,rec;
  try{
   if(sound){
    const out=ac.createMediaStreamDestination();
    source=ac.createBufferSource();source.buffer=sound;source.connect(out);
    stream.addTrack(out.stream.getAudioTracks()[0]);
   }
   const mimeType=['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
   rec=new MediaRecorder(stream,mimeType?{mimeType}:{});
   const chunks=[];let failed=false;
   const stopped=new Promise(resolve=>{rec.onstop=resolve;rec.onerror=()=>{failed=true;resolve()}});
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   render(0);rec.start();source?.start();
   const start=performance.now();
   while(!failed){
    await new Promise(r=>setTimeout(r,30));
    const t=(performance.now()-start)/1000;
    if(t>=duration)break;
    render(t);
   }
   if(rec.state!=='inactive')rec.stop();
   await stopped;
   if(failed||!chunks.length)throw Error('Recording failed');
   return new Blob(chunks,{type:rec.mimeType||chunks[0].type});
  }finally{
   if(rec&&rec.state!=='inactive')rec.stop();
   source?.disconnect();stream.getTracks().forEach(t=>t.stop());
  }
 }
 async function movie(job){
  const video={codec:'vp8',width:job.ctx.canvas.width,height:job.size,bitrate:2300000,framerate:24};
  const audio={codec:'opus',numberOfChannels:1,sampleRate:48000,bitrate:72000};
  if(window.VideoEncoder&&window.VideoFrame&&(!job.sound||window.AudioEncoder&&window.AudioData)
     &&(await VideoEncoder.isConfigSupported(video)).supported&&(!job.sound||(await AudioEncoder.isConfigSupported(audio)).supported)){
   return encode(job,video,audio);
  }
  return nativeMovie(job);
 }
 return {gif,movie};
})();
