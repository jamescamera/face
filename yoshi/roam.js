'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let cat,paint,bank,paused=reduced,dirty=true,orbit=0,pitch=.265,zoom=1,focus=[0,0,0],dot=null,toy=null;
let width,height,scale,span=6.35,base,dpr,last=0,quality=1.5,samples=0,cost=0;
const hints={walk:'Tap the floor to walk · Drag to turn',band:'Tap to toss the hairband again',treat:'Tap to offer more salmon',bubbles:'Tap to blow more bubbles',wash:'Tap the floor to walk again',nap:'Tap to wake Yoshi'};
function resize(){
 width=innerWidth;height=innerHeight;dpr=min(devicePixelRatio||1,2,2200/max(width,height));
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);dirty=true;
}
function screen(p){
 const [x,y,z]=at(origin,orbit,...sub(p,focus));
 return [width/2+x*scale,base+(z*sin(pitch)-y*cos(pitch))*scale];
}
function ground(x,y){
 const a=(x-width/2)/scale,b=clamp((y-base)/scale/sin(pitch),-7,7);
 return at(focus,-orbit,a,0,b);
}
function project(p){return screen(at(cat.pos,cat.yaw,...p))}
function oval(pos,rx,ry,angle,color){
 ctx.save();ctx.translate(...pos);ctx.rotate(angle);ctx.scale(rx,ry);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,'#39332900');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function circle(p,r,fill,stroke,lw=1){
 ctx.beginPath();ctx.arc(...p,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}
}
function floor(p){
 // Sparse floor marks provide a stationary reference when the camera tracks.
 const u=1.42;
 for(let i=-10;i<=10;i++)for(let k=-12;k<=12;k++){
   const a=screen([(Math.round(focus[0]/u)+i)*u,0,(Math.round(focus[2]/u)+k)*u]);
   if(a[0]<0||a[0]>width||a[1]<0||a[1]>height)continue;
   const opacity=.158*sm(-2.15,-.4,(a[1]-base)/scale)*sm(height-50,base,a[1]);
   if(opacity>.008)circle(a,.99,'rgba(32,32,27,'+opacity+')');
 }
 const squash=sin(pitch),angle=orbit+cat.yaw;
 const shadow=(v,r,k)=>{
   const [x,y]=project([v[0],0,v[2]]);
   oval([x,y],r*scale,r*scale*squash,0,'rgba(45,37,30,'+k+')');
 };
 for(let i=0;i<=6;i++)shadow(blend(p.hip,p.chest,i/6),2.05+.26*cat.jump,.104/(1+.84*cat.jump));
 for(const a of [p.hip,p.chest,p.h])shadow(a,1.12,.41*sm(2.4,.68,a[1]));
 for(let f of p.feet){
   const a=clamp(f[1]-.15);
   shadow(f,.55+a*.5,.42*(1-a));
   shadow(f,.30,.49*sm(.44,.14,f[1]));
 }
 p.tail.forEach(v=>{if(v[1]<1)shadow(v,.41,.18*(1-v[1]))});
 if(dot&&cat.clock-dot.time<2.65){
   const age=cat.clock-dot.time,s=screen(dot.p);
   ctx.save();ctx.translate(...s);ctx.scale(1,squash);ctx.globalAlpha=sm(2.65,1.3,age);
   circle([0,0],5,'#fa5923');circle([0,0],10+21*sm(0,.9,age),null,'#ef5c2d',1.6);ctx.restore();
 }
}
function band(){
 const f=sm(0,.54,cat.time);
 let v=blend(toy.from,toy.p,f),h=1.12*4*f*(1-f)+.16*max(0,sin((cat.time-.54)*17))*sm(.82,.55,cat.time);
 if(cat.idle>1.74)v=at(toy.p,cat.yaw,.37*sm(1.74,2.00,cat.idle),0,.45*sm(1.74,2.00,cat.idle));
 const r=.29*scale;
 oval(screen(v),r*1.4,r*.52,0,'#20180e64');
 ctx.save();ctx.translate(...screen(offset(v,0,h+.055,0)));ctx.rotate((1-f)*6.2-.08);
 ctx.scale(1,sin(pitch)+.18+.37*(1-f));ctx.beginPath();ctx.ellipse(0,0,r,r*.94,0,0,TAU);ctx.lineWidth=max(3,r*.23);ctx.strokeStyle='#9f2317';ctx.stroke();
 ctx.translate(0,-1);ctx.lineWidth=max(2,r*.149);ctx.strokeStyle='#ff6029';ctx.stroke();ctx.restore();
}
function tube(p){
 const target=screen(toy.p);
 const m=basis(p.yaw,p.pitch,p.roll);
 const mouth=project(turnPoint(m,p.h,0,-.60,.938));
 const f=cat.eat,s=scale;
 const side=sin(cat.yaw+orbit+p.yaw)<0?-1:1;
 const end=blend([target[0],target[1]-.27*s],mouth,f);
 const bob=sin(cat.clock*14);
 ctx.save();ctx.translate(...end);ctx.scale(side,1);ctx.rotate(.28+.06*bob*f);
 ctx.scale(s,s);
 if(f>.5){ctx.fillStyle='#ef9392';ctx.beginPath();ctx.ellipse(.045,.039,.064+.038*bob,.042,0,0,TAU);ctx.fill()}
 ctx.fillStyle='#ea976a';ctx.fillRect(.085,-.034,.16,.08);
 ctx.fillStyle='#f5efda';ctx.fillRect(.165,-.07,.145,.14);
 ctx.beginPath();ctx.roundRect(.27,-.145,1.04,.29,.036);ctx.fillStyle='#e8491c';ctx.fill();
 ctx.fillStyle='#fdf1d8';ctx.fillRect(.32,-.145,.10,.29);ctx.fillRect(1.13,-.145,.045,.29);
 ctx.translate(.77,0);ctx.scale(side/100,side/100);
 ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.fillText('SALMON',0,4);
 ctx.restore();
}
function fizz(){
 for(let i=0;i<15;i++){
   const time=(cat.time*(.18+(i%5)*.023)+i*.397)%1;
   const x=(.5+.40*sin(13*i+cat.time*.92))*width,y=height*(1.09-1.23*time),r=i?6+((31*i)%17):25;
   const g=ctx.createRadialGradient(x-r*.31,y-r*.45,0,x,y,r);
   g.addColorStop(0,'#ffffffc2');g.addColorStop(.24,'#ffffff38');g.addColorStop(.72,'#67bef91f');g.addColorStop(.93,'#fdbcbd61');g.addColorStop(1,'#a8cbdcaa');
   circle([x,y],r,g,'#ffffffec',1.2);circle([x-r*.37,y-r*.52],r*.13,'#fffe');
 }
}
function draw(){
 const p=cat.pose(),start=performance.now();
 const limit=height<500?height-84:height-190;
 const density=min(width/6.45,limit/5.68)*zoom;
 scale=min(width/span,limit/5.68)*zoom;
 // Bound the camera at normal zoom. Close-ups deliberately allow cropping.
 const here=at(origin,orbit,...sub(cat.pos,focus)),angle=orbit+cat.yaw;
 const half=width/(2*scale);
 let left=-1.75,right=1.75;
 for(const [joint,r] of [[p.h,1.22],[p.hip,1.15],[p.tail[15],.53],[p.tail[11],.50]]){
   const x=at(origin,angle,...joint)[0];
   left=min(left,x-r);right=max(right,x+r);
 }
 if(cat.action==='treat'){
   const x=at(origin,angle,...p.h)[0]+2.20*sin(angle+p.yaw);
   left=min(left,x-.24);right=max(right,x+.24);
 }
 const correction=here[0]-clamp(here[0],-half-left,half-right);
 if(half*2>right-left)focus=at(focus,-orbit,correction,0,0);
 base=height*.485+1.94*scale;
 ctx.clearRect(0,0,width,height);
 floor(p);
 if(cat.action==='band'&&toy)band();
 const [x,y]=screen(cat.pos);
 paint(ctx,p,cat.yaw+orbit,pitch,scale,x,y,quality,density);
 if(cat.action==='treat'&&toy)tube(p);
 if(cat.action==='bubbles')fizz();
 if(++samples>10){
   cost=mix(cost,performance.now()-start,.13);
   if(cost>30&&quality>.59){quality=max(.58,quality*.84);cost=20}
 }
 dirty=false;
}
function step(dt){
 // Follow the largest rising bubble. Damp the look down as it wraps.
 const drift=1-exp(-dt*5);
 const lead=cat.time*.18%1;
 cat.aimX=mix(cat.aimX,.62*sin(cat.time*.92)-.17,drift);
 cat.aimY=mix(cat.aimY,clamp(.68-1.64*lead,-.69,.32),drift);
 const angle=delta(cat.yaw+orbit);
 const glance=cat.action==='walk'?sm(.33,1.48,cat.idle)*clamp(-angle*.64,-.65,.65):0;
 cat.glance=mix(cat.glance,glance,drift);
 if(cat.action==='walk'&&cat.idle>1.25&&cat.idle<1.29&&abs(angle)>1.85){
   cat.heading=Math.sign(angle)*.64-orbit;
 }
 cat.move(dt);
 const a=cat.action;
 if((a==='band'&&cat.idle>2.6)||(a==='treat'&&cat.idle>3.12)||(a==='wash'&&cat.idle>4.8)||(a==='bubbles'&&cat.idle>8.5)||(a==='stretch'&&cat.idle>2.45))choose('walk');
 const local=at(origin,orbit,...sub(cat.pos,focus)),side=sin(cat.yaw+orbit);
 const running=(a==='band'||a==='treat')&&cat.goal;
 const wide=running?10.7:cat.action==='band'?8.82:cat.goal||cat.heading!==null?8.95:6.10+1.79*abs(side)-.65*cat.fold;
 span=mix(span,wide,1-exp(-dt*(wide>span?7:2.1)));
 const limit=min(2.32,max(.36,width/(2*scale)-3.20));
 let dx=local[0]-clamp(local[0],-limit,limit);
 if(toy&&cat.goal){
   const tx=at(origin,orbit,...sub(toy.p,focus))[0];
   const room=width/(2*scale)-.81;
   dx=mix(dx,tx-clamp(tx,-room,room),sm(1.4,3.6,abs(tx-local[0]))*.69);
 }
 if(!cat.goal&&cat.idle>.25)dx=mix(dx,local[0],sm(.25,1.28,cat.idle));
 if(a==='treat'&&!cat.goal)dx=local[0]+side*.84;
 if(a==='band'&&!cat.goal)dx=local[0]+side*.34;
 const v=1-exp(-dt*6.8);
 focus=at(focus,-orbit,dx*v,0,local[2]*v);
}
function loop(now){
 const dt=clamp((now-last)*.001,0,.1);
 if(!paused&&dt>=(cat.doze>.94?.041:.015)){
   let left=dt;while(left>.00001){const n=min(.016,left);step(n);left-=n}
   last=now;dirty=true;
 }
 if(dirty)draw();
 requestAnimationFrame(loop);
}
function setPaused(value){
 paused=value;last=performance.now();
 const button=$('#pause');
 button.title=value?'Resume':'Pause';button.setAttribute('aria-label',button.title);
 button.innerHTML='<svg viewBox="0 0 24 24">'+(value?'<path d="M7 4l12 8-12 8Z" fill="currentColor"/>':'<path d="M8 5v14M16 5v14" stroke-width="3"/>')+'</svg>';
}
function choose(action,point){
 if(!cat)return;
 setPaused(false);dot=null;toy=null;
 if(action==='band'||action==='treat'){
   const dir=screen(cat.pos)[0]>width*.49?-1:1;
   const aim=point?atan2(point[0]-cat.pos[0],point[2]-cat.pos[2]):dir*(action==='treat'?.72:1.17)-orbit;
   const reach=action==='band'?2.31:2.73;
   const length=point?max(.35,hypot(point[0]-cat.pos[0],point[2]-cat.pos[2])-reach):action==='band'?4.1:2.24;
   const end=at(cat.pos,aim,0,0,length);
   toy={p:at(end,aim,0,0,reach),from:at(cat.pos,-orbit,0,0,1.7)};
   cat.command(action,end);
 }else{
   cat.command(action,point);
   if(action==='wash'||action==='bubbles'||action==='nap'){
     cat.heading=(action==='nap'?-.87:action==='wash'?-.46:.275)-orbit;
   }
   if(point)dot={p:point,time:cat.clock};
 }
 for(const btn of document.querySelectorAll('[data-action]'))btn.setAttribute('aria-pressed',String(btn.dataset.action===(action==='stretch'?'walk':action)));
 $('#hint').textContent=hints[action]||hints.walk;
}
function tap(x,y){
 const p=cat.pose();
 if(cat.action==='nap'){choose('walk');return}
 for(let joint of [p.h,p.chest,p.hip]){
   const [a,b]=project(joint);
   if(hypot(x-a,y-b)<scale*.94){
     choose('walk');cat.pet=1.6;return;
   }
 }
 const action=cat.action;
 if(action==='bubbles'){choose('bubbles');return}
 choose(action==='band'||action==='treat'?action:'walk',ground(x,y));
}
function reset(){
 cat=new Cat(bank);orbit=0;pitch=.265;zoom=1;span=7.25;focus=origin.slice();
 choose('walk');
 if(!reduced){cat.pos=[.8,0,-1.7];cat.resetFeet();cat.command('walk',[-.68,0,.35])}
 cat.move(.001);setPaused(reduced);dirty=true;
}
async function start(){
 const [a,b]=await Promise.all(['head.bin?v=1','tracks.json?v=1'].map(path=>fetch(path)));
 if(!a.ok||!b.ok)throw Error('Missing model');
 bank=await b.json();paint=makeCoat(await a.arrayBuffer());
 resize();reset();draw();$('#load').hidden=true;
 addEventListener('resize',resize);
 const pointers=new Map(),gap=()=>{const [a,b]=pointers.values();return hypot(a.x-b.x,a.y-b.y)||1};
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});if(pointers.size>1)pointers.forEach(p=>p.moved=true)};
 canvas.onpointermove=e=>{
   const p=pointers.get(e.pointerId);if(!p)return;
   const dx=e.clientX-p.x,dy=e.clientY-p.y;
   if(!p.moved&&hypot(dx,dy)<4)return;
   const before=pointers.size===2?gap():0;
   p.x=e.clientX;p.y=e.clientY;p.moved=true;
   if(before)zoom=clamp(zoom*gap()/before,.66,2.24);
   else{orbit+=dx*.009;pitch=clamp(pitch-dy*.004,.11,.54)}
   dirty=true;
 };
 canvas.onpointerup=e=>{const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(p&&!p.moved)tap(e.clientX,e.clientY)};
 canvas.onlostpointercapture=canvas.onpointercancel=e=>pointers.delete(e.pointerId);
 canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*exp(-e.deltaY*.0012),.66,2.24);dirty=true};
 canvas.onkeydown=e=>{
   const v={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
   if(v)choose('walk',at(cat.pos,-orbit,v[0]*3,0,v[1]*3));
   else if(e.key===' ')setPaused(!paused);else if(e.key==='Home')reset();else return;
   e.preventDefault();
 };
 for(const button of document.querySelectorAll('[data-action]'))button.onclick=()=>{
   const a=button.dataset.action;
   if(a==='walk'){
     const sign=sin(cat.yaw+orbit)<0?1:-1;
     choose('walk',at(cat.pos,-orbit,sign*4.75,0,.925));
   }else choose(a);
 };
 $('#pause').onclick=()=>setPaused(!paused);$('#reset').onclick=reset;
 document.addEventListener('visibilitychange',()=>{last=performance.now()});
 requestAnimationFrame(loop);
}
start().catch(err=>{console.error(err);$('#load').textContent='Yoshi couldn’t load. Refresh to retry.'});
