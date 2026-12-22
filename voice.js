'use strict';

(()=>{
 const panel=$('#voice'),status=$('#audioStatus'),timer=$('#timer'),limit=10;
 const meter=Array.from({length:78},()=>$('#meter').appendChild(document.createElement('i')));
 let state='idle',context,stream,input,processor,source,take,animation,timeout;
 let token=0,rig,resume=false,wasNeutral,wasSpin,mod;
 const open=()=>!panel.hidden;
 const recording=()=>state==='record'||state==='live';
 const fmt=t=>t.toFixed(1)+'s';
 // Keep source audio immutable. Playback and both exports use the exact same cut.
 let previous=null,shared=null,intensity=1,drag=null;
 // The three-second silent scene is independent of any recorded takes.
 const silent={start:0,end:3,cues:[],history:[]};
 const scene=()=>take||silent;
 const duration=()=>scene().end-scene().start;
 const controls=$('#director'),scrub=$('#dirSeek');
 const pads=[...document.querySelectorAll('[data-cue]')];
 let directing=false,playhead=0,startedAt=0,playOffset=0;
 const soundClock=()=>take?context.currentTime:performance.now()/1000;
 const playTime=()=>clamp(soundClock()-startedAt+playOffset,0,duration());
 function showTime(t){
  const track=scene(),time=t+track.start;
  scrub.value=t;
  $('#dirTime').textContent=t.toFixed(2)+' / '+duration().toFixed(1)+'s';
  for(const pad of pads){
   const on=track.cues.some(c=>c.name===pad.dataset.cue&&Math.abs(c.time-time)<.085&&c.time>=track.start&&c.time<track.end);
   pad.setAttribute('aria-pressed',on);
  }
 }
 function drawTimeline(){
  const track=scene(),cues=Director.active(track);
  scrub.max=duration();
  const bars=[];
  for(let i=0;i<75;i++){
   const bar=document.createElement('i');
   let h=i%5===0?15:6;
   if(take){
    const a=(track.start+i*duration()/75)*track.rate/1024;
    const b=a+duration()*track.rate/1024/75;
    h=3;
    for(let k=Math.floor(a);k<b;k++)h=Math.max(h,3+25*(track.frames[k]?.level||0));
   }
   bar.style.height=h+'px';bars.push(bar);
  }
  $('#dirWave').replaceChildren(...bars);
  $('#dirMarks').replaceChildren(...cues.map(cue=>{
   const mark=document.createElement('i');
   mark.style.left=(100*(cue.time-track.start)/duration())+'%';
   if(cue.name==='Zoom')mark.className='camera';
   return mark;
  }));
  $('#undoCue').disabled=!track.history.length;
  $('#clearCues').disabled=!cues.length;
  showTime(playhead);
 }
 function preview(){
  speech(playhead,take?at(playhead):quiet,scene());
  showTime(playhead);draw();
 }
 function direct(on){
  if(state==='play')stop();
  directing=on;
  controls.hidden=!on;
  $('#recorder').hidden=on;
  playhead=0;
  ui('idle');
  if(on){
   drawTimeline();preview();
   $('#dirPlay').focus({preventScroll:true});
  }else{
   speech(0,quiet);draw();
   $('#direct').focus({preventScroll:true});
  }
 }
 function edited(message){
  clearShare();
  drawTimeline();
  if(state==='idle')preview();
  status.textContent=message;
 }
 for(const pad of pads)pad.onclick=()=>{
  if(state!=='idle'&&state!=='play')return;
  if(state==='play'&&startedAt!==null)playhead=playTime();
  const added=Director.toggle(scene(),pad.dataset.cue,playhead);
  edited(pad.dataset.cue+(added?' added at ':' removed at ')+playhead.toFixed(2)+'s');
 };
 $('#autoCues').onclick=()=>{
  Director.auto(scene());
  if(state==='idle')playhead=Director.active(scene())[0].time-scene().start;
  edited(take?'Timed to your voice. Restart to watch.':'Silent scene ready. Restart to watch.');
 };
 $('#undoCue').onclick=()=>{
  const track=scene();
  if(track.history.length)track.cues=track.history.pop();
  edited('Last change undone.');
 };
 $('#clearCues').onclick=()=>{
  Director.clear(scene());
  edited('Cleared the selected section.');
 };
 $('#direct').onclick=()=>direct(true);
 $('#backVoice').onclick=()=>direct(false);
 $('#dirPlay').onclick=()=>replay();
 $('#rewind').onclick=()=>{
  if(state==='play')stop();
  playhead=0;replay();
 };
 scrub.onpointerdown=()=>{if(state==='play')stop()};
 scrub.oninput=()=>{
  const t=Number(scrub.value);
  if(state==='play')stop();
  playhead=t;preview();
 };
 let music=false,layout='solo';
 const layouts=[...panel.querySelectorAll('[data-layout]')];
 function setLayout(value){
  layout=value;
  for(const b of layouts)b.setAttribute('aria-pressed',b.dataset.layout===value);
  $('#marks').hidden=value==='solo';
  $('#stage').dataset.view=value;
  clearShare();draw();
 }
 function driver(useMusic){
  music=useMusic;
  $('#speak').setAttribute('aria-pressed',!music);
  $('#music').setAttribute('aria-pressed',music);
  clearShare();
  if(directing&&state==='idle')preview();
  status.textContent=music?'Bass moves the head. High notes lift the brows.':'Speech drives the mouth and eyes.';
 }
 $('#music').onclick=()=>driver(true);
 $('#speak').onclick=()=>driver(false);
 for(const b of layouts)b.onclick=()=>{
  setLayout(b.dataset.layout);
  status.textContent=layout==='solo'?'Movie saves the portrait.':layout==='pair'?'Movie saves both views. GIFs show the face.':'Movie saves the guide with sound. GIFs show the face.';
 };
 function analyseTake(buffer){
  const samples=buffer.getChannelData(0),analyse=speechAnalyser(buffer.sampleRate),frames=[];
  for(let i=0;i<samples.length;i+=1024)frames.push(analyse(samples.subarray(i,i+1024)));
  replaceTake(buffer,frames);
 }
 $('#demo').onclick=async()=>{
  if(state!=='idle')return;
  const id=++token;ui('import','Loading the demo beat…');
  try{
   const ac=await audio();
   if(id!==token)return;
   analyseTake(demoGroove(ac));driver(true);setLayout('pair');
   ui('idle');replay();
  }catch{if(id===token)ui('idle','Can’t start audio. Try again.')}
 };
 $('#wav').onclick=()=>{
  if(!take||state!=='idle')return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(wavClip(selectedAudio()));
  link.download=Math.abs(span()-4)<.001?'Face-4s.wav':'Face-cut.wav';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 };
 const span=()=>take.end-take.start;
 const points=[$('#inPoint'),$('#outPoint')];
 const labels=['Subtle','Natural','Big'];
 function clearShare(){
  shared=null;$('#shareClip').hidden=true;
 }
 function replaceTake(buffer,frames){
  previous=take;
  take={cues:[],history:[],buffer,frames,rate:buffer.sampleRate,start:0,end:Math.min(limit,buffer.duration)};
  clearShare();
 }
 function selectedAudio(){
  const rate=take.rate,first=Math.round(take.start*rate),last=Math.round(take.end*rate);
  const cut=context.createBuffer(1,last-first,rate),out=cut.getChannelData(0);
  out.set(take.buffer.getChannelData(0).subarray(first,last));
  // A short fade prevents clicks when the handles cut through a syllable.
  const fade=Math.floor(rate*.004);
  for(let i=0;i<fade;i++){out[i]*=i/fade;out[out.length-1-i]*=i/fade}
  return cut;
 }
 function drawCut(){
  const {start,end,buffer,frames}=take,d=buffer.duration;
  const pos=t=>100*t/d+'%';
  const range=$('#cutWindow').style;
  range.left=pos(start);range.width=pos(span());
  points.forEach((point,i)=>{
   const t=i?end:start;
   point.style.left=pos(t);
   point.setAttribute('aria-valuemin',i?Math.max(0,start+.2):Math.max(0,end-limit));
   point.setAttribute('aria-valuemax',i?Math.min(d,start+limit):end-.2);
   point.setAttribute('aria-valuenow',t);
   point.setAttribute('aria-valuetext',t.toFixed(2)+' seconds');
  });
  meter.forEach((bar,i)=>{
   const p=i/meter.length,q=(i+1)/meter.length;
   let v=0;
   for(let j=Math.floor(p*frames.length);j<Math.ceil(q*frames.length);j++)v=Math.max(v,frames[j]?.level||0);
   bar.style.height=3+v*32+'px';bar.classList.toggle('lit',q*d>=start&&p*d<=end);
  });
  timer.textContent=fmt(span());
 }
 function trimTime(start,end){
  clearShare();
  take.start=start;take.end=end;
  drawCut();
  status.textContent=fmt(start)+' – '+fmt(end)+'  ·  '+fmt(span())+' selected';
 }
 function adjust(which,t){
  const {start,end,buffer}=take;
  if(which===0)trimTime(clamp(t,Math.max(0,end-limit),end-.2),end);
  else trimTime(start,clamp(t,start+.2,Math.min(buffer.duration,start+limit)));
 }
 points.forEach((point,i)=>point.onkeydown=e=>{
  if(state!=='idle'||!take||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
  e.preventDefault();
  const delta=e.key==='Home'?-Infinity:e.key==='End'?Infinity:e.key==='ArrowRight' ? .05 : -.05;
  adjust(i,(i?take.end:take.start)+delta);
 });
 const selectionBox=$('#selection');
 selectionBox.onpointerdown=e=>{
  if(state!=='idle'||!take||drag||e.button!==0)return;
  const {left,width}=selectionBox.getBoundingClientRect();
  const at=(e.clientX-left)/width*take.buffer.duration;
  let which=points.indexOf(e.target);
  if(e.target===selectionBox)which=at<take.start?0:1;
  drag={which,x:e.clientX,seconds:take.buffer.duration/width,start:take.start,end:take.end,id:e.pointerId};
  selectionBox.setPointerCapture(e.pointerId);
  if(e.target===selectionBox){adjust(which,at);drag.start=take.start;drag.end=take.end}
 };
 selectionBox.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||!take||state!=='idle')return;
  const {which,start,end,x,seconds}=drag;
  const dt=(e.clientX-x)*seconds;
  if(which===-1){
   const shift=clamp(dt,-start,take.buffer.duration-end);
   trimTime(start+shift,end+shift);
  }else adjust(which,(which?end:start)+dt);
 };
 selectionBox.onlostpointercapture=selectionBox.onpointercancel=selectionBox.onpointerup=()=>{drag=null};
 $('#full').onclick=()=>trimTime(0,Math.min(limit,take.buffer.duration));
 $('#trim').onclick=()=>{
  const audible=take.frames.map((f,i)=>({t:i*1024/take.rate,level:f.level}))
   .filter(f=>f.t>=take.start&&f.t<take.end&&f.level>.14);
  if(!audible.length){status.textContent='No clear sound in this selection.';return}
  const start=Math.max(take.start,audible[0].t-.09);
  const end=Math.min(take.end,audible.at(-1).t+.16);
  if(end-start>=.2)trimTime(start,end);
  else status.textContent='Too little audio to trim further.';
 };
 $('#undoTake').onclick=()=>{
  take=previous;previous=null;clearShare();ui('idle','Previous take restored.');
 };
 $('#delivery').onclick=()=>{
  intensity=(intensity+1)%3;
  $('#delivery').textContent=labels[intensity];
  $('#delivery').setAttribute('aria-label','Motion intensity · '+labels[intensity]);
  clearShare();
  status.textContent=labels[intensity]+' facial movement';
 };
 $('#importAudio').onclick=()=>$('#audioFile').click();
 $('#audioFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||!open()||state!=='idle')return;
  if(file.size>12*1024*1024){status.textContent='Choose audio under 12 MB.';return}
  const id=++token;
  ui('import','Opening your audio on this device…');
  try{
   const ac=await audio();
   if(id!==token)return;
   const decoded=await ac.decodeAudioData(await file.arrayBuffer());
   if(id!==token)return;
   if(decoded.duration<.2||decoded.duration>60.1){
    ui('idle','Choose a clip between 0.2 and 60 seconds.');return;
   }
   const buffer=ac.createBuffer(1,decoded.length,decoded.sampleRate);
   const mono=buffer.getChannelData(0);
   for(let i=0;i<decoded.numberOfChannels;i++){
    const channel=decoded.getChannelData(i);
    for(let j=0;j<channel.length;j++)mono[j]+=channel[j]/decoded.numberOfChannels;
   }
   analyseTake(buffer);
   ui('idle',buffer.duration>limit?'Drag the orange selection to choose up to 10s.':'Drag the ends to trim. Replay to hear your cut.');
  }catch{
   if(id===token)ui('idle','Can’t read that clip. Try MP3, WAV or M4A.');
  }
 };
 $('#shareClip').onclick=async()=>{
  if(!shared)return;
  try{await navigator.share({files:[shared]})}
  catch(e){if(e.name!=='AbortError')status.textContent='Share unavailable. The file is in Downloads.'}
 };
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
  const idle=state==='idle',busy=state==='export',waiting=state==='request'||state==='import';
  drag=null;
  $('#aiTalk').disabled=!idle;
  $('#demo').disabled=!idle;
  $('#wav').hidden=!take||!idle;
  $('#session').inert=busy||waiting;
  $('#direct').disabled=!idle;
  controls.inert=busy;
  $('#dirPlay').setAttribute('aria-pressed',state==='play');
  $('#dirPlay').setAttribute('aria-label',state==='play'?'Pause scene':'Play scene');
  $('#importAudio').disabled=!idle;
  $('#undoTake').hidden=!idle||!previous;
  $('#trim').hidden=$('#full').hidden=!idle||!take;
  $('#delivery').disabled=!idle&&!recording()&&state!=='play';
  $('#shareClip').hidden=!idle||!shared;
  $('#selection').hidden=!take||!(idle||state==='play');
  $('#cursor').hidden=state!=='play';
  $('#selection').inert=!idle;
  for(const [id,action,name] of [['liveMic','live','Live'],['record','record','Record'],['replay','play','Replay']]){
   const button=$('#'+id),active=state===action;
   button.disabled=(!active&&!idle)||(action==='play'&&!take&&!silent.cues.length);
   button.setAttribute('aria-pressed',active);
   (button.querySelector('span')||button).textContent=active?'Stop':name;
  }
  $('#erase').disabled=!idle||!take;
  for(const b of [$('#movie'),$('#gif'),$('#sticker')]){b.hidden=busy||waiting;b.disabled=!idle}
  $('#cancelTake').hidden=!busy&&!waiting;
  $('#exportLabel').textContent=waiting?(state==='import'?'Opening…':'Microphone'):busy?'Rendering…':take?'Save clip':directing||silent.cues.length?'3s scene':'3s performance';
  status.textContent=message||(directing?'Play or scrub, then tap a pad. Tap again to remove.':take?'Drag the ends to trim. Replay to hear your cut.':'Record up to 10s. Preview on this device.');
  if(idle){
   if(take)drawCut();
   else timer.textContent='0.0s';
  }
  if(!take||recording()){
   for(const bar of meter){bar.dataset.v=0;bar.style.height='3px';bar.classList.remove('lit')}
  }
  document.body.classList.toggle('encoding',busy);
  $('header').inert=busy;
  $('#stage').inert=busy;
 }
 // Short fixations and asymmetric blinks, evaluated on the clip clock so
 // live previews, scrubbing and frame-by-frame exports use the same motion.
 const fixations=[[.52,.88,.021],[1.84,2.4,-.028],[3.1,3.34,.018],[4.81,5.56,.032],
  [6.7,7.02,-.02],[7.45,7.91,-.033],[9.22,9.64,.017]];
 function ease(t){
  const v=clamp(t,0,1);
  return v*v*(3-2*v);
 }
 function eyeMotion(t){
  let focus=0,blink=0;
  t%=10;
  for(const [start,end,angle] of fixations){
   focus+=angle*ease((t-start)/.066)*ease((end-t)/.085);
  }
  for(const peak of [1.16,3.97,7.24,8.88]){
   blink+=ease((t-peak+.085)/.075)*ease((peak+.146-t)/.135);
  }
  return {focus,blink};
 }
 function speech(t,{open,round,wide,hiss,accent,level,kick,sway,bright,melody},track){
  if(music){
   open=.8*melody+.15*kick;round*=.5;wide*=.65;hiss*=.4;
   accent=Math.max(.4*accent,bright*.65);
  }else kick=sway=bright=0;
  const s=rig.speech;
  const cue=Director.sample(track||{cues:[],start:0,end:0},t);
  s.zoom=cue.Zoom;
  const {focus,blink}=eyeMotion(t);
  s.look=(reduced.matches?0:.085*sway)+.245*cue.Glance+(reduced.matches?0:focus)*(1-cue.Glance);
  const set=(name,v)=>{const k=rig.names.indexOf(name);if(k>=0)s.weights[k]=v};
  const both=(name,v)=>{set(name+'_l',v);set(name+'_r',v)};
  const gain=[.72,1,1.38][intensity];
  set('jaw_drop',Math.min(.72,gain*(.55*open+.065*level)+.34*cue.Shock+.045*cue.Grin));
  both('lip_pucker',gain*round*.39);
  both('lip_stretcher',gain*(wide*.42+hiss*.18));
  both('lower_lip_depressor',gain*open*.19);
  both('upper_lip_raiser',gain*(wide*.10+open*.08));
  both('lip_pressor',Math.max(0,.10-level)*.8);
  both('lip_corner_puller',.68*cue.Grin+.18*kick);
  both('cheek_raiser',gain*(accent*.15+wide*.09)+.32*cue.Grin);
  both('upper_lid_raiser',.54*cue.Shock);
  both('eyes_look_left',.92*cue.Glance);
  both('brow_lowerer',.30*cue.Glance);
  both('inner_brow_raiser',gain*accent*.24+.67*cue.Shock);
  for(const side of ['l','r']){
   const lift=bright*(side==='l'?.39:.18)+Math.max(0,side==='l'?sway:-sway)*.38;
   set('outer_brow_raiser_'+side,Math.min(1,gain*(accent*.10+lift)+.56*cue.Shock));
  }
  const close=blink*(1-cue.Shock)*(1-cue.Wink);
  set('eyes_closed_l',close+.11*cue.Grin);
  set('eyes_closed_r',Math.max(close+.11*cue.Grin,cue.Wink));
  const move=reduced.matches?0:gain;
  const nod=move*(.085*kick+.008*Math.sin(t*3.1)+.025*accent+.007*open)-.035*cue.Shock;
  const turn=move*(.095*sway+.022*Math.sin(t*1.65)+.009*Math.sin(t*2.6))-.046*cue.Glance;
  const tilt=move*(.074*sway+.012*Math.sin(t*2.15))+.047*cue.Wink;
  s.rotation=product(product([Math.sin(nod),0,0,Math.cos(nod)],[0,Math.sin(turn),0,Math.cos(turn)]),
   [0,0,Math.sin(tilt),Math.cos(tilt)]);
  pose(rig,0,true);
 }
 const quiet={open:0,round:0,wide:0,hiss:0,accent:0,level:0,kick:0,sway:0,bright:0,melody:0};
 function prepareSpeech(){
  rig.speech={weights:new Float32Array(rig.names.length),
   mask:rig.names.map(n=>/^(jaw_|mouth_|lip_(pucker|funneler|pressor|stretcher))/.test(n)?1:0)};
  speech(0,quiet);
 }
 function at(t){
  const f=Math.min(t+take.start+.015,take.end)*take.rate/1024,i=Math.floor(f),k=f-i;
  const a=take.frames[i]||quiet,b=(i+1)*1024<take.end*take.rate?take.frames[i+1]:quiet;
  const value={};
  for(const key of Object.keys(quiet))value[key]=a[key]+(b[key]-a[key])*k;
  return value;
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
    replaceTake(buffer,frames);
   }else message=message||'Too short. Try recording for at least a second.';
  }
  capture=null;
  ui('idle',message);
  if(open()&&rig?.speech&&current.rigs[0]===rig){
   if(directing)preview();
   else{speech(0,quiet);draw()}
  }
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
   const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:!music},video:false});
   if(id!==token){mic.getTracks().forEach(t=>t.stop());return}
   stream=mic;
   input=ac.createMediaStreamSource(mic);
   processor=new AudioWorkletNode(ac,'portrait-mic',{outputChannelCount:[1]});
   const rate=ac.sampleRate,analyse=speechAnalyser(rate);
   if(kind==='record')capture={data:new Float32Array(limit*rate),frames:[],length:0,rate};
   let latest=quiet,elapsed=0,painted=-1;
   ui(kind,kind==='record'?'Recording · tap Stop or wait 10s':'Live mic · no recording or audio feedback');
   timer.textContent='0.0s';
   function paint(){
    if(token!==id)return;
    if(elapsed===painted){animation=requestAnimationFrame(paint);return}
    painted=elapsed;
    speech(elapsed,latest);draw();levels(latest.level);
    timer.textContent=fmt(elapsed);
    animation=requestAnimationFrame(paint);
   }
   processor.port.onmessage=({data})=>{
    if(id!==token)return;
    latest=analyse(data);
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
  if(state==='play'){
   if(directing&&startedAt!==null)playhead=playTime();
   stop();return;
  }
  if(state!=='idle'||(!take&&!directing&&!silent.cues.length))return;
  const id=++token;
  playOffset=directing&&playhead<duration()-.035?playhead:0;
  startedAt=null;
  ui('play',directing?'Tap a reaction to mark this moment.':take?music?'Playing the beat':'Playing your recording':'Playing your silent scene');
  function finish(){
   if(token!==id)return;
   playhead=0;stop();
  }
  try{
   if(take){
    const ac=await audio();
    if(token!==id)return;
    source=ac.createBufferSource();source.buffer=selectedAudio();source.connect(ac.destination);
    source.onended=finish;
    startedAt=ac.currentTime;
    source.start(startedAt,Math.min(source.buffer.duration,playOffset));
   }else startedAt=soundClock();
   function paint(){
    if(token!==id)return;
    const t=playTime();
    if(t>=duration()){finish();return}
    if(directing){playhead=t;preview()}
    else{
     speech(t,take?at(t):quiet,scene());draw();timer.textContent=fmt(t);
     if(take)$('#cursor').style.left=100*(take.start+t)/take.buffer.duration+'%';
    }
    animation=requestAnimationFrame(paint);
   }
   paint();
  }catch{if(token===id)stop('Playback failed. Try again.')}
 }
 async function save(kind,transparent=false,ai=false){
  const id=++token,isGif=kind==='gif',pair=!ai&&!isGif&&layout==='pair',guide=!ai&&!isGif&&layout!=='solo',size=transparent?480:isGif?360:pair?480:640,length=take?span():3;
  const duration=ai?Math.max(3,Math.ceil(length-1e-6)):length;
  const output=document.createElement('canvas');output.width=ai?360:pair?size*2:size;output.height=size;
  const ctx=output.getContext('2d',{alpha:transparent,willReadFrequently:isGif});
  const bg=ctx.createRadialGradient(size*.46,size*.35,0,size*.5,size*.5,size*.75);
  const [centre,edge,flat]=[
   ['#fffefa','#dedfd9','#efefe9'],
   ['#fff1cc','#cd956e','#edcca0'],
   ['#b7b7b7','#525252','#898989']
  ][lighting];
  bg.addColorStop(0,centre);bg.addColorStop(1,edge);
  clearShare();
  ui('export',ai?'Preparing a private preview…':transparent?'Making a transparent GIF…':isGif?'Making a silent loop…':'Making your movie…');
  const saved=rig.speech;
  const directed=take||directing||silent.cues.length;
  if(!directed)rig.speech=null;
  function render(t){
   if(id!==token)throw Error('Cancelled');
   if(directed)speech(t,take&&t<length?at(t):quiet,scene());
   else{
    const span=rig.duration,phase=((clock+direction*t*speed)%(2*span)+2*span)%(2*span);
    pose(rig,span-Math.abs(phase-span));
   }
   draw(ai?360:size,transparent,null,ai?'portrait':guide);
   if(ai){
    ctx.fillStyle='#508786';ctx.fillRect(0,0,360,640);
    ctx.drawImage(canvas,0,140);
   }else if(guide){
    ctx.drawImage($('#marks'),0,0);
    if(pair){
     ctx.fillStyle='#508786';ctx.fillRect(size,0,size,size);
     ctx.drawImage(canvas,size,0);
    }
   }else{
    if(transparent)ctx.clearRect(0,0,size,size);
    else{ctx.fillStyle=isGif?flat:bg;ctx.fillRect(0,0,size,size)}
    ctx.drawImage(canvas,0,0);
   }
   $('#exportLabel').textContent='Rendering '+Math.floor(t/duration*100)+'%';
  }
  try{
   if(take&&!isGif)await audio();
   if(token!==id)return;
   const blob=await Clips[kind]({ctx,render,size,duration,transparent,sound:take&&!isGif?selectedAudio():null,ac:context});
   if(token!==id)return;
   if(ai){
    ui('idle','Preview ready. No video has been sent.');
    FaceRender.open({file:blob,seconds:duration,source:'Talk'});
    return;
   }
   const ext=isGif?'gif':blob.type.includes('mp4')?'mp4':'webm';
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);link.download='Face-'+(transparent?'sticker':guide?pair?'split':'pose':take?music?'music':'voice':'performance')+'.'+ext;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   const result=new File([blob],link.download,{type:blob.type.split(';')[0]});
   if(navigator.share&&navigator.canShare){
    try{if(navigator.canShare({files:[result]}))shared=result}
    catch{ /* The download still works when a browser blocks file sharing. */ }
   }
   ui('idle',(transparent?'Transparent GIF':ext.toUpperCase())+(shared?' saved. Share your clip below.':' ready. Check your downloads.'));
  }catch{
   if(token===id)ui('idle',isGif?'GIF failed. Try a shorter clip.':'Movie export failed in this browser. Try GIF.');
  }finally{
   if(token===id){rig.speech=saved;if(directing)preview();else{speech(0,quiet);draw()}}
  }
 }
 function cancel(){
  if(state==='export'&&!rig.speech)prepareSpeech();
  stop();
 }
 function closeVoice(){
  if(!open())return;
  cancel();
  clearShare();
  directing=false;
  controls.hidden=true;
  $('#recorder').hidden=false;
  $('#marks').hidden=true;delete $('#stage').dataset.view;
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
  settle();
  resume=performing;wasSpin=spinning;wasNeutral=neutral;
  hideHint();openPanel(false);spin(false);perform(false);
  panel.hidden=false;document.body.classList.add('voice-open');
  $('#talk').setAttribute('aria-expanded',true);
  prepareSpeech();ui('idle');setLayout(layout);
  $('#liveMic').focus({preventScroll:true});
 };
 function launch(){
  if(location.hash==='#perform'&&current===models.gnm&&current.ready&&!open()){
   layout='pair';$('#talk').click();
  }
 }
 window.addEventListener('portraitready',launch);launch();
 $('#exitVoice').onclick=()=>{closeVoice();$('#talk').focus()};
 $('#liveMic').onclick=()=>listen('live');
 $('#record').onclick=()=>listen('record');
 $('#replay').onclick=replay;
 $('#erase').onclick=()=>{take=previous=null;clearShare();ui('idle','All takes deleted.')};
 $('#gif').onclick=()=>save('gif');
 $('#sticker').onclick=()=>save('gif',true);
 $('#aiTalk').onclick=()=>{if(state==='idle'&&!FaceRender.reopen())save('movie',false,true)};
 $('#movie').onclick=()=>save('movie');
 $('#cancelTake').onclick=cancel;
 document.addEventListener('keydown',e=>{
  if(open()&&e.key==='Escape'){if(state!=='idle')cancel();else if(directing)direct(false);else $('#exitVoice').click()}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&open()&&state!=='idle')cancel()});
 window.addEventListener('pagehide',closeVoice);
})();
