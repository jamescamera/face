'use strict';
const $=q=>document.querySelector(q);
const canvas=$('canvas'),statusBox=$('#status');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const home={yaw:-.235,pitch:.098,roll:.087,zoom:1};
const state={...home,mode:0,light:0};
const hands=new Map();
let flat=false,parts,coat,draw,frame,dirty=true,spin=false,fizz=false,blinkAt=0,nextBlink=0;
function save(blob,name){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function size(){
  const ratio=min(2.6,devicePixelRatio||1,2250/max(canvas.clientWidth,canvas.clientHeight));
  canvas.width=Math.round(canvas.clientWidth*ratio);canvas.height=Math.round(canvas.clientHeight*ratio);
  dirty=true;
}
const pressed=(id,b)=>$(id).setAttribute('aria-pressed',String(b));
function rotate(b){spin=b;pressed('#spin',b);dirty=true}
const water=$('#water');
function bubbles(b){
  fizz=b;pressed('#bubbles',b);water.replaceChildren();dirty=true;
  if(!b)return;
  rotate(false);Object.assign(state,home,{yaw:0,pitch:0});
  for(let i=0;i<13;i++){
    let node=document.createElement('i'),d=i?8+(i*19)%28:49;
    node.style.width=node.style.height=d+'px';water.append(node);
  }
}
function reset(){
  bubbles(false);rotate(false);Object.assign(state,home);blinkAt=0;dirty=true;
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
  hands.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
  if(hands.size>1)hands.forEach(hand=>hand.moved=true);
};
canvas.onpointermove=e=>{
  let p=hands.get(e.pointerId);if(!p)return;
  let dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!p.moved&&hypot(dx,dy)<3)return;
  let before=hands.size===2?touchSpan():1;
  p.x=e.clientX;p.y=e.clientY;p.moved=true;
  if(hands.size===2)zoom(touchSpan()/before);
  else turn(dx*4.4/min(canvas.clientWidth,canvas.clientHeight),dy*.007);
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>hands.delete(e.pointerId);
canvas.onpointerup=e=>{
  let p=hands.get(e.pointerId);
  if(!flat&&p&&!p.moved){blinkAt=performance.now();nextBlink=blinkAt+5100}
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
$('#download').onclick=()=>save(exportPortrait(parts,coat),'Yoshi.glb');
$('#photo').onclick=()=>{
  const btn=$('#photo');btn.disabled=true;
  try{
    canvas.width=canvas.height=2048;
    draw({...frame,zoom:frame.zoom*.74});
    canvas.toBlob(blob=>{if(blob)save(blob,'Yoshi.png');btn.disabled=false},'image/png');
  }finally{size()}
};
let last=0;
function update(now){
  const t=now*.001;
  if(!flat&&!reduced&&now>=nextBlink){blinkAt=now;nextBlink=now+4300+Math.random()*4900}
  if(spin){state.yaw+=min(55,now-last)*.00047;dirty=true}
  last=now;
  if(fizz||blinkAt||dirty){
    frame={...state};
    if(fizz){
      for(let i=0;i<water.childElementCount;i++){
        let node=water.children[i],r=node.offsetWidth*.5;
        let x=i?.5+.428*sin(i*31.7+t*.74):.5+.34*sin(t*1.04);
        let y=i?1.1-1.22*((i*.372+t*(.084+i*.003))%1):.395+.29*cos(t*1.39);
        node.style.transform='translate('+(x*canvas.clientWidth-r)+'px,'+(y*canvas.clientHeight-r)+'px)';
        if(!i){
          frame.yaw=(x-.5)*.84;frame.pitch=(.45-y)*.77;
          frame.roll=.122*cos(t*1.04);frame.gaze=[(x-.5)*.63,(.46-y)*.62];
        }
      }
    }
    if(blinkAt){
      let b=(now-blinkAt)/620;
      frame.blink=smooth(0,.23,b)*smooth(.75,.35,b);
      frame.twitch=sin(PI*smooth(.28,.99,b));
      if(b>=1)blinkAt=0;
    }
    draw(frame);dirty=false;
  }
  requestAnimationFrame(update);
}
// A 16-angle turntable keeps the portrait usable without GPU rendering.
async function turntable(){
  flat=true;
  const ctx=canvas.getContext('2d'),atlas=new Image();
  atlas.src='turn.webp?v=3';await atlas.decode();
  $('#surfaces').hidden=true;$('#bubbles').hidden=true;
  const note=document.createElement('span');
  note.className='fallback';note.textContent='16 views · Drag to turn';
  note.title='Enable WebGL 2 for the full interactive portrait.';
  document.querySelector('footer').prepend(note);
  $('#tip').textContent='WebGL 2 unavailable';
  canvas.setAttribute('aria-label','16 rendered views of Yoshi. Drag horizontally or use left and right arrows to turn, pinch to zoom.');
  return ({yaw,zoom})=>{
    const i=((Math.round(yaw*8/PI)%16)+16)%16;
    const w=canvas.width,h=canvas.height,d=min(w,h)*zoom;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(atlas,i%4*640,Math.floor(i/4)*640,640,640,(w-d)/2,(h-d)/2,d,d);
  };
}
async function start(){
  const response=await fetch('coat.jpg?v=3');
  if(!response.ok)throw Error('The coat texture could not load. Please reload.');
  let blob=await response.blob();coat=new Uint8Array(await blob.arrayBuffer());
  let img=new Image();img.src=URL.createObjectURL(blob);await img.decode();
  parts=makePortrait();
  if(canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true})){
    draw=renderer(canvas,parts,img);
  }else{
    draw=await turntable();
  }
  URL.revokeObjectURL(img.src);
  new ResizeObserver(size).observe(canvas);size();
  nextBlink=performance.now()+5300;update(performance.now());
  statusBox.hidden=true;document.body.classList.add('ready');
  $('#photo').disabled=$('#download').disabled=false;
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();statusBox.textContent='Restoring Yoshi…';statusBox.hidden=false;
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
start().catch(e=>{statusBox.textContent=e.message;console.error(e)});
