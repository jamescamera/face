'use strict';

// A small motor with a loose reed. Flutter and pitch follow the player's
// pressure. The loop has a short crossfade so it can run as long as a nap.
function liftSounds(){
 const sound=Kit.sound;
 let loop,voice,gain;
 function sample(ctx){
  const rate=ctx.sampleRate,n=rate*2,fade=Math.round(.025*rate);
  loop=ctx.createBuffer(1,n,rate);
  const data=loop.getChannelData(0);
  let phase=0,lips=0,noise=0;
  for(let i=0;i<n+fade;i++){
   const t=i/rate;
   phase+=(73+11*Math.sin(t*15)+6*Math.sin(t*57)+noise*25)*2*Math.PI/rate;
   lips+=(18+4*Math.sin(t*9.2))*2*Math.PI/rate;noise=noise*.8+.2*(2*Math.random()-1);
   const wave=Math.tanh(2.6*Math.sin(phase)+.5*Math.sin(2*phase))+.47*Math.sin(2*phase)+noise;
   const v=wave*(.32+.68*Math.pow(.5+.5*Math.sin(lips),2));
   if(i<n)data[i]=v*Math.min(1,i/fade);else data[i-n]+=v*(1-(i-n)/fade);
  }
  return loop;
 }
 function stop(){
  if(!voice)return;
  const now=voice.context.currentTime;
  gain.gain.setTargetAtTime(0,now,.009);voice.stop(now+.052);voice=null;
 }
 function motor(w){
  const ctx=sound.context;
  if(!ctx||!Lift.firing(w)){stop();return}
  const now=ctx.currentTime;
  if(!voice){
   voice=ctx.createBufferSource();gain=ctx.createGain();
   voice.buffer=loop||sample(ctx);voice.loop=true;
   gain.gain.value=0;voice.connect(gain).connect(ctx.destination);voice.start();
  }
  gain.gain.setTargetAtTime(.17+.12*w.thrust,now,.015);
  voice.playbackRate.setTargetAtTime(.89+w.nap%4*.13+.27*w.thrust+.12*Math.sin(12*w.time)+(w.boost?.7:0),now,.027);
 }
 function chime(base,delay=0){
  for(const n of [1,2.41,3.15])sound.note(n*base,n*base*.996,.7/n,{type:'sine',gain:.19/n,delay});
 }
 function cue(e,w){
  if(e==='floor')sound.note(335,386,.081,{gain:.077});
  if(e==='cut')sound.note(193,66,.123,{type:'sawtooth',gain:.048});
  if(e==='stir'){
   sound.note(686,1003,.12);sound.note(754,1200,.095,{delay:.12});Kit.buzz(35);
  }
  if(e==='bonus'){chime(880);chime(w.chain===3?1568:1109,.105)}
  if(e==='busted'){
   chime(1230);sound.hiss(.37,980,110,.3);
   sound.note(294,74,.65,{type:'sawtooth',gain:.08,delay:.08});
   Kit.buzz([35,55,80]);
  }
  if(e==='sleep'){
   if(w.boost)[440,659,880,1319].forEach((x,i)=>chime(x,.07*i));
   else sound.note(318,113,.38,{type:'sine',gain:.15});
  }
  if(e==='land'){sound.note(102,49,.17,{gain:.16});sound.hiss(.095,640,180,.21)}
  if(e==='finish'){chime(988);chime(784,.36)}
 }
 return {motor,stop,cue};
}

function createLiftGame(figure){
 const {puppet}=figure,hotel=createHotel(),fx=liftSounds(),sound=Kit.sound;
 const controls=$('#liftControls'),pad=$('#liftPad'),share=$('#liftShare'),pause=$('#liftPause');
 const line=$('#liftLine'),status=$('#liftStatus'),speaker=$('#liftSound');
 const copy=$('#liftChallenge'),challenge=Lift.challenge(new URLSearchParams(location.search).get('ride'));
 const quips=['I can taste it.','In my good fur?','Was that a B flat?','Who fed you?','My whiskers!','I felt that one.','Call reception.','Open a window.','That had lumps.','I’m telling Mum.'];
 const key='face-lift-best';
 let w,owner=null,elapsed=0,best=0,record=false,quip='',ui='',lastQuip=-1;
 try{best=Number(localStorage.getItem(key))||0}catch{/* Records are optional. */}
 const scene={
  halfWidth:5,bellhop:true,headScale:2.40,air:true,mood:'guilty',focus:[1.8,2.1,2.8],roll:0,
  frame(cam){yaw=pitch=0;hotel.layout(cam)},
  drive(){
   const over=w.phase==='over',menu=w.phase==='menu',hit=!over&&w.cat==='busted';
   const glance=menu||hit||w.cat==='watch'||w.cat==='stir';
   scene.mood=over?(w.caught>2?'over':'giggle'):menu?'guilty':hit?'ouch':
    w.cat==='stir'?'whoa':w.cat==='watch'?'guilty':w.down?(w.boost?'relief':'strain'):'calm';
   scene.focus=glance?[1.6,2.08,2.5]:[0,2.68,4.2];
   scene.roll=menu?.09:hit?-.22:w.down?-.13+.06*Math.sin(12*w.time):.03;
   liftPose(w,puppet,reduced.matches);
  },
  head(look){
   const turn=spinTo.about([0,1,0],clamp(look.y,-.45,.45)),dip=spinTo.about([1,0,0],clamp(look.x*.6,-.35,.35));
   return spinTo.times(spinTo.about([0,0,1],scene.roll),spinTo.times(turn,dip));
  },
  solid(){}
 };
 function updateUI(){
  const menu=w.phase==='menu',over=w.phase==='over',paused=w.phase==='pause',left=Math.ceil(w.left);
  const id=[w.phase,w.cat,w.down,w.boost,w.chain,w.scored,left,Lift.level(w),!!owner].join('/');
  if(id===ui)return;ui=id;
  pause.hidden=w.phase!=='play';share.hidden=!over;copy.hidden=!over||!!navigator.share;
  let cue='start',action='Hold to fart',msg='Fart to climb while Yoshi sleeps. Let go when he stirs!',tip='30 seconds  ·  '+(best?'Best floor '+best:'Get as high as you can');
  if(menu&&challenge)tip='30 seconds  ·  Beat floor '+challenge.target;
  if(paused){
   msg='The air is clearing.';action='Resume';tip='Floor '+Lift.level(w)+'  ·  '+left+' sec left';
  }else if(over){
   msg=(record?'New best! ':'')+'Floor '+Lift.level(w)+'  ·  '+w.caught+' caught  ·  '+w.clean+' clean';
   if(challenge){
    const verdict=Lift.level(w)>challenge.target?'You win!':Lift.level(w)===challenge.target?'Draw!':'You lose!';
    msg=verdict+'  Floor '+Lift.level(w)+' vs '+challenge.target;
   }
   action='Ride again';tip='Longest fart '+w.longest.toFixed(1)+'s  ·  Best floor '+best;
  }else if(!menu){
   const earned=w.chain===3?'Turbo ready!':w.scored?'Clean escape!  +1 floor':'';
   if(w.cat==='sleep'){
    cue='go';msg=w.boost?'Turbo fart! Double speed.':'Yoshi’s asleep. Let go when he stirs!';
    action=w.down?(w.boost?'Turboooo!':'Keep holding'):owner!==null?'Lift finger':'Hold to fart';
   }else if(w.cat==='stir'){
    cue='warn';msg=earned||'He’s waking up!';
    action=w.down?'Let go!':'Stay still';
   }else if(w.cat==='watch'){
    cue='wait';msg=earned||'He’s watching you…';action='Wait';
   }else{
    cue='wait';msg=w.loss===2?'Busted! Down two floors.':w.loss?'Busted! Down one floor.':'Busted!';action=owner!==null?'Let go!':'Wait';
   }
   tip=w.boost&&w.cat==='sleep'?'2× speed':w.chain===3?'Next nap  ·  2× speed':w.chain+'/3 clean escapes for turbo';
  }
  if(challenge&&w.phase==='play')tip='Beat '+challenge.target+'  ·  '+(w.boost?'2× speed':w.chain+'/3 for turbo');
  controls.dataset.cue=cue;controls.dataset.pressed=String(w.down);
  if(line.textContent!==msg)line.textContent=msg;
  if(pad.textContent!==action)pad.textContent=action;
  if(status.textContent!==tip)status.textContent=tip;
  pad.setAttribute('aria-pressed',String(w.down));
 }
 function event(e){
  if(e==='busted'){
   lastQuip=(lastQuip+1+Math.floor(Math.random()*(quips.length-1)))%quips.length;
   quip=quips[lastQuip];
  }
  if(e==='finish'){
   owner=null;record=Lift.level(w)>best;
   if(record){
    best=Lift.level(w);
    try{localStorage.setItem(key,best)}catch{/* Private tab. */}
   }
   quip=w.wind<.5?'Going up?':w.caught>2?'Take the stairs.':w.caught?'I’ll walk next time.':'Must be the dog.';
  }
  fx.cue(e,w);
 }
 function step(ms){
  if(w.phase==='pause'||w.phase==='over')return;
  const dt=Math.min(ms,120)/1000;
  if(w.phase==='menu'){if(!reduced.matches)w.time+=dt}
  else{
   elapsed+=dt;
   while(elapsed>=Lift.TICK&&w.phase==='play'){
    Lift.step(w);elapsed-=Lift.TICK;
    for(const e of w.events)event(e);
    w.events.length=0;
   }
   fx.motor(w);updateUI();
  }
  figure.step(ms);
 }
 function paint(size=0){
  figure.paint(size);
  hotel.draw(w,puppet,{roll:scene.roll,record,quip,reduced:reduced.matches});
 }
 function freeze(){
  if(w.phase!=='play')return;
  owner=null;Lift.pause(w);fx.stop();sound.rest();updateUI();run();draw();
 }
 function resume(){
  if(w.phase!=='pause')return;
  sound.wake();Lift.pause(w);updateUI();run();
 }
 function press(id){
  if(owner!==null)return;
  if(w.phase==='pause'){resume();return}
  if(w.phase==='menu'||w.phase==='over'){
   w=Lift.ride(challenge?.seed);record=false;quip='';elapsed=0;
  }
  owner=id;
  sound.wake();Lift.press(w);fx.motor(w);updateUI();if(!frame)run();
 }
 function release(id,cancel=false){
  if(owner!==id)return;
  owner=null;Lift.release(w,cancel);fx.stop();updateUI();
 }
 function grab(e){
  if(e.button===0&&e.isPrimary!==false)press(e.pointerId);
  return true;
 }
 function drop(e){release(e.pointerId,e.type!=='pointerup');return true}
 function keyDown(e){
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(['Escape','p','P'].includes(e.key)){
   if(!e.repeat){if(w.phase==='pause')resume();else freeze()}
  }else if(e.key===' '||e.key==='Enter'&&e.target===pad){
   if(e.target.tagName==='BUTTON'&&e.target!==pad&&e.target.matches(':focus-visible')&&w.phase!=='play')return;
   if(!e.repeat)press(e.key);
  }else return;
  e.preventDefault();
 }
 function keyUp(e){if(e.key===' '||e.key==='Enter')release(e.key)}
 function visibility(){if(document.hidden)freeze();else if(!frame)run()}
 async function copyChallenge(){
  if(w.phase!=='over')return;
  const url=location.origin+location.pathname+Lift.route(w);
  const ride=w;
  try{
   await navigator.clipboard.writeText(url);
   if(w===ride)status.textContent='Challenge link copied!';
  }catch{window.prompt('Copy this challenge link',url)}
 }
 function save(){
  if(w.phase!=='over')return;
  const card=hotel.card(w,paint);
  if(navigator.share)return Kit.share(share,'I farted my way to floor '+Lift.level(w)+' at Hotel Yoshi. Can you get higher?',Lift.route(w),card);
  const link=document.createElement('a');link.download='Hotel-Yoshi-'+Lift.level(w)+'.png';
  link.href=card.toDataURL('image/png');link.click();
 }
 return {
  inner:figure,puppet,
  get awake(){return !document.hidden&&(w.phase==='play'||w.phase==='menu'&&!reduced.matches)},
  get state(){return {phase:w.phase,w,best,view:hotel.view}},
  step,paint,grab,drop,drag(){return true},tilt(){},
  enter(){
   owner=null;w=Lift.create();record=false;elapsed=0;ui='';updateUI();
   puppet.brace=false;puppet.held.clear();puppet.relax();figure.scene=scene;
   scene.drive();figure.enter();sound.button(speaker);
   const toggle=speaker.onclick;
   speaker.onclick=()=>{toggle();fx.motor(w)};
   pad.onpointerdown=e=>{e.preventDefault();pad.setPointerCapture(e.pointerId);grab(e)};
   pad.onlostpointercapture=pad.onpointerup=pad.onpointercancel=drop;
   pad.oncontextmenu=e=>e.preventDefault();
   // Long touch releases can generate a second click with detail 0.
   // Only use toggle input for an activation with no physical pointer.
   pad.onclick=e=>{
    if(e.detail||e.pointerType||e.sourceCapabilities?.firesTouchEvents)return;
    if(owner==='assist')release('assist');else press('assist');
   };
   share.onclick=save;copy.onclick=copyChallenge;pause.onclick=freeze;
   if(!navigator.share)share.querySelector('path').setAttribute('d','M12 2v14m-5-5 5 5 5-5M4 16v5h16v-5');
   share.title=navigator.share?'Share incident report and challenge':'Save incident report';
   share.setAttribute('aria-label',share.title);
   document.addEventListener('keydown',keyDown);document.addEventListener('keyup',keyUp);
   document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',freeze);
  },
  leave(){
   document.removeEventListener('keydown',keyDown);document.removeEventListener('keyup',keyUp);
   document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',freeze);
   fx.stop();sound.rest();owner=null;hotel.reset();figure.scene=null;
   for(const q of Object.values(puppet.points)){q.x=q.home.slice();q.was=q.home.slice()}
   for(const f of puppet.feet){f.planted=true;f.step=null;f.flat=1}
   puppet.support=1;puppet.stand=[0,0];puppet.shock=0;
   figure.leave();
  }
 };
}
