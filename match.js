'use strict';

function createKeeperGame(figure){
 const {puppet}=figure,stadium=Stadium.create(),sound=Kit.sound;
 const ui=$('#keeperUI'),start=$('#kickoff'),share=$('#keeperShare'),pause=$('#keeperPause');
 const board=$('#scoreboard'),verdict=$('#verdict'),guide=$('#matchGuide'),tip=$('#keeperTip'),talk=$('#matchTalk');
 const KEY='face-keeper-best',results=[...$('#results').children],chances=[...$('#chances').children];
 let best=0,phase='menu',w,bits=[],left=0,record=false,tipUntil=0,cheerUntil=0;
 const pointers=new Set();
 try{best=Number(localStorage.getItem(KEY))||0}catch{/* The match also works without storage. */}
 const score=n=>n.toLocaleString('en');
 const whistle=()=>{
  sound.note(1370,1860,.14,{gain:.052,type:'sine'});
  sound.note(1870,1680,.16,{gain:.046,type:'sine',delay:.10});
 };
 function status(){
  $('#points').textContent=score(w.score);
  $('#chances').setAttribute('aria-label',w.lives+(w.lives===1?' life left':' lives left'));
  chances.forEach((h,i)=>h.classList.toggle('lost',i>=w.lives));
  $('#multiplier').textContent='×'+Math.min(5,1+Math.floor(w.streak/3));
  $('#setNumber').textContent='Round '+w.round;
 }
 function change(next){
  phase=next;ui.dataset.phase=phase;
  const live=phase==='play',end=phase==='over',menu=phase==='menu';
  $('#season').hidden=live;board.hidden=!live;
  $('#matchTitle').hidden=!menu;verdict.hidden=menu||live;
  $('#matchControls').hidden=live;share.hidden=!end;pause.hidden=!live;
  $('#keeperRecord span').textContent=(record?'New best ':'Best ')+score(best);
  if(live)return;
  pointers.clear();tip.hidden=true;talk.hidden=true;tipUntil=0;
  start.querySelector('span').textContent=end?'Play again':menu?'Kick off':'Resume';
  if(!menu){
   verdict.textContent=end?score(w.score)+' pts':'Paused';
   guide.textContent=end?w.saves+(w.saves===1?' save':' saves')+' · '+w.perfect+' perfect · Best streak '+w.chain:
    'Round '+w.round+' · '+score(w.score)+' points · '+w.lives+(w.lives===1?' life':' lives');
  }else{
   guide.innerHTML='Tap the rings to save. <span>Miss a shot, lose a life.</span>';
  }
  share.textContent=navigator.share?'Share':'Save card';
 }
 function hint(text,duration){
  tip.textContent=text;tip.hidden=false;tipUntil=w.time+duration;
 }
 function cheer(text,tone=''){
  cheerUntil=w.time+.86;
  talk.hidden=false;talk.textContent=text;talk.dataset.tone=tone;
  talk.classList.remove('flash');void talk.offsetWidth;talk.classList.add('flash');
 }
 function begin(){
  sound.wake();
  if(phase!=='pause'){
   w=Keeper.create();left=0;bits=[];record=false;cheerUntil=0;
   results.forEach(e=>delete e.dataset.save);
   whistle();
   hint('Tap the ring before the ball hits',2.15);
  }
  change('play');status();canvas.focus({preventScroll:true});run();
 }
 function freeze(){
  if(phase!=='play'||w.ended)return;
  change('pause');sound.rest();start.focus({preventScroll:true});run();
 }
 function finish(){
  record=w.score>best;
  if(record){
   best=w.score;
   try{localStorage.setItem(KEY,String(best))}catch{/* Keep the session best. */}
  }
  change('over');whistle();start.focus({preventScroll:true});
 }
 function serve(s){
  if((s.n-1)%5===0){
   results.forEach(e=>delete e.dataset.save);
   if(s.n>1)whistle();
  }
  status();
  if(s.gold)hint(w.lives<3?'Gold ball! Save it to win a life back':'Gold ball! Double points',s.duration);
  else if(s.curve)hint('It bends! Follow the ring',s.duration);
  else if(s.n===2)hint('Tap when the ring turns pink for double points',s.duration);
  else if(s.n===7)hint('Two shots! Tap both rings',s.duration+.65);
  else if(s.n===3&&w.lives===1)hint('Aim for the centre of the ring',s.duration);
  sound.note(145,43,.14,{gain:.18,type:'sine'});sound.hiss(.11,1200,150,.16);
  if(s.gold)for(let i=0;i<3;i++)sound.note(560+i*167,610+i*167,.13,{delay:i*.07,gain:.064});
 }
 function hit(e){
  results[(e.n-1)%5].dataset.save=e.saved?'yes':'no';
  status();tip.hidden=true;
  if(e.saved){
   const words=e.perfect?'Perfect!':e.gold?'Gold!':w.streak===3?'Hat-trick!':e.y<.95?'Low save!':Math.abs(e.u)>.73?'Full stretch!':'Saved!';
   cheer(words+' +'+score(e.points),e.gold?'gold':e.perfect?'':'ok');
   if(e.sheet||e.life)hint(e.sheet?'Clean sheet! 500 bonus included':'One life back',1);
   if(!reduced.matches){
    Kit.buzz(e.perfect?[12,20,18]:13);
    const shades=e.gold?['#ffc42c','#fff075','#ffffff']:['#fffff4','#cefa43','#ffa145','#7efedf'];
    for(let i=0;i<(e.perfect||e.gold?32:14);i++){
     const a=Math.random()*Math.PI*2,v=1+Math.random()*3;
     bits.push({time:w.time,u:e.u,y:e.y,vx:v*Math.cos(a),vy:1.3+v*Math.sin(a),life:.32+Math.random()*.45,angle:a,color:shades[i%4]||'#fff'});
    }
   }
   sound.hiss(.15,3300,270,.22);
   const tone=310+Math.min(6,w.streak)*46;
   sound.note(tone,tone*1.5,.17);
   if(e.perfect||e.gold){
    sound.note(tone*1.5,tone*2,.19,{delay:.08});
    sound.note(tone*2,tone*2.4,.20,{delay:.15,gain:.07});
    sound.hiss(.79,900,350,.075);
   }
  }else{
   cheer(w.lives?'Goal!':'Full time','bad');
   sound.hiss(.48,1200,400,.16);sound.note(255,74,.48);
   if(!reduced.matches)Kit.buzz(54);
  }
 }
 function play(ms){
  if(phase!=='play'&&phase!=='menu')return;
  const menu=phase==='menu';
  if(menu&&reduced.matches)return;
  left+=Math.min(100,ms)/1000;
  while(left>=Keeper.TICK){
   Keeper.step(w,Keeper.TICK,menu);left-=Keeper.TICK;
   for(const e of w.events)e.type==='serve'?serve(e.shot):hit(e);
   w.events.length=0;
  }
  if(!menu&&w.ended&&w.time-w.last.time>.86)finish();
  if(w.time>=tipUntil)tip.hidden=true;
  if(w.time>=cheerUntil)talk.hidden=true;
  if(bits.length)bits=bits.filter(p=>w.time-p.time<p.life);
  const last=w.last,fresh=last&&w.time-last.time<.49,shot=w.shots[0];
  scene.mood=phase==='over'&&w.highlight?'giggle':w.ended?'over':fresh?(last.saved?'giggle':'ouch'):menu?'calm':shot?.gold?'whoa':shot?'held':'calm';
  scene.focus=menu?[w.toss.x*.62,w.toss.y,1.84]:shot?[shot.u*w.half,shot.y,1.45+2*(1-shot.age/shot.duration)]:[0,2.55,5];
  figure.step(ms);
 }
 const scene={
  halfWidth:5,keeper:true,headScale:1.85,air:true,mood:'calm',
  frame(cam){
   yaw=pitch=0;
   const half=w.half;
   stadium.layout(cam,w);
   // A resize may be the only paint while paused or on the results screen.
   if(half!==w.half){
    for(const q of ['L','R'])if(w[q].until>w.time)w[q].x*=w.half/half;
    if(w.highlight){
     const best=w.highlight;
     for(const q of ['L','R'])if(best[q].until>best.time)best[q].x*=w.half/best.half;
     best.half=w.half;
    }
    scene.drive();
   }
  },
  drive(){keeperPose(display(),puppet,phase==='menu')},
  head(look){
   const turn=spinTo.about([0,1,0],clamp(look.y,-.52,.52)),dip=spinTo.about([1,0,0],clamp(look.x*.64,-.32,.39));
   return spinTo.times(spinTo.about([0,0,1],-display().lean*.36),spinTo.times(turn,dip));
  },
  solid(){}
 };
 function display(){
  return phase==='over'&&w.highlight||w;
 }
 function saveCard(){
  let card;
  try{card=stadium.card(w,display(),scale=>figure.paint(0,scale))}
  finally{figure.paint();stadium.draw(display(),false,[])}
  if(navigator.share)return Kit.share(share,'I made '+w.saves+(w.saves===1?' save':' saves')+' and scored '+score(w.score)+' points in Keeper. Can you beat me?','#keeper',card);
  const link=document.createElement('a');
  link.href=card.toDataURL('image/png');link.download='Keeper-'+w.score+'.png';link.click();
 }
 function reach(e){
  const v=stadium.view,b=canvas.getBoundingClientRect();
  Keeper.aim(w,(e.clientX-b.left-v.cx)/v.half,(v.ground-e.clientY+b.top)/v.k);
 }
 // Three keys on each side cover the top, middle and bottom lanes. A key
 // directs the corresponding glove to the current ring in that lane.
 function key(e){
  if(e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
  const name=e.key.toLowerCase();
  if(name==='p'||name==='escape'){
   if(phase==='pause')begin();else freeze();
  }else if((name===' '||name==='enter')&&e.target.tagName!=='BUTTON'&&phase!=='play')begin();
  else if(phase==='play'){
   const i=['q','a','z','e','d','c'].indexOf(name);
   if(i<0)return;
   const sign=i>=3?1:-1,lane=i%3;
   const s=w.shots.find(s=>Math.sign(s.u)===sign);
   const at=s&&Keeper.target(s);
   if(at&&lane===(at.y>2.25?0:at.y<1.1?2:1))Keeper.aim(w,at.u,at.y);
   else Keeper.aim(w,sign*.74,[2.85,1.65,.61][lane]);
  }else return;
  e.preventDefault();
 }
 function visibility(){if(document.hidden)freeze();else if(!frame)run()}
 return {
  inner:figure,puppet,
  get awake(){return !document.hidden&&(phase==='play'||phase==='menu'&&!reduced.matches)},
  get state(){return {phase,w,best,view:stadium.view}},
  step:play,
  paint(){figure.paint();stadium.draw(display(),phase==='menu',bits)},
  grab(e){
   if(phase==='play'){pointers.add(e.pointerId);reach(e)}
   return true;
  },
  drag(e){if(pointers.has(e.pointerId))reach(e);return true},
  drop(e){pointers.delete(e.pointerId);return true},
  enter(){
   w=Keeper.create();w.L.y=2.17;w.R.y=1.93;
   record=false;bits=[];left=0;change('menu');
   puppet.brace=false;puppet.held.clear();puppet.relax();
   scene.mood='calm';scene.focus=[0,2.55,5];figure.scene=scene;
   scene.drive();figure.enter();sound.button($('#keeperSound'));
   start.onclick=begin;pause.onclick=freeze;
   share.onclick=saveCard;
   document.addEventListener('keydown',key);
   document.addEventListener('visibilitychange',visibility);
   window.addEventListener('blur',freeze);
  },
  leave(){
   document.removeEventListener('keydown',key);
   document.removeEventListener('visibilitychange',visibility);
   window.removeEventListener('blur',freeze);
   pointers.clear();bits=[];stadium.reset();figure.scene=null;phase='menu';
   for(const q of Object.values(puppet.points)){q.x=q.home.slice();q.was=q.home.slice()}
   for(const f of puppet.feet){f.planted=true;f.step=null;f.flat=1}
   puppet.support=1;puppet.stand=[0,0];puppet.shock=0;
   sound.rest();figure.leave();
  },
  tilt(){}
 };
}
