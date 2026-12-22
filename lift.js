'use strict';

// Lift Off. The game clock, the cat, the altitude and the passenger's springs
// all use the same fixed step. No timers keep ticking behind the pause screen.
const Lift=(()=>{
 const TICK=1/120,SECONDS=30;
 const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
 function create(random=Math.random){
  return {random,phase:'menu',time:0,left:SECONDS,cat:'sleep',age:0,limit:2.65,nap:1,
   height:0,speed:0,down:false,held:0,thrust:0,rise:0,vy:0,bounce:0,hat:0,hatV:0,
   clean:0,chain:0,boost:false,caught:0,loss:0,wind:0,longest:0,scored:false,events:[]};
 }
 // A link carries just the nap seed and the floor to beat. Only the
 // cat's schedule draws from this stream. Quips and audio are cosmetic.
 function ride(seed=1+Math.floor(Math.random()*2147483646)){
  let r=seed;
  return Object.assign(create(()=>(r=r*16807%2147483647)/2147483647),{seed});
 }
 function challenge(code){
  const match=/^([1-9]\d{0,9})\.(\d{1,2})$/.exec(code);
  if(!match||+match[1]>2147483646)return null;
  return {seed:Number(match[1]),target:Number(match[2])};
 }
 const level=w=>Math.floor(w.height);
 const route=w=>'?ride='+w.seed+'.'+level(w)+'#lift';
 const safe=w=>w.cat==='sleep'||w.cat==='stir';
 const firing=w=>w.phase==='play'&&w.down&&safe(w);
 function cat(w,state,seconds){
  w.cat=state;w.age=0;w.limit=seconds;
  w.events.push(state);
 }
 function catchHim(w){
  w.caught++;w.chain=0;w.boost=false;w.down=false;w.held=0;
  w.loss=Math.min(level(w),2);w.height=Math.max(0,w.height-2);w.speed=0;
  w.vy=-3.7;w.hatV=3.6;
  cat(w,'busted',1.85);
 }
 function press(w){
  if(w.phase==='menu')w.phase='play';
  if(w.phase!=='play'||w.down||w.cat==='busted')return;
  w.down=true;w.held=0;
  if(w.cat==='watch')catchHim(w);
  else if(safe(w))w.events.push('start');
 }
 function release(w,cancel=false){
  if(!w.down)return;
  w.down=false;
  if(!cancel&&w.phase==='play'&&safe(w)){
   // One bonus per nap. Little taps in the warning window cannot farm it.
   if(w.cat==='stir'&&!w.scored&&w.held>.32){
    w.clean++;w.chain++;w.scored=true;w.height++;
    w.events.push('bonus');
   }
   w.events.push('cut');
  }
  w.held=0;
 }
 function pause(w){
  if(w.phase==='play'){release(w,true);w.phase='pause'}
  else if(w.phase==='pause')w.phase='play';
 }
 function next(w){
  // The sequence is fixed by nap number, even when the other player
  // gets caught or unlocks a booster at a different time.
  const difficulty=clamp((w.nap-1)/7),r=w.random;
  if(w.cat==='sleep')cat(w,'stir',.74-.36*difficulty);
  else if(w.cat==='stir'){
   const watch=.79+r()*.74;
   if(w.down)catchHim(w);
   else{
    if(!w.scored)w.chain=0;
    cat(w,'watch',watch);
   }
  }else{
   w.nap++;w.boost=w.chain===3;w.scored=false;
   if(w.boost)w.chain=0;
   // Follow a quick catnap with a long snore.
   const duration=w.nap%3===1?2.57+r()*.26:w.nap%3===0?1.04+r()*.56:1.92+r()*1.34-difficulty*.74;
   cat(w,'sleep',duration);
  }
 }
 function step(w,dt=TICK){
  if(w.phase!=='play')return;
  w.time+=dt;w.age+=dt;
  w.left=Math.max(0,SECONDS-w.time);
  const on=firing(w),old=level(w);
  if(on){
   w.held+=dt;w.wind+=dt;w.longest=Math.max(w.held,w.longest);
  }else w.held=0;
  const ramp=clamp(w.held/1.45);
  const target=on?(.69+.31*ramp):0;
  w.thrust+=(target-w.thrust)*(1-Math.exp(-dt*(on?12:17)));
  w.speed+=((on?(1.12+1.6*ramp)*(w.boost?2:1):0)-w.speed)*(1-Math.exp(-dt*(on?13:18)));
  w.height+=dt*w.speed;
  if(level(w)>old)w.events.push('floor');
  // The bellhop has inertia. A sudden stop sends his hat up on its own.
  const goal=w.thrust*(.58+.22*ramp+.04*Math.sin(w.time*29));
  w.vy+=((goal-w.rise)*84-w.vy*9)*dt;
  w.rise+=w.vy*dt;
  w.bounce*=Math.exp(-dt*10);
  if(w.rise<0){
   if(w.vy<-1.35){w.bounce=clamp(-w.vy/5);w.hatV=Math.max(w.hatV,1.7*w.bounce);w.events.push('land')}
   w.rise=0;w.vy*=-.16;
  }
  w.hatV-=10*dt;
  w.hat+=w.hatV*dt;
  if(w.hat<0){w.hat=0;w.hatV=Math.abs(w.hatV)*.25}
  if(w.left<1e-6){
   release(w,true);w.phase='over';w.left=w.speed=w.thrust=w.rise=w.hat=w.bounce=0;
   w.events.push('finish');return;
  }
  if(w.age>=w.limit)next(w);
 }
 return {TICK,SECONDS,create,ride,challenge,route,step,level,firing,press,release,pause};
})();

// The uniform, hands and face are the real skinned portrait. The bellhop
// braces for inspection, scrambles in mid-air and buckles when he lands.
function liftPose(w,S,reduced=false){
 const menu=w.phase==='menu',over=w.phase==='over',t=w.time,p=S.points;
 const flap=menu?.24:w.thrust,rise=menu?0:w.rise*(reduced?.4:1);
 const caught=w.cat==='busted'&&!over,rumble=reduced?0:Math.sin(t*31)*flap;
 const cringe=caught?Math.exp(-w.age*1.7):0,dip=w.bounce*.24+cringe*.25;
 const lean=(menu?-.12:-.035)+flap*.10*Math.sin(t*6)-.16*cringe;
 const hips=[-.055*flap+.022*rumble,1.64+rise-dip+.018*Math.sin(3*t),0];
 const at=(x,y,z)=>[hips[0]+x+lean*y,hips[1]+y-lean*x,z];
 const set=(n,x)=>{p[n].was=p[n].x;p[n].x=x};
 set('hips',hips);set('mid',at(0,.245,.02));set('neck',at(0,.565,.03));
 set('head',at(0,.84,.105+cringe*.1));set('crown',at(0,1.11,.12));
 // Bend a two-bone chain towards a pole, allowing some rubbery extension.
 function joint(a,b,pole,len){
  const axis=vec.sub(b,a),dir=vec.unit(vec.cross(axis,vec.cross(pole,axis)));
  return vec.add(vec.mix(a,b,.5),dir,Math.sqrt(Math.max(.001,len*len-vec.dot(axis,axis)*.25)));
 }
 for(const q of ['L','R']){
  const j=q==='L'?1:-1,phase=j*Math.sin(t*9),kick=flap*(.5+.49*phase);
  const hip=at(j*.098,-.025,0),shoulder=at(j*.15,.51,.02);
  set('hip'+q,hip);set('shoulder'+q,shoulder);
  const raised=rise*(.29+.56*kick);
  const foot=[j*(.20+.23*flap+.21*kick+.14*dip),.084+raised,-.06-kick*.34];
  const knee=joint(hip,foot,[j*(.58+flap),0,1],.818);
  set('knee'+q,knee);set('foot'+q,foot);
  S.feet[j>0?0:1].flat=1-Math.min(1,raised*5);
  let hand=at(j*.30,-.39,.105);
  if(menu)hand=q==='L'?at(.24,.045,.22):at(-.52,.47,.15);
  if(over)hand=at(j*.23,.05,.16);
  const wave=at(j*(.61+kick*.09),.83+phase*.36,.14);
  // Keep the flailing fingertips in view on narrow screens.
  wave[0]=Math.max(-.80,wave[0]);
  hand=vec.mix(hand,wave,menu?0:flap);
  if(caught)hand=vec.mix(hand,at(j*.28,.81,.09),Math.min(1,cringe*2.8));
  const elbow=joint(shoulder,hand,[j*.72,-1,-.8],.5);
  set('elbow'+q,elbow);set('hand'+q,hand);
  const fingers=vec.unit(vec.add(vec.sub(hand,elbow),[j*.17,.32,0],flap));
  set('tip'+q,vec.add(hand,fingers,.158));
 }
 S.support=1;
}
if(typeof module!=='undefined')module.exports={Lift,liftPose};
