'use strict';

// Fling. Pull the lanky figure down like a slingshot and let go. He flies from
// hook to hook while the goo rises underneath.

// --- Rules -------------------------------------------------------------------
// One body, his chest, moves here in metres. Nothing in this part draws, so
// tools/check_fling.cjs can play the game on its own.
const Fling=(()=>{
 const G=15,REST=1.15,PULL=2,SPEED=17,WIDE=2.35,CATCH=1.15,FULL=15;
 const hookX=(h,t)=>h.x+(h.kind==='slide'?h.far*Math.sin(t*h.rate+h.phase):0);
 const burrX=(b,t)=>clamp(b.x+b.far*Math.sin(t*b.rate+b.phase),-WIDE+.3,WIDE-.3);
 const range=(r,a,b)=>a+(b-a)*r();
 function create(random=Math.random){
  const w={x:0,y:-REST,vx:0,vy:0,ax:0,ay:0,angle:0,spin:0,turned:0,time:0,state:'hang',hook:null,skip:null,since:0,held:0,pull:null,
   hooks:[{x:0,y:0,kind:'still',phase:0}],stars:[],burrs:[],pads:[],goo:-7.5,moving:false,charge:0,top:0,from:0,hurt:0,rocket:0,spared:false,events:[],built:0,random,last:{x:0,y:0}};
  w.hook=w.hooks[0];grow(w);
  return w;
 }
 // Build a little more of the climb. Everything gets meaner with height.
 function grow(w){
  const r=w.random;
  while(w.last.y<w.y+18){
   const n=++w.built,a=w.last,h=a.y,y=h+range(r,2.3,Math.min(3.7,2.8+h*.012));
   let x=clamp(range(r,-1.75,1.75),-1.75,1.75);
   // Zigzag more often than not. Straight up gets dull.
   if(n>1&&Math.abs(x-a.x)<.8&&r()<.75)x=clamp(a.x+(a.x>0?-1:1)*range(r,1.1,2.3),-1.75,1.75);
   if(n===1)x=.5;
   const roll=r(),kind=h>14&&roll<Math.min(.34,.12+h*.0018)?'slide':h>32&&roll>1-Math.min(.45,.12+h*.002)?'drop':'still';
   const hook={x:kind==='slide'?x*.35:x,y,kind,phase:range(r,0,6.28),rate:range(r,.9,1.35+Math.min(.9,h*.004)),far:range(r,.8,1.3),left:Math.max(.95,1.9-h*.004)};
   w.hooks.push(hook);
   // Stars mark the way, or a detour.
   const count=n<3?3:r()<.72?2+Math.floor(r()*2):0,bow=range(r,-.9,.9);
   for(let i=1;i<=count;i++){const k=i/(count+1);w.stars.push({x:clamp(a.x+(x-a.x)*k+bow*Math.sin(k*3.14),-2,2),y:h+(y-h)*k+.15,phase:r()*6})}
   if(h>22&&r()<Math.min(.46,.12+h*.0014)){const burr={x:clamp(-x*range(r,.3,1.1),-1.7,1.7),y:h+(y-h)*range(r,.35,.75),far:r()<.35+h*.002?range(r,.5,1.3):0,rate:range(r,.8,1.7),phase:r()*6};
    // Never one that waits where he has to hang.
    if(Math.abs(burr.x-hook.x)<1.2)burr.x=hook.x+(hook.x>0?-1.2:1.2);
    w.burrs.push(burr);
   }
   if(h>9&&r()<.3)w.pads.push({side:r()<.5?-1:1,y:h+range(r,.3,2),size:.75});
   w.last={x:hook.x,y};
  }
  const low=w.goo-3;
  for(const k of ['hooks','stars','burrs','pads'])if(w[k].length>60)w[k]=w[k].filter(o=>o.y>low);
 }
 const alive=h=>!h.gone;
 const nearest=w=>{const h=w.hooks.find(o=>alive(o)&&o.y>w.y+4);return h?hookX(h,w.time):0};
 // One moment of flight. The preview uses exactly this, so it never lies.
 function glide(b,w,t,dt){
  let ax=0,ay=-G;
  // His arms are long: he drifts towards a hook he can nearly reach.
  if(b.vy<3.5)for(const h of w.hooks){
   if(!alive(h)||h===b.skip)continue;
   const dx=hookX(h,t)-b.x,dy=h.y-b.y,d=Math.hypot(dx,dy);
   if(d<2.1&&d>.1){ax+=dx/d*9;ay+=Math.max(0,dy/d)*5;break}
  }
  b.vx+=ax*dt;b.vy=Math.max(-15,b.vy+ay*dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.ax=ax;b.ay=ay;
  const side=Math.sign(b.x),edge=WIDE-.35;
  let hit=null;
  if(Math.abs(b.x)>edge&&b.vx*side>0){
   b.x=side*edge;
   const pad=w.pads.find(p=>p.side===side&&Math.abs(p.y-b.y)<p.size+.25);
   if(pad){b.vx=-side*Math.max(5,Math.abs(b.vx));b.vy=Math.max(b.vy,0)*.4+10.5;b.skip=null;hit={type:'boing',pad}}
   else{b.vx*=-.7;hit={type:'bump',side}}
  }
  if(b.skip&&Math.hypot(hookX(b.skip,t)-b.x,b.skip.y-b.y)>CATCH*1.25&&b.air>.25)b.skip=null;
  b.air+=dt;
  let caught=null;
  if(b.vy<3.5&&b.air>.12)for(const h of w.hooks)if(alive(h)&&h!==b.skip&&Math.hypot(hookX(h,t)-b.x,h.y-b.y)<CATCH){caught=h;break}
  return {hit,caught};
 }
 const strength=pull=>clamp(Math.hypot(pull[0],pull[1])/PULL,0,1);
 function clip(pull){const l=Math.hypot(pull[0],pull[1]);return l>PULL?[pull[0]/l*PULL,pull[1]/l*PULL]:pull}
 function shot(w,pull){
  pull=clip(pull);
  const l=Math.hypot(pull[0],pull[1])||1,v=SPEED*(.42+.58*strength(pull)),x=hookX(w.hook,w.time);
  return {x:clamp(x+pull[0],-WIDE+.35,WIDE-.35),y:w.hook.y-REST+pull[1],vx:-pull[0]/l*v,vy:-pull[1]/l*v,skip:w.hook,air:0};
 }
 function preview(w,pull,seconds=1.7){
  const b=shot(w,pull),dots=[[b.x,b.y]];let caught=null;
  for(let i=1;i<=seconds*120;i++){
   const r=glide(b,w,w.time+i/120,1/120);
   if(i%8===0)dots.push([b.x,b.y]);
   if(r.caught){caught=r.caught;break}
   if(b.y<w.goo)break;
  }
  return {dots,caught,end:b};
 }
 function launch(w,pull){
  if(w.state!=='hang'||strength(pull)<.16)return false;
  const b=shot(w,pull);
  Object.assign(w,b);w.from=w.hook.y;w.state='fly';w.hook=null;w.pull=null;w.turned=0;w.moving=true;
  // Lean into it. A hard sideways shot turns somersaults.
  w.spin=-(Math.sign(w.vx)||1)*(1.2+Math.abs(w.vx)*.75);
  w.events.push({type:'launch',power:strength(pull)});
  return true;
 }
 function gain(w,n){
  if(w.state==='rocket')return;
  w.charge=Math.min(FULL,w.charge+n);
 }
 function lose(w,why){w.state='dead';w.hook=null;w.pull=null;w.vx*=.2;w.vy=-1.6;w.events.push({type:'dead',why})}
 function step(w,dt=1/120){
  w.time+=dt;w.hurt=Math.max(0,w.hurt-dt);
  const t=w.time,vx=w.vx,vy=w.vy;
  if(w.state==='hang'){
   const h=w.hook,hx=hookX(h,t);w.held+=dt;
   if(w.pull){
    const p=clip(w.pull),k=1-Math.exp(-dt*26),nx=w.x+(hx+p[0]-w.x)*k,ny=w.y+(h.y-REST+p[1]-w.y)*k;
    w.vx=(nx-w.x)/dt*.25;w.vy=(ny-w.y)/dt*.25;w.x=nx;w.y=ny;
   }else{
    const dx=w.x-hx,dy=w.y-h.y,l=Math.hypot(dx,dy)||1,ux=dx/l,uy=dy/l,out=w.vx*ux+w.vy*uy,s=Math.max(0,l-REST)*210+out*13;
    w.vx+=(-ux*s-w.vx*1.1)*dt;w.vy+=(-uy*s-G-w.vy*1.1)*dt;w.x+=w.vx*dt;w.y+=w.vy*dt;
   }
   const edge=WIDE-.35;if(Math.abs(w.x)>edge){w.x=Math.sign(w.x)*edge;w.vx*=-.5}
   const up=Math.atan2(-(hx-w.x),h.y-w.y),d=Math.atan2(Math.sin(up-w.angle),Math.cos(up-w.angle));
   w.angle+=d*(1-Math.exp(-dt*13));
   if(h.kind==='drop'&&w.moving&&(h.used=(h.used||0)+dt)>h.left){h.gone=true;w.state='fly';w.hook=null;w.skip=h;w.air=0;w.spin=.8;w.pull=null;w.from=h.y;w.turned=0;w.events.push({type:'snap',at:h})}
  }else if(w.state==='fly'){
   const r=glide(w,w,t,dt),turn=w.spin*dt;
   w.angle+=turn;w.turned+=turn;w.spin*=Math.exp(-dt*.25);
   if(r.hit){w.events.push(r.hit);if(r.hit.type==='boing')w.spin=-(Math.sign(w.vx)||1)*7;else w.spin*=-.6}
   if(r.caught){
    const h=r.caught,missed=w.hooks.filter(o=>alive(o)&&o.y>w.from+.1&&o.y<h.y-.1).length,flips=Math.floor((Math.abs(w.turned)+1.2)/6.283);
    w.state='hang';w.hook=h;w.held=0;w.since=t;
    const near=w.y-w.goo<2.3;
    gain(w,missed*2+flips);
    w.events.push({type:'catch',at:h,missed:h.y>w.from?missed:0,flips,near});
   }
  }else if(w.state==='rocket'){
   w.rocket-=dt;w.vy+=(20-w.vy)*(1-Math.exp(-dt*7));w.vx+=((clamp(w.aim??0,-1.6,1.6)-w.x)*4-w.vx)*(1-Math.exp(-dt*8));
   w.x+=w.vx*dt;w.y+=w.vy*dt;w.angle+=Math.atan2(Math.sin(-w.vx*.08-w.angle),Math.cos(-w.vx*.08-w.angle))*(1-Math.exp(-dt*9));
   if(w.rocket<=0){w.state='fly';w.vy=7;w.vx=0;w.air=0;w.skip=null;w.spin=-1.5;w.turned=0;w.from=w.y;w.charge=0;w.events.push({type:'burnout'})}
  }else{
   // Sinking slowly.
   w.vy+=(-.9-w.vy)*(1-Math.exp(-dt*3));w.vx*=Math.exp(-dt*3);w.x+=w.vx*dt;w.y+=w.vy*dt;
  }
  w.ax=(w.vx-vx)/dt;w.ay=(w.vy-vy)/dt;
  if(w.state==='dead')return w;
  for(const s of w.stars)if(!s.got&&Math.hypot(s.x-w.x,s.y-w.y-.15)<(w.state==='rocket'?1.3:.85)){s.got=true;gain(w,1);w.events.push({type:'star',at:s})}
  if(w.state!=='rocket'&&!w.hurt)for(const b of w.burrs){
   const dx=w.x-burrX(b,t),dy=w.y-b.y,d=Math.hypot(dx,dy);
   if(d>.76)continue;
   // Knocked clean off, but there is time to catch something below.
   const hung=w.hook;w.state='fly';w.hook=null;w.pull=null;w.skip=hung;w.air=0;w.vx=dx/(d||1)*6;w.vy=dy/(d||1)*4+3.5;w.spin=(dx>0?-1:1)*9;w.turned=0;w.from=w.y;
   w.hurt=1;w.charge=Math.max(0,w.charge-3);w.events.push({type:'hurt',at:b});break;
  }
  if(w.charge>=FULL&&w.state==='fly'){w.state='rocket';w.rocket=1.25;w.hook=null;w.events.push({type:'rocket'})}
  w.top=Math.max(w.top,w.y+REST);
  if(w.moving){w.goo+=dt*pace(w.top);w.goo=Math.max(w.goo,w.y-11)}
  if(w.y-.35<w.goo){
   if(w.spared)lose(w,'goo');
   else{
    // The goo spits him out once per climb.
    w.spared=true;w.y=w.goo+.36;w.state='fly';w.hook=w.skip=w.pull=null;w.air=0;w.vy=16.5;w.vx=(clamp(nearest(w),-1.6,1.6)-w.x)*.9;w.spin=5;w.turned=0;w.from=w.y;w.hurt=.6;w.events.push({type:'spit'});
   }
  }
  grow(w);
  return w;
 }
 const pace=top=>.5+Math.min(1.9,top*.0068);
 return {create,step,launch,preview,strength,clip,hookX,burrX,pace,REST,PULL,WIDE,FULL};
})();

// --- The game ----------------------------------------------------------------
function createFlingGame(figure){
 const {puppet}=figure,P=puppet.points,KEY='face-fling',{note,hiss}=Kit.sound,{buzz,say}=Kit;
 const CHEST=[0,2.1,0],ARM=.98,hud=$('#climb'),card=$('#wallCard'),sky=$('#sky'),tag=$('#bestTag');
 const ZONES=[{at:0,name:'',sky:'#eceae2'},{at:30,name:'Golden hour',sky:'#ffc38a'},{at:65,name:'Dusk',sky:'#b58ad6'},{at:105,name:'Into the night',sky:'#2c3566',dark:true},{at:160,name:'Space!',sky:'#0c0d1f',dark:true},{at:240,name:'Somewhere pink',sky:'#ff8fb8'},{at:330,name:'The void',sky:'#101312',dark:true}];
 let w=Fling.create(),phase='ready',best=0,passed=false,zone=0,grab=null,power=0,slow=1,slowFor=0,shake=0,camY=1,zoom=1,since=0,shotAt=0,ending=0,view={k:40},bits=[],shown='',clock=0,trail=0,mood=null,moodFor=0,plan=null;
 try{const s=JSON.parse(localStorage.getItem(KEY));if(Number.isFinite(s?.best)&&s.best>=0)best=s.best}catch{/* Private browsing or a damaged entry. */}
 const SOUND={
  tug:p=>note(120+p*170,130+p*190,.05,{type:'triangle',gain:.05}),
  launch:p=>{hiss(.3,700+p*2200,300,.16);note(190,420+p*520,.22,{gain:.13})},
  catch:()=>{note(330,300,.07,{type:'square',gain:.05});hiss(.06,3000,900,.14)},
  star:n=>{const f=660*2**([0,2,4,7,9][n%5]/12+Math.floor(n/5)*.25);note(f,f,.14,{type:'sine',gain:.10})},
  skip:n=>[0,4,7,12].slice(0,n+1).forEach((k,i)=>note(523*2**(k/12),523*2**(k/12),.18,{delay:i*.055})),
  boing:()=>note(130,620,.28,{type:'sine',gain:.24}),
  bump:()=>note(150,70,.10,{type:'sine',gain:.18}),
  hurt:()=>{hiss(.2,2600,200,.3);note(520,120,.3,{type:'square',gain:.08})},
  snap:()=>{hiss(.12,4200,900,.3);note(800,200,.14,{type:'square',gain:.05})},
  spit:()=>{hiss(.3,500,1800,.3);note(70,480,.35,{type:'sine',gain:.26})},
  rocket:()=>{hiss(1.3,900,3800,.4);[392,523,659,784,1047].forEach((f,i)=>note(f,f*1.01,.3,{delay:i*.08}))},
  dead:()=>{hiss(.6,700,90,.4);[392,330,262,175].forEach((f,i)=>note(f,f*.94,.24,{delay:.05+i*.13}))},
  best:()=>[784,988,1175,1568].forEach((f,i)=>note(f,f,.22,{type:'sine',delay:i*.07})),
  alarm:()=>note(880,820,.05,{type:'square',gain:.03})
 };

 // --- Shapes ----------------------------------------------------------------
 const solid=[],SHAPES={};
 const face=(...p)=>{const n=vec.unit(vec.cross(vec.sub(p[1],p[0]),vec.sub(p[2],p[0])));for(const q of p)solid.push(...q,...n)};
 function shape(name,build){const from=solid.length/6;build();SHAPES[name]=[from,solid.length/6-from]}
 const smooth=(u,v,at,normal)=>{
  for(let i=0;i<u;i++)for(let j=0;j<v;j++)for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])solid.push(...at((i+a)/u,(j+b)/v),...normal((i+a)/u,(j+b)/v));
 };
 const T=Math.PI*2,ball=(a,b)=>[Math.sin(b*Math.PI)*Math.cos(a*T),Math.cos(b*Math.PI),Math.sin(b*Math.PI)*Math.sin(a*T)];
 shape('ring',()=>smooth(28,10,(a,b)=>{const r=1+.27*Math.cos(b*T);return [Math.cos(a*T)*r,Math.sin(a*T)*r,.27*Math.sin(b*T)]},(a,b)=>[Math.cos(a*T)*Math.cos(b*T),Math.sin(a*T)*Math.cos(b*T),Math.sin(b*T)]));
 shape('ball',()=>smooth(14,9,ball,ball));
 shape('burr',()=>{
  smooth(14,9,(a,b)=>ball(a,b).map(v=>v*.72),ball);
  for(let i=0;i<22;i++){
   const y=1-2*(i+.5)/22,r=Math.sqrt(1-y*y),d=[r*Math.cos(i*2.39996),y,r*Math.sin(i*2.39996)],u=vec.unit(vec.cross(d,Math.abs(y)<.9?[0,1,0]:[1,0,0])),v=vec.cross(d,u);
   const rim=k=>[0,1,2].map(j=>d[j]*.62+(u[j]*Math.cos(k*T/6)+v[j]*Math.sin(k*T/6))*.17),tip=d.map(q=>q*1.22);
   for(let k=0;k<6;k++)face(rim(k),rim(k+1),tip);
  }
 });
 shape('star',()=>{
  const edge=i=>{const r=i%2?.46:1,a=i*Math.PI/5;return [Math.sin(a)*r,Math.cos(a)*r,0]};
  for(let i=0;i<10;i++){face(edge(i+1),edge(i),[0,0,.34]);face(edge(i),edge(i+1),[0,0,-.34])}
 });
 shape('box',()=>{for(let f=0;f<6;f++){const s=f%2?-1:1,q=(a,b)=>f<2?[a*s,b,s]:f<4?[s,b,-a*s]:[a,s,-b*s];face(q(-1,-1),q(1,-1),q(1,1));face(q(-1,-1),q(1,1),q(-1,1))}});
 const props=Kit.program(Kit.projection()+`
 layout(location=0) in vec3 p;layout(location=1) in vec3 n;
 layout(location=2) in vec4 place;layout(location=3) in vec4 turn;layout(location=4) in vec4 tint;layout(location=5) in vec3 size;
 out vec3 normal,colour;out float glow;
 vec3 spun(vec3 v){float c=cos(turn.w),s=sin(turn.w);vec3 a=turn.xyz;return v*c+cross(a,v)*s+a*dot(a,v)*(1.-c);}
 void main(){normal=spun(n/size);colour=tint.rgb;glow=tint.a;gl_Position=project(place.xyz+spun(p*size)*place.w);}`,`
 uniform vec3 key;uniform int tone;in vec3 normal,colour;in float glow;out vec4 frag;
 void main(){
  vec3 N=normalize(normal),L=normalize(key),H=normalize(L+vec3(0,0,1));
  float lit=max(0.,dot(N,L));
  vec3 c=colour*mix(.46+.18*N.y+.62*lit,1.,glow)+.30*pow(max(0.,dot(N,H)),30.)*(1.-glow);
  if(tone==1)c*=vec3(1.05,.93,.80);
  if(tone==2)c=vec3(dot(c,vec3(.3,.59,.11)));
  frag=vec4(c,1.);
 }`);
 const scenery=Kit.program(Kit.projection()+`
 uniform int kind;uniform vec2 centre,half_;uniform float goo;out vec3 world;out vec2 q;
 void main(){
  q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  if(kind==0){world=vec3(centre*.55+q*half_*1.4,0.);gl_Position=vec4(q,.99995,1.);return;}
  if(kind==1)world=vec3(centre.x+q.x*half_.x*1.7,centre.y+q.y*half_.y*1.6,-.45);
  else world=vec3(centre.x+q.x*half_.x*(kind==2?2.:1.2),goo+(q.y*.5-.5)*24.+.5,kind==2?-1.5:.95);
  gl_Position=project(world);
 }`,Kit.projection()+`
 uniform int kind,tone;uniform float goo,time,height,best;uniform vec2 centre;in vec3 world;in vec2 q;out vec4 frag;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float puff(vec2 p){
  float a=0.;vec2 cell=floor(p/vec2(4.6,3.4));
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 c=cell+vec2(i,j);float r=hash(c);if(r<.42)continue;
   vec2 o=(c+vec2(.3+.4*hash(c+7.),.3+.4*hash(c+3.)))*vec2(4.6,3.4)+vec2(sin(time*.12+r*20.)*.35,0.),d=p-o;float s=.55+.5*r;
   float k=min(min(length(d/vec2(1.,.8)),length((d-vec2(.62,-.10)*s)/vec2(.8,.6))),length((d+vec2(.66,.12)*s)/vec2(.8,.55)));
   a=max(a,smoothstep(.62*s,.50*s,k)*step(-.34*s,d.y));
  }
  return a;
 }
 void main(){
  if(kind==0){
   vec2 p=world.xy;float night=smoothstep(90.,125.,height)*(1.-smoothstep(225.,245.,height))+smoothstep(320.,345.,height);
   vec2 c=floor(p*2.6),f=fract(p*2.6)-.5-.6*(vec2(hash(c),hash(c+9.))-.5);
   float star=step(.80,hash(c+31.))*smoothstep(.10,.02,length(f))*(.55+.45*sin(time*2.+hash(c)*40.));
   float cloud=puff(p)*(1.-night)*.62;
   frag=vec4(1.,1.,1.,max(cloud,star*night));if(frag.a<.01)discard;return;
  }
  if(kind==1){
   // Two padded posts, a notch every ten metres and the height to beat.
   float x=abs(world.x),e=fwidth(world.x),post=smoothstep(2.40-e,2.40+e,x)*(1.-smoothstep(2.86-e,2.86+e,x));
   float stripe=smoothstep(.46,.5,abs(fract((world.y+world.x*sign(world.x)*.7)*.55)-.5)*2.);
   vec3 col=mix(vec3(.97,.96,.93),vec3(.96,.33,.14),stripe)*(.80+.20*sin((x-2.40)/.46*3.14));
   float ten=smoothstep(.07,.05,abs(fract(world.y/10.+.5)-.5)*10.);col=mix(col,vec3(.13),ten);
   float line=0.;
   if(best>3.)line=smoothstep(.045,.03,abs(world.y-best))*step(.45,fract(world.x*1.8-time*.35))*step(x,2.40);
   frag=vec4(mix(col,vec3(.12,.62,.34),line),max(post,line));if(frag.a<.01)discard;
  }else{
   bool back=kind==2;float s=back?1.3:0.;
   float top=goo+.16*sin(world.x*1.9+time*1.7+s)+.09*sin(world.x*4.3-time*2.3+s*2.)+(back?.45:-.05),d=top-world.y,e=fwidth(world.y)*1.2;
   if(d<-e)discard;
   vec3 a=back?vec3(.40,.62,.08):vec3(.60,.86,.12),b=back?vec3(.22,.42,.07):vec3(.24,.55,.10);
   vec3 col=mix(a,b,smoothstep(0.,3.6,d))+.35*smoothstep(.13,.05,abs(d-.12))*(back?.3:1.);
   vec2 g=vec2(world.x*1.3+sin(world.y*2.)*.1,world.y-time*.55),c=floor(g);vec2 f=fract(g)-.5-.45*(vec2(hash(c),hash(c+4.))-.5);
   float r=.10+.12*hash(c+8.);col+=.16*step(.55,hash(c+2.))*(smoothstep(r,r-.03,length(f))-.7*smoothstep(r-.04,r-.07,length(f)))*smoothstep(.3,.8,d);
   frag=vec4(col,smoothstep(-e,e,d)*(back?1.:.94));
  }
  if(tone==1)frag.rgb*=vec3(1.05,.93,.80);
  if(tone==2)frag.rgb=vec3(dot(frag.rgb,vec3(.3,.59,.11)));
 }`);
 const nothing=gl.createVertexArray(),vao=gl.createVertexArray(),mesh=gl.createBuffer(),store=gl.createBuffer(),LIMIT=420,FIELD=15,data=new Float32Array(LIMIT*FIELD);
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(solid),gl.STATIC_DRAW);
 for(const i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)}
 gl.bindBuffer(gl.ARRAY_BUFFER,store);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 for(const i of [2,3,4,5]){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1)}
 gl.bindVertexArray(null);
 let batch={};
 // Queue one object: shape, position, size, colour, turn, glow and stretch.
 const put=(name,x,y,z,size,tint,{axis=[0,0,1],a=0,glow=0,stretch=[1,1,1]}={})=>(batch[name]??=[]).push([x,y,z,size,...axis,a,...tint,glow,...stretch]);
 const COLOURS={still:[.96,.33,.14],slide:[.24,.45,.95],drop:[.97,.72,.10],star:[1,.77,.12],burr:[.17,.17,.20],pad:[.96,.38,.62],good:[.12,.72,.40],white:[1,1,1]};
 function gather(){
  batch={};const t=w.time,low=camY-9,high=camY+10,dark=!!ZONES[zone].dark;
  for(const h of w.hooks){
   if(h.y<low||h.y>high||h.gone)continue;
   const x=Fling.hookX(h,t),aimed=plan?.caught===h,used=h===w.hook,left=h.kind==='drop'&&h.used?1-h.used/h.left:1,j=left<1?(1-left)*.045*Math.sin(since*75):0;
   put('ring',x+j,h.y,0,(aimed?.25+.02*Math.sin(since*12):.22)*(used?.95:1),aimed?COLOURS.good:left<.5&&Math.sin(since*30)>0?[1,.25,.1]:COLOURS[h.kind],{axis:[0,1,0],a:used?.5:.35*Math.sin(since*1.3+h.phase),glow:aimed?.35:0});
   put('ball',x+j,h.y+.29,0,.075,[.25,.25,.25]);
   if(h.kind==='slide')put('box',h.x,h.y+.31,-.06,1,[.30,.31,.33],{stretch:[h.far+.12,.022,.022]});
  }
  for(const s of w.stars)if(!s.got&&s.y>low&&s.y<high)put('star',s.x,s.y+.05*Math.sin(since*3+s.phase),0,.17,COLOURS.star,{axis:[0,1,0],a:since*2.6+s.phase,glow:.25});
  for(const b of w.burrs)if(b.y>low&&b.y<high)put('burr',Fling.burrX(b,t),b.y,0,.37,dark?[.86,.16,.30]:COLOURS.burr,{axis:vec.unit([.3,1,.6]),a:since*1.8+b.phase});
  for(const p of w.pads)if(p.y>low&&p.y<high){const k=Math.max(0,1-(since-(p.hit??-9))*4);put('box',p.side*(2.36-.16*k),p.y,0,1,COLOURS.pad,{stretch:[.10+.10*k,p.size,.26],glow:.15+.5*k})}
  if(plan)plan.dots.forEach(([x,y],i)=>{if(i)put('ball',x,y,.1,.062*(1-.6*i/plan.dots.length),plan.caught?COLOURS.good:[.96,.33,.14],{glow:.8})});
  for(const b of bits)put(b.shape,...b.x,b.size*Math.min(1,b.life*4),b.tint,{axis:b.axis,a:b.a,glow:b.glow,stretch:b.stretch});
 }
 const between=(a,b)=>a+(b-a)*Math.random();
 function burst(n,x,y,o={}){
  const speed=o.speed||3;
  for(let i=0;i<n;i++){const a=between(0,T),v=between(.3,1)*speed;bits.push({shape:o.shape||'ball',x:[x+between(-.1,.1),y+between(-.1,.1),between(-.1,.3)],v:[Math.cos(a)*v+(o.vx||0),Math.sin(a)*v+(o.vy||0),between(-1,1.4)],fall:o.fall??9,axis:vec.unit([between(-1,1),between(-1,1),between(-1,1)]),a:between(0,6),w:between(-9,9),size:between(...(o.size||[.03,.08])),tint:Array.isArray(o.tint[0])?o.tint[i%o.tint.length]:o.tint,glow:o.glow??.3,stretch:o.stretch||[1,1,1],life:between(.4,1)*(o.life||.9)})}
  if(bits.length>150)bits=bits.slice(-150);
 }
 const scene={
  halfWidth:9,air:true,mood:null,g:[0,-1,0],grip:{},
  head(look){
   // Upside down with the rest of him, but always glancing at the viewer.
   const f=puppet.fly,lean=spinTo.about([0,0,1],f.angle*.96);
   return spinTo.times(lean,spinTo.times(spinTo.about([0,1,0],clamp(f.turn*.5+look.y*.4,-.6,.6)),spinTo.about([1,0,0],clamp(look.x*.3-.05,-.35,.35))));
  },
  frame(cam){
   yaw=pitch=0;
   const z=Math.min(cam.w*2*BODY_VIEW.distance/5.95,cam.h*2*BODY_VIEW.distance/9.2)*zoom,j=shake*shake*.16;
   view={k:z/BODY_VIEW.distance/2,w:cam.w,h:cam.h};
   const dx=w.x+j*Math.sin(since*91),dy=w.y-camY+j*Math.cos(since*83);
   Object.assign(cam,{centre:CHEST,framing:1,shift:0,z,lens:[dx*z/BODY_VIEW.distance/cam.w,dy*z/BODY_VIEW.distance/cam.h]});
  },
  solid(cam){
   gather();
   const set=s=>{gl.useProgram(s.p);gl.uniform3f(s.at('origin'),w.x,w.y,0);gl.uniform2f(s.at('frame'),cam.z/cam.w,cam.z/cam.h);gl.uniform2fv(s.at('lens'),cam.lens);gl.uniform1i(s.at('tone'),lighting)};
   set(props);gl.uniform3fv(props.at('key'),lights[lighting].key);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,store);
   let at=0;const calls=[];
   for(const [name,list] of Object.entries(batch)){const n=Math.min(list.length,LIMIT-at);for(let i=0;i<n;i++)data.set(list[i],(at+i)*FIELD);calls.push([name,at,n]);at+=n}
   gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,at*FIELD);
   for(const [name,from,n] of calls){
    [[2,4,0],[3,4,16],[4,4,32],[5,3,48]].forEach(([i,size,o])=>gl.vertexAttribPointer(i,size,gl.FLOAT,false,FIELD*4,from*FIELD*4+o));
    gl.drawArraysInstanced(gl.TRIANGLES,...SHAPES[name],n);
   }
   gl.bindVertexArray(nothing);set(scenery);
   gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.uniform2f(scenery.at('centre'),0,camY);gl.uniform2f(scenery.at('half_'),cam.w/2/view.k,cam.h/2/view.k);
   gl.uniform1f(scenery.at('goo'),w.goo);gl.uniform1f(scenery.at('time'),since%600);gl.uniform1f(scenery.at('height'),camY);gl.uniform1f(scenery.at('best'),best);
   for(const kind of [2,1,0,3]){gl.uniform1i(scenery.at('kind'),kind);if(kind===0)gl.depthMask(false);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.depthMask(true)}
   gl.disable(gl.BLEND);gl.bindVertexArray(null);
  }
 };

 // --- Play ------------------------------------------------------------------
 const metres=()=>Math.max(0,Math.floor(w.top));
 function feel(name,seconds){mood=name;moodFor=seconds}
 function ease(to,seconds){if(!reduced.matches){slow=to;slowFor=seconds}}
 function begin(){
  w=Fling.create();phase='ready';passed=false;grab=null;power=0;plan=null;bits=[];slow=1;slowFor=0;shake=0;camY=1.2;zoom=1;ending=0;mood=null;clock=0;
  puppet.held.clear();puppet.fly={angle:0,turn:0,centre:CHEST};puppet.reach={L:1,R:1};home();
  for(let i=0;i<40;i++){limbs(1/60);puppet.g=scene.g;puppet.step(1/60)}
  card.hidden=true;hud.classList.add('on');setZone(0,false);status();
  say('Pull him down, then let go','tip');
 }
 function home(){for(const q of Object.values(P)){q.x=q.home.slice();q.was=q.home.slice()}}
 function setZone(n,tell=true){
  zone=n;const z=ZONES[n];sky.style.backgroundColor=z.sky;document.body.dataset.sky=z.dark?'dark':'light';
  if(tell&&z.name){say(z.name,'top');SOUND.skip(3)}
 }
 function status(){
  const now=metres()+'|'+w.charge+'|'+w.state+'|'+w.spared+'|'+best;
  if(now===shown)return;shown=now;
  $('#metres').textContent=metres();
  $('#fuel').style.setProperty('--fuel',(w.state==='rocket'?1:w.charge/Fling.FULL)*100+'%');
  $('#fuel').classList.toggle('full',w.state==='rocket');
  $('#spare').classList.toggle('used',w.spared);
 }
 function finish(){
  phase='over';ending=since+.35;$('#pop').textContent='';
  const top=metres(),record=top>best;
  if(record){best=top;try{localStorage.setItem(KEY,JSON.stringify({best}))}catch{/* Play on without a record. */}SOUND.best()}
  $('#cardPhoto').hidden=true;$('#cardTitle').textContent=record?'New best!':top>150?'Out of this world':top>60?'What a flight':top>20?'Gooed':'Straight in the goo';
  $('#cardScore').hidden=false;$('#cardScore').textContent=top+' m';
  $('#cardText').textContent=record?'Tap anywhere to go again.':'Your best is '+best+' m. Tap anywhere to go again.';
  $('#wallShare').hidden=false;$('#wallShare').textContent='Share';$('#wallStart').textContent='Again';card.hidden=false;hud.classList.remove('on');
 }
 const EVENTS={
  launch(e){SOUND.launch(e.power);buzz(12);puppet.jolt([-w.vx*.55,-w.vy*.55,0]);shotAt=since;feel(e.power>.6?'giggle':'held',.6);burst(5,w.x,w.y-.4,{tint:[1,1,1],speed:1.6,fall:1,size:[.03,.07],life:.5});if(phase==='ready'){phase='run';$('#pop').className='arcade'}},
  catch(e){
   SOUND.catch();buzz(18);puppet.jolt([-w.vx*.3,-w.vy*.3,0]);const x=Fling.hookX(e.at,w.time);burst(6,x,e.at.y,{tint:COLOURS[e.at.kind],speed:2.4,size:[.02,.05],life:.5});
   const words=[];
   if(e.missed)words.push(e.missed>2?'Huge skip!':e.missed>1?'Double skip!':'Skip!');
   if(e.flips)words.push(e.flips>1?e.flips+' flips!':'Flip!');
   if(e.near&&w.moving&&w.top>6){words.unshift('Phew!');ease(.35,.35)}
   if(words.length){say(words.slice(0,2).join(' '),e.missed?'top':'good');SOUND.skip(Math.min(3,words.length+e.missed));feel('giggle',.7)}else feel('calm',.3);
  },
  star(e){SOUND.star(w.charge);burst(5,e.at.x,e.at.y,{shape:'star',tint:COLOURS.star,speed:2.2,size:[.03,.06],life:.5,fall:3})},
  bump(){SOUND.bump();puppet.jolt([-w.vx,0,0]);shake=Math.max(shake,.25)},
  boing(e){SOUND.boing();buzz(25);e.pad.hit=since;puppet.jolt([-w.vx,-w.vy*.5,0]);say('Boing!','good');feel('whoa',.5)},
  hurt(){SOUND.hurt();buzz([40,30,40]);shake=.8;ease(.3,.22);feel('ouch',1);puppet.jolt([-w.vx,-w.vy,0]);burst(14,w.x,w.y,{shape:'star',tint:[[1,.77,.12],[1,1,1]],speed:4,size:[.04,.08]})},
  snap(e){SOUND.snap();feel('whoa',.8);burst(12,e.at.x,e.at.y,{shape:'box',tint:COLOURS.drop,speed:2.5,size:[.02,.06]})},
  spit(){SOUND.spit();buzz([30,30,80]);shake=.7;ease(.4,.25);say('One free bounce!','top');feel('over',.9);puppet.jolt([0,-w.vy*.7,0]);burst(34,w.x,w.goo,{tint:[[.60,.86,.12],[.40,.68,.10]],speed:4.5,vy:4,size:[.05,.14],life:1.3})},
  rocket(){SOUND.rocket();buzz([20,20,20,20,120]);shake=.6;say('Rocket pants!','top');feel('giggle',1.4)},
  burnout(){feel('whoa',.7)},
  dead(){SOUND.dead();buzz([80,50,160]);shake=.6;ease(.4,.3);feel('over',3);ending=.85;grab=null;burst(44,w.x,w.goo+.1,{tint:[[.60,.86,.12],[.40,.68,.10]],speed:4.5,vy:3.5,size:[.05,.15],life:1.3})}
 };
 function play(dt){
  w.pull=grab&&w.state==='hang'&&Fling.strength(grab.pull)>.05?grab.pull:null;
  w.aim=grab?grab.x:null;
  const n=Math.max(1,Math.round(dt*120));
  for(let i=0;i<n;i++)Fling.step(w,dt/n);
  for(const e of w.events.splice(0))EVENTS[e.type]?.(e);
  if(w.state==='dead')plan=null;
  else plan=w.pull&&Fling.strength(w.pull)>=.16?Fling.preview(w,w.pull,w.top<25?1.7:Math.max(.75,1.7-w.top*.004)):null;
  const s=w.pull?Fling.strength(w.pull):0;
  if(Math.floor(s*9)>Math.floor(power*9))SOUND.tug(s);
  power=s;
  const top=w.top;
  if(phase==='run'){
   const z=ZONES.findLastIndex(o=>top>=o.at);if(z>zone)setZone(z);
   if(!passed&&best>9&&top>best){passed=true;SOUND.best();say('New best!','top');burst(30,w.x,w.y+1,{shape:'star',tint:[COLOURS.star,COLOURS.good,COLOURS.still],speed:5,size:[.05,.1],life:1.4})}
   if(w.state!=='dead'&&w.y-w.goo<2.6&&(clock-=dt)<0){SOUND.alarm();clock=.24}
   if(ending>0&&(ending-=dt)<=0)finish();
  }
  if(w.state==='rocket'&&(trail+=dt)>.016){trail=0;for(const k of ['footL','footR']){const q=P[k].x;burst(2,w.x+q[0],w.y+q[1]-CHEST[1],{tint:[[1,.77,.12],[.96,.33,.14],[1,1,.8]],speed:1,vy:-5,fall:-1,size:[.06,.14],glow:.9,life:.5})}}
  else if(w.state==='fly'&&w.vy>8&&(trail+=dt)>.05){trail=0;burst(1,w.x+between(-.7,.7),w.y-1,{shape:'box',tint:[1,1,1],speed:.1,fall:0,size:[.9,1],stretch:[.008,.24,.008],life:.35,glow:1});const b=bits[bits.length-1];b.axis=[0,0,1];b.a=-Math.atan2(w.vx,w.vy);b.w=0}
  status();
 }
 // Hands reach for the hook. Both when he is being pulled back.
 function limbs(dt){
  const f=puppet.fly;f.angle=w.angle;
  f.turn+=(clamp(w.vx*.07,-.65,.65)*(w.state==='hang'?.4:1)-f.turn)*(1-Math.exp(-dt*7));
  const hands={L:null,R:null};
  if(w.hook){
   const x=Fling.hookX(w.hook,w.time)-w.x,y=w.hook.y-w.y+CHEST[1],s=(w.vx||x)>0?'L':'R';
   if(!w.hook.hand)w.hook.hand=s;
   hands[w.hook.hand]=[x,y-.10,.05];
   if(w.pull||phase==='ready')for(const [q,o] of [['L',.09],['R',-.09]])hands[q]=[x+o,y-.10,.05];
  }else if(w.state==='rocket')for(const [q,o] of [['L',.22],['R',-.22]])hands[q]=[o-Math.sin(w.angle),CHEST[1]+1.35,.05];
  for(const q of ['L','R']){
   const at=hands[q],id='hand'+q;scene.grip[q]=!!at&&w.state!=='rocket';
   if(at){puppet.held.set(id,{point:P[id],goal:at,pinned:true});puppet.reach[q]=clamp(vec.gap(at,P['shoulder'+q].x)/ARM,1,4.2)}
   else{puppet.held.delete(id);puppet.reach[q]+=(1-puppet.reach[q])*(1-Math.exp(-dt*11))}
  }
  // What he feels: gravity, the pull of the hook and the wind.
  const hang=w.state==='hang',k=w.state==='dead'?.4:1;
  scene.g=[clamp((hang?-w.ax*.5:0)/9.8-w.vx*.11,-2.4,2.4),clamp((hang?-15-w.ay*.25:w.state==='rocket'?-20:0)/9.8-w.vy*.11,-2.4,2.4)*k,0];
  if(moodFor>0)moodFor-=dt;else mood=null;
  const close=w.y-w.goo<2.8&&w.moving;
  scene.mood=mood||(w.state==='dead'?'over':power>.65?'over':power>.05?'held':w.state==='fly'&&w.vy<-4||close?'whoa':w.state==='hang'?'calm':'giggle');
 }
 function marks(){
  const y=view.h/2-(best-camY)*view.k,on=best>3&&phase!=='over'&&y>50&&y<view.h-20;
  tag.classList.toggle('on',on);
  if(on){tag.textContent='Best '+best+' m';tag.style.transform=`translateY(${y.toFixed(1)}px)`}
 }
 const pullFrom=e=>{
  const p=Fling.clip([(e.clientX-grab.from[0])/view.k*1.15,(e.clientY-grab.from[1])/view.k*-1.15]);
  grab.pull=p;grab.x=(e.clientX-canvas.getBoundingClientRect().left-canvas.clientWidth/2)/view.k;
 };
 return {
  inner:figure,puppet,
  get awake(){return !document.hidden&&(phase==='run'||!reduced.matches||!!grab)},
  get state(){return {phase,w,best,zone,plan,bits:bits.length}},
  step(ms){
   const real=Math.min(ms,60)/1000;
   if(slowFor>0&&(slowFor-=real)<=0)slow=1;
   const dt=real*slow;since+=dt;
   play(dt);limbs(dt);figure.step(dt*1000);
   shake=reduced.matches?0:Math.max(0,shake-real*2.4);
   const ahead=w.state==='dead'?1.5:w.pull?1.9:1.7+clamp(w.vy*.07,-.9,.9);
   camY+=(Math.max(w.y+ahead,w.goo+1.6)-camY)*(1-Math.exp(-real*(w.state==='rocket'?9:5.5)));
   zoom+=((w.state==='rocket'?.86:w.pull?1+.05*power:1-clamp(Math.abs(w.vy)-6,0,10)*.008)-zoom)*(1-Math.exp(-real*5));
   for(const b of bits){b.life-=dt;b.v[1]-=b.fall*dt;b.x=vec.add(b.x,b.v,dt);b.a+=b.w*dt}
   bits=bits.filter(b=>b.life>0);
  },
  paint(size){figure.paint(size);if(!size)marks()},
  grab(e){
   Kit.sound.wake();
   if(phase==='over'){if(since>ending)begin();return true}
   if(!grab&&w.state!=='dead'){grab={id:e.pointerId,from:[e.clientX,e.clientY],pull:[0,0],x:0};pullFrom(e);if(!frame)run()}
   return true;
  },
  drag(e){if(grab?.id!==e.pointerId)return false;pullFrom(e);if(!frame)run();return true},
  drop(e){
   if(grab?.id!==e.pointerId)return false;
   if(e.type==='pointerup'){pullFrom(e);if(w.state==='hang')Fling.launch(w,grab.pull)}
   grab=null;if(!frame)run();
   return true;
  },
  enter(){
   puppet.fly={angle:0,turn:0,centre:CHEST};puppet.brace=false;figure.scene=scene;figure.enter();Kit.sound.button();
   $('#wallStart').onclick=()=>{Kit.sound.wake();begin();canvas.focus({preventScroll:true})};
   $('#wallShare').onclick=()=>Kit.share($('#wallShare'),'I flung him '+metres()+' m up. Can you go higher?','#fling');
   $('#pop').className='arcade';begin();
  },
  leave(){
   puppet.fly=null;puppet.reach={L:1,R:1};puppet.held.clear();figure.scene=null;grab=null;bits=[];card.hidden=true;$('#pop').className='arcade';
   // Put him back on his feet for the other tabs.
   home();
   for(const f of puppet.feet){f.planted=true;f.step=null;f.flat=1}
   puppet.support=1;puppet.stand=[0,0];puppet.shock=0;
   hud.classList.remove('on');tag.classList.remove('on');delete document.body.dataset.sky;Kit.sound.rest();figure.leave();
  },
  tilt(){}
 };
}
if(typeof module!=='undefined')module.exports=Fling;
