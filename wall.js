'use strict';

// Hole in the wall. Walls slide towards the lanky figure with a pose cut out of
// each one. Drag his limbs into shape before it arrives. Every hole comes from
// running the same puppet, so he can always reach it.

// --- Rules -----------------------------------------------------------------
// No drawing in here, so tools/check_wall.cjs can play the game on its own.
// +x is the right of the screen. Goals name the point to pull and where to.
const POSES=[
 {name:'Taxi!',tier:0,goals:{handL:[.44,3.02]}},
 {name:'Hello there',tier:0,goals:{handL:[.86,2.72]}},
 {name:'Scarecrow',tier:0,goals:{handL:[1.08,2.24],handR:[-1.08,2.24]}},
 {name:'Goal!',tier:0,goals:{handL:[.62,2.96],handR:[-.62,2.96]}},
 {name:'Signpost',tier:0,goals:{handL:[1.08,2.42],handR:[-.98,1.72]}},
 {name:'Aeroplane',tier:1,goals:{handL:[1.02,2.70],handR:[-1.05,1.78],crown:[-.34,2.76]}},
 {name:'Disco',tier:1,goals:{handL:[.80,2.98],handR:[-.86,1.56],hips:[-.18,1.68]}},
 {name:'Star jump',tier:1,goals:{handL:[.78,2.84],handR:[-.78,2.84],footL:[.72,.14],footR:[-.72,.14]}},
 {name:'What’s that?',tier:1,goals:{crown:[.62,2.62],handL:[1.12,1.92]}},
 {name:'Flamingo',tier:1,goals:{footL:[.62,.92],handR:[-1.02,2.42]}},
 {name:'Big step',tier:1,goals:{footR:[-.92,.42],handL:[.92,2.66]}},
 {name:'Teapot',tier:1,goals:{handL:[.92,2.62],handR:[-.36,1.62]}},
 {name:'High kick',tier:2,goals:{footL:[1.08,1.36],crown:[-.40,2.72],handR:[-1.12,1.92]}},
 {name:'Sumo',tier:2,goals:{hips:[0,1.16],handL:[.92,1.98],handR:[-.92,1.98]}},
 {name:'Surfer',tier:2,goals:{hips:[.10,1.32],footL:[.72,.10],footR:[-.62,.10],handL:[1.02,2.12],handR:[-.92,1.52]}},
 {name:'Wind tunnel',tier:2,goals:{crown:[.72,2.48],handL:[1.16,2.60],handR:[-.62,1.66],footR:[-.78,.46]}},
 {name:'Ballet',tier:2,goals:{footR:[-1.02,.96],handL:[.40,3.02],handR:[-.92,2.62]}},
 {name:'Sneaky',tier:2,goals:{hips:[-.32,1.40],crown:[.22,2.42],handL:[1.02,1.92],handR:[.42,1.32]}},
 {name:'Starfish',tier:2,goals:{hips:[0,1.42],footL:[.92,.12],footR:[-.92,.12],handL:[1.06,2.22],handR:[-1.06,2.22]}}
];
const Wall=(()=>{
 const other=k=>k.endsWith('L')?k.slice(0,-1)+'R':k.endsWith('R')?k.slice(0,-1)+'L':k;
 // The figure seen from the front, as rounded bars: ends, radius, region.
 const BARS=[['shoulderL','shoulderR',.10,'crown'],['neck','mid',.15,'crown'],['mid','hips',.15,'hips'],['neck','head',.08,'crown'],['head','crown',.155,'crown'],
  ...['L','R'].flatMap(s=>[['shoulder'+s,'hip'+s,.09,'hips'],['shoulder'+s,'elbow'+s,.075,'hand'+s],['elbow'+s,'hand'+s,.068,'hand'+s],['hand'+s,'tip'+s,.075,'hand'+s],
   ['hip'+s,'knee'+s,.10,'foot'+s],['knee'+s,'foot'+s,.078,'foot'+s],['foot'+s,'knee'+s,.088,'foot'+s]])];
 const REGIONS=['handL','handR','crown','footL','footR','hips'];
 function bars(P){
  return BARS.map(([a,b,r,region])=>{
   const u=P[a].x,v=P[b].x;
   let x0=u[0],y0=u[1],x1=v[0],y1=v[1];
   if(b==='crown'){x1=(x0+x1)/2;y1=(y0+y1)/2}
   // Shoes stick out past the ankle.
   if(a.startsWith('foot')){const l=Math.hypot(x1-x0,y1-y0)||1;x1=x0-(x1-x0)/l*.07;y1=Math.max(.07,y0-(y1-y0)/l*.07)}
   return {x0,y0,x1,y1,r,region};
  });
 }
 function outside(x,y,hole){
  let best=9;
  for(const h of hole){
   const dx=h.x1-h.x0,dy=h.y1-h.y0,k=clamp(((x-h.x0)*dx+(y-h.y0)*dy)/(dx*dx+dy*dy||1),0,1);
   best=Math.min(best,Math.hypot(x-h.x0-dx*k,y-h.y0-dy*k)-h.r);
  }
  return best;
 }
 // How far each part of him pokes past the hole, in metres. Negative fits.
 // Hands, feet and head must also be near their own place, or hanging arms
 // could hide behind the legs.
 function fit(P,hole,margin,target){
  const over=Object.fromEntries(REGIONS.map(k=>[k,-9]));
  for(const b of bars(P))for(const k of [0,.5,1]){
   const d=outside(b.x0+(b.x1-b.x0)*k,b.y0+(b.y1-b.y0)*k,hole)+b.r*.6-margin;
   over[b.region]=Math.max(over[b.region],d);
  }
  const away=REGIONS.filter(k=>Math.hypot(P[k].x[0]-target[k][0],P[k].x[1]-target[k][1])>margin+.12);
  return {over,away,worst:Math.max(...Object.values(over)),missed:REGIONS.filter(k=>over[k]>0||away.includes(k))};
 }
 function accuracy(P,target){
  const keys=['handL','handR','crown','footL','footR'];
  const miss=keys.reduce((s,k)=>s+Math.max(0,Math.hypot(P[k].x[0]-target[k][0],P[k].x[1]-target[k][1])-.05),0)/keys.length;
  return clamp(1-miss/.16,0,1);
 }
 // Let the puppet settle into a pose and trace round it.
 function solve(names,rest,goals){
  const S=createPuppet(names,rest);S.brace=true;S.walls.x=1.7;S.walls.top=3.6;
  for(const [k,[x,y]] of Object.entries(goals))S.held.set(k,{point:S.points[k],goal:[x,y,S.points[k].home[2]]});
  for(let i=0;i<150;i++)S.step(1/60);
  const hole=bars(S.points),{footL,footR,hips}=S.points,middle=(footL.x[0]+footR.x[0])/2;
  // No splinter of wall between feet that stand close together.
  if(Math.abs(footL.x[0]-footR.x[0])<.75&&footL.x[1]+footR.x[1]<.3)hole.push({x0:hips.x[0],y0:hips.x[1],x1:middle,y1:.05,r:.10});
  return {hole,target:Object.fromEntries(Object.entries(S.points).map(([k,q])=>[k,q.x.slice()]))};
 }
 function pick(n,last=[],random=Math.random){
  const low=n<2?0:n<9?0:1,high=n<3?0:n<7?1:2;
  const choices=POSES.filter(p=>p.tier>=low&&p.tier<=high&&!last.includes(p.name)&&(n||p.name==='Scarecrow'));
  // Lean towards the hardest poses allowed.
  const bag=choices.flatMap(p=>p.tier===high?[p,p]:[p]),pose=bag[Math.floor(random()*bag.length)];
  const flip=random()<.5,goals={};
  for(const [k,[x,y]] of Object.entries(pose.goals)){
   const wobble=n?.05:0,dx=(random()*2-1)*wobble,dy=y<.2?0:(random()*2-1)*wobble;
   goals[flip?other(k):k]=[(flip?-1:1)*(x+dx),y+dy];
  }
  return {name:pose.name,tier:pose.tier,goals};
 }
 // Later walls are quicker, tighter and stop showing the outline.
 const level=(n,moves)=>({
  time:Math.max(1.7,5.8*.93**n)+moves*Math.max(.75,1.35*.97**n),
  margin:Math.max(.085,.15-.006*n),
  ghost:clamp(1-(n-3)/6,0,1)
 });
 const points=(acc,streak,left)=>Math.round((50+100*acc+50*left)/5)*5*Math.min(5,1+Math.floor(streak/3));
 return {POSES,REGIONS,bars,fit,accuracy,solve,pick,level,points,PERFECT:.8};
})();

// --- The game ----------------------------------------------------------------
function createWallGame(figure){
 const {puppet}=figure,P=puppet.points,MAX=20,START=-6.2,KEY='face-wall';
 const card=$('#wallCard'),hud=$('#hud'),pop=$('#pop'),rings=Object.fromEntries(Wall.REGIONS.map(k=>[k,$('#rings [data-part='+k+']')]));
 const THEMES=[[[.96,.33,.14],[1,.45,.25]],[[.10,.58,.54],[.16,.68,.62]],[[.95,.70,.08],[1,.79,.25]],[[.90,.36,.55],[.97,.49,.66]],[[.24,.42,.92],[.36,.54,1]],[[.36,.60,.24],[.46,.71,.33]]];
 let phase='menu',wall=null,made=0,score=0,lives=3,streak=0,recent=[],slow=1,slowFor=0,wait=0,shake=0,since=0,passed=0,snapAt=0,photo=null,ticked=0;
 let saved={best:0,sound:true};
 try{const s=JSON.parse(localStorage.getItem(KEY));if(Number.isFinite(s?.best)&&s.best>=0)saved.best=s.best;if(s?.sound===false)saved.sound=false}catch{/* Private browsing or a damaged entry. */}
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{/* Play on without a record. */}};

 // --- Sound -------------------------------------------------------------
 let audio=null;
 function wakeSound(){
  if(!saved.sound)return;
  try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume?.()}catch{audio=null}
 }
 function note(from,to,length,{type='triangle',gain=.12,delay=0}={}){
  if(!audio||!saved.sound)return;
  const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();
  o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length);
  g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0008,t+length);
  o.connect(g).connect(audio.destination);o.start(t);o.stop(t+length+.02);
 }
 function hiss(length,from,to,gain){
  if(!audio||!saved.sound)return;
  const n=Math.floor(audio.sampleRate*length),b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
  const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime;
  s.buffer=b;f.type='lowpass';f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+length);g.gain.value=gain;
  s.connect(f).connect(g).connect(audio.destination);s.start();
 }
 const SOUND={
  pass:()=>{hiss(.35,1800,300,.16);note(523,523,.16);note(784,784,.24,{delay:.09})},
  perfect:()=>{hiss(.35,1800,300,.16);[523,659,784,1047].forEach((f,i)=>note(f,f,.26,{delay:i*.075}))},
  crash:()=>{hiss(.7,2600,90,.5);note(170,42,.45,{type:'square',gain:.16});note(660,150,.55,{type:'sine',gain:.10,delay:.12})},
  life:()=>[659,880,1319].forEach((f,i)=>note(f,f,.2,{type:'sine',delay:.3+i*.09})),
  click:()=>note(760,980,.05,{gain:.06}),
  tick:()=>note(1250,1200,.04,{type:'square',gain:.025}),
  over:()=>[440,370,311,220].forEach((f,i)=>note(f,f*.97,.3,{delay:i*.17}))
 };
 const buzz=pattern=>{try{navigator.vibrate?.(pattern)}catch{/* Not on this device. */}};
 function soundButton(){$('#wallSound').setAttribute('aria-pressed',saved.sound)}

 // --- Drawing -------------------------------------------------------------
 const make=(vertex,fragment)=>{
  const p=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(kind);gl.shaderSource(s,'#version 300 es\nprecision highp float;precision highp int;\n'+src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const at={};return {p,at:n=>at[n]??=gl.getUniformLocation(p,n)};
 };
 const V=BODY_VIEW,num=x=>x.toFixed(6);
 const PROJECT=`uniform vec3 origin;uniform vec2 frame;
 const float DIST=${num(V.distance)},A=${num((V.far+V.near)/(V.far-V.near))},B=${num(2*V.far*V.near/(V.far-V.near))};
 vec4 project(vec3 w){vec3 v=w-origin;float d=DIST-v.z;return vec4(v.xy*frame,A*d-B,d);}`;
 // One quad, used as the wall (0), its shadow on the floor (1), the track (2)
 // and the outline that hangs where he stands (3).
 const board=make(PROJECT+`
 uniform int kind;uniform float at;out vec3 world;
 void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
  if(kind==0||kind==3)world=vec3(mix(-1.62,1.62,q.x),mix(0.,3.75,q.y),kind==3?0.:at+.12);
  else if(kind==1)world=vec3(mix(-1.8,1.8,q.x),.002,mix(at-1.1,at+1.1,q.y));
  else world=vec3(mix(-1.75,1.75,q.x),.001,mix(-7.,4.6,q.y));
  gl_Position=project(world);
 }`,PROJECT+`
 uniform int kind,theme,tone;uniform float at,margin,broken,ghost,fade,time,good;
 uniform vec4 hole[${MAX}],me[${MAX}];uniform float holeR[${MAX}],meR[${MAX}];
 uniform vec3 paintA,paintB,key;
 in vec3 world;out vec4 frag;
 float bar(vec2 p,vec4 s,float r){vec2 d=s.zw-s.xy;return length(p-s.xy-d*clamp(dot(p-s.xy,d)/max(dot(d,d),1e-6),0.,1.))-r;}
 float him(vec2 p,float grow){float d=9.;for(int i=0;i<${MAX};i++)d=min(d,bar(p,me[i],meR[i]+grow));return d;}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float jag(vec2 p){p*=11.;vec2 i=floor(p),f=fract(p);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y)-.5;}
 // Negative inside the hole.
 float gap(vec2 p){
  float d=9.;
  for(int i=0;i<${MAX};i++){float e=bar(p,hole[i],holeR[i]+margin),h=clamp(.5+.5*(e-d)/.05,0.,1.);d=mix(e,d,h)-.05*h*(1.-h);}
  if(broken>.5)d=min(d,him(p,.045)+.09*jag(p));
  return d;
 }
 vec3 pattern(vec2 p){
  float m=0.,w=fwidth(p.x)*1.5;
  if(theme==0||theme==4){float s=abs(fract((p.x+p.y)*1.7)-.5);m=smoothstep(.25-w*2.,.25+w*2.,s);}
  else if(theme==1||theme==5){vec2 q=p/vec2(.46,.23);q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5);m=1.-.9*smoothstep(.45,.47+w*2.,max(f.x,f.y-.015));m*=.55+.45*hash(floor(q));}
  else {vec2 q=p*4.2;q.x+=.5*mod(floor(q.y),2.);m=1.-smoothstep(.25,.27+w*4.,length(fract(q)-.5));}
  return mix(paintA,paintB,m);
 }
 void main(){
  if(kind==1){float d=(world.z-at)/.55;frag=vec4(.10,.09,.07,.30*exp(-d*d)*fade*smoothstep(1.8,1.5,abs(world.x)));return;}
  if(kind==2){
   float rail=smoothstep(.022,.012,abs(abs(world.x)-1.62)),run=fract(world.z*.8-time);
   float dash=smoothstep(.02,.01,abs(abs(world.x)-1.62)-.06)*step(run,.12);
   frag=vec4(.13,.13,.12,.24*max(rail,dash)*smoothstep(-7.,-3.5,world.z)*smoothstep(4.6,2.5,world.z));return;
  }
  if(kind==3){
   float d=gap(world.xy),line=smoothstep(.026,.014,abs(d)),dash=.55+.45*sin(atan(world.y-1.5,world.x)*46.+time*5.);
   frag=vec4(mix(vec3(.13,.13,.12),vec3(.10,.58,.30),good),(line*mix(.35+.65*smoothstep(.3,.6,dash),1.,good)*.72+.07*smoothstep(.01,-.01,d))*ghost);
   if(frag.a<.01)discard;return;
  }
  vec2 p=world.xy;
  // Rounded corners at the top.
  vec2 c=max(vec2(abs(p.x)-1.44,p.y-3.42),0.);
  float edge=smoothstep(.18+fwidth(p.x),.18,length(c)),d=gap(p),px=fwidth(p.x)*1.2;
  vec3 col;float z=world.z,alpha=edge;
  if(d<0.){
   // Look through the hole at the thickness of the wall.
   vec3 eye=vec3(origin.xy,origin.z+DIST),ray=(world-eye)/(eye.z-world.z);float hit=-1.;
   for(int i=1;i<=9;i++){float t=.24*float(i)/9.;if(gap((world+ray*t).xy)>0.){hit=t;break;}}
   if(hit<0.){alpha=edge*smoothstep(-px,0.,d);if(alpha<.02)discard;col=paintA*.62;}
   else{z-=hit;vec2 g=(world+ray*hit).xy;vec2 n=vec2(gap(g+vec2(.01,0))-gap(g-vec2(.01,0)),gap(g+vec2(0,.01))-gap(g-vec2(0,.01)));
    col=paintA*(.50+.16*dot(normalize(n+1e-5),-normalize(key.xy)))*(1.-1.3*hit);}
  }else{
   col=pattern(p);
   col=mix(vec3(1.,.985,.95),col,smoothstep(.030,.030+px,d));
   col*=.90+.10*smoothstep(0.,3.4,p.y)-.22*exp(-p.y*7.);
   // His own shadow, sharper the closer the wall gets.
   float far=max(0.,.05-world.z);
   if(far<2.6&&world.z<.3){float s=him(p+key.xy/key.z*far*.55,0.),soft=.04+.16*far;col*=1.-.42*smoothstep(soft,-soft,s)*smoothstep(2.6,.6,far);}
  }
  if(tone==1)col*=vec3(1.05,.93,.78);
  if(tone==2)col=vec3(dot(col,vec3(.3,.59,.11)))*.72;
  float depth=DIST-(z-origin.z);gl_FragDepth=clamp((A-B/depth)*.5+.5,0.,1.);
  frag=vec4(col,alpha*fade);
  if(frag.a<.02)discard;
 }`);
 // Rubble and confetti.
 const bits=make(PROJECT+`
 layout(location=0) in vec4 place;layout(location=1) in vec4 turn;layout(location=2) in vec4 tint;
 out vec4 shade;
 void main(){
  int f=gl_VertexID/6,k=gl_VertexID%6;vec2 q=vec2(k==1||k==2||k==4?1:-1,k==2||k==4||k==5?1:-1);
  float side=(f&1)==0?1.:-1.;vec3 n=f<2?vec3(0,0,side):f<4?vec3(side,0,0):vec3(0,side,0),p=n+(f<2?vec3(q,0):f<4?vec3(0,q):vec3(q.x,0,q.y));
  p*=vec3(1.,.8,tint.a);
  float c=cos(turn.w),s=sin(turn.w);vec3 a=turn.xyz;
  p=p*c+cross(a,p)*s+a*dot(a,p)*(1.-c);n=n*c+cross(a,n)*s+a*dot(a,n)*(1.-c);
  shade=vec4(tint.rgb*(.72+.34*max(0.,dot(n,normalize(vec3(-.4,.7,.6))))),1.);
  gl_Position=project(place.xyz+p*place.w);
 }`,'in vec4 shade;out vec4 frag;void main(){frag=shade;}');
 const nothing=gl.createVertexArray(),pile=gl.createVertexArray(),store=gl.createBuffer(),BITS=110,data=new Float32Array(BITS*12);
 gl.bindVertexArray(pile);gl.bindBuffer(gl.ARRAY_BUFFER,store);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,i*16);gl.vertexAttribDivisor(i,1)}
 gl.bindVertexArray(null);
 let loose=[];
 const between=(a,b)=>a+(b-a)*Math.random();
 function scatter(kind){
  const rubble=kind==='rubble',from=Wall.bars(P);
  for(let i=0;i<(rubble?70:80);i++){
   const b=from[i%from.length],k=Math.random(),axis=vec.unit([between(-1,1),between(-1,1),between(-1,1)]);
   const x=rubble?[b.x0+(b.x1-b.x0)*k+between(-.12,.12),b.y0+(b.y1-b.y0)*k+between(-.1,.1),.15]:[between(-1.3,1.3),between(3.2,4.1),between(-.9,.7)];
   loose.push({x,v:rubble?[x[0]*between(.6,2.4)+between(-.8,.8),between(.2,3.4),between(.8,3.2)]:[between(-.4,.4),between(-1.6,-.4),between(-.3,.3)],axis,a:between(0,6),w:between(-9,9),
    size:rubble?between(.02,.065):between(.018,.032),flat:rubble?.7:.08,tint:rubble?wall.paint[i%2]:THEMES[i%6][1],drag:rubble?.2:2.4,life:rubble?2.2:2.8});
  }
  loose=loose.slice(-BITS);
 }
 // Unused slots sit far away.
 const slot=(list,i)=>list[i]||{x0:0,y0:-50,x1:0,y1:-50,r:.01},slots=Array.from({length:MAX},(_,i)=>i);
 const flat=list=>new Float32Array(slots.flatMap(i=>{const b=slot(list,i);return [b.x0,b.y0,b.x1,b.y1]})),radii=list=>new Float32Array(slots.map(i=>slot(list,i).r));
 const noise={x:0,y:0};
 const scene={
  halfWidth:1.55,quiet:true,mood:null,
  frame(cam){
   yaw=pitch=0;
   // Leave room for raised hands, outstretched arms and the score above.
   const tall=cam.h>cam.w*1.15,z=Math.min(cam.h*2*V.distance/(tall?4.15:3.85),cam.w*V.distance/1.50);
   const spare=cam.h/z*V.distance/2-1.72;
   Object.assign(cam,{centre:[noise.x,1.66+Math.max(0,spare)*.12+noise.y,0],framing:1,shift:0,z});
  },
  solid(cam){
   const w=wall&&wall.z<4?wall:null;
   gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.useProgram(board.p);gl.bindVertexArray(nothing);
   gl.uniform3fv(board.at('origin'),cam.centre);gl.uniform2f(board.at('frame'),cam.z/cam.w,cam.z/cam.h);
   gl.uniform1f(board.at('time'),since);gl.uniform1i(board.at('tone'),lighting);gl.uniform3fv(board.at('key'),lights[lighting].key);
   const quad=kind=>{gl.uniform1i(board.at('kind'),kind);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
   if(w){
    const now=w.impact||Wall.bars(P);
    gl.uniform1f(board.at('at'),w.z);gl.uniform1f(board.at('margin'),w.margin);gl.uniform1f(board.at('broken'),w.impact?1:0);
    gl.uniform1f(board.at('fade'),clamp((3.4-w.z)/1.9,0,1)*clamp((w.z-START)/.7,0,1));gl.uniform1i(board.at('theme'),w.theme);
    gl.uniform3fv(board.at('paintA'),w.paint[0]);gl.uniform3fv(board.at('paintB'),w.paint[1]);
    gl.uniform4fv(board.at('hole'),flat(w.hole));gl.uniform1fv(board.at('holeR'),radii(w.hole));
    gl.uniform4fv(board.at('me'),flat(now));gl.uniform1fv(board.at('meR'),radii(now));
    quad(0);
   }
   gl.depthMask(false);quad(2);
   if(w){
    quad(1);
    if(w.z<0&&w.ghost>0&&phase==='run'){
     gl.disable(gl.DEPTH_TEST);gl.uniform1f(board.at('ghost'),w.ghost*clamp((w.z-START)/1.2,0,1));gl.uniform1f(board.at('good'),w.fit&&!w.fit.missed.length?1:0);
     quad(3);gl.enable(gl.DEPTH_TEST);
    }
   }
   gl.depthMask(true);gl.disable(gl.BLEND);
   if(loose.length){
    loose.forEach((b,i)=>data.set([...b.x,b.size*Math.min(1,b.life*3),...b.axis,b.a,...b.tint,b.flat],i*12));
    gl.useProgram(bits.p);gl.uniform3fv(bits.at('origin'),cam.centre);gl.uniform2f(bits.at('frame'),cam.z/cam.w,cam.z/cam.h);
    gl.bindVertexArray(pile);gl.bindBuffer(gl.ARRAY_BUFFER,store);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,loose.length*12);
    gl.drawArraysInstanced(gl.TRIANGLES,0,36,loose.length);
   }
   gl.bindVertexArray(null);
  }
 };

 // --- Play ------------------------------------------------------------------
 const say=(text,tone='')=>{pop.textContent=text;pop.className=tone;pop.style.animation='none';void pop.offsetWidth;pop.style.animation=''};
 function status(){
  $('#score').textContent=score.toLocaleString('en');
  $('#lives').setAttribute('aria-label',lives+(lives===1?' life left':' lives left'));
  [...$('#lives').children].forEach((h,i)=>h.classList.toggle('lost',i>=lives));
  const times=Math.min(5,1+Math.floor(streak/3));
  $('#times').textContent='×'+times;$('#times').classList.toggle('on',times>1);
 }
 function build(){
  const n=made++,pose=Wall.pick(n,recent),shape=Wall.solve(figure.names,figure.rest,pose.goals),moves=Object.keys(pose.goals).length,l=Wall.level(n,moves);
  recent=[pose.name,...recent].slice(0,5);
  const theme=Math.floor(n/2)%THEMES.length;
  wall={...pose,...shape,...l,z:START,theme,paint:THEMES[theme],fit:null,impact:null,rush:0,n};
  if(phase==='run'){
   $('#pose').textContent=pose.name;
   $('#pose').classList.add('on');
   if(n===0)say('Drag his hands into the outline','tip');
  }
 }
 function release(){for(const [id,h] of [...puppet.held])if(h.pinned||id!==undefined)puppet.held.delete(id)}
 function stand(){puppet.brace=true;puppet.g=[0,-1,0]}
 function begin(){
  wakeSound();SOUND.click();
  phase='run';made=score=streak=passed=0;lives=3;recent=[];loose=[];photo=null;wait=0;slow=1;slowFor=0;snapAt=0;
  release();stand();card.hidden=true;hud.classList.add('on');status();build();
  canvas.focus({preventScroll:true});run();
 }
 function menu(){
  phase='menu';release();stand();loose=[];hud.classList.remove('on');$('#pose').classList.remove('on');pop.className='';pop.textContent='';
  made=0;recent=[];build();wall.z=-2.6;
  $('#cardPhoto').hidden=true;$('#cardScore').hidden=true;$('#wallShare').hidden=true;
  $('#cardTitle').textContent='Mind the wall';
  $('#cardText').textContent='Walls are coming. Drag his hands, feet, head and hips to fit the gap. He holds any pose you leave him in.'+(saved.best?' Your best is '+saved.best.toLocaleString('en')+'.':'');
  $('#wallStart').textContent='Play';card.hidden=false;
 }
 function finish(){
  phase='over';release();stand();SOUND.over();pop.className='';pop.textContent='';hud.classList.remove('on');$('#pose').classList.remove('on');
  const record=score>saved.best;if(record){saved.best=score;save()}
  $('#cardTitle').textContent=record?'New best!':passed>9?'What a stretch':passed>3?'Not bad at all':'Flattened';
  $('#cardScore').hidden=false;$('#cardScore').textContent=score.toLocaleString('en');
  $('#cardText').textContent=(passed===1?'1 wall':passed+' walls')+' cleared'+(record?'.':'. Your best is '+saved.best.toLocaleString('en')+'.');
  $('#cardPhoto').hidden=!photo;if(photo)$('#cardPhoto').src=photo.toDataURL('image/jpeg',.85);
  $('#wallShare').hidden=false;$('#wallStart').textContent='Play again';card.hidden=false;
  if(record)scatter('confetti');
  $('#wallStart').focus({preventScroll:true});
 }
 const NAMES={handL:'that hand',handR:'that hand',footL:'that foot',footR:'that foot',crown:'your head',hips:'those hips'};
 function arrive(){
  const f=Wall.fit(P,wall.hole,wall.margin,wall.target),acc=Wall.accuracy(P,wall.target);
  release();$('#pose').classList.remove('on');
  if(f.worst>.05){
   lives--;streak=0;wall.impact=Wall.bars(P);scatter('rubble');SOUND.crash();buzz([60,40,120]);
   say('Mind '+NAMES[Object.keys(f.over).sort((a,b)=>f.over[b]-f.over[a])[0]]+'!','bad');
   puppet.brace=false;puppet.support=0;for(const x of puppet.feet){x.planted=false;x.step=null}
   for(const [k,q] of Object.entries(P))puppet.kick(q,[between(-1.2,1.2)-q.x[0]*.5,between(.6,2.0)+(k.startsWith('foot')?1:0),between(1.6,3.2)]);
   scene.mood='ouch';slow=reduced.matches?1:.22;slowFor=.38;shake=reduced.matches?0:1;wait=1.75;snapAt=since+.16;
  }else if(f.away.length){
   // He squeezed through without making the shape.
   passed++;streak=0;score+=10;say('Cheeky +10','good');SOUND.pass();scene.mood='giggle';wait=.5;
  }else{
   passed++;streak++;
   const close=f.worst>0,perfect=acc>=Wall.PERFECT&&!close,won=Wall.points(close?0:acc,streak-1,wall.early||0);
   score+=won;
   say((close?'Close shave':perfect?'Perfect':'Through')+' +'+won,perfect?'top':'good');
   if(perfect){SOUND.perfect();if(!reduced.matches)scatter('confetti')}else SOUND.pass();
   buzz(25);scene.mood='giggle';wait=.5;
   for(const k of ['hips','mid','neck','head','crown','handL','handR'])puppet.kick(P[k],[0,perfect?1.8:1.1,0]);
   if(streak%5===0&&lives<3){lives++;SOUND.life();setTimeout(()=>phase==='run'&&say('Extra life','top'),750)}
  }
  status();
 }
 function play(dt){
  if(phase==='menu'){wall.fit=null;return}
  if(!wall)return;
  if(wall.z<0&&phase==='run'){
   const dragging=[...puppet.held.values()].some(h=>!h.pinned);
   wall.fit=Wall.fit(P,wall.hole,wall.margin,wall.target);
   const ready=!wall.fit.missed.length&&wall.fit.worst<-.02;
   // Once he fits and you let go, there is no need to wait around.
   wall.rush=ready&&!dragging?Math.min(1,wall.rush+dt*2.2):Math.max(0,wall.rush-dt*4);
   if(wall.rush===1&&wall.early===undefined)wall.early=clamp(-wall.z/-START,0,1);
   if(!ready)wall.early=undefined;
   wall.z+=dt*-START/wall.time*(1+3.2*wall.rush);
   const left=-wall.z/-START*wall.time;
   if(left<2&&wall.fit.missed.length&&Math.floor(left*3)!==ticked){ticked=Math.floor(left*3);SOUND.tick()}
   scene.mood=dragging?null:ready?'calm':left<1.3?'whoa':null;
   if(wall.z>=0){wall.z=0;arrive()}
  }else if(wall.z>=0){
   wall.z+=dt*(3.4+wall.z*2.4);wait-=dt;
   if(wait<.45&&!puppet.brace)stand();
   if(wait<=0){scene.mood=null;if(phase==='run'){if(lives>0)build();else{finish();wall=null}}}
  }
 }
 function marks(){
  const live=phase==='run'&&wall?.fit&&wall.z<0;
  $('#rings').classList.toggle('on',!!live);
  if(!live)return;
  for(const k of Wall.REGIONS){
   const at=figure.project(P[k].x),good=!wall.fit.missed.includes(k);
   rings[k].style.transform=`translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
   rings[k].classList.toggle('fits',good);
   rings[k].hidden=k==='hips'&&good&&!wall.goals.hips;
  }
 }
 // A souvenir of the latest crash.
 function snap(){
  snapAt=0;
  const w=480,h=600,c=document.createElement('canvas'),x=c.getContext('2d'),k=Math.min(canvas.width/w,canvas.height/h);
  c.width=w;c.height=h;x.fillStyle=['#efefe9','#ecc896','#8d8d8d'][lighting];x.fillRect(0,0,w,h);
  x.drawImage(canvas,(canvas.width-w*k)/2,(canvas.height-h*k)/2,w*k,h*k,0,0,w,h);photo=c;
 }
 async function share(){
  const text='I got '+score.toLocaleString('en')+' in Mind the wall. Can you squeeze him through?',url=location.origin+location.pathname+'#play';
  try{
   if(navigator.share){
    const blob=photo&&await new Promise(done=>photo.toBlob(done,'image/jpeg',.9)),files=blob?[new File([blob],'flattened.jpg',{type:'image/jpeg'})]:[];
    await navigator.share(files.length&&navigator.canShare?.({files})?{files,text:text+' '+url}:{text,url});
   }else{await navigator.clipboard.writeText(text+' '+url);$('#wallShare').textContent='Copied';setTimeout(()=>{$('#wallShare').textContent='Share'},1600)}
  }catch(e){if(e.name!=='AbortError')showNotice('Couldn’t share that here.')}
 }
 return {
  inner:figure,puppet,
  get awake(){return !document.hidden&&(phase!=='menu'||!reduced.matches||puppet.speed()>.05)},
  get state(){return {phase,wall,score,lives,streak,passed,loose:loose.length}},
  step(ms){
   const real=Math.min(ms,100)/1000;
   if(slowFor>0&&(slowFor-=real)<=0)slow=1;
   const dt=real*slow;since+=dt;
   play(dt);figure.step(dt*1000);
   shake=Math.max(0,shake-real*2.2);noise.x=.05*shake*Math.sin(since*190);noise.y=.05*shake*Math.cos(since*160);
   for(const b of loose){
    b.life-=dt;b.v[1]-=9.8*dt*(b.drag>1?.45:1);b.v=b.v.map(v=>v*Math.exp(-dt*b.drag));b.x=vec.add(b.x,b.v,dt);b.a+=b.w*dt;
    if(b.x[1]<b.size*.5){b.x[1]=b.size*.5;b.v=[b.v[0]*.5,Math.abs(b.v[1])*.3,b.v[2]*.5];b.w*=.4}
   }
   loose=loose.filter(b=>b.life>0&&b.x[2]<5);
  },
  paint(size){figure.paint(size);if(!size){marks();if(snapAt&&since>=snapAt)snap()}},
  // Every touch belongs to the game, so the camera stays put.
  grab(e){if(phase==='run'&&wall?.z<0)figure.grab(e);return true},
  drag(e){return figure.drag(e)},
  drop(e){const had=figure.drop(e);if(had&&wall?.fit&&!wall.fit.missed.length)SOUND.click();return had},
  enter(){
   figure.scene=scene;figure.enter();
   $('#wallStart').onclick=begin;$('#wallShare').onclick=share;
   $('#wallSound').onclick=()=>{saved.sound=!saved.sound;save();soundButton();wakeSound();SOUND.click()};
   soundButton();menu();
  },
  leave(){
   phase='menu';release();figure.scene=null;puppet.brace=false;scene.mood=null;slow=1;slowFor=0;shake=0;loose=[];
   for(const k of ['x','y'])noise[k]=0;
   puppet.walls.top=3.4;hud.classList.remove('on');$('#rings').classList.remove('on');audio?.suspend?.();figure.leave();
  },
  tilt(){}
 };
}
if(typeof module!=='undefined')module.exports=Wall;
