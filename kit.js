'use strict';

// Shared by the games: small synthesised sounds, shader set-up and the
// camera that matches the lanky figure's.
const Kit={
 // One switch for all games, remembered in this browser.
 sound:(()=>{
  let audio=null,on=true;
  try{on=localStorage.getItem('face-sound')!=='off'}catch{/* Private browsing. */}
  const kit={
   get context(){return on?audio:null},
   wake(){
    if(!on)return;
    try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume?.()}catch{audio=null}
   },
   rest(){audio?.suspend?.()},
   note(from,to,length,{type='triangle',gain=.12,delay=0}={}){
    if(!audio||!on)return;
    const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();
    o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+length);
    g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0008,t+length);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+length+.02);
   },
   hiss(length,from,to,gain){
    if(!audio||!on)return;
    const n=Math.floor(audio.sampleRate*length),b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
    const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime;
    s.buffer=b;f.type='lowpass';f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+length);g.gain.value=gain;
    s.connect(f).connect(g).connect(audio.destination);s.start();
   },
   button(b=$('#wallSound')){
    const show=()=>b.setAttribute('aria-pressed',on);
    b.onclick=()=>{on=!on;try{localStorage.setItem('face-sound',on?'on':'off')}catch{/* Not kept. */}show();kit.wake();kit.note(760,980,.05,{gain:.06})};
    show();
   }
  };
  return kit;
 })(),
 buzz(pattern){try{navigator.vibrate?.(pattern)}catch{/* Not on this device. */}},
 say(text,tone=''){
  const pop=$('#pop');
  pop.textContent=text;pop.className='arcade '+tone;pop.style.animation='none';void pop.offsetWidth;pop.style.animation='';
 },
 program(vertex,fragment){
  const p=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(kind);gl.shaderSource(s,'#version 300 es\nprecision highp float;precision highp int;\n'+src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const at={};return {p,at:n=>at[n]??=gl.getUniformLocation(p,n)};
 },
 // World metres to the screen. The lens shifts the picture without turning the
 // camera, so he can move about the frame.
 projection(){
  const V=BODY_VIEW,num=x=>x.toFixed(6);
  return `uniform vec3 origin;uniform vec2 frame,lens;
 const float DIST=${num(V.distance)},A=${num((V.far+V.near)/(V.far-V.near))},B=${num(2*V.far*V.near/(V.far-V.near))};
 vec4 project(vec3 w){vec3 v=w-origin;float d=DIST-v.z;return vec4(v.xy*frame+lens*d,A*d-B,d);}`;
 },
 async share(button,text,hash,photo=null){
  const url=location.origin+location.pathname+hash;
  try{
   if(navigator.share){
    const blob=photo&&await new Promise(done=>photo.toBlob(done,'image/jpeg',.9)),files=blob?[new File([blob],'lanky.jpg',{type:'image/jpeg'})]:[];
    await navigator.share(files.length&&navigator.canShare?.({files})?{files,text:text+' '+url}:{text,url});
   }else{await navigator.clipboard.writeText(text+' '+url);button.textContent='Copied';setTimeout(()=>{button.textContent='Share'},1600)}
  }catch(e){if(e.name!=='AbortError')showNotice('Couldn’t share that here.')}
 }
};
