'use strict';

// “Copy my face”: the front camera drives the portrait. track-worker.js finds
// the face, Track turns what it reports into the head's own shapes, and the
// rest of this file runs the camera and the controls.

// --- From a tracked face to the head -----------------------------------------
// Nothing in this part draws, so tools/check_track.cjs can run it on its own.
const Track=(()=>{
 const SIDES=[['Left','l'],['Right','r']],fit=(v,a,b)=>Math.min(b,Math.max(a,v));
 // Everybody rests differently. The most a resting face may take away.
 const REST={brow:.75,eyeBlink:.35,eyeSquint:.6,eyeWide:.3,jaw:.12,mouthSmile:.25,mouthPress:.7,mouthRoll:.4,mouthShrug:.4,mouth:.3,eyeLook:.6,nose:.3,cheek:.3};
 const most=name=>{const k=Object.keys(REST).filter(k=>name.startsWith(k)).sort((a,b)=>b.length-a.length)[0];return k?REST[k]:.3};
 const ease=(v,a,b)=>{const k=fit((v-a)/(b-a),0,1);return k*k*(3-2*k)};
 // The rotation in the tracker's matrix as turn, nod and tilt, in radians.
 function angles(m){
  const l=i=>Math.hypot(m[i],m[i+1],m[i+2])||1,z=l(8),y=l(4),x=l(0);
  return {turn:Math.atan2(m[8]/z,m[10]/z),nod:-Math.asin(fit(m[9]/z,-1,1)),tilt:Math.atan2(m[1]/x,m[5]/y)};
 }
 function neutral(faces){
  const middle=v=>v.sort((a,b)=>a-b)[v.length>>1],rest={values:{},head:{}};
  for(const n of Object.keys(faces[0].values))rest.values[n]=fit(middle(faces.map(f=>f.values[n])),0,most(n));
  const heads=faces.map(f=>angles(f.matrix));
  for(const k of ['turn','nod','tilt'])rest.head[k]=middle(heads.map(h=>h[k]));
  return rest;
 }
 // Looking at the camera and looking at him on the screen are both meant as eye
 // contact, but they are 10 to 20 degrees apart on a phone. Take that whole
 // stretch as contact and follow only what goes beyond it. In radians.
 const CONTACT=.245;
 function beyond(a){const t=Math.max(0,Math.abs(a)-CONTACT);return Math.sign(a)*1.5*t*t/(t+.105)}
 // As in a mirror, his left side copies your right.
 function shapes(face,rest,mirror=true){
  const out={},add=(n,v)=>{if(v>0)out[n]=Math.min(1,(out[n]||0)+v)};
  const raw=n=>(face.values[n]||0)-(rest.values[n]||0);
  const v=n=>Math.max(0,raw(n))/(1-(rest.values[n]||0));
  const jaw=Math.min(1,v('jawOpen')*1.6)**1.6,shut=1-.75*jaw;
  // Two half-closed eyes are usually one blink seen at an angle.
  const down=(v('eyeLookDownLeft')+v('eyeLookDownRight'))/2;
  let lids=SIDES.map(([S])=>v('eyeBlink'+S)-.22*down);
  const gap=Math.abs(lids[0]-lids[1]),both=(lids[0]+lids[1])/2,same=1-ease(gap,.16,.34);
  lids=lids.map(k=>ease(k+(both-k)*same,.13,.62));
  SIDES.forEach(([S,s],i)=>{
   const t=mirror?(s==='l'?'r':'l'):s,smile=v('mouthSmile'+S);
   add('eyes_closed_'+t,lids[i]);
   const open=1-lids[i];
   add('upper_lid_raiser_'+t,v('eyeWide'+S)*1.3*open);
   add('lid_tightener_'+t,Math.max(0,v('eyeSquint'+S)-.12)*.8*open);
   add('cheek_raiser_'+t,v('cheekSquint'+S)*.8+smile*.18);
   add('inner_brow_raiser_'+t,Math.max(0,v('browInnerUp')-.08)*1.3);
   add('outer_brow_raiser_'+t,Math.max(0,v('browOuterUp'+S)-.08)*1.35);
   // Lowered brows show up mostly as less of a raised one.
   add('brow_lowerer_'+t,v('browDown'+S)*1.3+Math.max(0,-raw('browOuterUp'+S)-.09)*1.8);
   add('nose_wrinkler_'+t,v('noseSneer'+S)*1.3);
   add('lip_corner_puller_'+t,smile*1.2);
   add('lip_corner_depressor_'+t,v('mouthFrown'+S)*1.6);
   add('dimpler_'+t,v('mouthDimple'+S)*.7);
   add('lip_stretcher_'+t,v('mouthStretch'+S)*1.3);
   add('lip_pressor_'+t,v('mouthPress'+S)*.7*shut);
   // A broad smile lifts and lowers the lips by itself.
   add('upper_lip_raiser_'+t,Math.max(0,v('mouthUpperUp'+S)-.35*smile)*1.1);
   add('lower_lip_depressor_'+t,Math.max(0,v('mouthLowerDown'+S)-.35*smile)*1.0);
   add('lip_pucker_'+t,v('mouthPucker')*1.05);
   add('cheek_puff_'+t,v('cheekPuff')*1.2);
   for(const q of ['b','t'])add('lip_funneler_'+t+q,v('mouthFunnel')*1.1);
   add('lip_suck_'+t+'b',v('mouthRollLower')*.8*shut);add('lip_suck_'+t+'t',v('mouthRollUpper')*.8*shut);
   const turn=mirror?{Left:'right',Right:'left'}[S]:S.toLowerCase();
   add('mouth_'+turn,v('mouth'+S)*1.6);add('jaw_sideways_'+turn,v('jaw'+S)*1.4);
  });
  add('jaw_drop',jaw);add('jaw_thrust',v('jawForward'));add('lips_toward',v('mouthClose')*jaw);
  add('chin_raiser_b',v('mouthShrugLower')*.7*shut);add('chin_raiser_t',v('mouthShrugUpper')*.5*shut);
  // Eyes. Positive is towards his left, and down.
  const across=(raw('eyeLookOutLeft')+raw('eyeLookInRight')-raw('eyeLookOutRight')-raw('eyeLookInLeft'))/2*(mirror?-1:1);
  const seen=1-Math.max(...lids),fall=(raw('eyeLookDownLeft')+raw('eyeLookDownRight')-raw('eyeLookUpLeft')-raw('eyeLookUpRight'))/2;
  const now=angles(face.matrix),turn=k=>Math.atan2(Math.sin(now[k]-rest.head[k]),Math.cos(now[k]-rest.head[k]));
  // His neck only goes so far. Slow down before the end instead of stopping dead.
  const soft=(a,top)=>top*Math.tanh(a/top),side=mirror?-1:1,nod=turn('nod'),bow=soft(nod,.55);
  // Where you look is the head and the eyes together, and a lowered head makes
  // the eyes read too high. His eyes then make up what his own head doesn't.
  // The eyeballs take half angles.
  const height=beyond(fall*.72+nod*.5+nod);
  const x=fit(across*.38,-.34,.34)*seen,y=fit((height-bow)/2,-.24,.24)*seen;
  for(const s of ['l','r']){
   add('eyes_look_'+(x>0?'left_':'right_')+s,Math.abs(x)/.34);
   add('eyes_look_'+(y>0?'down_':'up_')+s,Math.abs(y)/.24*.9);
  }
  return {weights:out,gaze:[x,y],head:{turn:side*soft(turn('turn'),.85),nod:bow,tilt:side*soft(turn('tilt'),.5)}};
 }
 // Smooth when still and quick when moving (the 1€ filter).
 function smoother(calm,quick){
  let x=null,dx=0;
  const part=(cut,dt)=>1/(1+1/(2*Math.PI*cut*dt));
  return (v,dt)=>{
   if(x===null)return x=v;
   dx+=((v-x)/dt-dx)*part(1.5,dt);
   return x+=(v-x)*part(calm+quick*Math.abs(dx),dt);
  };
 }
 function steady(){
  const kept=new Map();
  return (key,v,dt)=>{
   if(!kept.has(key))kept.set(key,/^eyes_closed/.test(key)?smoother(9,6):/^(turn|nod|tilt)$/.test(key)?smoother(1.3,6):/^gaze/.test(key)?smoother(2.2,16):smoother(2.6,3.5));
   return kept.get(key)(v,dt);
  };
 }
 return {angles,neutral,shapes,steady};
})();
if(typeof module!=='undefined')module.exports=Track;

// --- Camera and controls -------------------------------------------------------
if(typeof document!=='undefined')(()=>{
 const button=$('#copy'),panel=$('#track'),video=$('#you'),dots=$('#youDots'),line=$('#trackLine'),flip=$('#flip'),again=$('#centre');
 // MediaPipe's outline of the face, eyes, brows and lips.
 const LINES=[[10,297,284,389,454,361,397,378,152,149,172,132,234,162,54,67,10],[33,160,158,133,153,144,33],[362,385,387,263,373,380,362],[70,105,107],[336,334,300],[61,40,37,0,267,270,291,321,314,17,84,91,61]];
 let worker=null,ready=null,stream=null,rig=null,loop=0,session=0,busy=false,before=0,mirror=true;
 let resume=false,wasNeutral=false,rest=null,samples=[],steady=null,goal=null,shown=null,seen=0,sentAt=0,last=0,lock=null,frameWait=0;
 const roll=$('#roll'),withSound=$('#rollSound'),withMe=$('#rollMe'),count=$('#count'),card=$('#tapeCard'),film=$('#tapeVideo');
 let lastTake=null;
 let tape=null,mic=null,sound=null,counting=0,filmed=null,address=null,note='',ticked=-1;
 const open=()=>!panel.hidden,busyFilming=()=>!!(tape||counting);
 // After a failure the first button offers another go.
 let failed=false;
 const aim=$('#aim');let began=0,middle=null;
 const fail=text=>{off();failed=true;tell(text);again.textContent='Try again';again.disabled=false};
 const tell=text=>{if(line.textContent!==text)line.textContent=text};

 // The tracker loads once, the first time it is needed, and stays for later.
 function wake(){
  return ready??=new Promise((done,fail)=>{
   const drop=text=>{worker?.terminate();worker=ready=null;busy=false;fail(Error(text))};
   try{worker=new Worker('track-worker.js?v=1',{type:'module'})}catch{ready=null;fail(Error('worker'));return}
   worker.onerror=()=>drop('worker');
   worker.onmessage=({data})=>{
    if(data.failed)drop(data.failed);
    else if(data.ready)done(data.delegate);
    else{busy=false;if(open()&&stream)found(data)}
   };
   worker.postMessage({start:true});
  });
 }
 function found({face,time}){
  draw2d(face);
  if(face)middle=[0,1].map(i=>(face.points[20+i]+face.points[304+i])/2);
  if(!card.hidden)return;
  if(!face){aim.hidden=true;if(!rest)samples=[];if(performance.now()-seen>450&&!busyFilming())tell(rest?'I’ve lost you. Come back into view.':'Look at the camera.');return}
  const now=performance.now(),dt=Math.min(.2,Math.max(.008,(time-last)/1000));last=time;
  if(now-seen>450)steady=Track.steady();
  seen=now;
  if(!rest){
   // Leave time to look up from the words before measuring.
   if(!samples.length)began=now;
   samples.push(face);aim.hidden=false;tell('Look at the camera with a relaxed face…');
   if(now-began<1500||samples.length<12)return;
   aim.hidden=true;
   rest=Track.neutral(samples.slice(-10));samples=[];steady=Track.steady();filming();
  }
  if(!tape&&!counting)tell(note||'He’s copying you.');
  const to=Track.shapes(face,rest,mirror);
  goal={weights:rig.names.map(n=>steady(n,to.weights[n]||0,dt)),gaze:to.gaze.map((v,i)=>steady('gaze'+i,v,dt)),head:Object.fromEntries(Object.entries(to.head).map(([k,v])=>[k,steady(k,v,dt)]))};
 }
 function draw2d(face){
  const w=dots.width=video.videoWidth||4,h=dots.height=video.videoHeight||3,x=dots.getContext('2d');
  if(!face)return;
  x.lineWidth=w/110;x.lineJoin=x.lineCap='round';x.strokeStyle='#ff7a4d';
  for(const path of LINES){x.beginPath();for(const i of path)x.lineTo(face.points[2*i]*w,face.points[2*i+1]*h);x.stroke()}
 }
 // One frame at a time. The next one is whatever the camera shows by then.
 async function look(){
  const id=session;
  if(busy||!stream||!worker||video.readyState<2)return;
  busy=true;sentAt=performance.now();
  try{
   const frame=await createImageBitmap(video);
   if(id!==session||!worker){frame.close();busy=false;return}
   worker.postMessage({frame,time:sentAt},[frame]);
  }catch{busy=false}
 }
 function watchCamera(){
  if(!stream)return;
  look();
  if(video.requestVideoFrameCallback)frameWait=video.requestVideoFrameCallback(watchCamera);
 }
 const still=()=>({weights:rig.names.map(()=>0),gaze:[0,0],head:{turn:0,nod:0,tilt:0}});
 function animate(now){
  if(!open()||!rig?.speech)return;
  loop=requestAnimationFrame(animate);
  if(!card.hidden||$('#renderDialog').open||document.body.classList.contains('encoding')){before=now;return}
  const dt=clamp(now-before,1,60);before=now;
  if(!video.requestVideoFrameCallback)look();
  // A lost face relaxes slowly. A found one is followed closely.
  const lost=now-seen>450||!goal,to=lost?still():goal,k=1-Math.exp(-dt/(lost?260:22));
  if(reduced.matches&&lost&&!goal)return;
  shown.weights.forEach((v,i)=>{shown.weights[i]+=(to.weights[i]-v)*k});
  shown.gaze.forEach((v,i)=>{shown.gaze[i]+=(to.gaze[i]-v)*k});
  for(const n of ['turn','nod','tilt'])shown.head[n]+=(to.head[n]-shown.head[n])*k;
  const s=rig.speech,{turn,nod,tilt}=shown.head,q=(a,i)=>{const r=[0,0,0,Math.cos(a/2)];r[i]=Math.sin(a/2);return r};
  s.weights.set(shown.weights);rig.gaze=shown.gaze.slice();
  s.rotation=product(product(q(turn,1),q(nod,0)),q(tilt,2));
  pace(dt);animating=true;
  pose(rig,0,true);draw();
  if(tape){
   tape.frame();const s=Math.floor(tape.seconds());
   if(s!==ticked){ticked=s;label('Finish  '+Tape.clock(s));if(s===Tape.LIMIT-10)tell('Ten seconds left.')}
  }
 }

 // --- Filming ------------------------------------------------------------------
 const label=text=>{roll.lastElementChild.textContent=text};
 function filming(){
  const on=busyFilming(),off=!stream||!rest;
  // Only Finish shows during a take, and only Close while a clip is open.
  panel.classList.toggle('rolling',on);panel.classList.toggle('showing',!card.hidden);
  roll.disabled=off&&!on;roll.setAttribute('aria-pressed',on);if(!on)label('Record');
  withSound.disabled=withMe.disabled=on;again.disabled=on||!failed&&!stream;flip.disabled=on||!stream;
 }
 function quietMic(){mic?.getTracks().forEach(t=>t.stop());mic=null;sound?.close?.().catch(()=>{});sound=null}
 function forget(){
  card.hidden=true;film.pause();film.removeAttribute('src');film.load();filmed=lastTake=null;
  if(address)URL.revokeObjectURL(address);address=null;
  if(open())filming();
 }
 async function record(){
  if(tape){tape.stop();return}
  if(counting){counting=0;count.hidden=true;quietMic();filming();return}
  if(!stream||!rest)return;
  const id=session,turn=counting=performance.now();note='';
  const mine=()=>id===session&&counting===turn;
  filming();label('Cancel');
  if(withSound.getAttribute('aria-pressed')==='true'){
   tell('Allow the microphone to record your voice.');
   try{
    sound=new (window.AudioContext||window.webkitAudioContext)();sound.resume?.();
    const heard=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true}});
    if(!mine()){heard.getTracks().forEach(t=>t.stop());return}
    mic=heard;
   }catch{
    if(!mine())return;
    quietMic();note='No microphone, so this one is silent.';
   }
  }
  tell(note||'Get ready…');count.hidden=false;
  for(const n of [3,2,1]){
   count.textContent=n;if(!reduced.matches){count.style.animation='none';void count.offsetWidth;count.style.animation=''}
   await new Promise(r=>setTimeout(r,700));
   if(!mine())return;
  }
  count.hidden=true;
  // The camera may have gone while counting.
  if(!stream){counting=0;quietMic();filming();return}
  ticked=-1;
  const duet=withMe.getAttribute('aria-pressed')==='true';
  const now=tape=Tape.start({mic,context:sound,you:withMe.getAttribute('aria-pressed')==='true'?video:null,face:()=>middle,mirror,onend:()=>{if(tape===now){tape=null;filming()}}});
  counting=0;
  if(!note)tell('Recording.');filming();label('Finish  0:00');
  const file=await now.done;
  if(id!==session)return;
  if(tape===now)tape=null;
  quietMic();note='';filming();
  if(!file){tell('That recording failed. Try once more.');note='That recording failed. Try once more.';return}
  lastTake={file,seconds:now.seconds(),duet,source:'Copy my face'};
  filmed=file;address=URL.createObjectURL(file);film.src=address;
  const save=$('#tapeSave');save.href=address;save.download=file.name;
  let sharing=false;try{sharing=!!navigator.canShare?.({files:[file]})}catch{/* Save still works. */}
  $('#tapeShare').hidden=!sharing;card.hidden=false;filming();
  if(stream)tell('Saved in this tab. Share or render when ready.');
  film.play().catch(()=>{});
 }
 $('#aiTape').onclick=()=>{
  if(!lastTake)return;
  film.pause();
  if(!FaceRender.reopen())FaceRender.open(lastTake);
 };
 roll.onclick=record;
 for(const b of [withSound,withMe])b.onclick=()=>b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');
 $('#tapeAgain').onclick=()=>{forget();if(stream)tell('He’s copying you.');else if(failed){close();launch()}};
 $('#tapeShare').onclick=async()=>{
  try{await navigator.share({files:[filmed]})}
  catch(e){if(e.name!=='AbortError')tell('Couldn’t share it from here. Use Save instead.')}
 };
 async function launch(){
  if(open()||current!==models.gnm||!current.ready||document.body.classList.contains('encoding'))return;
  window.closeVoice?.();window.closeGame?.();window.cancelRender?.();settle();
  const id=++session;
  rig=current.rigs[0];resume=performing;wasNeutral=neutral;
  hideHint();openPanel(false);reset();perform(false);
  rig.speech={weights:new Float32Array(rig.names.length),mask:rig.names.map(()=>1),rotation:[0,0,0,1],zoom:0,look:0};
  rest=goal=null;samples=[];steady=Track.steady();shown=still();seen=0;before=performance.now();
  panel.hidden=false;document.body.classList.add('track-open');again.disabled=flip.disabled=true;note='';
  $('#filming').hidden=!Tape.able();filming();
  loop=requestAnimationFrame(animate);$('#quitTrack').focus({preventScroll:true});
  if(!navigator.mediaDevices?.getUserMedia||!window.Worker||!window.createImageBitmap){tell('This browser can’t share its camera. Try Chrome or Safari.');return}
  failed=false;again.textContent='Reset face';
  tell('Allow the camera. Tracking runs on this device.');
  let asking=true;
  const loading=wake();loading.catch(()=>{});
  try{
   const camera=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}}});
   if(id!==session){camera.getTracks().forEach(t=>t.stop());return}
   asking=false;stream=camera;
   camera.getVideoTracks()[0].onended=()=>{if(id===session)fail('The camera stopped.')};
   video.srcObject=camera;await video.play().catch(()=>{});
   if(id!==session)return;
   $('#preview').hidden=false;
   tell('Getting the face tracker. About 8 MB, the first time only…');
   await loading;
   if(id!==session)return;
   seen=performance.now();last=seen;busy=false;tell('Look at the camera.');
   again.disabled=flip.disabled=false;
   watchCamera();
   try{lock=await navigator.wakeLock?.request('screen');if(id!==session)lock?.release()}catch{/* The screen may dim. */}
  }catch(e){
   if(id!==session)return;
   fail(!asking?'The face tracker didn’t load. Check your connection.':
    e.name==='NotAllowedError'?'The camera is blocked. Allow it for this site in your browser’s settings.':
    e.name==='NotFoundError'?'No camera found on this device.':
    e.name==='NotReadableError'?'Another app is using the camera. Close it first.':'The camera didn’t start.');
  }
 }
 // The camera light goes out as soon as nothing needs it.
 function off(){
  if(frameWait)video.cancelVideoFrameCallback?.(frameWait);frameWait=0;
  stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null;video.srcObject=null;
  lock?.release?.().catch(()=>{});lock=null;goal=null;
  $('#preview').hidden=aim.hidden=true;middle=null;again.disabled=flip.disabled=true;filming();
 }
 function close(){
  if(!open())return;
  session++;counting=0;count.hidden=true;const cut=tape;tape=null;cut?.stop();quietMic();forget();
  off();cancelAnimationFrame(loop);animating=false;
  panel.hidden=true;document.body.classList.remove('track-open');
  rig.speech=null;neutral=wasNeutral;
  if(current.rigs[0]===rig){refresh();if(resume)perform(true)}
  rig=null;
 }
 window.closeTrack=close;
 button.onclick=launch;
 $('#quitTrack').onclick=()=>{close();button.focus({preventScroll:true})};
 again.onclick=()=>{if(failed){close();launch();return}rest=goal=null;samples=[];note='';filming()};
 flip.onclick=()=>{mirror=!mirror;flip.setAttribute('aria-pressed',mirror);steady=Track.steady()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open()&&$('#lighting').hidden&&!$('#renderDialog').open)(busyFilming()?roll:card.hidden?$('#quitTrack'):$('#tapeAgain')).click()});
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden||!stream)return;
  // Keep a clip that is being made or shown. Sharing also hides the page.
  if(tape||!card.hidden){tape?.stop();fail('The camera turned off while you were away.')}
  else close();
 });
 window.addEventListener('pagehide',close);
})();
