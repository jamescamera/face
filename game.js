'use strict';

// “Read my mind”: the portrait plays the guessing game in mind.js. Expressions,
// gaze and head movement are springs that chase the current mood.
(()=>{
 const panel=$('#game'),line=$('#line'),form=$('#teach'),nameInput=$('#who'),bar=$('#hunch');
 const tags=Object.keys(QUESTIONS),people=Mind.parse(PEOPLE,GROUPS,tags);
 const replies=[...document.querySelectorAll('#replies button')],actions=$('#actions');
 const KEY='face-mind',shapes=Object.fromEntries(CONTROLS.map(([label,a,b])=>[label,b?[b,a]:[a,{}]]));
 const open=()=>!panel.hidden;
 let memory=recall(),mind=null,question=null,phase='',misses=0,rig=null,resume=false,wasNeutral=false;
 let loop=0,before=0,timers=[],token=0,sound=true;

 // Everything learned stays in this browser.
 function recall(){
  const blank={people:[],notes:{}};
  try{
   const saved=JSON.parse(localStorage.getItem(KEY));
   sound=saved?.sound!==false;
   const good=v=>v&&typeof v==='object'&&Object.values(v).every(n=>typeof n==='number'&&n>=0&&n<=1);
   if(Array.isArray(saved?.people))blank.people=saved.people.filter(p=>typeof p?.name==='string'&&good(p.values));
   for(const [name,note] of Object.entries(saved?.notes||{})){
    const clean=Object.entries(note||{}).filter(([,n])=>Array.isArray(n)&&n.length===2&&n.every(v=>Number.isFinite(v)&&v>=0)&&n[0]<=n[1]+1e-6);
    if(clean.length)blank.notes[name]=Object.fromEntries(clean);
   }
  }catch{ /* Private browsing or a damaged entry. Play without a memory. */ }
  return blank;
 }
 function remember(){
  try{localStorage.setItem(KEY,JSON.stringify({...memory,sound}));return true}catch{return false}
 }

 // --- Face -------------------------------------------------------------
 const MOODS={
  ask:{Smile:.20,'Brows up':.20,nod:.01},
  sly:{Smile:.50,'Brows down':.34,'Wide eyes':.05,Mouth:.22,tilt:.07,nod:.04,zoom:.12},
  think:{'Brows down':.42,'Press lips':.40,Look:.60,'Look up':.62,Mouth:.36,turn:.09,nod:-.05,tilt:-.06},
  yes:{Smile:.75,'Brows up':.50},
  no:{Frown:.40,'Brows up':.45,'Press lips':.40,tilt:.06},
  unsure:{'Brows down':.50,Look:-.75,Mouth:-.45,'Press lips':.35,tilt:-.09},
  guess:{Smile:.55,'Brows up':.65,'Wide eyes':.35,zoom:.28,nod:.03},
  grin:{Smile:.90,'Jaw open':.18,Blink:.14,'Brows up':.25,zoom:.20},
  wink:{Smile:.75,Wink:1,Mouth:-.18,zoom:.20,tilt:.08},
  shock:{'Brows up':1,'Wide eyes':.65,'Jaw open':.60,Oo:.25,nod:-.07},
  sad:{Frown:.70,'Brows up':.40,'Look up':-.55,nod:.09}
 };
 const face={},speed={};
 let mood='ask',gesture=null,speaking=null;
 const later=(ms,fn)=>timers.push(setTimeout(fn,ms));
 let cut=-1e3;
 function silence(){
  if(!('speechSynthesis' in window))return;
  if(speechSynthesis.speaking||speechSynthesis.pending)cut=performance.now();
  speechSynthesis.cancel();
 }
 function hush(){
  token++;timers.forEach(clearTimeout);timers=[];speaking=null;
  silence();
 }
 function feel(name){mood=name;if(reduced.matches&&rig?.speech)step(0,true)}

 // Rough mouth shapes from spelling: enough to look like speech.
 const LIPS={a:[.40,0,.25],e:[.24,0,.42],i:[.20,0,.46],o:[.34,.55,0],u:[.18,.62,0],y:[.16,0,.35],w:[.12,.66,0],
  m:[0,0,0,1],b:[0,0,0,1],p:[0,0,0,1],f:[.05,0,.12,.5],v:[.05,0,.12,.5],r:[.14,.25,0],l:[.18,0,.12],s:[.06,0,.34],h:[.20,0,.1]};
 const mouth={open:0,round:0,wide:0,press:0};
 function articulate(now,dt){
  let shape=[0,0,0,0];
  if(speaking){
   const i=Math.floor((now-speaking.start)/speaking.pace),text=speaking.text;
   if(i>=text.length&&!speaking.voiced)speaking=null;
   else if(i>=0&&i<text.length)shape=LIPS[text[i].toLowerCase()]||(/[a-z]/i.test(text[i])?[.12,0,.12]:shape);
  }
  const k=1-Math.exp(-dt/48);
  ['open','round','wide','press'].forEach((key,i)=>mouth[key]+=((shape[i]||0)-mouth[key])*k);
 }
 function step(now,still=false){
  const dt=clamp(now-before,1,50);before=now;
  const goal=MOODS[mood],s=rig.speech,sec=dt/1000;
  for(const key of [...Object.keys(shapes),'nod','turn','tilt','zoom']){
   const to=goal[key]||0;
   if(still){face[key]=to;speed[key]=0;continue}
   // Slightly underdamped, so changes of expression overshoot a touch.
   const stiff=key==='zoom'?38:key==='Wink'||key==='Blink'?420:key.length<5?70:130;
   speed[key]=(speed[key]||0)+((to-(face[key]||0))*stiff-(speed[key]||0)*1.65*Math.sqrt(stiff))*sec;
   face[key]=(face[key]||0)+speed[key]*sec;
  }
  if(!still)articulate(now,dt);
  s.weights.fill(0);
  const add=(name,v)=>{const k=rig.names.indexOf(name);if(k>=0)s.weights[k]=clamp(s.weights[k]+v,0,1)};
  for(const [label,[pos,neg]] of Object.entries(shapes)){
   const v=face[label];
   for(const [name,w] of Object.entries(v>=0?pos:neg))add(name,w*Math.abs(v));
  }
  add('jaw_drop',mouth.open*1.5);
  for(const side of ['_l','_r']){
   add('lip_pucker'+side,mouth.round*.9);add('lip_stretcher'+side,mouth.wide*.8);
   add('lower_lip_depressor'+side,mouth.open*.6);add('lip_pressor'+side,mouth.press*.5);
  }
  const t=now/1000,alive=still?0:1;
  // Blinks at uneven intervals, a little more often while thinking.
  const beat=(t%3.7)-1.4,second=(t%9.1)-6.2;
  const blink=alive*Math.max(0,1-Math.abs(beat)/.09,1-Math.abs(second)/.09);
  if(mood!=='wink'&&mood!=='shock')for(const side of ['_l','_r'])add('eyes_closed'+side,blink);
  let nod=face.nod+alive*(.010*Math.sin(t*1.1)+mouth.open*.05),turn=face.turn+alive*.018*Math.sin(t*.73),tilt=face.tilt+alive*.010*Math.sin(t*.91);
  if(gesture&&alive){
   const u=(now-gesture.start)/gesture.length;
   if(u>=1)gesture=null;
   else{const v=Math.sin(u*Math.PI*4)*Math.sin(u*Math.PI);if(gesture.kind==='nod')nod+=.075*v;else turn+=.085*v}
  }
  const drift=alive*.022*Math.sin(Math.floor(t/1.3)*2.4);
  rig.gaze=[face.Look*.26+drift,-face['Look up']*.19];
  s.zoom=Math.max(0,face.zoom);
  s.rotation=product(product([Math.sin(nod),0,0,Math.cos(nod)],[0,Math.sin(turn),0,Math.cos(turn)]),[0,0,Math.sin(tilt),Math.cos(tilt)]);
  pose(rig,0,true);draw();
 }
 function animate(now){
  if(!open()||!rig?.speech)return;
  pace(now-before);animating=true;
  step(now);
  loop=requestAnimationFrame(animate);
 }

 // --- Voice ------------------------------------------------------------
 // Only voices that run on the device. Others would send the text to a server.
 const voice=()=>'speechSynthesis' in window?(v=>v.find(x=>x.default)||v.find(x=>/en[-_](GB|US)/.test(x.lang))||v[0])
  (speechSynthesis.getVoices().filter(v=>v.localService&&/^en/i.test(v.lang))):null;
 function soundButton(){
  $('#sound').hidden=!voice();
  $('#sound').setAttribute('aria-pressed',sound);
 }
 if('speechSynthesis' in window)speechSynthesis.addEventListener?.('voiceschanged',soundButton);
 function say(text){
  line.textContent=text;
  silence();
  const id=++token,talk=speaking={text,start:performance.now()+60,pace:46,voiced:false},v=sound&&voice();
  if(!v)return;
  const u=new SpeechSynthesisUtterance(text);
  u.voice=v;u.lang=v.lang;u.rate=1.06;u.pitch=.92;
  const mine=()=>id===token&&speaking===talk;
  u.onstart=()=>{if(mine()){talk.voiced=true;talk.pace=62;talk.start=performance.now()}};
  // Pull the lips back into step at every word.
  u.onboundary=e=>{if(mine())talk.start=performance.now()-e.charIndex*talk.pace};
  u.onend=u.onerror=()=>{if(mine())speaking=null};
  // iPhones only allow the first line inside the tap itself. Chrome drops a line
  // queued straight after an interrupted one, so wait a moment in that case.
  if(performance.now()-cut>60)speechSynthesis.speak(u);
  else setTimeout(()=>{if(id===token&&open())speechSynthesis.speak(u)},60);
 }

 // --- Rounds -----------------------------------------------------------
 const pick=list=>list[Math.floor(Math.random()*list.length)];
 function buttons(...list){
  actions.replaceChildren(...list.map(([label,fn,quiet])=>{
   const b=document.createElement('button');
   b.textContent=label;b.onclick=fn;if(!quiet)b.className='lead';
   return b;
  }));
 }
 function show(next){
  phase=next;
  $('#replies').hidden=next!=='ask';
  form.hidden=next!=='lost';
  actions.hidden=!['intro','guess','won','done'].includes(next);
  $('#back').disabled=next!=='ask'||!mind?.count;
  $('#round').textContent=next==='ask'?'Question '+(mind.count+1):next==='guess'?'My guess':next==='intro'?'Read my mind':'Round over';
  bar.style.width=(next==='ask'||next==='guess'?100*Math.sqrt(mind.best().chance):next==='won'?100:0)+'%';
  const n=memory.people.length+Object.keys(memory.notes).length;
  $('#forget').hidden=!n||!['intro','done','won'].includes(next);
 }
 function intro(){
  mind=null;misses=0;hush();
  show('intro');feel('ask');
  buttons(['I’ve got someone',start]);
  say('Think of someone, real or made up. I’ll try to guess who.');
 }
 function start(){
  hush();misses=0;
  mind=Mind.create(people,QUESTIONS,memory);
  advance();
 }
 function advance(){
  if(!mind.alive||misses>=3||mind.count>=34)return lose();
  if(Mind.ready(mind,misses))return guess();
  question=mind.next();
  if(!question)return guess();
  show('ask');
  feel(mind.best().chance>.4?'sly':'ask');
  say(question.text);
 }
 function reply(answer){
  if(phase!=='ask'||!question)return;
  hush();
  mind.answer(question.tag,answer);question=null;
  gesture=answer===2?null:{kind:answer<2?'nod':'shake',start:performance.now(),length:620};
  feel(answer<2?'yes':answer===2?'unsure':'no');
  for(const b of replies)b.disabled=true;
  $('#back').disabled=true;
  later(330,()=>feel('think'));
  later(820,()=>{for(const b of replies)b.disabled=false;advance()});
 }
 replies.forEach((b,i)=>b.onclick=()=>reply(Number(b.dataset.answer??i)));
 function guess(){
  const {name}=mind.best();
  show('guess');feel('guess');
  buttons(['Yes, that’s it',()=>win(name)],['No',()=>miss(name),true]);
  say(pick(['You’re thinking of ','I see it now. It’s ','It has to be '])+name+(/[.!?]$/.test(name)?'':'.'));
 }
 function miss(name){
  hush();misses++;mind.reject(name);
  feel('shock');
  gesture={kind:'shake',start:performance.now()+350,length:700};
  actions.hidden=true;line.textContent='Hmm.';
  later(750,()=>feel('think'));later(1150,advance);
 }
 function win(name){
  hush();
  Mind.learn(memory,people,tags,name,mind.steps());remember();
  show('won');feel('grin');gesture={kind:'nod',start:performance.now(),length:800};
  buttons(['Play again',start],['Done',close,true]);
  const n=mind.count;
  say(pick(['Knew it.','Your face gave it away.','Too easy.'])+' It took me '+n+' question'+(n===1?'':'s')+'.');
  later(1000,()=>feel('wink'));later(1450,()=>feel('grin'));
 }
 function lose(){
  show('lost');feel('shock');
  nameInput.value='';
  $('#names').replaceChildren(...mind.names().map(n=>Object.assign(document.createElement('option'),{value:n})));
  say('You beat me. Who was it?');
  later(900,()=>feel('sad'));
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const result=Mind.learn(memory,people,tags,nameInput.value,mind.steps());
  if(!result){nameInput.focus();return}
  hush();
  const kept=remember();
  show('done');feel('yes');
  buttons(['Play again',start],['Done',close,true]);
  say(!kept?'Good one. I can’t save it in this browser, though.':result.added?'Nice to meet you, '+result.name+'. I’ll remember next time.':'I do know '+result.name+'! I’ll look harder next time.');
  actions.firstChild.focus({preventScroll:true});
 };
 $('#skipTeach').onclick=intro;
 $('#back').onclick=()=>{if(phase==='ask'&&mind.count){hush();mind.undo();advance()}};
 $('#restart').onclick=intro;
 $('#forget').onclick=()=>{
  memory={people:[],notes:{}};remember();$('#forget').hidden=true;
  hush();feel('unsure');say('Done. I’ve forgotten everything you taught me.');
 };
 $('#sound').onclick=()=>{
  sound=!sound;remember();soundButton();
  if(!sound){silence();speaking=null}
 };

 // --- Panel ------------------------------------------------------------
 function launch(){
  if(open()||current!==models.gnm||!current.ready||document.body.classList.contains('encoding'))return;
  window.closeVoice?.();window.cancelRender?.();settle();
  rig=current.rigs[0];resume=performing;wasNeutral=neutral;
  hideHint();openPanel(false);reset();perform(false);
  rig.speech={weights:new Float32Array(rig.names.length),mask:rig.names.map(()=>1),rotation:[0,0,0,1],zoom:0,look:0};
  for(const key of Object.keys(shapes))face[key]=speed[key]=0;
  for(const key of ['nod','turn','tilt','zoom'])face[key]=speed[key]=0;
  panel.hidden=false;document.body.classList.add('game-open');
  soundButton();
  before=performance.now();
  intro();
  if(!reduced.matches)loop=requestAnimationFrame(animate);
  actions.firstChild.focus({preventScroll:true});
 }
 function close(){
  if(!open())return;
  hush();cancelAnimationFrame(loop);animating=false;gesture=null;
  panel.hidden=true;document.body.classList.remove('game-open');
  rig.speech=null;neutral=wasNeutral;
  if(current.rigs[0]===rig){refresh();if(resume)perform(true)}
  rig=null;
 }
 window.closeGame=close;
 $('#mind').onclick=launch;
 $('#quit').onclick=()=>{close();$('#mind').focus({preventScroll:true})};
 document.addEventListener('keydown',e=>{
  if(!open()||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='Escape'&&$('#lighting').hidden&&!$('#renderDialog').open){$('#quit').click();return}
  if(phase!=='ask'||e.target===nameInput||replies[0].disabled||e.repeat)return;
  const answer={y:0,n:4,'?':2,1:0,2:1,3:2,4:3,5:4}[e.key.toLowerCase()];
  if(answer!==undefined){e.preventDefault();reply(answer)}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&open()){silence();speaking=null}});
 window.addEventListener('pagehide',close);
 const visit=()=>{if(location.hash==='#guess')launch()};
 window.addEventListener('portraitready',visit);visit();
})();
