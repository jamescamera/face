'use strict';

(()=>{
 const panel=$('#voice'),status=$('#audioStatus'),timer=$('#timer'),limit=10;
 const meter=Array.from({length:36},()=>$('#meter').appendChild(document.createElement('i')));
 let state='idle',context,stream,input,processor,source,take,animation,timeout;
 let token=0,rig,resume=false,wasNeutral,wasSpin,mod;
 const open=()=>!panel.hidden;
 const recording=()=>state==='record'||state==='live';
 const fmt=t=>t.toFixed(1)+'s';
 function levels(value,lit=true){
  for(let i=0;i<meter.length;i++){
   const v=i===meter.length-1?value:+meter[i+1].dataset.v||0;
   meter[i].dataset.v=v;
   meter[i].style.height=3+v*23+'px';
   meter[i].classList.toggle('lit',lit&&v>.04);
  }
 }
 function ui(next,message){
  state=next;
  const idle=state==='idle',busy=state==='export',waiting=state==='request';
  for(const [id,action,name] of [['liveMic','live','Live'],['record','record','Record'],['replay','play','Replay']]){
   const button=$('#'+id),active=state===action;
   button.disabled=(!active&&!idle)||(action==='play'&&!take);
   button.setAttribute('aria-pressed',active);
   (button.querySelector('span')||button).textContent=active?'Stop':name;
  }
  $('#erase').disabled=!idle||!take;
  for(const b of [$('#movie'),$('#gif')]){b.hidden=busy||waiting;b.disabled=!idle}
  $('#cancelTake').hidden=!busy&&!waiting;
  $('#exportLabel').textContent=waiting?'Microphone':busy?'Rendering…':take?'Save recording':'3s performance';
  status.textContent=message||(take?'Movie includes audio. GIF loops silently.':'Record up to 10s. Audio stays on this device.');
  if(idle){
   timer.textContent=fmt(take?.duration||0);
   meter.forEach((bar,i)=>{
    const v=take?take.frames[Math.floor(i*take.frames.length/meter.length)].open:0;
    bar.dataset.v=v;bar.style.height=3+v*23+'px';bar.classList.toggle('lit',v>.04);
   });
  }
  document.body.classList.toggle('encoding',busy);
  $('header').inert=busy;
  $('#stage').inert=busy;
 }
 // A short-time energy envelope opens the jaw. High-frequency energy
 // favours a wider, shallower mouth over a rounded vowel shape.
 function features(samples,rate,last){
  let energy=0,high=0,low=0;
  const a=1-Math.exp(-2*Math.PI*1150/rate);
  for(const v of samples){
   low+=a*(v-low);energy+=v*v;high+=(v-low)**2;
  }
  const level=Math.sqrt(energy/samples.length);
  const target=clamp(Math.log1p(Math.max(0,level-.006)*50)/2.3,0,1);
  const bright=clamp(2*Math.sqrt(high/(energy+1e-9))-.3,0,1);
  return {open:last?last.open+(target-last.open)*(target>last.open ? .73 : .42):target,
   bright:last ? last.bright*.45+bright*.55 : bright};
 }
 function speech(t,{open,bright}){
  const s=rig.speech;
  const set=(name,v)=>{const k=rig.names.indexOf(name);if(k>=0)s.weights[k]=v};
  const both=(name,v)=>{set(name+'_l',v);set(name+'_r',v)};
  const round=open*(1-bright);
  set('jaw_drop',open*(.60-.29*bright));
  both('lip_pucker',round*.31);
  both('lip_stretcher',open*bright*.48);
  both('lower_lip_depressor',open*.18);
  both('upper_lip_raiser',open*.10);
  both('cheek_raiser',open*.09);
  both('inner_brow_raiser',open*.17);
  const blink=Math.max(0,1-Math.abs((t+.95)%3.1-2.1)/.11);
  both('eyes_closed',blink);
  const nod=.014*Math.sin(t*4)+.016*open,turn=.036*Math.sin(t*1.8);
  s.rotation=product([Math.sin(nod),0,0,Math.cos(nod)],[0,Math.sin(turn),0,Math.cos(turn)]);
  pose(rig,0,true);
 }
 const quiet={open:0,bright:0};
 function prepareSpeech(){
  rig.speech={weights:new Float32Array(rig.names.length),
   mask:rig.names.map(n=>/^(jaw_|mouth_|lip_(pucker|funneler|pressor|stretcher))/.test(n)?1:0)};
  speech(0,quiet);
 }
 function at(t){
  const f=(t+.015)*take.rate/1024,i=Math.floor(f),k=f-i;
  const a=take.frames[i]||quiet,b=take.frames[i+1]||quiet;
  return {open:a.open+(b.open-a.open)*k,bright:a.bright+(b.bright-a.bright)*k};
 }
 async function audio(){
  if(!context||context.state==='closed'){
   context=new AudioContext({sampleRate:48000});
   mod=null;
  }
  await context.resume();
  return context;
 }
 function release(){
  clearTimeout(timeout);cancelAnimationFrame(animation);
  if(source){source.onended=null;source.stop();source.disconnect();source=null}
  if(processor){processor.port.onmessage=null;processor.disconnect();processor=null}
  input?.disconnect();input=null;
  if(stream)for(const track of stream.getTracks())track.stop();
  stream=null;
 }
 let capture;
 function stop(message){
  token++;
  release();
  if(state==='record'&&capture){
   const {data,length,frames,rate}=capture;
   if(length>=rate*.2){
    const buffer=context.createBuffer(1,length,rate);
    buffer.copyToChannel(data.subarray(0,length),0);
    take={frames,rate,buffer,duration:buffer.duration};
   }else message=message||'Too short. Try recording for at least a second.';
  }
  capture=null;
  ui('idle',message);
  if(open()&&rig?.speech&&current.rigs[0]===rig){speech(0,quiet);draw()}
 }
 async function listen(kind){
  if(recording()){stop();return}
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){
   ui('idle','Microphone unavailable. Open the site in a secure browser.');return;
  }
  const id=++token;
  ui('request','Allow microphone access to start.');
  try{
   const ac=await audio();
   if(id!==token)return;
   if(!mod)mod=ac.audioWorklet.addModule('mic-worklet.js').catch(e=>{mod=null;throw e});
   await mod;
   if(id!==token)return;
   const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
   if(id!==token){mic.getTracks().forEach(t=>t.stop());return}
   stream=mic;
   input=ac.createMediaStreamSource(mic);
   processor=new AudioWorkletNode(ac,'portrait-mic',{outputChannelCount:[1]});
   const rate=ac.sampleRate;
   if(kind==='record')capture={data:new Float32Array(limit*rate),frames:[],length:0,rate};
   let latest=quiet,elapsed=0,painted=-1;
   ui(kind,kind==='record'?'Recording · tap Stop or wait 10s':'Live mic · no recording or audio feedback');
   timer.textContent='0.0s';
   function paint(){
    if(token!==id)return;
    if(elapsed===painted){animation=requestAnimationFrame(paint);return}
    painted=elapsed;
    speech(elapsed,latest);draw();levels(latest.open);
    timer.textContent=fmt(elapsed);
    animation=requestAnimationFrame(paint);
   }
   processor.port.onmessage=({data})=>{
    if(id!==token)return;
    latest=features(data,rate,latest);
    elapsed+=data.length/rate;
    if(capture){
     const chunk=data.subarray(0,capture.data.length-capture.length);
     capture.data.set(chunk,capture.length);capture.length+=chunk.length;
     capture.frames.push(latest);
     if(capture.length===capture.data.length)stop();
    }
   };
   mic.getAudioTracks()[0].onended=()=>{if(id===token)stop('Microphone disconnected.')};
   input.connect(processor);processor.connect(ac.destination);
   animation=requestAnimationFrame(paint);
   if(kind==='record')timeout=setTimeout(()=>{if(token===id)stop()},(limit+.3)*1000);
  }catch(e){
   console.warn('Microphone unavailable',e.name,e.message);
   if(token===id)stop(e.name==='NotAllowedError'?'Mic blocked. Allow access in your browser and try again.':'Can’t open the microphone. Check your input and retry.');
  }
 }
 async function replay(){
  if(state==='play'){stop();return}
  if(!take)return;
  const id=++token;
  ui('play','Playing your recording');
  try{
   const ac=await audio();
   if(token!==id)return;
   source=ac.createBufferSource();source.buffer=take.buffer;source.connect(ac.destination);
   const start=ac.currentTime;
   source.onended=()=>{if(token===id)stop()};
   source.start(start);
   function paint(){
    if(token!==id)return;
    const t=Math.min(take.duration,ac.currentTime-start),f=at(t);
    speech(t,f);draw();levels(f.open);timer.textContent=fmt(t);
    animation=requestAnimationFrame(paint);
   }
   paint();
  }catch{if(token===id)stop('Playback failed. Try again.')}
 }
 async function save(kind){
  const id=++token,isGif=kind==='gif',size=isGif?360:640,duration=take?.duration||3;
  const output=document.createElement('canvas');output.width=output.height=size;
  const ctx=output.getContext('2d',{alpha:false,willReadFrequently:isGif});
  const bg=ctx.createRadialGradient(size*.46,size*.35,0,size*.5,size*.5,size*.75);
  bg.addColorStop(0,'#fffefa');bg.addColorStop(1,'#dedfd9');
  ui('export',isGif?'Making a silent loop…':'Making your movie…');
  const saved=rig.speech;
  if(!take)rig.speech=null;
  function render(t){
   if(id!==token)throw Error('Cancelled');
   if(take)speech(t,at(t));
   else{
    const span=rig.duration,phase=((clock+direction*t*speed)%(2*span)+2*span)%(2*span);
    pose(rig,span-Math.abs(phase-span));
   }
   draw(size);
   ctx.fillStyle=isGif?'#efefe9':bg;ctx.fillRect(0,0,size,size);
   ctx.drawImage(canvas,0,0);
   $('#exportLabel').textContent='Rendering '+Math.floor(t/duration*100)+'%';
  }
  try{
   if(take&&!isGif)await audio();
   if(token!==id)return;
   const blob=await Clips[kind]({ctx,render,size,duration,sound:take?.buffer,ac:context});
   if(token!==id)return;
   const ext=isGif?'gif':blob.type.includes('mp4')?'mp4':'webm';
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);link.download='Face-'+(take?'voice':'performance')+'.'+ext;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   ui('idle',ext.toUpperCase()+' ready. Check your downloads.');
  }catch{
   if(token===id)ui('idle',isGif?'GIF failed. Try a shorter clip.':'Movie export failed in this browser. Try GIF.');
  }finally{
   if(token===id){rig.speech=saved;speech(0,quiet);draw()}
  }
 }
 function cancel(){
  if(state==='export'&&!rig.speech)prepareSpeech();
  stop();
 }
 function closeVoice(){
  if(!open())return;
  cancel();
  panel.hidden=true;
  document.body.classList.remove('voice-open');
  $('#talk').setAttribute('aria-expanded',false);
  rig.speech=null;
  neutral=wasNeutral;
  if(current.rigs[0]===rig){
   updatePose();draw();
   if(resume)perform(true);
   if(wasSpin)spin(true);
  }
  rig=null;
  context?.suspend().catch(()=>{});
 }
 window.closeVoice=closeVoice;
 $('#talk').onclick=()=>{
  rig=current.rigs[0];if(!rig)return;
  resume=performing;wasSpin=spinning;wasNeutral=neutral;
  hideHint();openPanel(false);spin(false);perform(false);
  panel.hidden=false;document.body.classList.add('voice-open');
  $('#talk').setAttribute('aria-expanded',true);
  prepareSpeech();ui('idle');draw();
  $('#liveMic').focus({preventScroll:true});
 };
 $('#exitVoice').onclick=()=>{closeVoice();$('#talk').focus()};
 $('#liveMic').onclick=()=>listen('live');
 $('#record').onclick=()=>listen('record');
 $('#replay').onclick=replay;
 $('#erase').onclick=()=>{take=null;ui('idle','Recording deleted.')};
 $('#gif').onclick=()=>save('gif');
 $('#movie').onclick=()=>save('movie');
 $('#cancelTake').onclick=cancel;
 document.addEventListener('keydown',e=>{
  if(open()&&e.key==='Escape'){if(state==='idle')$('#exitVoice').click();else cancel()}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&open()&&state!=='idle')cancel()});
 window.addEventListener('pagehide',closeVoice);
})();
