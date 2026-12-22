'use strict';

// The goal is 3.4 m high. Horizontal positions are fractions of its half
// width, so a phone can unfold mid-save without losing the shot or the hand.
const Keeper=(()=>{
 const HEIGHT=3.4,TICK=1/120,PERFECT=.30;
 const limit=(x,l,h)=>Math.min(h,Math.max(l,x));
 const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 const side=x=>x<0?'R':'L';
 function create(random=Math.random){
  const glove=sign=>({sign,x:.82*sign,y:1.98,vx:0,vy:0,u:0,at:-10,until:0,hit:-10});
  return {random,time:0,half:2.25,wait:.48,launched:0,round:1,goals:0,saves:0,perfect:0,score:0,
   streak:0,chain:0,lives:3,clean:true,shots:[],events:[],L:glove(1),R:glove(-1),last:null,toss:{x:.94,y:2.83},
   lean:0,lift:0,dip:0,ended:false,side:random()<.5?1:-1};
 }
 // The first five shots teach the different heights. Later rounds introduce
 // pairs with overlapping flights and a visible late bend in the target.
 function serve(w){
  const n=++w.launched,round=Math.ceil(n/5),slot=(n-1)%5,rand=w.random;
  const gold=slot===4,paired=round>=2&&slot===2,curve=!gold&&round>=2&&(slot===0||round>=3&&slot===3);
  const duration=Math.max(.58,1.08-.047*(round-1))+(n<=2?.32:n<=5?.13:0)+(curve?.14:gold?.08:0);
  if(n<=3||paired||w.same||rand()<.62){w.side*=-1;w.same=false}else w.same=true;
  const lane=n<=5?[2,0,1,2,0][n-1]:Math.floor(rand()*3);
  const u=w.side*(lane===1?.73+.105*rand():.42+.405*rand());
  const y=[.43+rand()*.41,1.26+rand()*.66,2.62+rand()*.37][lane];
  const s={n,u,y,duration,gold,curve,age:0,from:rand()*.82-.41,
   bend:curve?(lane===0?1:lane===2?-1:rand()<.5?-1:1)*(.88+.35*rand()):0};
  w.round=round;w.shots.push(s);
  // The second ball of a pair is in the air before the first one arrives.
  w.wait=(round>=2&&slot===1)?Math.max(.40,.68-round*.035):
   duration+(gold?1.06:Math.max(.16,.45-round*.035));
  w.events.push({type:'serve',shot:s});
 }
 function target(s){
  const k=smooth((s.age/s.duration-.18)/.52);
  return {u:s.u,y:s.y+(1-k)*limit(s.bend,.43-s.y,2.99-s.y)};
 }
 function aim(w,u,y){
  const g=w[side(u)],now=w.time;
  if(!w.shots.length&&w.wait>.22||w.ended)return;
  const shot=w.shots.find(s=>side(s.u)===side(u));
  g.u=limit(u,-.99,.99);g.ty=limit(y,.12,HEIGHT-.04);
  // A tap stays up through this shot. Holding and sliding can correct it.
  g.until=now+(shot?Math.max(.18,shot.duration-shot.age+.105):.30);
  if(shot){
   const near=Math.hypot((g.u-shot.u)*w.half,g.ty-shot.y)<.34;
   if(near&&g.on!==shot){g.at=now;g.on=shot}
   if(!near)g.on=null;
  }
 }
 function hand(w,g,dt,menu){
  const t=w.time,active=g.until>t,d=g.sign,pulse=Math.sin(4*t+d*.42);
  const x=active?g.u*w.half:d*(menu?.85:.78)+.055*pulse+w.lean*.44;
  const y=active?g.ty:(menu?2.05+d*.12*Math.cos(t*1.75):1.89)+.068*pulse+w.lift*.43-w.dip*.26;
  // Critically damped on the way out. Extra spring on the way home.
  const pull=active?2350:190,drag=active?76:17;
  g.vx+=((x-g.x)*pull-g.vx*drag)*dt;g.vy+=((y-g.y)*pull-g.vy*drag)*dt;
  g.x+=g.vx*dt;g.y+=g.vy*dt;
 }
 function impact(w,s){
  const g=w[side(s.u)],x=s.u*w.half,y=s.y;
  // Accept an accurate tap right up to contact, even if there wasn't time
  // for the glove animation to cover the whole width of the goal.
  if(g.on===s&&w.time-g.at<.095){g.x=g.u*w.half;g.y=g.ty;g.vx=g.vy=0}
  const d=Math.hypot(x-g.x,y-g.y);
  const saved=d<=.47,perfect=saved&&d<.34&&w.time-g.at<=PERFECT&&g.on===s;
  let points=0,life=false;
  if(saved){
   g.hit=w.time;g.until=w.time+.085;
   w.streak++;w.saves++;w.chain=Math.max(w.streak,w.chain);
   if(perfect)w.perfect++;
   points=(perfect?200:100)*(s.gold?2:1)*Math.min(5,1+Math.floor((w.streak-1)/3));
   if(s.gold&&w.lives<3){w.lives++;life=true}
  }else{
   w.lives--;w.streak=0;w.clean=false;w.goals++;
  }
  const sheet=s.gold&&w.clean;
  if(sheet)points+=500;
  if(s.gold)w.clean=true;
  w.score+=points;
  w.last={type:'impact',n:s.n,u:s.u,y,time:w.time,saved,perfect,gold:s.gold,life,sheet,points};
  w.events.push(w.last);
  // Keep just one pose. No video, readback or frame copies during play.
  const merit=2*Math.abs(s.u)+Math.abs(s.y-1.7)+(perfect?1:0)+(s.gold?.4:0);
  if(saved&&(!w.highlight||merit>w.highlight.merit)){
   w.highlight={merit,time:w.time+.012,L:{...w.L},R:{...w.R},last:w.last,
    half:w.half,lean:w.lean,lift:w.lift,dip:w.dip,shots:[]};
  }
  if(!w.lives){w.ended=true;w.shots.length=0}
 }
 function step(w,dt=TICK,menu=false){
  w.time+=dt;
  if(!menu&&!w.ended){
   if((w.wait-=dt)<=0)serve(w);
   for(const s of w.shots)s.age+=dt;
  }
  hand(w,w.L,dt,menu);hand(w,w.R,dt,menu);
  if(menu){
   const phase=w.time*1.75/Math.PI,arc=phase%1,toLeft=Math.floor(phase)%2===0;
   const from=toLeft?w.L:w.R,to=toLeft?w.R:w.L,p=smooth((arc-.20)/.60);
   const flight=limit((arc-.2)/.6,0,1);
   w.toss.x=(from.x+.12*from.sign)*(1-p)+(to.x+.12*to.sign)*p;
   w.toss.y=from.y*(1-p)+to.y*p+.631+4*.81*flight*(1-flight);
  }
  const x=(w.L.x+w.R.x)/w.half,top=Math.max(w.L.y,w.R.y),low=Math.min(w.L.y,w.R.y);
  const move=1-Math.exp(-dt*11);
  w.lean+=(limit(x*1.7,-1,1)-w.lean)*move;
  w.lift+=(smooth((top-2.2)/.83)-w.lift)*move;
  w.dip+=(smooth((1.58-low)/1.13)-w.dip)*move;
  if(w.shots.length&&w.shots[0].age>=w.shots[0].duration)impact(w,w.shots.shift());
 }
 return {HEIGHT,TICK,PERFECT,create,step,target,aim};
})();

// Drive the same skeleton as Body. The wrists meet the projected glove
// centres precisely. Elbows fold behind them, knees bend towards the camera.
// The hips follow the hands with a delay and the trailing boot lifts off.
function keeperPose(w,S,menu=false){
 const t=w.time,p=S.points,l=w.lean,b=w.lift,d=w.dip;
 const age=w.last?t-w.last.time:10,flinch=Math.exp(-age*5)*Math.sin(age*17);
 const bounce=menu?.028*Math.sin(t*3.4):.041*Math.sin(t*6);
 const slump=w.ended?.29:0,x=.35*l+.04*Math.sin(t*2),y=1.56+b*.30-d*.30+bounce-slump;
 const a=l*(.50+.31*d)+.038*Math.sin(t*2.8),c=Math.cos(a),s=Math.sin(a);
 const at=(u,v,z)=>[x+c*u+s*v,y-s*u+c*v,z];
 function set(name,q){p[name].was=p[name].x;p[name].x=q}
 set('hips',[x,y,0]);set('mid',at(0,.24,.045));set('neck',at(0,.56,.09+slump*.6-flinch*.06));
 set('head',at(0,.84,.165+slump*.64-flinch*.10));set('crown',at(0,1.105,.18+slump*.65));
 for(const q of ['L','R']){
  const g=w[q],j=g.sign,h=[x+j*.098,y-.025-j*l*.044,.02],shoulder=at(j*.15,.51,.07);
  set('shoulder'+q,shoulder);set('hip'+q,h);
  const up=Math.max(0,-l*j),raise=.26*b+.40*up*up;
  const foot=[j*(.49+d*.21+up*.26)+l*.24,.084+raise,-.045-.23*up];
  set('foot'+q,foot);
  const bend=Math.sqrt(Math.max(.003,.817**2-(vec.gap(h,foot)/2)**2));
  const knee=vec.mix(h,foot,.5);
  knee[0]+=j*bend*.58;knee[1]+=bend*.13;knee[2]+=bend*.80;
  set('knee'+q,knee);
  S.feet[j>0?0:1].flat=1-Math.min(1,raise*3.6);
  const z=.39-.14*Math.exp(-Math.max(0,t-g.hit)*11),k=1-z/6.5;
  const hand=[g.x*k,1.7+(g.y-1.7)*k,z];
  set('hand'+q,hand);
  const arm=vec.sub(hand,shoulder),dist=Math.hypot(...arm);
  const pole=vec.unit(vec.cross(arm,vec.cross([j*.62,-1,-1.1],arm)));
  const elbow=vec.add(vec.mix(shoulder,hand,.5),pole,Math.sqrt(Math.max(.002,.50**2-dist*dist*.25)));
  set('elbow'+q,elbow);
  set('tip'+q,vec.add(hand,vec.unit(vec.sub(hand,elbow)),.16));
  S.reach[q]=Math.max(1,dist/.97);
 }
 S.support=1;
}
if(typeof module!=='undefined')module.exports={Keeper,keeperPose};
