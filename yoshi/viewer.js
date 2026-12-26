'use strict';
const $=q=>document.querySelector(q);
const canvas=$('canvas'),statusBox=$('#status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const home={yaw:-.21,pitch:.106,roll:0,zoom:1};
const state={...home,mode:0,light:0,face:0};
const hands=new Map();
let flat=false,model,draw,frame,dirty=true,spin=false,fizz=false,blinkAt=0,nextBlink=0;
// Where he is looking, eased: yaw, pitch and tilt of the head, then the eyes.
const look={now:[0,0,0,0,0],goal:[0,0,0,0,0],next:0,pointer:0};
let petAt=0,close=false,flickAt=0,nextFlick=0,drawn=0,sharp=1,slow=0,awake=0;
let detail=matchMedia('(pointer: coarse)').matches?.55:1;
function save(blob,name){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function size(){
  const ratio=min(2.6,devicePixelRatio||1,2250/max(canvas.clientWidth,canvas.clientHeight))*sharp;
  canvas.width=Math.round(canvas.clientWidth*ratio);canvas.height=Math.round(canvas.clientHeight*ratio);
  dirty=true;
}
const pressed=(id,b)=>$(id).setAttribute('aria-pressed',String(b));
function rotate(b){spin=b;pressed('#spin',b);dirty=true}
const water=$('#water');
function bubbles(b){
  fizz=b;pressed('#bubbles',b);water.replaceChildren();dirty=true;
  if(!b)return;
  rotate(false);Object.assign(state,home,{yaw:0});closeUp(true);
  for(let i=0;i<13;i++){
    let node=document.createElement('i'),d=i?8+(i*19)%28:49;
    node.style.width=node.style.height=d+'px';water.append(node);
  }
}
function closeUp(b){close=b;document.body.classList.toggle('close',b);pressed('#face',b);if(reduced||flat)state.face=Number(b);dirty=true}
function reset(){
  bubbles(false);rotate(false);closeUp(false);Object.assign(state,home);blinkAt=petAt=flickAt=0;look.now.fill(0);look.goal.fill(0);look.next=performance.now()+2200;dirty=true;
}
function zoom(f){state.zoom=max(.63,min(2.85,state.zoom*f));dirty=true}
function turn(dx,dy){
  state.yaw+=dx;state.pitch=max(-1.5,min(1.5,state.pitch-dy));dirty=true;
}
function touchSpan(){
  const [a,b]=hands.values();return hypot(a.x-b.x,a.y-b.y)||1;
}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);rotate(false);bubbles(false);
  hands.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false,touch:e.pointerType!=='mouse'});
  if(hands.size>1)hands.forEach(hand=>hand.moved=true);
};
canvas.onpointermove=e=>{
  let p=hands.get(e.pointerId);
  if(!p){if(e.pointerType==='mouse')watch(e);return}
  let dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!p.moved&&hypot(dx,dy)<3)return;
  let before=hands.size===2?touchSpan():1;
  p.x=e.clientX;p.y=e.clientY;p.moved=true;
  if(hands.size===2)zoom(touchSpan()/before);
  else turn(dx*4.4/min(canvas.clientWidth,canvas.clientHeight),dy*.007);
};
// His eyes find the pointer first and his head follows, if it is somewhere he can turn.
function watch(e){
  const box=canvas.getBoundingClientRect(),d=min(box.width,box.height);
  const x=(e.clientX-box.left-box.width*.5)/d,y=(e.clientY-box.top-box.height*(close?.45:.24))/d;
  const yaw=Math.atan2(sin(state.yaw),cos(state.yaw)),ahead=smooth(1.9,1.25,abs(yaw));
  const h=max(-.95,min(.95,x*1.15-yaw*.9))*ahead,v=max(-.30,min(.34,y*.8-state.pitch*.5))*ahead;
  look.goal=[h,v,-h*.12,x*.30*ahead,-y*.28*ahead];look.pointer=performance.now();dirty=true;
}
canvas.onpointerleave=()=>{look.pointer=0;look.next=performance.now()+700};
canvas.onlostpointercapture=canvas.onpointercancel=e=>hands.delete(e.pointerId);
canvas.onpointerup=e=>{
  let p=hands.get(e.pointerId);
  if(!flat&&p&&!p.moved){
    blinkAt=performance.now();nextBlink=blinkAt+5100;
    if(!reduced){petAt=blinkAt;flickAt=blinkAt;nextFlick=blinkAt+7000}
    if(p.touch)watch(e);
  }
  hands.delete(e.pointerId);
};
canvas.ondblclick=reset;
canvas.onwheel=e=>{e.preventDefault();zoom(exp(-e.deltaY*.0012))};
canvas.onkeydown=e=>{
  let action={ArrowLeft:()=>turn(-.15,0),ArrowRight:()=>turn(.15,0),ArrowUp:()=>turn(0,-.12),
    ArrowDown:()=>turn(0,.12),Home:reset,'+':()=>zoom(1.1),'=':()=>zoom(1.1),'-':()=>zoom(.91),
    ' ':()=>$('#spin').click()}[e.key];
  if(action){e.preventDefault();action();if(flat&&e.key.startsWith('Arrow'))turn(e.key==='ArrowLeft'?-.243:e.key==='ArrowRight'?.243:0,0)}
};
$('#reset').onclick=reset;
$('#face').onclick=()=>{if(fizz)bubbles(false);state.zoom=1;closeUp(!close)};
$('#spin').onclick=()=>{bubbles(false);rotate(!spin)};
$('#bubbles').onclick=()=>bubbles(!fizz);
$('#theme').onclick=()=>{
  state.light=Number(document.body.classList.toggle('night'));
  pressed('#theme',state.light===1);dirty=true;
};
const looks=[...document.querySelectorAll('#surfaces button')];
looks.forEach((b,i)=>b.onclick=()=>{
  state.mode=i;dirty=true;
  looks.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
});
$('#download').onclick=()=>save(exportPortrait(model),'Yoshi.glb');
$('#photo').onclick=()=>{
  const btn=$('#photo');btn.disabled=true;
  try{
    canvas.width=canvas.height=2048;
    draw({...frame,detail:1});
    canvas.toBlob(blob=>{if(blob)save(blob,'Yoshi.png');btn.disabled=false},'image/png');
  }finally{size()}
};
let last=0;
// Drop hairs first, then pixels, if the display cannot keep up.
function pace(dt){
  if(dt>200)return;
  slow=slow*.94+dt*.06;
  if(++awake<24)return;
  if(slow>34&&(detail>.3||sharp>.6)){
    if(detail>.3)detail=max(.3,detail*.72);else{sharp=max(.6,sharp*.8);size()}
    awake=0;slow=20;
  }
}
function update(now){
  const t=now*.001,dt=min(55,now-last);
  if(!flat&&!reduced){
    if(now>=nextBlink){blinkAt=now;nextBlink=now+3600+Math.random()*4900}
    if(now>=nextFlick){flickAt=now;nextFlick=now+5200+Math.random()*7000}
    // Left alone he glances about, mostly back at you.
    if(!fizz&&now-look.pointer>4000&&now>=look.next){
      // Turned side-on, he looks back over his shoulder.
      const yaw=Math.atan2(sin(state.yaw),cos(state.yaw)),near=abs(yaw)<1.7;
      const you=near&&Math.random()<.6,h=you?max(-.95,min(.95,-yaw*.9)):(Math.random()-.5)*.8,v=you?0:(Math.random()-.5)*.26;
      look.goal=[h,v,(Math.random()-.5)*.14,h*.25,-v*.4];look.next=now+2100+Math.random()*3800;
    }
  }
  if(spin){state.yaw+=dt*.00047;dirty=true}
  const alive=!flat&&!reduced;
  if(alive&&!document.hidden)pace(now-last);
  last=now;
  // Idle breathing needs only half the frames.
  const busy=fizz||blinkAt||dirty||hands.size||abs(state.face-close)>.001;
  if(busy||(alive&&now-drawn>30)){
    const step=min(55,now-drawn);drawn=now;
    frame={...state,detail};
    if(fizz){
      for(let i=0;i<water.childElementCount;i++){
        let node=water.children[i],r=node.offsetWidth*.5;
        let x=i?.5+.428*sin(i*31.7+t*.74):.5+.34*sin(t*1.04);
        let y=i?1.1-1.22*((i*.372+t*(.084+i*.003))%1):.395+.29*cos(t*1.39);
        node.style.transform='translate('+(x*canvas.clientWidth-r)+'px,'+(y*canvas.clientHeight-r)+'px)';
        if(!i)look.goal=[(x-.5)*1.55,(y-.45)*.85,.10*cos(t*1.04),(x-.5)*.75,(.45-y)*.7];
      }
    }
    if(alive||fizz){
      const ease=1-exp(-step*(fizz?.009:.0042)),quick=1-exp(-step*.022);
      look.now=look.now.map((x,i)=>x+(look.goal[i]-x)*(i<3?ease:quick));
      const [h,v,tilt,ex,ey]=look.now;
      frame.look=[h,v,tilt];frame.gaze=[ex,ey];
      frame.breath=.5+.5*sin(t*1.55);frame.pupil=min(1,.58+.05*sin(t*.61)+(fizz?.32:0)+state.light*.32);
      state.face+=(Number(close)-state.face)*(1-exp(-step*.0075));
      if(abs(state.face-close)<.001)state.face=Number(close);
      frame.face=state.face;
    }else frame.pupil=.58+state.light*.32;
    if(flickAt){
      const f=(now-flickAt)/1500;
      frame.flick=sin(PI*smooth(0,1,f))*(.75+.25*cos(f*13));
      if(f>=1){flickAt=0;frame.flick=0}
    }
    if(blinkAt){
      let b=(now-blinkAt)/(petAt?1320:435);
      frame.blink=smooth(0,.26,b)*smooth(.95,.42,b);
      frame.twitch=sin(PI*smooth(.28,.99,b));
      if(petAt){
        // A deliberate tap gets a slow blink and a chin lift.
        const lean=smooth(0,.36,b)*smooth(1,.51,b);
        frame.look[1]=mix(frame.look[1],-.161,lean);
        frame.look[2]+=.084*lean;
      }
      if(b>=1)blinkAt=petAt=0;
    }
    draw(frame);dirty=false;
  }
  requestAnimationFrame(update);
}
// A 16-angle turntable keeps the portrait usable without GPU rendering.
async function turntable(){
  flat=true;
  const ctx=canvas.getContext('2d'),atlas=new Image();
  atlas.src='turn.webp?v=6';await atlas.decode();
  $('#surfaces').hidden=$('#bubbles').hidden=$('#face').hidden=true;
  const note=document.createElement('span');
  note.className='fallback';note.textContent='16 views · Drag to turn';
  note.title='Enable WebGL 2 for the full interactive portrait.';
  document.querySelector('footer').prepend(note);
  $('#tip').textContent='WebGL 2 unavailable';
  canvas.setAttribute('aria-label','16 rendered views of Yoshi. Drag horizontally or use left and right arrows to turn, pinch to zoom.');
  return ({yaw,zoom})=>{
    const i=((Math.round(yaw*8/PI)%16)+16)%16;
    const w=canvas.width,h=canvas.height,d=min(w*1.245,h)*zoom;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(atlas,i%4*640,Math.floor(i/4)*640,640,640,(w-d)/2,(h-d)/2,d,d);
  };
}
async function start(){
  const response=await fetch('yoshi.bin?v=6');
  if(!response.ok)throw Error('The sculpt could not load. Please reload.');
  model=makePortrait(await response.arrayBuffer());
  if(canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true})){
    draw=renderer(canvas,model);
  }else{
    draw=await turntable();
  }
  new ResizeObserver(size).observe(canvas);size();
  nextBlink=performance.now()+3300;nextFlick=nextBlink+1500;look.next=nextBlink-1200;update(performance.now());
  statusBox.hidden=true;document.body.classList.add('ready');
  $('#photo').disabled=$('#download').disabled=false;
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();statusBox.textContent='Restoring Yoshi…';statusBox.hidden=false;
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
start().catch(e=>{statusBox.textContent=e.message;console.error(e)});
