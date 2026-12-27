'use strict';
// Retarget Vuena's CC0 quadruped motion to Yoshi. World Y up, facing +Z.
// One unit = half a head. The stance leg stays in world space until lift-off.
const {sin,cos,sqrt,abs,min,max,exp,atan2,hypot,PI}=Math,TAU=PI*2;
const clamp=(n,l=0,h=1)=>min(h,max(l,n)), mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const sm=(a,b,x)=>ease((x-a)/(b-a)),delta=a=>atan2(sin(a),cos(a));
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const at=(p,h,x,y,z)=>[p[0]+x*cos(h)+z*sin(h),p[1]+y,p[2]+z*cos(h)-x*sin(h)];
const origin=[0,0,0];
function track(bank,name,t,loop=true){
  const a=bank[name],n=a.length-1,f=loop?(t%1+1)%1:clamp(t);
  const i=min(n-1,Math.floor(f*n));
  return blend(a[i],a[i+1],f*n-i).map(x=>x*.0001);
}
class Cat{
  constructor(bank){
    this.bank=bank;this.pos=[0,0,0];this.yaw=-.66;this.clock=0;this.phase=.18;
    this.glance=this.aimX=this.aimY=0;this.speed=0;this.step=0;this.rush=0;this.turn=0;this.idle=0;
    this.action='walk';this.time=0;this.goal=null;this.paws=[];this.look=0;
    this.fold=0;this.doze=0;this.bow=0;this.pet=0;this.jump=0;this.advance=0;this.heading=null;
    this.resetFeet();
  }
  foot(i){return at(this.pos,this.yaw,(i%2?-1:1)*(i<2?.415:.51),.149,i<2?1.17:-1.16)}
  resetFeet(){this.paws=Array.from({length:4},(_,i)=>({p:this.foot(i),swing:false}))}
  command(name,point=null){
    this.action=name;this.time=0;this.idle=0;this.goal=point;this.pet=0;this.heading=null;this.advance=0;
  }
  move(dt){
    this.clock+=dt;this.time+=dt;this.pet=max(0,this.pet-dt);
    const goal=this.goal,dx=goal?goal[0]-this.pos[0]:0,dz=goal?goal[2]-this.pos[2]:0;
    const dist=hypot(dx,dz),diff=dist>.054?delta(atan2(dx,dz)-this.yaw):
      this.heading===null?0:delta(this.heading-this.yaw);
    const action=this.action,canMove=this.fold<.24&&this.doze<.15&&this.bow<.25;
    const turn=canMove?clamp(diff,-3.45*dt,3.45*dt):0;
    this.yaw+=turn;this.turn=turn/dt;
    if(abs(diff-turn)<.001)this.heading=null;
    const fast=action==='band'||action==='treat';
    const want=canMove&&goal?min(fast?5.45:2.65,sqrt(13*dist))*sm(1.22,.28,abs(diff)):0;
    this.speed+=clamp(want-this.speed,-12*dt,10*dt);
    const travel=min(dist,this.speed*dt);
    this.pos=at(this.pos,this.yaw,0,0,travel);
    if(dist<=.054){this.goal=null;this.speed=0}
    const busy=this.goal||this.speed>.1||this.heading!==null;
    this.idle=busy?0:this.idle+dt;
    const approach=(v,u,k)=>v+(u-v)*(1-exp(-dt*k));
    const effort=max(this.speed,abs(this.turn)*.86);
    this.step=approach(this.step,sm(.02,.88,effort),11);
    this.rush=approach(this.rush,sm(2.75,5,effort),10);
    this.phase+=(max(travel,abs(turn)*1.23,dt*this.step*1.44))/mix(2.45,3.18,this.rush);
    this.look=approach(this.look,clamp(diff,-.7,.7),10);
    const nap=action==='nap',stretch=action==='stretch',wash=action==='wash';
    const bow=nap||stretch?sm(.12,.8,this.idle)*sm(2.36,1.62,this.idle):0;
    this.bow=approach(this.bow,bow,8);
    this.doze=approach(this.doze,nap?sm(1.74,2.65,this.idle):0,6);
    this.fold=approach(this.fold,(wash&&this.heading===null)||(!nap&&!stretch&&this.idle>6.5&&action==='walk')?1:0,4.4);
    const hop=action==='band'||action==='bubbles';
    const j=hop?(this.idle-(action==='band'?1.05:.45))/.94:-1;
    const bounce=track(this.bank,action==='band'?'attack':'jump',j,false);
    this.jump=hop?max(0,bounce[0]-.146)*(action==='band'?12:3.65):0;
    this.air=j>0&&j<1?sin(PI*j)**2:0;
    this.pounce=action==='band'?this.air:0;
    // Bring the forefeet onto the elastic at landing. Carry each contact
    // forward only during the airborne part of the bound.
    if(action==='band'){
      this.jump+=.41*this.pounce;
      const advance=1.09*sm(.11,.86,j),step=advance-this.advance;
      this.advance=advance;
      this.pos=at(this.pos,this.yaw,0,0,step);
      for(const f of this.paws)f.p=at(f.p,this.yaw,0,0,step);
    }
    this.squat=hop?sm(.07,.36,this.idle)*sm(.32,0,j):0;
    this.wiggle=action==='band'?sin(this.idle*26)*.135*this.squat:0;
    this.eat=approach(this.eat||0,action==='treat'?sm(.06,.65,this.idle):0,11);
    this.wash=approach(this.wash||0,wash?sm(.36,1.12,this.idle):0,10);
    const cycle=this.phase;
    const walk=track(this.bank,'walk',cycle),run=track(this.bank,'run',cycle+.19);
    const gait=blend(walk,run,this.rush);
    this.paws.forEach((f,i)=>{
      const start=[.40,.90,.65,.15][i],phase=(cycle+1-start)%1;
      const reach=mix(.355,.46,this.rush),rest=this.foot(i);
      if(phase<reach&&this.step>.055){
        if(!f.swing){f.swing=true;f.settle=0;f.from=f.p.slice();f.begin=phase}
        const u=clamp((phase-f.begin)/max(.01,reach-f.begin));
        const lead=(1-reach)*.5*min(mix(.91,.60,this.rush),2.45/max(.01,abs(this.turn)*1.23));
        const next=at(this.pos,this.yaw+clamp(this.turn*lead,-.59,.59), (i%2?-1:1)*(i<2?.415:.51),.149,
          (i<2?1.17:-1.16)+this.speed*lead);
        // Use the source paw's forward arc while swinging. Lock contacts
        // independently so small changes in heading don't skate the back feet.
        const arc=sm(-.025,.025,walk[7+i*2]-(i<2?.075:-.105));
        const t=mix(ease(u),arc,.31*sin(PI*u));
        f.p=blend(f.from,next,t);
        f.p[1]+=(.185+clamp(gait[8+i*2]-.009,0,.03)*10)*sin(PI*u)*this.step;
      }else{
        f.swing=false;
        if(this.step<.65){
          const u=1-exp(-dt*10);
          if(!f.settle){f.settle=1;f.lift=hypot(f.p[0]-rest[0],f.p[2]-rest[2])}
          f.settle*=1-u;f.p=blend(f.p,rest,u);
          f.p[1]=.149+min(.17,f.lift*.42)*sin(PI*f.settle);
        }else{f.settle=0;f.p[1]=.149}
      }
      const d=hypot(f.p[0]-rest[0],f.p[2]-rest[2]);
      if(d>1.48)f.p=blend(rest,f.p,1.48/d);
    });
    const idle=track(this.bank,'idle',this.clock/2);
    let cue=blend(idle,gait,this.step);
    if(this.idle>2.8&&action==='walk')cue=blend(cue,track(this.bank,'idle_alt',(this.idle-2.8)/2.4),sm(2.8,3.25,this.idle)*sm(6.1,5.1,this.idle));
    if(this.fold)cue=blend(cue,track(this.bank,'sit',this.clock/2),this.fold);
    if(this.doze)cue=blend(cue,track(this.bank,'sleep',this.clock/3),this.doze);
    if(this.eat)cue=blend(cue,track(this.bank,'eat',clamp(this.idle/3)),this.eat);
    this.cue=blend(cue,bounce,this.air);
  }
  pose(){
    const t=this.clock,c=this.cue,b=this.bow,s=this.fold,d=this.doze,e=this.eat;
    const l=this.step,u=TAU*this.phase,w=this.wash,g=this.jump,a=this.air;
    const pet=sm(0,.34,this.pet)*sm(1.6,1.32,this.pet),rub=w*(.5+.5*cos(7*t));
    const nod=(c[0]-.146)*7*(1-s)*(1-d)*(1-a);
    const sway=.088*l*sin(u+.42);
    const rollStep=l*.048*cos(2*u-.36);
    const hip=[sway+this.wiggle,2.265+nod+rollStep+g-.30*this.squat+.18*b,-1.26];
    const chest=[-sway*.66,2.265+nod-rollStep+g-.52*this.squat-1.15*b-.38*e,1.02+.15*b+.36*this.pounce];
    hip[1]=mix(hip[1],.805+.024*sin(t*3),s+d);hip[2]+=.48*s;
    chest[1]=mix(chest[1],1.92,s);chest[1]=mix(chest[1],.76+.026*sin(t*2),d);chest[2]-=.67*s;
    const h=[chest[0]+c[4]*.19+this.look*.26,chest[1]+.819-l*.165+.08*pet+.032*sin(t*3.3),chest[2]+.81+.19*l];
    h[1]+=s*.48-.32*b-.74*e-.48*w+.30*a;
    h[2]+=.14*e+.15*b-.19*s;
    h[1]=mix(h[1],.885,d);h[2]=mix(h[2],1.78,d);h[0]+=.30*d+.29*w;
    const bubble=this.action==='bubbles'?sm(0,.6,this.idle):0;
    const yaw=this.look+this.glance+.61*c[4]+.11*sin(t*1.24)*(1-l)+.18*w+.32*d+this.aimX*bubble;
    const pitch=.012+.64*c[3]+.042*l*cos(2*u)-.26*pet+.27*b+.26*e+(.34+.3*rub)*w-.32*d+this.aimY*bubble+.22*this.squat;
    const roll=.046*sin(t*1.83)+.055*l*sin(u)-.27*w-.32*d-.11*pet;
    const blink=max(d,pet,.76*w,sm(.14,.045,abs((t+1.6)%4.72-.23)));
    const feet=this.paws.map(({p},i)=>{
      const side=i%2?-1:1,front=i<2;
      let q=at(origin,-this.yaw,p[0]-this.pos[0],p[1],p[2]-this.pos[2]);
      q=blend(q,[side*(front?.398:.90),.149,front?.85:-.12],s);
      q=blend(q,[side*(front?.38:.66),.149,front?1.93:-.42],d);
      if(front){
        q[2]+=.97*b+.61*this.pounce;
        if(i===0)q=blend(q,[.55,1.59+.15*rub,1.82-.18*rub],w);
      }
      q[1]+=g+a*(front?.37:.17);
      return q;
    });
    const tail=[];
    for(let i=0;i<=16;i++){
      const f=i/16,sw=sin(2.7*t-f*3.35);
      const high=sm(0,.85,f);
      let tip=[hip[0]*(1-f)+(.24*sw+.18*sin(u-3*f)*l+c[6]*3)*f,
        hip[1]+.25+(1.525-.73*l)*high-.48*sm(.78,1,f)+.18*sw*f,
        hip[2]-.59-2.36*f+.59*high+.43*sm(.76,1,f)];
      const curl=[1.6*sin(f*2.22),mix(hip[1]+.12,.218,sm(0,.57,f))+.055*sw*f,
        hip[2]-.68-.39*sin(f*6)+2.18*f*f];
      tail.push(blend(tip,curl,clamp(s+d)));
    }
    return {hip,chest,h,yaw,scapula:.104*l*sin(u-.78),pitch,roll,blink,feet,tail,s,d,b,w,e,t,rub,pet};
  }
}
